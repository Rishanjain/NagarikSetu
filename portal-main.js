import React from "https://esm.sh/react@18.3.1";
import ReactDOM from "https://esm.sh/react-dom@18.3.1/client";
import htm from "https://esm.sh/htm@3.1.1";

import { SESSION_KEY, STORAGE_KEY } from "./constants.js";
import {
  buildRecentActivity,
  CHAT_STORAGE_KEY,
  cloneData,
  createChatId,
  DEFAULT_CHAT_SUGGESTIONS,
  futureDate,
  loadChatMessages,
  loadSession,
  loadStore,
  notifyRole,
  pushNotification,
  resolveAssignment,
  resolveWorkItems,
  saveJsonStorage,
  selectedPollOptionId,
  sortedByDate,
  userHasVoted,
} from "./portal-helpers.js";
import { renderAuthView } from "./portal-auth-view.js";
import { renderCitizenView } from "./portal-citizen-view.js";
import { renderPoliticianView } from "./portal-politician-view.js";
import {
  AccountMenu,
  ConfirmDialog,
  GlobalSearch,
  NotificationPanel,
  ToastHost,
  TopbarClock,
} from "./portal-components.js";
import { uid, isoNow, capitalize } from "./utils.js";

const html = htm.bind(React.createElement);
const { useState, useEffect, useCallback, useRef } = React;

// ─── App state defaults ────────────────────────────────────────────────────

function defaultIssueForm(currentUser) {
  return {
    title: "",
    category: "Roads",
    priority: "medium",
    ward: currentUser?.constituency || "",
    location: "",
    contact: "",
    description: "",
    photoDataUrl: "",
  };
}

function defaultMeetingForm() {
  return { topic: "", date: "", time: "", mode: "In Person", details: "" };
}

function defaultPollForm() {
  return { question: "", options: "", endDate: futureDate(7) };
}

function defaultProjectForm(currentUser) {
  return {
    title: "",
    ward: currentUser?.constituency || "",
    budget: "",
    targetDate: "",
    description: "",
  };
}

function defaultAnnouncementForm() {
  return { message: "", priority: "normal" };
}

function defaultPromiseForm() {
  return { title: "", targetDate: "", details: "" };
}

function defaultLocator() {
  return { location: "", scope: "all_work", radius: "6" };
}

// ─── Root App Component ────────────────────────────────────────────────────

