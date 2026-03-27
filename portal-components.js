import React from "https://esm.sh/react@18.3.1";
import htm from "https://esm.sh/htm@3.1.1";

import {
  ANNOUNCEMENT_PRIORITY_LABELS,
  DELHI_VIEWBOX,
  ISSUE_STATUS_LABELS,
  LEAFLET_CSS_URL,
  LEAFLET_JS_URL,
  MAPS_DEFAULT_CENTER,
  MEETING_STATUS_LABELS,
  NOMINATIM_SEARCH_URL,
  PETITION_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  WORK_MAP_SCOPE_LABELS,
} from "./constants.js";
import {
  announcementTone,
  formatClock,
  formatRelativeTime,
  issueTone,
  meetingTone,
  petitionTone,
  priorityTone,
  projectTone,
} from "./portal-helpers.js";
import { capitalize, escapeHtml, formatCurrency, formatDate, formatDateTime, pollClosed, pollTotalVotes, userVote } from "./utils.js";

const html = htm.bind(React.createElement);
const { useEffect, useRef, useState, useCallback } = React;
let leafletLoader = null;
const geocodeCache = new Map();

function ensureLeafletAssets() {
  if (!document.querySelector(`link[href="${LEAFLET_CSS_URL}"]`)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = LEAFLET_CSS_URL;
    document.head.append(link);
  }

  if (window.L) {
    return Promise.resolve(window.L);
  }

  if (!leafletLoader) {
    leafletLoader = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = LEAFLET_JS_URL;
      script.async = true;
      script.onload = () => resolve(window.L);
      script.onerror = () => reject(new Error("Unable to load Leaflet."));
      document.head.append(script);
    });
  }

  return leafletLoader;
}

async function geocodeDelhiLocation(label) {
  const query = String(label || "").trim();
  if (!query) {
    return null;
  }
  if (geocodeCache.has(query)) {
    return geocodeCache.get(query);
  }

  const params = new URLSearchParams({
    format: "jsonv2",
    limit: "1",
    bounded: "1",
    countrycodes: "in",
    viewbox: `${DELHI_VIEWBOX.west},${DELHI_VIEWBOX.north},${DELHI_VIEWBOX.east},${DELHI_VIEWBOX.south}`,
    q: `${query}, Delhi, India`,
  });

  try {
    const response = await fetch(`${NOMINATIM_SEARCH_URL}?${params.toString()}`, {
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`Geocoding failed with status ${response.status}`);
    }
    const results = await response.json();
    const first = Array.isArray(results) ? results[0] : null;
    const point = first
      ? {
          lat: Number(first.lat),
          lng: Number(first.lon),
        }
      : null;
    geocodeCache.set(query, point);
    return point;
  } catch (error) {
    geocodeCache.set(query, null);
    return null;
  }
}

export function TonePill({ tone = "neutral", children }) {
  return html`<span className=${`pill pill--${tone}`}>${children}</span>`;
}

export function CardHeader({ eyebrow, title, meta, actions }) {
  return html`
    <div className="card__header">
      <div>
        ${eyebrow ? html`<p className="eyebrow">${eyebrow}</p>` : null}
        <h3>${title}</h3>
        ${meta ? html`<p className="muted">${meta}</p>` : null}
      </div>
      ${actions ? html`<div className="card__actions">${actions}</div>` : null}
    </div>
  `;
}

export function SectionCard({ eyebrow, title, meta, actions, className = "", children }) {
  return html`
    <section className=${`card ${className}`.trim()}>
      <${CardHeader} eyebrow=${eyebrow} title=${title} meta=${meta} actions=${actions} />
      <div className="card__body">${children}</div>
    </section>
  `;
}

export function StatCard({ label, value, detail, tone = "neutral" }) {
  const displayRef = useRef(null);
  const numValue = parseFloat(String(value).replace(/[^0-9.]/g, ""));
  const isNumeric = !isNaN(numValue) && String(value).match(/^[\d,.₹%]+$/);

  useEffect(() => {
    if (!isNumeric || !displayRef.current || numValue === 0) return;
    const duration = 900;
    const start = performance.now();
    const el = displayRef.current;
    const prefix = String(value).replace(/[\d,.]+/, "").split(".")[0].replace(/\d/g, "");
    function step(now) {
      const progress = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(eased * numValue);
      el.textContent = isNaN(current) ? value : current.toLocaleString("en-IN");
      if (progress < 1) requestAnimationFrame(step);
      else el.textContent = value;
    }
    requestAnimationFrame(step);
  }, [value]);

  return html`
    <article className=${`stat-card stat-card--${tone}`}>
      <p className="stat-card__label">${label}</p>
      <strong ref=${displayRef}>${value}</strong>
      <p>${detail}</p>
    </article>
  `;
}

