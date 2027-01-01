import { wrapApi } from "../../lib/apiRoute.js";
import { logConsole, requireAppOwner } from "../../lib/appOwner.js";
import { loadEffectiveAssistantPolicy, loadStoredAssistantPolicy } from "../../lib/assistant/ask.js";
import { chatCompletion } from "../../lib/assistant/chatLlm.js";
import { consoleFacts } from "../../lib/assistant/consoleContext.js";
import { prepareOutboundLlmPayload } from "../../lib/assistant/llmPrivacy.js";
import { resolveGrokApiKey } from "../../lib/assistant/voiceStt.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { withHousehold } from "../../lib/db.js";
import { FOUNDING } from "../../lib/households.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";

const SYSTEM =
  "You help the Barakah admin look after the households using this app. Use only the facts given. " +
  "You cannot change anything: you have no tools, and the Barakah admin acts from the console buttons. " +
  "If asked to do something, say which console button does it. Money appears only for households that granted help; never guess money for the others. " +
  "Names and amounts appear as placeholder tokens: keep them exactly. Reply in a few short lines.";

/** A question to the Barakah admin's assistant. It reads facts and answers; it never acts. */
async function postHandler(request) {
  let cookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const body = await readJson(request);
    const question = String(body?.question || "").trim();
    if (!question || question.length > 1000) return error(400, "Ask a question of up to 1,000 characters");
    const limit = await takeToken(request, { label: "console-ask", max: 30, windowMs: 60 * 60 * 1000 });
    cookie = limit.setCookie || "";
    if (!limit.ok) return applyCookies(rateLimited(limit.retryAfterSec), cookie);

    const facts = await consoleFacts();
    // Reading a household's money through the assistant is a money view, the same as opening it on the console,
    // recorded before anything goes to the model.
    for (const home of facts.granted || []) {
      await logConsole({ action: "money_viewed", householdId: home.id, detail: { grant: home.grant, via: "assistant" } });
    }
    const outbound = prepareOutboundLlmPayload({ userMessage: question, grounded: facts.text, names: facts.names, amountsNeeded: false });
    const policy = await withHousehold(FOUNDING, async () => loadEffectiveAssistantPolicy(await loadStoredAssistantPolicy()));
    let reply;
    try {
      reply = await chatCompletion({
        policy,
        grokApiKey: resolveGrokApiKey(),
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: `Facts:\n${outbound.grounded}\n\nQuestion: ${outbound.userMessage}` },
        ],
      });
    } catch {
      return applyCookies(error(503, "The assistant cannot answer right now. The facts are on the console."), cookie);
    }
    const answer = outbound.restore(reply) || "I could not answer that clearly. The facts are on the console.";
    await logConsole({ action: "console_asked" });
    return applyCookies(json({ ok: true, answer }, 200, { "cache-control": "no-store" }), cookie);
  } catch {
    return applyCookies(error(500, "Could not ask the assistant"), cookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/console/ask" });
