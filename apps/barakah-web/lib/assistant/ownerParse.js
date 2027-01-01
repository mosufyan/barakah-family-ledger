/**
 * Plain requests about people, backups, exports, categories and the exchange
 * rate, as fields. Pure text work, like writeParse.js.
 */
import { digitsFromSpokenNumbers, withoutCourtesies } from "./writeParse.js";

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const DIGIT_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];
const RATE = /\b(?:fx|exchange rate|conversion rate|currency rate|dollar rate|usd (?:to |\/ ?)?inr|rupee rate|(?:fx )?rate)\b/i;
const CATEGORY_TYPES = [
  ["income", /\bincome\b/i],
  ["fixed", /\bfixed\b/i],
  ["invest", /\binvest(?:ment|ing)?s?\b/i],
  ["zakat", /\bzakat\b/i],
  ["expense", /\b(?:expenses?|spending)\b/i],
];

/** "sara dot khan at example dot com" → "sara.khan@example.com". */
export function emailFromSpeech(text) {
  const source = String(text || "");
  // A typed address wins; "Zoya Gallery at zoya.gallery@x" must not become "Gallery@zoya.gallery".
  if (/[^\s@]@[^\s@]/.test(source)) return source;
  return source.replace(
    /\b([\w+-]+(?:\s+dot\s+[\w+-]+)*)\s+at\s+([\w-]+(?:(?:\s+dot\s+|\.)[\w-]+)+)\b/gi,
    (_, name, host) => `${name}@${host}`.replace(/\s+dot\s+/gi, ".")
  );
}