export function Field({ label, hint, children }) {
  return html`
    <label className="field">
      <span className="field__label">${label}</span>
      ${children}
      ${hint ? html`<small>${hint}</small>` : null}
    </label>
  `;
}

export function SectionTabs({ tabs, active, onChange }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const activeTab = tabs.find((t) => t.id === active);

  function handleSelect(id) {
    onChange(id);
    setDrawerOpen(false);
  }

  return html`
    <div className="section-tabs-wrapper">
      <div className="section-tabs">
        <button
          className="tabs-hamburger"
          type="button"
          onClick=${() => setDrawerOpen((o) => !o)}
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="3" y1="6"  x2="21" y2="6"  />
            <line x1="3" y1="12" x2="21" y2="12" />
            <line x1="3" y1="18" x2="21" y2="18" />
          </svg>
          ${activeTab?.label || "Menu"}
        </button>
        <div className=${`tabs-inner ${drawerOpen ? "is-open" : ""}`}>
          ${tabs.map(
            (tab) => html`
              <button
                key=${tab.id}
                className=${`tab-chip ${active === tab.id ? "is-active" : ""}`}
                type="button"
                onClick=${() => handleSelect(tab.id)}
              >
                ${tab.label}
              </button>
            `
          )}
        </div>
      </div>
      ${drawerOpen
        ? html`
            <div className="tabs-drawer">
              ${tabs.map(
                (tab) => html`
                  <button
                    key=${tab.id}
                    className=${`tab-chip ${active === tab.id ? "is-active" : ""}`}
                    type="button"
                    onClick=${() => handleSelect(tab.id)}
                  >
                    ${tab.label}
                  </button>
                `
              )}
            </div>
          `
        : null}
    </div>
  `;
}

export function EmptyState({ title, text }) {
  return html`
    <div className="empty-card">
      <h4>${title}</h4>
      <p>${text}</p>
    </div>
  `;
}

export function ToastHost({ toasts }) {
  return html`
    <div className="toast-host" aria-live="polite">
      ${toasts.map(
        (toast) => html`
          <div key=${toast.id} className=${`toast toast--${toast.kind}`}>
            ${toast.message}
          </div>
        `
      )}
    </div>
  `;
}

function BellIcon() {
  return html`
    <svg viewBox="0 0 24 24" aria-hidden="true" className="menu-icon">
      <path
        d="M12 3.5a4 4 0 0 0-4 4v1.1c0 .8-.2 1.7-.7 2.4l-1.6 2.6a1 1 0 0 0 .9 1.5h10.8a1 1 0 0 0 .9-1.5l-1.6-2.6a4.6 4.6 0 0 1-.7-2.4V7.5a4 4 0 0 0-4-4Z"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
      <path
        d="M9.7 18.2a2.7 2.7 0 0 0 4.6 0"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
    </svg>
  `;
}

function AccountIcon() {
  return html`
    <svg viewBox="0 0 24 24" aria-hidden="true" className="menu-icon">
      <circle cx="12" cy="8" r="3.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path
        d="M5.8 18.4a6.5 6.5 0 0 1 12.4 0"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.8"
      />
    </svg>
  `;
}

export function NotificationPanel({ open, unreadCount, items, onToggle, onMarkAllRead }) {
  return html`
    <div className="icon-menu">
      <button className=${`icon-button ${open ? "is-active" : ""}`} type="button" onClick=${onToggle} aria-label="Notifications">
        <${BellIcon} />
        ${unreadCount > 0 ? html`<span className="icon-badge">${unreadCount > 99 ? "99+" : unreadCount}</span>` : null}
      </button>
      ${
        open
          ? html`
              <div className="menu-panel notification-panel">
                <div className="notification-panel__head">
                  <strong>Notifications</strong>
                  <button className="mini-button" type="button" onClick=${onMarkAllRead}>
                    Mark all read
                  </button>
                </div>
                <div className="notification-list">
                  ${
                    items.length
                      ? items.map(
                          (item) => html`
                            <article key=${item.id} className=${`notification-item ${item.read ? "" : "is-unread"}`.trim()}>
                              <p>${item.message}</p>
                              <span>${formatRelativeTime(item.createdAt)}</span>
                            </article>
                          `
                        )
                      : html`<${EmptyState} title="No notifications" text="You are caught up." />`
                  }
                </div>
              </div>
            `
          : null
      }
    </div>
  `;
}

