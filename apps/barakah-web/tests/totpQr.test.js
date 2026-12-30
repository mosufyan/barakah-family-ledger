import { describe, expect, it } from "vitest";
import { otpauthUri } from "../lib/totp.js";
import { isSafeQrDataUrl, otpauthQrDataUrl } from "../lib/totpQr.js";

describe("totpQr", () => {
  it("builds a PNG data URL for an otpauth URI", async () => {
    const uri = otpauthUri({ secret: "JBSWY3DPEHPK3PXP", email: "a@b.com" });
    const dataUrl = await otpauthQrDataUrl(uri);
    expect(isSafeQrDataUrl(dataUrl)).toBe(true);
    expect(dataUrl.startsWith("data:image/png;base64,")).toBe(true);
  });

  it("rejects non-otpauth URLs", async () => {
    await expect(otpauthQrDataUrl("https://evil.example")).rejects.toThrow(/otpauth/);
  });

  it("validates safe PNG data URLs only", () => {
    expect(isSafeQrDataUrl("data:image/png;base64,abc+/=")).toBe(true);
    expect(isSafeQrDataUrl("data:text/html;base64,abc")).toBe(false);
    expect(isSafeQrDataUrl(["javascript", ":alert(1)"].join(""))).toBe(false);
    expect(isSafeQrDataUrl("http://evil.example/qr.png")).toBe(false);
  });
});
