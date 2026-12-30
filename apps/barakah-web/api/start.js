import { wrapApi } from "../lib/apiRoute.js";
import { logConsole } from "../lib/appOwner.js";
import { createSession, findMemberByEmail, hashPassword, hashToken, newId, normalizeEmail } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { withTransaction } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { sealWith } from "../lib/personal.js";
import { openStart } from "../lib/starts.js";
import { validateName, validatePassword } from "../lib/validate.js";

const GONE = "This link has already been used, has run out, or was withdrawn. Ask for a new one.";
const limited = (limit) => applyCookies(rateLimited(limit.retryAfterSec), limit.setCookie || "");

/** Whether a start link still works, and what household it starts. */
async function getHandler(request) {
  try {
    const limit = await takeToken(request, { label: "start-check", max: 20, windowMs: 15 * 60 * 1000 });
    if (!limit.ok) return limited(limit);
    // Sent in a header so the link's secret is not written to request logs; an older page still sends it in the address.
    const start = await openStart(request.headers.get("x-start-token") || new URL(request.url).searchParams.get("token"));
    if (!start) return applyCookies(error(410, GONE), limit.setCookie || "");
    return applyCookies(json({ ok: true, householdName: start.household_name }, 200, { "cache-control": "no-store" }), limit.setCookie || "");
  } catch {
    return error(500, "Could not check the link");
  }
}

/** Starts the household: its owner is the person the link was made for. */
async function postHandler(request) {
  let cookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const limit = await takeToken(request, { label: "start-use", max: 10, windowMs: 15 * 60 * 1000 });
    cookie = limit.setCookie || "";
    if (!limit.ok) return limited(limit);
    const body = await readJson(request);
    const start = await openStart(body?.token);
    if (!start) return applyCookies(error(410, GONE), cookie);
    const email = normalizeEmail(body?.email);
    if (email !== start.email) return applyCookies(error(400, "Use the email address this link was sent to"), cookie);
    const name = validateName(body?.name);
    if (!name.ok) return applyCookies(error(400, name.message), cookie);
    const password = validatePassword(body?.password);
    if (!password.ok) return applyCookies(error(400, password.message), cookie);
    if (await findMemberByEmail(email)) return applyCookies(error(409, "That email already has an account. Sign in instead."), cookie);

    const memberId = newId();
    const household = await withTransaction(async (query) => {
      const claimed = await query(
        `update app_starts set used_at = now()
         where token_hash = $1 and used_at is null and withdrawn_at is null and expires_at > now() returning id`,
        [hashToken(String(body.token))]
      );
      if (!claimed.length) return null;
      const id = await createHousehold({ name: start.household_name }, query);
      // A household made this moment has no recovery key yet; its first one seals this again for it.
      const sealed = sealWith("member", { id: memberId, home: id }, { email, name: name.name || email.split("@")[0] });
      await query(
        `insert into household_members (id, personal, email_index, password_hash, role, auth_provider, household_id)
         values ($1, $2, $3, $4, 'owner', 'password', $5)`,
        [memberId, sealed.personal, sealed.index, hashPassword(String(body.password)), id]
      );
      await query(`update app_starts set used_by_household = $1 where id = $2`, [id, start.id]);
      await logConsole({ action: "start_used", householdId: id, memberId, detail: { start: start.id } }, query);
      return id;
    }).catch((reason) => {
      if (/unique|duplicate/i.test(String(reason?.message))) return "taken";
      throw reason;
    });
    if (household === "taken") return applyCookies(error(409, "That email already has an account. Sign in instead."), cookie);
    if (!household) return applyCookies(error(410, GONE), cookie);
    const session = await createSession(memberId);
    return applyCookies(json({ ok: true, householdId: household }, 201, { "set-cookie": session.cookie }), cookie);
  } catch {
    return applyCookies(error(500, "Could not start the household"), cookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/start" });
export const POST = wrapApi(postHandler, { route: "/api/start" });
