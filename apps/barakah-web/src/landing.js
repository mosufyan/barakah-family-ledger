import { APP_BRAND_SHORT, brandMarkHtml } from "./brand.js";
import { howHtml, tilesHtml } from "./landingFeatures.js";
import { icon } from "./daily/icons.js";
import { escapeHtml as esc } from "./escapeHtml.js";
import { heartOrbitHtml } from "./loveOrbit.js";
import { themeToggleHtml } from "./theme.js";
import { ROLES } from "./roles.js";
import { goodToKnowHtml } from "./roleView.js";

/** Google/Apple signup is deferred; email + password only for now. */
function oauthButtons() {
  return "";
}

/** Primary submit with option-A spinner ring while `busy`. */
function primaryBusyButton(busy, idleLabel, busyLabel, { disabled = false } = {}) {
  const label = busy ? busyLabel : idleLabel;
  const off = busy || disabled;
  return `<button type="submit" class="lp-btn-primary${busy ? " is-busy" : ""}"${
    off ? " disabled" : ""
  }${busy ? ' aria-busy="true"' : ""}>${
    busy ? `<span class="lp-btn-spinner" aria-hidden="true"></span>` : ""
  }<span class="lp-btn-label">${label}</span></button>`;
}

export function renderLandingPage({
  screen = "home",
  providers = { google: false, apple: false, password: true },
  inviteInfo = null,
  inviteToken = "",
  resetToken = "",
  resetInfo = null,
  authError = "",
  authNotice = "",
  needsBootstrap = false,
  busy = false,
  accessChallenge = null,
  bootstrapToken = "",
  bootstrapEmail = "",
  bootstrapRequiresEmailProof = true,
  turnstile = { enabled: false, siteKey: "" },
  mfaToken = "",
  installedApp = false,
  passkeys = false,
  authEmail = "",
  authDraft = null,
  fieldErrors = null,
}) {
  // Installed PWA should feel like the product, not the marketing “book” page.
  const effectiveScreen = installedApp && screen === "home" ? "login" : screen;
  const showRequest = effectiveScreen === "request";
  const showLogin = effectiveScreen === "login";
  const showMfa = effectiveScreen === "mfa";
  const showRegister = effectiveScreen === "register";
  const showBootstrap = effectiveScreen === "bootstrap";
  const showForgot = effectiveScreen === "forgot";
  const showReset = effectiveScreen === "reset";
  const showHow = effectiveScreen === "features";
  const showHome =
    !showHow &&
    !showLogin &&
    !showRequest &&
    !showMfa &&
    !showRegister &&
    !showBootstrap &&
    !showForgot &&
    !showReset;

  return `
  <div class="lp${installedApp ? " lp-installed" : ""}${showHow ? " lp-how" : ""}">
    <div class="lp-aurora" aria-hidden="true"></div>
    <div class="lp-grid" aria-hidden="true"></div>
    <div class="lp-glow lp-glow-a" aria-hidden="true"></div>
    <div class="lp-glow lp-glow-b" aria-hidden="true"></div>
    <div class="lp-glow lp-glow-c" aria-hidden="true"></div>

    <header class="lp-nav">
      <${showHow ? 'a href="/" data-lp="home"' : "div"} class="lp-brand">
        ${brandMarkHtml({ className: "lp-brand-mark", size: 44 })}
        <span class="lp-brand-name">${esc(APP_BRAND_SHORT)}</span>
      </${showHow ? "a" : "div"}>
      <div class="lp-nav-actions" id="lp-nav-actions">
        ${themeToggleHtml()}
        <button type="button" class="lp-btn-ghost lp-btn-nav" data-lp="login">Sign in</button>
        ${
          installedApp
            ? ""
            : `<button type="button" class="lp-btn-ghost lp-btn-nav lp-btn-nav-secondary" data-lp="bootstrap">Create household</button>`
        }
        <button type="button" class="lp-btn-primary lp-btn-nav" data-lp="request">Request access</button>
      </div>
    </header>

    ${
      authError && !(showLogin || showRequest || showForgot)
        ? `<div class="lp-banner" role="alert">${esc(authError)}</div>`
        : authNotice
          ? `<div class="lp-banner lp-banner-ok" role="status">${esc(authNotice)}</div>`
          : ""
    }

    <main>
      ${
        showBootstrap
          ? bootstrapPanel(busy, {
              bootstrapToken,
              bootstrapEmail,
              bootstrapRequiresEmailProof,
              turnstile,
            })
          : showRegister
            ? registerPanel({ providers, inviteInfo, inviteToken, busy })
            : showReset
              ? resetPanel({ resetToken, resetInfo, busy })
              : showForgot
                ? forgotPanel({ busy, turnstile, authEmail, fieldErrors, authError })
                : showMfa
                  ? mfaPanel({ busy, mfaToken })
                  : showLogin
                    ? loginPanel({
                        providers,
                        busy,
                        needsBootstrap,
                        turnstile,
                        installedApp,
                        passkeys,
                        authEmail,
                        fieldErrors,
                        authError,
                      })
                    : showRequest
                      ? requestPanel({
                          busy,
                          accessChallenge,
                          turnstile,
                          authDraft,
                          fieldErrors,
                          authEmail,
                          authError,
                        })
                      : showHow
                        ? howHtml()
                        : showHome
                          ? homePanels()
                        : loginPanel({
                            providers,
                            busy,
                            needsBootstrap,
                            turnstile,
                            installedApp,
                            passkeys,
                            authEmail,
                            fieldErrors,
                            authError,
                          })
      }
    </main>

    <footer class="lp-foot">
      <span>${APP_BRAND_SHORT}</span>
      <span>Invite-only family money book · every country you call home</span>
    </footer>
  </div>`;
}

