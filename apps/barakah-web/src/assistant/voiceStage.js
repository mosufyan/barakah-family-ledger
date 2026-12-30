/**
 * Portfolio-parity voice stage: replaces the text transcript while Talk mode is on.
 * Path chips (PTT / Live), waveform, captions, large mic/call control, back to text.
 */

import { assistantIcons } from "./icons.js";
import { plural } from "../words.js";

/**
 * @param {{
 *   voicePath?: "ptt" | "live",
 *   pttAvailable?: boolean,
 *   liveAvailable?: boolean,
 *   remainingVoice?: number | null,
 *   remainingS2sMinutes?: number | null,
 *   remainingS2sSessions?: number | null,
 * }} [params]
 */
export function renderVoiceStage({
  voicePath = "ptt",
  pttAvailable = false,
  liveAvailable = false,
  remainingVoice = null,
  remainingS2sMinutes = null,
  remainingS2sSessions = null,
} = {}) {
  const path = voicePath === "live" && liveAvailable ? "live" : pttAvailable ? "ptt" : "live";
  const both = pttAvailable && liveAvailable;
  const pathChips = both
    ? `<div class="assistant-voice-paths" role="group" aria-label="Voice mode">
  <button type="button" class="assistant-voice-path${path === "ptt" ? " is-selected" : ""}" data-assistant-voice-path="ptt" aria-pressed="${path === "ptt" ? "true" : "false"}">
    ${assistantIcons.mic({ size: 12, className: "assistant-icon" })}
    <span>Push-to-talk</span>
  </button>
  <button type="button" class="assistant-voice-path${path === "live" ? " is-selected" : ""}" data-assistant-voice-path="live" aria-pressed="${path === "live" ? "true" : "false"}">
    ${assistantIcons.headphones({ size: 12, className: "assistant-icon" })}
    <span>Live call</span>
  </button>
</div>`
    : "";

  const pttQuota =
    remainingVoice == null
      ? ""
      : `<span class="assistant-voice-quota muted" data-assistant-ptt-quota="voice">${plural(remainingVoice, "turn")} left</span>`;
  const liveMeta = [];
  if (typeof remainingS2sSessions === "number") {
    liveMeta.push(
      `<span class="assistant-voice-quota muted" data-assistant-s2s-quota="sessions">${plural(remainingS2sSessions, "live call")} left</span>`
    );
  }
  if (typeof remainingS2sMinutes === "number") {
    liveMeta.push(
      `<span class="assistant-voice-quota muted" data-assistant-s2s-quota="minutes">${remainingS2sMinutes} min</span>`
    );
  }

  const pttControls = `<div class="assistant-voice-controls" data-assistant-ptt="1"${path === "ptt" ? "" : " hidden"}>
  <div class="assistant-voice-control-row">
    <button type="button" class="assistant-voice-side-btn" data-assistant-ptt-mute="1" aria-label="Mute voice replies" title="Mute replies">
      ${assistantIcons.volume({ size: 16, className: "assistant-icon" })}
    </button>
    <button type="button" class="assistant-voice-orb" data-assistant-ptt-mic="1" aria-label="Hold to talk" title="Hold to talk">
      ${assistantIcons.mic({ size: 26, className: "assistant-icon" })}
    </button>
    <button type="button" class="assistant-voice-side-btn assistant-voice-side-btn--danger" data-assistant-ptt-interrupt="1" hidden aria-label="Stop assistant and interrupt" title="Interrupt">
      ${assistantIcons.x({ size: 16, className: "assistant-icon" })}
    </button>
  </div>
  <p class="assistant-voice-hint muted" data-assistant-ptt-hint="1" hidden>Hold mic to cut in · or tap ✕ to stop</p>
  ${pttQuota}
  <p class="assistant-ptt-status muted" data-assistant-ptt-status="1" hidden></p>
</div>`;

  const liveControls = `<div class="assistant-voice-controls" data-assistant-s2s="1"${path === "live" ? "" : " hidden"}>
  <button type="button" class="assistant-voice-orb" data-assistant-s2s-toggle="1" aria-label="Start live call" data-live-active="0">
    ${assistantIcons.headphones({ size: 26, className: "assistant-icon" })}
  </button>
  <div class="assistant-s2s-meta">${liveMeta.join("")}</div>
  <p class="assistant-s2s-status muted" data-assistant-s2s-status="1" hidden></p>
</div>`;

  return `<div class="assistant-voice-stage" data-assistant-voice-stage="1" data-voice-path="${path}">
  <div class="assistant-voice-stage-top">
    ${pathChips}
    <p class="assistant-voice-status muted" data-assistant-voice-status="1">${
      path === "live"
        ? "Start a live speech-to-speech call"
        : "Hold the mic, ask a question, then release"
    }</p>
    <canvas class="assistant-waveform" data-assistant-waveform="1" aria-hidden="true"></canvas>
  </div>
  <div class="assistant-voice-confirm" data-assistant-voice-confirm="1" hidden></div>
  <div class="assistant-voice-captions" data-assistant-voice-captions="1">
    <p class="assistant-voice-captions-empty muted">Captions appear here while you talk.</p>
  </div>
  <aside class="assistant-voice-chart-pane" data-assistant-voice-chart-pane="1" aria-label="Latest chart" hidden>
    <p class="assistant-voice-chart-pane-head">📊 Latest chart</p>
    <div class="assistant-voice-chart-pane-body" data-assistant-voice-chart-body="1"></div>
  </aside>
  <div class="assistant-voice-stage-bottom">
    ${pttControls}
    ${liveControls}
    <button type="button" class="assistant-voice-back" data-assistant-voice-back="1">Back to text chat</button>
  </div>
</div>`;
}

