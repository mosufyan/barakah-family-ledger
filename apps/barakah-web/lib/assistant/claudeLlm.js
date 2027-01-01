import Anthropic from "@anthropic-ai/sdk";
import { DEFAULT_CLAUDE_MODEL } from "./policy.js";

const key = () => String(process.env.ANTHROPIC_API_KEY || "").trim();

export const isClaudeConfigured = () => Boolean(key());

/** These hand a request they decline to another Claude model inside the same call. */
const HANDS_OVER = new Set(["claude-fable-5-2", "claude-fable-5-1", "claude-opus-5-5", "claude-opus-5", "claude-sonnet-5-5"]);

/**
 * One reply from Claude. Like the Grok helper, it takes messages that
 * `prepareOutboundLlmPayload` already cleaned, and logs nothing of them.
 *
 * @param {{ messages: Array<{ role: string, content: string }>, model?: string, schema?: object, signal?: AbortSignal }} params
 */
export async function claudeChatCompletion({ messages, model = "", schema, signal }) {
  const client = new Anthropic({ apiKey: key(), authToken: null, maxRetries: 1 });
  const chosen = model || process.env.CLAUDE_CHAT_MODEL || DEFAULT_CLAUDE_MODEL;
  const reply = await client.beta.messages.create(
    {
      model: chosen,
      max_tokens: 16000,
      // Short answers from facts it is given, while someone waits.
      output_config: { effort: "low", ...(schema && { format: { type: "json_schema", schema } }) },
      system: messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n"),
      messages: messages.filter((m) => m.role !== "system"),
      ...(HANDS_OVER.has(chosen) && { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
    },
    { signal }
  );
  // A declined or cut-off answer must not reach the family as if it were whole.
  if (reply.stop_reason !== "end_turn") throw new Error(`Claude stopped early (${reply.stop_reason})`);
  return reply.content.filter((block) => block.type === "text").map((block) => block.text).join("").trim();
}
