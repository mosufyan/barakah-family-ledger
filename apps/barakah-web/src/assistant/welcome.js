/** What the assistant shows before the first question: a greeting, the orb to talk to, and a coloured tile for each idea. */
import { icon } from "../daily/icons.js";
import { assistantIcons } from "./icons.js";
import { VOICE_NOTE } from "./voiceNote.js";
import { orbHtml } from "./voiceStage.js";

/** The iPhone app's colours, in its order. Every pair keeps white words at 4.5:1 or better, also at its lightest point. */
export const TILES = [["#C2452D", "#8E2A4E"], ["#1F6FB2", "#2A3F96"], ["#0E7C66", "#0B5566"], ["#7B4BC4", "#4E2C93"], ["#A5620B", "#8A3A1C"], ["#B23A78", "#6E2A82"]];

/** What a question is about, and its picture. */
const TOPICS = [
  [/budget/i, "target"], [/daily/i, "chart.bar.fill"], [/zakat/i, "moon.stars.fill"], [/categor|spend/i, "chart.pie.fill"],
  [/invest/i, "chart.line.uptrend.xyaxis"], [/income|earn|sav(?:e|ing)/i, "banknote.fill"],
  [/rate|usd|inr/i, "arrow.left.arrow.right"], [/who|member|access/i, "person"],
];

/** A picture by what each question is about, and the next colour, so that no two side by side are the same. @param {string[]} questions */
export const tileLooks = (questions) => questions.map((text, at) => ({
  picture: (TOPICS.find(([about]) => about.test(text)) || [null, "calendar"])[1],
  colours: TILES[at % TILES.length],
}));

const pictureHtml = (name) => (name === "target" ? assistantIcons.target({ size: 24 }) : icon(name));

/** "Good evening, Maryam", by the clock on this device. Someone with no name saved is greeted without one. */
export function greeting(name, hour = new Date().getHours()) {
  const first = String(name || "").trim().split(/\s+/)[0];
  const time = hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening";
  return first && !first.includes("@") ? `${time}, ${first}` : time;
}

/**
 * @param {{ name?: string, live?: boolean, aloud?: boolean, questions: string[], offer?: string, copy: string, escapeHtml: (s: string) => string, escapeAttr: (s: string) => string }} o
 */
export function welcomeHtml({ name, live, aloud, questions, offer = "", copy, escapeHtml, escapeAttr }) {
  const start = live ? "live" : aloud ? "ptt" : "";
  const looks = tileLooks(questions);
  const pill = (path, words, picture) => `<button type="button" class="assistant-pill" data-assistant-start="${path}">${assistantIcons[picture]({ size: 18, className: "assistant-icon" })}<span>${words}</span></button>`;
  return `<div class="assistant-empty">
    <div class="assistant-hero">
      <h2 class="assistant-hero-hello">${escapeHtml(greeting(name))}</h2>
      <p class="assistant-empty-title">What would you like to know?</p>
      ${start ? `<button type="button" class="assistant-orb-button" data-assistant-start="${start}" aria-label="${live ? "Talk live with the assistant" : "Ask the assistant aloud"}">${orbHtml()}</button>` : `<div class="assistant-orb-button">${orbHtml()}</div>`}
      ${start ? `<div class="assistant-pills">${live ? pill("live", "Talk live", "waveform") : ""}${aloud ? pill("ptt", "Ask aloud", "mic") : ""}</div>
      <p class="assistant-voice-note">${VOICE_NOTE}</p>` : ""}
    </div>
    <div class="assistant-empty-rest">
      ${questions.length ? `<div class="assistant-ideas">${questions.map((text, at) => {
        const [from, to] = looks[at].colours;
        return `<button type="button" data-assistant-suggestion="${escapeAttr(text)}" data-css="--from:${from};--to:${to}"><i>${pictureHtml(looks[at].picture)}</i><span>${escapeHtml(text)}</span><b aria-hidden="true">${pictureHtml(looks[at].picture)}</b></button>`;
      }).join("")}</div>` : ""}
      ${offer}
      <p class="assistant-empty-copy">${copy}</p>
      <button type="button" class="ghost assistant-guide" data-assistant-guide>Watch how it works</button>
    </div>
  </div>`;
}
