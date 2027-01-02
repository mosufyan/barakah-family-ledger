import { wrapApi } from "../lib/apiRoute.js";
import { requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { DAILY_MAX_BYTES, checkDailyBook, readDailyBook, sharedDailies, writeDailyBook } from "../lib/dailyBook.js";
import { logForOthers, mergeFromOthers, rightFor, seenByOthers, whoAsked, whoNow } from "../lib/dailyShare.js";
import { dayGiven, dropWorth, keepBarakahCurrent, planWith } from "../lib/dailySync.js";
import { failed } from "../lib/dataCrypto.js";
import { household, sql } from "../lib/db.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { columns, withDetails } from "../lib/personal.js";
import { takeToken } from "../lib/rateLimit.js";
import { keepReceiptsOf } from "../lib/receipts.js";
import { liveRates, monthRates } from "../lib/rates.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { planInvest } from "../src/daily/familyInvest.js";
import { dailySums } from "../src/daily/book.js";
import { ZAKAT_BY_SAVINGS, zakatChoice, zakatDetail } from "../src/daily/zakatMoney.js";
import { ZAKAT_FROZEN } from "../src/zakatYear.js";
import { isHome } from "../src/homes.js";
import { feedsFamily } from "../src/roles.js";

/** The most this route is sent: a full Daily, with room for one that is too full to be told so. The router takes little from everyone else, as it reads before the sign-in is checked. */
export const BODY_MAX_BYTES = 2 * DAILY_MAX_BYTES;
/** Who may send one that large: asked before it is read into memory. */
export const BEFORE_LARGE_BODY = wrapApi(async (request) => {
  const auth = await requireMember(request);
  return auth.error ? error(auth.error.status, auth.error.message) : json({ ok: true });
}, { route: "/api/daily" });

/*
 * Each member's own everyday money. The member always comes from the session. Someone
 * else's opens only while that person shares it with them, without what they keep private,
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

/** The member's own book, with who else can see it and whose they can open. */
async function own(member) {
  const memberId = member.id;
  const { book, updatedAt, share } = await readDailyBook(memberId);
  const [others, members] = await Promise.all([sharedDailies(member), people()]);
  const who = whoNow(share, members.filter((m) => m.id !== memberId));
  return {
    book, updatedAt, others, me: memberId,
    sharing: { on: Boolean(who.everyone || who.people.length), ...who, private: share.private, log: share.log.map(({ wallets: _wallets, ...line }) => line) },
    people: members.map((m) => ({ id: m.id, name: shownName(m), role: m.role })),
  };
}

/** Someone else's book while they share it with this member, or null. */
async function visit(member, of, today) {
  if (typeof of !== "string" || of === member.id) return null;
  const members = await people();
  const person = members.find((m) => m.id === of);
  if (!person) return null;
  const whole = await readDailyBook(person.id);
  const right = whole.book && whole.share.on && rightFor(whole.share, member);
  if (!right) return null;
  // The same rates its owner's screen uses, so both show the same balances. Only money that changed currency needs them.
  const money = new Map(whole.book.wallets.map((w) => [w.id, w.currency]));
  const crossed = whole.book.entries.some((x) => x.type === "transfer" && x.toAmount === undefined && money.get(x.wallet) !== money.get(x.to));
  const [now, months] = crossed ? await Promise.all([liveRates(), monthRates()]) : [];
  const seen = seenByOthers(whole.book, whole.share, today, { ...now, months });
  return {
    person, whole, seen,
    answer: {
      book: seen, updatedAt: whole.updatedAt, of: { id: person.id, name: shownName(person), canEdit: right.edit },
      log: logForOthers(whole.share), people: members.map((m) => ({ id: m.id, name: shownName(m), role: m.role })), others: await sharedDailies(member),
    },
  };
}
const NOT_SHARED = "This Daily is not shared with you.";

async function getHandler(request) {
  try {
    const { stop, member, reply } = await start(request, "daily-get");
    if (stop) return stop;
    const asked = new URL(request.url).searchParams;
    const today = dayGiven(asked.get("today"));
    if (asked.has("of")) {
      const there = await visit(member, asked.get("of"), today);
      return reply(there ? json({ ok: true, ...there.answer }) : error(404, NOT_SHARED));
    }
    const mine = await own(member);
    // An entry written ahead counts from its own day, which can come without a save.
    let familyNote = "";
    const barakah = await keepBarakahCurrent({ tell: (text) => { familyNote = text; }, member, book: mine.book, today, opened: true });
    return reply(json({ ok: true, ...mine, ...(barakah ? { barakah } : {}), ...(familyNote ? { familyNote } : {}) }));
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

    const body = await readJson(request, { maxBytes: BODY_MAX_BYTES });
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
      if (!there.answer.of.canEdit) return reply(error(403, "You can look at this Daily, not change it."));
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
      // What Family leaves out may be about a wallet they keep private, so it is told to them alone.
      const barakah = await keepBarakahCurrent({ member: there.person, book: saved.book, today });
      return reply(json({ ok: true, updatedAt: saved.updatedAt, ...(barakah ? { barakah } : {}) }));
    }

    const saved = await writeDailyBook({ memberId, book: checked.book, baseUpdatedAt: base });
    if (saved) {
      await keepReceiptsOf(memberId, checked.book, saved.updatedAt);
      let familyNote = "";
      const barakah = await keepBarakahCurrent({ tell: (text) => { familyNote = text; }, member, book: saved.book, today: body.today });
      return reply(json({ ok: true, updatedAt: saved.updatedAt, ...(barakah ? { barakah } : {}), ...(familyNote ? { familyNote } : {}) }));
    }
    return conflict(await own(member));
  } catch (reason) {
    return failed(reason, "Could not save Daily");
  }
}

