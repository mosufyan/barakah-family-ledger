import { DEFAULT_GROK_MODEL } from "./policy.js";

const DEFAULT_GROK_BASE = "https://api.x.ai/v1";

/**
 * @param {{ apiKey?: string, baseUrl?: string }} [opts]
 */
export function isGrokChatConfigured(opts = {}) {
  const key = String(opts.apiKey ?? process.env.GROK_API_KEY ?? "").trim();
  return Boolean(key);
}

/**
 * Chat completions against Grok. Callers must pass privacy-prepared messages
 * (see `prepareOutboundLlmPayload`) — this helper never logs request bodies.
 *
 * @param {{
 *   messages: Array<{ role: string, content: string }>,
 *   model?: string,
 *   schema?: object,
 *   apiKey?: string,
 *   baseUrl?: string,
 *   fetchImpl?: typeof fetch,
 *   signal?: AbortSignal,
 * }} params
 */
export async function grokChatCompletion({
  messages,
  model = "",
  schema,
  apiKey,
  baseUrl,
  fetchImpl = fetch,
  signal,
} = {}) {
  const key = String(apiKey ?? process.env.GROK_API_KEY ?? "").trim();
  if (!key) throw new Error("GROK_API_KEY is not configured");
  const base = String(baseUrl || process.env.GROK_API_BASE || DEFAULT_GROK_BASE).replace(
    /\/$/,
    ""
  );
  const modelId = String(model || process.env.GROK_CHAT_MODEL || DEFAULT_GROK_MODEL).trim();
  const payload = {
    model: modelId,
    messages,
    temperature: 0.2,
    ...(schema && { response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema } } }),
  };
  const res = await fetchImpl(`${base}/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const raw = await res.text();
  let data = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    // Keep empty data; surface status below without echoing body contents.
  }
  if (!res.ok) {
    const msg =
      (typeof data?.error?.message === "string" && data.error.message) ||
      `Grok chat failed (${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  const content = data?.choices?.[0]?.message?.content;
  return typeof content === "string" ? content.trim() : "";
}