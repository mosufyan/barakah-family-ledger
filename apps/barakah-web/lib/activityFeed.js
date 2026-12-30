import { createHash } from "node:crypto";
import { hashExtra } from "./rateLimit.js";

/** How far back sign-ins, security and sharing go. Security events are kept 14 days. */
export const ACTIVITY_DAYS = 90;
export const ACTIVITY_MOST = 200;

const ROLE_WORD = { owner: "owner", editor: "editor", viewer: "viewer" };

// "You" in the middle of a sentence reads as "you", and its possessive is "your".
const them = (name) => (name === "You" ? "you" : name);
const theirs = (name) => (name === "You" ? "your" : `${name}'s`);

const SECURITY_WORDS = {
  login_failed: (name) => `A wrong password was tried for ${them(name)}`,
  mfa_failed: (name) => `A wrong authenticator code was tried for ${them(name)}`,
  mfa_reset_by_owner: (name) => `The owner reset ${theirs(name)} authenticator`,
  password_failed: (name) => `A wrong password was given on a device signed in as ${them(name)}`,
  passkey_failed: (name) => `A passkey that did not match was tried for ${them(name)}`,
  passkey_added: (name) => `${name} added a passkey`,
  passkey_removed: (name) => `${name} removed a passkey`,
  recovery_key_made: (name) => `${name} made a new recovery key`,
  recovery_key_used: (name) => `${name} used the recovery key to unlock the data`,
  recovery_key_failed: (name) => `A wrong recovery key was tried by ${them(name)}`,
};

/** What the App owner did in this household. Everyone here sees these, whatever their role. */
const APP_OWNER_WORDS = {
  pause: () => "The App owner paused the household",
  resume: () => "The App owner resumed the household",
  "pause-member": (name) => `The App owner paused ${them(name)}`,
  "resume-member": (name) => `The App owner resumed ${them(name)}`,
  "sign-out": (name) => (name ? `The App owner signed ${them(name)} out everywhere` : "The App owner signed everyone out"),
  "require-setup": (name) => `The App owner asked ${them(name)} to set up a new authenticator`,
  features: () => "The App owner changed what this household can use",
  "assistant-limits": () => "The App owner changed the assistant's daily limit",
  handover: (name) => `The App owner arranged for ${them(name)} to become the owner in 7 days`,
  "stop-handover": () => "The App owner stopped the handover",
  handover_done: (name) => `${name} became the owner`,
  handover_stopped_by_owner: (name) => `${name} stopped the handover`,
  handover_stopped_member_left: () => "The handover stopped because the new owner left",
  money_viewed: () => "The App owner looked at the yearly totals",
  became_app_owner: (name) => `${name} became the App owner`,
};

const GRANT_WORDS = {
  grant_given: (name) => `${name} let the App owner see the yearly totals for a while`,
  grant_stopped: (name) => `${name} stopped the App owner seeing the yearly totals`,
};

const when = (value) => {
  if (!value) return "";
  const at = value instanceof Date ? value : new Date(value);
  return Number.isNaN(at.getTime()) ? "" : at.toISOString();
};

/**
 * Sign-ins, security and sharing for one person, by their role.
 * The owner sees the whole household. Editors see the household's sharing and their own security.
 * Viewers see only their own. No email address or share title is ever returned.
 */
export function buildActivity({ me, members = [], sessions = [], events = [], invites = [], shares = [], requests = [] }) {
  if (!me?.id || !ROLE_WORD[me.role]) return [];
  const owner = me.role === "owner";
  const byId = new Map(members.map((m) => [m.id, m]));
  const name = (id) => {
    const person = byId.get(id);
    if (!person) return "A former member";
    return id === me.id ? "You" : String(person.name || "").trim().slice(0, 60) || (person.role === "owner" ? "The owner" : `A ${ROLE_WORD[person.role] || "member"}`);
  };
  const mine = (id) => id === me.id;
  const sees = (id) => owner || mine(id);
  const out = [];
  const add = (kind, at, message, memberId) => {
    const stamp = when(at);
    if (stamp) out.push({ kind, at: stamp, message, by: memberId ? name(memberId) : "", mine: mine(memberId) });
  };

  for (const s of sessions) if (sees(s.member_id)) add("security", s.created_at, `${name(s.member_id)} signed in`, s.member_id);
  for (const m of members) {
    if (sees(m.id) && m.totp_enabled_at) add("security", m.totp_enabled_at, `${name(m.id)} turned on the authenticator`, m.id);
  }

  // A failed sign-in carries only a hash of the email that was typed.
  const byEmail = new Map();
  for (const m of members) {
    const email = String(m.email || "");
    for (const typed of new Set([email, email.toLowerCase()])) if (typed) {
      byEmail.set(hashExtra(typed), m.id);
      // Events from before the fingerprint had a key; they are deleted after 14 days.
      byEmail.set(createHash("sha256").update(typed, "utf8").digest("hex").slice(0, 32), m.id);
    }
  }
  for (const e of events) {
    const words = SECURITY_WORDS[e.kind];
    if (!words) continue;
    const who = e.kind === "login_failed" ? byEmail.get(e.subject_hash) : e.member_id;
    if (!who || !sees(who)) continue;
    add("security", e.created_at, words(name(who)), who);
  }

  for (const e of events) {
    if (e.kind === "app_owner_action") {
      const words = APP_OWNER_WORDS[e.subject_hash];
      if (words) add("security", e.created_at, words(e.member_id ? name(e.member_id) : ""), "");
    } else if (GRANT_WORDS[e.kind]) {
      add("sharing", e.created_at, GRANT_WORDS[e.kind](name(e.member_id)), e.member_id);
    }
  }

  const seesSharing = owner || me.role === "editor";
  for (const m of members) {
    if (!seesSharing && !mine(m.id)) continue;
    const words = m.role === "owner" ? `${name(m.id)} set up the household` : `${name(m.id)} joined as ${ROLE_WORD[m.role]}`;
    add("sharing", m.created_at, words, m.id);
  }
  if (seesSharing) {
    for (const i of invites) {
      const who = String(i.name || "").trim().slice(0, 60) || "someone";
      add("sharing", i.created_at, `${i.invited_by ? name(i.invited_by) : "The owner"} invited ${who} as ${ROLE_WORD[i.role] || "member"}`, i.invited_by);
      if (i.revoked_at) add("sharing", i.revoked_at, `The invite for ${who} was withdrawn`, i.invited_by);
    }
  }
  for (const s of shares) {
    if (!sees(s.member_id)) continue;
    add("sharing", s.created_at, `${name(s.member_id)} made a private link`, s.member_id);
    if (s.revoked_at) add("sharing", s.revoked_at, `${name(s.member_id)} stopped a private link`, s.member_id);
  }
  if (owner) {
    for (const r of requests) {
      add("sharing", r.created_at, "Someone asked to join the household", "");
      if (r.reviewed_at && r.status !== "pending") {
        add("sharing", r.reviewed_at, r.status === "invited" ? "A request to join was accepted" : "A request to join was turned down", r.reviewed_by);
      }
    }
  }

  return out.sort((a, b) => b.at.localeCompare(a.at)).slice(0, ACTIVITY_MOST);
}
