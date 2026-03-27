from __future__ import annotations

import argparse
import copy
import json
import re
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from itertools import count
from pathlib import Path
from threading import Lock
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
APP_STATE_PATH = BASE_DIR / "app-state.json"
SERVER_STARTED_AT = datetime.now(timezone.utc).isoformat()
TICKET_COUNTER = count(2403)
CALLBACK_COUNTER = count(701)
ENTITY_COUNTER = count(1)
APP_STATE_LOCK = Lock()

COLLECTION_KEYS = (
    "users",
    "issues",
    "petitions",
    "polls",
    "meetings",
    "projects",
    "announcements",
    "promises",
    "notifications",
)

COLLECTION_SORT_KEYS = {
    "users": "createdAt",
    "issues": "updatedAt",
    "petitions": "createdAt",
    "polls": "updatedAt",
    "meetings": "updatedAt",
    "projects": "updatedAt",
    "announcements": "createdAt",
    "promises": "createdAt",
    "notifications": "createdAt",
}

ISSUE_STATUS_LABELS = {
    "open": "Open",
    "in_progress": "In Progress",
    "resolved": "Resolved",
}

CATEGORY_ASSIGNMENT = {
    "Roads": {
        "department": "Public Works Department",
        "desk": "Road Repair Cell",
    },
    "Water": {
        "department": "Water Supply & Sewage Board",
        "desk": "Pipeline Response Unit",
    },
    "Sanitation": {
        "department": "Sanitation & Solid Waste Department",
        "desk": "Rapid Cleanup Team",
    },
    "Safety": {
        "department": "Public Safety & Street Lighting Cell",
        "desk": "Safety Patrol Desk",
    },
    "General civic issue": {
        "department": "General Civic Operations Cell",
        "desk": "General Resolution Desk",
    },
}


def iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def generate_id(prefix: str) -> str:
    return f"{prefix}-{next(ENTITY_COUNTER)}-{int(datetime.now(timezone.utc).timestamp())}"


def default_app_state() -> dict[str, object]:
    return {
        "users": [],
        "issues": [],
        "petitions": [],
        "polls": [],
        "meetings": [],
        "projects": [],
        "announcements": [],
        "promises": [],
        "notifications": [],
        "counters": {
            "ticket": 2402,
        },
    }


def persist_app_state_unlocked() -> None:
    temp_path = APP_STATE_PATH.with_suffix(".tmp")
    temp_path.write_text(
        json.dumps(APP_STATE, ensure_ascii=True, indent=2),
        encoding="utf-8",
    )
    temp_path.replace(APP_STATE_PATH)


def load_app_state() -> dict[str, object]:
    if not APP_STATE_PATH.exists():
        return default_app_state()
    try:
        return normalize_app_state(json.loads(APP_STATE_PATH.read_text(encoding="utf-8")))
    except (OSError, json.JSONDecodeError):
        return default_app_state()


APP_STATE = default_app_state()

TICKETS = {
    "NS-2401": {
        "ticket": "NS-2401",
        "summary": "Overflowing garbage near Central Market East Gate.",
        "category": "Sanitation",
        "status": "Field team cleanup in progress",
        "eta": "Cleanup crew expected to close the request within 6 hours.",
        "priority": "high",
        "updated_at": datetime.now(timezone.utc).isoformat(),
    },
    "NS-2402": {
        "ticket": "NS-2402",
        "summary": "Pothole cluster near school crossing.",
        "category": "Roads",
        "status": "Queued for engineering review",
        "eta": "Inspection slot expected within 1 business day.",
        "priority": "medium",
        "updated_at": datetime.now(timezone.utc).isoformat(),
    },
}


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip().lower()


def parse_timestamp(value: object) -> datetime:
    if not isinstance(value, str) or not value:
        return datetime.min.replace(tzinfo=timezone.utc)
    try:
        if value.endswith("Z"):
            value = value[:-1] + "+00:00"
        parsed = datetime.fromisoformat(value)
        if parsed.tzinfo is None:
            return parsed.replace(tzinfo=timezone.utc)
        return parsed.astimezone(timezone.utc)
    except ValueError:
        return datetime.min.replace(tzinfo=timezone.utc)


