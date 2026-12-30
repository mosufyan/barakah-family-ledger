import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  DOCUMENT_CSP,
  DOCUMENT_CSP_DEV,
  relaxDocumentCspMetaForViteDev,
} from "../lib/documentCsp.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("document CSP", () => {
  it("forbids inline scripts in the policy string", () => {
    expect(DOCUMENT_CSP).toMatch(/script-src 'self'/);
    expect(DOCUMENT_CSP).not.toMatch(/script-src[^;]*'unsafe-inline'/);
  });

  it("forbids style unsafe-inline (stylesheets + CSSOM / blob sheets only)", () => {
    expect(DOCUMENT_CSP).toMatch(/style-src 'self' blob:/);
    expect(DOCUMENT_CSP).not.toMatch(/style-src[^;]*'unsafe-inline'/);
  });

  it("relaxes style-src only for Vite serve (HMR inline <style>)", () => {
    expect(DOCUMENT_CSP_DEV).toMatch(/style-src 'self' 'unsafe-inline' blob:/);
    expect(DOCUMENT_CSP_DEV).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    const meta = `<meta http-equiv="Content-Security-Policy" content="style-src 'self' blob:; script-src 'self'" />`;
    expect(relaxDocumentCspMetaForViteDev(meta)).toContain(
      "style-src 'self' 'unsafe-inline' blob:"
    );
    expect(relaxDocumentCspMetaForViteDev(meta)).not.toMatch(
      /script-src[^"']*'unsafe-inline'/
    );
  });

  it("allows media playback for PTT data: and blob: URLs", () => {
    expect(DOCUMENT_CSP).toMatch(/media-src 'self' data: blob:/);
  });

  it("allowlists FX API hosts, metal spot, Turnstile, Sentry ingest, and Grok realtime in connect-src", () => {
    expect(DOCUMENT_CSP).toMatch(
      /connect-src 'self' https:\/\/api\.frankfurter\.dev https:\/\/open\.er-api\.com https:\/\/xaus\.com https:\/\/challenges\.cloudflare\.com https:\/\/\*\.ingest\.sentry\.io https:\/\/\*\.ingest\.us\.sentry\.io https:\/\/api\.x\.ai wss:\/\/api\.x\.ai/
    );
    expect(DOCUMENT_CSP).toMatch(/worker-src 'self' blob:/);
  });

  it("allowlists Turnstile script and frames", () => {
    expect(DOCUMENT_CSP).toContain("https://challenges.cloudflare.com");
    expect(DOCUMENT_CSP).toMatch(/frame-src https:\/\/challenges\.cloudflare\.com/);
  });

  it("index.html mirrors DOCUMENT_CSP via meta and has no inline scripts", () => {
    const html = readFileSync(join(root, "index.html"), "utf8");
    expect(html).toMatch(/http-equiv=["']Content-Security-Policy["']/i);
    expect(html).toContain("script-src 'self'");
    expect(html).toContain("https://challenges.cloudflare.com");
    expect(html).toContain("https://api.frankfurter.dev");
    expect(html).toContain("https://open.er-api.com");
    expect(html).toContain("https://xaus.com");
    expect(html).toContain("https://api.x.ai");
    expect(html).toContain("wss://api.x.ai");
    expect(html).not.toMatch(/script-src[^"']*'unsafe-inline'/);
    expect(html).not.toMatch(/style-src[^"']*'unsafe-inline'/);
    expect(html).toMatch(/style-src 'self' blob:/);
    expect(html).toMatch(/media-src 'self' data: blob:/);
    expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
    expect(html).toContain('src="./theme-boot.js"');
    expect(html).toContain('src="./sw-register.js"');
  });

  it("vite plugin uses strict CSP in preview and relaxed CSP + meta transform in serve", () => {
    const plugin = readFileSync(join(root, "vite-plugin-api.js"), "utf8");
    expect(plugin).toMatch(/DOCUMENT_CSP_DEV/);
    expect(plugin).toMatch(/relaxDocumentCspMetaForViteDev/);
    expect(plugin).toMatch(/configurePreviewServer[\s\S]*DOCUMENT_CSP(?!_DEV)/);
    expect(plugin).toMatch(/configureServer[\s\S]*DOCUMENT_CSP_DEV/);
    expect(plugin).toMatch(/from ["'].\/lib\/documentCsp\.js["']/);
  });
});
