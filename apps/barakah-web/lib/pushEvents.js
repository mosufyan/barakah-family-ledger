/** The household events that send an alert, and what each one says. */
import { canFetchLiveFx } from "../src/fx.js";
import { FOUNDING } from "./households.js";
import { LIST_TYPES, listFor, moreIn, targetFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { notify } from "./push.js";

const LISTS = [
  "items", "income", "usaItems", "usaIncome", "indiaInvestItems",
  "usaInvestItems", "indiaFixed", "usaFixed", "zakatAssets",
];
const LEDGER_GAP_MS = 5 * 60 * 1000;
const CHAT_GAP_MS = 30 * 1000;
const short = (text, max = 60) => {
  const s = String(text || "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

const SIZE = String.raw`(?:\s*(?:k|m|l|lakhs?|lacs?|crores?|thousand|hundred|million)(?![\p{L}]))`;
const COIN = String.raw`(?:\p{Sc}|(?:rs|inr|usd|eur|gbp|aed|sar|cad|aud)(?![\p{L}])\.?)`;
const AMOUNTS = [
  new RegExp(String.raw`(?<![\p{L}\p{N}])${COIN}\s*\p{Nd}[\p{Nd}.,']*${SIZE}?`, "giu"),
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])\p{Nd}[\p{Nd}.,']*${SIZE}?\s*(?:${COIN}|(?:dollars?|rupees?|euros?|pounds?|bucks|dirhams?|riyals?)(?![\p{L}]))`, "giu"),
  new RegExp(String.raw`(?<![\p{L}\p{N}.,])\p{Nd}[\p{Nd}.,']*${SIZE}`, "giu"),
  // Any other long number may be an amount too. "401k" and "7-Eleven" are names.
  /(?<![\p{L}\p{N}-])\p{Nd}{1,3}(?:[.,']\p{Nd}{2,3})+(?![\p{L}\p{N}])|(?<![\p{L}\p{N}-])\p{Nd}{3,}(?![\p{L}\p{N}])/gu,
];
/** A name people typed, without any amount in it: an alert shows on a locked phone. */
export function withoutAmounts(label) {
  const kept = String(label || "").replace(/\b401\s?\(?k\)?/gi, "\ue000");
  return AMOUNTS.reduce((t, re) => t.replace(re, " "), kept).replace(/\ue000/g, "401k").replace(/\(\s*\)/g, " ").replace(/\s+/g, " ").replace(/^[\s,:;/–-]+|[\s,:;/–-]+$|\s+(?:of|for|at|worth)$/gi, "").trim();
}

function linesById(state) {
  const lines = new Map();
  for (const [year, data] of Object.entries(state.years)) {
    for (const list of LISTS) {
      for (const row of data[list] || []) {
        lines.set(`${year}/${list}/${row.id}`, { year, label: row.label, raw: JSON.stringify(row) });
      }
    }
    for (const country of moreIn(data)) {
      for (const list of LIST_TYPES) {
        for (const row of listFor(data, country, list)) {
          lines.set(`${year}/${country}/${list}/${row.id}`, { year, label: row.label, raw: JSON.stringify(row) });
        }
      }
    }
  }
  return lines;
}

/** What else people would call a change: rates, targets, years, categories. */
function otherFacts(state) {
  const years = Object.entries(state.years).map(([id, year]) => [
    id, year.fxFrozen, year.monthlyInvestInr, year.monthlyInvestUsd,
    // A rate that follows today's moves by itself: nobody changed it.
    ...(canFetchLiveFx(id) && !year.fxFrozen ? [] : [year.summary?.fxRate, year.rates]),
    moreIn(year).map((country) => [country, targetFor(year, country)]).filter(([, target]) => target),
  ]);
  return JSON.stringify([years.sort(), state.customCategories, state.homes]);
}

/**
 * One line about what changed, without amounts; "" when nothing people care
 * about did (opening another year also saves the ledger).
 */
export function describeLedgerChange(before, after) {
  const a = normalizeState(before || {});
  const b = normalizeState(after || {});
  const was = linesById(a);
  const now = linesById(b);
  const changes = { Added: [], Edited: [], Deleted: [] };
  for (const [key, line] of now) {
    if (!was.has(key)) changes.Added.push(line);
    else if (was.get(key).raw !== line.raw) changes.Edited.push(line);
  }
  for (const [key, line] of was) if (!now.has(key)) changes.Deleted.push(line);

  const done = Object.entries(changes).filter(([, lines]) => lines.length);
  const all = done.flatMap(([, lines]) => lines);
  if (all.length === 1) {
    const [line] = all;
    return `${done[0][0]} ${short(withoutAmounts(line.label)) || "a transaction"} in ${line.year}`;
  }
  if (all.length) {
    const text = done.map(([verb, lines]) => `${verb.toLowerCase()} ${lines.length}`).join(", ");
    return `${text.charAt(0).toUpperCase()}${text.slice(1)} ${all.length === 1 ? "transaction" : "transactions"}`;
  }
  return otherFacts(a) === otherFacts(b) ? "" : "Changed Family settings";
}

const nameOf = (member) => short(member?.name || String(member?.email || "").split("@")[0], 40) || "Someone";

/** Everyone except the person who made the change. */
export async function alertLedgerChange({ member, before, after }) {
  let body = "";
  try {
    body = describeLedgerChange(before, after);
  } catch {
    return 0;
  }
  if (!body) return 0;
  return notify({
    topic: "ledger",
    exceptMemberId: member.id,
    every: { key: member.id, ms: LEDGER_GAP_MS },
    payload: { title: `${nameOf(member)} changed Family`, body, open: "activity", tag: "ledger" },
  });
}

/** Visitor-typed names stay out: anyone can send a request. */
export function alertAccessRequest() {
  return notify({
    topic: "access",
    // Requests to join go to the Barakah admin, whose own household is the founding one.
    home: FOUNDING,
    to: { role: "owner" },
    payload: {
      title: "New access request",
      body: "Someone asked to start a household. Open the Admin console to review.",
      open: "access",
      tag: "access",
    },
  });
}

export function alertChatToOwner({ member, sessionId }) {
  return notify({
    topic: "chat",
    to: { role: "owner" },
    every: { key: `owner-${sessionId}`, ms: CHAT_GAP_MS },
    payload: { title: `${nameOf(member)} sent you a message`, body: "Open to read and reply.", open: "chat", tag: `chat-${sessionId}` },
  });
}

export function alertChatToMember({ owner, memberId, sessionId }) {
  return notify({
    topic: "chat",
    to: { memberId },
    every: { key: `member-${sessionId}`, ms: CHAT_GAP_MS },
    payload: { title: `${nameOf(owner)} replied to you`, body: "Open the assistant to read it.", open: "chat", tag: `chat-${sessionId}` },
  });
}
