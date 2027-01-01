/** "How to use Barakah": the list of guides, and the window that plays one. */
import "./guide.css";
import { icon } from "../daily/icons.js";
import { applyDataCss } from "../domCss.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { openDialog } from "../formSteps.js";
import { findGuides, guidesFor } from "../guides.js";

const badge = (name, color, size = "") => `<span class="d-badge ${size}" data-css="--tint:${color}">${icon(name)}</span>`;

/** One picture, drawn from its blocks. It only repeats the step's words, so screen readers skip it. */
export function sceneHtml(scene) {
  const DRAW = {
    top: (b) => `<div class="g-top" data-css="--page:${b.color}"><small>${e(b.title)}</small>${b.value ? `<strong>${e(b.value)}</strong>` : ""}${b.note ? `<small>${e(b.note)}</small>` : ""}</div>`,
    row: (b) => `<div class="g-row">${badge(b.icon, b.color, "is-small")}<span>${e(b.title)}</span><b>${e(b.value)}</b></div>`,
    field: (b) => `<div class="g-field"><small>${e(b.title)}</small><span>${e(b.value)}</span></div>`,
    pick: (b) => `<div class="g-pick">${b.items.map((x, i) => `<span class="${i === b.on ? "is-on" : ""}">${e(x)}</span>`).join("")}</div>`,
    button: (b) => `<div class="g-button" data-css="--page:${b.color}">${e(b.title)}</div>`,
    me: (b) => `<div class="g-said is-me">${e(b.title)}</div>`,
    it: (b) => `<div class="g-said">${e(b.title)}</div>`,
    ring: (b) => `<div class="g-ring"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.500" /><circle cx="18" cy="18" r="15.500" pathLength="100" stroke="${b.color}" stroke-dasharray="${b.percent} 100" /></svg><strong>${b.percent}%</strong><small>${e(b.title)}</small></div>`,
    bars: (b) => `<div class="g-bars" data-css="--page:${b.color}">${b.values.map((v) => `<i data-css="height:${v * 10}%"></i>`).join("")}</div>`,
    switch: (b) => `<div class="g-row"><span>${e(b.title)}</span><i class="g-switch ${b.on ? "is-on" : ""}"></i></div>`,
    code: (b) => `<div class="g-code">${e(b.title)}</div>`,
    done: (b) => `<div class="g-done">${icon("check")}<span>${e(b.title)}</span></div>`,
    ask: (b) => `<div class="g-ask" data-css="--page:${b.color}"><small>${e(b.title)}</small><strong>${e(b.value)}</strong></div>`,
  };
  return scene.map((b, i) => `<div class="g-block ${b.tap ? "is-tap" : ""}" data-css="--n:${i}">${DRAW[b.kind](b)}</div>`).join("");
}

/** The website's own top menu, drawn in the demo, with the guide's section lit. */
const NAV = ["Daily", "Budget", "Wallets", "Family", "Zakat", "Tools", "Activity", "Settings"];
export function sectionOf(place = "") {
  if (place.startsWith("daily/budget")) return "Budget";
  if (place.startsWith("daily/wallets")) return "Wallets";
  if (place.startsWith("daily")) return "Daily";
  if (/^(dashboard|transactions|year)/.test(place)) return "Family";
  if (place.startsWith("zakat")) return "Zakat";
  if (place.startsWith("tools")) return "Tools";
  if (place.startsWith("activity")) return "Activity";
  if (/^(settings|owner)/.test(place)) return "Settings";
  return "";
}
/** A browser window showing the website, so the demo looks like what you will click, not like the iPhone. */
export function browserHtml(place) {
  const here = sectionOf(place);
  return `<div class="g-browser" aria-hidden="true"><div class="g-chrome"><i></i><i></i><i></i><span>barakah.mohammedsufyan.com</span></div>
    <div class="g-nav"><b>Barakah</b>${NAV.map((n) => `<span class="${n === here ? "is-on" : ""}">${n}</span>`).join("")}</div><div class="g-screen"></div></div>`;
}

