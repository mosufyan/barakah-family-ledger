/** Made-up people in the form rows had before their details were sealed, and ways to use the app as they would. */
import { randomBytes } from "node:crypto";
import { POST as accessChallenge } from "../../api/access-request/challenge.js";
import { POST as accessRequest } from "../../api/access-request.js";
import { hashPassword, hashToken, newId } from "../../lib/auth.js";
import { sql, withEveryHousehold } from "../../lib/db.js";
import { createHousehold } from "../../lib/households.js";
import { KINDS } from "../../lib/personal.js";

export const ORIGIN = "http://localhost";
export const PASSWORD = "made-up-password-1";

export async function call(handler, path, { method = "POST", cookie = "", body, headers = {} } = {}) {
  const init = { method, headers: { "content-type": "application/json", origin: ORIGIN, cookie, "x-real-ip": randomBytes(4).join("."), ...headers } };
  if (method !== "GET") init.body = JSON.stringify(body ?? {});
  const res = await handler(new Request(`${ORIGIN}${path}`, init));
  return { ...(await res.json()), status: res.status, cookie: (res.headers.get("set-cookie") || "").split(";")[0] };
}

/**
 * One household whose rows are all in the old form: readable columns, nothing sealed.
 * @returns everything a test needs to use them: ids, addresses, and the secret links
 */
export async function oldFormatHousehold(tag = randomBytes(3).toString("hex")) {
  const home = await createHousehold({ name: `Made-up ${tag}` });
  const owner = { id: newId(), email: `owner-${tag}@example.test`, name: `Olive Owner ${tag}` };
  const viewer = { id: newId(), email: `viewer-${tag}@example.test`, name: `Vera Viewer ${tag}` };
  for (const [m, role] of [[owner, "owner"], [viewer, "viewer"]]) {
    await sql(
      `insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, $3, $4, $5, $6)`,
      [m.id, m.email, m.name, hashPassword(PASSWORD), role, home]
    );
  }
  const invite = { id: newId(), token: randomBytes(24).toString("hex"), email: `invited-${tag}@example.test`, name: `Ivy Invited ${tag}` };
  await sql(
    `insert into household_invites (id, email, role, name, token_hash, invited_by, expires_at, household_id)
     values ($1, $2, 'viewer', $3, $4, $5, now() + interval '7 days', $6)`,
    [invite.id, invite.email, invite.name, hashToken(invite.token), owner.id, home]
  );
  const request = { id: newId(), first: `Rana${tag}`, last: `Requester${tag}`, email: `asked-${tag}@example.test`, reason: `Made-up reason ${tag} for asking to join` };
  await sql(
    `insert into access_requests (id, first_name, last_name, email, reason, status, household_id) values ($1, $2, $3, $4, $5, 'pending', $6)`,
    [request.id, request.first, request.last, request.email, request.reason, home]
  );
  const toApp = { id: newId(), first: `Pia${tag}`, last: `Public${tag}`, email: `public-${tag}@example.test`, reason: `Made-up public reason ${tag} for a new household` };
  await sql(
    `insert into access_requests (id, first_name, last_name, email, reason, status, household_id) values ($1, $2, $3, $4, $5, 'pending', null)`,
    [toApp.id, toApp.first, toApp.last, toApp.email, toApp.reason]
  );
  const start = { id: newId(), token: randomBytes(24).toString("hex"), email: `start-${tag}@example.test` };
  await sql(
    `insert into app_starts (id, token_hash, email, household_name, expires_at) values ($1, $2, $3, 'Made-up start', now() + interval '7 days')`,
    [start.id, hashToken(start.token), start.email]
  );
  const bootstrap = { id: newId(), email: `first-${tag}@example.test` };
  await sql(
    `insert into household_bootstrap_tokens (id, email, token_hash, expires_at) values ($1, $2, $3, now() + interval '2 hours')`,
    [bootstrap.id, bootstrap.email, hashToken(randomBytes(32).toString("hex"))]
  );
  const linked = { id: newId(), email: `linked-${tag}@example.test` };
  await sql(`insert into household_oauth (id, member_id, provider, subject, email) values ($1, $2, 'google', $3, $4)`, [linked.id, owner.id, `sub-${tag}`, linked.email]);
  return { home, tag, owner, viewer, invite, request, toApp, start, bootstrap, linked };
}

/** Every made-up word of a household that must never be readable in the database. */
export const secretsOf = (h) => [
  h.owner.email, h.owner.name, h.viewer.email, h.viewer.name, h.invite.email, h.invite.name,
  h.request.first, h.request.last, h.request.email, h.request.reason, h.toApp.first, h.toApp.last, h.toApp.email, h.toApp.reason,
  h.start.email, h.bootstrap.email, h.linked.email,
];

/** Everything stored in the tables that hold people's details, as one text. */
export async function storedText() {
  const tables = [...new Set(Object.values(KINDS).map((k) => k.table)), "security_events", "app_console_log", "rate_limit_buckets", "household_password_resets"];
  const parts = [];
  for (const table of tables) parts.push(JSON.stringify(await withEveryHousehold(() => sql(`select to_jsonb(t) as row from ${table} t`))));
  return parts.join("\n");
}

/** Asks to join from the public page, the way the page does: a question first, then the form. */
export async function askToJoin({ firstName, lastName, email, reason }) {
  const asked = await call(accessChallenge, "/api/access-request/challenge");
  const [a, b] = asked.prompt.match(/\d+/g).map(Number);
  const csrf = asked.cookie.split("=")[1];
  return call(accessRequest, "/api/access-request", {
    cookie: asked.cookie,
    headers: { "x-fl-csrf": csrf },
    body: { firstName, lastName, email, reason, challengeId: asked.challengeId, challengeAnswer: String(a + b) },
  });
}
