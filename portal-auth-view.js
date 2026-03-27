import React from "https://esm.sh/react@18.3.1";
import htm from "https://esm.sh/htm@3.1.1";

import { DELHI_CONSTITUENCIES, ROLE_LABELS } from "./constants.js";
import { Field } from "./portal-components.js";

const html = htm.bind(React.createElement);
const { useState } = React;

function PasswordInput({ placeholder, value, onInput, hasError }) {
  const [show, setShow] = useState(false);
  return html`
    <div className="password-field">
      <input
        type=${show ? "text" : "password"}
        placeholder=${placeholder}
        value=${value}
        onInput=${onInput}
        className=${hasError ? "field-error-input" : ""}
      />
      <button
        type="button"
        className="password-toggle"
        onClick=${() => setShow((s) => !s)}
        title=${show ? "Hide password" : "Show password"}
      >
        ${show ? "🙈" : "👁"}
      </button>
    </div>
  `;
}

function FieldError({ error }) {
  if (!error) return null;
  return html`<span className="field-error">${error}</span>`;
}

export function renderAuthView({
  authMode,
  loginForm,
  registerForm,
  setAuthMode,
  setLoginForm,
  setRegisterForm,
  loginErrors = {},
  registerErrors = {},
  setLoginErrors,
  setRegisterErrors,
  handleLogin,
  handleRegister,
}) {
  return html`
    <main className="auth-layout">
      <section className="auth-copy card">
        <div className="card__body">
          <p className="eyebrow">NagarikSetu</p>
          <h1>Citizen services portal</h1>
          <p className="lead">
            Sign in to track complaints, create public polls, follow updates, and manage constituency-level civic work across Delhi.
          </p>
          <div className="auth-copy__points">
            <p>Register complaints and track every status update in one place.</p>
            <p>Create public polls for your constituency and vote from any citizen account.</p>
            <p>Use the chat window for complaint intake, ticket lookup, and support questions.</p>
          </div>
          <div className="credential-list">
            <p>Use your registered email address and password to continue.</p>
          </div>
        </div>
      </section>

      <section className="auth-panel card">
        <div className="card__body">
          <div className="section-tabs">
            <button className=${`tab-chip ${authMode === "login" ? "is-active" : ""}`} type="button" onClick=${() => { setAuthMode("login"); setLoginErrors({}); }}>
              Login
            </button>
            <button className=${`tab-chip ${authMode === "register" ? "is-active" : ""}`} type="button" onClick=${() => { setAuthMode("register"); setRegisterErrors({}); }}>
              Register
            </button>
          </div>

          ${
            authMode === "login"
              ? html`
                  <form className="form-stack" onSubmit=${handleLogin}>
                    <${Field} label="Email">
                      <input
                        type="email"
                        placeholder="name@example.com"
                        value=${loginForm.email}
                        className=${loginErrors.email ? "field-error-input" : ""}
                        onInput=${(e) => { setLoginForm((c) => ({ ...c, email: e.target.value })); setLoginErrors((c) => ({ ...c, email: "" })); }}
                      />
                      <${FieldError} error=${loginErrors.email} />
                    </${Field}>
                    <${Field} label="Password">
                      <${PasswordInput}
                        placeholder="Enter your password"
                        value=${loginForm.password}
                        hasError=${!!loginErrors.password}
                        onInput=${(e) => { setLoginForm((c) => ({ ...c, password: e.target.value })); setLoginErrors((c) => ({ ...c, password: "" })); }}
                      />
                      <${FieldError} error=${loginErrors.password} />
                    </${Field}>
                    <button className="button button--primary" type="submit">
                      Sign In
                    </button>
                  </form>
                `
              : html`
                  <form className="form-stack" onSubmit=${handleRegister}>
                    <div className="form-grid">
                      <${Field} label="Name">
                        <input
                          type="text"
                          placeholder="Full name"
                          value=${registerForm.name}
                          className=${registerErrors.name ? "field-error-input" : ""}
                          onInput=${(e) => { setRegisterForm((c) => ({ ...c, name: e.target.value })); setRegisterErrors((c) => ({ ...c, name: "" })); }}
                        />
                        <${FieldError} error=${registerErrors.name} />
                      </${Field}>
                      <${Field} label="Role">
                        <select value=${registerForm.role} onInput=${(e) => setRegisterForm((c) => ({ ...c, role: e.target.value }))}>
                          ${Object.entries(ROLE_LABELS).map(
                            ([v, l]) => html`<option key=${v} value=${v}>${l}</option>`
                          )}
                        </select>
                      </${Field}>
                      <${Field} label="Email">
                        <input
                          type="email"
                          placeholder="name@example.com"
                          value=${registerForm.email}
                          className=${registerErrors.email ? "field-error-input" : ""}
                          onInput=${(e) => { setRegisterForm((c) => ({ ...c, email: e.target.value })); setRegisterErrors((c) => ({ ...c, email: "" })); }}
                        />
                        <${FieldError} error=${registerErrors.email} />
                      </${Field}>
                      <${Field} label="Password">
                        <${PasswordInput}
                          placeholder="Create a password"
                          value=${registerForm.password}
                          hasError=${!!registerErrors.password}
                          onInput=${(e) => { setRegisterForm((c) => ({ ...c, password: e.target.value })); setRegisterErrors((c) => ({ ...c, password: "" })); }}
                        />
                        <${FieldError} error=${registerErrors.password} />
                      </${Field}>
                      <${Field} label="Delhi constituency">
                        <select value=${registerForm.constituency} onInput=${(e) => setRegisterForm((c) => ({ ...c, constituency: e.target.value }))}>
                          ${DELHI_CONSTITUENCIES.map(
                            (con) => html`<option key=${con} value=${con}>${con}</option>`
                          )}
                        </select>
                      </${Field}>
                    </div>
                    <button className="button button--primary" type="submit">
                      Create Account
                    </button>
                  </form>
                `
          }
        </div>
      </section>
    </main>
  `;
}