def highest_ticket_number(issues: list[dict[str, object]]) -> int:
    highest = 2402
    for issue in issues:
        ticket = str(issue.get("ticket", ""))
        match = re.search(r"(\d+)$", ticket)
        if match:
            highest = max(highest, int(match.group(1)))
    return highest


def normalize_app_state(candidate: object) -> dict[str, object]:
    state = copy.deepcopy(default_app_state())
    if not isinstance(candidate, dict):
        return state

    for key in COLLECTION_KEYS:
        if isinstance(candidate.get(key), list):
            state[key] = candidate[key]

    counters = candidate.get("counters")
    if isinstance(counters, dict):
        try:
            state["counters"]["ticket"] = max(
                2402,
                int(counters.get("ticket", state["counters"]["ticket"])),
            )
        except (TypeError, ValueError):
            pass

    state["counters"]["ticket"] = max(
        int(state["counters"]["ticket"]),
        highest_ticket_number([item for item in state["issues"] if isinstance(item, dict)]),
    )
    return state


APP_STATE = load_app_state()


def merge_poll_item(base: dict[str, object], incoming: dict[str, object]) -> dict[str, object]:
    base_time = parse_timestamp(base.get("updatedAt") or base.get("createdAt"))
    incoming_time = parse_timestamp(incoming.get("updatedAt") or incoming.get("createdAt"))
    merged = copy.deepcopy(incoming if incoming_time >= base_time else base)
    options_by_id: dict[str, dict[str, object]] = {}

    for poll in (base, incoming):
        for raw_option in poll.get("options", []):
            if not isinstance(raw_option, dict):
                continue
            option_id = str(raw_option.get("id", "")).strip()
            if not option_id:
                continue
            existing = options_by_id.get(option_id)
            if existing is None:
                options_by_id[option_id] = {
                    "id": option_id,
                    "text": str(raw_option.get("text", "")).strip(),
                    "votes": [],
                }
                existing = options_by_id[option_id]

            existing_votes = [str(vote) for vote in existing.get("votes", []) if str(vote).strip()]
            seen_votes = set(existing_votes)
            for vote in raw_option.get("votes", []):
                vote_id = str(vote).strip()
                if vote_id and vote_id not in seen_votes:
                    existing_votes.append(vote_id)
                    seen_votes.add(vote_id)

            if incoming_time >= base_time and raw_option.get("text"):
                existing["text"] = str(raw_option.get("text", "")).strip()
            existing["votes"] = existing_votes

    merged["options"] = list(options_by_id.values())
    merged["updatedAt"] = max(base_time, incoming_time).isoformat()
    merged["createdAt"] = (
        str(base.get("createdAt", "")).strip()
        or str(incoming.get("createdAt", "")).strip()
        or merged["updatedAt"]
    )
    return merged


def merge_collection(
    current_items: list[object], incoming_items: list[object], sort_key: str, collection_key: str
) -> list[dict[str, object]]:
    merged: dict[str, dict[str, object]] = {}

    for raw_item in [*current_items, *incoming_items]:
        if not isinstance(raw_item, dict):
            continue
        item_id = str(raw_item.get("id", "")).strip()
        if not item_id:
            continue

        existing = merged.get(item_id)
        if existing is None:
            merged[item_id] = copy.deepcopy(raw_item)
            continue

        if collection_key == "polls":
            merged[item_id] = merge_poll_item(existing, raw_item)
            continue

        existing_time = parse_timestamp(existing.get(sort_key))
        incoming_time = parse_timestamp(raw_item.get(sort_key))
        if incoming_time >= existing_time:
            merged[item_id] = copy.deepcopy(raw_item)

    return list(merged.values())


