/** Every film must mark each step its guide has now, so the words change with the picture. Run after recording. */
import { readFileSync, readdirSync } from "node:fs";
import { guidesFor } from "../../barakah-web/src/guides.js";
import { CHANGE_GUIDES, changesOn } from "../../barakah-web/src/assistant/changes.js";

const here = new URL("..", import.meta.url);
const guides = new Map(["owner", "editor", "viewer"].flatMap((role) => guidesFor("ios", role)).map((g) => [g.id, g]));
const scripts = readdirSync(new URL("Films/Scripts/", here)).map((f) => readFileSync(new URL(`Films/Scripts/${f}`, here), "utf8")).join("\n");
const marks = JSON.parse(readFileSync(new URL("Barakah/Films/guide-steps.json", here), "utf8"));
const films = new Set(readdirSync(new URL("Barakah/Films/", here)).flatMap((f) => f.match(/^guide-(.+)\.mp4$/)?.[1] ?? []));
const wrong = [], none = [];
for (const [id, guide] of guides) {
  const script = scripts.split(`film("${id}")`)[1]?.split(/\n    (?:private )?func /)[0];
  const want = guide.steps.length - 1;
  if (!script) { none.push(id); continue; }
  const has = script.split("step();").length - 1;
  if (has !== want) wrong.push(`${id}: the guide has ${want + 1} steps, its script marks ${has + 1}`);
  for (const name of [id, `${id}-dark`]) {
    if (!films.has(name)) wrong.push(`${name}: not recorded`);
    else if (marks[name]?.length !== want) wrong.push(`${name}: recorded with ${(marks[name]?.length ?? 0) + 1} steps, the guide has ${want + 1}`);
  }
}
// Those of guides that are switched off for now are kept for the day they are back (src/assistant/changes.js).
for (const name of films) if (!guides.has(name.replace(/-dark$/, "")) && !(!changesOn() && CHANGE_GUIDES.has(name.replace(/-dark$/, "")))) wrong.push(`${name}: no such guide`);
console.log(`${guides.size} guides, ${films.size} films. No script: ${none.join(", ") || "none"}`);
if (wrong.length) { console.log(wrong.join("\n")); process.exitCode = 1; }
