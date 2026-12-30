import { describe, expect, it } from "vitest";
import { withoutDiagramLinks } from "../src/assistant/formatReply.js";

describe("diagrams from the assistant", () => {
  it("cannot link anywhere", () => {
    const src = 'flowchart LR\n  A[Rent] --> B[Food]\n  click A "https://example.com" "Open"\n    CLICK B call evil()\n  href A "https://x.test"\n  callback B fn';
    expect(withoutDiagramLinks(src)).toBe("flowchart LR\n  A[Rent] --> B[Food]");
  });

  it("keeps every other line, including words that only start like a link", () => {
    const src = "pie title Spending\n  \"Clicks and taps\" : 4\n  \"Food\" : 6";
    expect(withoutDiagramLinks(src)).toBe(src);
    expect(withoutDiagramLinks("")).toBe("");
  });
});
