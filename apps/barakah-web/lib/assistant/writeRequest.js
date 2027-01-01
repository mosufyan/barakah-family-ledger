/**
 * One path for every change the assistant can prepare, shared by text chat,
 * push-to-talk and the live call. It is read here alone: no words of a change go to an AI service. Every result is a draft the member must confirm.
 */
import { asksFamilyFixed, fieldsAreFixed, FIXED_GONE } from "./familyFixed.js";
import { asksWhereItGoes } from "./whereItGoes.js";
import { dayGiven } from "./daily.js";
import { asksNotAdds } from "./goals.js";
import { isOffTopic } from "./offTopic.js";
import { sameChange } from "./sameQuestion.js";
import { categoriesForKind, guessCategoryForKind } from "../../src/categories.js";
import { MONEY, currencyOf } from "../../src/countries.js";
import { HOMES, homeName, homesOf, inHome, isHome, kindFor, kindParts, SHOWN_TYPES } from "../../src/homes.js";
import { normalizeState } from "../../src/model.js";
import { proposeAssistantAdminDraft, proposeAssistantWriteDraft } from "./draftFlow.js";
import { extractYearIdFromMessage, meantYearId } from "./ledgerTools.js";
import {
  canConfirmWriteIntent,
  describeTxnLine,
  gateAssistantWrites,
  tryParseWriteIntentFromMessage,
  txnListForKind,
  noRupees,
} from "./ledgerWrite.js";
import { VIEWER_WRITE_MESSAGE, memberCanProposeLedgerWrites } from "./permissions.js";
import { parseOwnerRequest } from "./ownerParse.js";
import { OWNER_ACTIONS, intentFromOwnerFields } from "./ownerRequest.js";
import { isTypo } from "./typo.js";
import { ONE_AT_A_TIME } from "./dailyWords.js";
import { countryFromCurrency, parseWriteRequest, severalAdds, tokens } from "./writeParse.js";
import { CHANGES_OFF, changesOn } from "../../src/assistant/changes.js";

export { VIEWER_WRITE_MESSAGE };
const OTHER_THINGS_MESSAGE =
  "I can't change years, zakat assets or investment targets here yet. Please use their own page in the app.";

const TYPES = { expense: "expense", income: "income", fixed: "fixed", investment: "invest" };
const ACTIONS = { add: "txn_add", edit: "txn_edit", delete: "txn_delete" };
/** "india", "usa", or the two letters of any other country. */
const codeOf = (word) => ({ usa: "US", india: "IN" })[word] || String(word || "").toUpperCase();
const signs = (code) => MONEY.get(currencyOf(code)).symbol.trim();

const text = (v, max = 120) => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, max) : "");
function number(v) {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(/[,\p{Sc}\s]/gu, ""));
  return Number.isFinite(n) ? n : null;
}

function oneOf(v, allowed) {
  const s = text(v).toLowerCase();
  return allowed.includes(s) ? s : "";
}

const parseRequest = (said, homes) => parseOwnerRequest(said) || parseWriteRequest(said, homes);

/** Fields come from the voice model or the parser: accept only known shapes. */
function cleanFields(raw) {
  const f = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
  const action = text(f.action).toLowerCase();
  if (!ACTIONS[action] && action !== "other" && !OWNER_ACTIONS.has(action)) return null;
  const type = text(f.type).toLowerCase();
  const country = text(f.country).toLowerCase();
  return {
    action,
    type: Object.hasOwn(TYPES, type) ? type : "",
    country: isHome(codeOf(country)) ? country : "",
    amount: number(f.amount),
    current_amount: number(f.current_amount),
    description: text(f.description),
    new_description: text(f.new_description),
    category: text(f.category, 80),
    year: text(f.year, 4),
    latest: f.latest === true,
    person: text(f.person, 80),
    email: text(f.email, 200).toLowerCase(),
    role: oneOf(f.role, ["viewer", "contributor", "editor", "owner"]),
    format: oneOf(f.format, ["pdf", "csv", "excel"]),
    rate: number(f.rate),
    category_type: oneOf(f.category_type, ["expense", "income", "invest", "fixed", "zakat"]),
    maybe: f.maybe === true,
  };
}

function findCategory(name, kind, customCategories) {
  const want = tokens(name);
  if (!want.length) return "";
  const list = categoriesForKind(kind, customCategories);
  const exact = list.find((c) => c.id === name.toLowerCase() || tokens(c.label).join(" ") === want.join(" "));
  if (exact) return exact.id;
  return list.find((c) => want.every((t) => tokens(c.label).includes(t)))?.id || "";
}