def upsert_app_user_unlocked(candidate: dict[str, object]) -> None:
    user_id = str(candidate.get("id", "")).strip()
    if not user_id:
        return

    user_copy = copy.deepcopy(candidate)
    if not str(user_copy.get("createdAt", "")).strip():
        user_copy["createdAt"] = iso_now()

    for index, existing in enumerate(APP_STATE.get("users", [])):
        if isinstance(existing, dict) and str(existing.get("id", "")).strip() == user_id:
            APP_STATE["users"][index] = {
                **existing,
                **user_copy,
                "createdAt": str(existing.get("createdAt", "")).strip() or user_copy["createdAt"],
            }
            return

    APP_STATE["users"].append(user_copy)


def _issues_index(state: dict[str, object]) -> dict[str, dict[str, object]]:
    out: dict[str, dict[str, object]] = {}
    for item in state.get("issues", []):
        if isinstance(item, dict):
            iid = str(item.get("id", "")).strip()
            if iid:
                out[iid] = copy.deepcopy(item)
    return out


def _projects_index(state: dict[str, object]) -> dict[str, dict[str, object]]:
    out: dict[str, dict[str, object]] = {}
    for item in state.get("projects", []):
        if isinstance(item, dict):
            pid = str(item.get("id", "")).strip()
            if pid:
                out[pid] = copy.deepcopy(item)
    return out


def _citizen_user_ids(state: dict[str, object]) -> set[str]:
    return {
        str(u.get("id", "")).strip()
        for u in state.get("users", [])
        if isinstance(u, dict) and str(u.get("role", "")).strip() == "citizen" and str(u.get("id", "")).strip()
    }


def _notify_citizens_project_majority(project: dict[str, object], citizen_ids: set[str]) -> None:
    title = str(project.get("title") or "A project")
    for uid in citizen_ids:
        APP_STATE["notifications"].insert(
            0,
            push_app_notification(
                uid,
                f'Project "{title}" is now marked completed after a majority of citizens approved the work proof.',
            ),
        )


def _apply_issue_events_unlocked(before_issues: dict[str, dict[str, object]]) -> None:
    for issue in APP_STATE.get("issues", []):
        if not isinstance(issue, dict):
            continue
        iid = str(issue.get("id", "")).strip()
        if not iid:
            continue
        ticket = str(issue.get("ticket", "")).strip() or "ticket"
        category = str(issue.get("category", "civic issue")).strip()
        priority = str(issue.get("priority", "medium")).strip()

        if iid not in before_issues:
            for user in APP_STATE.get("users", []):
                if not isinstance(user, dict) or user.get("role") != "politician":
                    continue
                uid = str(user.get("id", "")).strip()
                if not uid:
                    continue
                APP_STATE["notifications"].insert(
                    0,
                    push_app_notification(
                        uid,
                        f"New citizen complaint {ticket} ({priority} · {category}) — please review now.",
                    ),
                )
            continue

        prev = before_issues[iid]
        prev_status = str(prev.get("status", "")).strip()
        new_status = str(issue.get("status", "")).strip()
        if prev_status != "resolved" and new_status == "resolved":
            created = issue.get("createdBy")
            reporter_id = (
                str(created.get("id", "")).strip()
                if isinstance(created, dict)
                else ""
            )
            if reporter_id:
                APP_STATE["notifications"].insert(
                    0,
                    push_app_notification(
                        reporter_id,
                        f"Your complaint {ticket} was marked resolved by your representative and removed from the active desk list.",
                    ),
                )


