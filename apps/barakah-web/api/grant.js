import { wrapApi } from "../lib/apiRoute.js";
import { memberHasMfa, requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { household } from "../lib/db.js";
import { GRANT_HOURS, GRANT_LENGTHS, declineAsk, endGrants, giveGrant, helpOf, maybeRunGrantReminders } from "../lib/grants.js";
import { error, json, rateLimited, readJson } from "../lib/http.js";
import { finishSigningIn, startSigningIn } from "../lib/passkeys.js";
import { confirmMember, refusal } from "../lib/reauth.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { recordSecurityEvent } from "../lib/securityEvents.js";

/*
 * What the Barakah admin may see or change. Only the household's owner gives Family and Zakat. Anyone gives
 * their own Daily, and it is always the signed-in person's own.
 */

const NO_STORE = { "cache-control": "no-store" };
const answer = async (member, more = {}) => json({ ok: true, ...(await helpOf(member)), ...more }, 200, NO_STORE);

/** Who may give or stop this. @returns {Response | null} */
function notTheirs(member, what, person) {
  if (what !== "family" && what !== "daily") return error(400, "Choose Family or your Daily");
  if (what === "family" && member.role !== "owner") return error(403, "Only the household's owner can choose this");
  if (person !== undefined && person !== null && (what !== "daily" || person !== member.id)) return error(403, "Each person chooses only for their own Daily");
  return null;
}

/** Access without an end needs a passkey, or the password and the authenticator, at that moment. */
async function proofProblem(member, body) {
  if (body.passkey && typeof body.passkey === "object") {
    const done = await finishSigningIn({ token: body.passkey.token, response: body.passkey.response, proofOf: member.id });
    if (!done.problem) return null;
    return error(401, done.problem === "late" ? "That took too long. Try again." : "That passkey did not work. Try again, or use your authenticator.");
  }
  // A password alone is not enough here.
  if (!memberHasMfa(member)) return error(403, "Set up your authenticator or a passkey first, under Sign-in and security");
  const problem = await confirmMember(member, { password: body.password, code: body.code });
  return problem ? refusal(problem) : null;
}

/** What is open for Family, for this person's own Daily, and what they are asked for. */
async function getHandler(request) {
  try {
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    await maybeRunGrantReminders();
    return await answer(auth.member);
  } catch {
    return error(500, "Could not load the grant");
  }
}

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const { member } = auth;
    const sent = await readJson(request);
    const body = sent && typeof sent === "object" ? sent : {};
    if (body.question === true) {
      // Asked on its own: with anything else beside it, it is not clear what was meant.
      if (Object.keys(body).some((key) => key !== "question" && key !== "app")) return error(400, "Something went wrong sending that. Try again.");
      // What this person's passkey answers, to prove it is them.
      const limit = await takeToken(request, { label: "grant-passkey", max: 30, windowMs: 15 * 60 * 1000, extra: member.id });
      return applyCookies(limit.ok ? json({ ok: true, ...(await startSigningIn(member.id, { app: body.app === true })) }, 200, NO_STORE) : rateLimited(limit.retryAfterSec), limit.setCookie || "");
    }
    // An app from before the choices sends only the hours, and means the yearly totals.
    const old = !("what" in body);
    const what = old ? "family" : body.what;
    const refused = notTheirs(member, what, body.person);
    if (refused) return refused;

    if (body.answer !== undefined) {
      if (body.answer !== "no") return error(400, "Something went wrong sending that. Try again.");
      await declineAsk(household(), { what, person: what === "daily" ? member.id : null });
      return await answer(member);
    }

    const can = old ? "totals" : body.can;
    if (!old && can !== "view" && can !== "edit") return error(400, "Choose View only, or View and edit");
    const noEnd = !old && body.untilOff === true;
    if (noEnd && can !== "view") return error(400, "Access to edit always needs an end");
    // A number only: true, "24" or [24] would otherwise pass as one.
    const hours = typeof body.hours === "number" ? body.hours : NaN;
    if (noEnd ? "hours" in body : !(old ? GRANT_HOURS : GRANT_LENGTHS[can]).includes(hours)) {
      return error(400, old ? "Choose 1 hour, 1 day or 7 days" : can === "edit" ? "Choose 1 hour, 24 hours or 7 days" : "Choose how long from the list");
    }
    if (noEnd) {
      const problem = await proofProblem(member, body);
      if (problem) return problem;
    }
    const made = await giveGrant(household(), { memberId: member.id, what, can, hours: noEnd ? null : hours });
    await recordSecurityEvent({ kind: old ? "grant_given" : `${what}_${can}_given`, memberId: member.id, subject: noEnd ? "until off" : String(hours) });
    return await answer(member, { until: made.until });
  } catch {
    return error(500, "Could not give the grant");
  }
}

async function deleteHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const { member } = auth;
    const asked = new URL(request.url).searchParams;
    const what = asked.get("what") ?? "family";
    const refused = notTheirs(member, what, asked.get("person"));
    if (refused) return refused;
    const ended = await endGrants(household(), { what, person: what === "daily" ? member.id : null });
    if (ended) await recordSecurityEvent({ kind: ended === "totals" ? "grant_stopped" : `${what}_access_stopped`, memberId: member.id });
    return await answer(member);
  } catch {
    return error(500, "Could not stop the grant");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/grant" });
export const POST = wrapApi(postHandler, { route: "/api/grant" });
export const DELETE = wrapApi(deleteHandler, { route: "/api/grant" });
