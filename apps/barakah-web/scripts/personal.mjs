/**
 * People's details (emails, names, why someone asked to join) into their sealed form.
 *
 *   node scripts/personal.mjs verify          counts only: total, sealed, matching, mismatched
 *   node scripts/personal.mjs backfill        phase A: seals the rows that are not sealed yet
 *   node scripts/personal.mjs finish --yes    phase B: removes the old readable columns, for good
 *   node scripts/personal.mjs restore         going back: writes the old columns again
 *   node scripts/personal.mjs undo --yes      going back: restore, then takes the new columns away
 *   node scripts/personal.mjs seal-rest --yes seals household names and alert addresses, and from then on
 *                                             authenticator secrets as people sign in with a code
 *   node scripts/personal.mjs verify-rest     counts only, for those
 *   node scripts/personal.mjs restore-rest --yes  going back to the version before that: run it first
 *   node scripts/personal.mjs recover         after a lost data key: a household's recovery key, typed on
 *                                             standard input, opens its records for the server's new key
 *
 * It works on the database in DATABASE_URL, with the same DATA_ENCRYPTION_KEY the server has.
 * It prints counts, never an email, a name or a key.
 */
const [command, ...flags] = process.argv.slice(2);
const sure = flags.includes("--yes");
const COMMANDS = ["verify", "backfill", "finish", "restore", "undo", "recover", "seal-rest", "verify-rest", "restore-rest"];

if (!COMMANDS.includes(command)) {
  console.log(`personal: choose one of ${COMMANDS.join(", ")}`);
  process.exit(command ? 1 : 0);
}
if (!process.env.DATABASE_URL?.trim()) {
  console.log("personal: no DATABASE_URL, nothing to do");
  process.exit(0);
}
if (["finish", "undo", "seal-rest", "restore-rest"].includes(command) && !sure) {
  console.log(`personal: ${command} changes what is stored. Take a backup, then add --yes.`);
  process.exit(1);
}

const { backfillPersonal, finishPersonal, recoverWithCode, restorePlain, undoPersonal, verifyPersonal } = await import("../lib/personalBackfill.js");

const { restoreRest, sealRest, verifyRest } = await import("../lib/sealRest.js");

const table = (kinds) => console.table(kinds);
let failed = false;
try {
  if (command === "verify") {
    const checked = await verifyPersonal();
    table(checked.kinds);
    console.log(checked.ready ? "personal: every row is sealed and matches. Ready for phase B." : "personal: NOT ready for phase B.");
    failed = !checked.ready;
  } else if (command === "backfill") {
    const counts = await backfillPersonal();
    table(counts);
    const checked = await verifyPersonal();
    table(checked.kinds);
    failed = !checked.ready;
    console.log(failed ? "personal: some rows are not sealed or do not match. Run again, or look at the counts." : "personal: every row is sealed and matches.");
  } else if (command === "finish") {
    const done = await finishPersonal();
    table(done.kinds);
    if (done.done) {
      console.log("personal: the old columns are removed.");
    } else {
      console.log("personal: NOT done. Some rows are not sealed or do not match; nothing was removed.");
      failed = true;
    }
  } else if (command === "restore") {
    const counts = await restorePlain();
    table(counts);
    failed = Object.values(counts).some((c) => c.failed > 0);
  } else if (command === "recover") {
    // Typed, or piped in: never an argument, so it is not kept in the shell's history.
    console.log("personal: type the household's recovery key, then Enter.");
    const { createInterface } = await import("node:readline");
    const lines = createInterface({ input: process.stdin });
    const code = await new Promise((done) => lines.once("line", done));
    lines.close();
    const done = await recoverWithCode(String(code).trim());
    console.log(done ? `personal: ${done.written} records written for this server's key, ${done.locked} still locked.` : "personal: that is no household's recovery key. Nothing was changed.");
    failed = !done || done.locked > 0;
  } else if (command === "seal-rest" || command === "verify-rest") {
    if (command === "seal-rest") table(await sealRest());
    const checked = await verifyRest();
    table(checked.kinds);
    if (!checked.on) console.log("personal: not switched on yet. Household names and alert addresses are readable.");
    else console.log(checked.ready ? "personal: sealed. Authenticators are sealed at each person's next sign-in with a code." : "personal: some rows are not sealed or do not open. Run seal-rest again, or look at the counts.");
    failed = checked.on && !checked.ready;
  } else if (command === "restore-rest") {
    const counts = await restoreRest();
    table(counts);
    failed = Object.values(counts).some((c) => c.failed > 0);
  } else if (command === "undo") {
    const done = await undoPersonal();
    table(done.restored);
    console.log(done.done ? "personal: the new columns are removed." : "personal: NOT done. Some rows could not be written back; nothing was removed.");
    failed = !done.done;
  }
} catch (reason) {
  // Only what this script itself says: a database error can quote a row.
  console.log(`personal: stopped. ${reason?.name === "DataLocked" || /data key/.test(String(reason?.message)) ? reason.message : "The database refused a step; nothing more was changed."}`);
  failed = true;
}
process.exit(failed ? 1 : 0);
