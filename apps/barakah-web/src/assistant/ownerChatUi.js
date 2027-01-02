/**
 * Owner Settings live agent inbox: people on the left, conversation on the right.
 */
import { assistantIcons } from "./icons.js";

const POLL_MS = 5000;

/** Kept outside the mount: the Settings page is rebuilt often, and a half-typed reply must survive. */
const kept = { selectedId: "", reading: false, drafts: new Map() };

/** Call on sign-out so nothing carries over to the next person. */
export function forgetOwnerLiveInbox() {
  kept.selectedId = "";
  kept.reading = false;
  kept.drafts.clear();
}

function formatWhen(iso, { timeOnly = false } = {}) {
  const at = new Date(iso || "");
  if (Number.isNaN(at.getTime())) return "";
  const time = at.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (timeOnly || at.toDateString() === new Date().toDateString()) return time;
  return `${at.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`;
}

/** @returns {"waiting"|"open"|"closed"} */
function sessionState(s) {
  if (s.status !== "open") return "closed";
  return s.lastSender === "owner" ? "open" : "waiting";
}

const STATE_LABEL = { waiting: "Needs reply", open: "Replied", closed: "Closed" };

const fallbackMember = (id) => ({ name: "Former member", email: "", id });

function renderRows(sessions, { esc, escAttr, getMember, renderAvatar, selectedId }) {
  if (!sessions.length) {
    return `<p class="muted owner-live-empty">No conversations yet. When a family member asks for a person in the assistant, the chat appears here.</p>`;
  }
  return sessions
    .map((s) => {
      const state = sessionState(s);
      const member = getMember(s.memberId);
      const selected = s.id === selectedId;
      return `<button type="button" class="owner-live-session-row is-${state}${selected ? " is-selected" : ""}" data-owner-live-session-id="${escAttr(s.id)}" data-owner-live-status="${escAttr(s.status)}"${selected ? ' aria-current="true"' : ""}>
        ${renderAvatar(member)}
        <span class="owner-live-row-copy">
          <span class="owner-live-row-top">
            <strong>${esc(member.name || member.email)}</strong>
            <time class="muted">${esc(formatWhen(s.updatedAt))}</time>
          </span>
          <span class="owner-live-preview">${s.lastSender === "owner" ? "You: " : ""}${esc(s.preview || "")}</span>
          <span class="owner-live-state owner-live-state--${state}">${STATE_LABEL[state]}</span>
        </span>
      </button>`;
    })
    .join("");
}

function renderStats(sessions) {
  const count = (state) => sessions.filter((s) => sessionState(s) === state).length;
  const waiting = count("waiting");
  return [
    ["Need a reply", waiting, waiting ? " is-waiting" : ""],
    ["Open now", waiting + count("open"), ""],
    ["Closed", count("closed"), ""],
  ]
    .map(
      ([label, value, cls]) =>
        `<div class="owner-live-stat${cls}"><dt>${label}</dt><dd>${value}</dd></div>`
    )
    .join("");
}

/**
 * @param {{
 *   sessions?: Array<{ id: string, memberId: string, status: string, preview?: string, lastSender?: string, updatedAt?: string }>,
 *   escapeHtml: (s:string)=>string,
 *   escapeAttr: (s:string)=>string,
 *   enabled?: boolean,
 *   loading?: boolean,
 *   getMember?: (id:string)=>{ name?: string, email?: string },
 *   renderAvatar?: (member:object)=>string,
 * }} opts
 */
export function renderOwnerLiveInboxPanel({
  sessions = [],
  escapeHtml: esc,
  escapeAttr: escAttr,
  enabled = true,
  loading = false,
  getMember = fallbackMember,
  renderAvatar = () => "",
} = {}) {
  const head = `<div class="card-head">
      <div>
        <h2>Inbox</h2>
        <p class="muted">Family members who asked for a person instead of the assistant. Reply here and they see it in their chat.</p>
      </div>
    </div>`;
  if (!enabled) {
    return `<div class="card section panel-card owner-live-inbox" data-owner-live-inbox="1">
      ${head}
      <p class="muted owner-live-empty">The inbox is off. Turn on the assistant and the live reply inbox under Features below, then save.</p>
    </div>`;
  }
  return `<div class="card section panel-card owner-live-inbox" data-owner-live-inbox="1">
    ${head}
    <dl class="owner-live-stats" data-owner-live-stats="1">${renderStats(sessions)}</dl>
    <p class="owner-live-error" data-owner-live-error="1" role="alert" hidden></p>
    <div class="owner-live-desk">
      <div class="owner-live-session-list" data-owner-live-session-list="1" role="group" aria-label="Conversations">${
        loading
          ? '<p class="muted owner-live-empty">Loading conversations…</p>'
          : renderRows(sessions, { esc, escAttr, getMember, renderAvatar, selectedId: "" })
      }</div>
      <div class="owner-live-thread">
        <p class="muted owner-live-empty" data-owner-live-none="1">Choose a conversation to read and reply.</p>
        <div class="owner-live-thread-body" data-owner-live-thread="1" hidden>
          <div class="owner-live-thread-head">
            <button type="button" class="ghost owner-live-back" data-owner-live-back="1">Back</button>
            <div class="owner-live-who" data-owner-live-who="1"></div>
            <div class="owner-live-actions">
              <button type="button" class="ghost" data-owner-live-close="1">Close chat</button>
              <button type="button" class="ghost danger-text" data-owner-live-delete="1">Delete</button>
            </div>
          </div>
          <div class="owner-live-thread-messages" data-owner-live-thread-messages="1" role="log" aria-label="Messages" tabindex="0"></div>
          <p class="muted owner-live-closed-note" data-owner-live-closed-note="1" hidden>This chat is closed. They can start a new one from the assistant.</p>
          <form class="owner-live-reply-form" data-owner-live-reply-form="1">
            <div class="row">
              <textarea name="message" rows="2" aria-label="Your reply" placeholder="Write a reply…" maxlength="4000" required></textarea>
              <button type="submit" class="primary" data-owner-live-reply="1">${assistantIcons.send({ size: 16 })}<span>Send reply</span></button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>`;
}

