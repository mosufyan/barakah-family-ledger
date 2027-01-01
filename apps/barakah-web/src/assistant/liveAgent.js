/**
 * Member live-agent escalate UI (mounted inside assistant widget panel).
 */

import { assistantIcons } from "./icons.js";

/**
 * @param {{ escapeHtml: (s:string)=>string, escapeAttr: (s:string)=>string, active?: boolean, includeStart?: boolean }} opts
 */
export function renderLiveAgentEscalatePanel({
  escapeHtml: _escapeHtml,
  escapeAttr: _escapeAttr,
  active = false,
  includeStart = true,
} = {}) {
  const hidden = active ? "" : " hidden";
  const start = includeStart
    ? `<div class="assistant-live-start" data-assistant-live-start="1"${active ? " hidden" : ""}>
  <button type="button" class="assistant-live-request" data-assistant-live-request="1">
    ${assistantIcons.user({ size: 14, className: "assistant-icon" })}
    <span>Ask the household owner</span>
  </button>
</div>`
    : "";
  return `<div class="assistant-live-panel"${hidden} data-assistant-live-escalate="1" data-assistant-live-session="">
  <div class="assistant-live-header">
    <strong>${assistantIcons.message({ size: 14, className: "assistant-icon" })} Ask the household owner</strong>
    <button type="button" class="assistant-live-end" data-assistant-live-end="1" aria-label="End live chat">End</button>
  </div>
  <div class="assistant-live-messages" data-assistant-live-messages="1" role="log" aria-live="polite"></div>
  <form class="assistant-live-composer" data-assistant-live-composer="1">
    <textarea name="message" rows="1" placeholder="Message the household owner…" maxlength="4000" required></textarea>
    <button type="submit" class="assistant-widget-send" data-assistant-live-send="1" aria-label="Send">
      ${assistantIcons.send({ size: 16, className: "assistant-icon" })}
    </button>
  </form>
  <p class="muted assistant-live-hint">The household owner's replies appear here by themselves.</p>
</div>${start}`;
}

/**
 * @param {{
 *   panelRoot: ParentNode,
 *   escapeHtml: (s:string)=>string,
 *   escalate: (opts: { message: string, locale: string }) => Promise<unknown>,
 *   poll: (opts: { sessionId: string, afterId: number }) => Promise<unknown>,
 *   message: (opts: { sessionId: string, message: string }) => Promise<unknown>,
 *   getLocale: () => string,
 *   canEscalate?: boolean,
 *   onLiveChange?: (active: boolean) => void,
 * }} opts
 */
export function wireLiveAgentPanel(opts) {
  const root = opts.panelRoot;
  if (!root || !opts.canEscalate) {
    const start = root?.querySelector?.('[data-assistant-live-start="1"]');
    if (start) start.setAttribute("hidden", "");
    return () => {};
  }

  let sessionId = "";
  let afterId = 0;
  let pollTimer = null;
  /** @type {Set<number>} */
  const seenIds = new Set();

  const livePanel = () => root.querySelector('[data-assistant-live-escalate="1"]');
  const startBlock = () => root.querySelector('[data-assistant-live-start="1"]');
  const msgList = () => livePanel()?.querySelector('[data-assistant-live-messages="1"]');

  function paintMessage(sender, text, id) {
    if (typeof id === "number" && Number.isFinite(id)) {
      if (seenIds.has(id)) return;
      seenIds.add(id);
    }
    const list = msgList();
    if (!list) return;
    const cls = sender === "owner" ? "assistant-live-msg--owner" : "assistant-live-msg--member";
    const label = sender === "owner" ? "Household owner" : "You";
    const row = document.createElement("div");
    row.className = `assistant-live-msg ${cls}`;
    row.innerHTML = `<span class="muted">${opts.escapeHtml(label)}</span><p>${opts.escapeHtml(text)}</p>`;
    list.appendChild(row);
    list.scrollTop = list.scrollHeight;
  }

  async function pollOnce() {
    if (!sessionId) return;
    try {
      const res = await opts.poll({ sessionId, afterId });
      const messages = Array.isArray(res?.messages) ? res.messages : [];
      for (const m of messages) {
        const id = Number(m.id) || 0;
        afterId = Math.max(afterId, id);
        paintMessage(m.sender, m.body, id);
      }
      if (res?.status === "closed") stopLive("The household owner closed this chat.");
    } catch (err) {
      if (err?.status === 404) stopLive("The household owner closed this chat.");
      // Anything else may be temporary: keep polling.
    }
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(() => void pollOnce(), 4000);
    void pollOnce();
  }

  function stopPolling() {
    if (pollTimer) clearInterval(pollTimer);
    pollTimer = null;
  }

  function showLive(id) {
    sessionId = id;
    afterId = 0;
    seenIds.clear();
    const panel = livePanel();
    const start = startBlock();
    if (panel) {
      panel.removeAttribute("hidden");
      panel.setAttribute("data-assistant-live-session", id);
      const list = msgList();
      if (list) list.innerHTML = "";
    }
    if (start) start.setAttribute("hidden", "");
    opts.onLiveChange?.(true);
  }

  function stopLive(note) {
    stopPolling();
    sessionId = "";
    afterId = 0;
    seenIds.clear();
    const panel = livePanel();
    const start = startBlock();
    if (panel) {
      panel.setAttribute("hidden", "");
      panel.setAttribute("data-assistant-live-session", "");
    }
    if (start) start.removeAttribute("hidden");
    opts.onLiveChange?.(false);
    if (note) {
      const list = msgList();
      if (list) {
        const p = document.createElement("p");
        p.className = "muted";
        p.textContent = note;
        list.appendChild(p);
      }
    }
  }

  async function onEscalate(message) {
    const res = await opts.escalate({ message, locale: opts.getLocale() });
    const id = res?.sessionId;
    if (!id) throw new Error("Could not start the chat. Try again.");
    const initial = Array.isArray(res?.messages) ? res.messages : [];
    showLive(id);
    for (const m of initial) {
      const mid = Number(m.id) || 0;
      afterId = Math.max(afterId, mid);
      paintMessage(m.sender, m.body, mid);
    }
    startPolling();
    return res;
  }

  function onClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest("[data-assistant-live-request]")) {
      const start = startBlock();
      const text = "I'd like to talk to the household owner about our family's money.";
      void onEscalate(text).catch(() => {
        if (start) start.removeAttribute("hidden");
        opts.onLiveChange?.(false);
      });
      return;
    }
    if (t.closest("[data-assistant-live-end]")) {
      stopLive();
    }
  }

  function onSubmit(e) {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (!form.matches("[data-assistant-live-composer]")) return;
    e.preventDefault();
    if (!sessionId) return;
    const field = form.querySelector("textarea[name=message]");
    const text = field instanceof HTMLTextAreaElement ? field.value.trim() : "";
    if (!text) return;
    if (field instanceof HTMLTextAreaElement) field.value = "";
    paintMessage("member", text);
    void opts.message({ sessionId, message: text }).then((res) => {
      const id = Number(res?.message?.id);
      if (Number.isFinite(id)) {
        afterId = Math.max(afterId, id);
        seenIds.add(id);
      }
    });
  }

  root.addEventListener("click", onClick)
  root.addEventListener("submit", onSubmit, true);

  return () => {
    stopPolling();
    root.removeEventListener("click", onClick);
    root.removeEventListener("submit", onSubmit, true);
  };
}
