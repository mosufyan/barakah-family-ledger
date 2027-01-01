import { describe, expect, it } from "vitest";
import { effectiveAssistantCaps } from "../lib/assistant/permissions.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";

describe("effectiveAssistantCaps", () => {
  it("gives owner full caps including ownerAdmin, but not escalate", () => {
    const caps = effectiveAssistantCaps(
      { id: "o1", role: "owner" },
      DEFAULT_ASSISTANT_POLICY
    );
    expect(caps.ownerAdmin).toBe(true);
    expect(caps.delete).toBe(true);
    expect(caps.categories).toBe(true);
    // Owners staff the live inbox — they do not escalate to themselves.
    expect(caps.escalate).toBe(false);
  });

  it("editor defaults: add yes, escalate yes, delete no, ownerAdmin never", () => {
    const caps = effectiveAssistantCaps(
      { id: "e1", role: "editor" },
      DEFAULT_ASSISTANT_POLICY
    );
    expect(caps.add).toBe(true);
    expect(caps.escalate).toBe(true);
    expect(caps.delete).toBe(false);
    expect(caps.ownerAdmin).toBe(false);
  });

  it("per-member override can grant editor delete but not ownerAdmin", () => {
    const policy = {
      ...DEFAULT_ASSISTANT_POLICY,
      memberOverrides: { e1: { delete: true, ownerAdmin: true } },
    };
    const caps = effectiveAssistantCaps({ id: "e1", role: "editor" }, policy);
    expect(caps.delete).toBe(true);
    expect(caps.ownerAdmin).toBe(false);
  });

  it("per-member override can revoke editor add when add is false", () => {
    const policy = {
      ...DEFAULT_ASSISTANT_POLICY,
      memberOverrides: { e1: { add: false } },
    };
    const caps = effectiveAssistantCaps({ id: "e1", role: "editor" }, policy);
    expect(caps.add).toBe(false);
    expect(caps.edit).toBe(false);
  });

  it("viewer ask on by default; writes off; escalate on", () => {
    const caps = effectiveAssistantCaps(
      { id: "v1", role: "viewer" },
      DEFAULT_ASSISTANT_POLICY
    );
    expect(caps.ask).toBe(true);
    expect(caps.add).toBe(false);
    expect(caps.escalate).toBe(true);
  });

  it("never gives anyone more than the owner allowed, in 1,000 random settings", () => {
    const keys = ["ask", "add", "edit", "delete", "categories", "escalate", "ledgerOps"];
    const some = () => Object.fromEntries(keys.filter(() => Math.random() < 0.5).map((key) => [key, Math.random() < 0.5]));
    const roles = ["viewer", "contributor", "editor", "owner", "admin", "", "OWNER", undefined];
    for (let round = 0; round < 1000; round++) {
      const defaults = { viewer: some(), contributor: some(), editor: some(), owner: some() };
      const theirs = { ...some(), ownerAdmin: true };
      const policy = { ...DEFAULT_ASSISTANT_POLICY, roleDefaults: { viewer: { ...defaults.viewer, ownerAdmin: true }, contributor: { ...defaults.contributor, ownerAdmin: true }, editor: { ...defaults.editor, ownerAdmin: true }, owner: defaults.owner }, memberOverrides: { m1: theirs } };
      const role = roles[round % roles.length];
      const writes = ["add", "edit", "delete", "categories", "ledgerOps"];
      const known = ["viewer", "contributor", "editor", "owner"].includes(role) ? role : "viewer";
      const plain = effectiveAssistantCaps({ id: "someone-else", role }, policy);
      const own = effectiveAssistantCaps({ id: "m1", role }, policy);
      expect([plain.ownerAdmin, own.ownerAdmin]).toEqual([role === "owner", role === "owner"]);
      const clean = effectiveAssistantCaps({ role: known }, policy);
      for (const key of keys) {
        // Looking only means looking only, whatever the settings say.
        if (["viewer", "contributor"].includes(known) && writes.includes(key)) {
          expect([plain[key], own[key]], `${known} ${key}`).toEqual([false, false]);
          continue;
        }
        if (key in defaults[known]) expect(plain[key], `${known} ${key}`).toBe(defaults[known][key]);
        expect(own[key]).toBe(key in theirs ? theirs[key] : clean[key]);
      }
    }
  });
});
