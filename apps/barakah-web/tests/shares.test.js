import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mail = vi.hoisted(() => ({ sent: [] }));
vi.mock("../lib/email.js", async (original) => ({
  ...(await original()),
  emailConfigured: () => true,
  sendEmail: async (message) => (mail.sent.push(message), { ok: true }),
}));

import { POST as OPEN } from "../api/share.js";
import { GET, POST } from "../api/shares.js";
import { createSession } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { lockFile, readShareLink, shareLink, unlockFile } from "../src/share/crypto.js";

const ORIGIN = "http://localhost";
const cookies = {};
const call = async (handler, path, body, who, more = {}) => {
  const res = await handler(new Request(`${ORIGIN}${path}`, {
    method: body ? "POST" : "GET",
    headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who] || "", "x-real-ip": randomBytes(4).toString("hex"), ...more },
    body: body ? JSON.stringify(body) : undefined,
  }));
  return { status: res.status, ...(await res.json()) };
};
const data = new TextEncoder().encode("Salary,12345.67");
const locked = (password) => lockFile({ name: "2026.csv", type: "text/csv", data, password });
const send = async (more = {}, who = "owner") => {
  const file = await locked(more.password);
  const res = await call(POST, "/api/shares", { ...file, key: undefined, title: "Year 2026", emails: ["Friend@Test.Example"], hours: 24, maxOpens: 3, ...more, password: undefined }, who);
  return { file, res };
};
const askCode = async (file, email = "friend@test.example") => {
  mail.sent.length = 0;
  const res = await call(OPEN, "/api/share", { action: "code", id: file.id, token: file.token, email });
  return { res, code: mail.sent[0]?.subject.slice(0, 6) };
};
const open = (file, code, email = "friend@test.example") => call(OPEN, "/api/share", { action: "open", id: file.id, token: file.token, email, code });

beforeEach(async () => {
  mail.sent.length = 0;
  await sql(`delete from household_members`);
  await sql(`delete from rate_limit_buckets`);
  for (const role of ["owner", "editor", "viewer"]) {
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [`s-${role}`, `${role}@test.local`, role, role]);
    cookies[role] = (await createSession(`s-${role}`)).cookie.split(";")[0];
  }
});

describe("the lock on a file", () => {
  it("opens only with its own key, password and id", async () => {
    const file = await locked("correct horse");
    expect(await unlockFile({ ...file, password: "correct horse" })).toEqual({ name: "2026.csv", type: "text/csv", data });
    const other = await locked();
    for (const wrong of [{ password: "" }, { password: "Correct horse" }, { key: other.key, password: "correct horse" }, { id: other.id, password: "correct horse" }]) {
      await expect(unlockFile({ ...file, ...wrong })).rejects.toThrow();
    }
  });

  it("notices a change anywhere", async () => {
    const file = await locked();
    for (let i = 0; i < file.body.length - 2; i += 7) {
      const body = file.body.slice(0, i) + (file.body[i] === "A" ? "B" : "A") + file.body.slice(i + 1);
      await expect(unlockFile({ ...file, body })).rejects.toThrow();
    }
  });

  it("reads its own links and nothing else", async () => {
    const file = await locked();
    expect(readShareLink(new URL(shareLink("https://x.test", file)).hash)).toEqual({ id: file.id, token: file.token, key: file.key });
    for (const bad of ["", "#share=", "#invite=abc", `#share=${file.id}.${file.token}`]) expect(readShareLink(bad)).toBe(null);
  });

  it("holds for 1,000 files of any size", { timeout: 60_000 }, async () => {
    for (let i = 0; i < 1000; i++) {
      const one = new Uint8Array(randomBytes(i * 9));
      const file = await lockFile({ name: `ملف ${i} 🧾.pdf`, type: "application/pdf", data: one });
      expect(await unlockFile(file)).toEqual({ name: `ملف ${i} 🧾.pdf`, type: "application/pdf", data: one });
    }
  });
});

