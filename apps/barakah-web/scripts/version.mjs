// One version number for the website and the iPhone app.
//   node scripts/version.mjs 1.2.0   sets it everywhere
//   node scripts/version.mjs         checks that it is the same everywhere, and prints it
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const at = (path) => new URL(path, import.meta.url);
const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const PACKAGE = at("../package.json");
const LOCK = at("../package-lock.json");
const PROJECT = at("../../barakah-ios/Barakah.xcodeproj/project.pbxproj");
const read = (file) => readFileSync(file, "utf8");
const json = (file) => JSON.parse(read(file));

/** Every place the version is written, and what each says. */
export function versions() {
  const lock = json(LOCK);
  return {
    "package.json": [json(PACKAGE).version],
    "package-lock.json": [lock.version, lock.packages[""].version],
    "the iPhone app": [...read(PROJECT).matchAll(/MARKETING_VERSION = ([^;]+);/g)].map((m) => m[1]),
  };
}

/** @returns {string[]} what is wrong, in words */
export function problems(found) {
  const wanted = found["package.json"][0];
  const wrong = SEMVER.test(wanted) ? [] : [`"${wanted}" is not a version such as 1.2.0`];
  for (const [place, all] of Object.entries(found)) {
    if (!all.length || all.some((v) => v !== wanted)) wrong.push(`${place} says ${[...new Set(all)].join(" and ") || "nothing"}, not ${wanted}`);
  }
  return wrong;
}

function set(version) {
  if (!SEMVER.test(version)) throw new Error(`"${version}" is not a version such as 1.2.0`);
  const pack = json(PACKAGE);
  pack.version = version;
  writeFileSync(PACKAGE, `${JSON.stringify(pack, null, 2)}\n`);
  const lock = json(LOCK);
  lock.version = version;
  lock.packages[""].version = version;
  writeFileSync(LOCK, `${JSON.stringify(lock, null, 2)}\n`);
  writeFileSync(PROJECT, read(PROJECT).replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv[2]) set(process.argv[2]);
  const wrong = problems(versions());
  if (wrong.length) {
    for (const line of wrong) console.error(`::error::${line}. Run: node scripts/version.mjs <version>`);
    process.exit(1);
  }
  console.log(versions()["package.json"][0]);
}
