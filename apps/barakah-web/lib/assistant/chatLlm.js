import { claudeChatCompletion, isClaudeConfigured } from "./claudeLlm.js";
import { grokChatCompletion, isGrokChatConfigured } from "./grokLlm.js";
import { logEvent } from "../observability.js";

/** After a failure the other service goes first for this long, so nobody waits for the same failure again. */
const REST_MS = 60_000;
/** With a backup ready, do not wait long for the first one. */
const FIRST_MS = 12_000;
const LAST_MS = 25_000;

const restingUntil = { grok: 0, claude: 0 };
export const forgetFailures = () => Object.assign(restingUntil, { grok: 0, claude: 0 });

/** Which services have a key on this server. Never the keys. */
export const chatServices = (grokApiKey) => ({ grok: isGrokChatConfigured({ apiKey: grokApiKey }), claude: isClaudeConfigured() });

/** The services to try, in order, by the owner's choice. */
export function chatOrder(policy, grokApiKey, now = Date.now()) {
  const ready = chatServices(grokApiKey);
  const first = policy.chatProvider;
  const order = policy.chatFallbackEnabled ? [first, first === "grok" ? "claude" : "grok"] : [first];
  const usable = order.filter((name) => ready[name]);
  return usable.sort((a, b) => Number(restingUntil[a] > now) - Number(restingUntil[b] > now));
}

async function askService(name, { messages, policy, grokApiKey, schema, ms }) {
  const signal = AbortSignal.timeout(ms);
  const ask = (shape) => (name === "claude"
    ? claudeChatCompletion({ messages, model: policy.chatClaudeModel, schema: shape, signal })
    : grokChatCompletion({ messages, model: policy.chatLlmModel, apiKey: grokApiKey, schema: shape, signal }));
  if (!schema) return ask();
  try {
    return await ask(schema);
  } catch (reason) {
    // A model that takes no schema still has the whole form in its instructions, and every reply is checked here.
    if (![400, 422].includes(reason?.status)) throw reason;
    return ask();
  }
}

/**
 * A reply from the owner's chosen service, or from the other one if it fails.
 * Messages must already be privacy-prepared (see `prepareOutboundLlmPayload`). `schema` asks for JSON of that shape;
 * it is the same for everybody, because a service may keep it for a while.
 */
export async function chatCompletion({ messages, policy, grokApiKey, schema }) {
  const order = chatOrder(policy, grokApiKey);
  let failure = new Error("No chat service is configured");
  for (const [i, name] of order.entries()) {
    try {
      const reply = await askService(name, { messages, policy, grokApiKey, schema, ms: i < order.length - 1 ? FIRST_MS : LAST_MS });
      if (!reply) throw new Error("Empty reply");
      restingUntil[name] = 0;
      return reply;
    } catch (reason) {
      failure = reason;
      restingUntil[name] = Date.now() + REST_MS;
      logEvent("warn", "assistant_chat_failed", { service: name, status: reason?.status || 0, backup: order[i + 1] || "" });
    }
  }
  throw failure;
}

function whyNot(reason) {
  const status = reason?.status || 0;
  if (status === 401 || status === 403) return "The key was not accepted.";
  if (status === 404) return "This model was not found.";
  if (status === 402) return "The account is out of credit.";
  if (status === 429) return "The assistant is busy. Try again in a minute.";
  return status ? `The service answered with an error (${status}).` : "No answer in time.";
}

/** Ask each service for one word, so the owner knows its key and model work. */
export async function testChatServices(policy, grokApiKey) {
  const ready = chatServices(grokApiKey);
  const messages = [{ role: "system", content: "This is a connection check." }, { role: "user", content: "Reply with the word OK." }];
  const results = await Promise.all(Object.keys(ready).map(async (name) => {
    if (!ready[name]) return [name, { ok: false, message: "No key on the server." }];
    try {
      const reply = await askService(name, { messages, policy, grokApiKey, ms: LAST_MS });
      return [name, reply ? { ok: true, message: "Working." } : { ok: false, message: "It answered with nothing." }];
    } catch (reason) {
      return [name, { ok: false, message: whyNot(reason) }];
    }
  }));
  return Object.fromEntries(results);
}