def _reevaluate_projects_unlocked(before_projects: dict[str, dict[str, object]]) -> None:
    citizen_ids = _citizen_user_ids(APP_STATE)

    for project in APP_STATE.get("projects", []):
        if not isinstance(project, dict):
            continue
        pid = str(project.get("id", "")).strip()
        old = before_projects.get(pid, {}) if pid else {}
        old_st = str(old.get("status", "")).strip()

        votes_raw = project.get("completionVotes")
        if not isinstance(votes_raw, dict):
            votes_raw = {}
        approve = 0
        reject = 0
        for uid, verdict in votes_raw.items():
            uids = str(uid).strip()
            if uids not in citizen_ids:
                continue
            if verdict == "approve":
                approve += 1
            elif verdict == "reject":
                reject += 1

        photo = str(project.get("completionPhotoDataUrl") or "").strip()
        status = str(project.get("status") or "").strip()
        majority = approve > reject and approve >= 1

        if status == "completed" and not (photo and majority):
            project["status"] = "pending_verification" if photo else "active"
            try:
                pr = int(project.get("progress") or 0)
            except (TypeError, ValueError):
                pr = 0
            if pr >= 100:
                project["progress"] = 99
            status = str(project.get("status") or "").strip()

        if status == "pending_verification":
            if not photo:
                project["status"] = "active"
                status = "active"
            elif majority:
                project["status"] = "completed"
                project["progress"] = 100
                if old_st != "completed":
                    _notify_citizens_project_majority(project, citizen_ids)
                status = str(project.get("status") or "").strip()

        final_st = str(project.get("status") or "").strip()
        if final_st == "pending_verification" and photo:
            if old_st not in ("pending_verification", "completed"):
                title = str(project.get("title") or "A project")
                for cuid in citizen_ids:
                    APP_STATE["notifications"].insert(
                        0,
                        push_app_notification(
                            cuid,
                            f'New completion proof for "{title}" — please review and vote (majority approves).',
                        ),
                    )


def merge_app_state(candidate: object) -> dict[str, object]:
    global APP_STATE

    incoming = normalize_app_state(candidate)
    with APP_STATE_LOCK:
        APP_STATE = normalize_app_state(APP_STATE)
        before_issues = _issues_index(APP_STATE)
        before_projects = _projects_index(APP_STATE)
        for key in COLLECTION_KEYS:
            APP_STATE[key] = merge_collection(
                APP_STATE.get(key, []),
                incoming.get(key, []),
                COLLECTION_SORT_KEYS[key],
                key,
            )
        APP_STATE["counters"]["ticket"] = max(
            int(APP_STATE["counters"]["ticket"]),
            int(incoming["counters"]["ticket"]),
            highest_ticket_number(APP_STATE["issues"]),
        )
        _apply_issue_events_unlocked(before_issues)
        _reevaluate_projects_unlocked(before_projects)
        persist_app_state_unlocked()
        return copy.deepcopy(APP_STATE)


def get_app_state_snapshot() -> dict[str, object]:
    with APP_STATE_LOCK:
        normalized = normalize_app_state(APP_STATE)
        return copy.deepcopy(normalized)


def store_has_data(store: dict[str, object]) -> bool:
    return any(bool(store.get(key)) for key in COLLECTION_KEYS)


def push_app_notification(user_id: str, message: str) -> dict[str, object]:
    return {
        "id": generate_id("note"),
        "userId": user_id,
        "message": message,
        "read": False,
        "createdAt": iso_now(),
    }


def locate_phrase(message: str) -> tuple[str, str]:
    lowered = normalize(message)
    match = re.search(r"\b(?:near|at|in|around)\s+([a-z0-9 ,.-]{3,80})", lowered)
    if not match:
        return "", ""

    location = summarize(match.group(1), limit=56)
    ward_match = re.search(r"\bward\s*\d+\b", location, re.IGNORECASE)
    return (ward_match.group(0).title() if ward_match else "", location.title())


