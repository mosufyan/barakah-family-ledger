import {
  consumePasswordReset,
  createMfaChallenge,
  findOpenPasswordReset,
  normalizeEmail,
  publicMember,
  createSession,
  findMemberById,
  memberHasMfa,
} from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { rememberDeviceQuietly } from "../../lib/knownDevice.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { recordSecurityEvent } from "../../lib/securityEvents.js";
import { validatePassword, validateToken } from "../../lib/validate.js";
import { wrapApi } from "../../lib/apiRoute.js";

/** Validate or consume a reset token. Token is always in the JSON body (not query). */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;

    const limit = await takeToken(request, {
      label: "auth-reset",
      max: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const body = await readJson(request);
    if (!body) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const tokenCheck = validateToken(body.token);
    if (!tokenCheck.ok) return applyCookies(error(400, "This reset link has expired or was already used. Ask for a new one."), rlCookie);

    // Validate-only for the set-password screen.
    if (body.validateOnly || !body.password) {
      const reset = await findOpenPasswordReset(tokenCheck.token);
      if (!reset) {
        return applyCookies(error(400, "This reset link has expired or was already used. Ask for a new one."), rlCookie);
      }
      return applyCookies(
        json({
          ok: true,
          email: normalizeEmail(reset.email),
          name: reset.name || "",
          expiresAt: reset.expires_at,
        }),
        rlCookie
      );
    }

    const passwordCheck = validatePassword(body.password);
    if (!passwordCheck.ok) {
      return applyCookies(error(400, passwordCheck.message), rlCookie);
    }

    const reset = await consumePasswordReset(tokenCheck.token, String(body.password || ""));
    if (!reset) {
      return applyCookies(error(400, "This reset link has expired or was already used. Ask for a new one."), rlCookie);
    }

    const member = await findMemberById(reset.member_id);
    if (reset.passkeysRemoved) await recordSecurityEvent({ kind: "passkey_removed", memberId: reset.member_id, subject: reset.member_id });
    const passkeys = reset.passkeysRemoved ? " Your passkeys were removed: add them again in Settings." : "";
    // MFA-enabled accounts must complete TOTP/recovery before a session is issued.
    if (memberHasMfa(member)) {
      const challenge = await createMfaChallenge(member.id);
      return applyCookies(
        json({
          ok: true,
          mfaRequired: true,
          mfaToken: challenge.mfaToken,
          expiresAt: challenge.expiresAt.toISOString(),
          message: `Password updated.${passkeys} Enter the code from your authenticator app to continue.`,
        }),
        rlCookie
      );
    }

    const session = await createSession(reset.member_id);
    return applyCookies(
      json(
        { ok: true, member: publicMember(member), message: `Password updated.${passkeys}` },
        200,
        { "set-cookie": session.cookie }
      ),
      rlCookie,
      await rememberDeviceQuietly(request, reset.member_id)
    );
  } catch {
    return applyCookies(error(500, "Could not reset password"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/reset-password" });