function pickCategory(fields, kind, customCategories) {
  const named = findCategory(fields.category, kind, customCategories);
  if (named) return named;
  const label = tokens(fields.description);
  const custom = categoriesForKind(kind, customCategories).find(
    (c) => c.custom && tokens(c.label).every((t) => label.includes(t))
  );
  return custom?.id || guessCategoryForKind(fields.description, kind);
}

function findLines(fields, year, homes) {
  const want = tokens(fields.description);
  const kinds = homes.flatMap((country) => SHOWN_TYPES.map((type) => kindFor(country, type)));
  let rows = kinds.flatMap((kind) => {
    const info = kindParts(kind);
    if (fields.country && info.country !== codeOf(fields.country)) return [];
    if (fields.type && info.type !== TYPES[fields.type]) return [];
    return (txnListForKind(kind, year) || []).filter((r) => r?.id).map((row) => ({ kind, row }));
  });
  if (want.length) {
    const named = rows.map((r) => ({ ...r, has: tokens(r.row.label) }));
    const exact = named.filter((r) => r.has.join(" ") === want.join(" "));
    const partial = named.filter((r) => want.every((t) => r.has.includes(t)));
    const near = () => named.filter((r) => want.every((t) => r.has.some((h) => h === t || isTypo(t, h))));
    rows = exact.length ? exact : partial.length ? partial : near();
  }
  if (fields.current_amount != null) {
    rows = rows.filter((r) => Number(r.row.amount) === fields.current_amount);
  }
  if (fields.latest && rows.length > 1) {
    const when = (r) => Date.parse(r.row.createdAt || r.row.date || "") || 0;
    const newest = [...rows].sort((a, b) => when(b) - when(a))[0];
    if (when(newest)) rows = [newest];
  }
  return rows;
}

/**
 * @returns {{ ok: true, intent: object } | { ok: false, message: string, ask?: boolean }}
 * `ask` marks a question the member can answer in their next message.
 */
export function intentFromFields(raw, { ledger, caps, today }) {
  const fields = cleanFields(raw);
  if (!fields) return { ok: false, message: "Tell me what to add, edit or delete." };
  if (fields.action === "other") return { ok: false, message: OTHER_THINGS_MESSAGE };
  const action = ACTIONS[fields.action];
  if (!canConfirmWriteIntent(caps, action)) {
    return {
      ok: false,
      message: `Your account can't ${fields.action} transactions through the assistant. The Owner can allow it in **Manage household › Assistant access**.`,
    };
  }

  const state = normalizeState(ledger);
  if (fields.year && !state.years?.[fields.year]) {
    return { ok: false, message: `There is no ${fields.year} in Family. Years you have: ${Object.keys(state.years || {}).sort().join(", ")}.` };
  }
  // India came first in what the assistant says, and still does.
  const homes = homesOf(state).sort((a, b) => (b === "IN") - (a === "IN"));
  const yearId = meantYearId(state, fields.year, today);
  const year = state.years?.[yearId];
  if (!year) return { ok: false, message: "Family has no years yet. Add one first." };

  if (action === "txn_add") {
    const usual = homes.join() === "IN,US";
    const example = homes.includes("IN") ? "For example: “add 500 rupees for groceries”." : `For example: “add ${signs(homes[0])} 500 for groceries”.`;
    if (!(fields.amount > 0)) return { ok: false, ask: true, message: `How much was it${usual ? ", in rupees or dollars" : ""}? ${example}` };
    if (!fields.country && homes.length === 1) fields.country = homes[0].toLowerCase();
    if (!fields.country) return { ok: false, ask: true, message: usual ? `Is ${fields.amount} in rupees (${homeName("IN")}) or dollars (${homeName("US")})?` : `Which country is ${fields.amount} for: ${homes.map((x) => `${homeName(x)} (${signs(x)})`).join(", ")}?` };
    if (!homes.includes(codeOf(fields.country))) {
      return { ok: false, message: `Your household has no home in ${inHome(codeOf(fields.country))}. Add it first: open the menu at the top of the website and choose **Your countries**.` };
    }
    if (!fields.description && !fields.category && fields.type !== "income") {
      return { ok: false, ask: true, message: "What is it for?" };
    }
    const kind = kindFor(codeOf(fields.country), TYPES[fields.type || "expense"]);
    if (dailyFills(year, codeOf(fields.country), TYPES[fields.type || "expense"])) {
      return { ok: false, message: `${fields.type === "income" ? "Income" : "Expenses"} for ${inHome(codeOf(fields.country))} come${fields.type === "income" ? "s" : ""} into Family from Daily. Add it in **Daily**, and Family follows.` };
    }
    const label = fields.description || fields.category || "Income";
    return {
      ok: true,
      intent: {
        action,
        kind,
        yearId,
        payload: {
          label: label.charAt(0).toUpperCase() + label.slice(1),
          amount: fields.amount,
          category: pickCategory({ ...fields, description: label }, kind, state.customCategories),
        },
      },
    };
  }

  if (!fields.description && !fields.latest && fields.current_amount == null) {
    return { ok: false, ask: true, message: `Which transaction should I ${fields.action}? Tell me its name.` };
  }
  const all = findLines(fields, year, homes);
  const found = all.filter((r) => !fromDaily(r.row));
  if (all.length && !found.length) {
    return { ok: false, message: `That is a month's total that came from **Daily**. ${fields.action === "delete" ? "Delete" : "Change"} the transaction in Daily, and Family follows.` };
  }
  const wanted = fields.description ? `“${fields.description}”` : "that transaction";
  if (!found.length) {
    return { ok: false, notFound: true, message: `I couldn't find ${wanted} in ${yearId}. Say its name as it appears in Transactions, and the year if it isn't ${yearId}.` };
  }
  if (found.length > 1) {
    const lines = found.slice(0, 6).map((r) => `- ${describeTxnLine(r.kind, r.row, yearId, state.customCategories)}`);
    const more = found.length > 6 ? `\n…and ${found.length - 6} more.` : "";
    return { ok: false, ask: true, message: `I found ${found.length} that match. Which one? Tell me its full name or amount.\n${lines.join("\n")}${more}` };
  }

  const { kind, row } = found[0];
  if (action === "txn_delete") return { ok: true, intent: { action, kind, yearId, payload: { id: row.id } } };

  const payload = { id: row.id };
  if (fields.amount != null) payload.amount = fields.amount;
  if (fields.new_description) payload.label = fields.new_description;
  if (fields.category) {
    const category = findCategory(fields.category, kind, state.customCategories);
    if (!category) return { ok: false, message: `There is no “${fields.category}” category for this kind of transaction.` };
    payload.category = category;
  }
  // Nothing new was named: open the card on the current values so they can edit there.
  return { ok: true, openEditor: Object.keys(payload).length === 1, intent: { action, kind, yearId, payload } };
}

