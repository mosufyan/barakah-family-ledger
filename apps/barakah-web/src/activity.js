import { editsFamily } from "./roles.js";
/**
 * Activity in five kinds, the same on the website and the iPhone.
 * Ledger changes come from the ledger's own list. Sign-ins, security and sharing
 * come from the server, which already keeps to what the person's role may see.
 */

export const ACTIVITY_KINDS = [
  ["money", "Money"],
  ["daily", "Daily"],
  ["sharing", "Sharing"],
  ["security", "Security"],
  ["settings", "Settings"],
];

/** What one ledger change was about. */
export function activityKind(message) {
  const words = String(message || "").toLowerCase();
  if (/\bdaily\b/.test(words)) return "daily";
  if (/owner pin|owner mode|logged out|edits locked|recovery|password|authenticator/.test(words)) return "security";
  if (/^(countries:|switched active year|completed onboarding)/.test(words)) return "settings";
  return "money";
}

/** Which kinds a role is shown. Viewers see money and Daily, and their own sign-ins and sharing. */
export function kindsFor(role) {
  return ACTIVITY_KINDS.map(([id]) => id).filter((id) => editsFamily(role) || id !== "settings");
}

const at = (value) => {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? null : time;
};

/**
 * Everything to list, newest first.
 * @param {{ audit?: object[], server?: object[], role?: string, me?: string, kind?: string, who?: string, most?: number }} given
 *   `role` empty means this device alone, with no household: every kind is shown.
 *   `who` is "all", "me" or "others". `me` is the signed-in member's id.
 */
export function activityList({ audit = [], server = [], role = "", me = "", kind = "all", who = "all", most = 80 } = {}) {
  const allowed = new Set(role ? kindsFor(role) : ACTIVITY_KINDS.map(([id]) => id));
  const ledger = audit.map((entry) => {
    const message = String(entry?.message || "");
    const kindOf = activityKind(message);
    // Owner-only changes, such as the owner PIN, are not a viewer's business.
    if (role && !editsFamily(role) && kindOf === "security") return null;
    const mine = Boolean(me) && entry.member === me;
    return { kind: kindOf, at: entry?.at, message, by: mine ? "You" : String(entry?.by || ""), mine, ledger: true };
  });
  const rest = server.map((entry) => ({
    kind: ACTIVITY_KINDS.some(([id]) => id === entry?.kind) ? entry.kind : "security",
    at: entry?.at,
    message: String(entry?.message || ""),
    by: String(entry?.by || ""),
    mine: entry?.mine === true,
    ledger: false,
  }));
  return [...ledger, ...rest]
    .filter((e) => e && e.message && at(e.at) != null && allowed.has(e.kind))
    .filter((e) => kind === "all" || e.kind === kind)
    .filter((e) => who === "all" || (who === "me" ? e.mine : !e.mine))
    .sort((a, b) => at(b.at) - at(a.at))
    .slice(0, most);
}

/** How many of each kind, for the filter chips. */
export function activityCounts(list) {
  const counts = { all: list.length };
  for (const [id] of ACTIVITY_KINDS) counts[id] = list.filter((e) => e.kind === id).length;
  return counts;
}