export function AccountMenu({ open, user, onToggle, onExport, onLogout }) {
  const initials = String(user?.name || "User")
    .split(" ")
    .map((part) => part[0] || "")
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return html`
    <div className="icon-menu">
      <button className=${`icon-button icon-button--avatar ${open ? "is-active" : ""}`} type="button" onClick=${onToggle} aria-label="Account">
        <span className="avatar-badge">${initials}</span>
      </button>
      ${
        open
          ? html`
              <div className="menu-panel account-menu">
                <div className="account-menu__head">
                  <div className="account-menu__icon">
                    <${AccountIcon} />
                  </div>
                  <div>
                    <strong>${user.name}</strong>
                    <p>${user.email}</p>
                  </div>
                </div>
                <div className="account-menu__details">
                  <div>
                    <span>Role</span>
                    <strong>${capitalize(user.role)}</strong>
                  </div>
                  <div>
                    <span>Constituency</span>
                    <strong>${user.constituency || "New Delhi"}</strong>
                  </div>
                </div>
                <div className="account-menu__actions">
                  <button className="mini-button" type="button" onClick=${onExport}>
                    Export issues
                  </button>
                  <button className="mini-button" type="button" onClick=${onLogout}>
                    Logout
                  </button>
                </div>
              </div>
            `
          : null
      }
    </div>
  `;
}

export function LauncherIcon() {
  return html`
    <svg viewBox="0 0 72 72" aria-hidden="true" className="launcher-icon">
      <defs>
        <linearGradient id="iconShell" x1="0%" x2="100%" y1="0%" y2="100%">
          <stop offset="0%" stopColor="#f97316" />
          <stop offset="100%" stopColor="#ea580c" />
        </linearGradient>
        <linearGradient id="iconFace" x1="0%" x2="100%" y1="0%" y2="100%">
          <stop offset="0%" stopColor="#dbeafe" />
          <stop offset="100%" stopColor="#93c5fd" />
        </linearGradient>
      </defs>
      <path
        d="M36 10c10 0 18 7.9 18.4 17.9l.1 2.1v6.3c3.8 2.3 6.3 6.4 6.3 11.4 0 7.5-6.1 13.6-13.6 13.6H24.8c-7.5 0-13.6-6.1-13.6-13.6 0-5 2.5-9.2 6.3-11.4V30c0-10.5 8.1-20 18.5-20Z"
        fill="url(#iconShell)"
      />
      <rect x="20" y="24" width="32" height="16" rx="8" fill="url(#iconFace)" />
      <circle cx="30" cy="32" r="3.2" fill="#0f172a" />
      <circle cx="42" cy="32" r="3.2" fill="#0f172a" />
      <path d="M29 46c2.1 1.9 4.4 2.8 7 2.8s4.9-.9 7-2.8" fill="none" stroke="#fff7ed" strokeLinecap="round" strokeWidth="3" />
      <path d="M36 9v7" fill="none" stroke="#fdba74" strokeLinecap="round" strokeWidth="4" />
      <circle cx="36" cy="8" r="4" fill="#fde68a" />
    </svg>
  `;
}

export function ChatMessage({ message, onPromptSelect }) {
  return html`
    <article className=${`message-card ${message.role === "assistant" ? "assistant" : "user"}`}>
      <div className="message-card__meta">
        <span>${message.role === "assistant" ? "Support Desk" : "You"}</span>
        <time dateTime=${new Date(message.timestamp).toISOString()}>${formatClock(new Date(message.timestamp))}</time>
      </div>
      <p className="message-card__content">${message.content}</p>
      ${message.intent ? html`<span className="message-intent">${message.intent}</span>` : null}
      ${
        message.role === "assistant" && Array.isArray(message.suggestions) && message.suggestions.length
          ? html`
              <div className="prompt-row">
                ${message.suggestions.map(
                  (prompt) => html`
                    <button
                      key=${prompt}
                      className="prompt-chip"
                      type="button"
                      onClick=${() => onPromptSelect(prompt)}
                    >
                      ${prompt}
                    </button>
                  `
                )}
              </div>
            `
          : null
      }
    </article>
  `;
}