/** Each ribbon, as on the iPhone: its two colours, how many humps, how fast it runs, how tall it is, and how thick. */
const RIBBONS = [
  ["#7BE3C6", "#4FA8F0", 1.6, 1.5, 1, 3], ["#FFDC86", "#FF8E75", 2.1, -1.9, 0.78, 2.4],
  ["#B49BFF", "#FF8FC4", 2.7, 2.4, 0.6, 2], ["#9AF0CF", "#FFDC86", 3.4, -2.9, 0.4, 1.5],
];
const heard = new WeakMap();

/** How far a ribbon is from the middle at `at` (0 to 1): still at both ends, tallest in between. */
export function ribbonAt([, , humps, speed, tall], at, time, reach) {
  return Math.sin(at * humps * 2 * Math.PI + time * speed) * reach * tall * Math.sin(at * Math.PI) ** 1.5;
}

function drawWaves(canvas, time, level) {
  const { clientWidth: wide, clientHeight: high } = canvas;
  const pen = wide && high ? canvas.getContext("2d") : null;
  if (!pen) return;
  const sharp = Math.min(3, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(wide * sharp) || canvas.height !== Math.round(high * sharp)) {
    canvas.width = Math.round(wide * sharp);
    canvas.height = Math.round(high * sharp);
  }
  pen.setTransform(sharp, 0, 0, sharp, 0, 0);
  pen.clearRect(0, 0, wide, high);
  pen.lineCap = "round";
  // They breathe when it is quiet and swell with the voice.
  const reach = high * (0.16 + 0.025 * (Math.sin(time * 1.8) + 1) + 0.27 * level);
  for (const ribbon of RIBBONS) {
    const [from, to] = ribbon;
    const paint = pen.createLinearGradient(0, 0, wide, 0);
    paint.addColorStop(0, `${from}00`);
    paint.addColorStop(0.33, from);
    paint.addColorStop(0.67, to);
    paint.addColorStop(1, `${to}00`);
    pen.strokeStyle = paint;
    pen.lineWidth = ribbon[5] * Math.min(3, Math.max(1, high / 50));
    pen.beginPath();
    for (let step = 0; step <= 80; step += 1) pen.lineTo((step / 80) * wide, high / 2 + ribbonAt(ribbon, step / 80, time, reach));
    pen.stroke();
  }
}

/**
 * The waves of a talk. They run by themselves from the first call until their canvas leaves the page.
 * @param {ParentNode} root
 * @param {number} level 0..1
 * @param {boolean} active
 */
