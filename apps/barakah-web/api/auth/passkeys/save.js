import { wrapApi } from "../../../lib/apiRoute.js";
import { requireMember } from "../../../lib/auth.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { BAD_BODY_MESSAGE, error, json, rateLimited, readJson } from "../../../lib/http.js";
import { PASSKEYS_MOST, finishAdding, tellPasskeyChange } from "../../../lib/passkeys.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";

const PROBLEMS = {
  late: [400, "That took too long. Start adding the passkey again."],
  refused: [400, "That passkey could not be checked. Start adding it again."],
  "cannot-keep": [400, "That device cannot keep a passkey. Try your phone, your computer or a password manager."],
  full: [409, `You can have up to ${PASSKEYS_MOST} passkeys. Remove one first.`],
  known: [409, "That passkey was already added."],
};

/** Second half of adding a passkey: the device's answer to the question from /api/auth/passkeys/add. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "passkey-save", max: 15, windowMs: 15 * 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const body = await readJson(request);
    if (!body) return reply(error(400, BAD_BODY_MESSAGE));
    const { passkey, problem } = await finishAdding(auth.member, body);
    if (problem) return reply(error(...PROBLEMS[problem]));
    await tellPasskeyChange(auth.member, { added: true, name: passkey.name, theme: body.theme });
    return reply(json({ ok: true, passkey }));
  } catch {
    return error(500, "Could not add the passkey. Try again.");
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/passkeys/save" });
