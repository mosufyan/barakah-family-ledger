import { describe, expect, it } from "vitest";
import { monthsIn, sidesIn, spanIn } from "../lib/assistant/familyMonths.js";

const TODAY = "2026-12-16";
const span = (text, today = TODAY) => { const s = spanIn(text, today); return s && `${s.start} ${s.end}`; };
const sides = (text) => { const s = sidesIn(text, TODAY); return s && [s.a.name, s.b.name]; };

describe("the months a question is about", () => {
  it.each([
    ["spending in march 2025", "2025-03 2025-03"], ["our costs last month", "2026-11 2026-11"], ["our costs this month", "2026-12 2026-12"],
    ["in the last 3 months", "2026-09 2026-11"], ["over the past 18 months", "2025-06 2026-11"], ["since november 2024", "2024-11 2026-12"],
    ["between april and july", "2026-04 2026-07"], ["from november 2025 to february 2026", "2025-11 2026-02"], ["from november to february 2026", "2025-11 2026-02"],
    ["in march last year", "2025-03 2025-03"], ["in the summer", "2026-06 2026-08"],
    ["what may we spend", null], ["in 2025", null], ["how much will we spend next month", null],
  ])("%s", (text, months) => expect(span(text)).toBe(months));

  it("counts the running month in the last months only once it is over", () => {
    expect(span("in the last 3 months", "2026-12-30")).toBe("2026-09 2026-11");
    expect(span("in the last 3 months", "2026-12-31")).toBe("2026-10 2026-12");
    expect(span("in the last 3 months", "2027-01-01")).toBe("2026-10 2026-12");
  });

  it("takes a month without its year as the latest one that has begun", () => {
    expect(span("in october", "2026-03-10")).toBe("2025-10 2025-10");
    expect(span("last month", "2026-01-10")).toBe("2025-12 2025-12");
    expect(monthsIn(spanIn("since november 2024", TODAY))).toBe(26);
  });

  it.each([
    ["did we spend more in may 2026 than in january 2024", ["May 2026", "January 2024"]], ["our spending march vs april 2025", ["March 2025", "April 2025"]],
    ["compare april and july", ["April 2026", "July 2026"]], ["the difference between april and july", ["April 2026", "July 2026"]], ["our spending in april and july", ["April 2026", "July 2026"]],
    ["more in march this year than last year", ["March 2026", "March 2025"]], ["did we spend less this month than last month", ["December 2026", "November 2026"]],
    ["compare january to march 2025 with april to june 2025", ["January to March 2025", "April to June 2025"]],
    ["spending between april and july", null], ["compare 2024 and 2025", null],
  ])("two sides: %s", (text, names) => expect(sides(text)).toEqual(names));
});
