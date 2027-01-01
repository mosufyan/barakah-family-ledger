import { describe, expect, it } from "vitest";
import { scrubAll, scrubBreadcrumb, scrubEvent, scrubUrl } from "../src/scrub.js";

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

  it("cleans every kind of report at the door, and leaves other words alone", () => {
    const made = [{ dsn: "https://key@o1.ingest.us.sentry.io/2", trace: { transaction: "/#share=secret1" } }, [[{ type: "span" }, { items: [
      { name: "load", attributes: { "url.full": { value: "https://barakah.example/#share=secret2.secret3", type: "string" } } },
      { body: "Went to #invite=secret4 and /reset?token=secret5 then home" }] }]]];
    const clean = scrubAll(made);
    expect(JSON.stringify(clean)).not.toMatch(/secret\d/);
    expect(clean[0].dsn).toBe("https://key@o1.ingest.us.sentry.io/2");
    expect(clean[1][0][1].items[1].body).toBe("Went to  and /reset then home");
    expect(made[0].trace.transaction).toContain("secret1");
    expect(scrubAll(["Is it ok? Yes", 3, null, true])).toEqual(["Is it ok? Yes", 3, null, true]);
  });
});
