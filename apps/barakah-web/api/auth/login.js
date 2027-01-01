import {
  createMfaChallenge,
  createSession,
  findMemberByEmail,
  hashPassword,
  memberHasMfa,
  passwordMatches,
  passwordNeedsRehash,
  publicMember,
} from "../../lib/auth.js";
import { sql } from "../../lib/db.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { incCounter, logEvent } from "../../lib/observability.js";
import { clearDeviceTries, knownDeviceId, rememberDeviceQuietly, takeDeviceTry } from "../../lib/knownDevice.js";
import { hashExtra, takeGlobalToken, takeToken } from "../../lib/rateLimit.js";
import { noteLoginFailure } from "../../lib/securityEvents.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import {
  turnstileConfigured,
  turnstileRequired,
  verifyTurnstileToken,
  visitorIp,
} from "../../lib/turnstile.js";
import { validateEmail, validatePassword } from "../../lib/validate.js";
import { wrapApi } from "../../lib/apiRoute.js";
import { isHosted } from "../../lib/hosting.js";

/**
 * Per-caller sign-in cap. Paired with a global per-email bucket so rotating
 * IPs cannot amplify guesses against one account.
 */
export const LOGIN_LIMIT = { max: 10, windowMs: 15 * 60 * 1000 };

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;

    if (isHosted()) {
      const botCap = await takeToken(request, {
        label: "login-bot",
        max: 40,
        windowMs: 15 * 60 * 1000,
      });
      if (botCap.setCookie) rlCookie = botCap.setCookie;
      if (!botCap.ok) {
        return applyCookies(
          rateLimited(botCap.retryAfterSec),
          rlCookie
        );
      }
    }

    const body = await readJson(request);
    if (!body) return error(400, "Something went wrong sending that. Try again.");
    const emailCheck = validateEmail(body.email);
    if (!emailCheck.ok) return error(400, emailCheck.message);
    const passwordCheck = validatePassword(body.password, { min: 1, max: 128 });
    if (!passwordCheck.ok) return error(400, "Email and password required");
    const email = emailCheck.email;
    const password = String(body.password || "");

    // Bot check before rate-limit buckets so anonymous Turnstile failures do not
    // burn per-email / per-caller sign-in quotas.
    if (turnstileRequired() && !turnstileConfigured()) {
      return error(503, "This isn't available yet. Ask the Barakah admin.");
    }
    if (turnstileConfigured()) {
      const bot = await verifyTurnstileToken(body.turnstileToken, {
        remoteIp: visitorIp(request),
      });
      if (!bot.ok) {
        return error(403, bot.message);
      }
    }

    // A device that has fully signed in to this account before is not held back by the tries
    // other people use up at this email: it has a small count of its own instead. Any other
    // device, and a token made for another member, falls under the account-wide cap as before.
    const member = await findMemberByEmail(email);
    const deviceId = await knownDeviceId(request, member?.id);
    // Account-wide cap (survives IP rotation) + per-IP/email pair.
    // A known device that has used up its own count is treated like any other device, not worse.
    const deviceTry = deviceId ? await takeDeviceTry(deviceId) : null;
    const emailLimit = deviceTry?.ok
      ? deviceTry
      : await takeGlobalToken({
          label: "login-email",
          max: 20,
          windowMs: 15 * 60 * 1000,
          extra: email,
        });
    if (!emailLimit.ok) {
      return rateLimited(emailLimit.retryAfterSec);
    }
    const limit = await takeToken(request, {
      label: "login",
      max: LOGIN_LIMIT.max,
      windowMs: LOGIN_LIMIT.windowMs,
      extra: email,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    // Always pay one scrypt — missing accounts are not faster than real ones.
    if (!passwordMatches(password, member?.password_hash)) {
      incCounter("auth_fail");
      logEvent("warn", "login_failed", { emailHash: hashExtra(email) });
      await noteLoginFailure(email);
      return applyCookies(error(401, "Incorrect email or password"), rlCookie);
    }

    // Only a right password starts a known device's count again.
    if (deviceId) await clearDeviceTries(deviceId);

    if (passwordNeedsRehash(member.password_hash)) {
      await sql(
        `update household_members set password_hash = $1, updated_at = now() where household_id = $3 and id = $2`,
        [hashPassword(password), member.id, member.household_id]
      );
    }

    if (memberHasMfa(member)) {
      const challenge = await createMfaChallenge(member.id);
      return applyCookies(
        json({
          ok: true,
          mfaRequired: true,
          mfaToken: challenge.mfaToken,
          expiresAt: challenge.expiresAt.toISOString(),
          message: "Enter the code from your authenticator app.",
        }),
        rlCookie
      );
    }

    const session = await createSession(member.id);
    // The sign-in is complete (this account has no second step): this device is now known.
    const deviceCookie = await rememberDeviceQuietly(request, member.id);
    const safeMember = publicMember(member);
    return applyCookies(
      json(
        {
          ok: true,
          member: safeMember,
          mfaSetupRequired: Boolean(safeMember?.mfaSetupRequired),
        },
        200,
        { "set-cookie": session.cookie }
      ),
      rlCookie,
      deviceCookie
    );
  } catch {
    return applyCookies(error(500, "Could not sign in"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/login" });