export function IssueCard({ issue, canUpdateStatus, onStatusChange, onTrack, onComment, canSelect, isSelected, onToggleSelect }) {
  const [commentText, setCommentText] = useState("");

  function submitComment(e) {
    e.preventDefault();
    if (!commentText.trim() || !onComment) return;
    onComment(issue.id, commentText);
    setCommentText("");
  }

  return html`
    <article className="list-card">
      <div className="list-card__head">
        <div className="list-card__title-block">
          <div className="list-card__badges">
            ${canSelect
              ? html`<input
                  type="checkbox"
                  className="issue-select-check"
                  checked=${isSelected}
                  onChange=${() => onToggleSelect(issue.id)}
                />`
              : null}
            <strong className="ticket">${issue.ticket}</strong>
            <${TonePill} tone=${issueTone(issue.status)}>${ISSUE_STATUS_LABELS[issue.status]}</${TonePill}>
            <${TonePill} tone=${priorityTone(issue.priority)}>${capitalize(issue.priority)}</${TonePill}>
          </div>
          <h4>${issue.title}</h4>
          <p className="muted">${[issue.category, issue.ward, issue.location].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="muted">${formatDateTime(issue.updatedAt)}</span>
      </div>
      ${issue.photoDataUrl
        ? html`<img src=${issue.photoDataUrl} alt="Attached photo" className="photo-thumb" />`
        : null}
      <p className="list-card__copy">${issue.description}</p>
      <div className="mini-grid">
        <div>
          <span>Assigned desk</span>
          <strong>${issue.assignedDesk}</strong>
        </div>
        <div>
          <span>Department</span>
          <strong>${issue.department}</strong>
        </div>
        <div>
          <span>Reporter</span>
          <strong>${issue.createdBy.name}</strong>
        </div>
        <div>
          <span>Contact</span>
          <strong>${issue.contact || "Not shared"}</strong>
        </div>
      </div>
      <div className="timeline">
        ${issue.timeline.slice(-4).map(
          (entry) => html`
            <div key=${`${issue.id}-${entry.at}-${entry.actor}`} className="timeline__item">
              <span>${formatDateTime(entry.at)}</span>
              <div>
                <strong>${entry.actor}</strong>
                <p>${entry.note}</p>
              </div>
            </div>
          `
        )}
      </div>
      <div className="action-row">
        ${
          onTrack
            ? html`
                <button className="button button--ghost" type="button" onClick=${() => onTrack(issue.ticket)}>
                  Track issue
                </button>
              `
            : null
        }
        ${
          canUpdateStatus
            ? html`
                <div className="segmented-actions">
                  ${Object.entries(ISSUE_STATUS_LABELS).map(
                    ([status, label]) => html`
                      <button
                        key=${status}
                        className=${`mini-button ${issue.status === status ? "is-active" : ""}`}
                        type="button"
                        disabled=${issue.status === status}
                        onClick=${() => onStatusChange(issue.id, status)}
                      >
                        ${label}
                      </button>
                    `
                  )}
                </div>
              `
            : null
        }
      </div>
      ${onComment && issue.status !== "resolved"
        ? html`
            <form className="comment-form" onSubmit=${submitComment}>
              <input
                type="text"
                placeholder="Add a follow-up comment…"
                value=${commentText}
                onInput=${(e) => setCommentText(e.target.value)}
                autocomplete="off"
              />
              <button className="mini-button" type="submit">Add</button>
            </form>
          `
        : null}
    </article>
  `;
}

export function PetitionCard({ petition, currentUser, onSupport, onReview }) {
  const canSupport =
    currentUser?.role === "citizen" &&
    petition.status === "open" &&
    !petition.supporters.includes(currentUser.id);
  const canReview = currentUser?.role === "politician" && petition.status === "open";

  return html`
    <article className="list-card">
      <div className="list-card__head">
        <div className="list-card__title-block">
          <div className="list-card__badges">
            <${TonePill} tone=${petitionTone(petition.status)}>${PETITION_STATUS_LABELS[petition.status]}</${TonePill}>
            <${TonePill} tone="neutral">${petition.supporters.length} supporters</${TonePill}>
          </div>
          <h4>${petition.title}</h4>
          <p className="muted">${petition.category} · Created ${formatDateTime(petition.createdAt)}</p>
        </div>
      </div>
      <p className="list-card__copy">${petition.details}</p>
      <div className="mini-grid">
        <div>
          <span>Created by</span>
          <strong>${petition.createdBy.name}</strong>
        </div>
        <div>
          <span>Reviewed by</span>
          <strong>${petition.reviewedBy || "Pending review"}</strong>
        </div>
      </div>
      <div className="action-row">
        ${
          canSupport
            ? html`
                <button className="button button--ghost" type="button" onClick=${() => onSupport(petition.id)}>
                  Support petition
                </button>
              `
            : null
        }
        ${
          canReview
            ? html`
                <div className="segmented-actions">
                  <button className="mini-button" type="button" onClick=${() => onReview(petition.id, "accepted")}>
                    Accept
                  </button>
                  <button className="mini-button" type="button" onClick=${() => onReview(petition.id, "rejected")}>
                    Reject
                  </button>
                </div>
              `
            : null
        }
      </div>
    </article>
  `;
}

