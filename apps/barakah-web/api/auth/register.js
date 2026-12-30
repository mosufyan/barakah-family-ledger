import {
  createSession,
  findMemberByEmail,
  findOpenInviteByToken,
  hashPassword,
  newId,
  normalizeEmail,
  publicMember,
} from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { sql, withTransaction } from "../../lib/db.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { seal } from "../../lib/personal.js";
import { rememberDeviceQuietly } from "../../lib/knownDevice.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { validateEmail, validateName, validatePassword, validateToken } from "../../lib/validate.js";
import { wrapApi } from "../../lib/apiRoute.js";

/** Accept an invite: create member with invited role. */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;

    const limit = await takeToken(request, {
      label: "auth-register",
      max: 8,
      windowMs: 60 * 60 * 1000,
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
    const tokenCheck = validateToken(body.inviteToken || body.token);
    if (!tokenCheck.ok) return applyCookies(error(400, "This invite has expired or was already used. Ask for a new one."), rlCookie);
    const passwordCheck = validatePassword(body.password);
    if (!passwordCheck.ok) return applyCookies(error(400, passwordCheck.message), rlCookie);
    const nameCheck = validateName(body.name);
    if (!nameCheck.ok) return applyCookies(error(400, nameCheck.message), rlCookie);

    const invite = await findOpenInviteByToken(tokenCheck.token);
    if (!invite) return applyCookies(error(400, "This invite has expired or was already used. Ask for a new one."), rlCookie);

    const emailCheck = validateEmail(body.email || invite.email);
    if (!emailCheck.ok) return applyCookies(error(400, emailCheck.message), rlCookie);
    if (emailCheck.email !== normalizeEmail(invite.email)) {
      return applyCookies(
        error(400, "Use the email address this invite was sent for"),
        rlCookie
      );
    }
    if (await findMemberByEmail(emailCheck.email)) {
      return applyCookies(
        error(409, "An account with this email already exists. Sign in instead."),
        rlCookie
      );
    }

    const id = newId();
    const sealed = await seal("member", { id, home: invite.household_id }, {
      email: emailCheck.email,
      name: nameCheck.name || invite.name || emailCheck.email.split("@")[0],
    });
    try {
      await withTransaction(async (query) => {
        const claimed = await query(
          `update household_invites
           set accepted_at = now()
           where household_id = $2 and id = $1
             and accepted_at is null
             and revoked_at is null
             and expires_at > now()
           returning id`,
          [invite.id, invite.household_id]
        );
        if (!claimed[0]) {
          const err = new Error("invite-used");
          err.code = "INVITE_USED";
          throw err;
        }
        await query(
          `insert into household_members (id, personal, email_index, password_hash, role, auth_provider, household_id)
           values ($1, $2, $3, $4, $5, 'password', $6)`,
          [
            id,
            sealed.personal,
            sealed.index,
            hashPassword(String(body.password || "")),
            invite.role,
            invite.household_id,
          ]
        );
      });
    } catch (err) {
      if (err?.code === "INVITE_USED") {
        return applyCookies(error(400, "This invite has expired or was already used. Ask for a new one."), rlCookie);
      }
      const msg = String(err?.message || err || "");
      if (/unique|duplicate/i.test(msg)) {
        return applyCookies(
          error(409, "An account with this email already exists. Sign in instead."),
          rlCookie
        );
      }
      throw err;
    }

    const session = await createSession(id);
    const member = (await sql("select * from household_members where household_id = $2 and id = $1", [id, invite.household_id]))[0];
    return applyCookies(
      json(
        { ok: true, member: publicMember(member) },
        201,
        { "set-cookie": session.cookie }
      ),
      rlCookie,
      await rememberDeviceQuietly(request, id)
    );
  } catch {
    return applyCookies(error(500, "Could not register"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/register" });
