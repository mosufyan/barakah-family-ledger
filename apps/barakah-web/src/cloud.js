/** Household cloud API client (shared ledger + email auth). */

import { today } from "./daily/day.js";
import { getTheme } from "./theme.js";

/** Attach the viewer's current light/dark theme so emailed HTML matches the app. */
function withTheme(body = {}) {
  const theme = getTheme() === "dark" ? "dark" : "light";
  return { ...body, theme };
}

/** A dropped connection must end in an error, not an endless wait. */
export const REQUEST_TIMEOUT_MS = 45_000;

async function fetchWithTimeout(path, init) {
  try {
    return await fetch(path, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (err) {
    if (err?.name === "TimeoutError") {
      throw new Error("The server took too long to answer. Check your connection and try again.", {
        cause: err,
      });
    }
    throw err;
  }
}

async function api(path, { method = "GET", body, headers: extraHeaders } = {}) {
  const res = await fetchWithTimeout(path, {
    method,
    credentials: "same-origin",
    headers: {
      accept: "application/json",
      ...(body ? { "content-type": "application/json" } : {}),
      ...(extraHeaders || {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  const raw = await res.text();
  let data = {};
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = {};
    }
  }
  // A paused household or person: the page says so, whatever was being done.
  if (res.status === 423 && typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("barakah:paused", { detail: String(data.error || "") }));
  }
  if (!res.ok) {
    const msg =
      (typeof data.error === "string" && data.error) ||
      (typeof data.message === "string" && data.message) ||
      (res.status === 401 || /sign.?in/i.test(raw)
        ? "Please sign in again. Reload the page, then sign in."
        : `Request failed (${res.status})`);
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function cloudMe() {
  return api("./api/auth/me");
}

export async function cloudBootstrapStatus() {
  return api("./api/auth/bootstrap");
}

/** Request a one-time setup link emailed to the configured owner address. */
export async function cloudBootstrapStart({ turnstileToken } = {}) {
  return api("./api/auth/bootstrap/start", {
    method: "POST",
    body: withTheme({ turnstileToken }),
  });
}

/** Validate a bootstrap token from the emailed setup link (body, not query). */
export async function cloudValidateBootstrap(token) {
  return api("./api/auth/bootstrap", {
    method: "POST",
    body: { token, validateOnly: true },
  });
}

export async function cloudBootstrap({ email, password, name, ledger, token }) {
  return api("./api/auth/bootstrap", {
    method: "POST",
    body: { email, password, name, ledger, token },
  });
}

export async function cloudLogin({ email, password, turnstileToken }) {
  return api("./api/auth/login", {
    method: "POST",
    body: { email, password, turnstileToken },
  });
}

export async function cloudMfaVerify({ mfaToken, code }) {
  return api("./api/auth/mfa/verify", {
    method: "POST",
    body: { mfaToken, code },
  });
}

export async function cloudMfaSetup({ password } = {}) {
  return api("./api/auth/mfa/setup", { method: "POST", body: { password } });
}

export async function cloudMfaEnable({ secret, code }) {
  // Secret is optional: server binds enrollment at setup; secret is only a client sanity check.
  return api("./api/auth/mfa/enable", { method: "POST", body: { secret, code } });
}

export async function cloudMfaDisable({ password, code }) {
  return api("./api/auth/mfa/disable", { method: "POST", body: { password, code } });
}

export async function cloudChangePassword({ currentPassword, newPassword, code } = {}) {
  return api("./api/auth/change-password", {
    method: "POST",
    body: { currentPassword, newPassword, code },
  });
}

export async function cloudLogoutAll() {
  return api("./api/auth/logout-all", { method: "POST", body: {} });
}

/** The household owner's own household: failed sign-ins and other security events, last 7 days. */
export async function cloudOpsStatus() {
  const got = await api("./api/owner/sign-ins");
  return { securityEvents: Array.isArray(got.events) ? got.events : [] };
}

/** Owner-only: load assistant Site Controls policy. */
export async function cloudGetAssistantPolicy() {
  return api("./api/owner/assistant/policy");
}

/** Owner-only: save partial assistant Site Controls policy. */
export async function cloudSaveAssistantPolicy(patch) {
  return api("./api/owner/assistant/policy", { method: "PUT", body: patch || {} });
}

/** Signed-in members with ask: assistant flags, locales, quotas, suggestions. */
export async function cloudGetAssistantStatus() {
  return api("./api/assistant/status");
}

/** Ask the household assistant (ledger-grounded Q&A). */
export async function cloudAssistantAsk({ message, locale, pendingWrite, before, recent, place, country } = {}) {
  return api("./api/assistant/ask", {
    method: "POST",
    body: { message, locale, pendingWrite, before, recent, place, country, today: today() },
  });
}

/** Confirm a pending assistant draft after member review. */
export async function cloudAssistantDraftConfirm({
  id,
  checksum,
  typedConfirm,
  expectedUpdatedAt,
  recent,
  country,
} = {}) {
  return api("./api/assistant/draft/confirm", {
    method: "POST",
    body: { id, checksum, typedConfirm, expectedUpdatedAt, recent, country, today: today() },
  });
}

/** Discard a pending assistant draft. */
export async function cloudAssistantDraftCancel({ id, recent, country } = {}) {
  return api("./api/assistant/draft/cancel", {
    method: "POST",
    body: { id, recent, country, today: today() },
  });
}

/** Prepare a corrected draft from the Edit form on a confirm card. */
export async function cloudAssistantDraftPropose({ intent } = {}) {
  return api("./api/assistant/draft", { method: "POST", body: { intent } });
}

/** Escalate to household owner (live-agent session). */
export async function cloudAssistantLiveEscalate({ message, locale } = {}) {
  return api("./api/assistant/live/escalate", {
    method: "POST",
    body: { message, locale },
  });
}

export async function cloudAssistantLivePoll({ sessionId, afterId = 0 } = {}) {
  const qs = new URLSearchParams({
    sessionId: String(sessionId || ""),
    afterId: String(afterId || 0),
  });
  return api(`./api/assistant/live/session?${qs}`);
}

export async function cloudAssistantLiveMessage({ sessionId, message } = {}) {
  return api("./api/assistant/live/session", {
    method: "POST",
    body: { sessionId, message },
  });
}

async function postVoiceMultipart(path, { audio, locale, pendingWrite, before, recent, place, country, aloud, signal } = {}) {
  const form = new FormData();
  const type = audio?.type || "audio/webm";
  const ext = type.includes("ogg")
    ? "ogg"
    : type.includes("wav")
      ? "wav"
      : type.includes("mp4") || type.includes("m4a") || type.includes("aac")
        ? "mp4"
        : type.includes("mpeg") || type.includes("mp3")
          ? "mp3"
          : "webm";
  form.append("audio", audio, `utterance.${ext}`);
  if (locale) form.append("locale", locale);
  if (pendingWrite) form.append("pendingWrite", pendingWrite);
  if (before) form.append("before", before);
  if (recent?.length) form.append("recent", JSON.stringify(recent));
  if (place) form.append("place", place);
  if (country) form.append("country", country);
  if (aloud) form.append("aloud", "1");
  form.append("today", today());
  const res = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { accept: "application/json" },
    body: form,
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });
  const raw = await res.text();
  let data = {};
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch {
      data = {};
    }
  }
  if (!res.ok) {
    const msg =
      (typeof data.error === "string" && data.error) ||
      (typeof data.message === "string" && data.message) ||
      `Request failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/** Push-to-talk voice turn (multipart audio upload). */
export async function cloudAssistantVoiceTurn({ audio, locale, pendingWrite, before, recent, place, country, aloud, signal } = {}) {
  return postVoiceMultipart("./api/assistant/voice/turn", { audio, locale, pendingWrite, before, recent, place, country, aloud, signal });
}

/** Text-composer speech-to-text (transcript only; does not ask or speak). */
export async function cloudAssistantVoiceTranscribe({ audio, locale, signal } = {}) {
  return postVoiceMultipart("./api/assistant/voice/transcribe", { audio, locale, signal });
}

/** Mint Grok live speech-to-speech session (ephemeral client secret). */
export async function cloudAssistantVoiceS2sSession({ locale, aloud } = {}) {
  return api("./api/assistant/voice/realtime-session", {
    method: "POST",
    body: { locale, daily: true, aloud },
  });
}

/** Refresh live-call language without starting a new billed session. */
export async function cloudAssistantVoiceS2sLocale({ locale, aloud } = {}) {
  return api("./api/assistant/voice/realtime-session", {
    method: "POST",
    body: { action: "locale", locale, daily: true, aloud },
  });
}

/** End a live S2S session and refund unused prepaid minutes. */
export async function cloudAssistantVoiceS2sEndSession({ sessionId } = {}) {
  return api("./api/assistant/voice/realtime-session", {
    method: "POST",
    body: { action: "end", sessionId },
  });
}

/** Server-side ledger tool for live S2S function calls. */
export async function cloudAssistantVoiceS2sTool({ toolName, args, locale, aloud, pendingWrite, before, recent, place, country } = {}) {
  return api("./api/assistant/voice/realtime-tool", {
    method: "POST",
    body: { toolName, args, locale, aloud, pendingWrite, before, recent, place, country, today: today() },
  });
}

/** Persist live S2S caption to audit log. */
export async function cloudAssistantVoiceS2sLog({ role, text } = {}) {
  return api("./api/assistant/voice/realtime-log", {
    method: "POST",
    body: { role, text },
  });
}

/** Owner: list or poll one live-agent session. */
/** Owner: does each chat service answer with its saved model? */

export async function cloudOwnerLiveSessions({ sessionId, afterId } = {}) {
  const qs = new URLSearchParams();
  if (sessionId) {
    qs.set("sessionId", sessionId);
    qs.set("afterId", String(afterId || 0));
  }
  const suffix = qs.toString() ? `?${qs}` : "";
  return api(`./api/owner/assistant/sessions${suffix}`);
}

export async function cloudOwnerLiveReply({ sessionId, message } = {}) {
  return api("./api/owner/assistant/reply", {
    method: "POST",
    body: { sessionId, message },
  });
}

export async function cloudOwnerLiveDelete({ sessionId } = {}) {
  return api("./api/owner/assistant/delete", {
    method: "POST",
    body: { sessionId },
  });
}

export async function cloudOwnerLiveClose({ sessionId } = {}) {
  return api("./api/owner/assistant/close", {
    method: "POST",
    body: { sessionId },
  });
}

export async function cloudForgotPassword({ email, turnstileToken }) {
  return api("./api/auth/forgot-password", {
    method: "POST",
    body: withTheme({ email, turnstileToken }),
  });
}

export async function cloudValidateReset(token) {
  return api("./api/auth/reset-password", {
    method: "POST",
    body: { token, validateOnly: true },
  });
}

export async function cloudResetPassword({ token, password }) {
  return api("./api/auth/reset-password", { method: "POST", body: { token, password } });
}

export async function cloudRegister({ email, password, name, inviteToken }) {
  return api("./api/auth/register", {
    method: "POST",
    body: { email, password, name, inviteToken },
  });
}

export async function cloudLogout() {
  return api("./api/auth/logout", { method: "POST", body: {} });
}

export async function cloudGetInvite(token) {
  return api("./api/invite", { method: "POST", body: { token } });
}

export async function cloudListInvites() {
  return api("./api/invites");
}

export async function cloudCreateInvite({ email, role, name }) {
  return api("./api/invites", {
    method: "POST",
    body: withTheme({ email, role, name }),
  });
}

export async function cloudRevokeInvite(id) {
  return api(`./api/invites?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function cloudDeleteInvite(id) {
  return api(`./api/invites?id=${encodeURIComponent(id)}&hard=1`, { method: "DELETE" });
}

/** Sign-ins, security and sharing that the signed-in person's role may see. */
export async function cloudActivity() {
  return api("./api/activity");
}

export async function cloudListMembers() {
  return api("./api/members");
}

/** Upload own profile photo (jpeg/webp data URL). */
export async function cloudSetAvatar(avatarData) {
  return api("./api/auth/avatar", { method: "POST", body: { avatarData } });
}

/** Clear own profile photo. */
export async function cloudClearAvatar() {
  return api("./api/auth/avatar", { method: "DELETE" });
}

export async function cloudSetMemberRole({ id, role }) {
  return api("./api/members", { method: "POST", body: { id, role } });
}

export async function cloudRevokeMemberSessions(id) {
  return api("./api/members", {
    method: "POST",
    body: { id, action: "revoke-sessions" },
  });
}

export async function cloudRemoveMember(id) {
  return api(`./api/members?id=${encodeURIComponent(id)}`, { method: "DELETE" });
}

export async function cloudLoadLedger() {
  return api("./api/ledger");
}

export async function cloudSaveLedger(ledger, { expectedUpdatedAt } = {}) {
  // Never upload the local device PIN digest (or other device-only fields).
  const { ownerPassHash: _omit, ...cloudSafe } = ledger || {};
  const body = { ledger: cloudSafe };
  if (expectedUpdatedAt != null && expectedUpdatedAt !== "") {
    body.expectedUpdatedAt = expectedUpdatedAt;
  }
  return api("./api/ledger", { method: "PUT", body });
}

/**
 * Read a one-time invite/reset/bootstrap token from the hash fragment only.
 * Query-string tokens are no longer accepted (emails already use #name=…).
 * clearSecretTokenFromUrl still strips leftover ?name= for cleanup.
 */
function secretTokenFromUrl(name) {
  try {
    const url = new URL(window.location.href);
    const hash = (url.hash || "").replace(/^#/, "");
    if (!hash) return "";
    return new URLSearchParams(hash).get(name) || "";
  } catch {
    return "";
  }
}

function clearSecretTokenFromUrl(name) {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has(name)) {
      url.searchParams.delete(name);
      changed = true;
    }
    const hash = (url.hash || "").replace(/^#/, "");
    if (hash) {
      const params = new URLSearchParams(hash);
      if (params.has(name)) {
        params.delete(name);
        url.hash = params.toString();
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState(
        {},
        "",
        url.pathname + url.search + (url.hash && url.hash !== "#" ? url.hash : "")
      );
    }
  } catch {
    // ignore
  }
}

export function inviteTokenFromUrl() {
  return secretTokenFromUrl("invite");
}

export function resetTokenFromUrl() {
  return secretTokenFromUrl("reset");
}

export function bootstrapTokenFromUrl() {
  return secretTokenFromUrl("bootstrap");
}

export function startTokenFromUrl() {
  return secretTokenFromUrl("start");
}

export function clearStartFromUrl() {
  clearSecretTokenFromUrl("start");
}

/** A start link from the Barakah admin: the household it starts. */
export const cloudCheckStart = (token) => api("./api/start", { headers: { "x-start-token": String(token || "") } });
export const cloudUseStart = ({ token, email, name, password }) => api("./api/start", { method: "POST", body: { token, email, name, password } });
/** What the Barakah admin may see or change: Family by the household's owner, and each person's own Daily. */
/** One's own choice about "Understand me better", with the notice it is about. */
export const cloudSmartAnswers = () => api("./api/smart-answers");
export const cloudSetSmartAnswers = ({ on, notice }) => api("./api/smart-answers", { method: "PUT", body: { on, notice } });
export const cloudGrant = () => api("./api/grant");
export const cloudGiveAccess = (access) => api("./api/grant", { method: "POST", body: access });
export const cloudDeclineAccess = (what) => api("./api/grant", { method: "POST", body: { what, answer: "no" } });
export const cloudStopGrant = (what = "family") => api(`./api/grant?what=${what}`, { method: "DELETE" });
/** The question a signed-in person's passkey answers to prove it is them. */
export const cloudGrantQuestion = () => api("./api/grant", { method: "POST", body: { question: true } });
export const cloudHandover = () => api("./api/handover");
export const cloudStopHandover = () => api("./api/handover", { method: "DELETE" });
export const cloudCanBecomeAppOwner = () => api("./api/console/become");
export const cloudBecomeAppOwner = ({ password, code }) => api("./api/console/become", { method: "POST", body: { password, code } });

export function clearInviteFromUrl() {
  clearSecretTokenFromUrl("invite");
}

export function clearResetFromUrl() {
  clearSecretTokenFromUrl("reset");
}

export function clearBootstrapFromUrl() {
  clearSecretTokenFromUrl("bootstrap");
}

export async function cloudProviders() {
  return api("./api/auth/providers");
}

export async function cloudAccessChallenge() {
  return api("./api/access-request/challenge", { method: "POST", body: {} });
}

export async function cloudRequestAccess({
  firstName,
  lastName,
  email,
  reason,
  challengeId,
  challengeAnswer,
  csrf,
  website,
  turnstileToken,
}) {
  return api("./api/access-request", {
    method: "POST",
    headers: csrf ? { "x-fl-csrf": csrf } : undefined,
    body: withTheme({
      firstName,
      lastName,
      email,
      reason,
      challengeId,
      challengeAnswer,
      website,
      turnstileToken,
    }),
  });
}

export async function cloudListAccessRequests() {
  return api("./api/access-request");
}

/** Owner-only: approve or deny a pending access request by id. */
export async function cloudDecideAccessRequest({ id, action, role }) {
  return api("./api/access-request/review", {
    method: "POST",
    body: withTheme({ id, action, role }),
  });
}

/** Strip legacy ?review= tokens from the URL (no longer used for approve/deny). */
export function clearReviewFromUrl() {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has("review")) {
      url.searchParams.delete("review");
      changed = true;
    }
    if (changed) window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  } catch {
    // ignore
  }
}

/** Page named by an alert or email link: "access", "activity", "chat" or "". */
export function openPageFromUrl() {
  try {
    const page = new URL(window.location.href).searchParams.get("open") || "";
    return ["access", "activity", "chat"].includes(page) ? page : "";
  } catch {
    return "";
  }
}

export function cloudPushKey() {
  return api("./api/push");
}

/** @param {"resume"|"save"|"test"|"remove"} action @param {PushSubscription} subscription */
export function cloudPush(action, subscription, topics) {
  return api("./api/push", { method: "POST", body: { action, subscription: subscription.toJSON(), topics } });
}

export function clearOpenAccessFromUrl() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("open")) return;
    url.searchParams.delete("open");
    window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  } catch {
    // ignore
  }
}

export function clearAuthParamsFromUrl() {
  try {
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ["authError", "signedIn"]) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) window.history.replaceState({}, "", url.pathname + url.search + url.hash);
  } catch {
    // ignore
  }
}

