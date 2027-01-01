/** Saving a file on any device, with words that say only what is known. */
import { downloadBlob } from "./exportFormats.js";

/** iPhone and iPad, which save best through their own sheet. An iPad calls itself a Mac. */
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

/** A browser inside another app, such as Google's or Instagram's. A download there can do nothing and tell nobody. */
export function insideApp() {
  const agent = navigator.userAgent;
  if (navigator.standalone || globalThis.matchMedia?.("(display-mode: standalone)").matches) return false;
  return /\bGSA\/|FBA[NV]|FB_IAB|Instagram|\bLine\/|MicroMessenger|Snapchat|Pinterest|LinkedInApp|TikTok|musical_ly|Bytedance|Twitter for|; wv\)/i.test(agent)
    || (/AppleWebKit/.test(agent) && !/Safari\//.test(agent));
}

/**
 * Call it straight from the tap: the sheet opens only then.
 * @returns {Promise<"sheet"|"cancelled"|"download"|"blocked"|"tap">} "tap" when the sheet needs a fresh tap
 */
export async function saveFile(content, name, type = content.type) {
  const file = new File([content], name, { type: type || "application/octet-stream" });
  const inside = insideApp();
  if ((inside || isApple()) && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return "sheet";
    } catch (error) {
      // Closed by the person, or already open from a first tap.
      if (["AbortError", "InvalidStateError"].includes(error?.name)) return "cancelled";
      if (inside && error?.name === "NotAllowedError") return "tap";
    }
  }
  if (inside) return "blocked";
  downloadBlob(file, name, file.type);
  return "download";
}

/** The sheet does not tell which app took the file, and a download can still be refused: neither is "Saved". */
export const SAID = { sheet: "Done. The file is where you sent it.", download: "Check your downloads." };

/** Saves one of the app's own files. Gives back what to say, or "" when there is nothing to add. */
export async function giveFile(content, name, type) {
  const how = await saveFile(content, name, type);
  if (how === "tap" || how === "blocked") (await import("./saveNotice.js")).openSaveNotice(how, () => saveFile(content, name, type));
  return SAID[how] || "";
}
