// Fails when a page grows past its limit. Sizes are compressed, as a phone downloads them. Build first.
import { readdirSync, readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const DIST = new URL("../dist/", import.meta.url);
/** In KB: what each page needs before it opens. Raise a limit only on purpose. */
const LIMITS = { "index.html": 380, "console.html": 40, "passkey-app.html": 12 };
/** All scripts together, including charts that load only when someone opens one. */
const EVERY_SCRIPT = 2200;

const kb = (name) => gzipSync(readFileSync(new URL(name, DIST))).length / 1024;
let failed = false;
function check(what, size, limit) {
  const over = size > limit;
  failed ||= over;
  console.log(`${over ? "::error::" : ""}${what}: ${size.toFixed(0)} KB of ${limit} KB${over ? ", too large" : ""}`);
}

for (const [page, limit] of Object.entries(LIMITS)) {
  const html = readFileSync(new URL(page, DIST), "utf8");
  const files = new Set([...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+\.(?:js|css))"/g)].map((m) => m[1]));
  if (!files.size) throw new Error(`${page} names no scripts`);
  check(page, [page, ...files].reduce((sum, file) => sum + kb(file), 0), limit);
}
const scripts = readdirSync(new URL("assets/", DIST)).filter((f) => f.endsWith(".js"));
check("every script", scripts.reduce((sum, f) => sum + kb(`assets/${f}`), 0), EVERY_SCRIPT);
if (failed) process.exit(1);
