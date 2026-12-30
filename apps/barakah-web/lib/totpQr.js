/**
 * PNG data-URL QR for otpauth:// URIs (authenticator app scan).
 */
import QRCode from "qrcode";

export async function otpauthQrDataUrl(otpauthUrl, { width = 220 } = {}) {
  const uri = String(otpauthUrl || "").trim();
  if (!uri.startsWith("otpauth://")) {
    throw new Error("otpauth URL required");
  }
  return QRCode.toDataURL(uri, {
    errorCorrectionLevel: "M",
    margin: 2,
    width,
    color: { dark: "#12252a", light: "#ffffff" },
  });
}

/** True for data URLs we are willing to put in <img src>. */
export function isSafeQrDataUrl(value) {
  return /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(String(value || ""));
}