describe("sharing", () => {
  it("is for the owner, from this site only", async () => {
    expect((await send({}, "nobody")).res.status).toBe(401);
    expect((await send({}, "editor")).res.status).toBe(403);
    expect((await send({}, "viewer")).res.status).toBe(403);
    expect((await call(GET, "/api/shares", null, "editor")).status).toBe(403);
    expect((await call(POST, "/api/shares", { action: "stop" }, "owner", { origin: "https://evil.test" })).status).toBe(403);
    expect((await call(OPEN, "/api/share", { action: "code" }, "", { origin: "https://evil.test" })).status).toBe(403);
  });

  it("keeps nothing readable: not the key, the link, the names or the file", async () => {
    const { file, res } = await send({ emailKey: undefined });
    expect(res.status).toBe(201);
    const stored = JSON.stringify([await sql(`select * from secure_shares`), await sql(`select * from secure_share_people`)]);
    for (const secret of [file.key, file.token, "friend@test", "Friend@Test", "Year 2026", "12345", "2026.csv"]) expect(stored).not.toContain(secret);
    expect(mail.sent).toEqual([]);
  });

  it("emails the link only when asked, one person at a time, without the file's name", async () => {
    const file = await locked();
    const { key, ...rest } = file;
    const res = await call(POST, "/api/shares", { ...rest, title: "Secret title", emails: ["a@test.example", "b@test.example"], hours: 24, maxOpens: 1, emailKey: key }, "owner");
    expect(res.emailed).toBe(2);
    expect(mail.sent.map((m) => m.to)).toEqual(["a@test.example", "b@test.example"]);
    expect(mail.sent[0].text).toContain(`#share=${file.id}.${file.token}.${key}`);
    expect(JSON.stringify(mail.sent)).not.toContain("Secret title");
    expect(JSON.stringify(await sql(`select * from secure_shares`))).not.toContain(key);
  });

  it("opens with the link, the address and the code, and says so to the owner", async () => {
    const { file } = await send();
    const { code } = await askCode(file, " FRIEND@test.example ");
    const got = await open(file, `${code.slice(0, 3)} ${code.slice(3)}`);
    expect(got.status).toBe(200);
    expect((await unlockFile({ ...file, body: got.body, salt: got.salt })).data).toEqual(data);
    const { shares } = await call(GET, "/api/shares", null, "owner");
    expect(shares[0]).toMatchObject({ title: "Year 2026", status: "active", people: [{ email: "friend@test.example", opens: 1 }] });
    expect(JSON.stringify(shares)).not.toContain(file.body.slice(0, 40));
  });

  it("uses a code once", async () => {
    const { file } = await send();
    const { code } = await askCode(file);
    expect((await open(file, code)).status).toBe(200);
    expect((await open(file, code)).status).toBe(403);
  });

  it("lets one of many tries at the same moment through", async () => {
    const { file } = await send({ maxOpens: 1 });
    const { code } = await askCode(file);
    const all = await Promise.all(Array.from({ length: 8 }, () => open(file, code)));
    expect(all.filter((r) => r.status === 200)).toHaveLength(1);
  });

  it("answers the same for an address that was not invited, and sends nothing", async () => {
    const { file } = await send();
    const yes = await askCode(file);
    const no = await askCode(file, "stranger@test.example");
    expect(no.res).toEqual(yes.res);
    expect(no.code).toBeUndefined();
    expect((await open(file, "123456", "stranger@test.example")).status).toBe(403);
  });

  it("stops guessing: five tries for a code, then twenty in all", async () => {
    const { file } = await send();
    for (let round = 0; round < 4; round++) {
      const { code } = await askCode(file);
      const wrong = code === "000000" ? "111111" : "000000";
      for (let i = 0; i < 5; i++) expect((await open(file, wrong)).status).toBe(403);
      expect((await open(file, code)).status).toBe(403);
    }
    expect((await askCode(file)).code).toBeUndefined();
    const { shares } = await call(GET, "/api/shares", null, "owner");
    expect(shares[0].people[0].blocked).toBe(true);
  });

  it("sends five codes an hour at most", async () => {
    const { file } = await send();
    const codes = [];
    for (let i = 0; i < 7; i++) codes.push((await askCode(file)).code);
    expect(codes.filter(Boolean)).toHaveLength(5);
  });

  it("refuses an old code", async () => {
    const { file } = await send();
    const { code } = await askCode(file);
    await sql(`update secure_share_people set code_expires_at = now() - interval '1 second'`);
    expect((await open(file, code)).status).toBe(403);
  });

  it("ends after the last allowed opening", async () => {
    const { file } = await send({ maxOpens: 1 });
    expect((await open(file, (await askCode(file)).code)).status).toBe(200);
    expect((await askCode(file)).code).toBeUndefined();
  });

  it("ends when stopped, expired, or with a wrong link, always with the same words", async () => {
    const stopped = await send();
    const { code } = await askCode(stopped.file);
    expect((await call(POST, "/api/shares", { action: "stop", id: stopped.file.id }, "owner")).status).toBe(200);
    const gone = await open(stopped.file, code);
    expect(gone.status).toBe(404);
    expect((await sql(`select body from secure_shares`))[0].body).toBe("");
    const late = await send();
    await sql(`update secure_shares set expires_at = now() - interval '1 second' where id = $1`, [late.file.id]);
    const other = await send();
    const bad = { ...other.file, token: late.file.token };
    for (const file of [late.file, bad, { id: "x", token: "y" }]) expect((await askCode(file)).res).toEqual(gone);
    await call(GET, "/api/shares", null, "owner");
    expect((await sql(`select body from secure_shares where id = $1`, [late.file.id]))[0].body).toBe("");
  });

  it("belongs to the person who made it", async () => {
    const { file } = await send();
    await sql(`update secure_shares set member_id = 's-editor'`);
    expect((await call(POST, "/api/shares", { action: "stop", id: file.id }, "owner")).status).toBe(404);
    expect((await call(GET, "/api/shares", null, "owner")).shares).toEqual([]);
  });

  it("refuses what is not a proper share", async () => {
    for (const bad of [{ emails: [] }, { emails: ["nope"] }, { emails: Array.from({ length: 11 }, (_, i) => `p${i}@test.example`) }, { hours: 9999 }, { hours: "24" }, { maxOpens: 0 }, { body: "<script>" }, { id: "short" }, { token: "short" }, { salt: "" }]) {
      expect((await send(bad)).res.status, JSON.stringify(bad).slice(0, 60)).toBe(400);
    }
  });
});
