/**
 * What Barakah does, shown before anyone signs in. The home page has six tiles; "How it works" has a
 * coloured band for each, with every feature's steps beside one iPhone playing the real clip of it.
 * Every clip and picture is the real iPhone app with a made-up household, so the page can never show
 * something the app lacks.
 */
import "./landingFeatures.css";
import { escapeHtml as e } from "./escapeHtml.js";
import { icon } from "./daily/icons.js";
import { phoneClip, phoneShot } from "./guide/ui.js";
import { CLIP_LIST } from "./clipList.js";
import { guidesFor } from "./guides.js";
import { changesOn } from "./assistant/changes.js";

/** Each part of the page: its name, its picture, one line on why, and the features in it (a short name for the chip, and the guide that shows it). */
export const PARTS = [
  { id: "track", icon: "basket.fill", name: "Track", line: "Every day's money, in seconds.", features: [
    ["Add a transaction", "daily-add"], ["Bills that add themselves", "daily-repeat"], ["Your month at a glance", "daily-overview"],
    ["What is left to spend", "daily-budget"], ["Every account", "daily-wallets"], ["What investments gained", "daily-invest"], ["Receipts", "receipts"], ["Bring in a file", "daily-import"], ["Take a copy", "daily-export"],
  ] },
  { id: "family", icon: "house.fill", name: "Family", line: "Every home and country, added up for you.", features: [
    ["The year at a glance", "dashboard"], ["Find any transaction", "find-entry"], ["Investments", "year-invest"], ["Exchange rates", "exchange-rate"],
    ["Reports", "reports"], ["A new year", "years"],
  ] },
  { id: "give", icon: "moon.stars.fill", name: "Give", line: "Zakat and giving, worked out with you.", features: [
    ["Your zakat", "zakat"], ["What you own", "zakat-assets"], ["Gold and silver prices", "gold"], ["Your scholar's rules", "zakat-rules"], ["Freeze a finished year", "zakat-freeze"], ["Giving goals", "giving-goal"],
  ] },
  { id: "ask", icon: "hands.sparkles.fill", name: "Ask", line: "Ask in your own words, or just say it.", features: [
    ["Ask a question", "ask"], ...(changesOn() ? [["About your Daily", "assistant-daily"], ["Make a change", "assistant-ledger"]] : []), ["Talk aloud", "talk"],
  ] },
  { id: "share", icon: "person.2.fill", name: "Share", line: "Each person sees what they should.", features: [
    ["Owner, Editor, Viewer", "roles"], ["Invite someone", "invite"], ["Send a file privately", "secure-share"], ["On your Home Screen", "widgets"],
  ] },
  { id: "protect", icon: "lock.fill", name: "Protect", line: "Private by design, and yours to recover.", features: [
    ["Authenticator sign-in", "two-step"], ["Sign in with a passkey", "passkeys"], ["If you lose access", "recovery"], ["Backups", "backup"], ["Alerts", "alerts"], ["Your devices", "devices"],
  ] },
];

/** Only what the code does. Each line is checked against lib/vault.js, lib/auth.js, api/activity.js and the Admin console rules. */
const SAFE = [
  ["What your family stores", "Family, Daily, receipts, chats and photos are encrypted before they are stored. Each record has its own AES-256 key, sealed with ML-KEM-1024, a post-quantum standard. Some things are not, such as household names, roles and dates."],
  ["Signing in", "Your password. The household's owner also needs a code from an authenticator app; everyone else can turn that on. Backup codes let you in if you lose it. Or add a passkey, and use your face, fingerprint or screen lock instead of both."],
  ["Your Daily", "Private to you. Nobody else in the family sees it unless you share it, the owner included."],
  ["The recovery key", "The household's owner makes it and keeps it. It opens the data if the server ever loses its own key. Without one, a lost key would mean lost data."],
  ["Whoever runs the service", "Their console shows how the app is doing, and a household's yearly totals only while its owner allows it. That is a rule in the app: the server holds the key, so whoever controls the server could open the data."],
  ["Who did what", "Activity lists the latest changes to Family, with who made them and when, and 90 days of sign-ins and sharing. What you do in a private Daily is not listed."],
];

const ASKED = [
  ["Can we use more than one country?", "Yes, up to 12. Each keeps its own money. When Family adds them up it uses the rates you set for the year. Daily uses today's rate, and a finished month its own average."],
  ["Who can see my Daily?", "Only you, until you share it. You choose the people, or everyone in your household, and whether they can view it or also edit. Viewers can only view. You can keep wallets private, and stop at any time."],
  ["How do we get in?", "Your household's owner invites you by email. To start a new household, ask for access here. The person who runs Barakah decides, and sends you a private link."],
  ["What can the assistant do?", changesOn() ? "It answers from the numbers your role can already see. Before it changes anything it shows you exactly what, and you confirm. The household's owner chooses what each role may do with it." : "It answers questions from the numbers your role can already see, with totals and charts, and helps you plan. It doesn't add or change anything. The household's owner chooses who may use it."],
  ["What if I forget my password?", "Ask for a reset link by email. If you lose your authenticator, a backup code signs you in. A passkey you added works without either."],
  ["Can I take my data out?", "Yes. Everyone in the household can save reports as PDF or Excel, and their own Daily as a spreadsheet. The owner and Editors can also save a full backup file."],
];

