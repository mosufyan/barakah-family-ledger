/** Fields about people, data, categories and the exchange rate → a draft intent. */
import { CLEAR_FAMILY } from "./permissions.js";
import { CUSTOM_CATEGORY_BUCKETS, builtinCategoriesForKind } from "../../src/categories.js";
import { normalizeState } from "../../src/model.js";
import { household, sql } from "../db.js";
import { withDetails } from "../personal.js";
import { canConfirmAdminIntent } from "./adminTools.js";
import { meantYearId } from "./ledgerTools.js";
import { canConfirmWriteIntent } from "./ledgerWrite.js";
import { tokens } from "./writeParse.js";
import { GIVEN_ROLES, givenRole, ROLES } from "../../src/roles.js";

const ADMIN = {
  backup: ["backup_download", "download a backup"],
  export: ["export_trigger", "export a report"],
  invite: ["invite_create", "invite people"],
  set_role: ["member_set_role", "change someone's role"],
  remove_member: ["member_remove", "take someone out of the household"],
  sign_out_member: ["member_revoke_sessions", "sign a member out"],
  approve_request: ["access_approve", "approve access requests"],
  deny_request: ["access_deny", "deny access requests"],
};
const LEDGER = {
  add_category: ["category_add", "add categories"],
  remove_category: ["category_remove", "delete categories"],
  set_rate: ["fx_set", "set the exchange rate"],
  fetch_rate: ["fx_fetch", "update the exchange rate"],
  freeze_rate: ["fx_freeze", "freeze the exchange rate"],
  unfreeze_rate: ["fx_freeze", "unfreeze the exchange rate"],
};
export const OWNER_ACTIONS = new Set([...Object.keys(ADMIN), ...Object.keys(LEDGER), "blocked"]);

const no = (message) => ({ ok: false, message });
const ask = (message) => ({ ok: false, ask: true, message });
const nameOf = (p) => p.name || p.email;

function matchPeople(list, { person, email }) {
  if (email) return list.filter((p) => String(p.email).toLowerCase() === email);
  const want = tokens(person);
  if (!want.length) return [];
  const exact = list.filter((p) => tokens(p.name).join(" ") === want.join(" "));
  if (exact.length) return exact;
  return list.filter((p) => {
    const has = [...tokens(p.name), ...tokens(String(p.email).split("@")[0])];
    return want.every((t) => has.includes(t));
  });
}

function onePerson(list, fields, what) {
  const all = list.map((p) => `- ${nameOf(p)} (${p.email})`).join("\n");
  if (!fields.person && !fields.email) return ask(`Who do you mean? Tell me their name or email.\n${all}`);
  const found = matchPeople(list, fields);
  if (found.length === 1) return { ok: true, person: found[0] };
  if (found.length) {
    return ask(`More than one ${what} matches. Tell me their email.\n${found.map((p) => `- ${nameOf(p)} (${p.email})`).join("\n")}`);
  }
  return { ...no(`I couldn't find ${what} “${fields.email || fields.person}”. You have:\n${all}`), notFound: true };
}

async function pendingRequests() {
  const rows = await sql(
    `select * from access_requests where household_id = $1 and status = 'pending' order by created_at desc limit 50`,
    [household()]
  );
  return rows.map((row) => withDetails("request", row)).map((r) => ({ id: r.id, email: r.email, name: `${r.first_name || ""} ${r.last_name || ""}`.trim() }));
}

/**
 * @returns {Promise<{ ok: true, intent: object, admin: boolean } | { ok: false, message: string, ask?: boolean, notFound?: boolean }>}
 */
