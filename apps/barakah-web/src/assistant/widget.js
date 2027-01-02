import { CHAT_VOICE_LOCALES } from "../../lib/assistant/policy.js";
import { listPublicVoiceLocales } from "../../lib/assistant/voiceLocales.js";
import { plural } from "../words.js";
import { APP_BRAND } from "../brand.js";
import { changesOn } from "./changes.js";
import { intentWithEdits, renderAssistantConfirmCard } from "./confirmCard.js";
import { applyDataCss } from "../domCss.js";
import { formatAssistantReplyHtml, mountAssistantMermaid } from "./formatReply.js";
import { assistantIcons } from "./icons.js";
import { offerHtml } from "./understandOffer.js";
import { renderLiveAgentEscalatePanel, wireLiveAgentPanel } from "./liveAgent.js";
import { wireVoicePtt } from "./voicePtt.js";
import {
  dockLatestVoiceChart,
  LOGO_FACE,
  paintVoiceCaptions,
  paintVoiceWaveform,
  renderVoiceStage,
  scrollVoiceCaptionsToLatest,
} from "./voiceStage.js";
import { wireVoiceS2s } from "./voiceS2s.js";
import { welcomeHtml } from "./welcome.js";
import "./assistant.css";

export const ASSISTANT_MOBILE_MAX_WIDTH = 639;
export const ASSISTANT_SHORT_MAX_HEIGHT = 500;

const HOST_ATTR = "data-assistant-widget-host";

/** @typedef {"light"|"dark"} WidgetTheme */

/**
 * @param {{
 *   theme?: WidgetTheme,
 *   narrow?: boolean,
 *   open?: boolean,
 *   expanded?: boolean,
 *   locales?: string[],
 *   defaultLocale?: string,
 *   suggestions?: string[],
 *   remainingQuestion?: number | null,
 *   lockdown?: { active?: boolean, kind?: string | null, label?: string, message?: string } | null,
 *   voiceEnabled?: boolean,
 *   remainingVoice?: number | null,
 *   s2sEnabled?: boolean,
 *   remainingS2sMinutes?: number | null,
 *   remainingS2sSessions?: number | null,
 *   liveActive?: boolean,
 *   voiceMode?: boolean,
 *   voicePath?: "ptt" | "live",
 * }} params
 */
export function renderAssistantWidgetShell({
  theme = "light",
  narrow = false,
  open = false,
  expanded = false,
  locales = [],
  defaultLocale = "en-US",
  suggestions = [],
  remainingQuestion = null,
  lockdown = null,
  voiceEnabled = false,
  remainingVoice = null,
  s2sEnabled = false,
  remainingS2sMinutes = null,
  remainingS2sSessions = null,
  liveActive = false,
  voiceMode = false,
  voicePath = "ptt",
} = {}) {
  const themeClass = theme === "dark" ? "assistant-widget--dark" : "assistant-widget--light";
  const narrowClass = narrow ? " assistant-widget--narrow" : "";
  const liveClass = liveActive ? " assistant-widget--live" : "";
  const expandedClass = expanded ? " assistant-widget--expanded" : "";
  const voiceClass = voiceMode ? " assistant-widget--voice" : "";
  const anyVoice = voiceEnabled || s2sEnabled;
  const resolvedPath =
    voicePath === "live" && s2sEnabled ? "live" : voiceEnabled ? "ptt" : "live";
  const enabledLocales = (locales.length ? locales : CHAT_VOICE_LOCALES).filter((loc) =>
    CHAT_VOICE_LOCALES.includes(loc)
  );
  const localeMeta = listPublicVoiceLocales(enabledLocales);
  const localeOpts = localeMeta
    .map((loc) => {
      const sel = loc.id === defaultLocale ? " selected" : "";
      return `<option value="${escapeAttrStatic(loc.id)}"${sel}>${escapeHtmlStatic(loc.nativeLabel)}</option>`;
    })
    .join("");
  const chips = suggestions
    .map(
      (text) =>
        `<button type="button" class="assistant-suggest-chip" data-assistant-suggestion="${escapeAttrStatic(text)}">${escapeHtmlStatic(text)}</button>`
    )
    .join("");
  const quotaLabel =
    remainingQuestion == null
      ? "Questions and answers"
      : `${plural(remainingQuestion, "question")} left`;
  const lockdownActive = Boolean(lockdown?.active);
  const lockdownKind = lockdown?.kind === "incident" ? "incident" : "maintenance";
  const statusLine = lockdownActive
    ? escapeHtmlStatic(lockdown?.label || "Assistant paused")
    : liveActive
      ? "Live chat with the owner"
      : voiceMode
        ? resolvedPath === "live"
          ? "Talk live"
          : "Ask aloud"
        : "Ask anything";
  const lockdownBanner = lockdownActive
    ? `<div class="assistant-lockdown-banner assistant-lockdown-banner--${lockdownKind}" data-assistant-lockdown-banner="1" role="status">
        <strong>${escapeHtmlStatic(lockdown?.label || "Lockdown")}</strong>
        <p>${escapeHtmlStatic(lockdown?.message || "The assistant is temporarily limited.")}</p>
      </div>`
    : "";
  const talkBtn = anyVoice
    ? `<button type="button" class="assistant-widget-talk-btn${voiceMode ? " is-on" : ""}" data-assistant-talk="1" aria-pressed="${voiceMode ? "true" : "false"}" aria-label="Talk" title="${voiceMode ? "Back to typing" : "Talk"}">
      ${assistantIcons.mic({ size: 14, className: "assistant-icon" })}
      <span class="assistant-widget-talk-label">Talk</span>
    </button>`
    : "";
  const headerMuteBtn =
    voiceMode && voiceEnabled && resolvedPath === "ptt"
      ? `<button type="button" class="assistant-widget-icon-btn" data-assistant-header-mute="1" aria-pressed="false" aria-label="Mute voice replies" title="Mute replies">
      ${assistantIcons.volume({ size: 16, className: "assistant-icon" })}
    </button>`
      : "";

  return `<div class="assistant-widget ${themeClass}${narrowClass}${liveClass}${expandedClass}${voiceClass}" data-assistant-widget="1" data-assistant-open="${open ? "1" : "0"}">
  <button type="button" class="assistant-widget-fab" data-assistant-fab="1" aria-expanded="${open ? "true" : "false"}" aria-controls="assistant-widget-panel" title="${open ? "Close assistant" : APP_BRAND}">
    <span class="assistant-widget-fab-icon" data-assistant-fab-icon="1" aria-hidden="true">${
      open
        ? assistantIcons.x({ size: 20, className: "assistant-icon" })
        : assistantIcons.message({ size: 20, className: "assistant-icon" })
    }</span>
    <span class="sr-only">${open ? `Close ${APP_BRAND} assistant` : `Open ${APP_BRAND} assistant`}</span>
  </button>
  <div id="assistant-widget-panel" class="assistant-widget-panel" data-assistant-panel="1" role="dialog" aria-modal="true" aria-label="${APP_BRAND} assistant"${open ? "" : " hidden"}>
    <button type="button" class="assistant-widget-resize" data-assistant-resize="1" aria-label="Drag to resize chat" title="Drag to resize"></button>
    <header class="assistant-widget-header">
      <div class="assistant-widget-title-block">
        <div class="assistant-widget-title-row">
          <div class="assistant-widget-brand-copy">
            <strong class="assistant-widget-brand-name">${APP_BRAND}</strong>
            <span class="assistant-widget-brand-sub">Assistant</span>
          </div>
        </div>
        <span class="assistant-widget-status" data-assistant-status="1">${statusLine}</span>
        <span class="assistant-widget-quota" data-assistant-quota="question">${quotaLabel}</span>
      </div>
      <label class="assistant-widget-locale-label" title="Reply language">
        ${assistantIcons.globe({ size: 14, className: "assistant-icon" })}
        <span class="sr-only">Reply language</span>
        <select data-assistant-locale="1" aria-label="Reply language">${localeOpts}</select>
      </label>
      <div class="assistant-widget-header-actions">
        ${talkBtn}
        ${headerMuteBtn}
        <button type="button" class="assistant-widget-icon-btn" data-assistant-expand="1" aria-label="${expanded ? "Collapse chat" : "Expand chat"}" title="${expanded ? "Collapse" : "Expand"}">
          ${
            expanded
              ? assistantIcons.minimize({ size: 16, className: "assistant-icon" })
              : assistantIcons.maximize({ size: 16, className: "assistant-icon" })
          }
        </button>
        <button type="button" class="assistant-widget-icon-btn assistant-widget-close" data-assistant-close="1" aria-label="Close assistant" title="Close">
          ${assistantIcons.x({ size: 16, className: "assistant-icon" })}
        </button>
      </div>
    </header>
    <div class="assistant-widget-body">
      ${lockdownBanner}
      <div class="assistant-widget-messages" data-assistant-messages="1" role="log" aria-live="polite"${voiceMode || lockdownActive ? " hidden" : ""}></div>
      ${
        !lockdownActive && voiceMode && anyVoice
          ? renderVoiceStage({
              voicePath: resolvedPath,
              pttAvailable: voiceEnabled,
              liveAvailable: s2sEnabled,
              remainingVoice,
              remainingS2sMinutes,
              remainingS2sSessions,
            })
          : ""
      }
      ${
        lockdownActive
          ? ""
          : renderLiveAgentEscalatePanel({
              escapeHtml: escapeHtmlStatic,
              escapeAttr: escapeAttrStatic,
              active: liveActive,
              includeStart: false,
            })
      }
    </div>
    <footer class="assistant-widget-footer" data-assistant-footer="1"${voiceMode || lockdownActive ? " hidden" : ""}>
      <div class="assistant-widget-suggestions" data-assistant-suggestions="1"${chips ? "" : " hidden"}>${chips}</div>
      <form class="assistant-widget-composer" data-assistant-composer="1">
        <textarea name="message" rows="1" placeholder="${changesOn() ? "Ask, or say what to add" : "Ask about your money"}" aria-label="Message" maxlength="4000" required></textarea>
        ${anyVoice ? `<button type="button" class="assistant-composer-mic" data-assistant-start="${voiceEnabled ? "ptt" : "live"}" aria-label="${voiceEnabled ? "Ask aloud" : "Talk live"}" title="${voiceEnabled ? "Ask aloud" : "Talk live"}">
          ${assistantIcons.mic({ size: 18, className: "assistant-icon" })}
        </button>` : ""}
        <button type="submit" class="assistant-widget-send" data-assistant-send="1" aria-label="Send">
          ${assistantIcons.send({ size: 16, className: "assistant-icon" })}
          <span class="assistant-widget-send-label">Send</span>
        </button>
      </form>
      <div class="assistant-live-start" data-assistant-live-start="1"${liveActive ? " hidden" : ""}>
        <button type="button" class="assistant-live-request" data-assistant-live-request="1">
          ${assistantIcons.user({ size: 14, className: "assistant-icon" })}
          <span>Ask the household owner</span>
        </button>
      </div>
    </footer>
  </div>
</div>`;
}

