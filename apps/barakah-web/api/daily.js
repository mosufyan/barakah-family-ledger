import { wrapApi } from "../lib/apiRoute.js";
import { requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { checkDailyBook, readDailyBook, sharedDailies, writeDailyBook } from "../lib/dailyBook.js";
import { logForOthers, mergeFromOthers, seenByOthers } from "../lib/dailyShare.js";
import { dayGiven, keepBarakahCurrent } from "../lib/dailySync.js";
import { failed } from "../lib/dataCrypto.js";
import { household, sql } from "../lib/db.js";
import { error, json, readJson, JSON_BODY_MAX_LEDGER_BYTES, rateLimited } from "../lib/http.js";
import { columns, withDetails } from "../lib/personal.js";
import { takeToken } from "../lib/rateLimit.js";
import { keepReceiptsOf } from "../lib/receipts.js";
import { applyCookies } from "../lib/responseHeaders.js";

/*
 * Each member's own everyday money. The member always comes from the session. Someone
 * else's opens only while that person shares it, without what they keep private,
 * and "not shared" looks the same as "no such person".
 */

async function start(request, label) {
  const auth = await requireMember(request);
  if (auth.error) return { stop: error(auth.error.status, auth.error.message) };
  const limit = await takeToken(request, { label, max: 60, windowMs: 60 * 1000, extra: auth.member.id });
  const reply = (response) => applyCookies(response, limit.setCookie || "");
  if (!limit.ok) return { stop: reply(rateLimited(limit.retryAfterSec)) };
  return { member: auth.member, memberId: auth.member.id, reply };
}

const shownName = (m) => m.name || m.email.split("@")[0];
const people = () => sql(`select role, ${columns("member")} from household_members where household_id = $1`, [household()])
  .then((rows) => rows.map((row) => withDetails("member", row)));
const mayChange = (member) => ["owner", "editor"].includes(member.role);

/** The member's own book, with who else can see it and whose they can open. */
async function own(memberId) {
  const { book, updatedAt, share } = await readDailyBook(memberId);
  const [others, members] = await Promise.all([sharedDailies(memberId), people()]);
  return {
    book, updatedAt, others, me: memberId,
    sharing: { on: share.on, private: share.private, log: share.log.map(({ wallets: _wallets, ...line }) => line) },
    people: members.map((m) => ({ id: m.id, name: shownName(m), role: m.role })),
  };
}

/** Someone else's book while they share it, or null. */
async function visit(member, of, today) {
  if (typeof of !== "string" || of === member.id) return null;
  const members = await people();
  const person = members.find((m) => m.id === of);
  if (!person) return null;
  const whole = await readDailyBook(person.id);
  if (!whole.book || !whole.share.on) return null;
  const seen = seenByOthers(whole.book, whole.share, today);
  return {
    person, whole, seen,
    answer: {
      book: seen, updatedAt: whole.updatedAt, of: { id: person.id, name: shownName(person), canEdit: mayChange(member) },
      log: logForOthers(whole.share), people: members.map((m) => ({ id: m.id, name: shownName(m), role: m.role })), others: await sharedDailies(member.id),
    },
  };
}
const NOT_SHARED = "This Daily is not shared with you.";

async function getHandler(request) {
  try {
    const { stop, member, memberId, reply } = await start(request, "daily-get");
    if (stop) return stop;
    const asked = new URL(request.url).searchParams;
    const today = dayGiven(asked.get("today"));
    if (asked.has("of")) {
      const there = await visit(member, asked.get("of"), today);
      return reply(there ? json({ ok: true, ...there.answer }) : error(404, NOT_SHARED));
    }
    const mine = await own(memberId);
    // An entry written ahead counts from its own day, which can come without a save.
    const barakah = await keepBarakahCurrent({ member, book: mine.book, today });
    return reply(json({ ok: true, ...mine, ...(barakah ? { barakah } : {}) }));
  } catch (reason) {
    return failed(reason, "Could not load Daily");
  }
}

async function putHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const { stop, member, memberId, reply } = await start(request, "daily-put");
    if (stop) return stop;

    const body = await readJson(request, { maxBytes: JSON_BODY_MAX_LEDGER_BYTES });
    if (!body || !("expectedUpdatedAt" in body)) return reply(error(400, "Something went wrong saving that. Reload the page and try again."));
    const base = body.expectedUpdatedAt;
    if (base !== null && (typeof base !== "string" || Number.isNaN(Date.parse(base)))) {
      return reply(error(400, "Something went wrong saving that. Reload the page and try again."));
    }
    const checked = checkDailyBook(body.book);
    if (checked.problem) return reply(error(checked.tooLarge ? 413 : 400, checked.problem));
    const conflict = (now) => reply(json({ ok: false, conflict: true, error: "Someone else just saved a change. Try again.", ...now }, 409));

    if ("of" in body) {
      const today = dayGiven(body.today);
      const there = await visit(member, body.of, today);
      if (!there) return reply(error(404, NOT_SHARED));
      if (!mayChange(member)) return reply(error(403, "You can look at this Daily, not change it."));
      // Compared with the version they were shown, or a wallet made private since would look like a deletion.
      if (base === null || new Date(base).getTime() !== new Date(there.whole.updatedAt).getTime()) return conflict(there.answer);
      const merged = mergeFromOthers(there.whole.book, checkDailyBook(there.seen).book, checked.book, there.answer.of.name);
      if (merged.stale) return conflict(there.answer);
      if (merged.problem) return reply(error(merged.status, merged.problem));
      const whole = checkDailyBook(merged.book);
      if (whole.problem) return reply(error(whole.tooLarge ? 413 : 400, whole.problem));
      const saved = await writeDailyBook({ memberId: there.person.id, book: whole.book, baseUpdatedAt: base, by: memberId });
      if (!saved) {
        const now = await visit(member, body.of, today);
        return now ? conflict(now.answer) : reply(error(404, NOT_SHARED));
      }
      await keepReceiptsOf(there.person.id, whole.book, saved.updatedAt);
      const barakah = await keepBarakahCurrent({ member: there.person, book: whole.book, today });
      return reply(json({ ok: true, updatedAt: saved.updatedAt, ...(barakah ? { barakah } : {}) }));
    }

    const saved = await writeDailyBook({ memberId, book: checked.book, baseUpdatedAt: base });
    if (saved) {
      await keepReceiptsOf(memberId, checked.book, saved.updatedAt);
      const barakah = await keepBarakahCurrent({ member, book: checked.book, today: body.today });
      return reply(json({ ok: true, updatedAt: saved.updatedAt, ...(barakah ? { barakah } : {}) }));
    }
    return conflict(await own(memberId));
  } catch (reason) {
    return failed(reason, "Could not save Daily");
  }
}

/** Turns sharing of one's own Daily on or off, and says which wallets stay private. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const { stop, memberId, reply } = await start(request, "daily-share");
    if (stop) return stop;
    const body = await readJson(request);
    const secret = body?.private;
    if (typeof body?.on !== "boolean" || !Array.isArray(secret) || secret.length > 200 || !secret.every((x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x))) {
      return reply(error(400, "Something went wrong sending that. Try again."));
    }
    for (let left = 4; left > 0; left -= 1) {
      const { book, updatedAt } = await readDailyBook(memberId);
      if (!book) return reply(error(400, "Add a wallet first, then share."));
      if (await writeDailyBook({ memberId, book, baseUpdatedAt: updatedAt, share: { on: body.on, private: [...new Set(secret)] } })) return reply(json({ ok: true, ...(await own(memberId)) }));
    }
    return reply(error(409, "Someone else just saved a change. Try again."));
  } catch (reason) {
    return failed(reason, "Could not change sharing");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/daily" });
export const PUT = wrapApi(putHandler, { route: "/api/daily" });
export const POST = wrapApi(postHandler, { route: "/api/daily" });
