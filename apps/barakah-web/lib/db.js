import { AsyncLocalStorage } from "node:async_hooks";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import { isHosted } from "./hosting.js";
import { alertFailure } from "./observability.js";

const databaseUrl = process.env.DATABASE_URL?.trim() ?? "";
let pool;
let local;

const rootDir = join(dirname(fileURLToPath(import.meta.url)), "..");

function assertDatabaseConfigured() {
  if (databaseUrl !== "") return;
  // Hosted Live Apps must use the provisioned Postgres, never in-memory PGlite.
  // Vitest sets CURSOR_APP_ID to simulate hosted policy while still using PGlite.
  if (isHosted() && process.env.VITEST !== "true") {
    throw new Error("DATABASE_URL is required on the hosted app.");
  }
}

/** Which household this request works in. Set once by the request, never by a caller's text. */
const place = new AsyncLocalStorage();
const HOUSEHOLD_ID = /^[A-Za-z0-9][\w-]{2,63}$/;

/**
 * Runs `fn` inside one household: every query in it can see that household's money rows and no other's.
 * @template T @param {string} householdId @param {() => Promise<T>} fn @returns {Promise<T>}
 */
export function withHousehold(householdId, fn) {
  if (typeof householdId !== "string" || !HOUSEHOLD_ID.test(householdId)) return Promise.reject(new Error("Not a household id"));
  return place.run({ household: householdId }, fn);
}

/**
 * Runs `fn` inside `householdId`, for code that is handed a household to work on (the Barakah admin
 * console, a job that visits each household). Already there: runs as is.
 * @template T @param {string} householdId @param {() => Promise<T>} fn @returns {Promise<T>}
 */
export function insideHousehold(householdId, fn) {
  return place.getStore()?.household === householdId ? fn() : withHousehold(householdId, fn);
}

/**
 * Runs `fn` with every household's rows visible. Only the migration runner and the vault's
 * re-encryption may use this; a test fails if anything else imports it.
 * @template T @param {() => Promise<T>} fn @returns {Promise<T>}
 */
export function withEveryHousehold(fn) {
  return place.run({ household: "*" }, fn);
}

/**
 * Runs one request with an empty household slot, which the sign-in check fills.
 * @template T @param {() => Promise<T>} fn @returns {Promise<T>}
 */
export function inRequest(fn) {
  return place.run({ household: null, request: true }, fn);
}

/**
 * The signed-in member's household becomes the request's, for every query after this.
 * A request never moves from one household to another.
 * @param {string} householdId
 */
export function adoptHousehold(householdId) {
  const store = place.getStore();
  if (!isHouseholdId(householdId)) throw new Error("Not a household id");
  if (!store?.request) return false;
  if (store.household && store.household !== householdId) throw new Error("This request already belongs to another household");
  store.household = householdId;
  return true;
}

/** The current household, or an error: for code that must never run outside one. */
export function household() {
  const id = currentHousehold();
  if (!id) throw new Error("No household for this request");
  return id;
}

/**
 * Tests only: older tests call the code directly, as one signed-in request of the founding household
 * would. Throws anywhere else, so the app itself can never skip choosing a household.
 * @param {string | null} householdId null leaves every household
 */
export function enterHouseholdForTests(householdId) {
  if (process.env.VITEST !== "true") throw new Error("Only for tests");
  place.enterWith(householdId ? { household: householdId, request: true } : { household: null, request: true });
}

/** The household the current request works in, or null. */
export function currentHousehold() {
  const household = place.getStore()?.household;
  return household && household !== "*" ? household : null;
}

/** The database gives up a little before the server does, so a slow query holds nothing after its request has failed. */
const STATEMENT_LIMIT = "set_config('statement_timeout', '9000', true)";

const setting = () => place.getStore()?.household ?? "";

/** Whether `id` has the shape of a household id. */
export const isHouseholdId = (id) => typeof id === "string" && HOUSEHOLD_ID.test(id);

/** Whether the limited role exists and may be used: row rules only bind a role that is not a superuser. */
let appRole;
let roleAlertAt = 0;
async function roleFor(run) {
  appRole ??= run(
    `select 1 from pg_roles where rolname = 'barakah_app' and pg_has_role(current_user, 'barakah_app', 'member')`
  ).then(async (rows) => {
    if (!rows.length && isHosted()) {
      const again = Date.now() - roleAlertAt < 10 * 60 * 1000;
      if (!again) roleAlertAt = Date.now();
      if (!again) await alertFailure({ message: "The database role for household rules is missing", status: 500, path: "/api", detail: "Requests are refused until migrations have made barakah_app and the login may use it." });
      throw new Error("The database role barakah_app is missing");
    }
    return rows.length > 0;
  });
  try {
    return (await appRole) ? ", set_config('role', 'barakah_app', $2)" : "";
  } catch (err) {
    // One failed look (a cold start, a dropped connection) fails this request rather than running it
    // without the row rules; the next request looks again.
    appRole = undefined;
    throw err;
  }
}

