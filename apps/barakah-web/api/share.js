import { wrapApi } from "../lib/apiRoute.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { failed } from "../lib/dataCrypto.js";
import { normalizeEmailTheme, sendEmail, shareCodeEmailTemplate } from "../lib/email.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { logEvent } from "../lib/observability.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { openShare, requestCode } from "../lib/shares.js";

/* The side of the person who got a link. They have no account, so every answer says as little as it can. */

const GONE = "This link does not work any more. Ask the person who sent it for a new one.";
/** So the time taken does not tell whether an address was invited. */
const pause = () => new Promise((done) => setTimeout(done, process.env.VITEST ? 0 : 2500));

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const body = await readJson(request);
    const opening = body?.action === "open";
    if (!opening && body?.action !== "code") return error(400, "Something went wrong sending that. Try again.");
    const limit = await takeToken(request, { label: opening ? "share-open" : "share-code", max: opening ? 30 : 12, windowMs: 15 * 60 * 1000 });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));

    if (opening) {
      const file = await openShare(body);
      if (file.gone) return reply(error(404, GONE));
      if (file.wrong) return reply(error(403, "That code is not right, or it is too old. Check it, or ask for a new one."));
      logEvent("info", "share_opened", {});
      return reply(json({ ok: true, ...file }));
    }
    const asked = await requestCode(body);
    if (!asked) return reply(error(404, GONE));
    const { send } = asked;
    const sending = send
      ? sendEmail({ to: send.email, ...shareCodeEmailTemplate({ code: send.code, sender: send.sender, theme: normalizeEmailTheme(body.theme) }) })
          .catch(() => logEvent("error", "share_code_not_sent", {}))
      : null;
    await Promise.all([sending, pause()]);
    return reply(json({ ok: true, message: "If this address was invited, a code is on its way. Look in your spam folder too." }));
  } catch (reason) {
    return failed(reason, "Something went wrong. Try again in a moment.");
  }
}

export const POST = wrapApi(postHandler, { route: "/api/share" });