/** A real picture of a place, taken from the app itself with a made-up household (scripts/capture-web-screens.mjs, and capture-screens.sh for the iPhone). */
export const screenOf = (app, place) => `/screens/${app}/${String(place).replaceAll("/", "-")}.jpg`;
/** The iPhone app's real screen, in a frame with the proportions of an iPhone 18 Pro. */
export const phoneShot = (place, name = "") => `<div class="r-phone"><img src="${screenOf("ios", place)}" alt="${e(name ? `${name} in the iPhone app` : "The iPhone app")}" width="402" height="874" loading="lazy" decoding="async" /></div>`;
const pageLook = () => (document.documentElement.dataset.theme === "dark" ? "dark" : "light");
/** The website's real page, in a browser window as tall as the iPhone beside it. */
export const browserShot = (place, name = "", look = "light") => `<div class="r-browser"><div class="g-chrome" aria-hidden="true"><i></i><i></i><i></i><span>barakah.mohammedsufyan.com</span></div><img src="${screenOf("web", look === "dark" ? `${place}-dark` : place)}" alt="${e(name ? `${name} on the website` : "The website")}" width="1180" height="874" loading="lazy" decoding="async" /></div>`;

/** Where a real clip of one app is kept, and the picture shown before it plays. */
export const clipOf = (app, clip) => `/clips/${app}/${clip}`;
const clipHtml = (app, clip, label, width, height) => `<video src="${clipOf(app, clip)}.mp4" poster="${clipOf(app, clip)}.jpg" width="${width}" height="${height}" muted loop playsinline preload="none" data-clip aria-label="${e(label)}"></video>`;
/** A real clip of the iPhone app, in the same frame as its picture. */
export const phoneClip = (clip, name = "") => `<div class="r-phone">${clipHtml("ios", clip, name ? `${name} in the iPhone app, a short clip` : "The iPhone app, a short clip", 402, 874)}</div>`;
const SIGN = { Play: "M8 5v14l11-7z", Pause: "M8 5v14M16 5v14" };
const playButton = (does) => `<button type="button" class="g-play" data-g="play"><svg class="d-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${SIGN[does]}"/></svg><span>${does}</span></button>`;
/** Which step a clip is showing. `starts` holds where each step after the first begins, as a part of the whole. */
export const stepAt = (starts, part) => starts.filter((x) => x <= part + 0.002).length;
/** Long enough to read, and a whole demo lasts ten to twenty seconds. */
export const stepTime = (steps) => Math.max(4000, Math.ceil(10_000 / steps));

/**
 * @param {string} id
 * @param {{ role: string, homes?: string[], go: (place: string) => void }} o
 */
export function openGuide(id, { role, homes, go }) {
  const guide = guidesFor("web", role, homes).find((g) => g.id === id);
  if (!guide) return;
  document.querySelector(".g-window")?.close();
  const dialog = openDialog(guide.title, `<div class="g-player">
    <header>${badge(guide.icon, guide.color)}<h2 tabindex="-1">${e(guide.title)}</h2>
      <button type="button" class="g-round" data-g="close" aria-label="Close">${icon("close")}</button></header>
    <p class="g-about">${e(guide.about)}</p>
    <div class="g-demo">${browserShot(guide.open, guide.title, pageLook())}<div class="g-bar" hidden>${playButton("Play")}<div class="g-track" aria-hidden="true"></div></div></div>
    <div class="g-words"><ol class="g-steps">${guide.steps.map((s, i) => `<li><button type="button" data-g="step" data-step="${i}"><b aria-hidden="true">${i + 1}</b><span>${e(s.words)}</span></button></li>`).join("")}</ol>
      <h3>Why it helps</h3><ul class="g-good">${guide.good.map((x) => `<li>${icon("check")}<span>${e(x)}</span></li>`).join("")}</ul></div>
    <footer><button type="button" class="primary" data-g="try">Try it</button></footer></div>`, "daily-sheet is-wide g-window");
  applyDataCss(dialog);
  // Without a clip, the steps are read in the reader's own time: choosing one marks where they are.
  let at = 0, clip = null;
  const show = () => dialog.querySelectorAll("[data-step]").forEach((b, i) => (i === at ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current")));
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) return dialog.close();
    const button = event.target.closest("[data-g]");
    const does = button?.dataset.g;
    if (does === "close") dialog.close();
    if (does === "step") { at = Number(button.dataset.step); show(); clip?.to(at); }
    if (does === "play") clip?.press();
    if (does === "try") { dialog.close(); go(guide.open); }
  });
  dialog.querySelector("h2").focus();
  show();
  // The list of clips, and the clip, are asked for only now that a guide is open.
  void import("./web-clips.json").then(({ default: clips }) => {
    const name = pageLook() === "dark" ? `${id}-dark` : id;
    if (!clips[name] || !dialog.isConnected || !dialog.open) return;
    clip = playClip(dialog, name, guide.title, clips[name], (step) => { if (step !== at) { at = step; show(); } });
  }, () => { /* The still picture stays. */ });
}

