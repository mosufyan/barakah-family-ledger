import { afterEach, describe, expect, it } from "vitest";
import { turnstileRequired } from "../lib/turnstile.js";

describe("turnstileRequired", () => {
  const prevApp = process.env.CURSOR_APP_ID;
  const prevNode = process.env.NODE_ENV;

  afterEach(() => {
    if (prevApp == null) delete process.env.CURSOR_APP_ID;
    else process.env.CURSOR_APP_ID = prevApp;
    if (prevNode == null) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNode;
  });

  it("is required when hosted", () => {
    process.env.CURSOR_APP_ID = "app_live";
    expect(turnstileRequired()).toBe(true);
  });

  it("is not required for local development", () => {
    delete process.env.CURSOR_APP_ID;
    process.env.NODE_ENV = "development";
    expect(turnstileRequired()).toBe(false);
  });
});
