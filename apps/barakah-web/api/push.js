import { getSessionId, requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import {
  cleanSubscription,
  pushKeys,
  removeSubscription,
  resumeSubscription,
  saveSubscription,
  sendTest,
} from "../lib/push.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { wrapApi } from "../lib/apiRoute.js";

/** The public key a browser needs before it can subscribe. */
async function getHandler(request) {
  const auth = await requireMember(request);
  if (auth.error) return error(auth.error.status, auth.error.message);
  return json({ ok: true, publicKey: (await pushKeys()).publicKey });
}

/** Alerts for the device that is asking: resume, save, test or remove. */
async function postHandler(request) {
  const cross = rejectCrossOrigin(request);
  if (cross) return cross;
  const auth = await requireMember(request);
  if (auth.error) return error(auth.error.status, auth.error.message);

  const body = await readJson(request);
  const testing = body?.action === "test";
  const limit = await takeToken(request, {
    label: testing ? "push-test" : "push",
    max: testing ? 5 : 60,
    windowMs: (testing ? 1 : 10) * 60 * 1000,
    extra: auth.member.id,
  });
  const reply = (res) => applyCookies(res, limit.setCookie || "");
  if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));

  const subscription = cleanSubscription(body?.subscription);
  if (!subscription) return reply(error(400, "This browser's notification service is not supported"));
  const memberId = auth.member.id;
  const { endpoint } = subscription;

  if (body.action === "remove") {
    await removeSubscription({ memberId, endpoint });
    return reply(json({ ok: true, topics: null }));
  }
  if (testing) {
    const sent = await sendTest({ memberId, endpoint });
    return reply(sent ? json({ ok: true }) : error(502, "The test could not be delivered. Turn notifications off and on, then try again."));
  }
  const sessionId = await getSessionId(request);
  if (!sessionId) return reply(error(401, "Sign in first."));
  if (body.action === "resume") {
    return reply(json({ ok: true, topics: await resumeSubscription({ memberId, sessionId, endpoint }) }));
  }
  if (body.action === "save") {
    return reply(json({ ok: true, topics: await saveSubscription({ memberId, sessionId, subscription, topics: body.topics }) }));
  }
  return reply(error(400, "Unknown action"));
}

export const GET = wrapApi(getHandler, { route: "/api/push" });
export const POST = wrapApi(postHandler, { route: "/api/push" });
