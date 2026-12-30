/** The page the iPhone app opens for a passkey: what it accepts, and what it hands back. */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { answerAddress, APP_ANSWER, packed, readRequest } from "../src/passkeys/appRequest.js";

const SITE = "made-up.example";
const read = (value) => readRequest(`#${packed(value)}`, SITE);
const MARK = "ab".repeat(32);
const readAdd = (value, mark = MARK) => read({ do: "add", asked: packed(value), mark });
const unpack = (address) => JSON.parse(Buffer.from(address.slice(APP_ANSWER.length), "base64url").toString());

describe("the question from the app", () => {
  it("always asks for this site and a check of the person, whatever the address says", () => {
    const { adding, options } = read({ do: "sign-in", challenge: "AQID", rpId: "evil.example", userVerification: "discouraged", allowCredentials: [{ id: "x" }] });
    expect(adding).toBe(false);
    expect(options).toMatchObject({ challenge: "AQID", rpId: SITE, userVerification: "required", allowCredentials: [] });
    const add = readAdd({ challenge: "AQID", person: "bWU", name: "Sara é@example.test", known: ["BAU", "no spaces!", 3], rp: { id: "evil.example" } });
    expect(add.written.mark).toBe(MARK);
    expect(add.account).toBe("Sara é@example.test");
    expect(add.options).toMatchObject({ rp: { id: SITE, name: "Barakah" }, excludeCredentials: [{ id: "BAU", type: "public-key" }], authenticatorSelection: { residentKey: "required", userVerification: "required" }, attestation: "none" });
  });

  it("refuses anything else", () => {
    for (const hash of ["", "#", "#%7B%7D", "#!!!", `#${Buffer.from([0xff, 0xfe]).toString("base64url")}`]) expect(readRequest(hash, SITE), hash).toBeNull();
    for (const value of [null, [], "x", {}, { do: "sign-in" }, { do: "sign-in", challenge: "" }, { do: "sign-in", challenge: "a b" }, { do: "sign-in", challenge: "A".repeat(1401) }, { do: "remove", challenge: "AQID" },
      { do: "add", challenge: "AQID", person: "bWU", name: "x" }, { do: "add", asked: "!", mark: MARK }]) {
      expect(read(value), JSON.stringify(value)).toBeNull();
    }
    for (const value of [null, {}, { challenge: "AQID" }, { challenge: "AQID", person: "bWU" }, { challenge: "AQID", person: "bWU", name: "" }, { challenge: "AQID", person: "b W", name: "x" }, { challenge: "AQID", person: "bWU", name: "x".repeat(321) }]) {
      expect(readAdd(value), JSON.stringify(value)).toBeNull();
    }
    const good = { challenge: "AQID", person: "bWU", name: "x" };
    expect(readAdd(good)).not.toBeNull();
    for (const mark of ["", "x", "0".repeat(63), [MARK], null]) expect(readAdd(good, mark)).toBeNull();
  });
});

describe("the answer to the app", () => {
  it("goes only to the app's own kind of link, with only what the server reads", () => {
    const base = { id: "AQ", rawId: "AQ", type: "public-key", authenticatorAttachment: "platform" };
    const signed = answerAddress({ ...base, response: { clientDataJSON: "a", authenticatorData: "b", signature: "c", userHandle: "d", extra: "e" }, clientExtensionResults: { appid: true } });
    expect(signed.startsWith("familyledger://passkey#")).toBe(true);
    expect(unpack(signed)).toEqual({ id: "AQ", rawId: "AQ", type: "public-key", response: { clientDataJSON: "a", authenticatorData: "b", signature: "c", userHandle: "d" }, clientExtensionResults: {} });
    const added = unpack(answerAddress({ ...base, response: { clientDataJSON: "a", attestationObject: "b", authenticatorData: "c", publicKey: "d", transports: ["internal"] }, clientExtensionResults: { credProps: { rk: false } } }));
    expect(added.response).toEqual({ clientDataJSON: "a", attestationObject: "b", transports: ["internal"] });
    expect(added.clientExtensionResults).toEqual({ credProps: { rk: false } });
  });
});

it("the page itself may talk only to this site", () => {
  const html = readFileSync(new URL("../passkey-app.html", import.meta.url), "utf8");
  expect(html).toContain("connect-src 'self'");
  expect(html).toContain("default-src 'none'");
  expect(html).not.toMatch(/unsafe-inline|https?:\/\//);
});