export function paintVoiceWaveform(root, level, active) {
  const canvas = root.querySelector("[data-assistant-waveform]");
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const wanted = active ? Math.max(0, Math.min(1, Number(level) || 0)) : 0;
  const running = heard.get(canvas);
  if (running) { running.wanted = wanted; return; }
  const now = { wanted, shown: 0 };
  heard.set(canvas, now);
  const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const frame = (ms) => {
    if (!canvas.isConnected) { heard.delete(canvas); return; }
    now.shown += (now.wanted - now.shown) * 0.18;
    drawWaves(canvas, calm ? 0 : ms / 1000, now.shown);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

/**
 * Pin ONLY the captions scroller to the newest line (PTT + live S2S).
 * Use element scrollTop only — never scroll ancestor panels or the page.
 * @param {HTMLElement} box
 */
export function scrollVoiceCaptionsToLatest(box) {
  if (!(box instanceof HTMLElement)) return;
  // Direct scrollTop keeps the motion inside [data-assistant-voice-captions].
  const captions = box.querySelectorAll(".assistant-voice-caption");
  const last = captions[captions.length - 1];
  // A tall answer (a chart, a long list) reads from its top, with the question just above it.
  if (last instanceof HTMLElement && last.offsetHeight > box.clientHeight * 0.6) {
    const prev = last.previousElementSibling;
    const anchor = prev instanceof HTMLElement && prev.classList.contains("assistant-voice-caption--user") ? prev : last;
    const top = anchor.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTop = Math.max(0, top - 4);
    return;
  }
  box.scrollTop = box.scrollHeight;
}

/**
 * @param {ParentNode} root
 * @param {{ role: "user" | "assistant", text: string }[]} captions
 * @param {{
 *   formatReply?: (raw: string, escapeHtml: (s: string) => string) => string,
 *   afterPaint?: (box: HTMLElement) => void,
 *   faces?: { user: string, assistant: string }, who is speaking, as ready HTML
 * }} [opts]
 */
export function paintVoiceCaptions(root, captions, opts = {}) {
  const box = root.querySelector("[data-assistant-voice-captions]");
  if (!(box instanceof HTMLElement)) return;
  const list = Array.isArray(captions) ? captions.slice(-12) : [];
  if (root instanceof HTMLElement && root.classList) root.classList.toggle("has-captions", list.length > 0);
  if (!list.length) {
    box.innerHTML = `<p class="assistant-voice-captions-empty muted">Captions appear here while you talk.</p>`;
    return;
  }
  const formatReply =
    typeof opts.formatReply === "function"
      ? opts.formatReply
      : (raw, esc) => `<p>${esc(raw)}</p>`;
  box.innerHTML = list
    .map((c) => {
      const role = c.role === "user" ? "user" : "assistant";
      const body =
        role === "assistant"
          ? formatReply(c.text, escapeHtml)
          : `<p>${escapeHtml(c.text)}</p>`;
      return `<div class="assistant-voice-caption assistant-voice-caption--${role}">${opts.faces?.[role] || ""}<div class="assistant-voice-words">${body}</div></div>`;
    })
    .join("");
  // Layout may not have applied yet after innerHTML — pin on the next frames.
  scrollVoiceCaptionsToLatest(box);
  requestAnimationFrame(() => {
    scrollVoiceCaptionsToLatest(box);
    requestAnimationFrame(() => scrollVoiceCaptionsToLatest(box));
  });
  if (typeof opts.afterPaint === "function") opts.afterPaint(box);
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * On wide screens the newest chart sits in a pane beside the captions, so a call never
 * has to scroll to see it. Its caption keeps a short pointer instead.
 * @param {HTMLElement} stage
 * @param {boolean} wide
 * @returns {boolean} whether a chart is docked
 */
export function dockLatestVoiceChart(stage, wide) {
  const pane = stage.querySelector("[data-assistant-voice-chart-pane]");
  const body = stage.querySelector("[data-assistant-voice-chart-body]");
  const box = stage.querySelector("[data-assistant-voice-captions]");
  if (!(pane instanceof HTMLElement) || !(body instanceof HTMLElement) || !box) return false;
  const replies = [...box.querySelectorAll(".assistant-voice-caption--assistant")].reverse();
  /** @type {Element | null} */
  let chart = null;
  for (const reply of wide ? replies : []) {
    if (reply.querySelector(".assistant-voice-chart-ref")) return true;
    chart = reply.querySelector(".assistant-mermaid[data-mermaid-ready]");
    if (chart) break;
  }
  if (!(chart instanceof HTMLElement)) {
    pane.hidden = true;
    body.replaceChildren();
    stage.classList.remove("has-chart-pane");
    return false;
  }
  const pointer = document.createElement("p");
  pointer.className = "assistant-voice-chart-ref";
  pointer.textContent = "📊 Chart shown on the right";
  chart.replaceWith(pointer);
  body.replaceChildren(chart);
  pane.hidden = false;
  stage.classList.add("has-chart-pane");
  return true;
}
