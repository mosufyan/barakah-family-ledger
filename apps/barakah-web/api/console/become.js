import { wrapApi } from "../../lib/apiRoute.js";
import { APP_PASSWORD_MIN, appOwnerRow, freshStep, logConsole } from "../../lib/appOwner.js";
import { hashPassword, requireMember } from "../../lib/auth.js";
import { CONSOLE_PLACE, memberPlace, readSecret, secretToStore } from "../../lib/authenticatorSecret.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { sql, withTransaction } from "../../lib/db.js";
import { FOUNDING } from "../../lib/households.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { seal } from "../../lib/personal.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";

/**
 * The founding household's owner becomes the Barakah admin, once, with a fresh authenticator code
 * and a separate, long password. The console keeps the same authenticator.
 */
async function postHandler(request) {
  let cookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const { member } = auth;
    if (member.household_id !== FOUNDING || !member.totp_secret || !member.totp_enabled_at) {
      return error(403, "Only the first household's owner, with an authenticator, can do this");
    }
    const limit = await takeToken(request, { label: "console-become", max: 5, windowMs: 15 * 60 * 1000, extra: member.id });
    cookie = limit.setCookie || "";
    if (!limit.ok) return applyCookies(rateLimited(limit.retryAfterSec), cookie);
    const body = await readJson(request);
    const password = String(body?.password || "");
    if (password.length < APP_PASSWORD_MIN || password.length > 128) {
      return applyCookies(error(400, `Choose a console password of at least ${APP_PASSWORD_MIN} characters`), cookie);
    }
    if ((await sql(`select 1 from app_owners where id = 1`)).length) return applyCookies(error(409, "There is already a Barakah admin"), cookie);
    const step = freshStep(member.totp_secret, body?.code, member.totp_last_step, memberPlace(member));
    if (step === null) return applyCookies(error(401, "That code is not right. Use a new one."), cookie);
    const sealed = await seal("appOwner", { id: 1 }, { email: member.email });
    // The same authenticator, written for the console: a member's sealed secret opens only as theirs.
    const secret = await secretToStore(CONSOLE_PLACE, readSecret(memberPlace(member), member.totp_secret));
    const made = await withTransaction(async (query) => {
      const taken = await query(
        `update household_members set totp_last_step = $1 where id = $2 and household_id = $3 and (totp_last_step is null or totp_last_step < $1) returning id`,
        [step, member.id, member.household_id]
      );
      if (!taken.length) return "code";
      const rows = await query(
        `insert into app_owners (id, personal, password_hash, totp_secret, totp_last_step) values (1, $1, $2, $3, $4) on conflict (id) do nothing returning id`,
        [sealed.personal, hashPassword(password), secret, step]
      );
      if (!rows.length) return "taken";
      await logConsole({ action: "became_app_owner", householdId: FOUNDING, memberId: member.id }, query);
      return "ok";
    });
    if (made === "code") return applyCookies(error(401, "That code is not right. Use a new one."), cookie);
    if (made === "taken") return applyCookies(error(409, "There is already a Barakah admin"), cookie);
    return applyCookies(json({ ok: true }), cookie);
  } catch {
    return applyCookies(error(500, "Could not set up the console"), cookie);
  }
}

/** Whether this person may still become the Barakah admin: the first household's owner, with an authenticator, while there is none. */
async function getHandler(request) {
  try {
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const { member } = auth;
    const noStore = { "cache-control": "no-store" };
    if (member.household_id !== FOUNDING) return json({ ok: true, available: false, console: false }, 200, noStore);
    const owner = await appOwnerRow();
    return json({
      ok: true,
      available: !owner,
      needsAuthenticator: !owner && !(member.totp_secret && member.totp_enabled_at),
      // Only the Barakah admin's own phone offers the console; it still asks for the console password and a code.
      console: Boolean(owner) && owner.email === member.email,
    }, 200, noStore);
  } catch {
    return error(500, "Could not check");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/become" });
export const POST = wrapApi(postHandler, { route: "/api/console/become" });
