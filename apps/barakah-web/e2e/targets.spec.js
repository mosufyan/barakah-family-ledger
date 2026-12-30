import { expect, openApp, openTab, signedIn, TABS, test } from "./fixtures.js";

/**
 * Every control a finger has to hit is at least 44 by 44 points on a phone (Apple's guideline),
 * counting the padding around it that still takes the tap. Text links inside a sentence are exempt.
 */
async function smallTargets(page) {
  return page.evaluate(() => {
    const small = [];
    for (const el of document.querySelectorAll("button, a[href], [role=button], input:not([type=hidden]), select, summary, [role=tab], [role=radio], [role=switch]")) {
      const box = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (!box.width || !box.height || style.visibility === "hidden" || el.closest("[hidden],[inert],[aria-hidden=true]")) continue;
      if (el.tagName === "A" && style.display === "inline" && el.parentElement && /P|LI|SPAN|SMALL/.test(el.parentElement.tagName)) continue;
      if (el.matches("input[type=checkbox], input[type=radio]") && el.closest("label")) {
        const l = el.closest("label").getBoundingClientRect();
        if (l.height >= 43.5 && l.width >= 43.5) continue;
      }
      if (box.width < 43.5 || box.height < 43.5) {
        const name = (el.getAttribute("aria-label") || el.textContent || el.getAttribute("name") || el.getAttribute("data-action") || el.className || (el.tagName + (el.type ? ":" + el.type : "") + (el.id ? "#" + el.id : ""))).trim().replace(/\s+/g, " ").slice(0, 40);
        small.push(`${name} ${Math.round(box.width)}x${Math.round(box.height)}`);
      }
    }
    return [...new Set(small)];
  });
}

for (const tab of [...TABS, "daily/overview", "daily/budget", "daily/wallets"]) {
  signedIn(`every control on ${tab} is big enough to tap`, async ({ page }, info) => {
    test.skip(info.project.name !== "phone", "Tap size matters on touch screens");
    await openApp(page, "light");
    await openTab(page, tab);
    expect(await smallTargets(page)).toEqual([]);
  });
}
