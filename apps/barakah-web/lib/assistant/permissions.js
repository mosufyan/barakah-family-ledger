import { ASSISTANT_ROLES, sanitizeAssistantPolicy } from "./policy.js";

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

/** The one answer a Viewer gets for any change to the family's money, however it is asked. */
export const VIEWER_WRITE_MESSAGE =
  "You're signed in as a Viewer, so I can only look things up. Ask an Owner or Editor if you need a transaction added or changed.";

/** True when the member can draft any confirm-gated ledger write. */
export function memberCanProposeLedgerWrites(member, policy) {
  const caps = effectiveAssistantCaps(member, policy);
  return Boolean(caps.add || caps.edit || caps.delete || caps.categories || caps.ledgerOps);
}