/**
 * How one's own investments count in Family: the list to choose from, what a choice would do, and saving it after a yes.
 * Always the signed-in member's own Daily. Nobody can ask about, or choose for, someone else's.
 */
async function investAnswer(member, body) {
  if (!feedsFamily(member.role)) return error(403, "A Viewer’s Daily does not count in Family.");
  const { country, year, change, save = false } = body.invest ?? {};
  const unclear = () => error(400, "Something went wrong sending that. Try again.");
  const [today, isMap] = [dayGiven(body.today), (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x)];
  if (!isHome(country) || !Number.isInteger(year) || year < 1990 || year > 2200 || typeof save !== "boolean" || (change !== undefined && !isMap(change)) || (save && (!change || !Number.isFinite(body.invest.after)))) return unclear();
  const { book, updatedAt, share } = await readDailyBook(member.id);
  if (!book) return error(400, "Add a wallet in Daily first.");
  const family = await planWith(book, today);
  if (!family) return error(503, "Family could not be read just now. Try again.");
  const plan = planInvest(family.state, { book, rates: family.rates, today, member: member.id, role: member.role, hidden: new Set(share.private), room: family.room }, { country, year, change });
  if (plan.problem) return error(400, plan.problem);
  const answer = { updatedAt, saved: false, invest: plan.invest, change: plan.change };
  if (!save) return json({ ok: true, ...answer });
  const conflict = (now) => json({ ok: false, conflict: true, error: "Something changed meanwhile. Look at the new figures.", ...now }, 409);
  const same = typeof body.expectedUpdatedAt === "string" && new Date(body.expectedUpdatedAt).getTime() === new Date(updatedAt).getTime();
  // A yes is for the figures that were shown, and for nothing else.
  if (!same || body.invest.after !== plan.change.after) return conflict(answer);
  const checked = checkDailyBook(plan.book);
  if (checked.problem) return error(checked.tooLarge ? 413 : 400, checked.problem);
  const saved = await writeDailyBook({ memberId: member.id, book: { ...checked.book, settings: { ...checked.book.settings, invest: checked.book.settings.invest ?? null }, wallets: checked.book.wallets.map((w) => ({ ...w, yearCash: w.yearCash ?? null })) }, baseUpdatedAt: updatedAt });
  if (!saved) return conflict(answer);
  let familyNote = "";
  await keepBarakahCurrent({ tell: (text) => { familyNote = text; }, member, book: saved.book, today, again: country });
  return json({ ok: true, ...answer, saved: true, updatedAt: saved.updatedAt, ...(familyNote ? { familyNote } : {}) });
}

/**
 * One's own money in the household's Zakat: the accounts behind it, and saving one choice (`change`: a yes or a no,
 * an account to include, a debt, or whether money sent abroad arrived). Always the signed-in member's own Daily.
 * The accounts go back to that member alone; the household only ever gets sums.
 */
