import { wrapApi } from "../../lib/apiRoute.js";
import { APP_TRIES, checkAppOwner, createAppSession, logConsole, recentFailures } from "../../lib/appOwner.js";
import { normalizeEmail } from "../../lib/auth.js";
import { rememberConsoleDeviceQuietly, takeConsoleDeviceTry } from "../../lib/consoleDevice.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, readJson } from "../../lib/http.js";
import { hashExtra, takeGlobalToken, takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";

const WRONG = "Incorrect email, password or code";

/** Email, password and a fresh authenticator code, all three, every time. */
async function postHandler(request) {
  let cookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const body = await readJson(request);
    const email = normalizeEmail(body?.email);
    const password = String(body?.password || "");
    const code = String(body?.code || "").trim();
    if (!email || !password || !code || password.length > 128 || email.length > 254) {
      return error(400, "Enter the email, the password and a code");
    }
    const limit = await takeToken(request, { label: "console-login", max: APP_TRIES, windowMs: 15 * 60 * 1000 });
    cookie = limit.setCookie || "";
    // Every try costs a slow password check, so all callers together get a ceiling as well.
    // A stranger can use that ceiling up, so a device that has signed in here before is not held back by it.
    const known = limit.ok && (await takeConsoleDeviceTry(request));
    const everyone = limit.ok && !known ? await takeGlobalToken({ label: "console-login", max: 200, windowMs: 15 * 60 * 1000 }) : limit;
    if (!limit.ok || !everyone.ok || (await recentFailures(email)) >= APP_TRIES) {
      return applyCookies(error(429, "Too many tries. Try again in 15 minutes.", { retryAfterSec: limit.retryAfterSec || everyone.retryAfterSec || 15 * 60 }), cookie);
    }
    const checked = await checkAppOwner({ email, password, code });
    if (checked !== true) {
      // Tries at other emails are not kept: the log cannot be emptied, so strangers must not be able to fill it.
      if (checked) await logConsole({ action: "sign_in_failed", detail: { email: hashExtra(email), wrong: checked } });
      return applyCookies(error(401, WRONG), cookie);
    }
    const session = await createAppSession();
    await logConsole({ action: "signed_in" });
    return applyCookies(json({ ok: true }, 200, { "set-cookie": session.cookie }), cookie, await rememberConsoleDeviceQuietly(request));
  } catch {
    return applyCookies(error(500, "Could not sign in"), cookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/console/login" });