export function PollCard({ poll, currentUser, onVote }) {
  const closed = pollClosed(poll);
  const totalVotes = pollTotalVotes(poll);
  const selectedOptionId = currentUser ? userVote(poll, currentUser.id) : null;

  return html`
    <article className="list-card">
      <div className="list-card__head">
        <div className="list-card__title-block">
          <div className="list-card__badges">
            <${TonePill} tone=${closed ? "neutral" : "info"}>
              ${closed ? "Closed" : `Open until ${formatDate(poll.endDate)}`}
            </${TonePill}>
            <${TonePill} tone="neutral">${totalVotes} votes</${TonePill}>
          </div>
          <h4>${poll.question}</h4>
          <p className="muted">Raised by ${poll.createdByName || "Citizen"} on ${formatDateTime(poll.createdAt)}</p>
        </div>
      </div>
      <div className="poll-options">
        ${poll.options.map((option) => {
          const percentage = totalVotes ? Math.round((option.votes.length / totalVotes) * 100) : 0;
          const canVote = currentUser?.role === "citizen" && !closed && !selectedOptionId;
          return html`
            <div key=${option.id} className="poll-option">
              <div className="poll-option__row">
                <strong>${option.text}</strong>
                <span>${option.votes.length} vote${option.votes.length === 1 ? "" : "s"}</span>
              </div>
              <div className="progress-bar">
                <span style=${{ width: `${percentage}%` }}></span>
              </div>
              <div className="action-row">
                <small>${percentage}%</small>
                ${selectedOptionId === option.id ? html`<${TonePill} tone="success">Your vote</${TonePill}>` : null}
                ${canVote ? html`<button className="mini-button" type="button" onClick=${() => onVote(poll.id, option.id)}>Vote</button>` : null}
              </div>
            </div>
          `;
        })}
      </div>
    </article>
  `;
}

export function MeetingCard({ meeting, canManage, onStatusChange }) {
  return html`
    <article className="list-card">
      <div className="list-card__head">
        <div className="list-card__title-block">
          <div className="list-card__badges">
            <${TonePill} tone=${meetingTone(meeting.status)}>${MEETING_STATUS_LABELS[meeting.status]}</${TonePill}>
            <${TonePill} tone="neutral">${meeting.mode}</${TonePill}>
          </div>
          <h4>${meeting.topic}</h4>
          <p className="muted">${formatDate(meeting.date)} at ${meeting.time}</p>
        </div>
      </div>
      <p className="list-card__copy">${meeting.details}</p>
      <div className="mini-grid">
        <div>
          <span>Requested by</span>
          <strong>${meeting.createdBy.name}</strong>
        </div>
        <div>
          <span>Status note</span>
          <strong>${meeting.note || "Pending review."}</strong>
        </div>
      </div>
      ${
        canManage
          ? html`
              <div className="segmented-actions">
                ${Object.entries(MEETING_STATUS_LABELS).map(
                  ([status, label]) => html`
                    <button
                      key=${status}
                      className=${`mini-button ${meeting.status === status ? "is-active" : ""}`}
                      type="button"
                      disabled=${meeting.status === status}
                      onClick=${() => onStatusChange(meeting.id, status)}
                    >
                      ${label}
                    </button>
                  `
                )}
              </div>
            `
          : null
      }
    </article>
  `;
}

