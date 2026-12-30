import { wrapApi } from "../../../lib/apiRoute.js";
import { memberHasMfa, requireMember } from "../../../lib/auth.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { household, sql } from "../../../lib/db.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { confirmMember, refusal } from "../../../lib/reauth.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { generateRecoveryCodes, hashRecoveryCodes } from "../../../lib/totp.js";

/** Eight new sign-in recovery codes. The earlier ones stop working. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "mfa-codes", max: 8, windowMs: 15 * 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    if (!memberHasMfa(auth.member)) return reply(error(400, "Turn on the authenticator first."));
    const problem = await confirmMember(auth.member, (await readJson(request)) || {});
    if (problem) return reply(refusal(problem));
    const recoveryCodes = generateRecoveryCodes(8);
    await sql(`update household_members set totp_recovery_hashes = $1::jsonb, updated_at = now() where household_id = $3 and id = $2`, [
      JSON.stringify(hashRecoveryCodes(recoveryCodes)), auth.member.id, household(),
    ]);
    return reply(json({ ok: true, recoveryCodes }));
  } catch {
    return error(500, "Could not make new backup codes. Try again.");
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/mfa/recovery-codes" });
