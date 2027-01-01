import { wrapApi } from "../lib/apiRoute.js";
import { loadEffectiveAssistantPolicy, loadStoredAssistantPolicy } from "../lib/assistant/ask.js";
import { chatServices } from "../lib/assistant/chatLlm.js";
import { requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { BAD_BODY_MESSAGE, error, json, readJson, rateLimited } from "../lib/http.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { NOTICE, NOTICE_VERSION, saveChoice, servicesInUse } from "../lib/smartAnswers.js";

/* A person's own choice about "Understand me better". It takes nobody's id: it is always the person signed in. */

const NOT_HERE = "Your household does not have this. The Barakah admin decides that.";
const NEW_NOTICE = "The notice has changed. Read it again, then choose.";

/** What the page needs. `on` is the person's own yes; `available` is whether the household has the feature. */
async function choice(member, on) {
  const policy = loadEffectiveAssistantPolicy(await loadStoredAssistantPolicy());
  const services = servicesInUse(policy, chatServices());
  return {
    on,
    // They said yes before, to a notice that has changed since.
    askAgain: !on && Boolean(member.smart_answers_at),
    available: policy.enableAssistant && policy.enableChatLlm && services.length > 0,
    services,
    notice: { version: NOTICE_VERSION, ...NOTICE },
  };
}

async function getHandler(request) {
  const auth = await requireMember(request);
  if (auth.error) return error(auth.error.status, auth.error.message);
  const limit = await takeToken(request, { label: "smart-answers-get", max: 120, windowMs: 60 * 1000, extra: auth.member.id });
  const reply = (response) => applyCookies(response, limit.setCookie || "");
  if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
  return reply(json({ ok: true, ...(await choice(auth.member, auth.member.smartAnswers)) }));
}

async function putHandler(request) {
  const cross = rejectCrossOrigin(request);
  if (cross) return cross;
  const auth = await requireMember(request);
  if (auth.error) return error(auth.error.status, auth.error.message);
  const limit = await takeToken(request, { label: "smart-answers-set", max: 30, windowMs: 10 * 60 * 1000, extra: auth.member.id });
  const reply = (response) => applyCookies(response, limit.setCookie || "");
  if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));

  const body = await readJson(request);
  if (typeof body?.on !== "boolean") return reply(error(400, BAD_BODY_MESSAGE));
  const now = await choice(auth.member, auth.member.smartAnswers);
  // A no is always taken, whatever else has changed.
  if (body.on) {
    if (!now.available) return reply(error(403, NOT_HERE));
    if (body.notice !== NOTICE_VERSION) return reply(error(409, NEW_NOTICE));
  }
  if (!(await saveChoice(auth.member.id, body.on))) return reply(error(401, "Sign in first."));
  return reply(json({ ok: true, ...now, on: body.on, askAgain: false }));
}

export const GET = wrapApi(getHandler, { route: "/api/smart-answers" });
export const PUT = wrapApi(putHandler, { route: "/api/smart-answers" });
