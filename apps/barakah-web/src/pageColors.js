/** Page colours: the top of each page, and the rest of it. Each person picks their own in Daily's settings. */

/** Today's green, and what "Reset to original" gives the rest of every page. */
export const GREEN = "#145C5F";
/** Each page's two settings. An empty rest matches the top. */
export const COLOR_PAGES = {
  overview: { name: "Overview", top: "overviewColor", rest: "overviewBody", usual: GREEN },
  budget: { name: "Budget", top: "budgetColor", rest: "budgetBody", usual: "#8A5A12" },
  wallets: { name: "Wallets", top: "walletsColor", rest: "walletsBody", usual: "#2C5C78" },
  family: { name: "Family", top: "familyColor", rest: "familyBody", usual: GREEN },
  zakat: { name: "Zakat", top: "zakatColor", rest: "zakatBody", usual: "#232B58" },
};
const PAGES = Object.values(COLOR_PAGES);
export const COLOR_KEYS = PAGES.flatMap((p) => [p.top, p.rest]);
export const isHex = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Every page's colours as a new book has them. */
export const usualColors = () => Object.fromEntries(PAGES.flatMap((p) => [[p.top, p.usual], [p.rest, ""]]));
/** "Reset to original": the first tops, and green below them. */
export const originalColors = () => Object.fromEntries(PAGES.flatMap((p) => [[p.top, p.usual], [p.rest, GREEN]]));
/** All ten, whatever was saved: anything missing or not a plain colour becomes the usual one. */
export const allColors = (settings) => Object.fromEntries(Object.entries(usualColors()).map(([key, usual]) => [key, isHex(settings?.[key]) ? settings[key] : usual]));
/** An app from before these colours sends a book without them: what was saved stays. */
export const keepColors = (settings, before) => ({ ...settings, ...Object.fromEntries(COLOR_KEYS.filter((key) => settings[key] == null && before?.[key] != null).map((key) => [key, before[key]])) });

export function pageColors(settings, page) {
  const all = allColors(settings);
  const { top, rest } = COLOR_PAGES[page];
  return { top: all[top], rest: all[rest] || all[top] };
}

