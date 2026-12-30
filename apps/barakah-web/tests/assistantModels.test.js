import { afterEach, describe, expect, it, vi } from "vitest";
import { forgetModels, offeredModels } from "../lib/assistant/models.js";
import { CLAUDE_MODELS, DEFAULT_GROK_MODEL, GROK_MODELS } from "../lib/assistant/policy.js";
import { modelChoices } from "../src/assistant/siteControlsUi.js";

afterEach(() => { forgetModels(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("the models the owner can choose", () => {
  it("offers every current Claude and Grok model, newest Grok first", () => {
    expect(CLAUDE_MODELS.map(([id]) => id)).toEqual(expect.arrayContaining(["claude-fable-5-2", "claude-opus-5-5", "claude-sonnet-5-5", "claude-haiku-5-5"]));
    expect(CLAUDE_MODELS.map(([id]) => id)).not.toContain("claude-haiku-4-5");
    expect(DEFAULT_GROK_MODEL).toBe("grok-4.7");
    expect(GROK_MODELS.map(([id]) => id)).toEqual(["grok-4.7", "grok-4.6", "grok-4.5"]);
  });

  it("gives the built-in lists when no key is set, and asks no one", async () => {
    vi.stubEnv("GROK_API_KEY", ""); vi.stubEnv("ANTHROPIC_API_KEY", "");
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    expect(await offeredModels()).toEqual({ grok: GROK_MODELS, claude: CLAUDE_MODELS });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("adds a newer Grok text model xAI lists, leaves out image and voice ones, and asks once a day", async () => {
    vi.stubEnv("GROK_API_KEY", "test-only"); vi.stubEnv("ANTHROPIC_API_KEY", "");
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: [{ id: "grok-4.7" }, { id: "grok-5" }, { id: "grok-image-2" }, { id: "grok-voice-latest" }, { id: "x<script>" }] })));
    vi.stubGlobal("fetch", fetch);
    const got = await offeredModels({ now: 1 });
    expect(got.grok.map(([id]) => id)).toEqual(["grok-4.7", "grok-4.6", "grok-4.5", "grok-5"]);
    await offeredModels({ now: 2 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("keeps the built-in list when xAI cannot be reached", async () => {
    vi.stubEnv("GROK_API_KEY", "test-only"); vi.stubEnv("ANTHROPIC_API_KEY", "");
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("down"); }));
    expect((await offeredModels({ now: 1 })).grok).toEqual(GROK_MODELS);
  });

  it("keeps a saved model that is no longer listed, marked as saved", () => {
    expect(modelChoices(GROK_MODELS, "grok-3-mini").at(-1)).toEqual(["grok-3-mini", "grok-3-mini (saved)"]);
    expect(modelChoices(GROK_MODELS, "grok-4.6")).toEqual(GROK_MODELS);
  });
});