/** "delete rent in Family" is about rent, and "add 500 for tea to Family" about tea. "for family" says what it was for. */
function withoutFamily(asked, homes) {
  const said = asked.replace(/\s+(?:in|from|on|under)\s+(?:the\s+|my\s+|our\s+)?family(?=\s+(?:to|by)\s)/i, "");
  const heard = parseWriteRequest(said, homes);
  if (heard?.action === "add") {
    const plain = said.replace(/\s+(?:in|to|into|on|under)\s+(?:the\s+|my\s+|our\s+)?family(?:\s+(?:page|tab|list|one))?(?=\W*$)/i, "");
    return parseWriteRequest(plain, homes)?.description ? plain : said;
  }
  return ["edit", "delete"].includes(heard?.action) ? said.replace(/\s+(?:(?:in|from|on)\s+)?(?:the\s+|my\s+|our\s+)?family(?:\s+(?:page|tab|list|one))?(?=\W*$)/i, "") : said;
}
/** Words that can only mean the family's own list. */
const ONLY_FAMILY = /\b(?:in|to|into|from|on|under)\s+(?:the\s+|my\s+|our\s+)?(?:family|household|barakah)(?:\s+(?:page|tab|list|app))?(?:\W*$|\s+(?:to|by)\s+\D{0,4}\d)|^\D*\bto\s+(?:the\s+|my\s+|our\s+)?zakat(?:\s+(?:page|sheet|list))?\W*$|\b(?:ledger|fixed|invest\w*|zakat assets?|members?)\b/i;

/** Family's totals come from Daily, so such a line is only ever changed there. */
const fromDaily = (row) => String(row?.id ?? "").startsWith("daily-");
/** Whether Daily fills this list. A line typed there by hand is set aside the next time Daily brings it up to date. */
function dailyFills(year, country, type) {
  if (type !== "expense" && type !== "income") return false;
  const rows = txnListForKind(kindFor(country, type), year) || [];
  return rows.length > 0 && rows.every(fromDaily);
}