def build_issue_from_chat(message: str, current_user: dict[str, object] | None) -> dict[str, object]:
    category = detect_category(message)
    priority = detect_priority(message)
    ward, location = locate_phrase(message)
    assignment = CATEGORY_ASSIGNMENT.get(category, CATEGORY_ASSIGNMENT["General civic issue"])
    now = iso_now()

    with APP_STATE_LOCK:
        if isinstance(current_user, dict):
            upsert_app_user_unlocked(current_user)

        APP_STATE["counters"]["ticket"] = max(
            int(APP_STATE["counters"]["ticket"]),
            highest_ticket_number(APP_STATE["issues"]),
        ) + 1
        ticket = f"NS-{APP_STATE['counters']['ticket']}"
        issue = {
            "id": generate_id("issue"),
            "ticket": ticket,
            "title": summarize(message, limit=64),
            "category": category,
            "priority": priority,
            "ward": ward,
            "location": location,
            "constituency": str(current_user.get("constituency", "")).strip() if isinstance(current_user, dict) else "",
            "contact": "",
            "description": message.strip(),
            "department": assignment["department"],
            "assignedDesk": assignment["desk"],
            "status": "open",
            "createdAt": now,
            "updatedAt": now,
            "createdBy": {
                "id": str(current_user.get("id", "chat-user")) if isinstance(current_user, dict) else "chat-user",
                "name": str(current_user.get("name", "Citizen")) if isinstance(current_user, dict) else "Citizen",
                "email": str(current_user.get("email", "")) if isinstance(current_user, dict) else "",
            },
            "timeline": [
                {"at": now, "actor": "Support chat", "note": "Complaint registered through the chat window."},
                {"at": now, "actor": "System", "note": f"Assigned to {assignment['department']} ({assignment['desk']})."},
            ],
        }
        APP_STATE["issues"].insert(0, issue)

        if isinstance(current_user, dict) and current_user.get("id"):
            APP_STATE["notifications"].insert(
                0,
                push_app_notification(
                    str(current_user["id"]),
                    f"{ticket} was submitted and routed to {assignment['desk']}.",
                ),
            )

        for user in APP_STATE["users"]:
            if isinstance(user, dict) and user.get("role") == "politician" and user.get("id"):
                APP_STATE["notifications"].insert(
                    0,
                    push_app_notification(
                        str(user["id"]),
                        f"New {priority} {category.lower()} issue {ticket} needs review.",
                    ),
                )

        persist_app_state_unlocked()
        return copy.deepcopy(issue)


def includes_any(text: str, keywords: tuple[str, ...]) -> bool:
    return any(keyword in text for keyword in keywords)


def summarize(text: str, limit: int = 88) -> str:
    compact = re.sub(r"\s+", " ", text).strip()
    if len(compact) <= limit:
        return compact
    return f"{compact[: limit - 3].rstrip()}..."


def detect_intent(message: str) -> str:
    text = normalize(message)

    if includes_any(text, ("emergency", "fire", "ambulance", "police", "medical", "urgent help", "unsafe")):
        return "emergency"
    if includes_any(text, ("track", "status", "ticket", "complaint number", "case id", "reference number")):
        return "tracking"
    if includes_any(
        text,
        (
            "document",
            "documents",
            "certificate",
            "address proof",
            "residence proof",
            "id proof",
            "license",
            "passport",
            "aadhaar",
        ),
    ):
        return "documents"
    if includes_any(text, ("callback", "call me", "talk to agent", "talk to human", "representative", "operator")):
        return "callback"
    if includes_any(text, ("office hours", "timing", "hours", "open today", "working hours")):
        return "hours"
    if includes_any(text, ("bill", "billing", "property tax", "water bill", "payment", "pay tax")):
        return "billing"
    if includes_any(
        text,
        (
            "complaint",
            "report",
            "issue",
            "problem",
            "pothole",
            "streetlight",
            "water leak",
            "garbage",
            "drain",
            "sewer",
            "sanitation",
            "road",
            "electricity",
        ),
    ):
        return "complaint"
    if includes_any(text, ("thank you", "thanks", "appreciate it")):
        return "gratitude"
    if includes_any(text, ("hello", "hi", "hey", "good morning", "good evening")):
        return "greeting"
    return "general"