const guides = (app) => new Map(guidesFor(app, "owner").map((g) => [g.id, g]));

/** Clips recorded under other names than their guide. */
const NAMED = { "daily-add": "add-transaction", "daily-budget": "budget", widgets: "home-screen-widget" };
/** The real clip of a feature in one app, if one was recorded; otherwise its real picture is shown. */
export const clipFor = (app, id) => { const name = NAMED[id] ?? id; return CLIP_LIST[app]?.includes(name) ? name : null; };
/** One iPhone: the real clip of a feature if one was recorded, otherwise the real picture of where it lives. */
const phoneHtml = (id, place, name) => clipFor("ios", id) ? phoneClip(clipFor("ios", id), name) : phoneShot(place, name);

/** Words on the left, one iPhone on the right. On a narrow screen: the name, the phone, then the steps. */
function panelHtml(guide, place) {
  const clip = clipFor("ios", guide.id);
  return `<div class="h-words"><h3>${e(guide.title)}</h3><p>${e(guide.about)}</p></div>
    <div class="h-show">${phoneHtml(guide.id, place, guide.title)}${clip ? `<p class="h-play"><button type="button" data-h-pause aria-pressed="false">Pause</button></p>` : ""}</div>
    <ol class="h-steps" role="list">${guide.steps.map((s) => `<li><span>${e(s.words)}</span></li>`).join("")}</ol>`;
}

/** What each feature says: the iPhone's own steps, or the website's when the iPhone has no guide for it. */
function features() {
  const web = guides("web"), phone = guides("ios");
  const pick = (id) => ({ guide: phone.get(id) ?? web.get(id), place: phone.get(id)?.open ?? "daily" });
  return { pick, parts: PARTS.map((part) => ({ ...part, features: part.features.filter(([, id]) => phone.has(id) || web.has(id)) })).filter((part) => part.features.length) };
}

/** The address of the page that shows every feature, and of one part of it. */
export const HOW = "/how-it-works";

/** The home page: six parts of Barakah as tiles, each opening its part of "How it works". No clips here. */
export function tilesHtml() {
  return `
    <section class="lp-section h-home">
      <nav class="h-tiles" aria-label="What Barakah does">
        ${PARTS.map((p) => `<a class="h-tile is-${p.id}" href="${HOW}#${p.id}" data-lp-how="${p.id}"><span class="d-badge is-large">${icon(p.icon)}</span><strong>${p.name}</strong><span>${p.line}</span></a>`).join("")}
      </nav>
      <p class="h-more"><a class="h-main" href="${HOW}" data-lp-how="">See how it works</a></p>
    </section>`;
}

/** "How it works": every feature, one coloured band for each part, with the real iPhone clip beside its steps. */
export function howHtml() {
  const { parts, pick } = features();
  return `
    <section class="lp-section h-top">
      <h1 class="h-title">How it works</h1>
      <p class="h-lede">Real clips and pictures of the iPhone app, with a made-up family. Everything here also works on the website.</p>
      <nav class="h-jump" aria-label="On this page">
        ${parts.map((p) => `<a class="is-${p.id}" href="#${p.id}"><i aria-hidden="true"></i>${p.name}</a>`).join("")}<a href="#protected">How it is protected</a><a href="#questions">Questions</a>
      </nav>
    </section>
    ${parts.map((part) => { const first = pick(part.features[0][1]); return `
    <section class="h-band is-${part.id}" id="${part.id}" data-h-band aria-labelledby="h-name-${part.id}">
      <div class="h-in">
        <h2 id="h-name-${part.id}">${part.name}</h2>
        <p class="h-line">${part.line}</p>
        <div class="h-chips" role="tablist" aria-label="${part.name}">
          ${part.features.map(([name, id], i) => `<button type="button" role="tab" id="h-tab-${id}" aria-selected="${i === 0}" aria-controls="h-panel-${part.id}" tabindex="${i === 0 ? 0 : -1}" data-h-tab="${id}">${e(name)}</button>`).join("")}
        </div>
        <div class="h-panel" role="tabpanel" id="h-panel-${part.id}" aria-labelledby="h-tab-${part.features[0][1]}" tabindex="0">${panelHtml(first.guide, first.place)}</div>
      </div>
    </section>`; }).join("")}
    <section class="lp-section h-plain" id="protected">
      <h2 class="lp-h2">How it is protected</h2>
      <p class="h-lede">Plain facts about what is sealed, and who can open it.</p>
      <dl class="h-safe d-panel">${SAFE.map(([what, how]) => `<div><dt>${what}</dt><dd>${how}</dd></div>`).join("")}</dl>
    </section>
    <section class="lp-section h-plain" id="questions">
      <h2 class="lp-h2">Questions</h2>
      <div class="h-asked">${ASKED.map(([q, a]) => `<details class="d-panel"><summary>${q}</summary><p>${a}</p></details>`).join("")}</div>
      <div class="lp-hero-cta h-cta"><button type="button" class="w-main" data-lp="login">Sign in</button><button type="button" class="w-second" data-lp="request">Request access</button></div>
    </section>`;
}