export const cloudShares = () => api("./api/shares");
export const cloudShareFile = (body) => api("./api/shares", { method: "POST", body });
export const cloudStopShare = (id) => api("./api/shares", { method: "POST", body: { action: "stop", id } });
export const cloudRequestShareCode = (body) => api("./api/share", { method: "POST", body: { ...body, action: "code" } });
export const cloudOpenShare = (body) => api("./api/share", { method: "POST", body: { ...body, action: "open" } });

/** How much of each currency one US dollar buys. */
export const cloudRates = () => api("./api/rates");
/** One's own Daily, or with `of` someone else's that they share. */
export const cloudDaily = (of) => api(`./api/daily?today=${today()}${of ? `&of=${encodeURIComponent(of)}` : ""}`);
export const cloudSaveDaily = (book, expectedUpdatedAt, of) => api("./api/daily", { method: "PUT", body: { book, expectedUpdatedAt: expectedUpdatedAt ?? null, today: today(), ...(of ? { of } : {}) } });
export const cloudShareDaily = (change) => api("./api/daily", { method: "POST", body: change });
/** How one's own investments count in Family: the list, what a choice would do, or saving it after a yes. */
export const cloudInvest = (invest, expectedUpdatedAt) => api("./api/daily", { method: "POST", body: { invest, today: today(), ...(expectedUpdatedAt ? { expectedUpdatedAt } : {}) } });
/** One's own money in the household's Zakat, `{ year }`, or saving one choice about it, `{ year, change }` (zakatChoice). */
export const cloudZakatMine = (zakat) => api("./api/daily", { method: "POST", body: { zakat, today: today() } });
/** Receipts on one's own Daily transactions. Files come back as data, never as a page. */
export const cloudReceipts = (entry) => api(`./api/receipts?entry=${encodeURIComponent(entry)}`);
export const cloudReceipt = (id) => api(`./api/receipts?id=${encodeURIComponent(id)}`);
export const cloudAddReceipt = (entry, name, data) => api("./api/receipts", { method: "POST", body: { entry, name, data } });
export const cloudRemoveReceipt = (id) => api("./api/receipts", { method: "POST", body: { action: "remove", id } });