const orbit = (kind, names) => `<div class="w-ring ${kind}">${names.map((name) => `<span class="w-stop"><span class="d-badge">${icon(name)}</span></span>`).join("")}</div>`;
/** The same welcome as the iPhone app: everything a family looks after, going slowly round the heart. */
function homePanels() {
  return `
    <section class="lp-hero w-hero">
      <div class="lp-hero-copy">
        <h1 class="lp-title">${esc(APP_BRAND_SHORT)}</h1>
        <p class="w-line">Barakah Family Ledger, for every home you have</p>
        <p class="lp-lede">Everyday spending, budgets, wallets, the family year and zakat, in every country you live or earn in, kept private to your family.</p>
        <div class="lp-hero-cta">
          <button type="button" class="w-main" data-lp="login">Sign in</button>
          <button type="button" class="w-second" data-lp="request">Request access</button>
        </div>
        <p class="w-hint">Invited by someone? Open their link to choose your password, then sign in here.</p>
      </div>
      <div class="lp-hero-visual w-sky" aria-hidden="true">
        ${orbit("is-near", ["house.fill", "moon.stars.fill", "basket.fill"])}
        ${orbit("is-far", ["airplane", "graduationcap.fill", "chart.line.uptrend.xyaxis", "heart.fill", "fork.knife"])}
        ${brandMarkHtml({ className: "w-heart", size: 132 })}
      </div>
    </section>

    ${tilesHtml()}
  `;
}

function botCheckBlock({ turnstile, accessChallenge, challengeReady }) {
  const useTurnstile = Boolean(turnstile?.enabled && turnstile?.siteKey);
  if (useTurnstile) {
    return `
        <div class="lp-field">
          <span>Human verification</span>
          <div class="lp-turnstile" data-turnstile-slot="access" data-sitekey="${esc(turnstile.siteKey)}"></div>
        </div>`;
  }
  return `
        <label class="lp-field">
          <span>${esc(accessChallenge?.prompt || "Security check")}</span>
          <input name="challengeAnswer" inputmode="numeric" autocomplete="off" required maxlength="8" placeholder="Answer" ${challengeReady ? "" : "disabled"} />
        </label>
        ${
          challengeReady
            ? ""
            : `<p class="lp-fine">Loading security check… <button type="button" class="lp-btn-ghost lp-btn-inline" data-lp="request">Retry</button></p>`
        }`;
}

