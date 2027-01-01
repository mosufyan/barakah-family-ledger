import { publicMember, requireMember } from "../../lib/auth.js";
import { AVATAR_MAX_CHARS } from "../../lib/avatar.js";
import { sanitizeAvatarDataUrl } from "../../lib/avatarSanitize.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { household, sql } from "../../lib/db.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { sealedText } from "../../lib/vault.js";
import { wrapApi } from "../../lib/apiRoute.js";

/** Body must fit JSON wrapper around a ≤96KiB data URL. */
/** The most this route is sent. The router takes little from everyone else, as it reads before the sign-in is checked. */
export const BODY_MAX_BYTES = AVATAR_MAX_CHARS + 4096;

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "avatar-set",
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

    const body = await readJson(request, { maxBytes: BODY_MAX_BYTES });
    if (!body) return applyCookies(error(400, "That photo is too big. Choose a smaller one."), rlCookie);
    const avatarData = sanitizeAvatarDataUrl(body.avatarData);
    if (!avatarData) {
      return applyCookies(
        error(400, "Avatar must be a JPEG or WebP image under 96 KB"),
        rlCookie
      );
    }

    await sql(
      `update household_members set avatar_data = $2, updated_at = now() where household_id = $3 and id = $1`,
      [auth.member.id, await sealedText(`avatar:${auth.member.id}`, avatarData), household()]
    );
    const rows = await sql(`select * from household_members where household_id = $2 and id = $1 limit 1`, [
      auth.member.id, household(),
    ]);
    return applyCookies(
      json({
        ok: true,
        member: publicMember(rows[0]),
        message: "Profile photo updated",
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not update profile photo"), rlCookie);
  }
}

async function deleteHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "avatar-clear",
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

    await sql(
      `update household_members set avatar_data = null, updated_at = now() where household_id = $2 and id = $1`,
      [auth.member.id, household()]
    );
    const rows = await sql(`select * from household_members where household_id = $2 and id = $1 limit 1`, [
      auth.member.id, household(),
    ]);
    return applyCookies(
      json({
        ok: true,
        member: publicMember(rows[0]),
        message: "Profile photo removed",
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not remove profile photo"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/avatar" });
export const DELETE = wrapApi(deleteHandler, { route: "/api/auth/avatar" });