/** Brings a part of "How it works" into view: the one named after # in the address, or one just chosen. */
export function showPart(id = location.hash.slice(1)) {
  const part = /^[a-z]+$/.test(id) ? document.getElementById(id) : null;
  if (part?.closest(".lp")) part.scrollIntoView({ block: "start", behavior: "auto" });
}

let stop = () => {};

/** Brings "How it works" to life: chips change a band's words and clip, and clips play only while seen. Safe to call after every redraw. */
export function mountFeatures(root) {
  stop();
  if (!root.querySelector("[data-h-band]")) return;
  const { pick } = features();
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  // What the visitor last chose with the button wins, for the whole band: "1" stopped, "0" playing, unset means the default.
  const wanted = (band) => band.dataset.paused === "0" || (!calm && band.dataset.paused !== "1");
  const label = (band) => band.querySelectorAll("[data-h-pause]").forEach((button) => { button.textContent = wanted(band) ? "Pause" : "Play"; button.setAttribute("aria-pressed", String(!wanted(band))); });
  // Real clips play only while they are on screen, and never by themselves when motion is turned down.
  // The phones on screen now. Play, pressed while a clip is out of sight, starts it only when it shows again.
  const onScreen = new WeakSet();
  const watch = new IntersectionObserver((seen) => {
    for (const entry of seen) {
      // Safari and Firefox call a part "intersecting" as soon as one pixel shows: go by how much really shows.
      const shows = entry.isIntersecting && entry.intersectionRatio >= 0.35;
      if (shows) onScreen.add(entry.target);
      else onScreen.delete(entry.target);
      for (const clip of entry.target.querySelectorAll("video[data-clip]")) {
        if (shows && wanted(entry.target.closest("[data-h-band]"))) clip.play().catch(() => {});
        else clip.pause();
      }
    }
  }, { threshold: [0, 0.35] });
  const clips = () => { watch.disconnect(); root.querySelectorAll(".h-show").forEach((show) => { if (show.querySelector("video[data-clip]")) watch.observe(show); }); };
  const pause = (button) => {
    const band = button.closest("[data-h-band]");
    // Go by what the visitor chose, not by whether a clip happens to be running: scrolling can stop one for a moment.
    const playing = wanted(band);
    band.dataset.paused = playing ? "1" : "0";
    for (const clip of band.querySelectorAll("video[data-clip]")) { if (playing) clip.pause(); else if (onScreen.has(clip.closest(".h-show"))) clip.play().catch(() => {}); }
    label(band);
  };
  const choose = (tab, focus = false) => {
    const band = tab.closest("[data-h-band]");
    band.querySelectorAll("[data-h-tab]").forEach((t) => { t.setAttribute("aria-selected", String(t === tab)); t.tabIndex = t === tab ? 0 : -1; });
    const panel = band.querySelector(".h-panel"), { guide, place } = pick(tab.dataset.hTab);
    panel.setAttribute("aria-labelledby", tab.id);
    panel.innerHTML = panelHtml(guide, place);
    label(band);
    clips();
    if (focus) tab.focus();
  };
  const click = (event) => {
    const tab = event.target.closest("[data-h-tab]"), button = event.target.closest("[data-h-pause]");
    if (tab) choose(tab);
    if (button) pause(button);
  };
  const key = (event) => {
    const tab = event.target.closest?.("[data-h-tab]");
    if (!tab || !["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...tab.parentElement.querySelectorAll("[role=tab]")], i = tabs.indexOf(tab);
    choose(tabs[event.key === "Home" ? 0 : event.key === "End" ? tabs.length - 1 : (i + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length], true);
  };
  root.addEventListener("click", click);
  root.addEventListener("keydown", key);
  root.querySelectorAll("[data-h-band]").forEach(label);
  clips();
  stop = () => {
    watch.disconnect();
    root.removeEventListener("click", click);
    root.removeEventListener("keydown", key);
    stop = () => {};
  };
}
