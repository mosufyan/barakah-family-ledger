import Anthropic from "@anthropic-ai/sdk";
import { CLAUDE_MODELS, GROK_MODELS } from "./policy.js";

const DAY = 24 * 60 * 60 * 1000;
let kept = { at: null, grok: [], claude: [] };

/** Only ids that name a chat model the app knows how to call. */
const grokText = (id) => /^grok-\d[\w.-]*$/.test(id) && !/(image|video|voice|tts|vision|embed)/.test(id);
const claudeText = (id) => /^claude-(fable|opus|sonnet|haiku)-[\w.-]+$/.test(id) && !/haiku-4-5|-3-|-20\d{6}$/.test(id);

async function liveGrok(signal) {
  const key = String(process.env.GROK_API_KEY || "").trim();
  if (!key) return [];
  const base = String(process.env.GROK_API_BASE || "https://api.x.ai/v1").replace(/\/$/, "");
  const res = await fetch(`${base}/models`, { headers: { authorization: `Bearer ${key}` }, signal });
  if (!res.ok) return [];
  const body = await res.json();
  return (body?.data || []).map((m) => String(m?.id || "")).filter(grokText);
}

async function liveClaude(signal) {
  const key = String(process.env.ANTHROPIC_API_KEY || "").trim();
  if (!key) return [];
  const client = new Anthropic({ apiKey: key, authToken: null, maxRetries: 0 });
  const ids = [];
  for await (const m of client.models.list({ limit: 100 }, { signal })) ids.push(String(m?.id || ""));
  return ids.filter(claudeText);
}

/** Known first, in their order, then any newer the service lists. Ids only: no keys, no family data. */
const merge = (known, live) => [...known, ...live.filter((id) => !known.some(([k]) => k === id)).map((id) => [id, id])];

/**
 * The models each chat service offers, for the owner's drop-downs. Asked of the services at most once a day;
 * a service that cannot be reached leaves the built-in list.
 */
export async function offeredModels({ now = Date.now(), force = false } = {}) {
  if (force || kept.at === null || now - kept.at > DAY) {
    const signal = AbortSignal.timeout(5000);
    const [grok, claude] = await Promise.all([liveGrok(signal).catch(() => kept.grok), liveClaude(signal).catch(() => kept.claude)]);
    kept = { at: now, grok, claude };
  }
  return { grok: merge(GROK_MODELS, kept.grok), claude: merge(CLAUDE_MODELS, kept.claude) };
}

export const forgetModels = () => { kept = { at: null, grok: [], claude: [] }; };
