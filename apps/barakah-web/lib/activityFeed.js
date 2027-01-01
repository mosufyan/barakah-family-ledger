import { createHash } from "node:crypto";
import { hashExtra } from "./rateLimit.js";

/** How far back sign-ins, security and sharing go. Security events are kept 14 days. */
export const ACTIVITY_DAYS = 90;
export const ACTIVITY_MOST = 200;

const ROLE_WORD = { owner: "owner", editor: "editor", contributor: "contributor", viewer: "viewer" };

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

/** What the Barakah admin did in this household. Everyone here sees these, whatever their role. */
const APP_OWNER_WORDS = {
  pause: () => "The Barakah admin paused the household",
  resume: () => "The Barakah admin resumed the household",
  "pause-member": (name) => `The Barakah admin paused ${them(name)}`,
  "resume-member": (name) => `The Barakah admin resumed ${them(name)}`,
  "sign-out": (name) => (name ? `The Barakah admin signed ${them(name)} out everywhere` : "The Barakah admin signed everyone out"),
  "require-setup": (name) => `The Barakah admin asked ${them(name)} to set up a new authenticator`,
  features: () => "The Barakah admin changed what this household can use",
  "assistant-limits": () => "The Barakah admin changed the assistant's daily limit",
  handover: (name) => `The Barakah admin arranged for ${them(name)} to become the owner in 7 days`,
  "stop-handover": () => "The Barakah admin stopped the handover",
  handover_done: (name) => `${name} became the owner`,
  handover_stopped_by_owner: (name) => `${name} stopped the handover`,
  handover_stopped_member_left: () => "The handover stopped because the new owner left",
  money_viewed: () => "The Barakah admin looked at the yearly totals",
  // Changes to Family and Zakat are in the household's own list of changes, saved with the change itself.
  family_viewed: () => "The Barakah admin looked at Family",
  zakat_viewed: () => "The Barakah admin looked at Zakat",
  family_asked: () => "The Barakah admin asked to see Family and Zakat",
  became_app_owner: (name) => `${name} became the Barakah admin`,
};

/** What the person named did, or became, themselves: theirs in the list, not the Barakah admin's. */
const THEIR_OWN = new Set(["became_app_owner", "handover_done", "handover_stopped_by_owner"]);

/** The same in one person's Daily: told to that person and the owner only. */
const APP_OWNER_DAILY_WORDS = {
  daily_viewed: (name) => `The Barakah admin looked at ${theirs(name)} Daily`,
  daily_added: (name) => `The Barakah admin added a transaction in ${theirs(name)} Daily`,
  daily_changed: (name) => `The Barakah admin changed a transaction in ${theirs(name)} Daily`,
  daily_removed: (name) => `The Barakah admin deleted a transaction in ${theirs(name)} Daily`,
  daily_asked: (name) => `The Barakah admin asked to see ${theirs(name)} Daily`,
};

const GRANT_WORDS = {
  family_view_given: (name) => `${name} let the Barakah admin look at Family and Zakat`,
  family_edit_given: (name) => `${name} let the Barakah admin look at and change Family and Zakat`,
  family_access_stopped: (name) => `${name} stopped the Barakah admin's access to Family and Zakat`,
  grant_given: (name) => `${name} let the Barakah admin see the yearly totals for a while`,
  grant_stopped: (name) => `${name} stopped the Barakah admin seeing the yearly totals`,
};

const DAILY_GRANT_WORDS = {
  daily_view_given: (name) => `${name} let the Barakah admin look at ${name === "You" ? "your" : "their"} Daily`,
  daily_edit_given: (name) => `${name} let the Barakah admin look at and change ${name === "You" ? "your" : "their"} Daily`,
  daily_access_stopped: (name) => `${name} stopped the Barakah admin's access to ${name === "You" ? "your" : "their"} Daily`,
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
      if (words) add("security", e.created_at, words(e.member_id ? name(e.member_id) : ""), THEIR_OWN.has(e.subject_hash) ? e.member_id : "");
      const daily = APP_OWNER_DAILY_WORDS[e.subject_hash];
      if (daily && sees(e.member_id)) add("security", e.created_at, daily(name(e.member_id)), "");
    } else if (GRANT_WORDS[e.kind]) {
      add("sharing", e.created_at, GRANT_WORDS[e.kind](name(e.member_id)), e.member_id);
    } else if (DAILY_GRANT_WORDS[e.kind] && sees(e.member_id)) {
      add("sharing", e.created_at, DAILY_GRANT_WORDS[e.kind](name(e.member_id)), e.member_id);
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