async function zakatAnswer(member, body) {
  if (!feedsFamily(member.role)) return error(403, "A Viewer’s Daily does not count in Family.");
  const { year, change, currency } = body.zakat ?? {};
  if (!Number.isInteger(year) || year < ZAKAT_BY_SAVINGS || year > 2200 || (change !== undefined && (!change || typeof change !== "object" || Array.isArray(change)))) return error(400, "Something went wrong sending that. Try again.");
  const today = dayGiven(body.today);
  for (let left = 4; left > 0; left -= 1) {
    const { book, updatedAt, share: shown } = await readDailyBook(member.id);
    if (!book) return error(400, "Add a wallet in Daily first.");
    const family = await planWith(book, today);
    if (!family) return error(503, "Family could not be read just now. Try again.");
    const detail = (its) => zakatDetail(its, dailySums(its, family.rates, today), { year, due: family.state.years[year]?.zakatRules?.due ?? null, hidden: new Set(shown.private), shown: typeof currency === "string" && Number(family.rates[currency]) > 0 ? currency : "USD" });
    if (change === undefined) return json({ ok: true, updatedAt, zakat: detail(book) });
    if (family.state.years[year]?.zakatFrozen) return error(409, ZAKAT_FROZEN(year));
    const settings = zakatChoice(book, change);
    if (!settings) return error(400, "That account has changed. Open Zakat again.");
    const saved = await writeDailyBook({ memberId: member.id, book: { ...book, settings: { ...book.settings, zakat: settings } }, baseUpdatedAt: updatedAt });
    if (!saved) continue;
    let familyNote = "";
    await keepBarakahCurrent({ tell: (text) => { familyNote = text; }, member, book: saved.book, today });
    return json({ ok: true, updatedAt: saved.updatedAt, zakat: detail(saved.book), ...(familyNote ? { familyNote } : {}) });
  }
  return error(409, "Someone else just saved a change. Try again.");
}

/** Says who may open one's own Daily, and which wallets stay private. It is always the signed-in member's own. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const { stop, member, memberId, reply } = await start(request, "daily-share");
    if (stop) return stop;
    const body = await readJson(request);
    if (body?.invest !== undefined) return reply(await investAnswer(member, body));
    if (body?.zakat !== undefined) return reply(await zakatAnswer(member, body));
    const secret = body?.private;
    // Only the private wallets, when that is all that is sent: who can see it stays as it is.
    const onlyPrivate = body?.on === undefined && body?.everyone === undefined && body?.people === undefined;
    if (!(typeof body?.on === "boolean" || onlyPrivate) || !Array.isArray(secret) || secret.length > 200 || !secret.every((x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(x))) {
      return reply(error(400, "Something went wrong sending that. Try again."));
    }
    const others = (await people()).filter((m) => m.id !== memberId);
    const asked = whoAsked(body, others);
    if (asked.problem) return reply(error(400, asked.problem));
    for (let left = 4; left > 0; left -= 1) {
      const { book, updatedAt, share } = await readDailyBook(memberId);
      if (!book) return reply(error(400, "Add a wallet first, then share."));
      // An app from before people could be chosen says only on or off. On keeps who can see it, or starts with everyone.
      const who = asked.who ?? (share.on ? { everyone: share.everyone, people: share.people } : { everyone: { edit: true }, people: [] });
      if (await writeDailyBook({ memberId, book, baseUpdatedAt: updatedAt, share: { on: onlyPrivate ? share.on : body.on, private: [...new Set(secret)], who } })) {
        // A wallet made private leaves the worth Family shows, and the household's Zakat, at once.
        if (book.settings.zakat?.share || book.settings.invest?.some((x) => x.show === "worth")) {
          let stuck = false;
          await keepBarakahCurrent({ member, book, today: body.today, forget: true, stuck: () => { stuck = true; } });
          // When it cannot be worked out again just now, none is shown until it can: never one with a private wallet in it.
          try { if (stuck) await dropWorth(memberId, memberId); }
          catch { return reply(error(503, "Your choice is saved, but Family could not be updated just now. Try again.")); }
        }
        return reply(json({ ok: true, ...(await own(member)) }));
      }
    }
    return reply(error(409, "Someone else just saved a change. Try again."));
  } catch (reason) {
    return failed(reason, "Could not change sharing");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/daily" });
export const PUT = wrapApi(putHandler, { route: "/api/daily" });
export const POST = wrapApi(postHandler, { route: "/api/daily" });
