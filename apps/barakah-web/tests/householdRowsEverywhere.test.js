/**
 * Migration 033: every table is either under a household row rule or has a written reason why not.
 *   strict      seen and written only inside its own household (like the money tables)
 *   signed-in   read before sign-in as before; once a request is in a household, only that household's rows
 *   none        app-wide, with the app role's rights narrowed to what the code uses
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { createMfaChallenge, createPasswordReset, findOpenInviteByToken, getSessionMember, newId } from "../lib/auth.js";
import { sql, withEveryHousehold, withHousehold, withTransaction } from "../lib/db.js";
import { ENCRYPTED_COLUMNS } from "../lib/vault.js";
import { makeTwoHouseholds } from "./helpers/households.js";
import { asOwner } from "./helpers/owner.js";

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

const MEMBER = (t) => `(select m.household_id from household_members m where m.id = ${t}.member_id)`;
/** How each ruled table's rows find their household, and a harmless column to try to change. */
const STRICT = {
  assistant_s2s_sessions: { home: MEMBER("assistant_s2s_sessions"), touch: "granted_minutes" },
  assistant_quota_buckets: { home: `(select m.household_id from household_members m where m.id = split_part(assistant_quota_buckets.bucket_key, ':', 1))`, touch: "count" },
};
const SIGNED_IN = {
  access_requests: { home: "household_id", touch: "reason" },
  household_invites: { home: "household_id", touch: "name" },
  secure_shares: { home: "household_id", touch: "max_opens" },
  security_events: { home: "household_id", touch: null },
  household_oauth: { home: MEMBER("household_oauth"), touch: "email" },
  household_password_resets: { home: MEMBER("household_password_resets"), touch: "used_at" },
  household_sessions: { home: MEMBER("household_sessions"), touch: null },
  known_devices: { home: MEMBER("known_devices"), touch: null },
  mfa_challenges: { home: MEMBER("mfa_challenges"), touch: "consumed_at" },
  passkeys: { home: MEMBER("passkeys"), touch: "counter" },
  passkey_challenges: { home: MEMBER("passkey_challenges"), touch: null },
  secure_share_people: { home: `(select s.household_id from secure_shares s where s.id = secure_share_people.share_id)`, touch: "misses" },
};
/** No row rule, and why (the migration says the same). */
const NO_RULE = {
  household_members: "read by email to sign in; an email is one person in the whole app",
  households: "the list of households itself",
  push_subscriptions: "one browser has one row, and the next member to sign in on it takes it over",
  app_owners: "the Barakah admin, outside every household",
  app_owner_sessions: "the Barakah admin, outside every household",
  app_console_log: "the Barakah admin, outside every household",
  console_devices: "the Barakah admin's remembered devices, outside every household",
  app_starts: "the Barakah admin's start links, before a household exists",
  app_settings: "one setting for the whole app",
  rate_limit_buckets: "counters keyed by a hash, used before sign-in",
  form_challenges: "one-time form tokens, used before sign-in",
  household_bootstrap_tokens: "one-time tokens for the very first owner, before any household",
  rate_days: "exchange rates, the same for everyone",
  rate_months: "exchange rates, the same for everyone",
  push_keys: "the app's own push key",
  ops_failures: "the server's own health",
  ops_marks: "the server's own health",
};
/** Rights the app role must NOT have. */
const DENIED = {
  app_console_log: ["UPDATE", "DELETE", "TRUNCATE"],
  security_events: ["UPDATE", "TRUNCATE"],
  household_sessions: ["UPDATE"],
  known_devices: ["UPDATE"],
  console_devices: ["UPDATE", "TRUNCATE"],
  passkey_challenges: ["UPDATE", "TRUNCATE"],
  ops_failures: ["UPDATE"],
  rate_days: ["UPDATE", "DELETE"],
  app_owners: ["DELETE"], app_settings: ["DELETE"], app_starts: ["DELETE"], households: ["DELETE"], household_bootstrap_tokens: ["DELETE"],
  household_oauth: ["DELETE"], household_password_resets: ["DELETE"], secure_share_people: ["DELETE"],
  push_keys: ["DELETE"], ops_marks: ["DELETE"], rate_months: ["DELETE"],
};

