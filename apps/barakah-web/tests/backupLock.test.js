import { describe, expect, it } from "vitest";
import { lockBackup, openBackup, readBackup } from "../src/backupLock.js";

const content = { ledger: { years: { 2026: { id: "2026", items: [{ label: "زكاة ₹" }] } } }, daily: { entries: [{ id: "a" }] } };

describe("locked backups", () => {
  it("come back exactly, whatever way the password was typed", async () => {
    const file = await lockBackup(content, "pässwörd ﬁ 1");
    expect(file).not.toContain("زكاة");
    expect(await openBackup(readBackup(file).locked, "pa\u0308sswo\u0308rd fi 1")).toEqual(content);
  });
  it("stay shut for a wrong password or a changed file", async () => {
    const { locked } = readBackup(await lockBackup(content, "the right password"));
    await expect(openBackup(locked, "the wrong password")).rejects.toThrow("does not open");
    const other = locked.data[40] === "A" ? "B" : "A";
    await expect(openBackup({ ...locked, data: locked.data.slice(0, 40) + other + locked.data.slice(41) }, "the right password")).rejects.toThrow("does not open");
  });
  it("still read a backup from before passwords, and nothing else", () => {
    expect(readBackup(JSON.stringify(content.ledger)).content.ledger).toEqual(content.ledger);
    for (const text of ["", "{}", "[]", "null", "not json", '{"years":{}}']) expect(() => readBackup(text)).toThrow("not a Barakah backup");
  });
});