export function ProjectCard({
  project,
  canManage,
  onStatusChange,
  onProgressChange,
  onCompletionProofFile,
  currentUser,
  onCompletionVote,
}) {
  const completionVotes =
    project.completionVotes && typeof project.completionVotes === "object"
      ? project.completionVotes
      : {};
  const tallies = Object.values(completionVotes).reduce(
    (acc, v) => {
      if (v === "approve") acc.approve += 1;
      if (v === "reject") acc.reject += 1;
      return acc;
    },
    { approve: 0, reject: 0 }
  );
  const myVote = currentUser ? completionVotes[currentUser.id] : null;
  const statusLocked =
    project.status === "pending_verification" || project.status === "completed";
  const showCitizenVote =
    !canManage &&
    project.status === "pending_verification" &&
    project.completionPhotoDataUrl &&
    currentUser?.role === "citizen";

  return html`
    <article className="list-card">
      <div className="list-card__head">
        <div className="list-card__title-block">
          <div className="list-card__badges">
            <${TonePill} tone=${projectTone(project.status)}>
              ${PROJECT_STATUS_LABELS[project.status] || project.status}
            </${TonePill}>
            <${TonePill} tone="neutral">${project.progress}% progress</${TonePill}>
          </div>
          <h4>${project.title}</h4>
          <p className="muted">${project.ward} · Target ${formatDate(project.targetDate)}</p>
        </div>
      </div>
      <p className="list-card__copy">${project.description}</p>
      ${
        project.completionPhotoDataUrl
          ? html`
              <div className="list-card__copy">
                <p className="muted" style=${{ marginBottom: "0.5rem" }}>Representative's completion photo</p>
                <img src=${project.completionPhotoDataUrl} alt="Completion proof" className="photo-thumb" />
              </div>
            `
          : null
      }
      <div className="mini-grid">
        <div>
          <span>Budget</span>
          <strong>${formatCurrency(project.budget)}</strong>
        </div>
        <div>
          <span>Owner</span>
          <strong>${project.createdByName}</strong>
        </div>
      </div>
      <div className="progress-bar progress-bar--large">
        <span style=${{ width: `${project.progress}%` }}></span>
      </div>
      ${
        canManage && !statusLocked
          ? html`
              <div className="action-row action-row--stack">
                <div className="segmented-actions">
                  ${["planned", "active"].map(
                    (status) => html`
                      <button
                        key=${status}
                        className=${`mini-button ${project.status === status ? "is-active" : ""}`}
                        type="button"
                        disabled=${project.status === status}
                        onClick=${() => onStatusChange(project.id, status)}
                      >
                        ${PROJECT_STATUS_LABELS[status]}
                      </button>
                    `
                  )}
                </div>
                ${
                  project.status !== "completed"
                    ? html`
                        <label className="range-field">
                          <span>Progress</span>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value=${project.progress}
                            onInput=${(event) => onProgressChange(project.id, event.target.value)}
                          />
                          <strong>${project.progress}%</strong>
                        </label>
                      `
                    : null
                }
              </div>
            `
          : null
      }
      ${
        canManage && project.status === "active"
          ? html`
              <label className="range-field">
                <span>Request completion (upload photo)</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange=${(e) => {
                    const file = e.target.files?.[0];
                    if (file && onCompletionProofFile) {
                      onCompletionProofFile(project.id, file);
                    }
                    e.target.value = "";
                  }}
                />
                <span className="muted">
                  Citizens vote approve or reject. The project is completed only if approve votes outnumber reject votes.
                </span>
              </label>
            `
          : null
      }
      ${
        canManage && project.status === "pending_verification"
          ? html`
              <p className="muted">
                Public vote tally: ${tallies.approve} approve · ${tallies.reject} reject (strict majority of approves
                required).
              </p>
            `
          : null
      }
      ${
        showCitizenVote
          ? html`
              <div className="segmented-actions" style=${{ marginTop: "0.75rem" }}>
                <button
                  type="button"
                  className=${`mini-button ${myVote === "approve" ? "is-active" : ""}`}
                  onClick=${() => onCompletionVote?.(project.id, "approve")}
                >
                  Approve work
                </button>
                <button
                  type="button"
                  className=${`mini-button ${myVote === "reject" ? "is-active" : ""}`}
                  onClick=${() => onCompletionVote?.(project.id, "reject")}
                >
                  Reject
                </button>
              </div>
            `
          : null
      }
    </article>
  `;
}

export function PromiseCard({ promise, canManage, onProgressChange }) {
  return html`
    <article className="list-card">
      <div className="list-card__head">
        <div className="list-card__title-block">
          <div className="list-card__badges">
            <${TonePill} tone=${promise.progress >= 100 ? "success" : "info"}>${promise.progress}% progress</${TonePill}>
            <${TonePill} tone="neutral">Target ${formatDate(promise.targetDate)}</${TonePill}>
          </div>
          <h4>${promise.title}</h4>
          <p className="muted">Created by ${promise.createdByName}</p>
        </div>
      </div>
      <p className="list-card__copy">${promise.details}</p>
      <div className="progress-bar progress-bar--large">
        <span style=${{ width: `${promise.progress}%` }}></span>
      </div>
      ${
        canManage
          ? html`
              <label className="range-field">
                <span>Update progress</span>
                <input type="range" min="0" max="100" value=${promise.progress} onInput=${(event) => onProgressChange(promise.id, event.target.value)} />
                <strong>${promise.progress}%</strong>
              </label>
            `
          : null
      }
    </article>
  `;
}

export function AnnouncementCard({ announcement }) {
  return html`
    <article className="list-card list-card--compact">
      <div className="list-card__head">
        <div className="list-card__title-block">
          <div className="list-card__badges">
            <${TonePill} tone=${announcementTone(announcement.priority)}>${ANNOUNCEMENT_PRIORITY_LABELS[announcement.priority]}</${TonePill}>
          </div>
          <h4>${announcement.message}</h4>
          <p className="muted">${announcement.createdByName} · ${formatDateTime(announcement.createdAt)}</p>
        </div>
      </div>
    </article>
  `;
}