/**
 * @param {{
 *   host: HTMLElement | null,
 *   escapeHtml: (s:string)=>string,
 *   escapeAttr: (s:string)=>string,
 *   getMember: (id:string)=>{ name?: string, email?: string },
 *   renderAvatar: (member:object)=>string,
 *   fetchSessions: () => Promise<{ sessions?: unknown[] }>,
 *   fetchThread: (sessionId: string, afterId: number) => Promise<any>,
 *   reply: (opts: { sessionId: string, message: string }) => Promise<any>,
 *   close: (opts: { sessionId: string }) => Promise<unknown>,
 *   remove: (opts: { sessionId: string }) => Promise<unknown>,
 *   enabled?: boolean,
 * }} opts
 */
export function mountOwnerLiveInbox(opts) {
  const host = opts.host;
  if (!host || opts.enabled === false) return () => {};

  const $ = (name) => host.querySelector(`[data-owner-live-${name}="1"]`);
  const field = host.querySelector("textarea[name=message]");
  // People who joined after this page loaded are known from the inbox itself.
  const getMember = (id) => {
    const from = sessions.find((s) => s.memberId === id);
    return (
      opts.getMember(id) ||
      (from?.memberName || from?.memberEmail
        ? { id, name: from.memberName, email: from.memberEmail }
        : fallbackMember(id))
    );
  };
  let sessions = [];
  let afterId = 0;
  let busy = false;
  let stopped = false;
  let listHtml = "";
  let loadError = false;

  function showError(text = "") {
    const el = $("error");
    el.textContent = text;
    el.hidden = !text;
  }

  function paintSessions() {
    const html = renderRows(sessions, {
      esc: opts.escapeHtml,
      escAttr: opts.escapeAttr,
      getMember,
      renderAvatar: opts.renderAvatar,
      selectedId: kept.selectedId,
    });
    // Unchanged lists are left alone so keyboard focus and scrolling stay put.
    if (html !== listHtml) {
      const focused = document.activeElement?.getAttribute?.("data-owner-live-session-id");
      listHtml = html;
      $("session-list").innerHTML = html;
      if (focused) {
        for (const row of host.querySelectorAll("[data-owner-live-session-id]")) {
          if (row.getAttribute("data-owner-live-session-id") === focused) row.focus();
        }
      }
    }
    $("stats").innerHTML = renderStats(sessions);
  }

  function paintThreadHead() {
    const session = sessions.find((s) => s.id === kept.selectedId);
    $("thread").hidden = !session;
    $("none").hidden = Boolean(session);
    host.classList.toggle("is-reading", Boolean(session) && kept.reading);
    if (!session) return;
    const member = getMember(session.memberId);
    $("who").innerHTML =
      `${opts.renderAvatar(member)}<span><strong>${opts.escapeHtml(member.name || member.email)}</strong>` +
      `<span class="muted">${opts.escapeHtml(member.email || "")}</span></span>`;
    const closed = session.status !== "open";
    $("close").hidden = closed;
    $("reply-form").hidden = closed;
    $("closed-note").hidden = !closed;
  }

  function appendMessage(m) {
    const id = Number(m?.id) || 0;
    // A reply can arrive twice: from sending it and from the next check.
    if (id <= afterId) return;
    afterId = id;
    const list = $("thread-messages");
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    const mine = m.sender === "owner";
    const row = document.createElement("div");
    row.className = `owner-live-msg owner-live-msg--${mine ? "owner" : "member"}`;
    row.innerHTML =
      `<p>${opts.escapeHtml(m.body)}</p>` +
      `<span class="owner-live-msg-meta">${mine ? "You, " : ""}${opts.escapeHtml(formatWhen(m.createdAt))}</span>`;
    list.appendChild(row);
    if (atEnd || mine) list.scrollTop = list.scrollHeight;
  }

  async function loadThread() {
    const id = kept.selectedId;
    if (!id) return;
    const res = await opts.fetchThread(id, afterId);
    // Another conversation may have been opened while this one was loading.
    if (stopped || id !== kept.selectedId) return;
    for (const m of Array.isArray(res?.messages) ? res.messages : []) appendMessage(m);
  }

  async function refresh() {
    try {
      const res = await opts.fetchSessions();
      if (stopped) return;
      sessions = Array.isArray(res?.sessions) ? res.sessions : [];
      if (!sessions.some((s) => s.id === kept.selectedId)) {
        // Wide screens always show a conversation; phones start at the list.
        kept.selectedId = sessions[0]?.id || "";
        kept.reading = false;
        openThread();
      }
      paintSessions();
      paintThreadHead();
      await loadThread();
      if (stopped) return;
      if (loadError) showError();
      loadError = false;
    } catch (err) {
      if (stopped) return;
      loadError = true;
      if (!sessions.length) $("session-list").innerHTML = "";
      listHtml = "";
      showError(`${err?.message || "Could not load the inbox."} Trying again shortly.`);
    }
  }

  function openThread() {
    afterId = 0;
    $("thread-messages").innerHTML = "";
    field.value = kept.drafts.get(kept.selectedId) || "";
  }

  function setBusy(next) {
    busy = next;
    $("reply").disabled = next;
    $("close").disabled = next;
    $("delete").disabled = next;
  }

  async function act(run, fallback) {
    if (busy || !kept.selectedId) return;
    setBusy(true);
    showError();
    loadError = false;
    try {
      await run(kept.selectedId);
    } catch (err) {
      if (!stopped) showError(err?.message || fallback);
    } finally {
      setBusy(false);
    }
    if (!stopped) await refresh();
  }

  function onClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const row = t.closest("[data-owner-live-session-id]");
    if (row) {
      const id = row.getAttribute("data-owner-live-session-id") || "";
      const changed = id !== kept.selectedId;
      kept.selectedId = id;
      kept.reading = true;
      if (changed) openThread();
      paintSessions();
      paintThreadHead();
      const list = $("thread-messages");
      list.scrollTop = list.scrollHeight;
      if (getComputedStyle($("back")).display !== "none") {
        host.querySelector(".owner-live-thread").scrollIntoView({ block: "nearest" });
      }
      loadThread().catch((err) => showError(err?.message || "Could not load this chat."));
      return;
    }
    if (t.closest("[data-owner-live-back]")) {
      kept.reading = false;
      paintThreadHead();
      host.querySelector(".owner-live-session-row.is-selected")?.focus();
      return;
    }
    if (t.closest("[data-owner-live-close]")) {
      void act((sessionId) => opts.close({ sessionId }), "Could not close this chat.");
      return;
    }
    if (t.closest("[data-owner-live-delete]")) {
      const session = sessions.find((s) => s.id === kept.selectedId);
      if (!session) return;
      const { name } = getMember(session.memberId);
      void import("../daily/sheet.js").then(async ({ confirmDaily }) => {
        if (!(await confirmDaily({ title: "Delete this chat?", words: `The chat with ${name || "this person"} is deleted. This can't be undone.`, yes: "Delete chat" }))) return;
        void act(async (sessionId) => {
          await opts.remove({ sessionId });
          kept.drafts.delete(sessionId);
        }, "Could not delete this chat.");
      });
    }
  }

  function onSubmit(e) {
    e.preventDefault();
    const message = field.value.trim();
    if (!message) return;
    void act(async (sessionId) => {
      const res = await opts.reply({ sessionId, message });
      kept.drafts.delete(sessionId);
      if (stopped || sessionId !== kept.selectedId) return;
      field.value = "";
      // Anything they wrote meanwhile comes first, then this reply.
      await loadThread();
      if (res?.message && sessionId === kept.selectedId) appendMessage(res.message);
    }, "Could not send your reply.");
  }

  function onInput() {
    kept.drafts.set(kept.selectedId, field.value);
  }

  function onReplyKey(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      field.form?.requestSubmit();
    }
  }

  host.addEventListener("click", onClick);
  host.addEventListener("submit", onSubmit);
  field.addEventListener("input", onInput);
  field.addEventListener("keydown", onReplyKey);
  field.value = kept.drafts.get(kept.selectedId) || "";
  void refresh();
  const timer = setInterval(() => {
    if (!document.hidden && !busy) void refresh();
  }, POLL_MS);

  return () => {
    stopped = true;
    clearInterval(timer);
    host.removeEventListener("click", onClick);
    host.removeEventListener("submit", onSubmit);
    field.removeEventListener("input", onInput);
    field.removeEventListener("keydown", onReplyKey);
  };
}