export async function intentFromOwnerFields(fields, { ledger, caps, member, members = [] }) {
  if (fields.action === "blocked") {
    return no("For safety, resetting, restoring or deleting everything can't be done through the assistant. " + CLEAR_FAMILY);
  }
  const admin = Boolean(ADMIN[fields.action]);
  const [action, what] = ADMIN[fields.action] || LEDGER[fields.action];
  if (admin ? !canConfirmAdminIntent(caps, action) : !canConfirmWriteIntent(caps, action)) {
    return no(admin ? `Only the Owner can ${what}.` : `Your account can't ${what} through the assistant. The Owner can allow it in **Manage household › Assistant access**.`);
  }
  const done = (payload, extra = {}) => ({ ok: true, admin, intent: { action, ...extra, payload } });

  const state = normalizeState(ledger);
  if (fields.year && !state.years?.[fields.year]) {
    return no(`There is no ${fields.year} in Family. Years you have: ${Object.keys(state.years || {}).sort().join(", ")}.`);
  }
  const yearId = meantYearId(state, fields.year);

  switch (fields.action) {
    case "backup":
      return done({});
    case "export":
      if (!fields.format) return ask("Which format: PDF, Excel or CSV?");
      return done({ format: fields.format, yearId });
    case "set_rate":
      if (!(fields.rate > 0)) return ask("What rate should I set? Tell me how many rupees one dollar is, for example 92.5.");
      return done({ fxRate: fields.rate }, { yearId });
    case "fetch_rate":
      return done({}, { yearId });
    case "freeze_rate":
    case "unfreeze_rate": {
      const frozen = fields.action === "freeze_rate";
      if (Boolean(state.years?.[yearId]?.fxFrozen) === frozen) {
        return no(`The ${yearId} exchange rate is already ${frozen ? "frozen" : "not frozen"}.`);
      }
      return done({ frozen }, { yearId });
    }
    case "add_category":
      if (!fields.category) return ask("What should the new category be called?");
      return done({
        type: fields.category_type || "expense",
        label: fields.category.charAt(0).toUpperCase() + fields.category.slice(1),
      });
    case "remove_category": {
      if (!fields.category) return ask("Which category should I delete?");
      const want = tokens(fields.category).join(" ");
      const same = (c) => tokens(c.label).join(" ") === want;
      const types = fields.category_type ? [fields.category_type] : CUSTOM_CATEGORY_BUCKETS;
      const found = types.flatMap((type) => (state.customCategories?.[type] || []).filter(same).map((c) => ({ type, id: c.id })));
      if (found.length === 1) return done(found[0]);
      if (found.length) return ask(`“${fields.category}” is in more than one list. Which one: ${found.map((f) => f.type).join(" or ")}?`);
      if (types.some((type) => builtinCategoriesForKind(type).some(same))) {
        return no(`“${fields.category}” is a built-in category, so it can't be deleted. Only categories you added can be.`);
      }
      const mine = CUSTOM_CATEGORY_BUCKETS.flatMap((t) => (state.customCategories?.[t] || []).map((c) => c.label));
      return no(`I couldn't find a category called “${fields.category}”. ${mine.length ? `Categories you added: ${mine.join(", ")}.` : "You haven't added any categories yet."}`);
    }
    case "invite": {
      if (!fields.email) return ask(`What is ${fields.person ? `${fields.person}'s` : "their"} email address?`);
      if (fields.role === "owner") return no("I can invite someone as a Contributor, an Editor or a Viewer, not as the Household owner.");
      if (matchPeople(members, fields).length) return no(`${fields.email} is already a household member.`);
      return done({ email: fields.email, name: fields.person, role: fields.role || GIVEN_ROLES[0] });
    }
    case "approve_request":
    case "deny_request": {
      const waiting = await pendingRequests();
      if (!waiting.length) return no("There are no access requests waiting.");
      const pick = !fields.person && !fields.email && waiting.length === 1
        ? { ok: true, person: waiting[0] }
        : onePerson(waiting, fields, "a request from");
      if (!pick.ok) return pick;
      return done(
        fields.action === "approve_request"
          ? { id: pick.person.id, role: givenRole(fields.role) || GIVEN_ROLES[0] }
          : { id: pick.person.id }
      );
    }
    default: {
      // set_role, remove_member, sign_out_member
      const others = members.filter((p) => p.id !== member?.id);
      if (/^(?:me|myself|i)$/i.test(fields.person)) return no("That can only be done for other members. To sign yourself out, use the menu.");
      if (!others.length) return { ...no("There are no other members in this household yet."), notFound: true };
      const pick = onePerson(others, fields, "a member");
      if (!pick.ok) return pick;
      const { person } = pick;
      if (person.role === "owner" && fields.action !== "sign_out_member") return no(`${nameOf(person)} is an Owner, so that can't be changed here.`);
      if (fields.action !== "set_role") return done({ id: person.id });
      if (!fields.role) return ask(`Should ${nameOf(person)} be a Contributor, an Editor or a Viewer?`);
      if (fields.role === "owner") return no("A member can be a Contributor, an Editor or a Viewer, not the Household owner.");
      if (person.role === fields.role) return no(`${nameOf(person)} is already ${ROLES[fields.role].a}.`);
      return done({ id: person.id, role: fields.role });
    }
  }
}
