/** The Settings card that turns alerts on for this device, and what it does. */
import { cloudPush, cloudPushKey } from "./cloud.js";
import { getPwaInstallState } from "./pwaInstall.js";

const TOPICS = [
  { key: "ledger", label: "Changes to Family", desc: "When someone else adds, changes or deletes transactions." },
  { key: "access", label: "Access requests", desc: "When someone asks to join the household.", owner: true },
  { key: "chat", label: "Messages", desc: "Chats between members and the owner." },
];

/** null = off on this device */
let topics = null;
let publicKey = "";
let busy = false;
let message = "";
let failed = false;

const supported = () =>
  "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const needsHomeScreen = () => {
  const { platform, isInstalled } = getPwaInstallState();
  return (platform === "ios" || platform === "ipados") && !isInstalled;
};

function keyBytes(key) {
  const raw = atob(key.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** The worker can be missing (blocked, or failed to install): do not wait forever. */
async function registration() {
  const ready = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((resolve) => setTimeout(resolve, 8000)),
  ]);
  if (!ready) throw new Error("The app's background worker is not running. Reload the page and try again.");
  return ready;
}

async function currentSubscription() {
  const reg = await navigator.serviceWorker.getRegistration();
  return (await reg?.pushManager.getSubscription()) || null;
}

/** After sign-in: pick up where this device left off. */
export async function resumePush() {
  topics = null;
  message = "";
  if (!supported() || needsHomeScreen()) return;
  try {
    // Fetched ahead: iPhone only shows its permission prompt straight after a tap.
    publicKey = (await cloudPushKey()).publicKey;
    const sub = await currentSubscription();
    if (!sub) return;
    if (Notification.permission === "granted") {
      topics = (await cloudPush("resume", sub)).topics;
    }
    // Off for this member, or turned on by someone else who used this device.
    if (!topics) await sub.unsubscribe();
  } catch {
    // Offline or not set up: the card offers to turn it on again.
  }
}

/** Signing out of this device ends its alerts. The server drops them too. */
export async function stopPush() {
  topics = null;
  message = "";
  if (!supported()) return;
  try {
    await (await currentSubscription())?.unsubscribe();
  } catch {
    // The server side is already gone with the session.
  }
}

async function turnOn() {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    if (permission === "denied") return "";
    throw new Error("Notifications were not allowed, so nothing was turned on.");
  }
  if (!publicKey) publicKey = (await cloudPushKey()).publicKey;
  const reg = await registration();
  // One left from before could belong to another sign-in or an old server key.
  await (await reg.pushManager.getSubscription())?.unsubscribe();
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  });
  try {
    topics = (await cloudPush("save", sub)).topics;
  } catch (err) {
    await sub.unsubscribe();
    throw err;
  }
  return "Notifications are on for this device.";
}

async function withSubscription(run) {
  const sub = await currentSubscription();
  if (!sub) {
    topics = null;
    throw new Error("Notifications were turned off in the browser. Turn them on again.");
  }
  return run(sub);
}

const ACTIONS = {
  on: turnOn,
  off: () =>
    withSubscription(async (sub) => {
      await cloudPush("remove", sub);
      await sub.unsubscribe();
      topics = null;
      return "Notifications are off for this device.";
    }),
  test: () =>
    withSubscription(async (sub) => {
      await cloudPush("test", sub);
      return "Test sent. It should appear in a few seconds.";
    }),
  topics: (next) =>
    withSubscription(async (sub) => {
      topics = (await cloudPush("save", sub, next)).topics;
      return "Saved.";
    }),
};

async function act(name, onChange, value) {
  if (busy) return;
  busy = true;
  message = "";
  failed = false;
  // Started before repainting, so the tap still counts for the permission prompt.
  const work = ACTIONS[name](value);
  onChange();
  try {
    message = await work;
  } catch (err) {
    failed = true;
    message = err?.message || "That did not work. Try again.";
  }
  busy = false;
  onChange();
}

export const isPushOn = () => Boolean(topics);

function cardBody(isOwner, esc) {
  if (needsHomeScreen()) {
    return `<p class="muted">On iPhone and iPad, notifications work once Barakah is on your Home Screen. Add it, open it from there, then come back to this page.</p>
      <div class="row stack-mt-10"><button type="button" class="primary" data-action="pwa-install">Show me how</button></div>`;
  }
  if (!supported()) return `<p class="muted">This browser can't show notifications. Try Chrome, Edge, Firefox or Safari.</p>`;
  if (Notification.permission === "denied") {
    return `<p class="muted">Notifications are blocked for Barakah. Allow them in your browser or phone settings, then reload this page.</p>`;
  }
  const off = busy ? "disabled" : "";
  if (!topics) {
    return `<div class="row"><button type="button" class="primary" data-push="on" ${off}>${busy ? "Turning on…" : "Turn on notifications"}</button></div>`;
  }
  return `<div class="assistant-toggle-grid">${TOPICS.filter((t) => isOwner || !t.owner)
    .map(
      (t) => `<label class="assistant-toggle-row">
          <span class="assistant-toggle-copy">
            <span class="assistant-toggle-title">${esc(t.label)}</span>
            <span class="muted assistant-toggle-desc">${esc(t.desc)}</span>
          </span>
          <input type="checkbox" data-push-topic="${t.key}" ${topics[t.key] ? "checked" : ""} ${off} />
        </label>`
    )
    .join("")}</div>
    <div class="row stack-mt-10">
      <button type="button" data-push="test" ${off}>Send a test</button>
      <button type="button" class="ghost" data-push="off" ${off}>Turn off</button>
    </div>`;
}

export function renderPushCard(isOwner, esc) {
  return `<div class="card section panel-card" data-push-card>
      <div class="card-head"><div><h2>Notifications</h2><p class="muted">Alerts on this device when something happens in the household. They never show amounts. Signing out turns them off.</p></div></div>
      ${cardBody(isOwner, esc)}
      <p class="${failed ? "danger-text" : "muted"} stack-mt-10" role="status">${esc(message)}</p>
    </div>`;
}

/** Wired once; the card itself is repainted often. */
export function initPushCard(root, { isOwner, escapeHtml }) {
  const repaint = () => {
    const card = root.querySelector("[data-push-card]");
    if (!card) return;
    const focused = card.contains(document.activeElement) ? document.activeElement : null;
    const key = focused?.dataset.pushTopic ? `[data-push-topic="${focused.dataset.pushTopic}"]` : "button";
    card.outerHTML = renderPushCard(isOwner(), escapeHtml);
    if (focused) root.querySelector(`[data-push-card] ${key}`)?.focus();
  };
  root.addEventListener("click", (e) => {
    const name = e.target.closest?.("[data-push]")?.dataset.push;
    if (name) act(name, repaint);
  });
  root.addEventListener("change", (e) => {
    const key = e.target.dataset?.pushTopic;
    if (key && topics) act("topics", repaint, { ...topics, [key]: e.target.checked });
  });
  return repaint;
}