function DelhiWorkMap({ items }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const [markers, setMarkers] = useState([]);

  useEffect(() => {
    let cancelled = false;

    async function resolveMarkers() {
      const nextMarkers = [];
      for (const item of items.slice(0, 8)) {
        const point = item.coordinates || (await geocodeDelhiLocation(item.locationLabel));
        if (point && !cancelled) {
          nextMarkers.push({
            ...item,
            coordinates: point,
          });
        }
      }
      if (!cancelled) {
        setMarkers(nextMarkers);
      }
    }

    void resolveMarkers();
    return () => {
      cancelled = true;
    };
  }, [items]);

  useEffect(() => {
    let disposed = false;

    async function renderMap() {
      const L = await ensureLeafletAssets();
      if (disposed || !containerRef.current) {
        return;
      }

      if (!mapRef.current) {
        mapRef.current = L.map(containerRef.current, {
          zoomControl: true,
          scrollWheelZoom: false,
        }).setView([MAPS_DEFAULT_CENTER.lat, MAPS_DEFAULT_CENTER.lng], 11);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 18,
          attribution: "&copy; OpenStreetMap contributors",
        }).addTo(mapRef.current);
        layerRef.current = L.layerGroup().addTo(mapRef.current);
      }

      layerRef.current.clearLayers();

      if (!markers.length) {
        mapRef.current.setView([MAPS_DEFAULT_CENTER.lat, MAPS_DEFAULT_CENTER.lng], 11);
        mapRef.current.invalidateSize();
        return;
      }

      const bounds = [];
      markers.forEach((item) => {
        const marker = L.marker([item.coordinates.lat, item.coordinates.lng]).bindPopup(
          `<strong>${escapeHtml(item.title)}</strong><br>${escapeHtml(item.locationLabel || "Delhi")}<br>${escapeHtml(item.status)}`
        );
        layerRef.current.addLayer(marker);
        bounds.push([item.coordinates.lat, item.coordinates.lng]);
      });
      mapRef.current.fitBounds(bounds, {
        padding: [28, 28],
        maxZoom: 13,
      });
      mapRef.current.invalidateSize();
    }

    void renderMap();
    return () => {
      disposed = true;
    };
  }, [markers]);

  useEffect(
    () => () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerRef.current = null;
      }
    },
    []
  );

  return html`
    <div className="work-map-shell">
      <div className="work-map" ref=${containerRef}></div>
      <div className="work-map__caption">
        <strong>Delhi area map</strong>
        <span>${markers.length ? `${markers.length} location${markers.length === 1 ? "" : "s"} plotted.` : "Delhi base map is ready. Add specific areas to place markers."}</span>
      </div>
    </div>
  `;
}

export function WorkLocator({ title, values, onChange, results }) {
  return html`
    <section className="card">
      <${CardHeader}
        eyebrow="Delhi Map"
        title=${title}
        meta="Search active complaints and projects inside Delhi and view them on the map."
      />
      <div className="card__body">
        <div className="form-grid form-grid--locator">
          <${Field} label="Constituency or locality" hint="Search works across complaint titles, Delhi localities, and project descriptions.">
            <input type="text" value=${values.location} onInput=${(event) => onChange("location", event.target.value)} placeholder="New Delhi, Lajpat Nagar, R K Puram..." />
          </${Field}>
          <${Field} label="Scope">
            <select value=${values.scope} onInput=${(event) => onChange("scope", event.target.value)}>
              ${Object.entries(WORK_MAP_SCOPE_LABELS).map(
                ([value, label]) => html`
                  <option key=${value} value=${value}>${capitalize(label)}</option>
                `
              )}
            </select>
          </${Field}>
          <${Field} label="Breadth">
            <input type="range" min="3" max="12" step="1" value=${values.radius} onInput=${(event) => onChange("radius", event.target.value)} />
          </${Field}>
        </div>
        <${DelhiWorkMap} items=${results} />
        <div className="work-results">
          ${
            results.length
              ? results.map(
                  (item) => html`
                    <article key=${item.id} className="work-result">
                      <div>
                        <div className="list-card__badges">
                          <${TonePill} tone=${item.tone}>${item.kind}</${TonePill}>
                          <${TonePill} tone="neutral">${item.status}</${TonePill}>
                        </div>
                        <h4>${item.title}</h4>
                        <p>${item.meta}</p>
                      </div>
                      <span>${formatRelativeTime(item.updatedAt)}</span>
                    </article>
                  `
                )
              : html`<${EmptyState} title="No work items found" text="Try a broader location search or switch scope." />`
          }
        </div>
      </div>
    </section>
  `;
}

// ─── Confirm Dialog ───────────────────────────────────────────────────────────

export function ConfirmDialog({ message, onConfirm, onCancel }) {
  return html`
    <div className="dialog-overlay" onClick=${onCancel}>
      <div className="dialog-box" onClick=${(e) => e.stopPropagation()}>
        <h3>Are you sure?</h3>
        <p>${message}</p>
        <div className="dialog-actions">
          <button className="button button--ghost" type="button" onClick=${onCancel}>Cancel</button>
          <button className="button button--primary" type="button" onClick=${onConfirm}>Confirm</button>
        </div>
      </div>
    </div>
  `;
}

// ─── Global Search ────────────────────────────────────────────────────────────

