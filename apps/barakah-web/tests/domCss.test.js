import { describe, expect, it } from "vitest";
import { applyDataCss } from "../src/domCss.js";

/** Minimal stand-in for an element with CSSOM style + querySelectorAll. */
function fakeRoot(dataCss) {
  const style = {
    props: Object.create(null),
    setProperty(prop, val) {
      this.props[prop] = val;
    },
    getPropertyValue(prop) {
      return this.props[prop] || "";
    },
    get opacity() {
      return this.props.opacity || "";
    },
  };
  const el = {
    style,
    getAttribute() {
      return dataCss;
    },
  };
  return {
    querySelectorAll(sel) {
      return sel.includes("[data-css]") ? [el] : [];
    },
    el,
  };
}

describe("applyDataCss", () => {
  it("applies custom properties and declarations from data-css via CSSOM", () => {
    const root = fakeRoot("--swatch:#abc123;opacity:0.5");
    applyDataCss(root);
    expect(root.el.style.getPropertyValue("--swatch")).toBe("#abc123");
    expect(root.el.style.getPropertyValue("opacity")).toBe("0.5");
  });

  it("ignores empty or malformed declarations", () => {
    const root = fakeRoot(";; :bad;--ok:1");
    applyDataCss(root);
    expect(root.el.style.getPropertyValue("--ok")).toBe("1");
    expect(root.el.style.getPropertyValue("")).toBe("");
  });
});
