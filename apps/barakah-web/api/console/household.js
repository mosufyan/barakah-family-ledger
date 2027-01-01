import { wrapApi } from "../../lib/apiRoute.js";
import { logConsole, requireAppOwner } from "../../lib/appOwner.js";
import { destroyAllSessionsForMember } from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { sql, insideHousehold } from "../../lib/db.js";
import { startHandover, stopHandover } from "../../lib/handover.js";
import { PER_DAY_MAX, allowanceProblem, appOwnerOwn, appOwnerSettings, cleanAllowance, differences, householdDefaults, onlyChanged, saveAppOwnerSettings, shownBefore } from "../../lib/householdControls.js";
import { isHouseholdId } from "../../lib/db.js";
import { error, json, readJson } from "../../lib/http.js";
import { removeAllPasskeys } from "../../lib/passkeys.js";
import { columns, withDetails } from "../../lib/personal.js";

const ACTIONS = new Set(["pause", "resume", "pause-member", "resume-member", "sign-out", "require-setup", "features", "assistant-limits", "allowance", "handover", "stop-handover"]);

async function memberOf(home, memberId) {
  const rows = await sql(`select id, role from household_members where household_id = $1 and id = $2`, [home, String(memberId || "")]);
  return rows[0] || null;
}

/** One thing the Barakah admin does to one household. Each is logged where the household can see it. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const body = await readJson(request);
    const action = String(body?.action || "");
    if (!ACTIONS.has(action)) return error(400, "Unknown action");
    const home = String(body?.id || "");
    if (!isHouseholdId(home) || !(await sql(`select 1 from households where id = $1`, [home])).length) {
      return error(404, "That household was not found");
    }
    const needsMember = ["pause-member", "resume-member", "require-setup"].includes(action) || (action === "sign-out" && body?.memberId);
    const member = needsMember ? await memberOf(home, body.memberId) : null;
    if (needsMember && !member) return error(404, "That person is not in this household");
    const log = (detail = {}) => logConsole({ action, householdId: home, memberId: member?.id || null, detail });

    switch (action) {
      case "pause":
      case "resume":
        await sql(
          `update households set status = $2, paused_at = case when $2 = 'paused' then now() else null end where id = $1`,
          [home, action === "pause" ? "paused" : "active"]
        );
        break;
      case "pause-member":
      case "resume-member":
        await sql(`update household_members set status = $3, updated_at = now() where household_id = $1 and id = $2`, [home, member.id, action === "pause-member" ? "paused" : "active"]);
        if (action === "pause-member") await destroyAllSessionsForMember(member.id);
        break;
      case "sign-out":
        if (member) {
          await destroyAllSessionsForMember(member.id);
        } else {
          for (const row of await sql(`select id from household_members where household_id = $1`, [home])) await destroyAllSessionsForMember(row.id);
        }
        break;
      case "require-setup":
        await sql(
          `update household_members
           set totp_secret = null, totp_enabled_at = null, totp_recovery_hashes = '[]'::jsonb,
               totp_pending_cipher = null, totp_pending_expires_at = null, totp_last_step = null, updated_at = now()
           where household_id = $1 and id = $2`,
          [home, member.id]
        );
        await insideHousehold(home, () => removeAllPasskeys(member.id));
        await destroyAllSessionsForMember(member.id);
        break;
      case "features": {
        if (typeof body.assistant !== "boolean" || typeof body.shares !== "boolean") return error(400, "Say on or off for the assistant and for sharing");
        await saveAppOwnerSettings(home, { assistant: body.assistant, shares: body.shares });
        await log({ assistant: body.assistant, shares: body.shares });
        return json({ ok: true });
      }
      case "assistant-limits": {
        const perDay = body.perDay;
        if (!Number.isInteger(perDay) || perDay < 0 || perDay > PER_DAY_MAX) return error(400, `Choose a daily limit from 0 to ${PER_DAY_MAX}`);
        await saveAppOwnerSettings(home, { perDay });
        await log({ perDay });
        return json({ ok: true });
      }
      case "allowance": {
        // Which assistant features, languages and daily limits this household may have.
        if (body.allowance?.reset === true) {
          await insideHousehold(home, () => sql(`delete from household_settings where household_id = $1 and key = 'app_owner'`, [home]));
          await log({ reset: true });
          return json({ ok: true, allowance: await appOwnerSettings(home), own: {} });
        }
        if (body.replace === true) {
          // The console's whole form: only what differs from the defaults is kept for this household.
          if (allowanceProblem(body.allowance) && Object.keys(body.allowance || {}).length) return error(400, allowanceProblem(body.allowance));
          const was = shownBefore(body), sent = body.allowance || {};
          const kept = differences(was ? onlyChanged(await appOwnerSettings(home), was, sent) : sent, await householdDefaults());
          const allowance = await saveAppOwnerSettings(home, kept, { replace: true });
          await log(kept);
          return json({ ok: true, allowance, own: await appOwnerOwn(home) });
        }
        const problem = allowanceProblem(body.allowance);
        if (problem) return error(400, problem);
        const patch = cleanAllowance(body.allowance, { sparse: true });
        const allowance = await saveAppOwnerSettings(home, patch);
        await log(patch);
        return json({ ok: true, allowance, own: await appOwnerOwn(home) });
      }
      case "handover": {
        if (body.confirm !== true) return error(400, "Confirm the handover");
        const to = await memberOf(home, body.toMemberId);
        if (!to) return error(404, "That person is not in this household");
        if (to.role === "owner") return error(400, "That person already owns the household");
        const [owner] = await sql(`select id from household_members where household_id = $1 and role = 'owner'`, [home]);
        if ((await startHandover(home, { fromMember: owner?.id || null, toMember: to.id })) === "busy") return error(409, "A handover is already on its way");
        await logConsole({ action, householdId: home, memberId: to.id });
        return json({ ok: true });
      }
      case "stop-handover":
        if (!(await stopHandover(home))) return error(404, "There is no handover to stop");
        break;
    }
    await log();
    return json({ ok: true });
  } catch {
    return error(500, "Could not do that");
  }
}

/** A household's people, by name and role: what the Barakah admin needs to pick someone. Never an email. */
async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const home = new URL(request.url).searchParams.get("id") || "";
    if (!isHouseholdId(home) || !(await sql(`select 1 from households where id = $1`, [home])).length) {
      return error(404, "That household was not found");
    }
    const rows = await sql(
      `select role, status, totp_enabled_at is not null as authenticator, ${columns("member")} from household_members
       where household_id = $1 order by case role when 'owner' then 0 when 'editor' then 1 when 'contributor' then 2 else 3 end, created_at`,
      [home]
    );
    return json({
      ok: true,
      allowance: await appOwnerSettings(home),
      own: await appOwnerOwn(home),
      defaults: await householdDefaults(),
      people: rows.map((row) => withDetails("member", row)).map((r) => ({ id: r.id, name: String(r.name || "").slice(0, 80) || `A ${r.role}`, role: r.role, status: r.status, authenticator: Boolean(r.authenticator) })),
    }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the people");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/household" });
export const POST = wrapApi(postHandler, { route: "/api/console/household" });