let a;
let b;

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
  for (const home of [a, b]) {
    const member = home.people.editor;
    await home.cookie("editor");
    await createPasswordReset(member);
    await createMfaChallenge(member);
    await sql(`insert into household_oauth (id, member_id, provider, subject, email) values ($1, $2, 'google', $1, 'made-up@example.test')`, [newId(), member]);
    await sql(`insert into known_devices (id, member_id, token_hash, expires_at) values ($1, $2, $1, now() + interval '1 day')`, [newId(), member]);
    await sql(`insert into passkeys (id, member_id, credential_hash, sealed) values ($1, $2, $1, 'pq1:made-up')`, [newId(), member]);
    await sql(`insert into passkey_challenges (id, purpose, member_id, token_hash, challenge_hash, expires_at) values ($1, 'add', $2, $1, 'made-up', now() + interval '1 day')`, [newId(), member]);
    await sql(`insert into access_requests (id, first_name, last_name, email, reason, household_id) values ($1, 'Made', 'Up', 'made-up@example.test', 'made up', $2)`, [newId(), home.id]);
    await sql(`insert into security_events (id, kind, member_id, household_id) values ($1, 'made_up', $2, $3)`, [newId(), member, home.id]);
    await withHousehold(home.id, async () => {
      await sql(`insert into assistant_s2s_sessions (id, member_id, granted_minutes) values ($1, $2, 1)`, [newId(), member]);
      await sql(`insert into assistant_quota_buckets (bucket_key, count, window_start) values ($1, 1, now())`, [`${member}:question`]);
    });
  }
}, 120_000);

const homesSeen = async (table, home) => (await sql(`select distinct ${home} as home from ${table}`)).map((r) => r.home).sort();
const count = async (table, home, id) => Number((await asOwner(`select count(*)::int as n from ${table} where ${home} = $1`, [id]))[0].n);
const can = async (table, verb) => (await sql(`select has_table_privilege('barakah_app', $1, $2) as ok`, [table, verb]))[0].ok;

describe("every table", () => {
  it("is under a household rule, or is listed here with the reason it cannot be", async () => {
    const tables = (await sql(
      `select c.relname as name, c.relrowsecurity and c.relforcerowsecurity as ruled
       from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' order by 1`
    ));
    const before = ["household_ledger", "daily_books", "daily_receipts", "assistant_audit", "assistant_live_messages", "assistant_drafts",
      "household_settings", "household_grants", "grant_requests", "assistant_live_sessions", "ownership_handovers", "data_recovery"];
    const ruled = [...before, ...Object.keys(STRICT), ...Object.keys(SIGNED_IN)].sort();
    expect(tables.filter((t) => t.ruled).map((t) => t.name)).toEqual(ruled);
    expect(tables.filter((t) => !t.ruled).map((t) => t.name)).toEqual(Object.keys(NO_RULE).sort());
  });

  it("has one rule of the right kind", async () => {
    const rows = await sql(`select tablename, policyname, cmd, permissive from pg_policies where schemaname = 'public' and tablename = any($1::text[])`, [[...Object.keys(STRICT), ...Object.keys(SIGNED_IN)]]);
    const byTable = Object.fromEntries(rows.map((r) => [r.tablename, r]));
    expect(rows).toHaveLength(Object.keys(STRICT).length + Object.keys(SIGNED_IN).length);
    for (const t of Object.keys(STRICT)) expect(byTable[t]).toMatchObject({ policyname: "household_rows", cmd: "ALL", permissive: "PERMISSIVE" });
    for (const t of Object.keys(SIGNED_IN)) expect(byTable[t]).toMatchObject({ policyname: "household_rows_signed_in", cmd: "ALL", permissive: "PERMISSIVE" });
  });
});

