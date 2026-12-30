import { wrapApi } from "../../lib/apiRoute.js";
import {
  appOwnerRow,
  confirmOwnAuthenticator,
  hasOwnAuthenticator,
  logConsole,
  recoveryCodesLeft,
  requireAppOwner,
  startOwnAuthenticator,
  useConsoleCode,
} from "../../lib/appOwner.js";
import { passwordMatches } from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { sql } from "../../lib/db.js";
import { NOT_SET_UP_MESSAGE, error, json, readJson, rateLimited } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { totpEncryptionConfigured } from "../../lib/totpCrypto.js";

const noStore = { "cache-control": "no-store" };

/** Whether the console has its own authenticator, and how many recovery codes are left. Never the secret. */
async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const row = await appOwnerRow();
    return json({ ok: true, own: hasOwnAuthenticator(row), recoveryCodesLeft: recoveryCodesLeft(row) }, 200, noStore);
  } catch {
    return error(500, "Could not check the console's authenticator");
  }
}

/**
 * Sets up the console's own authenticator, in two steps, both inside a full console sign-in:
 *   start    the console password again (and, to replace one already set up, a code from it or a
 *            recovery code); answers with the new secret and its QR code, this once
 *   confirm  a code from the new authenticator; answers with the recovery codes, this once
 * After that the console no longer takes the founding owner's codes.
 */
async function postHandler(request) {
  let cookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "console-authenticator", max: 10, windowMs: 15 * 60 * 1000 });
    cookie = limit.setCookie || "";
    if (!limit.ok) return applyCookies(rateLimited(limit.retryAfterSec), cookie);
    if (!totpEncryptionConfigured()) return applyCookies(error(503, NOT_SET_UP_MESSAGE), cookie);

    const body = await readJson(request);
    const step = String(body?.step || "");
    const code = String(body?.code || "").trim().slice(0, 40);

    if (step === "start") {
      const row = await appOwnerRow();
      // A console left open on a desk must not be enough to bind someone else's authenticator.
      if (!passwordMatches(String(body?.password || "").slice(0, 128), row?.password_hash)) {
        // 403, not 401: the console sign-in itself is still good, and the page stays where it is.
        return applyCookies(error(403, "Incorrect console password"), cookie);
      }
      if (hasOwnAuthenticator(row) && !(await useConsoleCode(row, code))) {
        await logConsole({ action: "authenticator_refused" });
        return applyCookies(error(403, "To replace the console's authenticator, enter a new code from it, or a recovery code."), cookie);
      }
      const made = await startOwnAuthenticator(auth.owner.email);
      await logConsole({ action: "authenticator_started" });
      return applyCookies(json({ ok: true, ...made }, 200, noStore), cookie);
    }

    if (step === "confirm") {
      if (!code) return applyCookies(error(400, "Enter the code from the new authenticator"), cookie);
      const done = await confirmOwnAuthenticator(code);
      if (done.problem) return applyCookies(error(400, done.problem), cookie);
      // Any other console sign-in that was open ends now: it was made with the old authenticator.
      await sql(`delete from app_owner_sessions where id <> $1`, [auth.sessionId]);
      await logConsole({ action: "authenticator_set" });
      return applyCookies(json({ ok: true, recoveryCodes: done.recoveryCodes }, 200, noStore), cookie);
    }

    return applyCookies(error(400, "That did not work. Try again."), cookie);
  } catch {
    return applyCookies(error(500, "Could not set up the console's authenticator"), cookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/authenticator" });
export const POST = wrapApi(postHandler, { route: "/api/console/authenticator" });
