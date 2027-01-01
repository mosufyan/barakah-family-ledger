import { ASSISTANT_ROLES, sanitizeAssistantPolicy } from "./policy.js";
import { editsFamily } from "../../src/roles.js";

const CAP_KEYS = [
  "ask",
  "add",
  "edit",
  "delete",
  "categories",
  "escalate",
  "ledgerOps",
  "ownerAdmin",
];

/**
 * Effective assistant capabilities for a member: role defaults plus per-member grants.
 * Policy is sanitized internally; `ownerAdmin` is true only when `member.role === "owner"`.
 *
 * @param {{ id?: string, role?: string }} member
 * @param {unknown} policy
 */
export function effectiveAssistantCaps(member, policy) {
  const clean = sanitizeAssistantPolicy(policy);
  const role =
    member && typeof member.role === "string" && ASSISTANT_ROLES.includes(member.role)
      ? member.role
      : "viewer";
  const memberId =
    member && typeof member.id === "string" ? member.id.trim().slice(0, 64) : "";

  const caps = { ...clean.roleDefaults[role] };

  const overrides = memberId ? clean.memberOverrides[memberId] : undefined;
  if (overrides) {
    for (const key of CAP_KEYS) {
      if (key === "ownerAdmin") continue;
      if (Object.hasOwn(overrides, key)) {
        caps[key] = Boolean(overrides[key]);
      }
    }
  }

  caps.ownerAdmin = role === "owner";
  // No setting lets the assistant do for someone what their role cannot do themselves.
  if (!editsFamily(role)) for (const key of FAMILY_WRITES) caps[key] = false;

  return {
    ask: Boolean(caps.ask),
    add: Boolean(caps.add),
    edit: Boolean(caps.edit),
    delete: Boolean(caps.delete),
    categories: Boolean(caps.categories),
    escalate: Boolean(caps.escalate),
    ledgerOps: Boolean(caps.ledgerOps),
    ownerAdmin: Boolean(caps.ownerAdmin),
  };
}

const FAMILY_WRITES = ["add", "edit", "delete", "categories", "ledgerOps"];

/** The one answer someone who only looks gets for any change to the family's money, however it is asked. */
/** Where everything in Family can be cleared, for an answer that will not do it. */
export const CLEAR_FAMILY =
  "Only the Household owner can clear Family for the whole household: on the website, open Family, then **More actions** (the three dots at the top), then **Start over**. It can't be undone.";

export const VIEWER_WRITE_MESSAGE =
  "Your role can look at Family but not change it. Ask the Household owner or an Editor if you need something in Family added or changed.";

/** True when the member can draft any confirm-gated ledger write. */
export function memberCanProposeLedgerWrites(member, policy) {
  const caps = effectiveAssistantCaps(member, policy);
  return Boolean(caps.add || caps.edit || caps.delete || caps.categories || caps.ledgerOps);
}