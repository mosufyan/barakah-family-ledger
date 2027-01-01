// One of eight parts, so they run side by side. See tests/assistantManyRun.js.
globalThis.ownHouseholds = true;
const { runShard } = await import("./assistantManyRun.js");
runShard(5, 8);
