export function findRelevantIssues(text, issues) {
  const tokens = tokenizePrompt(text);
  if (!tokens.length) {
    return [];
  }
  return issues
    .map((issue) => {
      const haystack = normalizePrompt(
        [issue.ticket, issue.title, issue.description, issue.category, issue.department, issue.assignedDesk, issue.ward, issue.location]
          .filter(Boolean)
          .join(" ")
      );
      let score = 0;
      tokens.forEach((token) => {
        if (haystack.includes(token)) {
          score += token.length >= 5 ? 2 : 1;
        }
      });
      if (normalizePrompt(text).includes(normalizePrompt(issue.ticket))) {
        score += 4;
      }
      return { issue, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || new Date(b.issue.updatedAt) - new Date(a.issue.updatedAt));
}

export function extractTicket(text) {
  const match = text.match(/\bns-\d+\b/i);
  return match ? match[0].toUpperCase() : "";
}

export function extractWard(text) {
  const match = text.match(/\bward\s*(?:no\.?\s*)?([a-z0-9]+)\b/i);
  if (!match) {
    return "";
  }
  return normalizePrompt(`ward ${match[1]}`);
}

export function inferCategory(text) {
  const hints = [
    { category: "Roads", terms: ["road", "roads", "pothole", "footpath", "pavement"] },
    { category: "Water", terms: ["water", "pipeline", "tap", "leak"] },
    { category: "Sanitation", terms: ["garbage", "waste", "drain", "sewer", "trash"] },
    { category: "Safety", terms: ["safety", "streetlight", "street light", "dark", "crime"] },
    { category: "Healthcare", terms: ["health", "clinic", "hospital", "medical"] },
    { category: "Transport", terms: ["traffic", "signal", "bus", "transport"] },
    { category: "Education", terms: ["school", "education", "classroom"] },
  ];
  const match = hints.find((entry) => includesAny(text, entry.terms));
  return match ? match.category : "";
}

export function normalizePrompt(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function includesAny(text, terms) {
  return terms.some((term) => text.includes(term));
}

export function topCounts(items, keyFn, limit = 3) {
  return Object.entries(countBy(items, keyFn))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

export function tokenizePrompt(text) {
  const stopWords = new Set([
    "the",
    "and",
    "for",
    "with",
    "about",
    "this",
    "that",
    "from",
    "have",
    "has",
    "what",
    "when",
    "where",
    "which",
    "how",
    "please",
    "show",
    "tell",
    "give",
    "need",
    "want",
    "can",
    "could",
    "would",
    "should",
    "there",
    "your",
    "my",
    "our",
  ]);
  return normalizePrompt(text)
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 2 && !stopWords.has(token));
}

export function options(map, selected) {
  return Object.entries(map)
    .map(([value, label]) => `<option value="${value}" ${value === selected ? "selected" : ""}>${label}</option>`)
    .join("");
}

export function pollClosed(poll) {
  return new Date(`${poll.endDate}T23:59:59`).getTime() < Date.now();
}

export function pollTotalVotes(poll) {
  return poll.options.reduce((sum, option) => sum + option.votes.length, 0);
}

export function hasVoted(poll, userId) {
  return poll.options.some((option) => option.votes.includes(userId));
}

export function userVote(poll, userId) {
  const option = poll.options.find((entry) => entry.votes.includes(userId));
  return option ? option.id : null;
}

export function on(target, event, handler) {
  if (target) {
    target.addEventListener(event, handler);
  }
}

export function uid(prefix) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isoNow() {
  return new Date().toISOString();
}

export function daysAgo(value) {
  const date = new Date();
  date.setDate(date.getDate() - value);
  return date.toISOString();
}

export function daysFromNowDate(value) {
  const date = new Date();
  date.setDate(date.getDate() + value);
  return date.toISOString().slice(0, 10);
}

export function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value || "-";
  }
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatCurrency(amount) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(amount || 0));
}

export function dateStamp(date) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`;
}

export function clamp(value, min, max) {
  return Math.min(Math.max(Number(value || 0), min), max);
}

export function capitalize(value) {
  if (!value) {
    return "";
  }
  return value.charAt(0).toUpperCase() + value.slice(1);
}

export function countBy(items, fn) {
  return items.reduce((acc, item) => {
    const key = fn(item);
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});
}

export function csvCell(value) {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes("\n") || text.includes("\"")) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function emptyState(text) {
  return `<div class="empty-state">${escapeHtml(text)}</div>`;
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function escapeAttribute(value) {
  return escapeHtml(value).replace(/`/g, "&#96;");
}

export function escapeCss(value) {
  if (window.CSS && typeof window.CSS.escape === "function") {
    return window.CSS.escape(value);
  }
  return String(value).replace(/["\\]/g, "\\$&");
}