function fieldErrorHtml(fieldErrors, name) {
  const msg = fieldErrors?.[name];
  if (!msg) return "";
  return `<p class="lp-field-error" id="lp-err-${esc(name)}" role="alert">${esc(msg)}</p>`;
}

function requestPanel({
  busy,
  accessChallenge,
  turnstile,
  authDraft = null,
  fieldErrors = null,
  authEmail = "",
  authError = "",
}) {
  const challengeReady = Boolean(accessChallenge?.challengeId && accessChallenge?.csrf);
  const useTurnstile = Boolean(turnstile?.enabled && turnstile?.siteKey);
  const canSubmit = challengeReady && (useTurnstile || Boolean(accessChallenge?.prompt));
  const draft = authDraft || {};
  const emailValue = draft.email || authEmail || "";
  return authShell(`
      <button type="button" class="lp-btn-ghost lp-btn-inline lp-back" data-lp="home">← Back</button>
      ${authAlertHtml(authError)}
      <div class="lp-panel-title-row">
        <div>
          <p class="lp-kicker">Invite-only</p>
          <h2 class="lp-h2">Request access</h2>
          <p class="lp-section-lede">Tell us who you are and why you need Barakah. The owner reviews requests inside the app.</p>
        </div>
        ${miniOrbit()}
      </div>
      <form class="lp-form" data-lp-form="request" novalidate>
        <input type="hidden" name="challengeId" value="${esc(accessChallenge?.challengeId || "")}" />
        <input type="hidden" name="csrf" value="${esc(accessChallenge?.csrf || "")}" />
        <div class="lp-hp" aria-hidden="true" inert>
          <label>Website<input name="website" type="text" tabindex="-1" autocomplete="off" /></label>
        </div>
        <div class="lp-form-grid">
          <label class="lp-field">
            <span>First name</span>
            <input name="firstName" autocomplete="given-name" required maxlength="80" placeholder="Maryam" value="${esc(draft.firstName || "")}"${fieldErrors?.firstName ? ' aria-invalid="true" aria-describedby="lp-err-firstName"' : ""} />
            ${fieldErrorHtml(fieldErrors, "firstName")}
          </label>
          <label class="lp-field">
            <span>Last name</span>
            <input name="lastName" autocomplete="family-name" required maxlength="80" placeholder="Khan" value="${esc(draft.lastName || "")}"${fieldErrors?.lastName ? ' aria-invalid="true" aria-describedby="lp-err-lastName"' : ""} />
            ${fieldErrorHtml(fieldErrors, "lastName")}
          </label>
        </div>
        <label class="lp-field">
          <span>Email</span>
          <input name="email" type="email" autocomplete="email" required maxlength="200" placeholder="you@email.com" value="${esc(emailValue)}"${fieldErrors?.email ? ' aria-invalid="true" aria-describedby="lp-err-email"' : ""} />
          ${fieldErrorHtml(fieldErrors, "email")}
        </label>
        <label class="lp-field">
          <span>Why do you need access?</span>
          <textarea name="reason" required minlength="10" maxlength="1000" rows="4" placeholder="I am family and need viewer access to our annual snapshot…"${fieldErrors?.reason ? ' aria-invalid="true" aria-describedby="lp-err-reason"' : ""}>${esc(draft.reason || "")}</textarea>
          ${fieldErrorHtml(fieldErrors, "reason")}
        </label>
        ${botCheckBlock({ turnstile, accessChallenge, challengeReady })}
        ${primaryBusyButton(busy, "Submit request", "Sending…", { disabled: !canSubmit })}
      </form>
      ${goodToKnowHtml()}
      <p class="lp-fine lp-fine-actions">Already invited? <button type="button" class="lp-btn-ghost lp-btn-inline" data-lp="login">Sign in</button></p>
  `);
}