/** A query that ran out of time may still be running: nothing more can be asked on that connection. */
const timedOut = (error) => /query read timeout/i.test(String(error?.message));

/** The statement that puts a transaction in this request's household. */
async function enter(run) {
  const role = await roleFor(run);
  await run(`select set_config('app.household', $1, $2)${role}`, [setting(), true]);
}

function startPool() {
  if (!pool) {
    pool = new pg.Pool({
      connectionString: databaseUrl,
      max: 5,
      // A database that has gone silent is a failure like any other: without these a request would wait for ever, and nobody would be told.
      connectionTimeoutMillis: 5000,
      query_timeout: 10_000,
    });
    // The database closing a connection nobody is using must not stop the server; the pool opens another.
    pool.on("error", () => {});
    // Nor must one that drops in the middle of a request: its own query already fails, and the pool lets it go.
    pool.on("connect", (client) => client.on("error", () => {}));
  }
  return pool;
}

/**
 * One statement in a transaction of its own, which also holds the household and the role it runs as.
 * The live address goes through a pooler that may give each transaction another connection: a setting
 * made outside one could be left for, or taken from, somebody else's request.
 * The opening goes in one trip; both values are checked or fixed text, and quoted by the driver.
 */
export async function runAlone(client, text, params = []) {
  const run = async (t, p = []) => (await client.query(t, p)).rows;
  const role = (await roleFor(run)) ? ", set_config('role', 'barakah_app', true)" : "";
  try {
    await client.query(`begin; select ${STATEMENT_LIMIT}, set_config('app.household', ${client.escapeLiteral(setting())}, true)${role}`);
    const rows = await run(text, params);
    await client.query("commit");
    return rows;
  } catch (error) {
    if (!timedOut(error)) await client.query("rollback").catch(() => {});
    throw error;
  }
}

export async function sql(text, params = []) {
  assertDatabaseConfigured();
  if (databaseUrl !== "") {
    const client = await startPool().connect();
    let broken = false;
    try {
      return await runAlone(client, text, params);
    } catch (error) {
      broken = timedOut(error);
      throw error;
    } finally {
      client.release(broken);
    }
  }
  const db = await startDb();
  return db.transaction(async (tx) => {
    const run = async (t, p = []) => (await tx.query(t, p)).rows;
    await enter(run);
    return run(text, params);
  });
}

function startDb() {
  local ??= startLocal().catch((error) => {
    local = undefined;
    throw error;
  });
  return local;
}

/**
 * Run `fn` with a query helper bound to one transaction.
 * @template T
 * @param {(query: typeof sql) => Promise<T>} fn
 * @param {{ snapshot?: boolean }} [options] snapshot: read only, and every query sees the same moment
 * @returns {Promise<T>}
 */
/**
 * Inside withTransaction: waits until no other transaction holds `key`, and holds it until this one ends.
 * For a check-then-write ("is there room?", "is there one already?") that must not run twice at once.
 */
export async function lockFor(query, key) {
  await query(`select pg_advisory_xact_lock(hashtext($1))`, [String(key)]);
}

export async function withTransaction(fn, { snapshot = false } = {}) {
  assertDatabaseConfigured();
  if (databaseUrl !== "") {
    const client = await startPool().connect();
    const query = async (text, params = []) => (await client.query(text, params)).rows;
    let broken = false;
    try {
      await client.query(snapshot ? "begin isolation level repeatable read read only" : "begin");
      await client.query(`select ${STATEMENT_LIMIT}`);
      await enter(query);
      const result = await fn(query);
      await client.query("commit");
      return result;
    } catch (error) {
      broken = timedOut(error);
      try {
        if (!broken) await client.query("rollback");
      } catch {
        // ignore rollback failure
      }
      throw error;
    } finally {
      client.release(broken);
    }
  }

  const db = await startDb();
  return db.transaction(async (tx) => {
    const query = async (text, params = []) => (await tx.query(text, params)).rows;
    await enter(query);
    return fn(query);
  });
}

async function startLocal() {
  const db = new PGlite();
  const files = (await readdir(join(rootDir, "migrations")).catch(() => []))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of files) {
    await db.exec(await readFile(join(rootDir, "migrations", file), "utf8"));
  }
  return db;
}
