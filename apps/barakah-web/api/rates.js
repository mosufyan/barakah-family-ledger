import { wrapApi } from "../lib/apiRoute.js";
import { requireMember } from "../lib/auth.js";
import { failed } from "../lib/dataCrypto.js";
import { error, json, rateLimited } from "../lib/http.js";
import { takeToken } from "../lib/rateLimit.js";
import { liveRates, monthRates } from "../lib/rates.js";
import { applyCookies } from "../lib/responseHeaders.js";

/** Exchange rates for Daily, for members only. */
async function getHandler(request) {
  try {
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "rates-get", max: 30, windowMs: 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const [rates, months] = await Promise.all([liveRates(), monthRates()]);
    return reply(json({ ok: true, rates, months }));
  } catch (reason) {
    return failed(reason, "Could not load exchange rates");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/rates" });
