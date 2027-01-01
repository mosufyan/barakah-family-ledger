import {
  consumeMfaChallenge,
  createSession,
  memberHasMfa,
  peekMfaChallenge,
  publicMember,
} from "../../../lib/auth.js";
import { adoptHousehold, sql } from "../../../lib/db.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { rememberDeviceQuietly } from "../../../lib/knownDevice.js";
import { takeGlobalToken, takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { useSecondFactor } from "../../../lib/reauth.js";
import { resealMember } from "../../../lib/authenticatorSecret.js";
import { isSealedText } from "../../../lib/sealing.js";
import { isRecoveryCode } from "../../../lib/vault.js";
import {
  decryptTotpSecret,
  encryptTotpSecret,
  isEncryptedTotpSecret,
  totpEncryptionConfigured,
} from "../../../lib/totpCrypto.js";
import { validateToken } from "../../../lib/validate.js";
import { incCounter, logEvent } from "../../../lib/observability.js";
import { noteMfaFailure } from "../../../lib/securityEvents.js";
import { wrapApi } from "../../../lib/apiRoute.js";

/** Complete sign-in after password by verifying TOTP or a recovery code. */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;

    const body = await readJson(request);
    if (!body) return error(400, "Something went wrong sending that. Try again.");
    const tokenCheck = validateToken(body.mfaToken, { min: 32, max: 128 });
    const code = String(body.code || "").trim();
    if (!tokenCheck.ok || !code || code.length > 80) {
      return error(400, "Authenticator code required");
    }
    const mfaToken = tokenCheck.token;

    // The visitor alone first: the limit below depends on a value the caller chooses.
    const visitor = await takeToken(request, { label: "mfa-verify-visitor", max: 60, windowMs: 15 * 60 * 1000 });
    if (visitor.setCookie) rlCookie = visitor.setCookie;
    if (!visitor.ok) return applyCookies(rateLimited(visitor.retryAfterSec), rlCookie);

    const limit = await takeToken(request, {
      label: "mfa-verify",
      max: 15,
      windowMs: 15 * 60 * 1000,
      extra: mfaToken.slice(0, 16),
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    // Peek only — wrong codes must leave the challenge intact (still rate-limited).
    const member = await peekMfaChallenge(mfaToken);
    if (!member || !memberHasMfa(member)) {
      return applyCookies(error(401, "Sign-in challenge expired. Sign in again."), rlCookie);
    }
    // The challenge names one person: the rest of this sign-in happens in their household.
    adoptHousehold(member.household_id);

    // Per account, not per challenge: a new password sign-in must not buy more guesses.
    const accountLimit = await takeGlobalToken({
      label: "mfa-verify-member",
      max: 20,
      windowMs: 15 * 60 * 1000,
      extra: member.id,
    });
    if (!accountLimit.ok) {
      return applyCookies(
        rateLimited(accountLimit.retryAfterSec),
        rlCookie
      );
    }
    const dayLimit = await takeGlobalToken({
      label: "mfa-verify-member-day",
      max: 100,
      windowMs: 24 * 60 * 60 * 1000,
      extra: member.id,
    });
    if (!dayLimit.ok) return applyCookies(rateLimited(dayLimit.retryAfterSec), rlCookie);

    // Burn the code before issuing anything: a crash after this point can cost the
    // user a code, but can never leave a used code valid for another sign-in.
    // The owner's data recovery key works here too, for a lost phone without codes.
    const claimed = code.length > 32
      ? member.role === "owner" && (await isRecoveryCode(code))
      : await useSecondFactor(member, code);
    if (!claimed) {
      incCounter("mfa_fail");
      logEvent("warn", "mfa_failed", { memberId: member.id });
      await noteMfaFailure(member.id);
      return applyCookies(error(401, "Incorrect authenticator code"), rlCookie);
    }

    const consumed = await consumeMfaChallenge(mfaToken);
    if (!consumed) {
      return applyCookies(error(401, "Sign-in challenge expired. Sign in again."), rlCookie);
    }

    // Lazy-migrate legacy plaintext secrets to encrypted at rest.
    if (totpEncryptionConfigured() && !isEncryptedTotpSecret(member.totp_secret) && !isSealedText(member.totp_secret)) {
      try {
        const cipher = encryptTotpSecret(decryptTotpSecret(member.totp_secret));
        await sql(
          `update household_members set totp_secret = $1, updated_at = now() where household_id = $3 and id = $2 and totp_secret = $4`,
          [cipher, member.id, member.household_id, member.totp_secret]
        );
        member.totp_secret = cipher;
      } catch {
        // Non-fatal — login still succeeds with plaintext until next successful write.
      }
    }

    // A right code from the authenticator itself: its secret can be sealed as every other record is.
    if (/^\d{6}$/.test(code)) await resealMember(member);

    const session = await createSession(member.id);
    return applyCookies(
      json({ ok: true, member: publicMember(member) }, 200, {
        "set-cookie": session.cookie,
      }),
      rlCookie,
      // Password and code both given: this device is now known for the sign-in lockout.
      await rememberDeviceQuietly(request, member.id)
    );
  } catch {
    return applyCookies(error(500, "Could not verify authenticator"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/mfa/verify" });
