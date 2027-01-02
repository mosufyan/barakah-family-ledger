/** "Understand me better" on the page: the notice, the switch, and the small offer in the assistant. */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { NOTICE, NOTICE_VERSION } from "../lib/smartAnswers.js";
import { offerHtml, understandOffer } from "../src/assistant/understandOffer.js";
import { understandHtml } from "../src/settings/understand.js";

const GROK = { id: "grok", name: "Grok", by: "xAI" };
const CLAUDE = { id: "claude", name: "Claude", by: "Anthropic" };
const choice = (more = {}) => ({ on: false, askAgain: false, available: true, services: [GROK], notice: { version: NOTICE_VERSION, ...NOTICE }, ...more });
const plain = (html) => html.replace(/<svg.*?<\/svg>/g, "").replace(/<[^>]+>/g, " ").replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, " ");

describe("the page", () => {
  it("shows the whole notice before the switch, in its own colours", () => {
    const html = understandHtml(choice());
    for (const part of NOTICE.parts) {
      expect(plain(html)).toContain(part.title);
      expect(plain(html)).toContain(part.words);
      expect(html).toContain(`--tint:${part.color}`);
    }
    expect(html.indexOf(NOTICE.parts.at(-1).title)).toBeLessThan(html.indexOf('role="switch"'));
    expect(html).not.toContain("style=");
  });

  it("has a real switch with a name and its state in words", () => {
    const [off, on] = [understandHtml(choice()), understandHtml(choice({ on: true }))];
    for (const html of [off, on]) expect(html).toMatch(/<input type="checkbox" role="switch"[^>]*aria-labelledby="u-name" aria-describedby="u-state"/);
    expect(off).not.toMatch(/\schecked/);
    expect(on).toMatch(/\schecked/);
    expect(plain(off)).toContain("Off. Nothing is sent by this.");
    expect(plain(on)).toContain("On. Most of what you ask may be sent.");
  });

  it("names the service in use, and the backup only when there is one", () => {
    expect(plain(understandHtml(choice()))).toContain("Now: Grok.");
    expect(plain(understandHtml(choice({ services: [CLAUDE, GROK] })))).toContain("Now: Claude, with Grok as the backup.");
  });

  it("has no dead switch when the household does not have it", () => {
    const html = understandHtml(choice({ available: false, services: [] }));
    expect(html).not.toContain('role="switch"');
    expect(plain(html)).toContain("Your household does not have this");
    expect(html).not.toContain("data-u-off");
    expect(understandHtml(choice({ available: false, on: true }))).toContain("data-u-off");
  });

  it("says when the notice has changed, and shows a problem out loud", () => {
    expect(plain(understandHtml(choice({ askAgain: true })))).toContain("This notice has changed");
    expect(understandHtml(choice(), { problem: "<b>no</b>" })).toContain('role="alert">&lt;b&gt;no&lt;/b&gt;');
    expect(understandHtml(null, { problem: "No" })).toContain("data-u-retry");
  });
});

describe("the offer in the assistant", () => {
  const shelf = () => { const kept = {}; return { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = v; } }; };
  const make = (more = {}) => understandOffer({ member: "m1", load: async () => choice(), open: () => {}, store: shelf(), ...more });

  it("says what it is, that it is optional, and that it is off", () => {
    expect(plain(offerHtml())).toContain("Optional: let an outside AI service read your questions, so Barakah understands them better. It's off now.");
  });

  it("comes only where a yes would work and has not been given", async () => {
    expect(await make().wanted()).toBe(true);
    for (const load of [async () => choice({ on: true }), async () => choice({ available: false }), async () => ({}), async () => null, async () => { throw new Error("older website"); }]) expect(await make({ load }).wanted()).toBe(false);
  });

  it("is answered once for each person and each notice", async () => {
    const store = shelf();
    const first = make({ store });
    await first.wanted();
    first.dismiss();
    expect(await make({ store }).wanted()).toBe(false);
    expect(await make({ store, member: "m2" }).wanted()).toBe(true);
    expect(await make({ store, load: async () => choice({ notice: { version: `${NOTICE_VERSION}-changed` } }) }).wanted()).toBe(true);
  });

  it("opens the notice, and turns nothing on by itself", async () => {
    const open = vi.fn();
    const store = shelf();
    const offer = make({ store, open });
    await offer.wanted();
    offer.open();
    expect(open).toHaveBeenCalledOnce();
    expect(await make({ store }).wanted()).toBe(false);
    expect(readFileSync(new URL("../src/assistant/understandOffer.js", import.meta.url), "utf8")).not.toMatch(/PUT|cloudSet/);
    expect(offerHtml()).toContain("Not now");
  });

  it("works where nothing can be kept", async () => {
    const store = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
    const offer = make({ store });
    expect(await offer.wanted()).toBe(false);
    expect(() => offer.dismiss()).not.toThrow();
  });
});