function miniOrbit() {
  return heartOrbitHtml({ size: "mini" });
}

/** Shared glass shell so every auth screen matches landing motion + theme. */
function authShell(inner, { alertHtml = "" } = {}) {
  return `
    <section class="lp-panel lp-auth-shell" data-lp-reveal>
      <div class="lp-auth-orb lp-auth-orb-a" aria-hidden="true"></div>
      <div class="lp-auth-orb lp-auth-orb-b" aria-hidden="true"></div>
      <div class="lp-auth-scan" aria-hidden="true"></div>
      <div class="lp-auth-card spotlight-card">
        ${alertHtml}
        ${inner}
      </div>
    </section>
  `;
}

function authAlertHtml(authError) {
  if (!authError) return "";
  return `<div class="lp-banner lp-banner-in-card" role="alert">${esc(authError)}</div>`;
}

function loginPanel({
  providers: _providers,
  busy,
  needsBootstrap: _needsBootstrap,
  turnstile,
  installedApp = false,
  passkeys = false,
  authEmail = "",
  fieldErrors = null,
  authError = "",
}) {
  const useTurnstile = Boolean(turnstile?.enabled && turnstile?.siteKey);
  return authShell(`
      ${
        installedApp
          ? ""
          : `<button type="button" class="lp-btn-ghost lp-btn-inline lp-back" data-lp="home">← Back</button>`
      }
      <div class="lp-panel-title-row">
        <div>
          <p class="lp-kicker">${installedApp ? esc(APP_BRAND_SHORT) : "Welcome back"}</p>
          <h2 class="lp-h2">Sign in</h2>
          <p class="lp-section-lede">${
            installedApp
              ? "Sign in to open your family’s money: Daily, Family and Zakat."
              : "For household members who already have an account."
          }</p>
        </div>
        ${miniOrbit()}
      </div>
      ${authAlertHtml(authError)}
      ${oauthButtons()}
      <form class="lp-form" data-lp-form="login" novalidate>
        <label class="lp-field"><span>Email</span><input name="email" type="email" autocomplete="${passkeys ? "username webauthn" : "username"}" required value="${esc(authEmail)}"${fieldErrors?.email ? ' aria-invalid="true" aria-describedby="lp-err-email"' : ""} />${fieldErrorHtml(fieldErrors, "email")}</label>
        <label class="lp-field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required minlength="8"${fieldErrors?.password ? ' aria-invalid="true" aria-describedby="lp-err-password"' : ""} />${fieldErrorHtml(fieldErrors, "password")}</label>
        ${
          useTurnstile
            ? `<div class="lp-field"><span>Human verification</span><div class="lp-turnstile" data-turnstile-slot="login" data-sitekey="${esc(turnstile.siteKey)}"></div></div>`
            : ""
        }
        ${primaryBusyButton(busy, "Sign in", "Signing in…")}
      </form>
      ${
        passkeys
          ? `<p class="pk-or">or</p><button type="button" class="lp-btn-ghost pk-sign-in" data-lp="passkey"${busy ? " disabled" : ""}><span class="d-badge" data-css="--tint:#8C6BB8">${icon("person.badge.key")}</span>Sign in with a passkey</button>`
          : ""
      }
      <div class="lp-fine-actions">
        <button type="button" class="lp-btn-ghost lp-btn-inline" data-lp="forgot">Forgot password?</button>
        <button type="button" class="lp-btn-ghost lp-btn-inline" data-lp="request">Request access</button>
        ${
          installedApp
            ? ""
            : `<button type="button" class="lp-btn-ghost lp-btn-inline" data-lp="bootstrap">Create household</button>`
        }
      </div>
  `);
}