/**
 * A request to add, change or delete a transaction that did not say where. Daily is where transactions
 * are kept, so it goes there. `inFamily` counts the lines it fits that were typed into Family by hand.
 * @returns {null | { action: string, fields: Record<string, unknown> | null, said: string, name: string, inFamily: number }}
 */
export function changeWithoutPlace({ message = "", fields = null, ledger, today }) {
  // A long question with an amount in it, such as "a 25k wedding, can we do both?", is no change.
  if (!fields && asksNotAdds(message, today || new Date().toISOString().slice(0, 10))) return null;
  const state = normalizeState(ledger);
  const homes = homesOf(state);
  let text = String(message || "").trim();
  if (ONLY_FAMILY.test(text)) {
    // "to Family", but Daily fills that list: it goes into Daily, and Family follows.
    const plain = withoutFamily(text, homes);
    const asked = plain !== text && !ONLY_FAMILY.test(plain) ? cleanFields(parseRequest(plain, homes)) : null;
    const now = state.years?.[meantYearId(state, "", today)];
    const places = asked?.country ? [codeOf(asked.country)] : homes;
    if (asked?.action !== "add" || !now || !places.some((country) => dailyFills(now, country, TYPES[asked.type || "expense"]))) return null;
    text = plain;
  }
  const given = cleanFields(fields);
  const heard = parseRequest(text, homes);
  if (!Object.hasOwn(ACTIONS, given?.action ?? heard?.action ?? "")) return null;
  const wanted = cleanFields(given ? withHeard(given, heard) : heard);
  if (["fixed", "investment"].includes(wanted.type)) return null;
  // A whole amount for some year belongs to that year's list.
  if (wanted.action === "add" && wanted.year) return null;
  const vague = !wanted.description && !wanted.latest && wanted.current_amount == null;
  const year = state.years?.[meantYearId(state, wanted.year, today)];
  const inFamily = wanted.action === "add" || vague || !year ? 0 : findLines({ ...wanted, latest: false }, year, homes).filter((x) => !fromDaily(x.row)).length;
  return { action: wanted.action, fields: given, said: text || [wanted.action, wanted.latest ? "last" : "", wanted.description].join(" "), name: wanted.description, inFamily };
}

/** Fills what the voice model left out from the member's own words. */
function withHeard(given, heard) {
  if (!heard || heard.action !== given.action) return given;
  const all = { ...given };
  for (const key of ["type", "country", "amount", "current_amount", "description", "new_description", "category", "year"]) {
    if (all[key] == null || all[key] === "") all[key] = heard[key];
  }
  all.latest = given.latest || heard.latest === true;
  return all;
}

/** A short answer to our own question: "rupees", "500", "the one for 200". */
function continuesPending(message, homes) {
  return (
    message.split(/\s+/).length <= 8 &&
    !/\?\s*$/.test(message) &&
    !/^(?:no|nope|cancel|never ?mind|stop|forget|how|what|when|why|where|which|who|show|summari[sz]e|thanks?)\b/i.test(message) &&
    !parseRequest(message, homes)
  );
}

/** What to say when nobody named a year, this one is not in Family yet, and the card is for an older one. "" for any other card. */
function olderYear({ intent, asked, ledger, today }) {
  const action = String(intent?.action || ""), year = String(intent?.yearId || intent?.payload?.yearId || ""), now = dayGiven(today).slice(0, 4);
  if (!/^20\d\d$/.test(year) || year >= now || ledger?.years?.[now] || extractYearIdFromMessage(asked) || /^(?:year|backup|restore|reset|export)/.test(action)) return "";
  return `Family has no ${now} yet, so this ${/(?:_add|_copy|_import)$/.test(action) ? "goes in" : "changes"} ${year}.`;
}

/** The answer to "How much was it?": the new amount takes the place of the one that was not clear. */
function answered(before, said, homes) {
  const first = parseRequest(before, homes);
  if (first?.action !== "add" || first.amount != null) return null;
  const answer = parseWriteRequest(`add ${said}`, homes);
  if (!(answer?.amount > 0) || answer.description) return null;
  return { ...first, amount: answer.amount, country: answer.country || first.country };
}

/**
 * @param {{
 *   message?: string,
 *   fields?: Record<string, unknown>,
 *   pending?: string,
 *   ledger: Record<string, unknown>,
 *   member: { id?: string, role?: string },
 *   members?: Array<{ id: string, name?: string, email: string, role: string }>,
 *   policy: unknown,
 * }} params
 * @returns {Promise<null | { answer: string, draft?: object, pending?: string}>}
 *   null when the message is not asking for a change.
 */
