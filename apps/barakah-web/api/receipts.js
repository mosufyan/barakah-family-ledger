import { wrapApi } from "../lib/apiRoute.js";
import { requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { readDailyBook } from "../lib/dailyBook.js";
import { failed } from "../lib/dataCrypto.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { logEvent } from "../lib/observability.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { addReceipt, checkReceipt, entriesWithReceipts, isEntryId, isReceiptId, listReceipts, readReceipt, RECEIPT_MAX_BODY, removeReceipt } from "../lib/receipts.js";

/** The most this route is sent. The router takes little from everyone else, as it reads before the sign-in is checked. */
export const BODY_MAX_BYTES = RECEIPT_MAX_BODY + 1024;

/*
 * Receipts on the member's own Daily transactions. The member always comes from the session,
 * so nobody reaches another person's receipts, even in a Daily they are shown.
 * Files come back as data for the app to show, never as a page this site serves.
 */

async function start(request, label, max) {
  const auth = await requireMember(request);
  if (auth.error) return { stop: error(auth.error.status, auth.error.message) };
  const limit = await takeToken(request, { label, max, windowMs: 60 * 1000, extra: auth.member.id });
  const reply = (response) => applyCookies(response, limit.setCookie || "");
  if (!limit.ok) return { stop: reply(rateLimited(limit.retryAfterSec)) };
  return { memberId: auth.member.id, reply };
}

async function getHandler(request) {
  try {
    const { stop, memberId, reply } = await start(request, "receipts-get", 120);
    if (stop) return stop;
    const url = new URL(request.url);
    const id = url.searchParams.get("id");
    const entry = url.searchParams.get("entry");
    if (id !== null) {
      if (!isReceiptId(id)) return reply(error(404, "That receipt was not found"));
      const file = await readReceipt(memberId, id);
      return reply(file ? json({ ok: true, ...file }) : error(404, "That receipt was not found"));
    }
    if (entry !== null) {
      if (!isEntryId(entry)) return reply(error(400, "That transaction is not valid"));
      return reply(json({ ok: true, receipts: await listReceipts(memberId, entry) }));
    }
    return reply(json({ ok: true, counts: await entriesWithReceipts(memberId) }));
  } catch (reason) {
    return failed(reason, "Could not read receipts");
  }
}

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const { stop, memberId, reply } = await start(request, "receipts-post", 30);
    if (stop) return stop;
    const body = await readJson(request, { maxBytes: BODY_MAX_BYTES });
    if (!body) return reply(error(413, "A receipt can be up to 1.4 MB."));
    if (body.action === "remove") {
      if (!isReceiptId(body.id)) return reply(error(404, "That receipt was not found"));
      return reply((await removeReceipt(memberId, body.id)) ? json({ ok: true }) : error(404, "That receipt was not found"));
    }
    const { problem, status, receipt } = checkReceipt(body);
    if (problem) return reply(error(status || 400, problem));
    // Only on a transaction already saved in the member's own Daily.
    const { book } = await readDailyBook(memberId);
    if (!book?.entries?.some((e) => e.id === receipt.entry)) return reply(error(404, "Save the transaction first, then add its receipt."));
    const made = await addReceipt(memberId, receipt);
    if (made.problem) return reply(error(made.status, made.problem));
    if (made.again) return reply(json({ ok: true, receipt: made.receipt }));
    logEvent("info", "receipt_added", { kind: receipt.kind, size: receipt.bytes.length });
    return reply(json({ ok: true, receipt: made.receipt }, 201));
  } catch (reason) {
    return failed(reason, "Could not save the receipt");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/receipts" });
export const POST = wrapApi(postHandler, { route: "/api/receipts" });