/** Lays the website's own clip of a guide (scripts/web-films.mjs) over its still picture. It starts by itself, unless the person asked for less motion. */
function playClip(dialog, name, title, starts, tell) {
  const still = dialog.querySelector(".r-browser img"), bar = dialog.querySelector(".g-bar"), track = bar.querySelector(".g-track");
  still.insertAdjacentHTML("afterend", `<video class="g-clip" width="1440" height="1066" muted loop playsinline preload="none" disablepictureinpicture aria-label="${e(`${title} on the website, a short clip without sound`)}"></video>`);
  const video = dialog.querySelector(".g-clip");
  video.muted = true;
  const edges = [0, ...starts, 1];
  track.innerHTML = starts.concat(1).map((end, i) => `<i data-css="--w:${Math.max(0.02, end - edges[i])}"><b></b></i>`).join("");
  applyDataCss(track);
  const parts = [...track.querySelectorAll("b")];
  const where = () => {
    const part = video.duration ? video.currentTime / video.duration : 0;
    parts.forEach((b, i) => b.style.setProperty("--done", Math.min(1, Math.max(0, (part - edges[i]) / (edges[i + 1] - edges[i])))));
    tell(stepAt(starts, part));
  };
  const label = () => {
    const does = video.paused ? "Play" : "Pause";
    bar.querySelector(".g-play span").textContent = does;
    bar.querySelector(".g-play path").setAttribute("d", SIGN[does]);
  };
  const load = () => { if (!video.getAttribute("src")) { video.src = `${clipOf("web", name)}.mp4`; video.preload = "auto"; } };
  const play = () => { load(); video.play().catch(() => { /* The browser wants a click first: the button is there. */ }); };
  video.addEventListener("loadeddata", () => video.classList.add("is-in"));
  for (const kind of ["play", "pause"]) video.addEventListener(kind, label);
  for (const kind of ["timeupdate", "seeked"]) video.addEventListener(kind, where);
  // A clip that cannot be played leaves the picture and the steps as they were.
  video.addEventListener("error", () => { if (!video.getAttribute("src")) return; video.remove(); bar.hidden = true; tell(0); });
  dialog.addEventListener("close", () => { video.pause(); video.removeAttribute("src"); video.load(); });
  bar.hidden = false;
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) play();
  return {
    press: () => (video.paused ? play() : video.pause()),
    /** Goes to where a step begins. A paused clip stays paused there. */
    to: (step) => {
      load();
      const jump = () => { video.currentTime = Math.min(video.duration - 0.05, (step ? starts[step - 1] : 0) * video.duration + 0.02); };
      if (video.readyState) jump(); else video.addEventListener("loadedmetadata", jump, { once: true });
    },
  };
}

let typed = "";

/** @param {HTMLElement} place @param {{ role: string, go: (place: string) => void }} o */
export function mountGuides(place, o) {
  const all = guidesFor("web", o.role, o.homes);
  place.innerHTML = `<div class="g-page"><label class="g-search">${icon("search")}<span class="sr-only">Search the guides</span>
    <input type="search" placeholder="What do you want to do?" value="${e(typed)}" autocomplete="off" /></label><p class="sr-only" role="status"></p><div class="g-groups"></div></div>`;
  const draw = () => {
    const found = findGuides(all, typed);
    const groups = [...new Set(found.map((g) => g.group))];
    place.querySelector(".g-groups").innerHTML = groups.map((name) => `<section class="d-panel"><h3>${e(name)}</h3><ul>${found.filter((g) => g.group === name).map((g) => `<li><button type="button" class="d-row" data-guide="${g.id}">
      ${badge(g.icon, g.color)}<span class="d-row-words"><strong>${e(g.title)}</strong><small>${e(g.about)}</small></span>${icon("right")}</button></li>`).join("")}</ul></section>`).join("")
      || '<section class="d-panel"><h3>Nothing found</h3><p>Try a shorter word, such as “zakat” or “add”.</p></section>';
    applyDataCss(place);
    place.querySelector('[role="status"]').textContent = typed ? `${found.length} found` : "";
  };
  place.querySelector("input").addEventListener("input", (event) => { typed = event.target.value; draw(); });
  place.querySelector(".g-groups").addEventListener("click", (event) => {
    const id = event.target.closest("[data-guide]")?.dataset.guide;
    if (id) openGuide(id, o);
  });
  draw();
}
