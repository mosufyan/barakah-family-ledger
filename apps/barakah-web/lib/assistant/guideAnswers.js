/**
 * "How do I …?" and "What is …?" about the app, answered from the Guide itself (src/guides.js), so a
 * new or changed guide is known here at once. The role always comes from the signed-in member.
 * Nothing about the household is read, so these answers may be spoken.
 */
import { guidesFor } from "../../src/guides.js";
import { GUIDE_FILMS } from "./guideFilms.js";
import { tokens } from "./writeParse.js";

const APPS = ["web", "ios"], ROLES = ["owner", "editor", "viewer"];
const IN_APP = { web: "On the website", ios: "In the iPhone app" };
const GUIDE_PAGE = { web: "**Settings › How to use Barakah**", ios: "**More › How to use Barakah**" };

/** The app a request came from, or "" when that is not clear. It only picks the wording, never what is allowed. */
export function appOf(request) {
  const agent = request?.headers?.get?.("user-agent") || "";
  return /\bCFNetwork\//.test(agent) ? "ios" : /^Mozilla\//.test(agent) ? "web" : "";
}

const LEAD = String.raw`^\W*(?:(?:hey|hi|hello|ok|okay|so|and|please|barakah)\W+)*(?:(?:can|could|would) you (?:please )?)?`;
const HOW = new RegExp(`${LEAD}(?:(?:please )?(?:show|tell|teach) (?:me|us) )?(?:how (?:do|can|could|should|would) (?:i|we|you)|how to|where (?:do|can|could|should) (?:i|we|you)|(?:is there|what is|what's) (?:a|the) way to|(?:show|teach) (?:me|us) to)\\b`, "i");
const WORKS = new RegExp(`${LEAD}(?:(?:explain|show me|tell me) )?how (?:do|does|the|a|an|my|our)?\\b.*\\bworks?\\W*$`, "i");
const WHAT = new RegExp(`${LEAD}(?:what(?: is| are|'s| does)|explain|tell me about)\\b`, "i");
/** Asks for a figure, whatever it starts with. */
const FIGURE = /\bhow (?:much|many)\b|\b(?:how|where) (?:do|can|could|should|would) (?:we|i) (?:compare|look|stand|save|spend|earn|do)\b|\p{Sc}\s*\d|\d{3,}/iu;
/** "What is …" is about money unless it names a part of the app and none of these. */
const MONEY = /\b(?:my|our|we|i|us|total|average|most|least|biggest|largest|highest|lowest|smallest|second|due|left|owed?|paid|balances?|worth|budgets?|amounts?|money|incomes?|salary|expens\w*|spen\w*|costs?|sav\w*|invest\w*|zakat|nisab|rates?|gold|silver|dollars?|rupees?|categor\w*|transactions?|wallets?|bills?|roles?|years?|months?|today|draft|card)\b/i;
/** Every role can look at another year; only making one is limited. */
const SHOW_YEAR = /\b(?:change|switch|see|show|view|go to|choose|pick|open)\b.*\byears?\b/i;

const stem = (w) => (w.length > 4 ? w.replace(/(?:ing|ed|e)$/, "").replace(/([^aeiouls])\1$/, "$1") : w);
const words = (text) => tokens(String(text).replace(/\bback(?:ing)? up\b/gi, "backup")).map(stem);
const FILLER = new Set(words("how do does i we you me us can could should would where what who is are or there way please hey hi hello ok okay so show tell teach explain about work it its this that app mode barakah our your be get some any new s wife husband spouse someone another"));
/** Words that fit many guides, so they never choose one alone. */
const WEAK = new Set(words("see use set up turn off make add change start put keep choose open know"));
/** What people call a thing, and the words its guide uses. */
const ALSO = new Map(Object.entries({
  expense: "spending", transaction: "spending", purchase: "spending", edit: "change", remove: "delete change", export: "report", pdf: "report", csv: "report", excel: "report",
  picture: "photo", notification: "told", recurring: "repeat", authenticator: "code", role: "people", member: "someone people", person: "someone people", people: "someone",
  family: "household", restore: "back",
}).map(([said, also]) => [stem(said), words(also)]));
const strong = (list) => list.filter((w) => !FILLER.has(w) && !WEAK.has(w));