function App() {
  // ── Persisted state ──────────────────────────────────────────────────────
  const [store, setStore] = useState(() => loadStore());
  const [session, setSession] = useState(() => loadSession());
  const [chatMessages, setChatMessages] = useState(() => loadChatMessages());

  // ── Auth ─────────────────────────────────────────────────────────────────
  const [authMode, setAuthMode] = useState("login");
  const [loginForm, setLoginForm] = useState({ email: "", password: "" });
  const [registerForm, setRegisterForm] = useState({
    name: "",
    email: "",
    password: "",
    role: "citizen",
    constituency: "New Delhi",
  });
  const [loginErrors, setLoginErrors] = useState({});
  const [registerErrors, setRegisterErrors] = useState({});

  // ── UI shell ─────────────────────────────────────────────────────────────
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [darkMode, setDarkMode] = useState(
    () => window.localStorage.getItem("nagariksetu-dark-mode") === "true"
  );
  const [searchOpen, setSearchOpen] = useState(false);

  // ── Confirm dialog ───────────────────────────────────────────────────────
  const [confirmDialog, setConfirmDialog] = useState(null); // { message, onConfirm }

  // ── Citizen ──────────────────────────────────────────────────────────────
  const [citizenTab, setCitizenTab] = useState("overview");
  const [issueForm, setIssueForm] = useState(() => defaultIssueForm(null));
  const [issueErrors, setIssueErrors] = useState({});
  const [meetingForm, setMeetingForm] = useState(defaultMeetingForm());
  const [meetingErrors, setMeetingErrors] = useState({});
  const [pollForm, setPollForm] = useState(defaultPollForm());
  const [pollErrors, setPollErrors] = useState({});
  const [citizenIssueFilter, setCitizenIssueFilter] = useState("all");
  const [citizenIssueSearch, setCitizenIssueSearch] = useState("");
  const [citizenLocator, setCitizenLocator] = useState(defaultLocator());
  const [citizenWorkItems, setCitizenWorkItems] = useState([]);

  // ── Politician ───────────────────────────────────────────────────────────
  const [politicianTab, setPoliticianTab] = useState("overview");
  const [projectForm, setProjectForm] = useState(() => defaultProjectForm(null));
  const [projectErrors, setProjectErrors] = useState({});
  const [announcementForm, setAnnouncementForm] = useState(defaultAnnouncementForm());
  const [announcementErrors, setAnnouncementErrors] = useState({});
  const [promiseForm, setPromiseForm] = useState(defaultPromiseForm());
  const [promiseErrors, setPromiseErrors] = useState({});
  const [politicianIssueStatusFilter, setPoliticianIssueStatusFilter] = useState("all");
  const [politicianIssuePriorityFilter, setPoliticianIssuePriorityFilter] = useState("all");
  const [politicianIssueSearch, setPoliticianIssueSearch] = useState("");
  const [politicianLocator, setPoliticianLocator] = useState(defaultLocator());
  const [politicianWorkItems, setPoliticianWorkItems] = useState([]);
  const [selectedIssueIds, setSelectedIssueIds] = useState(new Set());

  // ── Chatbot ──────────────────────────────────────────────────────────────
  const [chatOpen, setChatOpen] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [chatTyping, setChatTyping] = useState(false);

  // ─── Dark mode effect ─────────────────────────────────────────────────────
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", darkMode ? "dark" : "light");
    window.localStorage.setItem("nagariksetu-dark-mode", String(darkMode));
  }, [darkMode]);

  // ─── Global "/" search shortcut ───────────────────────────────────────────
  useEffect(() => {
    function onKeyDown(e) {
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
      if (e.key === "Escape") {
        setSearchOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // ─── Persist store & session ──────────────────────────────────────────────
  useEffect(() => {
    saveJsonStorage(STORAGE_KEY, store);
  }, [store]);

  useEffect(() => {
    saveJsonStorage(SESSION_KEY, session);
  }, [session]);

  useEffect(() => {
    saveJsonStorage(CHAT_STORAGE_KEY, chatMessages);
  }, [chatMessages]);

  // ─── Sync server app-state ────────────────────────────────────────────────
  useEffect(() => {
    if (!session) return;
    async function syncState() {
      try {
        const resp = await fetch("/api/app-state", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(store),
        });
        if (resp.ok) {
          const serverState = await resp.json();
          setStore((prev) => ({ ...prev, ...serverState }));
        }
      } catch (_) {
        // offline – local state is source of truth
      }
    }
    syncState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // ─── Derived data ─────────────────────────────────────────────────────────
  const currentUser = session
    ? store.users.find((u) => u.id === session.userId) || null
    : null;

  const accessibleIssues = currentUser
    ? currentUser.role === "citizen"
      ? sortedByDate(store.issues.filter((i) => i.createdBy.id === currentUser.id))
      : sortedByDate(store.issues)
    : [];

  const announcements = sortedByDate(store.announcements, "createdAt");
  const polls = sortedByDate(store.polls, "updatedAt");
  const meetings = sortedByDate(store.meetings);
  const projects = sortedByDate(store.projects);
  const promises = sortedByDate(store.promises, "createdAt");
  const recentActivity = buildRecentActivity(store);
  const backlogByCategory = Object.entries(
    store.issues
      .filter((i) => i.status !== "resolved")
      .reduce((acc, i) => {
        acc[i.category] = (acc[i.category] || 0) + 1;
        return acc;
      }, {})
  ).sort((a, b) => b[1] - a[1]);

  const userNotifications = currentUser
    ? store.notifications.filter((n) => n.userId === currentUser.id)
    : [];
  const unreadCount = userNotifications.filter((n) => !n.read).length;

  const citizenVisibleIssues = accessibleIssues.filter((issue) => {
    const matchFilter =
      citizenIssueFilter === "all" || issue.status === citizenIssueFilter;
    const query = citizenIssueSearch.toLowerCase().trim();
    const matchSearch =
      !query ||
      issue.ticket.toLowerCase().includes(query) ||
      issue.title.toLowerCase().includes(query);
    return matchFilter && matchSearch;
  });

  const politicianVisibleIssues = sortedByDate(store.issues)
    .filter((issue) => issue.status !== "resolved")
    .filter((issue) => {
    const matchStatus =
      politicianIssueStatusFilter === "all" ||
      issue.status === politicianIssueStatusFilter;
    const matchPriority =
      politicianIssuePriorityFilter === "all" ||
      issue.priority === politicianIssuePriorityFilter;
    const query = politicianIssueSearch.toLowerCase().trim();
    const matchSearch =
      !query ||
      issue.ticket.toLowerCase().includes(query) ||
      issue.title.toLowerCase().includes(query) ||
      (issue.ward || "").toLowerCase().includes(query);
    return matchStatus && matchPriority && matchSearch;
  });

  // ─── Toast helper ─────────────────────────────────────────────────────────
  const pushToast = useCallback((message, kind = "success") => {
    const id = uid("toast");
    setToasts((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3500);
  }, []);

  // ─── Auth handlers ────────────────────────────────────────────────────────
  function handleLogin(e) {
    e.preventDefault();
    const errors = {};
    if (!loginForm.email.trim()) errors.email = "Email is required.";
    if (!loginForm.password) errors.password = "Password is required.";
    if (Object.keys(errors).length) {
      setLoginErrors(errors);
      return;
    }
    setLoginErrors({});
    const user = store.users.find(
      (u) =>
        u.email.toLowerCase() === loginForm.email.toLowerCase() &&
        u.password === loginForm.password
    );
    if (!user) {
      setLoginErrors({ email: "Email or password is incorrect." });
      return;
    }
    setSession({ userId: user.id });
    setIssueForm(defaultIssueForm(user));
    setProjectForm(defaultProjectForm(user));
  }

  function handleRegister(e) {
    e.preventDefault();
    const errors = {};
    if (!registerForm.name.trim()) errors.name = "Name is required.";
    if (!registerForm.email.trim()) errors.email = "Email is required.";
    if (!registerForm.password) errors.password = "Password is required.";
    if (registerForm.password && registerForm.password.length < 6)
      errors.password = "Password must be at least 6 characters.";
    if (
      store.users.some(
        (u) => u.email.toLowerCase() === registerForm.email.toLowerCase()
      )
    )
      errors.email = "An account with this email already exists.";
    if (Object.keys(errors).length) {
      setRegisterErrors(errors);
      return;
    }
    setRegisterErrors({});
    const newUser = {
      id: uid("user"),
      name: registerForm.name.trim(),
      email: registerForm.email.toLowerCase().trim(),
      password: registerForm.password,
      role: registerForm.role,
      constituency: registerForm.constituency,
      createdAt: isoNow(),
    };
    setStore((prev) => ({ ...prev, users: [...prev.users, newUser] }));
    setSession({ userId: newUser.id });
    setIssueForm(defaultIssueForm(newUser));
    setProjectForm(defaultProjectForm(newUser));
    pushToast(`Welcome, ${newUser.name}! Your account is ready.`);
  }

  function handleLogout() {
    setSession(null);
    setNotifOpen(false);
    setAccountOpen(false);
    setCitizenTab("overview");
    setPoliticianTab("overview");
  }

  // ─── Notification handlers ────────────────────────────────────────────────
  function handleMarkAllRead() {
    setStore((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.userId === currentUser?.id ? { ...n, read: true } : n
      ),
    }));
  }

  // ─── CSV export ───────────────────────────────────────────────────────────
  function handleExportCsv() {
    if (!currentUser) return;
    const issues =
      currentUser.role === "citizen"
        ? store.issues.filter((i) => i.createdBy.id === currentUser.id)
        : store.issues;
    const header = [
      "Ticket",
      "Title",
      "Category",
      "Priority",
      "Status",
      "Ward",
      "Department",
      "Desk",
      "Reporter",
      "Created",
      "Updated",
    ].join(",");
    const rows = issues.map((i) =>
      [
        i.ticket,
        `"${i.title}"`,
        i.category,
        i.priority,
        i.status,
        i.ward || "",
        i.department,
        i.assignedDesk,
        i.createdBy.name,
        i.createdAt,
        i.updatedAt,
      ].join(",")
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "nagariksetu-issues.csv";
    a.click();
    URL.revokeObjectURL(url);
    pushToast("Issues exported to CSV.");
  }

  // ─── Issue handlers ───────────────────────────────────────────────────────
  function handleIssueSubmit(e) {
    e.preventDefault();
    const errors = {};
    if (!issueForm.title.trim()) errors.title = "Title is required.";
    if (!issueForm.description.trim()) errors.description = "Description is required.";
    if (!issueForm.location.trim()) errors.location = "Location is required.";
    if (Object.keys(errors).length) {
      setIssueErrors(errors);
      return;
    }
    setIssueErrors({});
    const updatedStore = cloneData(store);
    updatedStore.counters.ticket = (updatedStore.counters.ticket || 2402) + 1;
    const ticket = `NS-${updatedStore.counters.ticket}`;
    const assignment = resolveAssignment(
      issueForm.category,
      issueForm.title,
      issueForm.description
    );
    const now = isoNow();
    const newIssue = {
      id: uid("issue"),
      ticket,
      title: issueForm.title.trim(),
      category: issueForm.category,
      priority: issueForm.priority,
      ward: issueForm.ward.trim() || currentUser.constituency,
      location: issueForm.location.trim(),
      constituency: currentUser.constituency,
      contact: issueForm.contact.trim(),
      description: issueForm.description.trim(),
      photoDataUrl: issueForm.photoDataUrl || "",
      department: assignment.department,
      assignedDesk: assignment.desk,
      status: "open",
      createdAt: now,
      updatedAt: now,
      createdBy: {
        id: currentUser.id,
        name: currentUser.name,
        email: currentUser.email,
      },
      timeline: [
        { at: now, actor: currentUser.name, note: "Complaint filed by citizen." },
        {
          at: now,
          actor: "System",
          note: `Auto-assigned to ${assignment.department} (${assignment.desk}).`,
        },
      ],
    };
    updatedStore.issues.unshift(newIssue);
    notifyRole(
      updatedStore,
      "politician",
      `New ${newIssue.priority} ${newIssue.category.toLowerCase()} issue ${ticket} needs review.`,
      uid
    );
    setStore(updatedStore);
    setIssueForm(defaultIssueForm(currentUser));
    pushToast(`Complaint ${ticket} submitted successfully.`);
  }

  function handleIssueStatusChange(issueId, newStatus) {
    function doChange() {
      const now = isoNow();
      setStore((prev) => {
        const next = cloneData(prev);
        const issue = next.issues.find((i) => i.id === issueId);
        if (!issue) return prev;
        issue.status = newStatus;
        issue.updatedAt = now;
        issue.timeline.push({
          at: now,
          actor: currentUser.name,
          note: `Status changed to ${newStatus.replace("_", " ")}.`,
        });
        pushNotification(
          next,
          issue.createdBy.id,
          newStatus === "resolved"
            ? `${issue.ticket} was marked resolved. It no longer appears on your representative's active desk.`
            : `${issue.ticket} status updated to ${newStatus.replace("_", " ")}.`,
          uid
        );
        return next;
      });
      pushToast(`Issue status updated.`);
    }
    if (newStatus === "resolved") {
      setConfirmDialog({
        message: "Mark this issue as resolved? This cannot be undone easily.",
        onConfirm: doChange,
      });
    } else {
      doChange();
    }
  }

  function handleBulkResolve() {
    if (!selectedIssueIds.size) return;
    const resolveCount = selectedIssueIds.size;
    setConfirmDialog({
      message: `Resolve ${resolveCount} selected issue(s)? This cannot be undone easily.`,
      onConfirm: () => {
        const now = isoNow();
        setStore((prev) => {
          const next = cloneData(prev);
          selectedIssueIds.forEach((issueId) => {
            const issue = next.issues.find((i) => i.id === issueId);
            if (issue && issue.status !== "resolved") {
              issue.status = "resolved";
              issue.updatedAt = now;
              issue.timeline.push({
                at: now,
                actor: currentUser.name,
                note: "Bulk resolved by representative.",
              });
              pushNotification(
                next,
                issue.createdBy.id,
                `${issue.ticket} was marked resolved and removed from the representative's active desk.`,
                uid
              );
            }
          });
          return next;
        });
        setSelectedIssueIds(new Set());
        pushToast(`${resolveCount} issue(s) marked as resolved.`);
      },
    });
  }

  function handleIssueToggleSelect(issueId) {
    setSelectedIssueIds((prev) => {
      const next = new Set(prev);
      next.has(issueId) ? next.delete(issueId) : next.add(issueId);
      return next;
    });
  }

  function handleIssueComment(issueId, comment) {
    if (!comment.trim()) return;
    const now = isoNow();
    setStore((prev) => {
      const next = cloneData(prev);
      const issue = next.issues.find((i) => i.id === issueId);
      if (!issue) return prev;
      issue.updatedAt = now;
      issue.timeline.push({
        at: now,
        actor: currentUser.name,
        note: comment.trim(),
      });
      return next;
    });
    pushToast("Comment added to issue timeline.");
  }

  // ─── Meeting handlers ─────────────────────────────────────────────────────
  function handleMeetingSubmit(e) {
    e.preventDefault();
    const errors = {};
    if (!meetingForm.topic.trim()) errors.topic = "Topic is required.";
    if (!meetingForm.date) errors.date = "Date is required.";
    if (!meetingForm.time) errors.time = "Time is required.";
    if (Object.keys(errors).length) {
      setMeetingErrors(errors);
      return;
    }
    setMeetingErrors({});
    const now = isoNow();
    const newMeeting = {
      id: uid("meeting"),
      topic: meetingForm.topic.trim(),
      date: meetingForm.date,
      time: meetingForm.time,
      mode: meetingForm.mode,
      details: meetingForm.details.trim(),
      status: "pending",
      note: "",
      createdAt: now,
      updatedAt: now,
      createdBy: { id: currentUser.id, name: currentUser.name },
    };
    setStore((prev) => {
      const next = cloneData(prev);
      next.meetings.unshift(newMeeting);
      notifyRole(
        next,
        "politician",
        `New meeting request from ${currentUser.name}: "${newMeeting.topic}".`,
        uid
      );
      return next;
    });
    setMeetingForm(defaultMeetingForm());
    pushToast("Meeting request submitted.");
  }

  function handleMeetingStatusChange(meetingId, newStatus) {
    function doChange() {
      const now = isoNow();
      setStore((prev) => {
        const next = cloneData(prev);
        const meeting = next.meetings.find((m) => m.id === meetingId);
        if (!meeting) return prev;
        meeting.status = newStatus;
        meeting.updatedAt = now;
        pushNotification(
          next,
          meeting.createdBy.id,
          `Your meeting "${meeting.topic}" was ${newStatus}.`,
          uid
        );
        return next;
      });
      pushToast(`Meeting ${newStatus}.`);
    }
    if (newStatus === "declined") {
      setConfirmDialog({
        message: "Decline this meeting request?",
        onConfirm: doChange,
      });
    } else {
      doChange();
    }
  }

  // ─── Poll handlers ────────────────────────────────────────────────────────
  function handlePollSubmit(e) {
    e.preventDefault();
    const errors = {};
    if (!pollForm.question.trim()) errors.question = "Question is required.";
    const opts = pollForm.options
      .split("\n")
      .map((o) => o.trim())
      .filter(Boolean);
    if (opts.length < 2) errors.options = "At least 2 options are required (one per line).";
    if (!pollForm.endDate) {
      errors.endDate = "End date is required.";
    } else if (new Date(`${pollForm.endDate}T23:59:59`) < new Date()) {
      errors.endDate = "End date must be in the future.";
    }
    if (Object.keys(errors).length) {
      setPollErrors(errors);
      return;
    }
    setPollErrors({});
    const now = isoNow();
    const newPoll = {
      id: uid("poll"),
      question: pollForm.question.trim(),
      endDate: pollForm.endDate,
      createdAt: now,
      updatedAt: now,
      createdById: currentUser.id,
      createdByName: currentUser.name,
      audience: "citizens",
      options: opts.map((text) => ({ id: uid("opt"), text, votes: [] })),
    };
    setStore((prev) => {
      const next = cloneData(prev);
      next.polls.unshift(newPoll);
      return next;
    });
    setPollForm(defaultPollForm());
    pushToast("Poll published.");
  }

  function handlePollVote(pollId, optionId) {
    if (!currentUser) return;
    setStore((prev) => {
      const next = cloneData(prev);
      const poll = next.polls.find((p) => p.id === pollId);
      if (!poll || userHasVoted(poll, currentUser.id)) return prev;
      const option = poll.options.find((o) => o.id === optionId);
      if (!option) return prev;
      option.votes.push(currentUser.id);
      poll.updatedAt = isoNow();
      return next;
    });
  }

  // ─── Project handlers ─────────────────────────────────────────────────────
  function handleProjectSubmit(e) {
    e.preventDefault();
    const errors = {};
    if (!projectForm.title.trim()) errors.title = "Title is required.";
    if (!projectForm.budget) errors.budget = "Budget is required.";
    if (!projectForm.targetDate) errors.targetDate = "Target date is required.";
    if (Object.keys(errors).length) {
      setProjectErrors(errors);
      return;
    }
    setProjectErrors({});
    const now = isoNow();
    const newProject = {
      id: uid("project"),
      title: projectForm.title.trim(),
      ward: projectForm.ward.trim() || currentUser.constituency,
      budget: Number(projectForm.budget),
      targetDate: projectForm.targetDate,
      description: projectForm.description.trim(),
      status: "planned",
      progress: 0,
      completionPhotoDataUrl: "",
      completionVotes: {},
      createdAt: now,
      updatedAt: now,
      createdByName: currentUser.name,
    };
    setStore((prev) => {
      const next = cloneData(prev);
      next.projects.unshift(newProject);
      notifyRole(
        next,
        "citizen",
        `New project "${newProject.title}" published in ${newProject.ward}.`,
        uid
      );
      return next;
    });
    setProjectForm(defaultProjectForm(currentUser));
    pushToast("Project added.");
  }

  function handleProjectStatusChange(projectId, newStatus) {
    if (newStatus === "completed" || newStatus === "pending_verification") {
      pushToast(
        "Upload a completion photo while the project is Active. Citizens must approve by majority before it can complete.",
        "warning"
      );
      return;
    }
    const now = isoNow();
    setStore((prev) => {
      const next = cloneData(prev);
      const project = next.projects.find((p) => p.id === projectId);
      if (!project) return prev;
      project.status = newStatus;
      project.updatedAt = now;
      return next;
    });
  }

  function handleProjectCompletionProof(projectId, file) {
    if (!file?.type?.startsWith("image/")) {
      pushToast("Choose an image file for completion proof.", "warning");
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      const url = String(e.target?.result || "");
      if (!url) return;
      setStore((prev) => {
        const next = cloneData(prev);
        const project = next.projects.find((p) => p.id === projectId);
        if (!project || project.status !== "active") return prev;
        project.completionPhotoDataUrl = url;
        project.completionVotes = {};
        project.status = "pending_verification";
        project.updatedAt = isoNow();
        return next;
      });
      pushToast("Completion photo sent for public review.");
    };
    reader.readAsDataURL(file);
  }

  function handleProjectCompletionVote(projectId, vote) {
    if (!currentUser || currentUser.role !== "citizen") return;
    let promoted = false;
    setStore((prev) => {
      const next = cloneData(prev);
      const project = next.projects.find((p) => p.id === projectId);
      if (!project || project.status !== "pending_verification") return prev;
      const completionVotes = { ...(project.completionVotes || {}), [currentUser.id]: vote };
      project.completionVotes = completionVotes;
      project.updatedAt = isoNow();
      const vals = Object.values(completionVotes);
      const approve = vals.filter((v) => v === "approve").length;
      const reject = vals.filter((v) => v === "reject").length;
      if (approve > reject && approve >= 1) {
        project.status = "completed";
        project.progress = 100;
        promoted = true;
      }
      return next;
    });
    if (promoted) {
      pushToast("Majority approved — this project is now marked completed.");
    }
  }

  function handleProjectProgressChange(projectId, value) {
    const now = isoNow();
    setStore((prev) => {
      const next = cloneData(prev);
      const project = next.projects.find((p) => p.id === projectId);
      if (!project) return prev;
      project.progress = Number(value);
      project.updatedAt = now;
      return next;
    });
  }

  // ─── Announcement handlers ────────────────────────────────────────────────
  function handleAnnouncementSubmit(e) {
    e.preventDefault();
    const errors = {};
    if (!announcementForm.message.trim())
      errors.message = "Message is required.";
    if (Object.keys(errors).length) {
      setAnnouncementErrors(errors);
      return;
    }
    setAnnouncementErrors({});
    const now = isoNow();
    const newAnnouncement = {
      id: uid("announce"),
      message: announcementForm.message.trim(),
      priority: announcementForm.priority,
      createdAt: now,
      createdById: currentUser.id,
      createdByName: currentUser.name,
    };
    setStore((prev) => {
      const next = cloneData(prev);
      next.announcements.unshift(newAnnouncement);
      notifyRole(
        next,
        "citizen",
        `New announcement: "${newAnnouncement.message.slice(0, 60)}${newAnnouncement.message.length > 60 ? "…" : ""}"`,
        uid
      );
      return next;
    });
    setAnnouncementForm(defaultAnnouncementForm());
    pushToast("Announcement published.");
  }

  // ─── Promise handlers ─────────────────────────────────────────────────────
  function handlePromiseSubmit(e) {
    e.preventDefault();
    const errors = {};
    if (!promiseForm.title.trim()) errors.title = "Title is required.";
    if (!promiseForm.targetDate) errors.targetDate = "Target date is required.";
    if (Object.keys(errors).length) {
      setPromiseErrors(errors);
      return;
    }
    setPromiseErrors({});
    const now = isoNow();
    const newPromise = {
      id: uid("promise"),
      title: promiseForm.title.trim(),
      targetDate: promiseForm.targetDate,
      details: promiseForm.details.trim(),
      progress: 0,
      createdAt: now,
      createdById: currentUser.id,
      createdByName: currentUser.name,
    };
    setStore((prev) => {
      const next = cloneData(prev);
      next.promises.unshift(newPromise);
      return next;
    });
    setPromiseForm(defaultPromiseForm());
    pushToast("Promise added.");
  }

  function handlePromiseProgressChange(promiseId, value) {
    setStore((prev) => {
      const next = cloneData(prev);
      const promise = next.promises.find((p) => p.id === promiseId);
      if (!promise) return prev;
      promise.progress = Number(value);
      promise.updatedAt = isoNow();
      return next;
    });
  }

  // ─── Work locator ─────────────────────────────────────────────────────────
  function handleLocatorChange(role, field, value) {
    if (role === "citizen") {
      setCitizenLocator((prev) => {
        const next = { ...prev, [field]: value };
        setCitizenWorkItems(resolveWorkItems(store, next));
        return next;
      });
    } else {
      setPoliticianLocator((prev) => {
        const next = { ...prev, [field]: value };
        setPoliticianWorkItems(resolveWorkItems(store, next));
        return next;
      });
    }
  }

  // ─── Chatbot ──────────────────────────────────────────────────────────────
  function handleChatPrompt(prompt) {
    setChatOpen(true);
    if (prompt) {
      setTimeout(() => sendChatMessage(prompt), 80);
    }
  }

  async function sendChatMessage(text) {
    if (!text.trim()) return;
    const userMsg = {
      id: createChatId("user"),
      role: "user",
      content: text.trim(),
      timestamp: Date.now(),
    };
    setChatMessages((prev) => [...prev, userMsg]);
    setChatTyping(true);
    try {
      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text.trim(), currentUser }),
      });
      const data = await resp.json();
      const assistantMsg = {
        id: createChatId("assistant"),
        role: "assistant",
        content: data.reply || "Sorry, I could not process that request.",
        timestamp: Date.now(),
        intent: data.intent || "",
        suggestions: Array.isArray(data.quickReplies) ? data.quickReplies : [],
      };
      if (data.store) {
        setStore((prev) => ({ ...prev, ...data.store }));
      }
      setChatMessages((prev) => [...prev, assistantMsg]);
    } catch (_) {
      setChatMessages((prev) => [
        ...prev,
        {
          id: createChatId("assistant"),
          role: "assistant",
          content: "The support service is unavailable. Please ensure the Python server is running.",
          timestamp: Date.now(),
          intent: "error",
          suggestions: DEFAULT_CHAT_SUGGESTIONS,
        },
      ]);
    } finally {
      setChatTyping(false);
    }
  }

  function handleChatSubmit(e) {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text) return;
    setChatInput("");
    sendChatMessage(text);
  }

  // ─── Topbar ───────────────────────────────────────────────────────────────
  const topbar = session
    ? html`
        <div class="topbar">
          <div class="brand-block">
            <p class="eyebrow">NagarikSetu</p>
            <h1>Civic portal</h1>
          </div>
          <div class="topbar-actions">
            <button
              class="icon-button theme-toggle"
              type="button"
              title="Toggle dark mode"
              onClick=${() => setDarkMode((d) => !d)}
            >
              ${darkMode ? "☀️" : "🌙"}
            </button>
            <button
              class="search-shortcut-btn"
              type="button"
              title="Search (press /)"
              onClick=${() => setSearchOpen(true)}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><line x1="16.5" y1="16.5" x2="22" y2="22"/></svg>
              <span class="search-shortcut-key">/</span>
            </button>
            <${NotificationPanel}
              open=${notifOpen}
              unreadCount=${unreadCount}
              items=${userNotifications}
              onToggle=${() => { setNotifOpen((o) => !o); setAccountOpen(false); }}
              onMarkAllRead=${handleMarkAllRead}
            />
            <${AccountMenu}
              open=${accountOpen}
              user=${currentUser}
              onToggle=${() => { setAccountOpen((o) => !o); setNotifOpen(false); }}
              onExport=${handleExportCsv}
              onLogout=${handleLogout}
            />
          </div>
        </div>
      `
    : null;

  // ─── Active view ──────────────────────────────────────────────────────────
  let activeView;
  if (!session) {
    activeView = renderAuthView({
      authMode,
      loginForm,
      registerForm,
      setAuthMode,
      setLoginForm,
      setRegisterForm,
      loginErrors,
      registerErrors,
      setLoginErrors,
      setRegisterErrors,
      handleLogin,
      handleRegister,
    });
  } else if (currentUser?.role === "politician") {
    activeView = renderPoliticianView({
      store,
      currentUser,
      announcements,
      polls,
      meetings,
      projects,
      promises,
      politicianTab,
      setPoliticianTab,
      recentActivity,
      backlogByCategory,
      politicianVisibleIssues,
      projectForm,
      setProjectForm,
      projectErrors,
      announcementForm,
      setAnnouncementForm,
      announcementErrors,
      promiseForm,
      setPromiseForm,
      promiseErrors,
      politicianIssueStatusFilter,
      setPoliticianIssueStatusFilter,
      politicianIssuePriorityFilter,
      setPoliticianIssuePriorityFilter,
      politicianIssueSearch,
      setPoliticianIssueSearch,
      politicianLocator,
      politicianWorkItems,
      selectedIssueIds,
      handleIssueStatusChange,
      handleIssueToggleSelect,
      handleBulkResolve,
      handleMeetingStatusChange,
      handleProjectStatusChange,
      handleProjectProgressChange,
      handleProjectCompletionProof,
      handlePromiseProgressChange,
      handleProjectSubmit,
      handleAnnouncementSubmit,
      handlePromiseSubmit,
      handleChatPrompt,
      handleLocatorChange,
    });
  } else {
    activeView = renderCitizenView({
      store,
      currentUser,
      accessibleIssues,
      announcements,
      polls,
      meetings,
      projects,
      promises,
      recentActivity,
      citizenTab,
      setCitizenTab,
      issueForm,
      setIssueForm,
      issueErrors,
      meetingForm,
      setMeetingForm,
      meetingErrors,
      pollForm,
      setPollForm,
      pollErrors,
      citizenIssueFilter,
      setCitizenIssueFilter,
      citizenIssueSearch,
      setCitizenIssueSearch,
      citizenVisibleIssues,
      citizenLocator,
      citizenWorkItems,
      handleIssueSubmit,
      handleMeetingSubmit,
      handlePollSubmit,
      handlePollVote,
      handleChatPrompt,
      handleLocatorChange,
      handleIssueComment,
      handleProjectCompletionVote,
    });
  }

  // ─── Chatbot dock ─────────────────────────────────────────────────────────
  const chatDock = session
    ? html`
        <div class="chatbot-dock">
          ${chatOpen
            ? html`
                <div class=${"chatbot-panel " + (chatOpen ? "is-open" : "")}>
                  <div class="chatbot-panel__head">
                    <div>
                      <strong>Support Desk</strong>
                      <p class="chatbot-panel__status">NagarikSetu civic assistant</p>
                    </div>
                    <button class="mini-button" type="button" onClick=${() => setChatOpen(false)}>✕</button>
                  </div>
                  <${ChatWindow}
                    messages=${chatMessages}
                    typing=${chatTyping}
                    onPromptSelect=${handleChatPrompt}
                  />
                  <div class="chatbot-panel__composer">
                    <div class="composer-field">
                      <form onSubmit=${handleChatSubmit}>
                        <input
                          type="text"
                          value=${chatInput}
                          onInput=${(e) => setChatInput(e.target.value)}
                          placeholder="Type a message…"
                          autocomplete="off"
                        />
                      </form>
                    </div>
                    <button class="button button--primary" type="button" onClick=${handleChatSubmit}>Send</button>
                  </div>
                </div>
              `
            : null}
          <button
            class=${"chatbot-launcher " + (chatOpen ? "is-active" : "")}
            type="button"
            onClick=${() => setChatOpen((o) => !o)}
            title="Open support chat"
          >
            <div class="chatbot-launcher__pulse"></div>
            <div class="chatbot-launcher__shell">
              <${LauncherIconInline} />
            </div>
          </button>
        </div>
      `
    : null;

  const confirmDialogEl = confirmDialog
    ? html`
        <${ConfirmDialog}
          message=${confirmDialog.message}
          onConfirm=${() => {
            confirmDialog.onConfirm();
            setConfirmDialog(null);
          }}
          onCancel=${() => setConfirmDialog(null)}
        />
      `
    : null;

  const searchEl = searchOpen
    ? html`
        <${GlobalSearch}
          store=${store}
          onClose=${() => setSearchOpen(false)}
          onNavigate=${({ role, tab }) => {
            if (role === "citizen") setCitizenTab(tab);
            else setPoliticianTab(tab);
            setSearchOpen(false);
          }}
        />
      `
    : null;

  return html`
    <div class=${session ? "page-shell" : "page-shell page-shell--auth"}>
      ${topbar}
      ${activeView}
      ${chatDock}
      <${ToastHost} toasts=${toasts} />
      ${confirmDialogEl}
      ${searchEl}
    </div>
  `;
}

