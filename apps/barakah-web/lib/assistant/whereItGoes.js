/** Money that came in, told with a question about what to do with it. Words only, so every reader of changes can ask this first. */
const CAME = /\b(?:got|gotten|received|receive|getting|earned|won|inherited|was given|were given|gave (?:me|us)|sent (?:me|us)|came in|come in|arrived|landed)\b|\b(?:bonus|refund|windfall|inheritance|cash ?back|gift)\b/i;
const WHERE = /\b(?:which|what) (?:\w+ )?(?:goals?|pots?|funds?|wallets?|accounts?|savings|debts?|loans?)\b(?=.*\b(?:should|get|gets|first|put|give|goes?|best|deserves?|needs?|use|would|do)\b)|\bwhere (?:should|shall|would|do|can|could|to|is (?:it )?best|will it (?:help|do))\b|\bwhat (?:should|shall|do|can|could|would) (?:i|we|you)\b|\bwhat to do\b|\bwhat(?:'s| is) (?:the )?best\b|\bhow should (?:i|we)\b|\b(?:should|shall) (?:i|we|it)\b|\bis it better\b/i;
const OWED = /\b(?:bills?|invoice|fine|charged?|parking ticket)\b/i;
/** "Should I add it?" asks for a card after all. */
const WRITE = /\b(?:should|shall|can|could) (?:i|we|you) (?:please )?(?:add|log|record|note|write|enter)\b/i;
const MONEY = /\d|\b(?:hundred|thousand|lakh|million|bonus|refund|windfall|inheritance)\b/i;

/** @param {string} message */
export function asksWhereItGoes(message) {
  const text = String(message || "").replace(/[‘’]/g, "'");
  return text.length < 400 && MONEY.test(text) && CAME.test(text) && WHERE.test(text) && !OWED.test(text) && !WRITE.test(text) && !/^\W*(?:please )?(?:add|log|record|delete|remove|change|move|transfer)\b/i.test(text) && !/\b(?:how much|how many|last (?:month|year)|did (?:i|we))\b/i.test(text);
}