function mfaPanel({ busy, mfaToken }) {
  return authShell(`
      <button type="button" class="lp-btn-ghost lp-btn-inline lp-back" data-lp="login">← Back to sign in</button>
      <div class="lp-panel-title-row">
        <div>
          <p class="lp-kicker">Two-step verification</p>
          <h2 class="lp-h2">Authenticator code</h2>
          <p class="lp-section-lede">Type the 6-digit code from your authenticator app, or a backup code.</p>
        </div>
        ${miniOrbit()}
      </div>
      <form class="lp-form" data-lp-form="mfa" novalidate>
        <input type="hidden" name="mfaToken" value="${esc(mfaToken || "")}" />
        <label class="lp-field"><span>Code</span><input name="code" inputmode="text" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" required maxlength="40" placeholder="123456 or backup code" autofocus /></label>
        ${primaryBusyButton(busy, "Verify and sign in", "Verifying…")}
      </form>
  `);
}

function forgotPanel({ busy, turnstile, authEmail = "", fieldErrors = null, authError = "" }) {
  const useTurnstile = Boolean(turnstile?.enabled && turnstile?.siteKey);
  return authShell(`
      <button type="button" class="lp-btn-ghost lp-btn-inline lp-back" data-lp="login">← Back to sign in</button>
      <div class="lp-panel-title-row">
        <div>
          <p class="lp-kicker">Account recovery</p>
          <h2 class="lp-h2">Forgot password</h2>
          <p class="lp-section-lede">Enter the email for your household account. We’ll send a reset link if it’s registered.</p>
        </div>
        ${miniOrbit()}
      </div>
      ${authAlertHtml(authError)}
      <form class="lp-form" data-lp-form="forgot" novalidate>
        <label class="lp-field"><span>Email</span><input name="email" type="email" autocomplete="username" required placeholder="you@email.com" value="${esc(authEmail)}"${fieldErrors?.email ? ' aria-invalid="true" aria-describedby="lp-err-email"' : ""} />${fieldErrorHtml(fieldErrors, "email")}</label>
        ${
          useTurnstile
            ? `<div class="lp-field"><span>Human verification</span><div class="lp-turnstile" data-turnstile-slot="forgot" data-sitekey="${esc(turnstile.siteKey)}"></div></div>`
            : ""
        }
        ${primaryBusyButton(busy, "Send reset link", "Sending…")}
      </form>
  `);
}

function resetPanel({ resetToken, resetInfo, busy }) {
  return authShell(`
      <div class="lp-panel-title-row">
        <div>
          <p class="lp-kicker">Secure reset</p>
          <h2 class="lp-h2">Set new password</h2>
          <p class="lp-section-lede">${
            resetInfo?.email
              ? `Choose a new password for <strong>${esc(resetInfo.email)}</strong>.`
              : "Choose a new password for your account."
          }</p>
        </div>
        ${miniOrbit()}
      </div>
      <form class="lp-form" data-lp-form="reset" novalidate>
        <input type="hidden" name="token" value="${esc(resetToken)}" />
        <label class="lp-field"><span>New password</span><input name="password" type="password" autocomplete="new-password" required minlength="8" /></label>
        <label class="lp-field"><span>Confirm password</span><input name="passwordConfirm" type="password" autocomplete="new-password" required minlength="8" /></label>
        ${primaryBusyButton(busy, "Update password", "Saving…")}
      </form>
      <p class="lp-fine-actions"><button type="button" class="lp-btn-ghost lp-btn-inline" data-lp="login">Back to sign in</button></p>
  `);
}