export function GlobalSearch({ store, onClose, onNavigate }) {
  const [query, setQuery] = useState("");
  const [focusIndex, setFocusIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const q = query.toLowerCase().trim();

  const results = q.length < 2 ? [] : [
    ...store.issues
      .filter((i) =>
        i.ticket.toLowerCase().includes(q) ||
        i.title.toLowerCase().includes(q) ||
        (i.ward || "").toLowerCase().includes(q)
      )
      .slice(0, 4)
      .map((i) => ({
        id: `issue-${i.id}`,
        kind: "issue",
        icon: "🔧",
        label: `${i.ticket} – ${i.title}`,
        sub: `${i.category} · ${i.status}`,
        tab: "issues",
      })),
    ...store.projects
      .filter((p) =>
        p.title.toLowerCase().includes(q) ||
        (p.ward || "").toLowerCase().includes(q)
      )
      .slice(0, 3)
      .map((p) => ({
        id: `project-${p.id}`,
        kind: "project",
        icon: "🏗",
        label: p.title,
        sub: `${p.ward} · ${p.status}`,
        tab: "projects",
      })),
    ...store.polls
      .filter((p) => p.question.toLowerCase().includes(q))
      .slice(0, 2)
      .map((p) => ({
        id: `poll-${p.id}`,
        kind: "poll",
        icon: "🗳",
        label: p.question,
        sub: `By ${p.createdByName}`,
        tab: "polls",
      })),
    ...store.announcements
      .filter((a) => a.message.toLowerCase().includes(q))
      .slice(0, 2)
      .map((a) => ({
        id: `announce-${a.id}`,
        kind: "announce",
        icon: "📢",
        label: a.message.slice(0, 70),
        sub: `${a.priority} · ${a.createdByName}`,
        tab: "overview",
      })),
  ];

  function handleKey(e) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setFocusIndex((i) => Math.min(i + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setFocusIndex((i) => Math.max(i - 1, 0));
    } else if (e.key === "Enter" && results[focusIndex]) {
      onNavigate({ role: "citizen", tab: results[focusIndex].tab });
    } else if (e.key === "Escape") {
      onClose();
    }
  }

  return html`
    <div className="search-overlay" onClick=${onClose}>
      <div className="search-box" onClick=${(e) => e.stopPropagation()}>
        <div className="search-box__input-row">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7"/>
            <line x1="16.5" y1="16.5" x2="22" y2="22"/>
          </svg>
          <input
            ref=${inputRef}
            type="text"
            placeholder="Search issues, projects, polls, announcements…"
            value=${query}
            onInput=${(e) => { setQuery(e.target.value); setFocusIndex(0); }}
            onKeyDown=${handleKey}
            autocomplete="off"
          />
          <button className="mini-button" type="button" onClick=${onClose}>Esc</button>
        </div>
        <div className="search-results">
          ${q.length < 2
            ? html`<p className="search-hint">Type at least 2 characters to search across issues, projects, polls and announcements.</p>`
            : results.length === 0
            ? html`<p className="search-hint">No results for "${query}".</p>`
            : results.map(
                (item, idx) => html`
                  <div
                    key=${item.id}
                    className=${`search-result-item ${focusIndex === idx ? "is-focused" : ""}`}
                    onClick=${() => onNavigate({ role: "citizen", tab: item.tab })}
                  >
                    <div className=${`search-result-item__icon search-result-item__icon--${item.kind}`}>
                      ${item.icon}
                    </div>
                    <div className="search-result-item__text">
                      <h4>${item.label}</h4>
                      <p>${item.sub}</p>
                    </div>
                  </div>
                `
              )}
        </div>
      </div>
    </div>
  `;
}

// ─── Poll Countdown helper ─────────────────────────────────────────────────────

export function PollCountdown({ endDate }) {
  const [display, setDisplay] = useState("");

  useEffect(() => {
    function update() {
      const end = new Date(`${endDate}T23:59:59`).getTime();
      const diff = end - Date.now();
      if (diff <= 0) { setDisplay("Closed"); return; }
      const days = Math.floor(diff / 86400000);
      const hours = Math.floor((diff % 86400000) / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      if (days > 0) setDisplay(`${days}d ${hours}h remaining`);
      else if (hours > 0) setDisplay(`${hours}h ${mins}m remaining`);
      else setDisplay(`${mins}m remaining`);
    }
    update();
    const id = setInterval(update, 60000);
    return () => clearInterval(id);
  }, [endDate]);

  return html`<span className="pill pill--info">${display}</span>`;
}

// ─── TopbarClock ──────────────────────────────────────────────────────────────

export function TopbarClock() {
  const [time, setTime] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setTime(new Date()), 30000);
    return () => clearInterval(id);
  }, []);
  return html`<span className="topbar-clock">${formatClock(time)}</span>`;
}
