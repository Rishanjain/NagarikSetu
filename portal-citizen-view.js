import React from "https://esm.sh/react@18.3.1";
import htm from "https://esm.sh/htm@3.1.1";

import { ISSUE_STATUS_LABELS } from "./constants.js";
import {
  buildRealtimeLine,
  buildSlaSummary,
  CITIZEN_TABS,
  formatRelativeTime,
  ISSUE_CATEGORY_OPTIONS,
  ISSUE_PRIORITY_OPTIONS,
  MEETING_MODES,
} from "./portal-helpers.js";
import {
  AnnouncementCard,
  EmptyState,
  Field,
  IssueCard,
  MeetingCard,
  PollCard,
  PollCountdown,
  ProjectCard,
  PromiseCard,
  SectionCard,
  SectionTabs,
  StatCard,
  WorkLocator,
} from "./portal-components.js";
import { formatCurrency } from "./utils.js";

const html = htm.bind(React.createElement);
const { useState } = React;

function FieldError({ error }) {
  if (!error) return null;
  return html`<span class="field-error">${error}</span>`;
}

export function renderCitizenView({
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
  issueErrors = {},
  meetingForm,
  setMeetingForm,
  meetingErrors = {},
  pollForm,
  setPollForm,
  pollErrors = {},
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
}) {
  const myIssues = accessibleIssues;
  const myMeetings = meetings.filter((m) => m.createdBy.id === currentUser.id);
  const myVotes = polls.filter((p) => p.options.some((o) => o.votes.includes(currentUser.id))).length;
  const myPolls = polls.filter((p) => p.createdById === currentUser.id);
  const activeProjects = projects.filter((p) => p.status !== "completed");
  const openIssueCount = myIssues.filter((i) => i.status !== "resolved").length;

  function handlePhotoChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => setIssueForm((c) => ({ ...c, photoDataUrl: ev.target.result }));
    reader.readAsDataURL(file);
  }

  let mainContent = null;

  if (citizenTab === "overview") {
    mainContent = html`
      <div className="stack">
        <${SectionCard}
          eyebrow="Announcements"
          title="Delhi updates"
          meta="Latest notices and published commitments for your area."
        >
          <div className="stack">
            ${announcements.slice(0, 3).map((a) => html`<${AnnouncementCard} key=${a.id} announcement=${a} />`)}
          </div>
        </${SectionCard}>
        <${SectionCard}
          eyebrow="Promises"
          title="Public commitments"
          meta="Track delivery promises and constituency-wide progress."
        >
          <div className="stack">
            ${promises.slice(0, 3).map((p) => html`<${PromiseCard} key=${p.id} promise=${p} canManage=${false} />`)}
          </div>
        </${SectionCard}>
      </div>
    `;
  }

  if (citizenTab === "issues") {
    mainContent = html`
      <div className="stack">
        <${SectionCard}
          eyebrow="New Complaint"
          title="File an issue"
          meta="Create a complaint with automatic assignment and status tracking."
        >
          <form className="form-stack" onSubmit=${handleIssueSubmit}>
            <div className="form-grid">
              <${Field} label="Issue title">
                <input
                  type="text"
                  value=${issueForm.title}
                  className=${issueErrors.title ? "field-error-input" : ""}
                  onInput=${(e) => setIssueForm((c) => ({ ...c, title: e.target.value }))}
                  placeholder="Brief description of the issue"
                />
                <${FieldError} error=${issueErrors.title} />
              </${Field}>
              <${Field} label="Category">
                <select value=${issueForm.category} onInput=${(e) => setIssueForm((c) => ({ ...c, category: e.target.value }))}>
                  ${ISSUE_CATEGORY_OPTIONS.map((v) => html`<option key=${v} value=${v}>${v}</option>`)}
                </select>
              </${Field}>
              <${Field} label="Priority">
                <select value=${issueForm.priority} onInput=${(e) => setIssueForm((c) => ({ ...c, priority: e.target.value }))}>
                  ${ISSUE_PRIORITY_OPTIONS.map((v) => html`<option key=${v} value=${v}>${v.charAt(0).toUpperCase() + v.slice(1)}</option>`)}
                </select>
              </${Field}>
              <${Field} label="Constituency / ward">
                <input
                  type="text"
                  value=${issueForm.ward}
                  placeholder=${currentUser.constituency}
                  onInput=${(e) => setIssueForm((c) => ({ ...c, ward: e.target.value }))}
                />
              </${Field}>
              <${Field} label="Location">
                <input
                  type="text"
                  value=${issueForm.location}
                  className=${issueErrors.location ? "field-error-input" : ""}
                  placeholder="Road, market, landmark"
                  onInput=${(e) => setIssueForm((c) => ({ ...c, location: e.target.value }))}
                />
                <${FieldError} error=${issueErrors.location} />
              </${Field}>
              <${Field} label="Contact">
                <input
                  type="text"
                  value=${issueForm.contact}
                  onInput=${(e) => setIssueForm((c) => ({ ...c, contact: e.target.value }))}
                />
              </${Field}>
            </div>
            <${Field} label="Description">
              <textarea
                rows="4"
                value=${issueForm.description}
                className=${issueErrors.description ? "field-error-input" : ""}
                onInput=${(e) => setIssueForm((c) => ({ ...c, description: e.target.value }))}
              ></textarea>
              <${FieldError} error=${issueErrors.description} />
            </${Field}>
            <${Field} label="Attach a photo (optional)">
              <label className="photo-upload-label">
                📷 ${issueForm.photoDataUrl ? "Photo selected – click to replace" : "Click to attach a photo"}
                <input type="file" accept="image/*" onChange=${handlePhotoChange} />
              </label>
              ${issueForm.photoDataUrl
                ? html`<img src=${issueForm.photoDataUrl} alt="Preview" className="photo-thumb" />`
                : null}
            </${Field}>
            <button className="button button--primary" type="submit">
              Submit complaint
            </button>
          </form>
        </${SectionCard}>

        <${SectionCard}
          eyebrow="My Issues"
          title="Track complaint status"
          actions=${html`
            <div className="card-tools">
              <select value=${citizenIssueFilter} onInput=${(e) => setCitizenIssueFilter(e.target.value)}>
                <option value="all">All status</option>
                ${Object.entries(ISSUE_STATUS_LABELS).map(
                  ([v, l]) => html`<option key=${v} value=${v}>${l}</option>`
                )}
              </select>
              <input
                type="search"
                value=${citizenIssueSearch}
                onInput=${(e) => setCitizenIssueSearch(e.target.value)}
                placeholder="Search by ticket or title"
              />
            </div>
          `}
        >
          <div className="stack">
            ${citizenVisibleIssues.length
              ? citizenVisibleIssues.map(
                  (issue) => html`
                    <${IssueCard}
                      key=${issue.id}
                      issue=${issue}
                      onTrack=${(ticket) => handleChatPrompt(`Track ticket ${ticket}`)}
                      onComment=${handleIssueComment}
                    />
                  `
                )
              : html`<${EmptyState} title="No matching issues" text="Create a complaint or clear the filters." />`}
          </div>
        </${SectionCard}>
      </div>
    `;
  }

  if (citizenTab === "polls") {
    mainContent = html`
      <div className="stack">
        <${SectionCard}
          eyebrow="New Poll"
          title="Create a public poll"
          meta="Citizen-created polls are visible to every citizen account in Delhi."
        >
          <form className="form-stack" onSubmit=${handlePollSubmit}>
            <${Field} label="Question">
              <input
                type="text"
                value=${pollForm.question}
                className=${pollErrors.question ? "field-error-input" : ""}
                placeholder="Which issue should be prioritised next?"
                onInput=${(e) => setPollForm((c) => ({ ...c, question: e.target.value }))}
              />
              <${FieldError} error=${pollErrors.question} />
            </${Field}>
            <div className="form-grid">
              <${Field} label="Options (one per line)">
                <textarea
                  rows="4"
                  value=${pollForm.options}
                  className=${pollErrors.options ? "field-error-input" : ""}
                  placeholder=${`Road repair\nStreet lighting\nGarbage pickup`}
                  onInput=${(e) => setPollForm((c) => ({ ...c, options: e.target.value }))}
                ></textarea>
                <${FieldError} error=${pollErrors.options} />
              </${Field}>
              <${Field} label="End date">
                <input
                  type="date"
                  value=${pollForm.endDate}
                  className=${pollErrors.endDate ? "field-error-input" : ""}
                  onInput=${(e) => setPollForm((c) => ({ ...c, endDate: e.target.value }))}
                />
                <${FieldError} error=${pollErrors.endDate} />
              </${Field}>
            </div>
            <button className="button button--primary" type="submit">
              Publish poll
            </button>
          </form>
        </${SectionCard}>

        <${SectionCard}
          eyebrow="Public Polls"
          title="Vote on live civic questions"
          meta="One vote per citizen account. Politicians can review the results."
        >
          <div className="stack">
            ${polls.length
              ? polls.map(
                  (poll) => html`
                    <div key=${poll.id}>
                      <${PollCountdown} endDate=${poll.endDate} />
                      <${PollCard} poll=${poll} currentUser=${currentUser} onVote=${handlePollVote} />
                    </div>
                  `
                )
              : html`<${EmptyState} title="No polls yet" text="Create the first public poll from this tab." />`}
          </div>
        </${SectionCard}>
      </div>
    `;
  }

  if (citizenTab === "meetings") {
    mainContent = html`
      <div className="stack">
        <${SectionCard}
          eyebrow="Meeting Request"
          title="Request a meeting"
          meta="Book a discussion with a clear agenda and preferred format."
        >
          <form className="form-stack" onSubmit=${handleMeetingSubmit}>
            <div className="form-grid">
              <${Field} label="Topic">
                <input
                  type="text"
                  value=${meetingForm.topic}
                  className=${meetingErrors.topic ? "field-error-input" : ""}
                  onInput=${(e) => setMeetingForm((c) => ({ ...c, topic: e.target.value }))}
                />
                <${FieldError} error=${meetingErrors.topic} />
              </${Field}>
              <${Field} label="Date">
                <input
                  type="date"
                  value=${meetingForm.date}
                  className=${meetingErrors.date ? "field-error-input" : ""}
                  onInput=${(e) => setMeetingForm((c) => ({ ...c, date: e.target.value }))}
                />
                <${FieldError} error=${meetingErrors.date} />
              </${Field}>
              <${Field} label="Time">
                <input
                  type="time"
                  value=${meetingForm.time}
                  className=${meetingErrors.time ? "field-error-input" : ""}
                  onInput=${(e) => setMeetingForm((c) => ({ ...c, time: e.target.value }))}
                />
                <${FieldError} error=${meetingErrors.time} />
              </${Field}>
              <${Field} label="Mode">
                <select value=${meetingForm.mode} onInput=${(e) => setMeetingForm((c) => ({ ...c, mode: e.target.value }))}>
                  ${MEETING_MODES.map((m) => html`<option key=${m} value=${m}>${m}</option>`)}
                </select>
              </${Field}>
            </div>
            <${Field} label="Details">
              <textarea rows="4" value=${meetingForm.details} onInput=${(e) => setMeetingForm((c) => ({ ...c, details: e.target.value }))}></textarea>
            </${Field}>
            <button className="button button--primary" type="submit">
              Send meeting request
            </button>
          </form>
        </${SectionCard}>

        <${SectionCard}
          eyebrow="My Meetings"
          title="Meeting request history"
          meta="Pending, approved, and completed discussions."
        >
          <div className="stack">
            ${myMeetings.length
              ? myMeetings.map((m) => html`<${MeetingCard} key=${m.id} meeting=${m} canManage=${false} />`)
              : html`<${EmptyState} title="No meetings yet" text="Submit a request from this tab." />`}
          </div>
        </${SectionCard}>
      </div>
    `;
  }

  if (citizenTab === "projects") {
    mainContent = html`
      <${SectionCard}
        eyebrow="Projects"
        title="Constituency projects and delivery progress"
        meta="When a representative submits completion photos, approve or reject — a majority of approve votes is required to close the project."
      >
        <div className="stack">
          ${projects.length
            ? projects.map(
                (p) =>
                  html`<${ProjectCard}
                    key=${p.id}
                    project=${p}
                    canManage=${false}
                    currentUser=${currentUser}
                    onCompletionVote=${handleProjectCompletionVote}
                  />`
              )
            : html`<${EmptyState} title="No projects available" text="Projects will appear here when they are published." />`}
        </div>
      </${SectionCard}>
    `;
  }

  if (citizenTab === "locator") {
    mainContent = html`
      <${WorkLocator}
        title="Track affected areas across Delhi"
        values=${citizenLocator}
        onChange=${(field, value) => handleLocatorChange("citizen", field, value)}
        results=${citizenWorkItems}
      />
    `;
  }

  return html`
    <main className="portal-shell">
      <section className="hero card">
        <div className="card__body hero__body">
          <div>
            <p className="eyebrow">Citizen Workspace</p>
            <h2>Welcome back, ${currentUser.name}</h2>
            <p className="lead">
              File complaints, create public polls, vote on local priorities, and follow civic work across Delhi from one clean workspace.
            </p>
          </div>
          <div className="hero__meta">
            <div>
              <span>Constituency</span>
              <strong>${currentUser.constituency}</strong>
            </div>
            <div>
              <span>Open complaints</span>
              <strong>${openIssueCount}</strong>
            </div>
          </div>
        </div>
      </section>

      <div className="ticker">${buildRealtimeLine(store, currentUser)}</div>

      <section className="stats-grid">
        <${StatCard}
          label="Open Issues"
          value=${openIssueCount}
          detail=${buildSlaSummary(myIssues)}
          tone="warning"
        />
        <${StatCard}
          label="Polls Created"
          value=${myPolls.length}
          detail="Public polls started from your account."
          tone="info"
        />
        <${StatCard}
          label="Votes Cast"
          value=${myVotes}
          detail="Public polls already answered from this account."
          tone="success"
        />
        <${StatCard}
          label="Live Projects"
          value=${activeProjects.length}
          detail=${`Published budget: ${formatCurrency(projects.reduce((s, p) => s + Number(p.budget || 0), 0))}`}
          tone="neutral"
        />
      </section>

      <${SectionTabs} tabs=${CITIZEN_TABS} active=${citizenTab} onChange=${setCitizenTab} />

      <div className="content-grid">
        <div className="stack">${mainContent}</div>
        <aside className="stack">
          <${SectionCard}
            eyebrow="Activity"
            title="Latest movement"
            meta="Recent updates across your workspace."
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
                : html`<${EmptyState} title="No recent movement" text="New updates will appear here." />`}
            </div>
          </${SectionCard}>
          <${SectionCard}
            eyebrow="Complaints"
            title="Recent issue updates"
            meta="Your latest tracked complaints."
          >
            <div className="stack">
              ${myIssues.slice(0, 4).length
                ? myIssues.slice(0, 4).map(
                    (issue) => html`
                      <article key=${issue.id} className="mini-feed">
                        <p>${issue.ticket} | ${issue.title}</p>
                        <small>${issue.assignedDesk}</small>
                        <span>${ISSUE_STATUS_LABELS[issue.status]}</span>
                      </article>
                    `
                  )
                : html`<${EmptyState} title="No complaints yet" text="Issue updates will appear here after you file the first complaint." />`}
            </div>
          </${SectionCard}>
        </aside>
      </div>
    </main>
  `;
}