def extract_ticket_number(message: str) -> str | None:
    match = re.search(r"((?:NS|CP)[-\s]?\d{4,6}|#\d{4,6}|\b\d{4,6}\b)", message, re.IGNORECASE)
    if not match:
        return None

    raw = match.group(1).upper().replace(" ", "").replace("#", "")
    if raw.startswith("NS-"):
        return raw
    if raw.startswith("NS"):
        return f"NS-{raw[2:]}"
    if raw.startswith("CP-"):
        return f"NS-{raw[3:]}"
    if raw.startswith("CP"):
        return f"NS-{raw[2:]}"
    return f"NS-{raw}"


def detect_category(message: str) -> str:
    text = normalize(message)
    mapping = (
        ("Water", ("water", "leak", "pipeline", "supply")),
        ("Roads", ("road", "pothole", "street", "footpath")),
        ("Lighting", ("streetlight", "light", "electric")),
        ("Sanitation", ("garbage", "drain", "sewer", "sanitation")),
        ("Safety", ("unsafe", "accident", "danger", "security")),
    )
    for label, keywords in mapping:
        if includes_any(text, keywords):
            return label
    return "General civic issue"


def detect_priority(message: str) -> str:
    text = normalize(message)
    if includes_any(text, ("urgent", "critical", "immediately", "unsafe", "danger")):
        return "high"
    if includes_any(text, ("minor", "routine", "whenever")):
        return "low"
    return "medium"


