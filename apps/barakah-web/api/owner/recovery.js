import { wrapApi } from "../../lib/apiRoute.js";
import { requireMember } from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { DataLocked } from "../../lib/dataCrypto.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { readLedgerRow } from "../../lib/ledgerStore.js";
import { logEvent } from "../../lib/observability.js";
import { takeToken } from "../../lib/rateLimit.js";
import { confirmMember, refusal } from "../../lib/reauth.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { recordSecurityEvent } from "../../lib/securityEvents.js";
import { makeRecovery, recoveryStatus, useRecovery } from "../../lib/vault.js";

/** The key that opens the household's stored data if this server ever loses its own. Owner only. */
async function start(request, label, max) {
  const auth = await requireMember(request, { roles: ["owner"] });
  if (auth.error) return { stop: error(auth.error.status, auth.error.message) };
  const limit = await takeToken(request, { label, max, windowMs: 15 * 60 * 1000, extra: auth.member.id });
  const reply = (response) => applyCookies(response, limit.setCookie || "");
  if (!limit.ok) return { stop: reply(rateLimited(limit.retryAfterSec)) };
  return { member: auth.member, reply };
}

async function getHandler(request) {
  try {
    const { stop, reply } = await start(request, "recovery-get", 120);
    if (stop) return stop;
    const locked = await readLedgerRow().then(() => false, (reason) => {
      if (reason instanceof DataLocked) return true;
      throw reason;
    });
    return reply(json({ ok: true, locked, ...(await recoveryStatus()) }));
  } catch {
    return error(500, "Could not check recovery");
  }
}

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const { stop, member, reply } = await start(request, "recovery-post", 10);
    if (stop) return stop;
    const body = await readJson(request);
    if (!body) return reply(error(400, "Something went wrong sending that. Try again."));

    if (body.action === "create") {
      const problem = await confirmMember(member, body);
      if (problem) return reply(refusal(problem));
      await readLedgerRow(); // A new key is worthless while the data cannot be opened.
      const code = await makeRecovery(member.id);
      await recordSecurityEvent({ kind: "recovery_key_made", memberId: member.id, subject: member.id });
      return reply(json({ ok: true, code, ...(await recoveryStatus()) }));
    }
    if (body.action === "unlock") {
      const done = await useRecovery(String(body.code || "").slice(0, 120));
      await recordSecurityEvent({ kind: done ? "recovery_key_used" : "recovery_key_failed", memberId: member.id, subject: member.id });
      if (!done) return reply(error(400, "That is not this household's recovery key. Check it for typing mistakes."));
      logEvent("warn", "data_recovered", done);
      return reply(json({ ok: true, ...done }));
    }
    return reply(error(400, "Choose create or unlock"));
  } catch (reason) {
    if (reason instanceof DataLocked) return error(503, "Your data is locked. Unlock it with the recovery key first.", { code: "data_locked" });
    return error(500, "Could not use recovery");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/owner/recovery" });
export const POST = wrapApi(postHandler, { route: "/api/owner/recovery" });