export async function handleWriteRequest({
  message = "",
  fields = null,
  pending = "",
  ledger,
  member,
  members = [],
  policy,
  today,
} = {}) {
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return null;
  if (!/\d/.test(message) && isOffTopic(message)) return null;
  // Money that came in with a question of where it should go is advice, never a card.
  if (!pending && asksWhereItGoes(message)) return null;
  if (!pending && !fields && asksNotAdds(message, today || new Date().toISOString().slice(0, 10))) return null;
  const homes = ledger ? homesOf(normalizeState(ledger)) : HOMES;
  const said = withoutFamily(sameChange(String(message || "").trim()), homes);
  let request = said;

  let intent = tryParseWriteIntentFromMessage(said);
  let wanted = null;
  if (!intent) {
    wanted = cleanFields(fields);
    if (wanted?.action === "add") {
      // Fill what the voice model left out from the member's own words.
      const heard = parseWriteRequest(said, homes);
      if (!wanted.country) wanted.country = countryFromCurrency(said, homes) || heard?.country || "";
      if (wanted.amount == null) wanted.amount = heard?.amount ?? null;
    }
    if (["edit", "delete"].includes(wanted?.action)) wanted = cleanFields(withHeard(wanted, parseWriteRequest(said, homes)));
    const before = String(pending || "").trim().slice(0, 500);
    if (!wanted && before && continuesPending(said, homes)) {
      request = withoutFamily(`${before} ${said}`, homes);
      wanted = answered(before, said, homes) || parseRequest(request, homes);
    }
    if (!wanted) {
      request = said;
      wanted = parseRequest(said, homes);
    }
  }
  // Family's fixed costs are gone: no card for one, whoever asks.
  if (asksFamilyFixed(said) || fieldsAreFixed(wanted) || fieldsAreFixed(fields)) return { answer: FIXED_GONE, change: true };
  if (!intent && !wanted) return null;
  if (!memberCanProposeLedgerWrites(member, policy)) return { answer: VIEWER_WRITE_MESSAGE };
  if (!changesOn()) return { answer: CHANGES_OFF, change: true };
  if (!intent && wanted?.action === "add" && severalAdds(said)) return { answer: ONE_AT_A_TIME, choices: severalAdds(said).map((x) => x.replace(/^./, (c) => c.toUpperCase())) };

  let openEditor = false;
  let admin = false;
  if (!intent) {
    const context = { ledger, caps: gate.caps, member, members, today };
    const clean = cleanFields(wanted);
    let built = OWNER_ACTIONS.has(clean?.action)
      ? await intentFromOwnerFields(clean, context)
      : intentFromFields(wanted, context);
    // "remove Sara from the ledger" or "remove rent from the ledger": try the other reading.
    if (built.notFound && clean.maybe) {
      const line = parseWriteRequest(request, homes);
      if (line) built = intentFromFields(line, context);
    } else if (built.notFound && clean.action === "delete" && clean.description && gate.caps.ownerAdmin) {
      const person = await intentFromOwnerFields(
        { ...clean, action: "remove_member", person: clean.description },
        context
      );
      if (person.ok) built = person;
    }
    if (!built.ok) {
      return { answer: built.message, ...(built.ask && request ? { pending: request } : {}) };
    }
    intent = built.intent;
    openEditor = Boolean(built.openEditor);
    admin = Boolean(built.admin);
  }

  if (["fx_set", "fx_fetch"].includes(intent.action) && ledger && noRupees(ledger)) return { answer: noRupees(ledger) };

  const propose = admin ? proposeAssistantAdminDraft : proposeAssistantWriteDraft;
  const proposed = await propose({ member, policy, intent });
  if (!proposed.ok) return { answer: proposed.message || "I could not prepare that change." };
  const ask = openEditor
    ? "Change the details on the card, then tap Confirm."
    : String(intent.action).startsWith("txn_")
      ? "Check the card, then tap Confirm to save it. Nothing is saved until you do."
      : "Check the card, then tap Confirm. Nothing happens until you do.";
  const older = olderYear({ intent: proposed.draft.intent || intent, asked: `${request} ${wanted?.year || ""}`, ledger, today }), preview = older ? `${proposed.draft.preview}. ${older}` : proposed.draft.preview;
  return {
    answer: `${older ? preview : `${preview}.`} ${ask}`,
    draft: { ...proposed.draft, preview, ...(openEditor ? { openEditor: true } : {}) },
  };
}