describe.each(Object.entries(STRICT))("%s (strict rule)", (table, { home, touch }) => {
  it("is not read outside a household, and inside one only its own rows are", async () => {
    expect(await sql(`select 1 from ${table}`)).toEqual([]);
    expect(await withHousehold(a.id, () => homesSeen(table, home))).toEqual([a.id]);
    expect(await withHousehold(b.id, () => homesSeen(table, home))).toEqual([b.id]);
    expect(await withEveryHousehold(() => homesSeen(table, home))).toEqual(expect.arrayContaining([a.id, b.id]));
  });

  it("cannot be changed or removed from another household", async () => {
    const before = await count(table, home, b.id);
    expect(before).toBeGreaterThan(0);
    expect(await withHousehold(a.id, () => sql(`update ${table} set ${touch} = ${touch} where ${home} = $1 returning 1`, [b.id]))).toEqual([]);
    expect(await withHousehold(a.id, () => sql(`delete from ${table} where ${home} = $1 returning 1`, [b.id]))).toEqual([]);
    expect(await withHousehold(a.id, () => sql(`delete from ${table} returning ${home} as home`)).then((rows) => rows.filter((r) => r.home !== a.id))).toEqual([]);
    expect(await count(table, home, b.id)).toBe(before);
  });
});

it("a strict table takes no row for another household's member, or for nobody's", async () => {
  const theirs = b.people.owner;
  await expect(withHousehold(a.id, () => sql(`insert into assistant_s2s_sessions (id, member_id, granted_minutes) values ($1, $2, 1)`, [newId(), theirs]))).rejects.toThrow(/row-level security/);
  await expect(withHousehold(a.id, () => sql(`insert into assistant_quota_buckets (bucket_key, count, window_start) values ($1, 1, now())`, [`${theirs}:voice`]))).rejects.toThrow(/row-level security/);
  await expect(sql(`insert into assistant_s2s_sessions (id, member_id, granted_minutes) values ($1, $2, 1)`, [newId(), theirs])).rejects.toThrow(/row-level security/);
  // Its own member's row is taken.
  await withHousehold(a.id, () => sql(`insert into assistant_s2s_sessions (id, member_id, granted_minutes) values ($1, $2, 1)`, [newId(), a.people.owner]));
});

describe.each(Object.entries(SIGNED_IN))("%s (signed-in rule)", (table, { home, touch }) => {
  it("is read as before while no household is chosen, and inside a household only its own rows are", async () => {
    expect(await homesSeen(table, home)).toEqual(expect.arrayContaining([a.id, b.id]));
    expect(await withHousehold(a.id, () => homesSeen(table, home))).toEqual([a.id]);
    expect(await withHousehold(b.id, () => homesSeen(table, home))).toEqual([b.id]);
    expect(await withTransaction((query) => query(`select distinct ${home} as home from ${table}`)).then((rows) => rows.length)).toBeGreaterThanOrEqual(2);
    expect(await withHousehold(a.id, () => withTransaction((query) => query(`select distinct ${home} as home from ${table}`)))).toEqual([{ home: a.id }]);
    expect(await withHousehold("h-someone-else", () => sql(`select 1 from ${table}`))).toEqual([]);
  });

  it("cannot be changed or removed from another household", async () => {
    const before = await count(table, home, b.id);
    expect(before).toBeGreaterThan(0);
    if (touch && (await can(table, "UPDATE"))) {
      expect(await withHousehold(a.id, () => sql(`update ${table} set ${touch} = ${touch} where ${home} = $1 returning 1`, [b.id]))).toEqual([]);
    }
    if (await can(table, "DELETE")) {
      expect(await withHousehold(a.id, () => sql(`delete from ${table} where ${home} = $1 returning 1`, [b.id]))).toEqual([]);
    }
    expect(await count(table, home, b.id)).toBe(before);
  });
});

