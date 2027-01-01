import { memberHasMfa, requireMember } from "../../../lib/auth.js";
import { household, sql } from "../../../lib/db.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { passwordProblem, refusal } from "../../../lib/reauth.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { generateTotpSecret, otpauthUri } from "../../../lib/totp.js";
import { memberPlace, secretToStore } from "../../../lib/authenticatorSecret.js";
import {
  totpEncryptionConfigured,
} from "../../../lib/totpCrypto.js";
import { otpauthQrDataUrl } from "../../../lib/totpQr.js";
import { wrapApi } from "../../../lib/apiRoute.js";

const PENDING_MINUTES = 15;

/** Start MFA enrollment: persist encrypted pending secret; return plaintext once + QR. */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { allowOwnerMfaSetup: true });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "mfa-setup",
      max: 10,
      windowMs: 60 * 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    if (memberHasMfa(auth.member)) {
      return applyCookies(
        error(409, "The authenticator is already on. Turn it off before setting it up again."),
        rlCookie
      );
    }
    if (!totpEncryptionConfigured()) {
      return applyCookies(
        error(503, "This isn't available yet. Ask the Barakah admin."),
        rlCookie
      );
    }

    // A stolen session alone must not be able to bind an attacker's authenticator.
    const body = await readJson(request);
    const problem = await passwordProblem(auth.member, body?.password);
    if (problem) {
      return applyCookies(refusal(problem), rlCookie);
    }

    const secret = generateTotpSecret();
    const cipher = await secretToStore(memberPlace(auth.member), secret, auth.member.household_id);
    const expires = new Date(Date.now() + PENDING_MINUTES * 60 * 1000);
    await sql(
      `update household_members
       set totp_pending_cipher = $1,
           totp_pending_expires_at = $2,
           updated_at = now()
       where household_id = $4 and id = $3`,
      [cipher, expires.toISOString(), auth.member.id, household()]
    );

    const otpauthUrl = otpauthUri({ secret, email: auth.member.email });
    const qrDataUrl = await otpauthQrDataUrl(otpauthUrl);
    return applyCookies(
      json({
        ok: true,
        secret,
        otpauthUrl,
        qrDataUrl,
        expiresAt: expires.toISOString(),
        message: "Scan the QR code with your authenticator app, then confirm with a 6-digit code.",
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not start setting up the authenticator. Try again."), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/mfa/setup" });