function escapeHtmlStatic(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttrStatic(s) {
  return escapeHtmlStatic(s).replace(/"/g, "&quot;");
}

/** @type {HTMLElement | null} */
let hostEl = null;
/** @type {(() => void) | null} */
let teardown = null;
/** @type {(() => void) | null} */
let liveTeardown = null;
/** @type {(() => void) | null} */
let pttTeardown = null;
/** @type {(() => void) | null} */
let s2sTeardown = null;

function isNarrowViewport() {
  if (typeof window === "undefined") return false;
  // Keep in step with the phone rules in style.css (second part: phones held sideways).
  return window.matchMedia(
    `(max-width: ${ASSISTANT_MOBILE_MAX_WIDTH}px), (max-height: ${ASSISTANT_SHORT_MAX_HEIGHT}px)`
  ).matches;
}

/**
 * @param {{
 *   getStatus: () => Promise<unknown>,
 *   ask: (opts: { message: string, locale: string, pendingWrite?: string }) => Promise<unknown>,
 *   confirmDraft: (opts: { id: string, checksum: string, typedConfirm?: string }) => Promise<unknown>,
 *   onLedgerUpdated?: (res: { ok?: boolean, updatedAt?: string }) => void | Promise<void>,
 *   proposeDraft?: (opts: { intent: object }) => Promise<unknown>,
 *   cancelDraft: (opts: { id: string }) => Promise<unknown>,
 *   escalateLive?: (opts: { message: string, locale: string }) => Promise<unknown>,
 *   pollLive?: (opts: { sessionId: string, afterId: number }) => Promise<unknown>,
 *   messageLive?: (opts: { sessionId: string, message: string }) => Promise<unknown>,
 *   voiceTurn?: (opts: { audio: Blob, locale: string }) => Promise<unknown>,
 *   voiceS2sSession?: (opts: { locale: string }) => Promise<unknown>,
 *   voiceS2sLocale?: (opts: { locale: string }) => Promise<unknown>,
 *   voiceS2sEndSession?: (opts: { sessionId: string }) => Promise<unknown>,
 *   voiceS2sTool?: (opts: { toolName: string, args: Record<string, unknown>, locale: string }) => Promise<unknown>,
 *   voiceS2sLog?: (opts: { role: string, text: string }) => Promise<unknown>,
 *   escapeHtml: (s: string) => string,
 *   escapeAttr: (s: string) => string,
 *   getTheme: () => WidgetTheme,
 *   me?: () => string, the signed-in person's picture
 *   name?: () => string, their name, for the greeting
 *   understand?: ReturnType<typeof import("./understandOffer.js").understandOffer>,
 * }} deps
 */
export function mountAssistantWidget(deps) {
  if (typeof document === "undefined") return;
  unmountAssistantWidget();

  const wrap = document.createElement("div");
  wrap.setAttribute(HOST_ATTR, "1");
  document.body.appendChild(wrap);
  hostEl = wrap;

  let open = false;
  let expanded = false;
  let userSizedPanel = false;
  let captionPaints = 0;
  let busy = false;
  /** True only while waiting for an answer to a typed question. */
  let askPending = false;
  let locale = "en-US";
  let liveActive = false;
  let voiceMode = false;
  /** @type {"ptt" | "live"} */
  let voicePath = "ptt";
  /** Persist across voice-shell rewires so the speaker button stays toggled. */
  let voiceMuted = false;
  let liveCallActive = false;
  /** @type {number | null} */
  let panelCustomW = null;
  /** @type {number | null} */
  let panelCustomH = null;
  /**
   * A message with a `draft` is a confirm card; `view` holds its Edit form.
   * @type {{ role: "user"|"assistant", html: string, draft?: any, view?: any }[]}
   */
  let messages = [];
  /** The request our last question was about, so "rupees" can answer it. */
  let pendingWrite = "";
  /** What the last answer was about, so "yes" and "break it down" have something to lean on. */
  let about = "";
  /** Whether "Understand me better" is offered: asked once, the first time the panel opens. */
  let offering = false;
  let offerAsked = false;
  /** What they asked lately, sent along so that no chip repeats it. */
  let recent = [];
  const noteAsked = (text) => {
    recent = [...recent, String(text).slice(0, 300)].slice(-10);
  };
  /** @type {{ role: "user"|"assistant", text: string }[]} */
  let voiceCaptions = [];
  /** @type {Awaited<ReturnType<typeof deps.getStatus>> | null} */
  let status = null;
  /** @type {string} */
  let lastShellKey = "";
  /** @type {(() => void) | null} */
  let resizeTeardown = null;

  const esc = { escapeHtml: deps.escapeHtml, escapeAttr: deps.escapeAttr };
  /** Who is speaking: the assistant's own small orb beside an answer, the person's picture beside a question. */
  const mine = () => `<span class="assistant-face" aria-hidden="true">${deps.me?.() || ""}</span>`;

  function theme() {
    const t = deps.getTheme();
    return t === "dark" ? "dark" : "light";
  }

  function remainingQuestion() {
    const n = status?.remaining?.question;
    return typeof n === "number" ? n : null;
  }

  function remainingVoice() {
    const n = status?.remaining?.voice;
    return typeof n === "number" ? n : null;
  }

  function voiceEnabled() {
    return Boolean(status?.flags?.enableVoicePtt);
  }

  function s2sEnabled() {
    return Boolean(status?.flags?.enableVoiceS2s);
  }

  function remainingS2sMinutes() {
    const n = status?.remaining?.s2sMinutes;
    return typeof n === "number" ? n : null;
  }

  function remainingS2sSessions() {
    const n = status?.remaining?.s2sSessions;
    return typeof n === "number" ? n : null;
  }

  function offerLive() {
    // Owners staff the inbox — do not offer "Talk to owner" to themselves.
    if (status?.caps?.ownerAdmin) return false;
    return Boolean(
      status?.flags?.chatOfferLiveAgent &&
        status?.flags?.enableLiveReplyInbox &&
        status?.caps?.escalate
    );
  }

  function syncSuggestions() {
    const list = status?.suggestions;
    const raw = Array.isArray(list) ? list.filter((s) => typeof s === "string" && s.trim()) : [];
    const lastUser = [...messages].reverse().find((m) => m.role === "user");
    // Read as the browser would show it, without ever putting it on the page.
    const lastText = lastUser
      ? new DOMParser().parseFromString(String(lastUser.html), "text/html").body.textContent.trim().toLowerCase()
      : "";
    return raw
      .filter((s) => s.trim().toLowerCase() !== lastText)
      .slice(0, 4);
  }

  function lockdownState() {
    const ld = status?.lockdown;
    if (ld && typeof ld === "object") return ld;
    const flags = status?.flags || {};
    if (flags.incidentMode || flags.maintenanceMode) {
      return {
        active: true,
        kind: flags.incidentMode ? "incident" : "maintenance",
        label: flags.incidentMode ? "Something is being fixed" : "Being looked after",
        message: flags.incidentMode
          ? flags.incidentMessage
          : flags.maintenanceMessage,
      };
    }
    return { active: false };
  }

  function shellKey() {
    const ld = lockdownState();
    return [
      open ? "1" : "0",
      expanded ? "e" : "",
      theme(),
      isNarrowViewport() ? "n" : "d",
      locale,
      remainingQuestion() ?? "",
      voiceEnabled() ? "v" : "",
      s2sEnabled() ? "s" : "",
      offerLive() ? "l" : "",
      ld.active ? `lock:${ld.kind || "1"}` : "",
      liveActive ? "la" : "",
      voiceMode ? "vm" : "",
      voicePath,
      remainingVoice() ?? "",
      remainingS2sMinutes() ?? "",
      remainingS2sSessions() ?? "",
      (status?.locales || []).join(","),
      status?.defaultLocale || "",
    ].join("|");
  }

  function defaultHeaderStatus() {
    if (liveActive) return "Live chat with the owner";
    if (voiceMode) return voicePath === "live" ? "Talk live" : "Ask aloud";
    return "Ask anything";
  }

  function setHeaderStatus(text) {
    const clean = String(text || "").trim();
    const stageStatus = hostEl?.querySelector("[data-assistant-voice-status]");
    if (stageStatus && voiceMode && !liveActive) {
      stageStatus.textContent = clean || defaultHeaderStatus();
    }
    const el = hostEl?.querySelector('[data-assistant-status="1"]');
    if (!el) return;
    // Keep the compact header on short mode labels — never leak long S2S
    // operational copy (or stairs of uppercase wrapping) into owner chat.
    if (liveActive || !voiceMode) {
      el.textContent = defaultHeaderStatus();
      return;
    }
    el.textContent = clean.length > 42 ? defaultHeaderStatus() : clean || defaultHeaderStatus();
  }

  function paintHeaderMute() {
    const btn = hostEl?.querySelector('[data-assistant-header-mute="1"]');
    if (!(btn instanceof HTMLElement)) return;
    btn.innerHTML = voiceMuted
      ? assistantIcons.volumeOff({ size: 16, className: "assistant-icon" })
      : assistantIcons.volume({ size: 16, className: "assistant-icon" });
    btn.setAttribute("aria-label", voiceMuted ? "Unmute voice replies" : "Mute voice replies");
    btn.setAttribute("title", voiceMuted ? "Unmute replies" : "Mute replies");
    btn.setAttribute("aria-pressed", voiceMuted ? "true" : "false");
    btn.classList.toggle("is-muted", voiceMuted);
  }

  function toggleVoiceMute() {
    voiceMuted = !voiceMuted;
    paintHeaderMute();
    // Rewire PTT so the stage speaker reflects the same muted state and stops audio.
    const panel = hostEl?.querySelector('[data-assistant-panel="1"]');
    if (panel instanceof HTMLElement) wireExtras(panel);
  }

  function setExpanded(next) {
    expanded = Boolean(next);
    const root = hostEl?.querySelector('[data-assistant-widget="1"]');
    if (root) root.classList.toggle("assistant-widget--expanded", expanded);
    const expandBtn = hostEl?.querySelector('[data-assistant-expand="1"]');
    if (expandBtn instanceof HTMLElement) {
      expandBtn.setAttribute("aria-label", expanded ? "Collapse chat" : "Expand chat");
      expandBtn.setAttribute("title", expanded ? "Collapse" : "Expand");
      expandBtn.innerHTML = expanded
        ? assistantIcons.minimize({ size: 16, className: "assistant-icon" })
        : assistantIcons.maximize({ size: 16, className: "assistant-icon" });
    }
    panelCustomW = null;
    panelCustomH = null;
    const panel = hostEl?.querySelector('[data-assistant-panel="1"]');
    if (panel instanceof HTMLElement) {
      panel.style.removeProperty("width");
      panel.style.removeProperty("height");
    }
    lastShellKey = shellKey();
  }

  function openChartLightbox(chart) {
    const panel = hostEl?.querySelector('[data-assistant-panel="1"]');
    if (!(panel instanceof HTMLElement) || !(chart instanceof HTMLElement)) return;
    closeChartLightbox();
    const box = document.createElement("div");
    box.className = "assistant-chart-lightbox";
    box.dataset.assistantChartLightbox = "1";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Chart");
    box.innerHTML = `<div class="assistant-chart-lightbox-bar"><span>📊 Chart</span><button type="button" class="ghost" data-assistant-chart-close="1">Close</button></div><div class="assistant-chart-lightbox-body"></div>`;
    const copy = chart.cloneNode(true);
    box.querySelector(".assistant-chart-lightbox-body")?.append(copy);
    panel.append(box);
    box.querySelector("[data-assistant-chart-close]")?.focus();
  }

  function closeChartLightbox() {
    hostEl?.querySelectorAll("[data-assistant-chart-lightbox]").forEach((n) => n.remove());
  }

  /** Charts need room: widen the panel once on tablets and desktops, unless the member sized it. */
  function roomForDiagram(text) {
    if (expanded || userSizedPanel || !/```/.test(String(text || ""))) return;
    if (typeof window === "undefined" || !window.matchMedia?.("(min-width: 640px)").matches) return;
    setExpanded(true);
  }

  function paintStageCaptions(stage) {
    const paint = ++captionPaints;
    paintVoiceCaptions(stage, voiceCaptions, {
      formatReply: formatAssistantReplyHtml,
      faces: { user: mine(), assistant: LOGO_FACE },
      afterPaint: (box) => {
        void mountAssistantMermaid(box, { dark: theme() === "dark" }).then(() => {
          if (paint !== captionPaints) return;
          const wide = Boolean(window.matchMedia?.("(min-width: 1100px)").matches);
          const docked = dockLatestVoiceChart(stage, wide);
          hostEl
            ?.querySelector('[data-assistant-widget="1"]')
            ?.classList.toggle("assistant-widget--split", docked && !userSizedPanel);
          scrollVoiceCaptionsToLatest(box);
        });
      },
    });
  }

  function pushVoiceCaption(role, text) {
    const clean = String(text || "").trim();
    if (!clean) return;
    voiceCaptions = [...voiceCaptions, { role, text: clean }].slice(-6);
    if (role === "assistant") roomForDiagram(clean);
    const stage = hostEl?.querySelector("[data-assistant-voice-stage]");
    if (stage) paintStageCaptions(stage);
  }

  function canWriteFromStatus() {
    const caps = status?.caps || {};
    return Boolean(caps.add || caps.edit || caps.ledgerOps || caps.categories);
  }

  function messageHtml(m) {
    return m.draft ? renderAssistantConfirmCard(m.draft, esc, m.view) : m.html;
  }

  function paintVoiceConfirm() {
    const host = hostEl?.querySelector('[data-assistant-voice-confirm="1"]');
    if (!host) return;
    const card = [...messages].reverse().find((m) => m.draft);
    const draftHtml = card ? messageHtml(card) : "";
    if (voiceMode && draftHtml) {
      // Captions repaint all through a call: leave an unchanged card, and any typing in it, alone.
      const key = JSON.stringify([card.draft.id, card.view.editing, card.view.error, card.view.busy]);
      if (host.dataset.card === key) return;
      host.dataset.card = key;
      host.innerHTML = `<div class="assistant-msg assistant-msg--assistant assistant-msg--voice-confirm">${draftHtml}</div>`;
      host.removeAttribute("hidden");
    } else {
      delete host.dataset.card;
      host.innerHTML = "";
      host.setAttribute("hidden", "hidden");
    }
  }

  function paintMessages() {
    const list = hostEl?.querySelector('[data-assistant-messages="1"]');
    if (!list) return;
    if (!messages.length) {
      const emptyCopy = !status?.changes
        ? "Ask about your family's money or your own Daily, or for a plan. To add something, use + in Daily."
        : canWriteFromStatus()
        ? "Ask about your family's money or your own Daily, or say what to add. Nothing is saved until you confirm."
        : "Ask about your family's money, or say what to add to your own Daily. Nothing is saved until you confirm.";
      list.innerHTML = welcomeHtml({
        name: deps.name?.(), live: s2sEnabled() && !liveActive, aloud: voiceEnabled() && !liveActive,
        questions: syncSuggestions(), offer: offering ? offerHtml() : "", copy: emptyCopy, ...esc,
      });
      applyDataCss(list);
      paintVoiceWaveform(list, 0, false);
      paintVoiceConfirm();
      return;
    }
    list.innerHTML = messages
      .map((m) => {
        if (m.role === "assistant") {
          return `<div class="assistant-msg-row assistant-msg-row--assistant">
            ${m.draft ? "" : LOGO_FACE}<div class="assistant-msg assistant-msg--assistant${m.draft ? " assistant-msg--card" : ""}">${messageHtml(m)}</div>
          </div>`;
        }
        return `<div class="assistant-msg-row assistant-msg-row--user">
          <div class="assistant-msg assistant-msg--user">${m.html}</div>${mine()}
        </div>`;
      })
      .join("");
    if (busy && askPending) {
      list.insertAdjacentHTML(
        "beforeend",
        `<div class="assistant-msg-row assistant-msg-row--assistant is-thinking" data-assistant-thinking="1">
          ${LOGO_FACE}<div class="assistant-msg assistant-msg--assistant"><span class="assistant-thinking">Thinking</span></div>
        </div>`
      );
    }
    // In Talk mode the transcript is hidden — only the captions pane should auto-scroll.
    if (!voiceMode) list.scrollTop = list.scrollHeight;
    paintVoiceConfirm();
    void mountAssistantMermaid(list, { dark: theme() === "dark" });
  }

  function paintSuggestions() {
    const box = hostEl?.querySelector('[data-assistant-suggestions="1"]');
    if (!box) return;
    const chips = syncSuggestions();
    if (!messages.length) paintMessages();
    box.innerHTML = chips
      .map(
        (text) =>
          `<button type="button" class="assistant-suggest-chip" data-assistant-suggestion="${esc.escapeAttr(text)}">${esc.escapeHtml(text)}</button>`
      )
      .join("");
    if (chips.length && messages.length && !liveActive) box.removeAttribute("hidden");
    else box.setAttribute("hidden", "hidden");
  }

  function setLiveActive(next) {
    liveActive = Boolean(next);
    if (liveActive && voiceMode) {
      // Owner chat owns the panel — tear down voice without rebuilding the live session DOM.
      voiceMode = false;
      voiceCaptions = [];
      if (pttTeardown) {
        pttTeardown();
        pttTeardown = null;
      }
      if (s2sTeardown) {
        s2sTeardown();
        s2sTeardown = null;
      }
      const stage = hostEl?.querySelector("[data-assistant-voice-stage]");
      stage?.remove();
      const talkBtn = hostEl?.querySelector('[data-assistant-talk="1"]');
      if (talkBtn instanceof HTMLElement) {
        talkBtn.classList.remove("is-on");
        talkBtn.setAttribute("aria-pressed", "false");
        const label = talkBtn.querySelector(".assistant-widget-talk-label");
        if (label) label.textContent = "Talk";
      }
    }
    const root = hostEl?.querySelector('[data-assistant-widget="1"]');
    if (root) {
      root.classList.toggle("assistant-widget--live", liveActive);
      root.classList.toggle("assistant-widget--voice", Boolean(voiceMode));
      if (!voiceMode) root.classList.remove("assistant-widget--split");
    }
    setHeaderStatus(defaultHeaderStatus());
    paintSuggestions();
  }

  function wireExtras(panel) {
    if (liveTeardown) liveTeardown();
    if (panel && deps.escalateLive && deps.pollLive && deps.messageLive && offerLive()) {
      liveTeardown = wireLiveAgentPanel({
        panelRoot: panel,
        escapeHtml: esc.escapeHtml,
        escalate: deps.escalateLive,
        poll: deps.pollLive,
        message: deps.messageLive,
        getLocale: () => locale,
        canEscalate: true,
        onLiveChange: setLiveActive,
      });
    } else {
      liveTeardown = null;
      setLiveActive(false);
    }

    if (pttTeardown) pttTeardown();
    if (panel && deps.voiceTurn && voiceEnabled() && voiceMode) {
      pttTeardown = wireVoicePtt({
        panelRoot: panel,
        submitTurn: (turn) => deps.voiceTurn({ ...turn, pendingWrite, before: about, recent }),
        getLocale: () => locale,
        muted: () => voiceMuted,
        onMutedChange: (next) => {
          voiceMuted = Boolean(next);
          paintHeaderMute();
        },
        onStatus: setHeaderStatus,
        onUserTranscript: (text) => {
          appendUser(text);
          noteAsked(text);
          pushVoiceCaption("user", text);
          paintMessages();
          paintSuggestions();
        },
        onAssistantAnswer: (text, res) => {
          if (Array.isArray(res?.suggestions)) status = { ...status, suggestions: res.suggestions };
          appendAssistant(formatAssistantReplyHtml(text, esc.escapeHtml));
          takeWriteResult(res);
          pushVoiceCaption("assistant", text);
          paintMessages();
          paintSuggestions();
        },
        onRemaining: (rem) => {
          status = {
            ...status,
            remaining: { ...status?.remaining, ...rem },
          };
          const quotaEl = panel.querySelector('[data-assistant-ptt-quota="voice"]');
          if (quotaEl && typeof rem.voice === "number") {
            quotaEl.textContent = `${plural(rem.voice, "turn")} left`;
          }
          const headerQuota = hostEl?.querySelector('[data-assistant-quota="question"]');
          if (headerQuota && typeof rem.question === "number") {
            headerQuota.textContent = `${plural(rem.question, "question")} left`;
          }
        },
      });
    } else {
      pttTeardown = null;
    }

    if (s2sTeardown) s2sTeardown();
    if (
      panel &&
      deps.voiceS2sSession &&
      deps.voiceS2sTool &&
      deps.voiceS2sLog &&
      s2sEnabled() &&
      voiceMode
    ) {
      s2sTeardown = wireVoiceS2s({
        panelRoot: panel,
        startSession: deps.voiceS2sSession,
        updateLocale: deps.voiceS2sLocale,
        endSession: deps.voiceS2sEndSession,
        callTool: async (given) => {
          const res = await deps.voiceS2sTool({ ...given, pendingWrite, before: about, recent });
          if (Array.isArray(res?.suggestions)) status = { ...status, suggestions: res.suggestions };
          pendingWrite = typeof res?.pendingWrite === "string" ? res.pendingWrite : "";
          about = typeof res?.about === "string" ? res.about : "";
          return res;
        },
        logCaption: deps.voiceS2sLog,
        getLocale: () => locale,
        onStatus: setHeaderStatus,
        onActiveChange: (on) => {
          liveCallActive = on;
        },
        onUserTranscript: (text) => {
          appendUser(text);
          noteAsked(text);
          pushVoiceCaption("user", text);
          paintMessages();
          paintSuggestions();
        },
        // A call is a talk: it shows the words it says. The full answer, with its charts, waits in the chat.
        onDiagramCaption: (text, { guide = false } = {}) => {
          appendAssistant(formatAssistantReplyHtml(text, esc.escapeHtml));
          if (!guide) pushVoiceCaption("assistant", text);
          paintMessages();
          paintSuggestions();
        },
        onAssistantTranscript: (text) => {
          const spoken = String(text || "").trim();
          if (!spoken) return;
          const last = voiceCaptions[voiceCaptions.length - 1];
          if (last?.role === "assistant" && /```/.test(last.text)) return;
          appendAssistant(formatAssistantReplyHtml(spoken, esc.escapeHtml));
          pushVoiceCaption("assistant", spoken);
          paintMessages();
          paintSuggestions();
        },
        onDraft: (draft) => {
          appendDraft(draft);
          paintMessages();
        },
        onRemaining: (rem) => {
          status = {
            ...status,
            remaining: {
              ...status?.remaining,
              ...(typeof rem.s2sSessions === "number"
                ? { s2sSessions: rem.s2sSessions }
                : {}),
              ...(typeof rem.s2sMinutes === "number" ? { s2sMinutes: rem.s2sMinutes } : {}),
            },
          };
          const panelRoot = hostEl?.querySelector('[data-assistant-panel="1"]');
          const sessionsEl = panelRoot?.querySelector('[data-assistant-s2s-quota="sessions"]');
          if (sessionsEl && typeof rem.s2sSessions === "number") {
            sessionsEl.textContent = `${plural(rem.s2sSessions, "live call")} left`;
          }
          const minutesEl = panelRoot?.querySelector('[data-assistant-s2s-quota="minutes"]');
          if (minutesEl && typeof rem.s2sMinutes === "number") {
            minutesEl.textContent = `${rem.s2sMinutes} min`;
          }
        },
      });
    } else {
      s2sTeardown = null;
    }

    const stage = panel?.querySelector("[data-assistant-voice-stage]");
    if (stage) paintStageCaptions(stage);
  }

  function rebuildShell() {
    if (!hostEl) return;
    const flags = status?.flags || {};
    if (!flags.enableAssistant) {
      hostEl.innerHTML = "";
      hostEl.hidden = true;
      lastShellKey = "";
      return;
    }
    hostEl.hidden = false;
    if (!voiceEnabled() && voicePath === "ptt") voicePath = s2sEnabled() ? "live" : "ptt";
    if (!s2sEnabled() && voicePath === "live") voicePath = voiceEnabled() ? "ptt" : "live";
    if (!voiceEnabled() && !s2sEnabled()) voiceMode = false;

    // Rebuilding replaces the text box: carry over anything half-typed.
    const draft = hostEl.querySelector("textarea[name=message]")?.value || "";
    hostEl.innerHTML = renderAssistantWidgetShell({
      theme: theme(),
      narrow: isNarrowViewport(),
      open,
      expanded,
      locales: status?.locales,
      defaultLocale: status?.defaultLocale || locale,
      suggestions: syncSuggestions(),
      remainingQuestion: remainingQuestion(),
      lockdown: lockdownState(),
      voiceEnabled: voiceEnabled(),
      remainingVoice: remainingVoice(),
      s2sEnabled: s2sEnabled(),
      remainingS2sMinutes: remainingS2sMinutes(),
      remainingS2sSessions: remainingS2sSessions(),
      liveActive,
      voiceMode,
      voicePath,
    });

    const panel = hostEl.querySelector('[data-assistant-panel="1"]');
    const fab = hostEl.querySelector('[data-assistant-fab="1"]');
    if (panel) {
      if (open) panel.removeAttribute("hidden");
      else panel.setAttribute("hidden", "");
      applyPanelSize(panel);
    }
    if (fab) fab.setAttribute("aria-expanded", open ? "true" : "false");
    wirePanelResize(panel instanceof HTMLElement ? panel : null);

    const localeSel = hostEl.querySelector('[data-assistant-locale="1"]');
    if (localeSel && localeSel.value !== locale) localeSel.value = locale;

    const startLive = hostEl.querySelector('[data-assistant-live-start="1"]');
    if (startLive) {
      if (offerLive() && !liveActive) startLive.removeAttribute("hidden");
      else startLive.setAttribute("hidden", "");
    }

    const field = hostEl.querySelector("textarea[name=message]");
    if (field && draft) field.value = draft;
    paintSendButton();
    fitVisibleArea();

    wireExtras(panel);
    paintHeaderMute();
    lastShellKey = shellKey();
  }

  function paint({ forceShell = false } = {}) {
    if (!hostEl) return;
    const flags = status?.flags || {};
    if (!flags.enableAssistant) {
      hostEl.innerHTML = "";
      hostEl.hidden = true;
      return;
    }
    const key = shellKey();
    const shown = hostEl.querySelector('[data-assistant-widget="1"]');
    // Rebuilding the shell hangs up a live call, so a quota change must not do it.
    if (liveCallActive && shown && !forceShell) {
      paintMessages();
      paintSuggestions();
      return;
    }
    if (forceShell || key !== lastShellKey || !shown) {
      rebuildShell();
    }
    paintMessages();
    paintSuggestions();
  }

  function appendUser(text) {
    messages.push({
      role: "user",
      html: `<p>${esc.escapeHtml(text)}</p>`,
    });
  }

  function appendAssistant(html) {
    messages.push({ role: "assistant", html });
  }

  function appendDraft(draft) {
    if (!draft?.id || !draft?.checksum) return;
    messages.push({
      role: "assistant",
      html: "",
      draft,
      view: { editing: Boolean(draft.openEditor), values: {}, error: "", busy: "" },
    });
  }

  /** Cards and follow-up question from a text or push-to-talk answer. */
  function takeWriteResult(res) {
    pendingWrite = typeof res?.pendingWrite === "string" ? res.pendingWrite : "";
    about = typeof res?.about === "string" ? res.about : "";
    for (const draft of Array.isArray(res?.drafts) ? res.drafts : []) appendDraft(draft);
  }

  /** Say it in the chat, and in the captions when those are what is on screen. */
  function reportChange(text, className) {
    appendAssistant(`<p class="${className}">${esc.escapeHtml(text)}</p>`);
    if (voiceMode) pushVoiceCaption("assistant", text);
  }

  const cardMessage = (card) =>
    messages.find((m) => m.draft && m.draft.id === card?.getAttribute("data-assistant-draft-id"));

  /** From the orb, a button under it or the one beside the text box: straight into the talk, already listening. */
  function startTalking(path) {
    if (liveCallActive || liveActive) return;
    voicePath = path === "live" ? "live" : "ptt";
    voiceMode = true;
    voiceCaptions = [];
    paint({ forceShell: true });
    const button = hostEl?.querySelector(voicePath === "live" ? '[data-assistant-s2s-toggle="1"]' : '[data-assistant-ptt-mic="1"]');
    button?.focus();
    button?.click();
  }

  function closePanel() {
    if (!open) return;
    open = false;
    paint({ forceShell: true });
  }

  function togglePanel() {
    open = !open;
    paint({ forceShell: true });
    if (open) void offerUnderstanding();
  }

  /** Comes in beside what is there, so nothing being typed or read is drawn again. */
  async function offerUnderstanding() {
    if (offerAsked || !deps.understand) return;
    offerAsked = true;
    offering = await deps.understand.wanted();
    const copy = hostEl?.querySelector(".assistant-empty-copy");
    if (!offering || !copy || hostEl.querySelector("[data-assistant-understand]")) return;
    // Under the questions, so that none of them moves.
    copy.insertAdjacentHTML("beforebegin", offerHtml());
    applyDataCss(copy.parentElement);
  }

  async function sendMessage(text) {
    const message = String(text || "").trim();
    if (!message || busy || liveActive) return;
    busy = true;
    askPending = true;
    appendUser(message);
    paintSendButton();
    paintMessages();
    paintSuggestions();
    try {
      const res = await deps.ask({ message, locale, pendingWrite, before: about, recent });
      noteAsked(message);
      if (res?.answer) {
        appendAssistant(formatAssistantReplyHtml(String(res.answer), esc.escapeHtml));
      }
      if (res?.remaining && typeof res.remaining.question === "number") {
        status = { ...status, remaining: { ...status?.remaining, question: res.remaining.question } };
        const headerQuota = hostEl?.querySelector('[data-assistant-quota="question"]');
        if (headerQuota) headerQuota.textContent = `${plural(res.remaining.question, "question")} left`;
      }
      if (Array.isArray(res?.suggestions)) {
        status = { ...status, suggestions: res.suggestions };
      }
      takeWriteResult(res);
    } catch (err) {
      appendAssistant(
        `<p class="warn">${esc.escapeHtml(err?.message || "Could not reach the assistant.")}</p>`
      );
    } finally {
      busy = false;
      askPending = false;
      paintSendButton();
      paintMessages();
      paintSuggestions();
    }
  }

  function paintSendButton() {
    const btn = hostEl?.querySelector('[data-assistant-send="1"]');
    if (btn instanceof HTMLButtonElement) btn.disabled = askPending;
  }

  async function onConfirm(card) {
    if (busy || !card) return;
    const id = card.getAttribute("data-assistant-draft-id") || "";
    const checksum = card.getAttribute("data-assistant-draft-checksum") || "";
    const typedEl = card.querySelector('[data-assistant-typed-confirm="1"]');
    const typedConfirm = typedEl ? String(typedEl.value || "").trim() : undefined;
    const msg = cardMessage(card);
    busy = true;
    if (msg) {
      msg.view = { ...msg.view, busy: "Saving…", error: "" };
      paintMessages();
    }
    try {
      const res = await deps.confirmDraft({ id, checksum, typedConfirm, recent });
      if (res?.ok) {
        await deps.onLedgerUpdated?.(res);
      }
      messages = messages.filter((m) => m !== msg);
      reportChange(savedText(msg?.draft, res), "ok");
      if (Array.isArray(res?.suggestions)) {
        status = { ...status, suggestions: res.suggestions };
      }
    } catch (err) {
      const text = err?.message || "Could not confirm change.";
      if (msg) msg.view = { ...msg.view, error: `Not saved: ${text}` };
      else reportChange(text, "warn");
    } finally {
      busy = false;
      if (msg) msg.view = { ...msg.view, busy: "" };
      paintMessages();
      paintSuggestions();
    }
  }

  function savedText(draft, res) {
    const done = { txn_add: "Added", txn_edit: "Updated", txn_delete: "Deleted" }[draft?.intent?.action];
    const rows = draft?.details?.rows;
    if (done && rows) return `Saved. ${done} ${rows[0].value}, ${rows[1].value}.`;
    if (res?.download?.format === "pdf") return "Your PDF is ready. In the print window, choose Save as PDF.";
    if (res?.download) return `Downloaded ${res.download.filename}.`;
    const link = res?.invite?.link ? ` Send them this join link: ${res.invite.link}` : "";
    return [res?.summary || "Change applied.", res?.warning, link].filter(Boolean).join(" ");
  }

  function setEditing(card, editing) {
    const msg = cardMessage(card);
    if (busy || !msg) return;
    const inVoice = Boolean(card.closest('[data-assistant-voice-confirm="1"]'));
    msg.view = { editing, values: {}, error: "", busy: "" };
    paintMessages();
    const scope = hostEl?.querySelector(
      inVoice ? '[data-assistant-voice-confirm="1"]' : '[data-assistant-messages="1"]'
    );
    const again = [...(scope?.querySelectorAll("[data-assistant-confirm-card]") || [])].find(
      (el) => cardMessage(el) === msg
    );
    again?.querySelector(editing ? "[data-assistant-edit-form] input, [data-assistant-edit-form] select" : '[data-assistant-edit="1"]')?.focus();
    again?.scrollIntoView({ block: "nearest" });
  }

  /** Swap the card for one with the corrected details. Still nothing saved. */
  async function onEditSubmit(card) {
    const msg = cardMessage(card);
    if (busy || !msg || !deps.proposeDraft) return;
    busy = true;
    try {
      const res = await deps.proposeDraft({ intent: intentWithEdits(msg.draft, msg.view.values) });
      const old = msg.draft.id;
      msg.draft = res.draft;
      msg.view = { editing: false, values: {}, error: "", busy: "" };
      deps.cancelDraft({ id: old }).catch(() => {});
    } catch (err) {
      msg.view = { ...msg.view, error: err?.message || "Could not update this change." };
    } finally {
      busy = false;
      paintMessages();
    }
  }

  async function onCancel(card) {
    if (busy || !card) return;
    const id = card.getAttribute("data-assistant-draft-id") || "";
    busy = true;
    try {
      const res = await deps.cancelDraft({ id, recent });
      if (Array.isArray(res?.suggestions)) {
        status = { ...status, suggestions: res.suggestions };
      }
    } catch {
      // Gone or expired already: nothing was saved either way.
    }
    messages = messages.filter((m) => m.draft?.id !== id);
    reportChange("Cancelled. Nothing was saved.", "muted");
    busy = false;
    paintMessages();
    paintSuggestions();
  }

  function onClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    if (t.closest('[data-assistant-fab="1"]')) {
      e.preventDefault();
      togglePanel();
      return;
    }
    if (t.closest('[data-assistant-close="1"]')) {
      e.preventDefault();
      e.stopPropagation();
      closePanel();
      return;
    }
    if (t.closest('[data-assistant-chart-zoom="1"]')) {
      e.preventDefault();
      openChartLightbox(t.closest(".assistant-mermaid"));
      return;
    }
    if (t.closest('[data-assistant-chart-close="1"]') || t.matches("[data-assistant-chart-lightbox]")) {
      e.preventDefault();
      closeChartLightbox();
      return;
    }
    if (t.closest('[data-assistant-expand="1"]')) {
      e.preventDefault();
      userSizedPanel = true;
      setExpanded(!expanded);
      return;
    }
    const startBtn = t.closest("[data-assistant-start]");
    if (startBtn) {
      e.preventDefault();
      startTalking(startBtn.getAttribute("data-assistant-start"));
      return;
    }
    if (t.closest('[data-assistant-talk="1"]')) {
      e.preventDefault();
      if (liveCallActive || liveActive) return;
      voiceMode = !voiceMode;
      if (!voiceMode) voiceCaptions = [];
      paint({ forceShell: true });
      return;
    }
    if (t.closest('[data-assistant-header-mute="1"]')) {
      e.preventDefault();
      e.stopPropagation();
      toggleVoiceMute();
      return;
    }
    if (t.closest('[data-assistant-voice-back="1"]')) {
      e.preventDefault();
      if (liveCallActive) return;
      voiceMode = false;
      voiceCaptions = [];
      paint({ forceShell: true });
      return;
    }
    const pathBtn = t.closest("[data-assistant-voice-path]");
    if (pathBtn) {
      e.preventDefault();
      if (liveCallActive) return;
      const next = pathBtn.getAttribute("data-assistant-voice-path");
      if (next === "ptt" || next === "live") {
        voicePath = next;
        voiceCaptions = [];
        paint({ forceShell: true });
      }
      return;
    }
    if (t.closest("[data-assistant-understand-open], [data-assistant-understand-no]")) {
      offering = false;
      const opens = Boolean(t.closest("[data-assistant-understand-open]"));
      hostEl?.querySelector("[data-assistant-understand]")?.remove();
      if (opens) {
        closePanel();
        deps.understand.open();
      } else {
        deps.understand.dismiss();
        hostEl?.querySelector("textarea[name=message]")?.focus();
      }
      return;
    }
    if (t.closest("[data-assistant-guide]")) {
      document.dispatchEvent(new CustomEvent("barakah:guide", { detail: "assistant" }));
      return;
    }
    const chip = t.closest("[data-assistant-suggestion]");
    if (chip) {
      const text = chip.getAttribute("data-assistant-suggestion") || "";
      sendMessage(text);
      return;
    }
  }

  function onKeyDown(e) {
    if (e.key === "Escape" && hostEl?.querySelector("[data-assistant-chart-lightbox]")) {
      e.preventDefault();
      closeChartLightbox();
      return;
    }
    const stopTalking = hostEl?.querySelector("[data-assistant-stop]:not([hidden])");
    if (e.key === "Escape" && open && stopTalking) {
      e.preventDefault();
      stopTalking.click();
      return;
    }
    if (e.key === "Escape" && open) {
      e.preventDefault();
      closePanel();
      return;
    }
    const field = e.target;
    if (
      e.key === "Enter" &&
      !e.shiftKey &&
      field instanceof HTMLTextAreaElement &&
      field.closest("[data-assistant-composer], [data-assistant-live-composer]")
    ) {
      e.preventDefault();
      field.form?.requestSubmit();
    }
  }

  function onSubmit(e) {
    const form = e.target;
    if (!(form instanceof HTMLFormElement)) return;
    if (form.matches("[data-assistant-edit-form]")) {
      e.preventDefault();
      onEditSubmit(form.closest("[data-assistant-confirm-card]"));
      return;
    }
    if (!form.matches("[data-assistant-composer]")) return;
    e.preventDefault();
    const field = form.querySelector("textarea[name=message]");
    const text = field instanceof HTMLTextAreaElement ? field.value : "";
    // Keep the typed text when it cannot be sent yet.
    if (busy || liveActive || !text.trim()) return;
    if (field instanceof HTMLTextAreaElement) field.value = "";
    sendMessage(text);
  }

  function onWidgetClick(e) {
    const t = e.target;
    if (!(t instanceof Element)) return;
    const confirmBtn = t.closest('[data-assistant-confirm="1"]');
    if (confirmBtn) {
      const card = confirmBtn.closest("[data-assistant-confirm-card]");
      onConfirm(card);
      return;
    }
    const cancelBtn = t.closest('[data-assistant-cancel="1"]');
    if (cancelBtn) {
      const card = cancelBtn.closest("[data-assistant-confirm-card]");
      onCancel(card);
      return;
    }
    const editBtn = t.closest("[data-assistant-edit], [data-assistant-edit-back]");
    if (editBtn) {
      setEditing(
        editBtn.closest("[data-assistant-confirm-card]"),
        editBtn.hasAttribute("data-assistant-edit")
      );
    }
  }

  /** Remember half-made edits: new messages repaint the list. */
  function onCardInput(e) {
    const field = e.target;
    const card = field instanceof Element && field.closest("[data-assistant-edit-form]")
      ? field.closest("[data-assistant-confirm-card]")
      : null;
    const msg = cardMessage(card);
    if (msg && field.name) msg.view.values[field.name] = field.value;
  }

  function onLocaleChange(e) {
    const sel = e.target;
    if (!(sel instanceof HTMLSelectElement)) return;
    if (!sel.matches("[data-assistant-locale]")) return;
    locale = sel.value || locale;
    if (typeof s2sTeardown?.updateLocale === "function") {
      void s2sTeardown.updateLocale(locale);
    }
  }

  function onTheme() {
    paint({ forceShell: true });
  }

  function onResize() {
    const root = hostEl?.querySelector('[data-assistant-widget="1"]');
    if (!root) return;
    const narrow = isNarrowViewport();
    root.classList.toggle("assistant-widget--narrow", narrow);
    const panel = root.querySelector('[data-assistant-panel="1"]');
    if (panel instanceof HTMLElement) {
      // A dragged desktop size must not follow the panel to a phone-sized window.
      panel.style.removeProperty("width");
      panel.style.removeProperty("height");
      applyPanelSize(panel);
      wirePanelResize(panel);
    }
    fitVisibleArea();
  }

  /** The first page's colours begin behind the panel's top and run on under it, so they need its height. */
  function fitAurora() {
    const root = hostEl?.querySelector('[data-assistant-widget="1"]');
    const head = root?.querySelector(".assistant-widget-header")?.offsetHeight;
    if (head) root.style.setProperty("--head", `${head}px`);
  }

  /** On phones, cover exactly the visible area (it shrinks when the keyboard opens). */
  function fitVisibleArea() {
    fitAurora();
    const covers = open && isNarrowViewport() && Boolean(status?.flags?.enableAssistant);
    document.documentElement.classList.toggle("assistant-covers-page", covers);
    const root = hostEl?.querySelector('[data-assistant-widget="1"]');
    if (!(root instanceof HTMLElement)) return;
    const view = window.visualViewport;
    // Pinch-zoom also shrinks the visible area; leave the panel alone then.
    if (covers && view && view.scale <= 1.01) {
      root.style.setProperty("--assistant-view-height", `${Math.round(view.height)}px`);
      root.style.setProperty("--assistant-view-top", `${Math.round(view.offsetTop)}px`);
    } else {
      root.style.removeProperty("--assistant-view-height");
      root.style.removeProperty("--assistant-view-top");
    }
  }

  /**
   * @param {Element | null} panel
   */
  function applyPanelSize(panel) {
    if (!(panel instanceof HTMLElement) || isNarrowViewport()) return;
    if (panelCustomW != null) panel.style.width = `${panelCustomW}px`;
    if (panelCustomH != null) panel.style.height = `${panelCustomH}px`;
  }

  /**
   * Top-left grip: drag up/left to grow (panel is bottom-right anchored).
   * @param {HTMLElement | null} panel
   */
  function wirePanelResize(panel) {
    if (resizeTeardown) {
      resizeTeardown();
      resizeTeardown = null;
    }
    if (!(panel instanceof HTMLElement) || isNarrowViewport()) return;
    const handle = panel.querySelector('[data-assistant-resize="1"]');
    if (!(handle instanceof HTMLElement)) return;

    /** @type {{ x: number, y: number, w: number, h: number } | null} */
    let drag = null;

    function onPointerDown(e) {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const rect = panel.getBoundingClientRect();
      drag = { x: e.clientX, y: e.clientY, w: rect.width, h: rect.height };
      handle.setPointerCapture?.(e.pointerId);
      document.body.style.userSelect = "none";
    }

    function onPointerMove(e) {
      if (!drag) return;
      e.preventDefault();
      const maxW = Math.max(288, window.innerWidth - 16);
      const maxH = Math.max(352, window.innerHeight - 56);
      // Bottom-right anchored: moving left/up grows the panel.
      const nextW = Math.min(maxW, Math.max(288, drag.w + (drag.x - e.clientX)));
      const nextH = Math.min(maxH, Math.max(352, drag.h + (drag.y - e.clientY)));
      userSizedPanel = true;
      panelCustomW = Math.round(nextW);
      panelCustomH = Math.round(nextH);
      panel.style.width = `${panelCustomW}px`;
      panel.style.height = `${panelCustomH}px`;
      expanded = false;
      const root = hostEl?.querySelector('[data-assistant-widget="1"]');
      root?.classList.remove("assistant-widget--expanded");
    }

    function onPointerUp(e) {
      if (!drag) return;
      drag = null;
      try {
        handle.releasePointerCapture?.(e.pointerId);
      } catch {
        // ignore
      }
      document.body.style.userSelect = "";
      lastShellKey = shellKey();
    }

    handle.addEventListener("pointerdown", onPointerDown);
    handle.addEventListener("pointermove", onPointerMove);
    handle.addEventListener("pointerup", onPointerUp);
    handle.addEventListener("pointercancel", onPointerUp);
    resizeTeardown = () => {
      handle.removeEventListener("pointerdown", onPointerDown);
      handle.removeEventListener("pointermove", onPointerMove);
      handle.removeEventListener("pointerup", onPointerUp);
      handle.removeEventListener("pointercancel", onPointerUp);
      document.body.style.userSelect = "";
    };
  }

  document.addEventListener("click", onClick);
  hostEl.addEventListener("click", onWidgetClick);
  hostEl.addEventListener("input", onCardInput);
  document.addEventListener("keydown", onKeyDown);
  document.addEventListener("submit", onSubmit, true);
  document.addEventListener("change", onLocaleChange);
  window.addEventListener("fl-theme", onTheme);
  window.addEventListener("resize", onResize);
  window.visualViewport?.addEventListener("resize", fitVisibleArea);
  window.visualViewport?.addEventListener("scroll", fitVisibleArea);

  teardown = () => {
    if (resizeTeardown) resizeTeardown();
    document.removeEventListener("click", onClick);
    document.removeEventListener("keydown", onKeyDown);
    document.removeEventListener("submit", onSubmit, true);
    document.removeEventListener("change", onLocaleChange);
    window.removeEventListener("fl-theme", onTheme);
    window.removeEventListener("resize", onResize);
    window.visualViewport?.removeEventListener("resize", fitVisibleArea);
    window.visualViewport?.removeEventListener("scroll", fitVisibleArea);
    document.documentElement.classList.remove("assistant-covers-page");
    if (hostEl) {
      hostEl.removeEventListener("click", onWidgetClick);
    }
  };

  deps
    .getStatus()
    .then((res) => {
      status = res;
      locale = res?.defaultLocale || locale;
      if (!res?.flags?.enableAssistant) {
        unmountAssistantWidget();
        return;
      }
      paint({ forceShell: true });
    })
    .catch(() => {
      unmountAssistantWidget();
    });
}

export function unmountAssistantWidget() {
  if (s2sTeardown) {
    s2sTeardown();
    s2sTeardown = null;
  }
  if (pttTeardown) {
    pttTeardown();
    pttTeardown = null;
  }
  if (liveTeardown) {
    liveTeardown();
    liveTeardown = null;
  }
  if (teardown) {
    teardown();
    teardown = null;
  }
  const existing = document.querySelector(`[${HOST_ATTR}="1"]`);
  if (existing) existing.remove();
  hostEl = null;
}
