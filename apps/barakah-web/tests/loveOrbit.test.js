import { describe, expect, it } from "vitest";
import { heartOrbitHtml } from "../src/loveOrbit.js";
import { renderLandingPage } from "../src/landing.js";

describe("heartOrbitHtml", () => {
  it("builds hero/mini/badge orbits with a heart svg (no outer lining)", () => {
    const hero = heartOrbitHtml({ size: "hero", title: "Shared households" });
    expect(hero).toContain("love-orbit-hero");
    expect(hero).toContain("love-orbit-heart");
    expect(hero).not.toContain("love-orbit-heart-outline");
    expect(hero).toContain("Shared households");
    expect(hero).toContain("love-orbit-ring");

    const mini = heartOrbitHtml({ size: "mini" });
    expect(mini).toContain("love-orbit-mini");
    expect(mini).not.toContain("love-orbit-title");

    const badge = heartOrbitHtml({ size: "badge", className: "brand-love-orbit" });
    expect(badge).toContain("love-orbit-badge");
    expect(badge).toContain("brand-love-orbit");
    expect(badge).toContain('aria-hidden="true"');
    expect(badge).not.toContain("love-orbit-title");
  });

  it("escapes untrusted title and className values", () => {
    const html = heartOrbitHtml({
      size: "hero",
      title: `<img src=x onerror=alert(1)>`,
      className: `evil" onclick=alert(1)`,
    });
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;img");
    expect(html).not.toContain("onclick=alert");
    expect(html).not.toContain('evil"');
  });
});

describe("landing hero UX", () => {
  it("circles the logo with badges like the iPhone app, and names no one in the footer", () => {
    const html = renderLandingPage({ screen: "home" });
    expect(html).toContain("w-sky");
    expect(html.match(/class="w-ring/g)).toHaveLength(2);
    expect(html).not.toContain("twin-maps");
    expect(html).not.toContain("twin-map-usa");
    expect(html).not.toContain("twin-map-india");
    expect(html).toContain("Request access");
    expect(html).toContain("Sign in");
    expect(html).toContain("lp-foot");
    expect(html).not.toMatch(/love-pair/);
  });

  it("shows mini heart orbit on auth screens", () => {
    const login = renderLandingPage({ screen: "login" });
    expect(login).toContain("love-orbit-mini");
    const request = renderLandingPage({ screen: "request" });
    expect(request).toContain("love-orbit-mini");
  });
});