// ── Inline chatbot window (auto-scroll) ──────────────────────────────────────
function ChatWindow({ messages, typing, onPromptSelect }) {
  const { ChatMessage } = window.__ns_components__ || {};
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing]);

  return html`
    <div class="chatbot-panel__body">
      ${messages.map(
        (msg) => html`
          <article
            key=${msg.id}
            class=${"message-card " + (msg.role === "assistant" ? "assistant" : "user")}
          >
            <div class="message-card__meta">
              <span>${msg.role === "assistant" ? "Support Desk" : "You"}</span>
              <time>${new Date(msg.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time>
            </div>
            <p class="message-card__content">${msg.content}</p>
            ${msg.intent ? html`<span class="message-intent">${msg.intent}</span>` : null}
            ${msg.role === "assistant" && Array.isArray(msg.suggestions) && msg.suggestions.length
              ? html`
                  <div class="prompt-row">
                    ${msg.suggestions.map(
                      (s) => html`
                        <button key=${s} class="prompt-chip" type="button" onClick=${() => onPromptSelect(s)}>
                          ${s}
                        </button>
                      `
                    )}
                  </div>
                `
              : null}
          </article>
        `
      )}
      ${typing
        ? html`
            <div class="message-card assistant">
              <div class="message-card__meta"><span>Support Desk</span></div>
              <div class="typing-indicator">
                <span></span><span></span><span></span>
              </div>
            </div>
          `
        : null}
      <div ref=${endRef}></div>
    </div>
  `;
}

// ── Inline launcher icon ──────────────────────────────────────────────────────
function LauncherIconInline() {
  return html`
    <svg viewBox="0 0 72 72" aria-hidden="true" class="launcher-icon">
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
      <path d="M36 10c10 0 18 7.9 18.4 17.9l.1 2.1v6.3c3.8 2.3 6.3 6.4 6.3 11.4 0 7.5-6.1 13.6-13.6 13.6H24.8c-7.5 0-13.6-6.1-13.6-13.6 0-5 2.5-9.2 6.3-11.4V30c0-10.5 8.1-20 18.5-20Z" fill="url(#iconShell)" />
      <rect x="20" y="24" width="32" height="16" rx="8" fill="url(#iconFace)" />
      <circle cx="30" cy="32" r="3.2" fill="#0f172a" />
      <circle cx="42" cy="32" r="3.2" fill="#0f172a" />
      <path d="M29 46c2.1 1.9 4.4 2.8 7 2.8s4.9-.9 7-2.8" fill="none" stroke="#fff7ed" strokeLinecap="round" strokeWidth="3" />
      <path d="M36 9v7" fill="none" stroke="#fdba74" strokeLinecap="round" strokeWidth="4" />
      <circle cx="36" cy="8" r="4" fill="#fde68a" />
    </svg>
  `;
}

// ── Mount ─────────────────────────────────────────────────────────────────────
export function mountApp() {
  const root = document.getElementById("root");
  ReactDOM.createRoot(root).render(html`<${App} />`);
}
