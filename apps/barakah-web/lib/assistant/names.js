/** Names that were changed in the app, so a question with the old one is still understood. */
const RENAMED = [
  [/\bapp(?:'s)?[\s-]+owners?\b|\bowner of (?:the|this) app\b/gi, "Barakah admin"],
  [/\bapp[\s-]+console\b/gi, "admin console"],
  [/\b(?:the\s+)?["“']?for the owner["”']?\s+(?:page|section|tab|screen|space)\b/gi, "Manage household"],
];
export const currentNames = (text) => RENAMED.reduce((t, [old, now]) => t.replace(old, now), String(text || ""));
/** "Who is the Barakah admin?" has an answer of its own: it is not about the people in the household. */
export const ASKS_WHO = /^\W*(?:(?:who|what|where)(?:\s+(?:is|are)|'s)|tell me about|explain|how (?:do|can) (?:i|we) (?:open|use|get to|see|find))\s+(?:the\s+|a\s+|your\s+)?(?:barakah admins?|admin console|manage household)\W*$/i;
