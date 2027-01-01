/** Fixed costs once had a list of their own in Family. It is no longer shown, so a question or a change about it is told where that is done now. */
export const FIXED_GONE = "Family no longer keeps fixed costs. **Repeating** in your Daily does this now: open **Daily tools**, then **Repeating**, and add what you pay each month.";

const THING = String.raw`(?:costs?|expenses?|charges?|outgoings?|bills?|payments?|fees?|spending|list|lines?|tab|categor(?:y|ies))`;
const FIXED = new RegExp(String.raw`\bfixed[- ]+(?:(?:monthly|yearly|annual|family|household)[- ]+)?${THING}\b`, "i");
const RECURRING = new RegExp(String.raw`\brecurring[- ]+(?:(?:monthly|yearly|annual|family|household)[- ]+)?${THING}\b`, "i");
const FAMILYS = /\b(?:family|household)(?:['’]?s)?\b/i;

/** Daily's Budget has a part called fixed costs too, and Daily's repeating transactions are often called recurring: those questions are answered from Daily. */
export function asksFamilyFixed(message) {
  const text = String(message || "");
  if (/\bbudget\w*\b/i.test(text)) return false;
  return FIXED.test(text) || (RECURRING.test(text) && FAMILYS.test(text) && !/\bdaily\b/i.test(text));
}
/** The same for details a voice service picked out. */
export const fieldsAreFixed = (fields) => fields?.type === "fixed" || fields?.category_type === "fixed";
