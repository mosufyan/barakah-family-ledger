/** The offer to watch a short demo, once per person on each big page of this device. */
import { icon } from "../daily/icons.js";

/** The guide offered first on a page, for people who may change the ledger and for those who may not. */
export const FIRST_ON = {
  dashboard: ["dashboard"], transactions: ["add-entry", "find-entry"], daily: ["daily-start"], zakat: ["zakat"],
  activity: ["activity"], assistant: ["ask"], owner: ["owner-overview"],
};
export const firstGuide = (page, canEdit) => FIRST_ON[page]?.[canEdit ? 0 : FIRST_ON[page].length - 1] || "";

const key = (member) => `barakah-guides-seen:${member}`;
function seen(member) {
  try {
    const list = JSON.parse(localStorage.getItem(key(member)) || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}
export function markSeen(member, page) {
  try {
    localStorage.setItem(key(member), JSON.stringify([...new Set([...seen(member), page])]));
  } catch {
    /* Private windows may refuse storage. The offer then comes back next time. */
  }
}

/** @param {{ page: string, member: string, canEdit: boolean }} o */
export function offerHtml({ page, member, canEdit }) {
  if (!firstGuide(page, canEdit) || seen(member).includes(page)) return "";
  return `<aside class="g-offer" aria-label="Short demo">
    <span class="d-badge" data-css="--tint:#145C5F">${icon("book.fill")}</span>
    <p><strong>New to this page?</strong> See how it works in about ten seconds.</p>
    <button type="button" class="primary" data-action="guide-offer" data-page="${page}">Show me</button>
    <button type="button" class="ghost" data-action="guide-skip" data-page="${page}">Not now</button>
  </aside>`;
}
