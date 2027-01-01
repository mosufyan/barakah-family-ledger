/**
 * Settings, "Understand me better": the notice, and one person's own switch. The words come from the server together
 * with the version they say yes to, so what is on the page is always what is agreed to (lib/smartAnswers.js).
 */
import { cloudSmartAnswers, cloudSetSmartAnswers } from "../cloud.js";
import { icon } from "../daily/icons.js";
import { applyDataCss } from "../domCss.js";
import { escapeHtml as e } from "../escapeHtml.js";

/** "Now: Grok, with Claude as the backup." */
export const servicesNow = (services) => (services.length ? `Now: ${services[0].name}${services[1] ? `, with ${services[1].name} as the backup` : ""}.` : "");

/** @param {any} choice what the server said, or null while it is on its way */
export function understandHtml(choice, { problem = "", busy = false } = {}) {
  const trouble = problem ? `<p class="u-problem" role="alert">${e(problem)}</p>` : "";
  if (!choice) return `<div class="card section panel-card">${trouble || '<p class="muted" role="status">Loading…</p>'}${problem ? '<div class="row stack-mt-10"><button type="button" data-u-retry>Try again</button></div>' : ""}</div>`;
  const { on, askAgain, available, services, notice } = choice;
  const parts = notice.parts.map((x) => `<li><span class="d-badge" data-css="--tint:${e(x.color)}">${icon(x.icon)}</span><div><strong>${e(x.title)}</strong><p>${e(x.words)}${x.id === "service" && services.length ? ` ${e(servicesNow(services))}` : ""}</p></div></li>`).join("");
  const chooser = available
    ? `<label class="u-switch"><span><strong id="u-name">${e(notice.title)}</strong><small id="u-state" role="status">${busy ? "Saving…" : on ? "On. Most of what you ask may be sent." : "Off. Nothing is sent by this."}</small></span>
        <input type="checkbox" role="switch" data-u-switch aria-labelledby="u-name" aria-describedby="u-state" ${on ? "checked" : ""} ${busy ? 'aria-disabled="true"' : ""} /></label>`
    : `<div class="u-closed"><span class="d-badge" data-css="--tint:#A97418">${icon("lock.fill")}</span><div><strong>Your household does not have this</strong><p>The Barakah admin decides that. ${on ? "You turned it on before, so it works again if they bring it back." : "The assistant works without it."}</p></div></div>
      ${on ? `<div class="row"><button type="button" data-u-off ${busy ? "disabled" : ""}>Turn it off</button></div>` : ""}`;
  const choiceCard = `<section class="card section panel-card u-card" aria-label="Your choice">${chooser}${trouble}</section>`;
  // The notice comes before the switch. Where there is no switch, that is said first.
  return `${askAgain && available ? `<p class="u-again" role="status">${icon("repeat")}<span>This notice has changed since you turned this on, so it is off again. Read it, then choose.</span></p>` : ""}
    ${available ? "" : choiceCard}
    <section class="card section panel-card u-card" aria-label="${e(notice.title)}"><p>${e(notice.about)}</p><ul class="u-parts">${parts}</ul></section>
    ${available ? choiceCard : ""}`;
}

/** Kept between redraws of the page, for the person it belongs to only. */
let kept = { of: "", choice: null };

export function mountUnderstand(root, { member, done = () => {} }) {
  if (kept.of !== member.id) kept = { of: member.id, choice: null };
  let problem = "";
  let busy = false;
  const mine = () => root.isConnected && kept.of === member.id;
  const draw = () => {
    if (!mine()) return;
    const held = root.contains(document.activeElement);
    root.innerHTML = understandHtml(kept.choice, { problem, busy });
    applyDataCss(root);
    if (held) root.querySelector("[data-u-switch], [data-u-off], [data-u-retry]")?.focus({ preventScroll: true });
  };
  const load = async () => {
    try {
      const choice = await cloudSmartAnswers();
      if (kept.of === member.id && !busy) kept.choice = choice;
    } catch (reason) {
      if (!kept.choice) problem = reason.message;
    }
    draw();
  };
  const choose = async (on) => {
    if (busy) return draw();
    [busy, problem] = [true, ""];
    draw();
    try {
      const choice = await cloudSetSmartAnswers({ on, notice: kept.choice.notice.version });
      if (kept.of === member.id) kept.choice = choice;
      busy = false;
      done(on ? "Turned on for you" : "Turned off for you");
    } catch (reason) {
      [busy, problem] = [false, reason.message];
      // The notice changed, or the household lost it: show how things are now, with the reason.
      if ([403, 409].includes(reason.status)) await load();
    }
    draw();
  };
  root.addEventListener("change", (event) => { if (event.target.matches("[data-u-switch]")) void choose(event.target.checked); });
  root.addEventListener("click", (event) => {
    if (event.target.closest("[data-u-off]")) void choose(false);
    if (event.target.closest("[data-u-retry]")) { problem = ""; draw(); void load(); }
  });
  draw();
  void load();
}
