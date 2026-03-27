import {
  ANNOUNCEMENT_PRIORITY_LABELS,
  ASSIGNMENT_RULES,
  CATEGORY_ASSIGNMENT,
  DELHI_LOCATION_POINTS,
  ISSUE_STATUS_LABELS,
  MEETING_STATUS_LABELS,
  PROJECT_STATUS_LABELS,
  SESSION_KEY,
  STORAGE_KEY,
} from "./constants.js";
import { createSeedData } from "./seed-data.js";
import {
  findRelevantIssues,
  formatCurrency,
  hasVoted,
  isoNow,
  normalizePrompt,
  topCounts,
  userVote,
} from "./utils.js";

export const CHAT_STORAGE_KEY = "nagariksetu-chat-v2";
export const DEFAULT_CHAT_SUGGESTIONS = [
  "How do I file a complaint?",
  "Track ticket NS-2401",
  "Address proof checklist",
  "Book a callback with support",
];
const DEMO_EMAILS = new Set(["citizen@example.com", "politician@example.com"]);

export const CITIZEN_TABS = [
  { id: "overview", label: "Overview" },
  { id: "issues", label: "Issues" },
  { id: "polls", label: "Polls" },
  { id: "meetings", label: "Meetings" },
  { id: "projects", label: "Projects" },
  { id: "locator", label: "Delhi Map" },
];

export const POLITICIAN_TABS = [
  { id: "overview", label: "Overview" },
  { id: "issues", label: "Issue Desk" },
  { id: "polls", label: "Poll Results" },
  { id: "meetings", label: "Meetings" },
  { id: "projects", label: "Projects" },
  { id: "communication", label: "Updates" },
  { id: "locator", label: "Delhi Map" },
];

export const ISSUE_CATEGORY_OPTIONS = Object.keys(CATEGORY_ASSIGNMENT);
export const ISSUE_PRIORITY_OPTIONS = ["high", "medium", "low"];
export const MEETING_MODES = ["In Person", "Phone", "Video Call"];

export function futureDate(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function cloneData(value) {
  return JSON.parse(JSON.stringify(value));
}

export function createChatId(prefix) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

export function loadJsonStorage(key, fallbackFactory) {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (error) {
    console.warn(`Unable to restore ${key}.`, error);
  }
  return fallbackFactory();
}

export function saveJsonStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (error) {
    console.warn(`Unable to persist ${key}.`, error);
  }
}

function normalizeUsers(users) {
  return users
    .map((user) => ({
      ...user,
      constituency: user?.constituency || "New Delhi",
    }))
    .filter((user) => !DEMO_EMAILS.has(normalizePrompt(user?.email)));
}

function normalizePolls(polls) {
  return polls.map((poll) => ({
    ...poll,
    audience: poll?.audience || "citizens",
    createdByName: poll?.createdByName || "Citizen",
    updatedAt: poll?.updatedAt || poll?.createdAt || isoNow(),
    options: Array.isArray(poll?.options)
      ? poll.options.map((option) => ({
          ...option,
          votes: Array.isArray(option?.votes) ? option.votes : [],
        }))
      : [],
  }));
}

export function normalizeStore(rawStore) {
  const seed = createSeedData();
  const store = rawStore && typeof rawStore === "object" ? rawStore : {};
  const users = Array.isArray(store.users) ? normalizeUsers(store.users) : seed.users;
  const polls = Array.isArray(store.polls) ? normalizePolls(store.polls) : seed.polls;

  return {
    ...seed,
    ...store,
    users,
    issues: Array.isArray(store.issues) ? store.issues : seed.issues,
    petitions: [],
    polls,
    meetings: Array.isArray(store.meetings) ? store.meetings : seed.meetings,
    projects: Array.isArray(store.projects) ? store.projects : seed.projects,
    announcements: Array.isArray(store.announcements) ? store.announcements : seed.announcements,
    promises: Array.isArray(store.promises) ? store.promises : seed.promises,
    notifications: Array.isArray(store.notifications)
      ? store.notifications.filter((note) => users.some((user) => user.id === note.userId))
      : seed.notifications,
    counters: {
      ...seed.counters,
      ...(store.counters && typeof store.counters === "object" ? store.counters : {}),
    },
  };
}

export function loadStore() {
  return normalizeStore(loadJsonStorage(STORAGE_KEY, () => createSeedData()));
}

export function loadSession() {
  return loadJsonStorage(SESSION_KEY, () => null);
}

