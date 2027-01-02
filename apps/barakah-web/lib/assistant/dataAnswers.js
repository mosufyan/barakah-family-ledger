/**
 * Whether what a person writes, or their money, reaches an AI company. Asked of anybody's app, and answered here from
 * what this one really does (lib/smartAnswers.js and the README's Security part), whether they said yes to it or not.
 */
const AI = /\b(?:a\.?i\.?|artificial intelligence|x ?ai|grok|claude|anthropic|open ?ai|chat ?gpt|gemini|llm|language model)\b/i;
const GOES = /\b(?:go(?:es|ing)?|sen[dt]s?|sending|shar(?:e[ds]?|ing)|giv(?:e|es|en|ing)|see[ns]?|reads?|reading|train(?:ed|ing|s)?|us(?:e[ds]?|ing)|upload(?:ed|s)?|pass(?:ed)?|stor(?:e[ds]?|ing)|ke(?:ep|pt)|leaves?|reach(?:es)?|get(?:s)?|know[ns]?|look(?:s|ing)?|access)\b/i;
const MINE = /\b(?:my|our|me|us|i|we|this)\b/i;
const HELD = /\b(?:data|info(?:rmation)?|details|messages?|questions?|words|chats?|conversations?|figures|numbers|amounts|money|finances|balances|transactions|spending|records|names?|(?:what|everything|anything|stuff|things) (?:i|we) (?:type|say|write|ask|tell|said|wrote|typed)|what i(?:'m| am) (?:saying|typing|asking))\b/i;

/** Asked about AI and their own words or money, not how to turn a setting on. */
export const asksAboutAi = (message) => {
  const text = String(message || "").replace(/[’‘]/g, "'");
  return text.length < 300 && AI.test(text) && GOES.test(text) && MINE.test(text) && (HELD.test(text) || /\b(?:am i|are we) (?:talking|chatting) (?:to|with)\b/i.test(text)) && !/\b(?:how (?:do|can) i (?:turn|switch)|turn (?:on|off)|spen[dt] on|paid|pay for|cost|subscription)\b/i.test(text);
};

/** @param {boolean} on whether this person's words may go to an AI service now */
export function aiAnswer(on) {
  return [
    on ? "**Yes, some of your words do, because “Understand me better” is on for you.**" : "**Not what you type here. “Understand me better” is off for you, so I read your questions myself.**", "",
    `- **${on ? "What is sent" : "What would be sent if it were on"}:** most of what you type or say to me, and today's date. It goes to Grok, made by xAI, or Claude, made by Anthropic. It helps me understand the question; I work out the answer myself.`,
    "- **Hidden first:** amounts, the names of people in your household, email addresses and phone numbers. Other words go as you typed them, such as a shop or a friend's name.",
    "- **Never sent for this:** your transactions, balances, totals and my answers.",
    "- **Speaking aloud is separate:** Ask aloud and live calls send the recording of what you say to Grok's voice service, made by xAI, whether this is on or off. My short spoken answer goes there too, with its amounts, so that it can be said. The names of people in your household are left out of it.", "",
    `You can turn it ${on ? "off" : "on"} at any time in **Settings › Understand me better** (on an iPhone, behind your profile button at the top). Nobody can turn it on for you.`,
  ].join("\n");
}