describe("a signed-in table takes no row for another household", () => {
  const INSERTS = {
    access_requests: (home) => [`insert into access_requests (id, first_name, last_name, email, reason, household_id) values ($1, 'Made', 'Up', 'x@example.test', 'made up', $2)`, [newId(), home.id]],
    household_invites: (home) => [`insert into household_invites (id, email, role, name, token_hash, expires_at, household_id) values ($1, 'x@example.test', 'viewer', '', $1, now() + interval '1 day', $2)`, [newId(), home.id]],
    secure_shares: (home) => [`insert into secure_shares (id, member_id, token_hash, title, body, salt, max_opens, expires_at, household_id) values ($1, $2, $1, '', 'x', 'x', 3, now() + interval '1 day', $3)`, [newId(), home.people.owner, home.id]],
    security_events: (home) => [`insert into security_events (id, kind, household_id) values ($1, 'made_up', $2)`, [newId(), home.id]],
    household_oauth: (home) => [`insert into household_oauth (id, member_id, provider, subject) values ($1, $2, 'apple', $1)`, [newId(), home.people.owner]],
    household_password_resets: (home) => [`insert into household_password_resets (id, member_id, token_hash, expires_at) values ($1, $2, $1, now() + interval '1 hour')`, [newId(), home.people.owner]],
    household_sessions: (home) => [`insert into household_sessions (id, member_id, token_hash, expires_at) values ($1, $2, $1, now() + interval '1 hour')`, [newId(), home.people.owner]],
    known_devices: (home) => [`insert into known_devices (id, member_id, token_hash, expires_at) values ($1, $2, $1, now() + interval '1 hour')`, [newId(), home.people.owner]],
    mfa_challenges: (home) => [`insert into mfa_challenges (id, member_id, token_hash, expires_at) values ($1, $2, $1, now() + interval '5 minutes')`, [newId(), home.people.owner]],
    passkeys: (home) => [`insert into passkeys (id, member_id, credential_hash, sealed) values ($1, $2, $1, 'pq1:made-up')`, [newId(), home.people.owner]],
    passkey_challenges: (home) => [`insert into passkey_challenges (id, purpose, member_id, token_hash, challenge_hash, expires_at) values ($1, 'add', $2, $1, 'x', now() + interval '5 minutes')`, [newId(), home.people.owner]],
    secure_share_people: (home) => [`insert into secure_share_people (id, share_id, email) values ($1, $2, 'x@example.test')`, [newId(), home.ids.share]],
  };
  it("has an insert to try for every one of them", () => {
    expect(Object.keys(INSERTS).sort()).toEqual(Object.keys(SIGNED_IN).sort());
  });
  it.each(Object.keys(INSERTS))("%s", async (table) => {
    await expect(withHousehold(a.id, () => sql(...INSERTS[table](b)))).rejects.toThrow(/row-level security/);
    // Its own household's row is taken, and so is one written before any household is chosen.
    await withHousehold(a.id, () => sql(...INSERTS[table](a)));
    await sql(...INSERTS[table](b));
  });
});