export function loadChatMessages() {
  return loadJsonStorage(CHAT_STORAGE_KEY, () => [
    {
      id: createChatId("assistant"),
      role: "assistant",
      content:
        "Hello. I can help with complaint intake, ticket tracking, documents, office hours, billing, and callback requests.",
      timestamp: Date.now(),
      intent: "ready",
      suggestions: DEFAULT_CHAT_SUGGESTIONS,
    },
  ]);
}

export function formatClock(date) {
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatRelativeTime(value) {
  const when = new Date(value).getTime();
  if (Number.isNaN(when)) {
    return "-";
  }
  const diffMinutes = Math.round((Date.now() - when) / 60000);
  if (diffMinutes < 1) {
    return "Just now";
  }
  if (diffMinutes < 60) {
    return `${diffMinutes} min ago`;
  }
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours} hr ago`;
  }
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
}

export function sortedByDate(items, key = "updatedAt") {
  return [...items].sort((a, b) => new Date(b[key]) - new Date(a[key]));
}

export function pushNotification(store, userId, message, uidFactory) {
  store.notifications.unshift({
    id: uidFactory("note"),
    userId,
    message,
    read: false,
    createdAt: isoNow(),
  });
}

export function notifyRole(store, role, message, uidFactory) {
  store.users
    .filter((user) => user.role === role)
    .forEach((user) => pushNotification(store, user.id, message, uidFactory));
}

export function resolveAssignment(category, title, description) {
  const text = normalizePrompt(`${title} ${description}`);
  const rule = ASSIGNMENT_RULES.find((entry) =>
    entry.keywords.some((keyword) => text.includes(normalizePrompt(keyword)))
  );
  if (rule) {
    return {
      department: rule.department,
      desk: rule.desk,
    };
  }
  return CATEGORY_ASSIGNMENT[category] || CATEGORY_ASSIGNMENT.Other;
}

export function issueTone(status) {
  if (status === "resolved") {
    return "success";
  }
  if (status === "in_progress") {
    return "info";
  }
  return "warning";
}

export function priorityTone(priority) {
  if (priority === "high") {
    return "danger";
  }
  if (priority === "medium") {
    return "warning";
  }
  return "neutral";
}

export function petitionTone(status) {
  if (status === "accepted") {
    return "success";
  }
  if (status === "rejected") {
    return "danger";
  }
  return "warning";
}

export function meetingTone(status) {
  if (status === "approved" || status === "completed") {
    return "success";
  }
  if (status === "declined") {
    return "danger";
  }
  return "warning";
}

export function projectTone(status) {
  if (status === "completed") {
    return "success";
  }
  if (status === "active" || status === "pending_verification") {
    return "info";
  }
  return "warning";
}

export function announcementTone(priority) {
  if (priority === "urgent") {
    return "danger";
  }
  if (priority === "important") {
    return "warning";
  }
  return "info";
}

export function buildSlaSummary(issues) {
  if (!issues.length) {
    return "No complaint history yet. File an issue to start the response timeline.";
  }
  const open = issues.filter((issue) => issue.status === "open").length;
  const active = issues.filter((issue) => issue.status === "in_progress").length;
  const resolved = issues.filter((issue) => issue.status === "resolved").length;
  return `${resolved} resolved, ${active} in progress, ${open} awaiting first action.`;
}

export function buildRealtimeLine(store, currentUser) {
  if (!currentUser) {
    return "Complaints, public polls, meetings, projects, updates, and chat support are available after login.";
  }

  if (currentUser.role === "citizen") {
    const myIssues = sortedByDate(
      store.issues.filter((issue) => issue.createdBy.id === currentUser.id)
    );
    const latestIssue = myIssues[0];
    if (!latestIssue) {
      return "No complaints filed yet. Use the Issues tab to submit the first civic request.";
    }
    return `${latestIssue.ticket} is ${ISSUE_STATUS_LABELS[latestIssue.status].toLowerCase()} under ${latestIssue.assignedDesk}. Updated ${formatRelativeTime(latestIssue.updatedAt)}.`;
  }

  const openIssues = store.issues.filter((issue) => issue.status !== "resolved");
  const topCategory = topCounts(openIssues, (issue) => issue.category)[0];
  if (!openIssues.length) {
    return "Backlog is clear. Use Updates to publish announcements or add the next project milestone.";
  }
  return `${openIssues.length} active issues in queue. Highest backlog: ${topCategory ? `${topCategory[0]} (${topCategory[1]})` : "General"}.`;
}

export function buildRecentActivity(store) {
  const feed = [
    ...store.issues.map((issue) => ({
      id: `issue-${issue.id}`,
      title: `${issue.ticket} | ${ISSUE_STATUS_LABELS[issue.status]}`,
      meta: issue.title,
      at: issue.updatedAt,
      kind: "Issue",
    })),
    ...store.announcements.map((announcement) => ({
      id: `announcement-${announcement.id}`,
      title: `Announcement | ${ANNOUNCEMENT_PRIORITY_LABELS[announcement.priority]}`,
      meta: announcement.message,
      at: announcement.createdAt,
      kind: "Update",
    })),
    ...store.meetings.map((meeting) => ({
      id: `meeting-${meeting.id}`,
      title: `Meeting | ${MEETING_STATUS_LABELS[meeting.status]}`,
      meta: meeting.topic,
      at: meeting.updatedAt,
      kind: "Meeting",
    })),
    ...store.polls.map((poll) => ({
      id: `poll-${poll.id}`,
      title: "Poll updated",
      meta: poll.question,
      at: poll.updatedAt || poll.createdAt,
      kind: "Poll",
    })),
  ];

  return sortedByDate(feed, "at").slice(0, 6);
}

export function resolveDelhiPoint(text) {
  const query = normalizePrompt(text);
  if (!query) {
    return null;
  }

  const match = Object.entries(DELHI_LOCATION_POINTS).find(
    ([label]) => query.includes(normalizePrompt(label)) || normalizePrompt(label).includes(query)
  );
  if (!match) {
    return null;
  }

  return {
    label: match[0],
    ...match[1],
  };
}

function projectSearchScore(project, query) {
  const haystack = normalizePrompt(
    [project.title, project.ward, project.description, project.createdByName]
      .filter(Boolean)
      .join(" ")
  );
  return query
    .split(" ")
    .filter(Boolean)
    .reduce((score, token) => (haystack.includes(token) ? score + (token.length >= 5 ? 2 : 1) : score), 0);
}

export function resolveWorkItems(store, params) {
  const query = normalizePrompt(params.location);
  const limit = Math.max(3, Math.min(12, Number(params.radius || 6)));
  const items = [];

  if (params.scope !== "live_projects") {
    let issues = store.issues.filter((issue) => issue.status !== "resolved");
    if (params.scope === "repairs") {
      issues = issues.filter((issue) => ["Roads", "Water", "Sanitation", "Safety"].includes(issue.category));
    }
    const issueList = query
      ? findRelevantIssues(query, issues).map((entry) => entry.issue)
      : sortedByDate(issues);

    issueList.forEach((issue) => {
      const locationLabel =
        issue.location || issue.ward || issue.constituency || issue.createdBy?.constituency || "";
      items.push({
        id: `issue-${issue.id}`,
        kind: "Issue",
        title: `${issue.ticket} | ${issue.title}`,
        meta: [issue.category, issue.ward || issue.location, issue.assignedDesk].filter(Boolean).join(" | "),
        status: ISSUE_STATUS_LABELS[issue.status],
        updatedAt: issue.updatedAt,
        tone: issueTone(issue.status),
        locationLabel,
        coordinates: resolveDelhiPoint(locationLabel),
      });
    });
  }

  if (params.scope !== "repairs") {
    const projects = params.scope === "live_projects"
      ? store.projects.filter((project) => project.status !== "completed")
      : store.projects;
    const projectList = query
      ? [...projects]
          .map((project) => ({ project, score: projectSearchScore(project, query) }))
          .filter((entry) => entry.score > 0)
          .sort(
            (a, b) =>
              b.score - a.score || new Date(b.project.updatedAt) - new Date(a.project.updatedAt)
          )
          .map((entry) => entry.project)
      : sortedByDate(projects);

    projectList.forEach((project) => {
      const locationLabel = project.location || project.ward || project.constituency || "";
      items.push({
        id: `project-${project.id}`,
        kind: "Project",
        title: project.title,
        meta: [project.ward, formatCurrency(project.budget), `Progress ${project.progress}%`].join(" | "),
        status: PROJECT_STATUS_LABELS[project.status],
        updatedAt: project.updatedAt,
        tone: projectTone(project.status),
        locationLabel,
        coordinates: resolveDelhiPoint(locationLabel),
      });
    });
  }

  return items.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt)).slice(0, limit);
}

export function selectedPollOptionId(poll, userId) {
  return userVote(poll, userId);
}

export function userHasVoted(poll, userId) {
  return hasVoted(poll, userId);
}
