import { beforeAll, describe, expect, it } from "vitest";
import { POST as act, GET as people } from "../api/console/household.js";
import { DELETE as stopFromHome, GET as handoverNow } from "../api/handover.js";
import { POST as createShareRoute } from "../api/shares.js";
import { GET as members } from "../api/members.js";
import { loadEffectiveAssistantPolicy, loadStoredAssistantPolicy } from "../lib/assistant/ask.js";
import { createAppSession } from "../lib/appOwner.js";
import { sql, withHousehold } from "../lib/db.js";
import { runDueHandovers } from "../lib/handover.js";
import { makeTwoHouseholds } from "./helpers/households.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

let a;
let b;
let app;
const ORIGIN = "http://localhost";
const doIt = (body, cookie = app) =>
  act(new Request(`${ORIGIN}/api/console/household`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, cookie }, body: JSON.stringify(body) }));
const status = async (home, role = "owner") => (await members(new Request(`${ORIGIN}/api/members`, { headers: { cookie: await home.cookie(role) } }))).status;
const logged = async (home, action) => ({
  console: (await sql(`select count(*)::int as n from app_console_log where household_id = $1 and action = $2`, [home.id, action]))[0].n,
  activity: (await sql(`select count(*)::int as n from security_events where household_id = $1 and kind = 'app_owner_action' and subject_hash = $2`, [home.id, action]))[0].n,
});
const DAY = 24 * 60 * 60 * 1000;

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  await sql(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'app@example.test', 'x', 'x') on conflict do nothing`);
  app = (await createAppSession()).cookie.split(";")[0];
}, 120_000);

describe("what the Barakah admin can do to a household", () => {
  it("needs the console sign-in and a household that exists", async () => {
    expect((await doIt({ id: a.id, action: "pause" }, await a.cookie("owner"))).status).toBe(401);
    expect((await doIt({ id: "h-nope", action: "pause" })).status).toBe(404);
    expect((await doIt({ id: a.id, action: "explode" })).status).toBe(400);
  });

  it("lists a household's people by name and role, never their email", async () => {
    const res = await people(new Request(`${ORIGIN}/api/console/household?id=${encodeURIComponent(a.id)}`, { headers: { cookie: app } }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.people.map((p) => p.role).sort()).toEqual(["contributor", "editor", "owner", "viewer"]);
    expect(Object.keys(body.people[0]).sort()).toEqual(["authenticator", "id", "name", "role", "status"]);
    expect(JSON.stringify(body)).not.toContain("@");
    expect((await people(new Request(`${ORIGIN}/api/console/household?id=h-nope`, { headers: { cookie: app } }))).status).toBe(404);
    expect((await people(new Request(`${ORIGIN}/api/console/household?id=${a.id}`, { headers: { cookie: await a.cookie("owner") } }))).status).toBe(401);
  });

  it("pauses and resumes a household, and logs both where the household sees them", async () => {
    expect((await doIt({ id: a.id, action: "pause" })).status).toBe(200);
    expect(await status(a)).toBe(423);
    expect(await status(b)).toBe(200);
    expect((await doIt({ id: a.id, action: "resume" })).status).toBe(200);
    expect(await status(a)).toBe(200);
    expect(await logged(a, "pause")).toEqual({ console: 1, activity: 1 });
    expect(await logged(a, "resume")).toEqual({ console: 1, activity: 1 });
  });

  it("pauses one person, signs people out, and asks for a new authenticator, only inside that household", async () => {
    expect((await doIt({ id: a.id, action: "pause-member", memberId: b.people.editor })).status).toBe(404);
    expect((await doIt({ id: a.id, action: "pause-member", memberId: a.people.editor })).status).toBe(200);
    expect(await status(a, "editor")).toBe(423);
    expect((await doIt({ id: a.id, action: "resume-member", memberId: a.people.editor })).status).toBe(200);
    expect(await status(a, "editor")).toBe(200);
    const viewer = await a.cookie("viewer");
    expect((await doIt({ id: a.id, action: "sign-out", memberId: a.people.viewer })).status).toBe(200);
    expect((await members(new Request(`${ORIGIN}/api/members`, { headers: { cookie: viewer } }))).status).toBe(401);
    await sql(`update household_members set totp_secret = 'made-up', totp_enabled_at = now() where id = $1`, [a.people.owner]);
    expect((await doIt({ id: a.id, action: "require-setup", memberId: a.people.owner })).status).toBe(200);
    expect((await sql(`select totp_secret from household_members where id = $1`, [a.people.owner]))[0].totp_secret).toBeNull();
    expect((await doIt({ id: a.id, action: "sign-out" })).status).toBe(200);
    expect((await sql(`select count(*)::int as n from household_sessions s join household_members m on m.id = s.member_id where m.household_id = $1`, [a.id]))[0].n).toBe(0);
  });

  it("turns features off and limits the assistant, which the household cannot undo", async () => {
    expect((await doIt({ id: b.id, action: "features", assistant: false, shares: false })).status).toBe(200);
    const policy = await withHousehold(b.id, async () => loadEffectiveAssistantPolicy(await loadStoredAssistantPolicy()));
    expect(policy.enableAssistant).toBe(false);
    const share = await createShareRoute(new Request(`${ORIGIN}/api/shares`, { method: "POST", headers: { "content-type": "application/json", origin: ORIGIN, cookie: await b.cookie("owner") }, body: "{}" }));
    expect(share.status).toBe(403);
    expect((await doIt({ id: b.id, action: "features", assistant: true, shares: true })).status).toBe(200);
    expect((await doIt({ id: b.id, action: "assistant-limits", perDay: 501 })).status).toBe(400);
    expect((await doIt({ id: b.id, action: "assistant-limits", perDay: 3 })).status).toBe(200);
    const limited = await withHousehold(b.id, async () => loadEffectiveAssistantPolicy(await loadStoredAssistantPolicy()));
    expect(limited.enableAssistant).toBe(true);
    expect(limited.chatMaxQuestionsPerMember).toBe(3);
    expect(limited.chatRateWindowHours).toBe(24);
  });

  it("hands the household to another member after 7 days, unless stopped", async () => {
    expect((await doIt({ id: b.id, action: "handover", toMemberId: b.people.editor })).status).toBe(400);
    expect((await doIt({ id: b.id, action: "handover", toMemberId: a.people.editor, confirm: true })).status).toBe(404);
    expect((await doIt({ id: b.id, action: "handover", toMemberId: b.people.editor, confirm: true })).status).toBe(200);
    expect((await doIt({ id: b.id, action: "handover", toMemberId: b.people.viewer, confirm: true })).status).toBe(409);
    const seen = await (await handoverNow(new Request(`${ORIGIN}/api/handover`, { headers: { cookie: await b.cookie("viewer") } }))).json();
    expect(seen.handover).toMatchObject({ toName: `${b.mark} editor` });
    expect(await runDueHandovers(new Date(Date.now() + 6 * DAY))).toBe(0);
    const share = (id, member) => sql(`insert into secure_shares (id, member_id, token_hash, title, body, salt, max_opens, expires_at, household_id) values ($1, $2, $1, '', 'locked', 'x', 3, now() + interval '9 days', $3)`, [id, member, b.id]);
    await share("by-old-owner", b.people.owner);
    await share("by-viewer", b.people.viewer);
    expect(await runDueHandovers(new Date(Date.now() + 7 * DAY + 60_000))).toBe(1);
    // The old owner's links end with the handover; everyone else's keep working.
    const links = await sql(`select id, body, revoked_at is not null as ended from secure_shares where household_id = $1 and id like 'by-%' order by id`, [b.id]);
    expect(links).toEqual([{ id: "by-old-owner", body: "", ended: true }, { id: "by-viewer", body: "locked", ended: false }]);
    const roles = Object.fromEntries((await sql(`select id, role from household_members where household_id = $1`, [b.id])).map((r) => [r.id, r.role]));
    expect(roles[b.people.editor]).toBe("owner");
    expect(roles[b.people.owner]).toBe("editor");
  });

  it("lets the household's owner stop a handover, and stops it when the new owner has left", async () => {
    expect((await doIt({ id: a.id, action: "handover", toMemberId: a.people.editor, confirm: true })).status).toBe(200);
    const stop = (role) => stopFromHome(new Request(`${ORIGIN}/api/handover`, { method: "DELETE", headers: { origin: ORIGIN, cookie: role } }));
    expect((await stop(await a.cookie("editor"))).status).toBe(403);
    expect((await stop(await a.cookie("owner"))).status).toBe(200);
    expect(await runDueHandovers(new Date(Date.now() + 8 * DAY))).toBe(0);

    expect((await doIt({ id: a.id, action: "handover", toMemberId: a.people.viewer, confirm: true })).status).toBe(200);
    await sql(`delete from household_members where id = $1`, [a.people.viewer]);
    expect(await runDueHandovers(new Date(Date.now() + 8 * DAY))).toBe(0);
    expect((await sql(`select role from household_members where id = $1`, [a.people.owner]))[0].role).toBe("owner");
    expect((await sql(`select count(*)::int as n from ownership_handovers where household_id = $1 and done_at is null and stopped_at is null`, [a.id]))[0].n).toBe(0);
  });
});