/** "ninety two point five" → "92.5". */
function rateNumber(text) {
  const digits = digitsFromSpokenNumbers(text).replace(
    new RegExp(String.raw`(\d+)\s+point((?:\s+(?:\d+|${DIGIT_WORDS.join("|")}))+)`, "gi"),
    (_, whole, tail) =>
      `${whole}.${tail.trim().split(/\s+/).map((w) => (/^\d/.test(w) ? w : DIGIT_WORDS.indexOf(w.toLowerCase()))).join("")}`
  );
  const found = [...digits.matchAll(/\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
  const rates = found.filter((n) => n > 1 && !(n >= 2010 && n < 2040 && Number.isInteger(n)));
  return rates.length ? rates.at(-1) : null;
}

const yearIn = (text) => text.match(/\b(20[1-3]\d)\b/)?.[1] || "";
const roleIn = (text) => text.match(/\b(viewer|contributor|editor|owner)s?\b/i)?.[1].toLowerCase() || "";

function cleanPerson(text) {
  return String(text || "")
    .replace(new RegExp(String.raw`(?:\b(?:at|on|by|via)\s+)?${EMAIL_RE.source}`), " ")
    .replace(/['’]s\b/g, " ")
    .replace(/\b(?:from|to|in|into|on|for)\s+(?:the|our|my|this)?\s*(?:household|family|ledger|app|account)\b/gi, " ")
    .replace(/\b(?:viewer|contributor|editor|owner|member|user|person|household|access|role|request|requests|sessions?|everywhere|all devices|devices|email|address|someone|somebody|named|called|whose|is|with|and|as|an?|the|of|for|from|to|on|all|new|my|please|now|out|permission|status)\b/gi, " ")
    .replace(/[^\p{L}\p{M}\p{N}.\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s.-]+|[\s.-]+$/g, "")
    .slice(0, 80);
}

function parseCategory(text) {
  const verb = text.match(/^(add|create|make|delete|remove)\b\s*/i);
  if (!verb || !/\bcategor(?:y|ies)\b/i.test(text)) return null;
  // "add 500 rupees under the shopping category" is a transaction.
  if (/\b(?:under|in|into)\b[^,]*\bcategory\b/i.test(text) || /[₹$]|\d\s*(?:rupees?|rs|inr|dollars?|usd)\b/i.test(text)) return null;
  const remove = /delete|remove/i.test(verb[1]);
  const body = text.slice(verb[0].length);
  const named = body.match(/\b(?:called|named)\s+(.+)$/i)?.[1];
  const around = named ? body.slice(0, body.length - named.length) : body;
  const type = CATEGORY_TYPES.find(([, re]) => re.test(around))?.[0] || "";
  const name = (named || body)
    .replace(named ? /$^/ : /\b(?:expenses?|income|fixed(?: costs?)?|investments?|invest|zakat|spending)\b(?=\s+categor)/gi, " ")
    .replace(named ? /$^/ : /\b(?:to|for|in|as|under)\s+(?:the\s+|my\s+|a\s+|an\s+)?(?:custom\s+)?(?=\s*categor)/gi, " ")
    .replace(/\bcategor(?:y|ies)\b/gi, " ")
    .replace(/\s+(?:to|for|in|from|under)\s+(?:the\s+|my\s+)?(?:expenses?|income|fixed(?: costs?)?|investments?|zakat)\s*$/i, " ")
    .replace(/["“”‘’`]/g, " ")
    .replace(/^\s*(?:(?:a|an|the|my|new|another|custom|for|as)\b\s*)+/i, "")
    .replace(/(?:\s*\b(?:as|a|an|the|to|for|please|custom|new))+\s*$/i, "")
    .replace(/[\s.,;:!?]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return { action: remove ? "remove_category" : "add_category", category: name, category_type: type };
}

/**
 * @param {string} message
 * @returns {null | { action: string, [key: string]: unknown }}
 */
export function parseOwnerRequest(message) {
  const text = emailFromSpeech(withoutCourtesies(message)).replace(/[.!?]+$/, "");
  if (!text) return null;
  const year = yearIn(text);

  if (
    /^(?:restore|reset|wipe|clear)\b.*\b(?:ledger|backup|data|everything)\b/i.test(text) ||
    /^(?:delete|erase|remove)\s+(?:everything|all\s+(?:of\s+)?(?:the\s+|my\s+|our\s+)?(?:data|transactions|entries|expenses))\b/i.test(text)
  ) {
    return { action: "blocked" };
  }
  if (/^back ?up\b/i.test(text) || /^(?:download|get|take|create|make|save|export|give me|send me)\b.*\bback ?up\b/i.test(text)) {
    return { action: "backup" };
  }

  const format = /\bpdf\b/i.test(text) ? "pdf" : /\bcsv\b/i.test(text) ? "csv" : /\b(?:excel|xlsx?|spreadsheet)\b/i.test(text) ? "excel" : "";
  if (
    /^export\b/i.test(text) ||
    (/^download\b/i.test(text) && /\b(?:ledger|report|transactions|data|year)\b/i.test(text)) ||
    (format && /^(?:download|generate|create|get|give me|send me|save|make)\b/i.test(text))
  ) {
    return { action: "export", format, year };
  }

  if (RATE.test(text) || /\b(?:1|one|a|the)?\s*dollar\s+(?:to|at|equals)\s+\S+.*\brupees\b/i.test(text)) {
    if (/^(?:unfreeze|unlock)\b/i.test(text)) return { action: "unfreeze_rate", year };
    if (/^(?:freeze|lock)\b/i.test(text)) return { action: "freeze_rate", year };
    if (/^(?:fetch|refresh|update|pull|use)\b.*\b(?:latest|live|current|today)/i.test(text) || /^(?:fetch|refresh)\b/i.test(text)) {
      return { action: "fetch_rate", year };
    }
    if (/^(?:set|change|update|edit|fix|correct|make)\b/i.test(text)) {
      return { action: "set_rate", rate: rateNumber(text), year };
    }
  }

  const category = parseCategory(text);
  if (category) return category;

  const email = text.match(EMAIL_RE)?.[0].toLowerCase() || "";
  const role = roleIn(text);
  const who = (verb) => ({ person: cleanPerson(text.replace(verb, " ")), email });
  let m;
  if ((m = text.match(/^(?:approve|accept|deny|reject|decline)\b/i)) && (/\brequest\b|\baccess\b/i.test(text) || text.split(/\s+/).length <= 5)) {
    const approve = /approve|accept/i.test(m[0]);
    return { action: approve ? "approve_request" : "deny_request", ...who(m[0]), role };
  }
  if (/^(?:sign|log)\b.*\bout\b/i.test(text) || /^revoke\b.*\bsessions?\b/i.test(text)) {
    return { action: "sign_out_member", ...who(/^(?:sign|log|revoke)\b/i) };
  }
  if ((m = text.match(/^(?:invite\b|send\s+(?:out\s+)?(?:an?\s+)?invit(?:e|ation)\s+to\b)/i)) || ((m = text.match(/^add\b/i)) && (email || (/\bas\b/i.test(text) && role) || /\b(?:household|family|new)\s+member\b/i.test(text)))) {
    return { action: "invite", ...who(m[0]), role };
  }
  if (role && (m = text.match(/^(?:make|change|set|update|switch|promote|demote|give|turn)\b/i))) {
    return { action: "set_role", ...who(m[0]), role };
  }
  if ((m = text.match(/^(?:remove|delete|kick(?: out)?|revoke)\b/i))) {
    const sure = /\b(?:member|user|access|household|family)\b/i.test(text) || Boolean(email);
    // "remove rent from the ledger" may still be a transaction.
    if (sure) return { action: "remove_member", ...who(m[0]), maybe: !/\b(?:member|user|access)\b/i.test(text) && !email };
  }
  return null;
}