export const cloudRecovery = () => api("./api/owner/recovery");
export const cloudMakeRecoveryKey = (proof) => api("./api/owner/recovery", { method: "POST", body: { ...proof, action: "create" } });
export const cloudUnlockData = (code) => api("./api/owner/recovery", { method: "POST", body: { action: "unlock", code } });
export const cloudNewSignInCodes = (proof) => api("./api/auth/mfa/recovery-codes", { method: "POST", body: proof });
export const cloudResetMemberMfa = (body) => api("./api/members", { method: "POST", body: { ...body, action: "reset-mfa" } });

export async function cloudPasskeys() {
  return api("./api/auth/passkeys");
}

/** Starts adding a passkey: the password, and a code where the account has one, are asked for again. */
export async function cloudPasskeyAdd({ password, code }) {
  return api("./api/auth/passkeys/add", { method: "POST", body: { password, code } });
}

export async function cloudPasskeySave({ token, response, name }) {
  return api("./api/auth/passkeys/save", { method: "POST", body: withTheme({ token, response, name }) });
}

export async function cloudPasskeyRename({ id, name }) {
  return api("./api/auth/passkeys", { method: "PUT", body: { id, name } });
}

export async function cloudPasskeyRemove({ id, password, code }) {
  return api("./api/auth/passkeys", { method: "DELETE", body: withTheme({ id, password, code }) });
}

/** The question a device answers to sign in with a passkey. */
export async function cloudPasskeyQuestion() {
  return api("./api/auth/passkeys/sign-in-options", { method: "POST", body: {} });
}

export async function cloudPasskeySignIn({ token, response }) {
  return api("./api/auth/passkeys/sign-in", { method: "POST", body: { token, response } });
}
