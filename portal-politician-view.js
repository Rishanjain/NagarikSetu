import React from "https://esm.sh/react@18.3.1";
import htm from "https://esm.sh/htm@3.1.1";

import { ISSUE_STATUS_LABELS } from "./constants.js";
import {
  buildRealtimeLine,
  formatRelativeTime,
  ISSUE_PRIORITY_OPTIONS,
  POLITICIAN_TABS,
} from "./portal-helpers.js";
import {
  AnnouncementCard,
  EmptyState,
  Field,
  IssueCard,
  MeetingCard,
  PollCard,
  ProjectCard,
  PromiseCard,
  SectionCard,
  SectionTabs,
  StatCard,
  WorkLocator,
} from "./portal-components.js";
import { capitalize, formatCurrency } from "./utils.js";

const html = htm.bind(React.createElement);

function FieldError({ error }) {
  if (!error) return null;
  return html`<span class="field-error">${error}</span>`;
}

export function renderPoliticianView({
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
  projectErrors = {},
  announcementForm,
  setAnnouncementForm,
  announcementErrors = {},
  promiseForm,
  setPromiseForm,
  promiseErrors = {},
  politicianIssueStatusFilter,
  setPoliticianIssueStatusFilter,
  politicianIssuePriorityFilter,
  setPoliticianIssuePriorityFilter,
  politicianIssueSearch,
  setPoliticianIssueSearch,
  politicianLocator,
  politicianWorkItems,
  selectedIssueIds = new Set(),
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
}) {
  const activeIssues = store.issues.filter((i) => i.status !== "resolved");
  const pendingMeetings = meetings.filter((m) => m.status === "pending");
  const openBudget = projects
    .filter((p) => p.status !== "completed")
    .reduce((sum, p) => sum + Number(p.budget || 0), 0);
  const livePolls = polls;

  let mainContent = null;

  if (politicianTab === "overview") {
    mainContent = html`
      <div className="stack">
        <${SectionCard}
          eyebrow="Backlog"
          title="Issue pressure points"
          meta="Categories with the highest unresolved load."
        >
          <div className="overview-list">
            ${backlogByCategory.length
              ? backlogByCategory.map(
                  ([category, count]) => html`
                    <article key=${category} className="overview-item">
                      <strong>${category}</strong>
                      <span>${count} active</span>
                    </article>
                  `
                )
              : html`<${EmptyState} title="No active backlog" text="All tracked issues are resolved." />`}
          </div>
        </${SectionCard}>
        <${SectionCard}
          eyebrow="Announcements"
          title="Published updates"
          meta="Most recent communication visible to citizens."
        >
          <div className="stack">
            ${announcements.slice(0, 4).map((a) => html`<${AnnouncementCard} key=${a.id} announcement=${a} />`)}
          </div>
        </${SectionCard}>
      </div>
    `;
  }

  if (politicianTab === "issues") {
    mainContent = html`
      <div className="stack">
        <${SectionCard}
          eyebrow="Issue Desk"
          title="Review and update complaints"
          actions=${html`
            <div className="card-tools card-tools--wrap">
              <select value=${politicianIssueStatusFilter} onInput=${(e) => setPoliticianIssueStatusFilter(e.target.value)}>
                <option value="all">All status</option>
                ${Object.entries(ISSUE_STATUS_LABELS)
                  .filter(([v]) => v !== "resolved")
                  .map(([v, l]) => html`<option key=${v} value=${v}>${l}</option>`)}
              </select>
              <select value=${politicianIssuePriorityFilter} onInput=${(e) => setPoliticianIssuePriorityFilter(e.target.value)}>
                <option value="all">All priority</option>
                ${ISSUE_PRIORITY_OPTIONS.map(
                  (v) => html`<option key=${v} value=${v}>${capitalize(v)}</option>`
                )}
              </select>
              <input
                type="search"
                value=${politicianIssueSearch}
                onInput=${(e) => setPoliticianIssueSearch(e.target.value)}
                placeholder="Search issues"
              />
            </div>
          `}
        >
          <div className="stack">
            ${politicianVisibleIssues.length
              ? politicianVisibleIssues.map(
                  (issue) => html`
                    <${IssueCard}
                      key=${issue.id}
                      issue=${issue}
                      canUpdateStatus=${true}
                      canSelect=${true}
                      isSelected=${selectedIssueIds.has(issue.id)}
                      onToggleSelect=${handleIssueToggleSelect}
                      onStatusChange=${handleIssueStatusChange}
                      onTrack=${(ticket) => handleChatPrompt(`Track ticket ${ticket}`)}
                    />
                  `
                )
              : html`<${EmptyState} title="No matching issues" text="Adjust the filters to widen the queue." />`}
          </div>
        </${SectionCard}>

        ${selectedIssueIds.size > 0
          ? html`
              <div className="bulk-bar">
                <p>${selectedIssueIds.size} issue${selectedIssueIds.size === 1 ? "" : "s"} selected</p>
                <button className="button button--primary" type="button" onClick=${handleBulkResolve}>
                  ✓ Resolve selected
                </button>
              </div>
            `
          : null}
      </div>
    `;
  }

  if (politicianTab === "polls") {
    mainContent = html`
      <${SectionCard}
        eyebrow="Public Polls"
        title="Citizen poll results"
        meta="Citizens create polls. This desk is read-only for result monitoring."
      >
        <div className="stack">
          ${polls.length
            ? polls.map((p) => html`<${PollCard} key=${p.id} poll=${p} currentUser=${currentUser} />`)
            : html`<${EmptyState} title="No polls available" text="Citizen-created polls will appear here." />`}
        </div>
      </${SectionCard}>
    `;
  }

  if (politicianTab === "meetings") {
    mainContent = html`
      <${SectionCard}
        eyebrow="Meetings"
        title="Approve and close requests"
        meta="Meeting decisions update the citizen notification bell automatically."
      >
        <div className="stack">
          ${meetings.length
            ? meetings.map(
                (m) => html`
                  <${MeetingCard}
                    key=${m.id}
                    meeting=${m}
                    canManage=${true}
                    onStatusChange=${handleMeetingStatusChange}
                  />
                `
              )
            : html`<${EmptyState} title="No meetings pending" text="Meeting requests will appear here." />`}
        </div>
      </${SectionCard}>
    `;
  }

  if (politicianTab === "projects") {
    mainContent = html`
      <div className="stack">
        <${SectionCard}
          eyebrow="New Project"
          title="Add a project"
          meta="Publish project scope, budget, and target date."
        >
          <form className="form-stack" onSubmit=${handleProjectSubmit}>
            <div className="form-grid">
              <${Field} label="Title">
                <input
                  type="text"
                  value=${projectForm.title}
                  className=${projectErrors.title ? "field-error-input" : ""}
                  onInput=${(e) => setProjectForm((c) => ({ ...c, title: e.target.value }))}
                />
                <${FieldError} error=${projectErrors.title} />
              </${Field}>
              <${Field} label="Constituency / area">
                <input
                  type="text"
                  value=${projectForm.ward}
                  placeholder=${currentUser.constituency}
                  onInput=${(e) => setProjectForm((c) => ({ ...c, ward: e.target.value }))}
                />
              </${Field}>
              <${Field} label="Budget (₹)">
                <input
                  type="number"
                  min="0"
                  value=${projectForm.budget}
                  className=${projectErrors.budget ? "field-error-input" : ""}
                  onInput=${(e) => setProjectForm((c) => ({ ...c, budget: e.target.value }))}
                />
                <${FieldError} error=${projectErrors.budget} />
              </${Field}>
              <${Field} label="Target date">
                <input
                  type="date"
                  value=${projectForm.targetDate}
                  className=${projectErrors.targetDate ? "field-error-input" : ""}
                  onInput=${(e) => setProjectForm((c) => ({ ...c, targetDate: e.target.value }))}
                />
                <${FieldError} error=${projectErrors.targetDate} />
              </${Field}>
            </div>
            <${Field} label="Description">
              <textarea rows="4" value=${projectForm.description} onInput=${(e) => setProjectForm((c) => ({ ...c, description: e.target.value }))}></textarea>
            </${Field}>
            <button className="button button--primary" type="submit">
              Add project
            </button>
          </form>
        </${SectionCard}>
        <${SectionCard}
          eyebrow="Projects"
          title="Manage active delivery"
          meta="Marking a project completed requires a photo and a citizen majority approving that proof."
        >
          <div className="stack">
            ${projects.length
              ? projects.map(
                  (p) => html`
                    <${ProjectCard}
                      key=${p.id}
                      project=${p}
                      canManage=${true}
                      currentUser=${currentUser}
                      onStatusChange=${handleProjectStatusChange}
                      onProgressChange=${handleProjectProgressChange}
                      onCompletionProofFile=${handleProjectCompletionProof}
                    />
                  `
                )
              : html`<${EmptyState} title="No projects yet" text="Publish the first project from this tab." />`}
          </div>
        </${SectionCard}>
      </div>
    `;
  }

  if (politicianTab === "communication") {
    mainContent = html`
      <div className="stack">
        <${SectionCard}
          eyebrow="Announcement"
          title="Publish a public update"
          meta="Announcements are pushed to citizens immediately."
        >
          <form className="form-stack" onSubmit=${handleAnnouncementSubmit}>
            <div className="form-grid">
              <${Field} label="Message">
                <textarea
                  rows="4"
                  value=${announcementForm.message}
                  className=${announcementErrors.message ? "field-error-input" : ""}
                  onInput=${(e) => setAnnouncementForm((c) => ({ ...c, message: e.target.value }))}
                ></textarea>
                <${FieldError} error=${announcementErrors.message} />
              </${Field}>
              <${Field} label="Priority">
                <select value=${announcementForm.priority} onInput=${(e) => setAnnouncementForm((c) => ({ ...c, priority: e.target.value }))}>
                  <option value="normal">Normal</option>
                  <option value="important">Important</option>
                  <option value="urgent">Urgent</option>
                </select>
              </${Field}>
            </div>
            <button className="button button--primary" type="submit">
              Publish announcement
            </button>
          </form>
        </${SectionCard}>

        <${SectionCard}
          eyebrow="Promise"
          title="Add a delivery commitment"
          meta="Promises stay visible to citizens with progress tracking."
        >
          <form className="form-stack" onSubmit=${handlePromiseSubmit}>
            <div className="form-grid">
              <${Field} label="Title">
                <input
                  type="text"
                  value=${promiseForm.title}
                  className=${promiseErrors.title ? "field-error-input" : ""}
                  onInput=${(e) => setPromiseForm((c) => ({ ...c, title: e.target.value }))}
                />
                <${FieldError} error=${promiseErrors.title} />
              </${Field}>
              <${Field} label="Target date">
                <input
                  type="date"
                  value=${promiseForm.targetDate}
                  className=${promiseErrors.targetDate ? "field-error-input" : ""}
                  onInput=${(e) => setPromiseForm((c) => ({ ...c, targetDate: e.target.value }))}
                />
                <${FieldError} error=${promiseErrors.targetDate} />
              </${Field}>
            </div>
            <${Field} label="Details">
              <textarea rows="4" value=${promiseForm.details} onInput=${(e) => setPromiseForm((c) => ({ ...c, details: e.target.value }))}></textarea>
            </${Field}>
            <button className="button button--primary" type="submit">
              Add promise
            </button>
          </form>
        </${SectionCard}>

        <${SectionCard} eyebrow="Promises" title="Current commitments">
          <div className="stack">
            ${promises.length
              ? promises.map(
                  (p) => html`
                    <${PromiseCard}
                      key=${p.id}
                      promise=${p}
                      canManage=${true}
                      onProgressChange=${handlePromiseProgressChange}
                    />
                  `
                )
              : html`<${EmptyState} title="No promises published" text="Add the first promise from this tab." />`}
          </div>
        </${SectionCard}>
      </div>
    `;
  }

  if (politicianTab === "locator") {
    mainContent = html`
      <${WorkLocator}
        title="Track complaints and projects across Delhi"
        values=${politicianLocator}
        onChange=${(field, value) => handleLocatorChange("politician", field, value)}
        results=${politicianWorkItems}
      />
    `;
  }

  return html`
    <main className="portal-shell">
      <section className="hero card">
        <div className="card__body hero__body">
          <div>
            <p className="eyebrow">Representative Workspace</p>
            <h2>${currentUser.name}</h2>
            <p className="lead">
              Review complaints, watch citizen poll results, manage projects, and publish updates that sync back to every citizen account.
            </p>
          </div>
          <div className="hero__meta">
            <div>
              <span>Constituency</span>
              <strong>${currentUser.constituency}</strong>
            </div>
            <div>
              <span>Active backlog</span>
              <strong>${activeIssues.length}</strong>
            </div>
          </div>
        </div>
      </section>

      <div className="ticker">${buildRealtimeLine(store, currentUser)}</div>

      <section className="stats-grid">
        <${StatCard}
          label="Active Issues"
          value=${activeIssues.length}
          detail="Unresolved complaints across the current dataset."
          tone="warning"
        />
        <${StatCard}
          label="Live Polls"
          value=${livePolls.length}
          detail="Citizen-created polls with visible results."
          tone="info"
        />
        <${StatCard}
          label="Pending Meetings"
          value=${pendingMeetings.length}
          detail="Citizen requests requiring a meeting decision."
          tone="neutral"
        />
        <${StatCard}
          label="Active Budget"
          value=${formatCurrency(openBudget)}
          detail="Budget attached to planned and active projects."
          tone="success"
        />
      </section>

      <${SectionTabs} tabs=${POLITICIAN_TABS} active=${politicianTab} onChange=${setPoliticianTab} />

      <div className="content-grid">
        <div className="stack">${mainContent}</div>
        <aside className="stack">
          <${SectionCard}
            eyebrow="Urgent Queue"
            title="High-priority issues"
            meta="Complaints tagged high priority or emergency signals."
          >
            <div className="stack">
              ${activeIssues.filter((i) => i.priority === "high").slice(0, 4).length
                ? activeIssues
                    .filter((i) => i.priority === "high")
                    .slice(0, 4)
                    .map(
                      (issue) => html`
                        <article key=${issue.id} className="mini-feed">
                          <p>${issue.ticket} | ${issue.title}</p>
                          <small>${issue.ward || issue.location || issue.category}</small>
                          <span>${ISSUE_STATUS_LABELS[issue.status]}</span>
                        </article>
                      `
                    )
                : html`<${EmptyState} title="No urgent items" text="High-priority queue is clear." />`}
            </div>
          </${SectionCard}>
          <${SectionCard}
            eyebrow="Activity"
            title="Latest movement"
            meta="Recent changes across the shared workspace."
          >
            <div className="stack">
              ${recentActivity.length
                ? recentActivity.slice(0, 5).map(
                    (item) => html`
                      <article key=${item.id} className="mini-feed">
                        <p>${item.title}</p>
                        <small>${item.kind} | ${item.meta}</small>
                        <span>${formatRelativeTime(item.at)}</span>
                      </article>
                    `
                  )
                : html`<${EmptyState} title="No recent movement" text="Shared activity will appear here." />`}
            </div>
          </${SectionCard}>
        </aside>
      </div>
    </main>
  `;
}
