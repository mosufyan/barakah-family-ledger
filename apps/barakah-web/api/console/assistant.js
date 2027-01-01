/**
 * The Barakah admin's assistant settings for the whole app: which AI service answers, its models and
 * voices, the app-wide pause, and what every household may have unless set apart. Each change is
 * logged. Testing the connections sends no family data.
 */
import { wrapApi } from "../../lib/apiRoute.js";
import { logConsole, requireAppOwner } from "../../lib/appOwner.js";
import { chatServices, testChatServices } from "../../lib/assistant/chatLlm.js";
import { offeredModels } from "../../lib/assistant/models.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../../lib/assistant/policy.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { allowanceProblem, appAssistant, householdDefaults, onlyChanged, saveAppAssistant, saveHouseholdDefaults, shownBefore } from "../../lib/householdControls.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";

const view = async () => ({ ok: true, assistant: await appAssistant(), defaults: await householdDefaults(), services: chatServices(), models: await offeredModels() });

async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    return json(await view(), 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the assistant settings");
  }
}

async function putHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const body = await readJson(request);
    if (!body || typeof body !== "object") return error(400, "Something went wrong sending that. Try again.");
    if (body.defaults !== undefined && allowanceProblem(body.defaults)) return error(400, allowanceProblem(body.defaults));
    if (body.assistant !== undefined && (!body.assistant || typeof body.assistant !== "object" || Array.isArray(body.assistant))) return error(400, "Something went wrong sending that. Try again.");
    const was = shownBefore(body);
    if (body.assistant !== undefined) {
      const saved = await saveAppAssistant(was ? onlyChanged(await appAssistant(), was, body.assistant) : body.assistant);
      // What changed, without the pause messages' words.
      await logConsole({ action: "app-assistant", detail: { provider: saved.chatProvider, fallback: saved.chatFallbackEnabled, problemPause: saved.incidentMode, maintenancePause: saved.maintenanceMode } });
    }
    if (body.defaults !== undefined) {
      const problem = allowanceProblem(body.defaults);
      if (problem) return error(400, problem);
      const saved = await saveHouseholdDefaults(was ? onlyChanged(await householdDefaults(), was, body.defaults) : body.defaults);
      await logConsole({ action: "household-defaults", detail: saved });
    }
    return json(await view(), 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not save the assistant settings");
  }
}

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "console-assistant-test", max: 10, windowMs: 15 * 60 * 1000, extra: "app-owner" });
    if (!limit.ok) return rateLimited(limit.retryAfterSec);
    const policy = sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, ...(await appAssistant()) });
    return json({ ok: true, results: await testChatServices(policy) });
  } catch {
    return error(500, "Could not test the connections");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/assistant" });
export const PUT = wrapApi(putHandler, { route: "/api/console/assistant" });
export const POST = wrapApi(postHandler, { route: "/api/console/assistant" });
