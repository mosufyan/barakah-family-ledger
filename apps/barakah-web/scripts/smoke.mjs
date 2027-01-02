// Asks a running Barakah the questions that matter: is it this version, locked down, and keeping private data private?
//   node scripts/smoke.mjs http://127.0.0.1:8080
//   node scripts/smoke.mjs https://barakah.mohammedsufyan.com --live   (also asks for a working database)
import { VERSION } from "../lib/version.js";

const base = process.argv[2]?.replace(/\/$/, "");
const live = process.argv.includes("--live");
if (!/^https?:\/\//.test(base || "")) throw new Error("Give the address to check");
const ask = (path) => fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(20_000), headers: { "user-agent": "barakah-smoke" } });

const HEADERS = {
  "content-security-policy": ["default-src 'self'", "object-src 'none'", "frame-ancestors 'none'"],
  "x-content-type-options": ["nosniff"],
  "referrer-policy": [""],
  "permissions-policy": [""],
  ...(live ? { "strict-transport-security": ["max-age="] } : {}),
};
const PRIVATE = ["/api/ledger", "/api/daily", "/api/console/households"];

async function look() {
  const wrong = [];
  const up = await (await ask("/api/uptime")).json();
  if (up.ok !== true) wrong.push("/api/uptime is not ok");
  if (up.version !== VERSION) wrong.push(`the site is version ${up.version}, not ${VERSION}`);
  if (live && (await (await ask("/api/health")).json()).db !== "up") wrong.push("the database is not up");

  for (const path of ["/", "/console"]) {
    const page = await ask(path);
    if (page.status !== 200) wrong.push(`${path} answered ${page.status}`);
    for (const [name, parts] of Object.entries(HEADERS)) {
      const value = page.headers.get(name);
      for (const part of parts) if (value === null || !value.includes(part)) wrong.push(`${path} is missing ${name}${part && `: ${part}`}`);
    }
    const script = (await page.text()).match(/src="\.?\/?(assets\/[^"]+\.js)"/)?.[1];
    if (!script || (await ask(`/${script}`)).status !== 200) wrong.push(`${path}'s script does not load`);
  }
  for (const path of PRIVATE) {
    const { status } = await ask(path);
    if (status !== 401) wrong.push(`${path} answered ${status} to a stranger, not 401`);
  }
  for (const path of ["/.env", "/package.json", "/server.js", "/lib/db.js"]) {
    const { status } = await ask(path);
    if (status !== 404) wrong.push(`${path} answered ${status}, not 404`);
  }
  return wrong;
}

// A server that is still starting can take a question and never answer. Node stops early when only that is left to wait for
// (the time limit on ask() does not keep it running), so this does, until every turn has been had.
const awake = setInterval(() => {}, 1000);
let wrong;
for (let turn = 1; turn <= 6; turn += 1) {
  wrong = await look().catch((reason) => [`no answer: ${reason.message}`]);
  if (!wrong.length) break;
  if (turn < 6) await new Promise((done) => setTimeout(done, 5000));
}
clearInterval(awake);
for (const line of wrong) console.error(`::error::${line}`);
if (wrong.length) process.exit(1);
console.log(`Barakah ${VERSION} answers, locked down.`);