function registerPanel({ providers: _providers, inviteInfo, inviteToken, busy }) {
  const role = inviteInfo?.role || "viewer";
  return authShell(`
      <div class="lp-panel-title-row">
        <div>
          <p class="lp-kicker">You’re invited</p>
          <h2 class="lp-h2">Accept your invite</h2>
          <p class="lp-section-lede">You’ll join as <strong>${esc((ROLES[role] || ROLES.viewer).a)}</strong>${
            inviteInfo?.email ? ` for <strong>${esc(inviteInfo.email)}</strong>` : ""
          }. Create your account with email and password.</p>
        </div>
        ${miniOrbit()}
      </div>
      ${oauthButtons()}
      <form class="lp-form" data-lp-form="register" novalidate>
        <input type="hidden" name="inviteToken" value="${esc(inviteToken)}" />
        <label class="lp-field"><span>Name</span><input name="name" autocomplete="name" value="${esc(inviteInfo?.name || "")}" /></label>
        <label class="lp-field"><span>Email</span><input name="email" type="email" autocomplete="email" required value="${esc(inviteInfo?.email || "")}" ${inviteInfo?.email ? "readonly" : ""} /></label>
        <label class="lp-field"><span>Password</span><input name="password" type="password" autocomplete="new-password" required minlength="8" /></label>
        ${primaryBusyButton(busy, "Create account", "Creating…")}
      </form>
      ${goodToKnowHtml({ role: ROLES[role] ? role : "viewer", open: true })}
      <p class="lp-fine-actions"><button type="button" class="lp-btn-ghost lp-btn-inline" data-lp="login">Sign in</button></p>
  `);
}

function bootstrapPanel(
  busy,
  {
    bootstrapToken = "",
    bootstrapEmail = "",
    bootstrapRequiresEmailProof = true,
    turnstile = { enabled: false, siteKey: "" },
  } = {}
) {
  const hasToken = Boolean(bootstrapToken);
  const directLocal = !bootstrapRequiresEmailProof && !hasToken;
  const useTurnstile = Boolean(turnstile?.enabled && turnstile?.siteKey);
  return authShell(`
      <button type="button" class="lp-btn-ghost lp-btn-inline lp-back" data-lp="home">← Back</button>
      <div class="lp-panel-title-row">
        <div>
          <p class="lp-kicker">Owner setup</p>
          <h2 class="lp-h2">Create the household</h2>
          <p class="lp-section-lede">${
            hasToken
              ? "Finish owner setup with the one-time link from your email."
              : directLocal
                ? "Set up on this computer. Use the owner email you were given, then invite everyone else from Settings."
                : "We’ll email a one-time setup link to the owner address on file. Open that link to create the account."
          }</p>
        </div>
        ${miniOrbit()}
      </div>
      ${
        hasToken || directLocal
          ? `<form class="lp-form" data-lp-form="bootstrap" novalidate>
        ${hasToken ? `<input type="hidden" name="token" value="${esc(bootstrapToken)}" />` : ""}
        <label class="lp-field"><span>Your name</span><input name="name" autocomplete="name" required placeholder="Your name" /></label>
        <label class="lp-field"><span>Email</span><input name="email" type="email" autocomplete="email" value="${esc(bootstrapEmail)}" ${hasToken ? "readonly" : ""} required placeholder="owner@email.com" /></label>
        <label class="lp-field"><span>Password</span><input name="password" type="password" autocomplete="new-password" required minlength="8" /></label>
        ${primaryBusyButton(busy, "Create owner account", "Creating…")}
      </form>`
          : `<form class="lp-form" data-lp-form="bootstrap-start" novalidate>
        ${
          useTurnstile
            ? `<div class="lp-field"><span>Human verification</span><div class="lp-turnstile" data-turnstile-slot="bootstrap" data-sitekey="${esc(turnstile.siteKey)}"></div></div>`
            : ""
        }
        ${primaryBusyButton(busy, "Email me a setup link", "Sending…")}
      </form>`
      }
      ${goodToKnowHtml({ role: "owner" })}
      <p class="lp-fine-actions"><button type="button" class="lp-btn-ghost lp-btn-inline" data-lp="login">Sign in</button></p>
  `);
}
