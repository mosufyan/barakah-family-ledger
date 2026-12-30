import { beforeEach, describe, expect, it, vi } from "vitest";
import { freshBook } from "../src/daily/book.js";

// A server in miniature: one book, one version, and a save on an old version is turned away.
const server = vi.hoisted(() => ({ book: null, at: 0, down: false }));
vi.mock("../src/cloud.js", async (real) => {
  const answer = () => ({ book: structuredClone(server.book), updatedAt: `v${server.at}`, sharing: { on: true, private: [] }, others: [], people: [], me: "me" });
  return {
    ...(await real()),
    cloudDaily: vi.fn(async () => { if (server.down) throw new Error("no connection"); return answer(); }),
    cloudShareDaily: vi.fn(async () => { server.at += 1; return { ok: true, ...answer() }; }),
    cloudSaveDaily: vi.fn(async (book, base) => {
      if (base !== `v${server.at}`) throw Object.assign(new Error("changed"), { status: 409, data: answer() });
      server.book = structuredClone(book); server.at += 1;
      return { updatedAt: `v${server.at}` };
    }),
  };
});
const { changeDaily, closeDaily, refreshDaily, shareDaily } = await import("../src/daily/store.js");

const names = () => server.book.wallets.map((w) => w.name).sort();
const wallet = (id) => ({ id, name: id, icon: "wallet", color: "#14746F", kind: "bank", currency: "USD", opening: 0 });

describe("turning sharing on after another device added something", () => {
  beforeEach(async () => {
    closeDaily();
    Object.assign(server, { book: { ...freshBook(), wallets: [wallet("First")] }, at: 1, down: false });
    await refreshDaily();
    server.book.wallets.push(wallet("Phone")); server.at += 1;
  });

  it("keeps what the other device added when the next edit is saved here", async () => {
    await shareDaily(true, []);
    await changeDaily((book) => { book.wallets.push(wallet("Here")); });
    expect(names()).toEqual(["First", "Here", "Phone"]);
  });

  it("keeps it too when the newer book could not be loaded", async () => {
    server.down = true;
    await shareDaily(true, []);
    server.down = false;
    await changeDaily((book) => { book.wallets.push(wallet("Here")); });
    expect(names()).toEqual(["First", "Here", "Phone"]);
  });
});
