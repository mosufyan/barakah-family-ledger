import { appOwnerSettings } from "../lib/householdControls.js";
import { wrapApi } from "../lib/apiRoute.js";
import { requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { failed } from "../lib/dataCrypto.js";
import { emailConfigured, normalizeEmailTheme, publicAppOrigin, sendEmail, shareEmailTemplate } from "../lib/email.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { logEvent } from "../lib/observability.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { checkShare, createShare, isShareSecret, listShares, SHARE_MAX_BODY, stopShare } from "../lib/shares.js";

/** Read by lib/apiRouter.js, which refuses anything larger before this file sees it. */
export const BODY_MAX_BYTES = SHARE_MAX_BODY + 10_000;

/* The owner's side: share a locked file, see who opened it, stop it. */

async function getHandler(request) {
  try {
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    return json({ ok: true, shares: await listShares(auth.member.id), canEmail: emailConfigured() });
  } catch (reason) {
    return failed(reason, "Could not list what you shared");
  }
}

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "shares", max: 30, windowMs: 60 * 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const body = await readJson(request, { maxBytes: BODY_MAX_BYTES });
    if (!body) return reply(error(400, "The file is too large to share this way. The limit is 3 MB."));

    if (body.action !== "stop" && !(await appOwnerSettings()).shares) {
      return reply(error(403, "Sharing files is turned off for this household. Ask the Barakah admin."));
    }
    if (body.action === "stop") {
      return reply((await stopShare(auth.member.id, body.id)) ? json({ ok: true }) : error(404, "That share was not found"));
    }
    const { problem, share } = checkShare(body);
    if (problem) return reply(error(400, problem));
    const made = await createShare(auth.member.id, share);
    if (!made) return reply(error(409, "Try sharing again"));
    logEvent("info", "share_created", { people: share.emails.length, hours: share.hours });

    // Only when the sender asked for the email: the key passes through to it and is not kept.
    let emailed = 0;
    if (typeof body.emailKey === "string" && isShareSecret(body.emailKey) && emailConfigured()) {
      const link = `${publicAppOrigin(request)}/#share=${share.id}.${share.token}.${body.emailKey}`;
      const template = shareEmailTemplate({
        sender: auth.member.name || "Your family", link, expiresAt: made.expiresAt, hasPassword: share.hasPassword, theme: normalizeEmailTheme(body.theme),
      });
      // One each, so nobody sees who else it went to.
      const sent = await Promise.allSettled(share.emails.map((to) => sendEmail({ to, ...template })));
      emailed = sent.filter((one) => one.status === "fulfilled" && one.value?.ok).length;
    }
    return reply(json({ ok: true, id: share.id, expiresAt: made.expiresAt, emailed, origin: publicAppOrigin(request) }, 201));
  } catch (reason) {
    return failed(reason, "Could not share the file");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/shares" });
export const POST = wrapApi(postHandler, { route: "/api/shares" });
