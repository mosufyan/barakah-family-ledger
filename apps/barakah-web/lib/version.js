import { readFileSync } from "node:fs";

/** Barakah's version, the same number as its GitHub release and the iPhone app (scripts/version.mjs sets all of them). */
export const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;
