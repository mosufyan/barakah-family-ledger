import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const root = join(import.meta.dirname, "..");

/** Tables whose rows belong to one household. */
const OWNED = [
  "household_members", "household_invites", "household_ledger", "household_settings", "access_requests",
  "security_events", "daily_books", "secure_shares", "assistant_audit", "assistant_drafts",
  "assistant_live_sessions", "assistant_live_messages", "data_recovery", "household_grants", "grant_requests", "daily_receipts",
];

/**
 * Queries that may leave the household out, each with why. Keyed by file and a piece of the query.
 * Keep this short: each line is a place a mistake could cross households.
 */
const ALLOWED = [
  ["lib/auth.js", "where s.token_hash = $1", "finds the signed-in member from their own session token, which names one member"],
  ["lib/personal.js", "select m.* from household_members m where", "sign-in by email, through its index: an email belongs to one person across households"],
  ["lib/personal.js", "select i.id from household_invites i where", "a request to join: whether the email has an invite anywhere; the answer looks the same either way"],
  ["lib/auth.js", "from household_members where id = $1", "loads a member already identified by session, token or challenge"],
  ["lib/auth.js", "select count(*)::int as n from household_members", "the very first owner may start only when the app has no members at all"],
  ["lib/auth.js", "update household_members set password_hash = $1, updated_at = now() where id = $2", "the member comes from a password-reset token claimed in the same transaction"],
  ["lib/auth.js", "from mfa_challenges c join household_members m", "the member comes from their own sign-in challenge token"],
  ["lib/auth.js", "update mfa_challenges c set consumed_at = now() from household_members m", "the member comes from their own sign-in challenge token"],
  ["lib/shares.js", "update secure_shares set body = '' where body <> '' and (expires_at", "clears expired files in every household; reads nothing back"],
  ["lib/shares.js", "delete from secure_shares where expires_at < now() - interval '30 days'", "removes long-expired shares in every household; reads nothing back"],
  ["lib/oauth.js", "from household_oauth o join household_members m on m.id = o.member_id where o.provider = $1 and o.subject = $2", "a Google or Apple account names one person"],
  ["lib/oauth.js", "select * from household_members where id = $1", "reads back the member just made from an invite"],
  ["lib/securityEvents.js", "delete from security_events where created_at < now() - interval '14 days'", "forgets old events in every household; reads nothing back"],
  ["lib/securityEvents.js", "from security_events where kind = $1 and subject_hash = $2", "counts failed sign-ins for one email, whichever household it is in"],
  ["lib/opsStatus.js", "from security_events where created_at > now() - interval '24 hours'", "the app's own health summary; holds no money or names"],
  ["lib/personalBackfill.js", "select payload, updated_at from household_ledger where payload ? 'pq'", "the one-time sealing reads which key the newest money record was written for; it opens nothing"],
  ["lib/consoleFacts.js", "from households h", "the Barakah admin's facts: counts and sizes per household, never contents"],
  ["lib/consoleFacts.js", "select (select count(*)::int from households) as households", "app-wide counts for the Barakah admin"],
  ["lib/consoleMetrics.js", "select (select count(*)::int from households) as households", "the Barakah admin's metrics: counts across households, never contents"],
  ["lib/consoleMetrics.js", "select action, count(*)::int as n from assistant_audit", "the Barakah admin's metrics: how often each kind of assistant action ran, never what was asked"],
];

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return name.endsWith(".js") ? [path] : [];
  });
}

/** Every string in the code that is a query on a household's table and does not name the household. */
export function unscopedQueries() {
  const found = [];
  const table = new RegExp(`\\b(from|into|update|join)\\s+(${OWNED.join("|")})\\b`, "i");
  for (const path of [...files(join(root, "lib")), ...files(join(root, "api"))]) {
    const file = relative(root, path);
    const text = readFileSync(path, "utf8");
    for (const match of text.matchAll(/`[^`]*`|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g)) {
      const query = match[0];
      if (!table.test(query) || /household_id/.test(query)) continue;
      // A secret token names exactly one row, and the household comes with that row.
      if (/token_hash\s*=\s*\$\d/.test(query)) continue;
      // Rows under a share the code already found by its id and secret.
      if (/secure_share_people/.test(query) && !/secure_shares\b/.test(query.replace(/secure_share_people/g, ""))) continue;
      const flat = query.replace(/\s+/g, " ");
      if (ALLOWED.some(([f, piece]) => f === file && flat.includes(piece))) continue;
      const line = text.slice(0, match.index).split("\n").length;
      found.push(`${file}:${line} ${query.replace(/\s+/g, " ").slice(0, 110)}`);
    }
  }
  return found;
}

/** Files that may read every household at once. */
// lib/personalBackfill.js: the one-time sealing checks its key against the newest stored money record, opening nothing.
const EVERY = ["lib/db.js", "lib/vault.js", "lib/consoleFacts.js", "lib/consoleMetrics.js", "lib/handover.js", "lib/grants.js", "lib/personalBackfill.js", "lib/sealRest.js", "scripts/migrate.mjs"];

describe("households in the code", () => {
  it("filters every household query by household", () => {
    expect(unscopedQueries()).toEqual([]);
  });

  it("reads every household at once only where it must", () => {
    const users = [...files(join(root, "lib")), ...files(join(root, "api"))]
      .filter((path) => readFileSync(path, "utf8").includes("withEveryHousehold"))
      .map((path) => relative(root, path));
    expect(users.filter((file) => !EVERY.includes(file))).toEqual([]);
  });
});
