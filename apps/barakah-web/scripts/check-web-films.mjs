/** Every web guide has a clip in both looks that marks each step it has now, or a reason why it cannot be filmed. Run after recording. */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { guidesFor } from "../src/guides.js";
import { films, STILL } from "./web-film-scripts.mjs";

const CLIPS = new URL("../public/clips/web/", import.meta.url), TIMES = new URL("../src/guide/web-clips.json", import.meta.url);
/** In bytes: a clip is asked for when its guide is opened, and has to start soon on a slow line. */
const HEAVIEST = 900_000;

/** @returns {{ wrong: string[], guides: number, filmed: string[], still: string[], bytes: number }} */
export function checkFilms() {
  const guides = new Map(["owner", "editor", "viewer", "contributor"].flatMap((role) => guidesFor("web", role)).map((g) => [g.id, g]));
  const times = JSON.parse(readFileSync(TIMES, "utf8")), size = (name) => statSync(new URL(`${name}.mp4`, CLIPS)).size;
  const made = new Set(existsSync(CLIPS) ? readdirSync(CLIPS).filter((f) => f.endsWith(".mp4")).map((f) => f.slice(0, -4)) : []);
  const wrong = [], filmed = [], still = [];
  for (const [id, guide] of guides) {
    if (STILL[id]) { still.push(id); if (films[id]) wrong.push(`${id}: has a script, and a reason not to have one`); continue; }
    filmed.push(id);
    if (!films[id]) wrong.push(`${id}: no script`);
    for (const name of [id, `${id}-dark`]) {
      const at = times[name];
      if (!made.has(name)) wrong.push(`${name}: not recorded`);
      else if (size(name) > HEAVIEST) wrong.push(`${name}: ${Math.round(size(name) / 1000)} KB, too heavy`);
      if (at?.length !== guide.steps.length - 1) wrong.push(`${name}: recorded with ${(at?.length ?? 0) + 1} steps, the guide has ${guide.steps.length}`);
      else if (at.some((x, i) => !(x > (at[i - 1] ?? 0) && x < 1))) wrong.push(`${name}: its step times are not in order`);
    }
  }
  const known = (name) => filmed.includes(name.replace(/-dark$/, ""));
  for (const name of new Set([...made, ...Object.keys(times)])) if (!known(name)) wrong.push(`${name}: no such guide to film`);
  for (const id of [...Object.keys(films), ...Object.keys(STILL)]) if (!guides.has(id)) wrong.push(`${id}: has a script, but is no guide`);
  return { wrong, guides: guides.size, filmed, still, bytes: [...made].reduce((sum, name) => sum + size(name), 0) };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const { wrong, guides, filmed, still, bytes } = checkFilms();
  console.log(`${guides} guides, ${filmed.length} filmed in light and dark (${(bytes / 1e6).toFixed(1)} MB). A still picture only: ${still.map((id) => `${id} (${STILL[id]})`).join(" ") || "none"}`);
  if (wrong.length) { console.log(wrong.join("\n")); process.exitCode = 1; }
}
