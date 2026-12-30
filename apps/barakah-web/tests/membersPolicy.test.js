import { describe, expect, it } from "vitest";

/** Mirror of members.js role policy for unit coverage without DB. */
const MEMBER_ROLES = new Set(["editor", "viewer"]);

function canChangeRole(actorRole, targetRole, nextRole) {
  if (actorRole !== "owner") return false;
  if (targetRole === "owner") return false;
  return MEMBER_ROLES.has(nextRole);
}

function canRemove(actorId, actorRole, targetId, targetRole) {
  if (actorRole !== "owner") return false;
  if (actorId === targetId) return false;
  if (targetRole === "owner") return false;
  return true;
}

describe("member admin policy", () => {
  it("allows owner to set editor/viewer on non-owners", () => {
    expect(canChangeRole("owner", "viewer", "editor")).toBe(true);
    expect(canChangeRole("owner", "editor", "viewer")).toBe(true);
    expect(canChangeRole("owner", "owner", "viewer")).toBe(false);
    expect(canChangeRole("editor", "viewer", "editor")).toBe(false);
    expect(canChangeRole("owner", "viewer", "owner")).toBe(false);
  });

  it("blocks removing self or the owner", () => {
    expect(canRemove("o1", "owner", "m2", "editor")).toBe(true);
    expect(canRemove("o1", "owner", "o1", "owner")).toBe(false);
    expect(canRemove("o1", "owner", "o2", "owner")).toBe(false);
    expect(canRemove("m1", "editor", "m2", "viewer")).toBe(false);
  });
});