/** Each guide once, with the words it is found by. */
const KNOWN = [...new Map(APPS.flatMap((app) => ROLES.flatMap((role) => guidesFor(app, role))).map((g) => [g.id, g])).values()].map((g) => ({
  id: g.id, title: g.title,
  main: new Set(words(g.title)),
  name: new Set(words(`${g.title} ${g.id}`)),
  about: new Set(words([g.about, ...g.good, ...g.steps.map((s) => s.words)].join(" "))),
}));
const has = (set, w) => set.has(w) || Boolean(ALSO.get(w)?.some((x) => set.has(x)));
/** A word in few guides says more than one in many. */
const weigh = (w) => Math.log(1 + KNOWN.length / (1 + KNOWN.filter((g) => g.name.has(w) || g.about.has(w)).length)) * (WEAK.has(w) ? 0.3 : 1);
const plain = (text) => ` ${words(text).join(" ")} `;

/** The guides a question fits, best first. */
function rank(text) {
  const titled = KNOWN.filter((g) => plain(text).endsWith(plain(g.title)));
  if (titled.length) return titled.sort((a, b) => b.title.length - a.title.length);
  const asked = [...new Set(words(text))].filter((w) => !FILLER.has(w));
  const whole = asked.reduce((sum, w) => sum + weigh(w), 0);
  return KNOWN.flatMap((g) => {
    const main = strong([...g.main]);
    const fits = main.filter((w) => strong(asked).some((x) => x === w || ALSO.get(x)?.includes(w))).length;
    const part = asked.reduce((sum, w) => sum + weigh(w) * (has(g.name, w) ? 1 : has(g.about, w) ? 0.4 : 0), 0) / whole;
    return part >= 0.6 && strong(asked).some((w) => has(g.name, w)) ? [{ ...g, score: part + (0.1 * fits) / Math.max(1, main.length) }] : [];
  }).sort((a, b) => b.score - a.score);
}

const namesGuide = (text) => KNOWN.some((g) => plain(text).endsWith(plain(g.title)));
const asksHow = (text) => (HOW.test(text) || WORKS.test(text)) && (namesGuide(text) || (!FIGURE.test(text) && !SHOW_YEAR.test(text)));
const asksWhat = (text) => WHAT.test(text) && !FIGURE.test(text) && !MONEY.test(text);

function whoCan(roles) {
  const names = roles.map((r) => (r === "owner" ? "the Owner" : r === "editor" ? "an Editor" : "a Viewer"));
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names.at(-1)}` : names[0];
}

function stepsIn(app, id, role) {
  const guide = guidesFor(app, role).find((g) => g.id === id);
  return guide && guide.steps.map((s, i) => `${i + 1}. ${s.words}`).join("\n");
}

/**
 * @param {{ message: string, member?: { role?: string } | null, app?: "web" | "ios" | "" }} o
 * @returns {{ answer: string, usedLlm: false } | null} null when it is not a question about using the app
 */
export function answerFromGuides({ message, member, app = "" } = {}) {
  const text = String(message || "").replace(/[‘’]/g, "'").trim().slice(0, 400);
  const role = member?.role;
  if (!ROLES.includes(role) || !(asksHow(text) || asksWhat(text))) return null;
  const [best, ...rest] = rank(text);
  if (!best) return null;
  const may = (x, g, r) => guidesFor(x, r).some((one) => one.id === g.id);
  const mine = (g) => APPS.filter((x) => may(x, g, role));
  // Two guides that fit equally well: the one they can use.
  const guide = mine(best).length ? best : rest.find((g) => g.score >= best.score - 0.01 && mine(g).length) || best;
  const apps = mine(guide);
  if (!apps.length) {
    // The Owner may do everything but ask the Owner; that has its own answer.
    if (role === "owner") return null;
    const who = whoCan(ROLES.filter((r) => APPS.some((x) => may(x, guide, r))));
    return { answer: `**${guide.title}** is something only ${who} can do. You are ${role === "editor" ? "an Editor" : "a Viewer"}, so please ask them.`, usedLlm: false };
  }
  const shown = apps.includes(app) ? [app] : apps;
  const steps = shown.map((x) => [x, stepsIn(x, guide.id, role)]);
  const same = steps.length > 1 && steps[0][1] === steps[1][1];
  const label = shown.length === 1 && shown[0] !== app;
  const parts = same ? [steps[0][1]] : steps.map(([x, words]) => (steps.length > 1 || label ? `${IN_APP[x]}:\n${words}` : words));
  const film = apps.includes("ios") && GUIDE_FILMS.has(guide.id);
  const see = film
    ? `There is a short video of this in the Guide in the iPhone app: ${GUIDE_PAGE.ios}.`
    : `You can also see this in the Guide: ${shown.map((x) => GUIDE_PAGE[x]).join(" or ")}.`;
  return { answer: [`**${guide.title}**`, ...parts, see].join("\n\n"), usedLlm: false };
}
