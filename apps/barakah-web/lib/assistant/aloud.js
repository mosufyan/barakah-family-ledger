/**
 * What the member's own phone or computer reads aloud in a live call.
 * It holds real amounts, so it goes to the member's device only, never to a voice service.
 */
import { stripAnswerForSpeech } from "./voiceTurn.js";

const LONGEST = 420;
const ROWS = 3;

/** Told to the voice service in place of the answer: nothing in it says what the answer was. */
export const READ_ALOUD =
  "Done. The app has just read the full answer aloud to the member, in its own voice. You were not told what it said. Say nothing about it now, and never mention a screen. If they ask about it again, check it (\"so it's October?\") or want more, call ledger_read with a new full question. If the app asked them something, wait for their answer, then call the same tool again with the whole request, for example \"delete\" with the name they say.";

/** Amounts as people say them: no converted copy in brackets, and rupees by name. */
const said = (text) =>
  stripAnswerForSpeech(text)
    .replace(/\s*\([^()]*[\p{Sc}%][^()]*\)/gu, "")
    .replace(/[−-](?=\p{Sc})/gu, "minus ")
    .replace(/₹\s?([\d,]+)(\.\d+)?/g, (_, whole, part = "") => {
      const plain = whole.replace(/,/g, "");
      return `${plain}${plain.length > 3 ? "" : part} rupees`;
    });

/**
 * One to four short sentences: what it is about, the total, then the first few rows.
 * @param {string} answer the full written answer
 * @param {string} [locale] the language of the call
 * @returns {{ say: string, sayLocale: string } | null} null when nothing in it can be read
 */
export function readAloud(answer, locale = "en-US") {
  const lines = String(answer || "").replace(/```[\s\S]*?(?:```|$)/g, "\n").split("\n").map((l) => l.trim())
    // Tables are for the eye, and small print is not worth hearing.
    .filter((l) => l && !/^\||^_.*_$/.test(l));
  const list = lines.filter((l) => /^(?:[-*•]|\d+[.)])\s/.test(l)).map((l) => {
    const row = l.replace(/^(?:[-*•]|\d+[.)])\s+/, "");
    const [, name, value] = row.match(/^\*\*(.+?):\*\*\s*(.+)$/) || [];
    return { name: name || "", text: said(name ? `${name}: ${value}` : row) };
  });
  const prose = lines.filter((l) => !/^(?:[-*•]|\d+[.)])\s/.test(l)).map((l) => said(l.replace(/^#+\s*/, "")).replace(/:$/, "")).filter(Boolean);
  const total = list.find((r) => /^(?:total|together)\b/i.test(r.name));
  const rows = list.filter((r) => r !== total && !/^…/.test(r.text));
  const parts = [prose[0], total?.text, ...rows.slice(0, ROWS).map((r) => r.text), ...(rows.length > ROWS ? [`And ${rows.length - ROWS} more`] : []), ...(list.length ? [] : prose.slice(1, 4))].filter(Boolean);
  let say = "";
  for (const part of parts) {
    const next = `${say}${say ? " " : ""}${part}${/[.!?।؟]$/.test(part) ? "" : "."}`;
    if (say && next.length > LONGEST) break;
    say = next;
  }
  if (say.length > LONGEST) say = `${say.slice(0, LONGEST).replace(/\s+\S*$/, "")}.`;
  if (!/[\p{L}\d]/u.test(say)) return null;
  // Fixed answers are in English whatever the call's language is, and need an English voice.
  return { say, sayLocale: /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(say) ? locale : /^en/.test(locale) ? locale : "en-US" };
}
