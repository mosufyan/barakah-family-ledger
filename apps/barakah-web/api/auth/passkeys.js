import { wrapApi } from "../../lib/apiRoute.js";
import { requireMember } from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { failed } from "../../lib/dataCrypto.js";
import { BAD_BODY_MESSAGE, error, json, rateLimited, readJson } from "../../lib/http.js";
import { PASSKEYS_MOST, listPasskeys, passkeyName, removePasskey, renamePasskey, tellPasskeyChange } from "../../lib/passkeys.js";
import { takeToken } from "../../lib/rateLimit.js";
import { confirmMember, refusal } from "../../lib/reauth.js";
import { applyCookies } from "../../lib/responseHeaders.js";

const NOT_FOUND = "That passkey was not found. Reload the page.";

/** The signed-in person's own passkeys. Nobody sees another person's, the household's owner included. */
async function getHandler(request) {
  try {
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "passkey-list", max: 60, windowMs: 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    return reply(json({ ok: true, passkeys: await listPasskeys(auth.member.id), most: PASSKEYS_MOST }));
  } catch (reason) {
    return failed(reason, "Could not load your passkeys. Try again.");
  }
}

/** A new name for one of the person's own passkeys. */
async function putHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "passkey-rename", max: 30, windowMs: 15 * 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const body = await readJson(request);
    if (!body || typeof body.id !== "string") return reply(error(400, BAD_BODY_MESSAGE));
    const name = passkeyName(body.name);
    if (!name) return reply(error(400, "Type a name for the passkey"));
    const kept = await renamePasskey(auth.member.id, body.id, name);
    return reply(kept === null ? error(404, NOT_FOUND) : json({ ok: true, name: kept }));
  } catch (reason) {
    return failed(reason, "Could not rename the passkey. Try again.");
  }
}

/** Takes away one of the person's own passkeys, after they prove it is them. */
async function deleteHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    // One count with the other places that ask for the password, so this is not a way to more guesses.
    const limit = await takeToken(request, { label: "confirm-member", max: 8, windowMs: 15 * 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const body = await readJson(request);
    if (!body || typeof body.id !== "string") return reply(error(400, BAD_BODY_MESSAGE));
    const problem = await confirmMember(auth.member, body);
    if (problem) return reply(refusal(problem));
    const name = await removePasskey(auth.member.id, body.id);
    if (name === null) return reply(error(404, NOT_FOUND));
    await tellPasskeyChange(auth.member, { added: false, name, theme: body.theme });
    return reply(json({ ok: true }));
  } catch {
    return error(500, "Could not remove the passkey. Try again.");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/auth/passkeys" });
export const PUT = wrapApi(putHandler, { route: "/api/auth/passkeys" });
export const DELETE = wrapApi(deleteHandler, { route: "/api/auth/passkeys" });