def create_ticket(message: str) -> dict[str, str]:
    ticket = f"NS-{next(TICKET_COUNTER)}"
    priority = detect_priority(message)
    category = detect_category(message)

    if priority == "high":
        status = "Priority dispatch initiated"
        eta = "Escalation desk review expected within 30 minutes."
    else:
        status = "Queued for triage"
        eta = "Routing review expected within 2 hours."

    record = {
        "ticket": ticket,
        "summary": summarize(message),
        "category": category,
        "status": status,
        "eta": eta,
        "priority": priority,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    TICKETS[ticket] = record
    return record


def schedule_callback() -> str:
    return f"CALL-{next(CALLBACK_COUNTER)}"


def quick_replies(intent: str) -> list[str]:
    replies = {
        "complaint": [
            "Track ticket NS-2401",
            "Book a callback with support",
            "What documents do I need?",
        ],
        "tracking": [
            "Track ticket NS-2401",
            "Report a sanitation issue",
            "Office hours today",
        ],
        "documents": [
            "Address proof checklist",
            "Book a callback with support",
            "Office hours today",
        ],
        "callback": [
            "Talk to a human",
            "Track ticket NS-2401",
            "Office hours today",
        ],
        "billing": [
            "How do I pay water bill?",
            "Property tax help",
            "Book a callback with support",
        ],
        "hours": [
            "Office hours today",
            "Book a callback with support",
            "Track ticket NS-2401",
            ],
        "emergency": [
            "Emergency numbers",
            "Nearest support desk",
            "Book a callback with support",
        ],
    }
    return replies.get(intent, ["Report a civic issue", "Track ticket NS-2401", "What documents do I need?"])


def issue_status_text(issue: dict[str, object]) -> str:
    status = str(issue.get("status", "")).strip()
    return ISSUE_STATUS_LABELS.get(status, status or "Open")


def find_issue_by_ticket(ticket: str) -> dict[str, object] | None:
    with APP_STATE_LOCK:
        for issue in APP_STATE.get("issues", []):
            if isinstance(issue, dict) and str(issue.get("ticket", "")).upper() == ticket:
                return copy.deepcopy(issue)
    legacy = TICKETS.get(ticket)
    return copy.deepcopy(legacy) if legacy else None


def build_tracking_reply(message: str) -> dict[str, object]:
    ticket = extract_ticket_number(message)
    if not ticket:
        return {
            "intent": "tracking",
            "reply": "Share the complaint number in the format `NS-2401` and I will check its current stage and ETA.",
            "quickReplies": quick_replies("tracking"),
        }

    record = find_issue_by_ticket(ticket)
    if not record:
        return {
            "intent": "tracking",
            "reply": (
                f"I could not find {ticket} in the current session. Verify the number or create a fresh complaint and I "
                "will return the new reference immediately."
            ),
            "quickReplies": quick_replies("tracking"),
        }

    return {
        "intent": "tracking",
        "reply": (
            f"{ticket} is currently `{issue_status_text(record)}` under `{record.get('category', 'General civic issue')}`. "
            f"Summary: {record.get('description') or record.get('summary') or record.get('title') or 'No summary available.'}"
        ),
        "quickReplies": quick_replies("tracking"),
    }


def build_documents_reply() -> dict[str, object]:
    return {
        "intent": "documents",
        "reply": (
            "For basic address-proof workflows, keep three items ready: a government photo ID, a recent utility bill or "
            "rental agreement, and one recent passport-size photo. If the request is ward-specific, carry a printed "
            "application copy and the latest mobile number linked to your ID."
        ),
        "quickReplies": quick_replies("documents"),
    }


def build_callback_reply() -> dict[str, object]:
    reference = schedule_callback()
    return {
        "intent": "callback",
        "reply": (
            f"I have prepared a callback request with reference `{reference}`. Keep your phone available during office "
            "hours and be ready with the complaint or document details you want reviewed."
        ),
        "quickReplies": quick_replies("callback"),
    }


def build_hours_reply() -> dict[str, object]:
    return {
        "intent": "hours",
        "reply": (
            "Citizen support desks typically operate from 10:00 AM to 6:00 PM, Monday through Saturday. The chatbot "
            "remains available after hours for intake, ticket lookup, and callback requests."
        ),
        "quickReplies": quick_replies("hours"),
    }


def build_billing_reply() -> dict[str, object]:
    return {
        "intent": "billing",
        "reply": (
            "For utility or civic bill questions, keep the consumer number or property ID ready first. I can guide the "
            "next step, but a human review is better if the issue involves duplicate billing, refund claims, or disputed "
            "arrears."
        ),
        "quickReplies": quick_replies("billing"),
    }


def build_emergency_reply() -> dict[str, object]:
    return {
        "intent": "emergency",
        "reply": (
            "If anyone is in immediate danger, call emergency services first: `112` for national emergency support. "
            "Use the chatbot only after the urgent risk is handled, or ask me for the nearest support desk."
        ),
        "quickReplies": quick_replies("emergency"),
    }


def build_complaint_reply(message: str, current_user: dict[str, object] | None) -> dict[str, object]:
    text = normalize(message)
    if includes_any(text, ("how do i", "how to", "file a complaint", "register complaint", "steps")):
        return {
            "intent": "complaint",
            "reply": (
                "To register a complaint, send the issue type, exact location or landmark, and a short description of the "
                "problem. If the case is urgent, mention that clearly so I can raise the priority."
            ),
            "quickReplies": quick_replies("complaint"),
        }

    if text in {"report a civic issue", "report issue", "complaint", "issue"} or len(text.split()) < 4:
        return {
            "intent": "complaint",
            "reply": (
                "Share a few more details so I can create the ticket properly: category, location, and what is happening "
                "right now."
            ),
            "quickReplies": quick_replies("complaint"),
        }

    record = build_issue_from_chat(message, current_user)
    return {
        "intent": "complaint",
        "reply": (
            f"I created complaint `{record['ticket']}` under `{record['category']}` with priority `{record['priority']}`. "
            f"Current stage: `{issue_status_text(record)}`. It is now visible in your issue list and routed to `{record['assignedDesk']}`."
        ),
        "quickReplies": quick_replies("complaint"),
    }


def build_general_reply(message: str) -> dict[str, object]:
    return {
        "intent": "general",
            "reply": (
                "I can help with complaint intake, ticket tracking, document checklists, office hours, billing guidance, "
                "and callback requests. Ask a direct task, for example: `Track ticket NS-2401` or `Report a water leak`."
            ),
            "quickReplies": quick_replies(detect_intent(message)),
        }


def build_chat_response(message: str, current_user: dict[str, object] | None = None) -> dict[str, object]:
    intent = detect_intent(message)

    if intent == "emergency":
        payload = build_emergency_reply()
    elif intent == "tracking":
        payload = build_tracking_reply(message)
    elif intent == "documents":
        payload = build_documents_reply()
    elif intent == "callback":
        payload = build_callback_reply()
    elif intent == "hours":
        payload = build_hours_reply()
    elif intent == "billing":
        payload = build_billing_reply()
    elif intent == "complaint":
        payload = build_complaint_reply(message, current_user)
    elif intent == "gratitude":
        payload = {
            "intent": "gratitude",
            "reply": "You can continue with another task whenever you are ready. I can track tickets or prepare the next request.",
            "quickReplies": ["Track ticket NS-2401", "Report a civic issue", "Office hours today"],
        }
    elif intent == "greeting":
        payload = {
            "intent": "greeting",
            "reply": (
                "Hello. Ask for a complaint number, report a civic issue, request documents, or schedule a callback. "
                "I will route you to the right next step."
            ),
            "quickReplies": ["Report a civic issue", "Track ticket NS-2401", "What documents do I need?"],
        }
    else:
        payload = build_general_reply(message)

    payload["statusLine"] = "Help desk available."
    payload["store"] = get_app_state_snapshot()
    return payload


class AppHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE_DIR), **kwargs)

    def end_headers(self) -> None:
        if not any(b"Cache-Control:" in header for header in getattr(self, "_headers_buffer", [])):
            self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, format: str, *args) -> None:
        # Some launchers detach or close stderr. Logging must not break request handling.
        try:
            super().log_message(format, *args)
        except Exception:
            return

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path == "/api/health":
            self.send_json(
                {
                    "name": "NagarikSetu service",
                    "status": "ok",
                    "port": self.server.server_port,
                    "startedAt": SERVER_STARTED_AT,
                }
            )
            return

        if parsed.path == "/api/app-state":
            self.send_json(get_app_state_snapshot())
            return

        if parsed.path == "/":
            self.path = "/index.html"

        super().do_GET()

    def do_POST(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path not in {"/api/chat", "/api/app-state"}:
            self.send_error(HTTPStatus.NOT_FOUND, "Endpoint not found")
            return

        try:
            content_length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            content_length = 0

        raw_body = self.rfile.read(content_length)
        try:
            payload = json.loads(raw_body.decode("utf-8") or "{}")
        except json.JSONDecodeError:
            self.send_json({"error": "Invalid JSON payload."}, status=HTTPStatus.BAD_REQUEST)
            return

        if parsed.path == "/api/app-state":
            snapshot = merge_app_state(payload)
            self.send_json(snapshot)
            return

        message = str(payload.get("message", "")).strip()
        if not message:
            self.send_json({"error": "Message is required."}, status=HTTPStatus.BAD_REQUEST)
            return

        current_user = payload.get("currentUser")
        response = build_chat_response(
            message,
            current_user if isinstance(current_user, dict) else None,
        )
        self.send_json(response)

    def send_json(self, payload: dict[str, object], status: HTTPStatus = HTTPStatus.OK) -> None:
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)


class AppServer(ThreadingHTTPServer):
    daemon_threads = True


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Serve the NagarikSetu web app.")
    parser.add_argument("--host", default="127.0.0.1", help="Host interface to bind.")
    parser.add_argument("--port", type=int, default=8000, help="Port to listen on.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    try:
        with AppServer((args.host, args.port), AppHandler) as server:
            print(f"NagarikSetu running at http://{args.host}:{args.port}", flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                print("\nShutting down server.", flush=True)
    except OSError as exc:
        print(
            f"Could not start NagarikSetu on http://{args.host}:{args.port}: {exc}",
            flush=True,
        )
        print(
            "If another process is already using that port, stop it or run "
            f"`python server.py --port {args.port + 1}`.",
            flush=True,
        )
        raise SystemExit(1) from exc


if __name__ == "__main__":
    main()