/* ---------- The maths, the same as in the iPhone app ---------- */

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const hexOf = (rgb) => `#${rgb.map((x) => Math.round(x).toString(16).padStart(2, "0")).join("")}`.toUpperCase();
const light = (hex) => {
  const [r, g, b] = parts(hex).map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG contrast, 1 to 21. */
export function contrast(a, b) {
  const [x, y] = [light(a), light(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** `share` of one colour in another. */
export const mix = (base, color, share) => {
  const [a, b] = [parts(base), parts(color)];
  return hexOf(a.map((x, i) => x + (b[i] - x) * share));
};
/** Darker, a step at a time, until it reads at 4.5:1 or more with `beside`. */
function darken(color, beside) {
  let now = color.toUpperCase();
  while (contrast(beside, now) < 4.5) now = hexOf(parts(now).map((x) => x * 0.94));
  return now;
}
/** Dark enough to have white words on it. */
export const fillColor = (color) => darken(color, "#FFFFFF");
export const isDarkened = (color) => fillColor(color) !== color.toUpperCase();

/** The same colour, lighter, as strong as it was. */
function lighter(color, by) {
  const [r, g, b] = parts(color).map((x) => x / 255);
  const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [l, spread] = [(most + least) / 2, most - least];
  const s = spread ? spread / (1 - Math.abs(2 * l - 1)) : 0;
  const hue = !spread ? 0 : most === r ? ((g - b) / spread + 6) % 6 : most === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
  const to = Math.min(1, l + by);
  const a = s * Math.min(to, 1 - to);
  return hexOf([0, 8, 4].map((n) => {
    const k = (n + hue * 2) % 12;
    return 255 * (to - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  }));
}
function lighten(color, ready) {
  let now = color;
  for (let by = 0.02; !ready(now) && by <= 1; by += 0.02) now = lighter(color, by);
  return now;
}

/** Words, as in style.css. */
const INK = { light: "#12252A", dark: "#EEF6F4" };
const CORAL = "#E07A4A";
/** What came in and went out, as in style.css. They keep their green and red. */
const MONEY = { light: ["#176B4F", "#B3261E"], dark: ["#7DCEA0", "#FF8F80"] };
/** As much of the colour as a day's small green and red figures can still be read on, 20% at most. */
function dayColor(card, color, figures) {
  let share = 0.2;
  while (share > 0.02 && figures.some((x) => contrast(mix(card, color, share), x) < 4.5)) share -= 0.01;
  return mix(card, color, share);
}
/** The edge of a field: 3:1 or more with the card. */
function edge(card, color) {
  let share = 0.62;
  while (share < 1 && contrast(mix(card, color, share), card) < 3) share += 0.02;
  return mix(card, color, Math.min(1, share));
}

/** Every shade the rest of a page is drawn in, by the name of the CSS variable it goes into. */
export function shadesOf(rest, dark = false) {
  const fill = fillColor(rest);
  if (!dark) {
    const on = (share) => mix("#FFFFFF", rest, share);
    const [paper, deep] = [on(0.09), on(0.2)];
    // Read on a chip, and on the chosen button of the bar.
    const words = darken(darken(fill, deep), mix("#FFFFFF", INK.light, 0.12));
    return {
      paper, "paper-deep": deep, surface: on(0.05), card: "#FFFFFF", day: dayColor("#FFFFFF", rest, MONEY.light),
      line: mix("#FFFFFF", fill, 0.2), "line-strong": mix("#FFFFFF", fill, 0.4), "field-line": edge("#FFFFFF", fill),
      brand: fill, "brand-2": fill, "brand-text": words, accent: words, "accent-soft": deep, "on-brand": "#FFFFFF",
      muted: darken("#50666C", deep), soft: darken("#50656B", deep),
    };
  }
  // A bright colour goes in more thinly, so the coral of a warning still reads on the card.
  let share = 0.32;
  while (contrast(mix("#12181C", fill, share), CORAL) < 4.5) share -= 0.02;
  const card = mix("#12181C", fill, share);
  const paper = mix("#06090B", fill, 0.16);
  // Read on the lightest things behind it: a picked day, a chip, and the chosen button of the bar.
  const chosen = mix(card, INK.dark, 0.12);
  const accent = lighten(fill, (x) => contrast(x, chosen) >= 4.5 && contrast(x, mix(card, x, 0.2)) >= 4.5);
  // Bright enough to stand out from the card, dark enough for white words.
  let brand = fill;
  for (let by = 0.02; contrast(brand, card) < 2.2 && contrast(lighter(fill, by), "#FFFFFF") >= 4.5; by += 0.02) brand = lighter(fill, by);
  return {
    paper, "paper-deep": mix("#06090B", fill, 0.28), surface: mix("#0A0F12", fill, 0.26), card, day: dayColor(card, accent, MONEY.dark),
    line: mix(card, accent, 0.25), "line-strong": mix(card, accent, 0.42), "field-line": edge(card, accent),
    brand, "brand-2": brand, "brand-text": accent, accent, "accent-soft": mix(card, accent, 0.14), "on-brand": "#FFFFFF",
    muted: lighten("#A9BEC3", (x) => contrast(x, card) >= 4.5), soft: lighten("#A6BABF", (x) => contrast(x, card) >= 4.5),
  };
}
export const shadesCss = (rest, dark, name = "--pc-") => Object.entries(shadesOf(rest, dark)).map(([key, value]) => `${name}${key}:${value}`).join(";");

/* ---------- On the page ---------- */

const KEPT = "family-ledger-page-colours";
let mine = null;
let whoseMine = "";
/** Whether they came from Daily itself, not only from what this device kept. */
let read = false;
export const knowsColors = (member) => read && whoseMine === member;
let shown = null;

/** The signed-in person's own colours. Their last ones are kept on this device, so a page opens in its colours at once. */
export function colorsOf(member) {
  if (!member) return allColors();
  if (whoseMine !== member) {
    [mine, whoseMine, read] = [null, member, false];
    try {
      const kept = JSON.parse(localStorage.getItem(KEPT));
      if (kept?.member === member) mine = allColors(kept);
    } catch {
      // Nothing kept: the usual colours until Daily has been read.
    }
  }
  return mine ?? allColors();
}
/** Keeps someone's own colours after Daily was read or saved. True when they are different from before. */
export function learnColors(member, settings) {
  if (!member) return false;
  const before = JSON.stringify(colorsOf(member));
  [mine, read] = [allColors(settings), true];
  try {
    localStorage.setItem(KEPT, JSON.stringify({ member, ...mine }));
  } catch {
    // Private browsing: known until the page closes.
  }
  return before !== JSON.stringify(mine);
}
export function forgetColors() {
  [mine, whoseMine, read] = [null, "", false];
  try {
    localStorage.removeItem(KEPT);
  } catch {
    // Nothing was kept.
  }
}

/** Draws the page on the screen in its colours. Any other page keeps Barakah's own. */
export function showColors(page, settings) {
  shown = page && COLOR_PAGES[page] ? pageColors(settings, page).rest : null;
  paint();
}
function paint() {
  const root = document.documentElement;
  const dark = root.getAttribute("data-theme") === "dark";
  const key = shown ? `${shown} ${dark}` : "";
  if ((root.dataset.pageColours ?? "") === key) return;
  for (const [name, value] of Object.entries(shadesOf(shown ?? GREEN, dark))) {
    if (shown) root.style.setProperty(`--pc-${name}`, value);
    else root.style.removeProperty(`--pc-${name}`);
  }
  if (shown) root.dataset.pageColours = key;
  else delete root.dataset.pageColours;
}
if (typeof window !== "undefined") window.addEventListener("fl-theme", paint);
