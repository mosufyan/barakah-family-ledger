/**
 * Whether the assistant may prepare changes: cards to add, change or delete something. It answers questions either way.
 *
 * Off for now. In the last separate check 9 of its 77 cards were wrong in a way that matters, such as money in saved as money out,
 * and a person can miss that on a card. Turn it on here, for the server, the website, the Guide and the iPhone together, once a new
 * check has no such card. ASSISTANT_CHANGES=on or =off on a server wins: the tests run with both.
 */
const RELEASED = false;
export function changesOn() {
  const set = typeof process === "undefined" ? "" : process.env?.ASSISTANT_CHANGES || "";
  return set ? set === "on" : RELEASED;
}
/** What it says instead, and where the same thing is done. */
export const CHANGES_OFF = "I can answer questions about your money, but I can't add, change or delete anything yet.\n\nIn **Daily**, tap **+** to add a transaction, or open one to change or delete it. Family, categories, exchange rates and people each have their own page.";
/** The Guide's pages that are only about changing things by asking. */
export const CHANGE_GUIDES = new Set(["assistant-ledger", "assistant-daily"]);
