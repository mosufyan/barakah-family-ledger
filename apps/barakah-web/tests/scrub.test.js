import { describe, expect, it } from "vitest";
import { scrubBreadcrumb, scrubEvent, scrubUrl } from "../src/scrub.js";

// Made-up secrets only.
describe("error reports never carry a link's secret", () => {
  it("drops everything after # or ?", () => {
    expect(scrubUrl("https://barakah.example/#share=abc.def")).toBe("https://barakah.example/");
    expect(scrubUrl("https://barakah.example/reset?token=xyz")).toBe("https://barakah.example/reset");
    expect(scrubUrl("/api/start?token=t1#x")).toBe("/api/start");
  });

  it("cleans the page, the steps before an error, requests and timings", () => {
    const event = {
      request: { url: "https://barakah.example/#invite=secret1", query_string: "a=b", headers: { Referer: "https://barakah.example/#reset=secret2" } },
      transaction: "/#share=secret3",
      breadcrumbs: [{ category: "navigation", data: { from: "/#start=secret4", to: "/daily" } }, { category: "fetch", data: { url: "/api/start?token=secret5" } }],
      spans: [{ description: "GET /api/start?token=secret6", data: { url: "/api/start?token=secret7", "http.query": "token=secret8" } }],
    };
    expect(JSON.stringify(scrubEvent(event))).not.toMatch(/secret\d/);
    expect(event.request.url).toBe("https://barakah.example/");
  });

  it("cleans a step on its own too", () => {
    expect(scrubBreadcrumb({ data: { to: "/#share=s" } }).data.to).toBe("/");
  });
});
