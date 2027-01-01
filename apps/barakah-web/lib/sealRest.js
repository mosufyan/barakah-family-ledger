/**
 * The one-time step for what was still readable (lib/sealing.js), its check, and the way back.
 * For scripts/personal.mjs: nothing here returns, logs or throws a name, an address or a secret.
 */
import { openText, sealText } from "./dataCrypto.js";
import { sql, withEveryHousehold } from "./db.js";
import { CONSOLE_PLACE, innerSecret, memberPlace } from "./authenticatorSecret.js";
import { householdNamePlace } from "./households.js";
import { keyFits } from "./personalBackfill.js";
import { devicePlace, deviceMarks } from "./push.js";
import { isSealedText, sealsRest, setSealsRest } from "./sealing.js";
import { startNamePlace } from "./starts.js";
import { recoveryKey, sealedAppText } from "./vault.js";

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** What is stored, what it says, and how to write it either way. `from` is what the row must still hold. */
const KINDS = {
  households: {
    rows: () => sql(`select id, name from households where name <> '' order by id`),
    sealed: (row) => isSealedText(row.name),
    open: (row) => openText(householdNamePlace(row.id), row.name),
    seal: async (row, value) => ({ ...row, name: sealText(householdNamePlace(row.id), value, await recoveryKey(row.id)) }),
    plain: (row, value) => ({ ...row, name: value }),
    save: (next, from) => sql(`update households set name = $2 where id = $1 and name = $3 returning id`, [next.id, next.name, from.name]),
  },
  startLinks: {
    rows: () => sql(`select id, household_name as name from app_starts where household_name <> '' order by id`),
    sealed: (row) => isSealedText(row.name),
    open: (row) => openText(startNamePlace(row.id), row.name),
    seal: async (row, value) => ({ ...row, name: await sealedAppText(startNamePlace(row.id), value) }),
    plain: (row, value) => ({ ...row, name: value }),
    save: (next, from) => sql(`update app_starts set household_name = $2 where id = $1 and household_name = $3 returning id`, [next.id, next.name, from.name]),
  },
  alertDevices: {
    rows: () => sql(`select s.id, s.member_id, s.endpoint, s.p256dh, s.auth, m.household_id as home from push_subscriptions s join household_members m on m.id = s.member_id order by s.id`),
    sealed: (row) => isSealedText(row.p256dh),
    open: (row) => {
      if (!isSealedText(row.p256dh)) return { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth };
      const value = openText(devicePlace(row.home, row.member_id), row.p256dh);
      if (!deviceMarks(value.endpoint).includes(row.endpoint)) throw new Error("not found by its own mark");
      return { endpoint: value.endpoint, p256dh: value.p256dh, auth: value.auth };
    },
    seal: async (row, value) => ({ ...row, endpoint: deviceMarks(value.endpoint)[0], p256dh: sealText(devicePlace(row.home, row.member_id), value, await recoveryKey(row.home)), auth: "" }),
    plain: (row, value) => ({ ...row, ...value }),
    save: (next, from) => sql(
      `update push_subscriptions set endpoint = $2, p256dh = $3, auth = $4 where id = $1 and endpoint = $5 and p256dh = $6 and member_id = $7 returning id`,
      [next.id, next.endpoint, next.p256dh, next.auth, from.endpoint, from.p256dh, from.member_id]
    ),
  },
};

/** Authenticator secrets: these are only ever sealed at a sign-in, so here they are counted and taken back. */
const SECRETS = [
  { table: "household_members", column: "totp_secret", place: memberPlace },
  { table: "household_members", column: "totp_pending_cipher", place: memberPlace },
  { table: "app_owners", column: "totp_secret", place: () => CONSOLE_PLACE },
  { table: "app_owners", column: "console_totp_secret", place: () => CONSOLE_PLACE },
  { table: "app_owners", column: "console_totp_pending_cipher", place: () => CONSOLE_PLACE },
];
const secretRows = ({ table, column }) =>
  sql(`select id, ${table === "household_members" ? "household_id, " : ""}${column} as stored from ${table} where ${column} is not null order by id`);

async function change(want, count) {
  const counts = {};
  for (const [name, kind] of Object.entries(KINDS)) {
    counts[name] = { [count]: 0, failed: 0 };
    for (const row of await kind.rows()) {
      if (kind.sealed(row) === (want === "seal")) continue;
      try {
        const value = want === "seal" && name !== "alertDevices" ? row.name : kind.open(row);
        const next = want === "seal" ? await kind.seal(row, value) : kind.plain(row, value);
        // Opened again before it replaces anything.
        if (want === "seal" && !same(kind.open(next), value)) throw new Error("does not agree");
        if ((await kind.save(next, row)).length) counts[name][count] += 1;
      } catch {
        counts[name].failed += 1;
      }
    }
  }
  return counts;
}

/** Seals what is still readable, and from now on writes it sealed. Safe to stop and run again. */
export async function sealRest() {
  if (!(await keyFits())) throw new Error("This data key is not the one the stored records were written with. Nothing was changed.");
  await setSealsRest(true);
  return withEveryHousehold(() => change("seal", "sealed"));
}

/** Going back: everything as the version before this one reads it, and new rows too. */
export async function restoreRest() {
  await setSealsRest(false);
  return withEveryHousehold(async () => {
    const counts = await change("open", "restored");
    const count = (counts.authenticators = { restored: 0, failed: 0 });
    for (const spec of SECRETS) {
      for (const row of await secretRows(spec)) {
        if (!String(row.stored).startsWith("pq1:")) continue;
        try {
          const saved = await sql(`update ${spec.table} set ${spec.column} = $2 where id = $1 and ${spec.column} = $3 returning id`, [row.id, innerSecret(spec.place(row), row.stored), row.stored]);
          if (saved.length) count.restored += 1;
        } catch {
          count.failed += 1;
        }
      }
    }
    return counts;
  });
}

/** Counts only. Ready when nothing but authenticators waiting for their next sign-in is left, and all of it opens. */
export async function verifyRest() {
  const on = await sealsRest();
  return withEveryHousehold(async () => {
    const kinds = {};
    for (const [name, kind] of Object.entries(KINDS)) {
      const count = (kinds[name] = { total: 0, sealed: 0, broken: 0 });
      for (const row of await kind.rows()) {
        count.total += 1;
        // Marked as sealed, whether or not it can still be read.
        if (![row.name, row.p256dh].some((x) => String(x || "").startsWith("pq1:"))) continue;
        count.sealed += 1;
        try {
          kind.open(row);
          if (!kind.sealed(row)) count.broken += 1;
        } catch {
          count.broken += 1;
        }
      }
    }
    const count = (kinds.authenticators = { total: 0, sealed: 0, broken: 0 });
    for (const spec of SECRETS) {
      for (const row of await secretRows(spec)) {
        count.total += 1;
        if (!String(row.stored).startsWith("pq1:")) continue;
        count.sealed += 1;
        try {
          innerSecret(spec.place(row), row.stored);
        } catch {
          count.broken += 1;
        }
      }
    }
    const ready = on && Object.entries(kinds).every(([name, c]) => c.broken === 0 && (name === "authenticators" || c.sealed === c.total));
    return { on, ready, kinds };
  });
}
