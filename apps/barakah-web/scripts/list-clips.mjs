// Writes src/clipList.js: which real clips of the iPhone app exist, so "How it works"
// shows a clip where there is one and the real picture where there is not.
//   node scripts/list-clips.mjs
import { readdirSync, writeFileSync } from "node:fs";

const dir = new URL("../public/clips/", import.meta.url).pathname;
const names = (app) => readdirSync(`${dir}${app}`).filter((f) => f.endsWith(".mp4")).map((f) => f.slice(0, -4))
  .filter((name) => readdirSync(`${dir}${app}`).includes(`${name}.jpg`)).sort();
const list = { ios: names("ios") };
writeFileSync(new URL("../src/clipList.js", import.meta.url), `// Made by scripts/list-clips.mjs from public/clips. Do not edit by hand.\nexport const CLIP_LIST = ${JSON.stringify(list, null, 2)};\n`);
console.log(`ios ${list.ios.length}`);
