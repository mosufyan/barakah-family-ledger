import { describe, expect, it } from "vitest";
import { problems, versions } from "../scripts/version.mjs";

const all = (version) => ({ "package.json": [version], "package-lock.json": [version, version], "the iPhone app": [version, version] });

describe("one version for the website and the iPhone app", () => {
  it("is the same everywhere today", () => {
    expect(problems(versions())).toEqual([]);
  });

  it("notices a place left behind, a place with none, and what is not a version", () => {
    expect(problems(all("1.2.3"))).toEqual([]);
    expect(problems({ ...all("1.2.3"), "the iPhone app": ["1.2.3", "1.2.2"] })).toEqual(["the iPhone app says 1.2.3 and 1.2.2, not 1.2.3"]);
    expect(problems({ ...all("1.2.3"), "the iPhone app": [] })).toEqual(["the iPhone app says nothing, not 1.2.3"]);
    for (const bad of ["1.2", "v1.2.3", "01.2.3", "1.2.3-beta", ""]) expect(problems(all(bad))).toHaveLength(1);
  });
});
