import { existsSync, readdirSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CLIP_LIST } from "../src/clipList.js";
import { guidesFor } from "../src/guides.js";
import { clipFor, PARTS } from "../src/landingFeatures.js";

const dir = new URL("../public/clips/", import.meta.url).pathname;

describe("real clips on How it works", () => {
  it("lists exactly the clips that are on disk", () => {
    // The public pages show clips of the iPhone app only. Those of the website are for its guides (webClips.test.js).
    expect(Object.keys(CLIP_LIST)).toEqual(["ios"]);
    expect(readdirSync(dir).filter((f) => !f.startsWith(".")).sort()).toEqual(["ios", "web"]);
    const onDisk = readdirSync(`${dir}ios`).filter((f) => f.endsWith(".mp4")).map((f) => f.slice(0, -4)).sort();
    expect(CLIP_LIST.ios, "run node scripts/list-clips.mjs").toEqual(onDisk);
  });

  it("gives every clip an opening picture, and keeps each one small enough to load quickly", () => {
    for (const app of ["ios"]) for (const name of CLIP_LIST[app]) {
      expect(existsSync(`${dir}${app}/${name}.jpg`), `${app}/${name}.jpg`).toBe(true);
      expect(statSync(`${dir}${app}/${name}.mp4`).size, `${app}/${name}.mp4`).toBeLessThan(1_600_000);
      expect(statSync(`${dir}${app}/${name}.mp4`).size, `${app}/${name}.mp4`).toBeGreaterThan(20_000);
    }
  });

  it("names only clips of features the page shows", () => {
    const shown = new Set(PARTS.flatMap((part) => part.features.map(([, id]) => id)));
    const known = new Set([...guidesFor("ios", "owner"), ...guidesFor("web", "owner")].map((g) => g.id));
    for (const id of shown) expect(known.has(id), id).toBe(true);
    const used = new Set([...shown].map((id) => clipFor("ios", id)).filter(Boolean));
    for (const name of CLIP_LIST.ios) expect(used.has(name), `ios/${name} is not shown anywhere`).toBe(true);
    expect(clipFor("web", "dashboard")).toBe(null);
  });

  it("shows most features as a clip in the iPhone app", () => {
    const shown = PARTS.flatMap((part) => part.features.map(([, id]) => id));
    expect(shown.filter((id) => clipFor("ios", id)).length).toBeGreaterThanOrEqual(27);
  });
});

describe("how the server sends files", () => {
  it("sends a clip as a video, so browsers that refuse to guess will play it", async () => {
    const { contentType } = await import("../server.js");
    expect(contentType(".mp4")).toBe("video/mp4");
    expect(contentType(".jpg")).toBe("image/jpeg");
  });

  it("knows the type of every kind of file the site ships", async () => {
    const { contentType } = await import("../server.js");
    const { readdirSync } = await import("node:fs");
    const { extname, join } = await import("node:path");
    const kinds = new Set();
    const walk = (dir) => { for (const e of readdirSync(dir, { withFileTypes: true })) e.isDirectory() ? walk(join(dir, e.name)) : kinds.add(extname(e.name)); };
    walk(new URL("../public", import.meta.url).pathname);
    const unknown = [...kinds].filter((k) => k && contentType(k) === "application/octet-stream");
    expect(unknown).toEqual([]);
  });
});