describe("what is read before sign-in still works, and then stays inside the household", () => {
  it("a session cookie finds its member with no household chosen, and the request then belongs to that household", async () => {
    const { inRequest, currentHousehold } = await import("../lib/db.js");
    const cookie = await b.cookie("viewer");
    await inRequest(async () => {
      const member = await getSessionMember(new Request("http://localhost/", { headers: { cookie } }));
      expect(member.household_id).toBe(b.id);
      expect(currentHousehold()).toBe(b.id);
      // From here on the other household's sessions, invites, shares and events are not there.
      for (const [table, { home }] of Object.entries(SIGNED_IN)) expect(await homesSeen(table, home)).toEqual([b.id]);
    });
  });

  it("an invite link is found with no household chosen, and not from inside another household", async () => {
    const { createInvite } = await import("../lib/auth.js");
    const invite = await withHousehold(b.id, () => createInvite({ email: "made-up-invitee@example.test", role: "viewer", name: "Made-up", invitedBy: b.people.owner }));
    expect((await findOpenInviteByToken(invite.token)).household_id).toBe(b.id);
    expect(await withHousehold(a.id, () => findOpenInviteByToken(invite.token))).toBeNull();
  });

  it("a row with no household is seen only where no household is chosen", async () => {
    const id = newId();
    await sql(`insert into access_requests (id, first_name, last_name, email, reason, household_id) values ($1, 'Made', 'Up', 'nobody@example.test', 'made up', null)`, [id]);
    expect(await sql(`select 1 from access_requests where id = $1`, [id])).toHaveLength(1);
    expect(await withHousehold(a.id, () => sql(`select 1 from access_requests where id = $1`, [id]))).toEqual([]);
    await expect(withHousehold(a.id, () => sql(`insert into security_events (id, kind, household_id) values ($1, 'made_up', null)`, [newId()]))).rejects.toThrow(/row-level security/);
  });

  it("removing a member still removes their sessions, resets and devices, whoever asks", async () => {
    const gone = b.people.viewer;
    await b.cookie("viewer");
    expect(Number((await asOwner(`select count(*)::int as n from household_sessions where member_id = $1`, [gone]))[0].n)).toBeGreaterThan(0);
    await withHousehold(b.id, () => sql(`delete from household_members where id = $1 and household_id = $2`, [gone, b.id]));
    expect(Number((await asOwner(`select count(*)::int as n from household_sessions where member_id = $1`, [gone]))[0].n)).toBe(0);
  });
});

describe("the app role's rights", () => {
  it("do not include what the code never does", async () => {
    for (const [table, verbs] of Object.entries(DENIED)) {
      for (const verb of verbs) expect(`${table} ${verb} ${await can(table, verb)}`).toBe(`${table} ${verb} false`);
    }
    await expect(sql(`delete from app_console_log`)).rejects.toThrow(/permission denied/);
    await expect(sql(`update app_console_log set action = 'made_up'`)).rejects.toThrow(/permission denied/);
    await expect(sql(`update security_events set kind = 'made_up'`)).rejects.toThrow(/permission denied/);
    await expect(sql(`delete from households`)).rejects.toThrow(/permission denied/);
  });

  it("include everything the code does: every statement in api/, lib/ and server.js names a right the role has", async () => {
    const root = join(import.meta.dirname, "..");
    const files = [];
    const walk = (dir) => {
      for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
        if (entry.isDirectory()) walk(join(dir, entry.name));
        else if (/\.m?js$/.test(entry.name)) files.push(join(dir, entry.name));
      }
    };
    walk("api");
    walk("lib");
    files.push("server.js");
    const source = files.map((f) => readFileSync(join(root, f), "utf8")).join("\n");
    const tables = (await sql(`select c.relname as name from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`)).map((r) => r.name);
    const missing = [];
    for (const table of tables) {
      const used = new Set();
      if (new RegExp(`\\b(from|join)\\s+${table}\\b`, "i").test(source)) used.add("SELECT");
      if (new RegExp(`\\binsert\\s+into\\s+${table}\\b`, "i").test(source)) used.add("INSERT");
      if (new RegExp(`\\bupdate\\s+${table}\\b`, "i").test(source)) used.add("UPDATE");
      if (new RegExp(`\\bdelete\\s+from\\s+${table}\\b`, "i").test(source)) used.add("DELETE");
      // "insert ... on conflict ... do update" changes a row too.
      if (new RegExp(`\\binsert\\s+into\\s+${table}\\b[^;\`]{0,900}?\\bdo\\s+update\\b`, "i").test(source)) used.add("UPDATE");
      // The vault re-seals these columns in place.
      if (ENCRYPTED_COLUMNS.some((c) => c.table === table)) { used.add("SELECT"); used.add("UPDATE"); }
      for (const verb of used) if (!(await can(table, verb))) missing.push(`${table} ${verb}`);
    }
    expect(missing).toEqual([]);
  });
});
