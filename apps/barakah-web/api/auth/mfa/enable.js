import { memberPlace, readSecret, secretToStore } from "../../../lib/authenticatorSecret.js";
import { requireMember } from "../../../lib/auth.js";
import { household, sql } from "../../../lib/db.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { passkeysLeftWords } from "../../../lib/passkeys.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import {
  generateRecoveryCodes,
  hashRecoveryCodes,
  safeEqual,
  matchTotpStep,
} from "../../../lib/totp.js";
import {
  totpEncryptionConfigured,
} from "../../../lib/totpCrypto.js";
import { wrapApi } from "../../../lib/apiRoute.js";

/** Confirm TOTP against the server-bound pending secret; returns one-time recovery codes. */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { allowOwnerMfaSetup: true });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "mfa-enable",
      max: 20,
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

    if (!totpEncryptionConfigured()) {
      return applyCookies(
        error(503, "This isn't available yet. Ask the Barakah admin."),
        rlCookie
      );
    }

    const body = await readJson(request);
    if (!body) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const code = String(body.code || "").trim();
    if (!code) return applyCookies(error(400, "Authenticator code required"), rlCookie);

    const rows = await sql(
      `select totp_pending_cipher, totp_pending_expires_at, totp_secret, totp_enabled_at
       from household_members where household_id = $2 and id = $1 limit 1`,
      [auth.member.id, household()]
    );
    const row = rows[0];
    if (!row?.totp_pending_cipher) {
      return applyCookies(
        error(400, "Start setting up the authenticator again."),
        rlCookie
      );
    }
    if (
      !row.totp_pending_expires_at ||
      new Date(row.totp_pending_expires_at).getTime() < Date.now()
    ) {
      await sql(
        `update household_members
         set totp_pending_cipher = null, totp_pending_expires_at = null, updated_at = now()
         where household_id = $2 and id = $1`,
        [auth.member.id, household()]
      );
      return applyCookies(
        error(400, "That took too long. Start setting up the authenticator again."),
        rlCookie
      );
    }

    let pendingSecret;
    try {
      pendingSecret = readSecret(memberPlace(auth.member), row.totp_pending_cipher);
    } catch {
      return applyCookies(error(500, "Could not read pending authenticator setup"), rlCookie);
    }

    // Optional client secret must match the server-bound enrollment (compat with older UI).
    const clientSecret = String(body.secret || "")
      .trim()
      .replace(/\s+/g, "")
      .toUpperCase();
    if (clientSecret && !safeEqual(clientSecret, pendingSecret)) {
      return applyCookies(
        error(400, "Something went wrong. Start setting up the authenticator again."),
        rlCookie
      );
    }

    const step = matchTotpStep(pendingSecret, code);
    if (step === null) {
      return applyCookies(
        error(400, "That code is not right. Check your authenticator app and try again."),
        rlCookie
      );
    }

    const recoveryCodes = generateRecoveryCodes(8);
    const storedSecret = await secretToStore(memberPlace(auth.member), pendingSecret, auth.member.household_id);
    await sql(
      `update household_members
       set totp_secret = $1,
           totp_enabled_at = now(),
           totp_last_step = $5,
           totp_recovery_hashes = $2::jsonb,
           totp_pending_cipher = null,
           totp_pending_expires_at = null,
           updated_at = now()
       where household_id = $4 and id = $3`,
      [storedSecret, JSON.stringify(hashRecoveryCodes(recoveryCodes)), auth.member.id, household(), step]
    );

    const passkeys = await passkeysLeftWords(auth.member.id);
    return applyCookies(
      json({
        ok: true,
        mfaEnabled: true,
        passkeys,
        recoveryCodes,
        message: `Authenticator turned on. Keep these backup codes somewhere safe. You will only see them once. ${passkeys}`.trim(),
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not turn on the authenticator. Try again."), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/mfa/enable" });
