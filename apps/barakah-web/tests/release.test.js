import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { spreadSecrets } from "../lib/loadSecrets.js";
import { browserRelease, releaseName, serverRelease } from "../lib/release.js";

const file = (path) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("the version on error reports", () => {
  it("is the same commit for the browser and the server", () => {
    const env = { RELEASE: "a4aa939", K_REVISION: "barakah-00042-abc" };
    expect(serverRelease(env)).toBe("barakah-web@a4aa939");
    expect(browserRelease(env)).toBe(serverRelease(env));
    expect(releaseName("barakah-web@a4aa939")).toBe("barakah-web@a4aa939");
    expect(releaseName("a4aa939-dirty")).toBe("barakah-web@a4aa939-dirty");
  });

  it("cannot be blanked or renamed by the secrets or an empty setting", () => {
    const env = { RELEASE: "a4aa939", SENTRY_RELEASE: "", BARAKAH_SECRETS: JSON.stringify({ RELEASE: "other", SENTRY_RELEASE: "barakah-web@0.0.0" }) };
    spreadSecrets(env);
    expect(serverRelease(env)).toBe("barakah-web@a4aa939");
  });

  it("falls back as before when no commit is given", () => {
    const now = new Date("2026-12-29T20:23:45Z");
    expect(browserRelease({ RELEASE: "" }, now)).toBe("barakah-web@2026-12-29T2023");
    expect(browserRelease({ VITE_RELEASE: "barakah-web@mine" }, now)).toBe("barakah-web@mine");
    expect(serverRelease({ RELEASE: "", SENTRY_RELEASE: "mine", K_REVISION: "barakah-00042-abc" })).toBe("mine");
    expect(serverRelease({ RELEASE: "", SENTRY_RELEASE: " ", K_REVISION: "barakah-00042-abc" })).toBe("barakah-00042-abc");
    expect(serverRelease({})).toBe("barakah-web");
  });

  it("refuses anything that is not a plain version", () => {
    for (const bad of ["-dirty", "a b", "a/b", "a\nb", '"><script>', "x".repeat(65), undefined]) expect(releaseName(bad)).toBe("");
  });

  it("is passed to both halves of the image, by GitHub and by hand", () => {
    const [build, runtime] = file("../Dockerfile").split(/^FROM .* AS runtime$/m);
    expect(build).toMatch(/ARG RELEASE=""\nRUN npx vite build/);
    expect(runtime).toMatch(/ARG RELEASE=""\nENV RELEASE=\$RELEASE/);
    expect(file("../../../.github/workflows/barakah-web-ci.yml")).toContain('--build-arg "RELEASE=${GITHUB_SHA::7}"');
    expect(file("../cloudbuild.yaml")).toContain('"RELEASE=${_RELEASE}"');
    expect(file("../HOSTING.md")).toContain('--config cloudbuild.yaml --substitutions "_RELEASE=$RELEASE"');
  });
});
