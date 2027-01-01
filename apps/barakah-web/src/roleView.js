/** Pictures of what each role can do, and of what a household can keep. */
import { escapeHtml as e } from "./escapeHtml.js";
import { LIMIT_LINES, RULE_LINES } from "./limits.js";
import { GIVEN_ROLES, ROLE_IDS, ROLES, roleChart } from "./roles.js";

const lines = (role) => `<ul class="rv-lines">${roleChart(role)
  .map((x) => `<li class="${x.can ? "is-yes" : "is-no"}"><span aria-hidden="true">${x.icon}</span><span>${e(x.title)}</span><b><span aria-hidden="true">${x.can ? "✓" : "✕"}</span><span class="sr-only">${x.can ? "Yes" : "No"}</span></b></li>`)
  .join("")}</ul>`;
const head = ({ icon, name, short }) => `<span class="rv-head"><span class="rv-icon" aria-hidden="true">${icon}</span><span><strong>${e(name)}</strong><small>${e(short)}</small></span></span>`;

/** One role's picture. */
export const roleCardHtml = (role) => {
  const its = ROLES[role] || ROLES.viewer;
  return `<div class="rv-card rv-${ROLES[role] ? role : "viewer"}">${head(its)}<p>${e(its.about)}</p>${lines(ROLES[role] ? role : "viewer")}</div>`;
};
/** Every role side by side. */
export const rolesHtml = (roles = ROLE_IDS) => `<div class="rv-grid">${roles.map(roleCardHtml).join("")}</div>`;
/** The roles an owner can give, as cards to choose from. */
export const rolePickerHtml = (name, chosen = GIVEN_ROLES[0]) => `<fieldset class="rv-grid rv-pick"><legend>Role</legend>${GIVEN_ROLES
  .map((role) => `<label class="rv-card rv-${role}"><input type="radio" name="${e(name)}" value="${role}" ${role === chosen ? "checked" : ""} />${head(ROLES[role])}${lines(role)}</label>`)
  .join("")}</fieldset>`;
export const roleOptionsHtml = (chosen = GIVEN_ROLES[0]) => GIVEN_ROLES.map((role) => `<option value="${role}" ${role === chosen ? "selected" : ""}>${e(ROLES[role].name)}</option>`).join("");

/** What a household can keep. */
export const limitsHtml = () => `<ul class="rv-limits">${LIMIT_LINES.map((x) => `<li><span aria-hidden="true">${x.icon}</span><span><strong>${e(x.title)}</strong><small>${e(x.detail)}</small></span></li>`).join("")}</ul>`;
export const rulesHtml = () => `<ul class="rv-limits rv-rules">${RULE_LINES.map((x) => `<li><span aria-hidden="true">${x.icon}</span><span><strong>${e(x.title)}</strong><small>${e(x.detail)}</small></span></li>`).join("")}</ul>`;
/** Roles, rules and limits, folded so a form stays short. `role` shows only that one. */
export const goodToKnowHtml = ({ role = "", open = false } = {}) => `<div class="rv-know">
  <details ${open ? "open" : ""}><summary>${role ? `What ${e(ROLES[role]?.a || "a Viewer")} can do` : "What each role can do"}</summary>${role ? roleCardHtml(role) : rolesHtml()}</details>
  <details><summary>Rules and limits</summary>${rulesHtml()}${limitsHtml()}</details></div>`;
