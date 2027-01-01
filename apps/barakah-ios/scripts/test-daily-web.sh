#!/bin/bash
# Works out 1,000 made-up books with the iPhone's rules and the website's, and compares every figure.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
# Another day may be given, such as the first of a year: DAILY_TODAY=2027-01-01
export DAILY_TODAY=${DAILY_TODAY:-2026-12-21}
cat > "$work/make.mjs" <<J
import { writeFileSync, readFileSync } from "node:fs";
import * as day from "$PWD/../barakah-web/src/daily/day.js";
import * as b from "$PWD/../barakah-web/src/daily/book.js";
import { importInto, readImport, writeTable } from "$PWD/../barakah-web/src/daily/table.js";
import { checkDailyBook } from "$PWD/../barakah-web/lib/dailyBook.js";
const [,, way, books, swift] = process.argv;
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const some = (most) => Math.floor(Math.random() * most);
const today = process.env.DAILY_TODAY, thisYear = Number(today.slice(0, 4));
if (way === "make") {
  const all = Array.from({ length: 1000 }, (_, n) => {
    const book = b.freshBook();
    const monies = n % 3 ? ["USD", "INR"] : ["USD", "INR", "AED", "EUR", "KWD", "JPY"], lands = n % 3 ? null : ["US", "IN", "AE", "DE", "FR", "KW", "JP"];
    book.settings.currency = pick(monies); if (lands && Math.random() < 0.5) book.settings.countries = lands.filter(() => Math.random() < 0.4); book.settings.decimals = Math.random() < 0.7; book.settings.roundTotals = Math.random() < 0.5;
    book.wallets = Array.from({ length: some(6) + (n % 50 ? 1 : 0) }, (_, i) => ({ id: "w" + i, name: "Wallet, " + i + " ₹", kind: pick(["spending", "savings", "debt", "investing", "retirement", "children"]), icon: "creditcard.fill", color: "#3D7A9A", currency: pick(monies), ...(lands && Math.random() < 0.3 ? { country: pick(lands) } : {}), opening: (some(2e6) - 1e6) / 100, inNetWorth: Math.random() < 0.8, archived: Math.random() < 0.1, ...(Math.random() < 0.3 ? { invest: pick([...b.INVESTING.keys()]) } : {}), ...(Math.random() < 0.5 ? { cash: some(1e6) / 100 } : {}), ...(Math.random() < 0.6 ? { start: (some(2e6) - 5e5) / 100 } : {}), ...(Math.random() < 0.5 ? { valuedOn: day.addDays(today, -some(300)) } : {}) }));
    const one = () => {
      const type = pick(["expense", "expense", "expense", "income", "transfer"]), flow = type === "transfer" ? "savings" : type;
      const wallet = pick(book.wallets)?.id ?? "gone", to = pick(book.wallets)?.id ?? "gone";
      const x = { type, amount: some(5e6) / 100, wallet, category: Math.random() < 0.03 ? "gone" : pick(book.categories.filter((c) => b.groupOf(book, c.id).type === flow)).id, note: pick(["", "=1+1", "a, \"b\"", "زكاة", "Rent"]) };
      if (type === "transfer") { x.to = to; if (Math.random() < 0.5) x.toAmount = some(5e6) / 100; }
      if (Math.random() < 0.1) x.off = true;
      return x;
    };
    book.entries = Array.from({ length: some(90) }, (_, i) => ({ id: "e" + i, ...one(), date: day.addDays(today, some(800) - 760), ...(Math.random() < 0.3 ? { now: true } : {}) }));
    book.bills = Array.from({ length: some(5) }, (_, i) => { const start = day.addDays(today, some(120) - 90); return { id: "b" + i, ...one(), repeats: pick(Object.keys(day.REPEATS)), start, next: start }; });
    const cats = book.categories.filter((c) => b.groupOf(book, c.id).type === "expense").map((c) => c.id).sort(() => Math.random() - 0.5);
    book.budget.startDay = 1 + some(28); book.budget.other = Math.random() < 0.7; book.budget.savings = Math.random() < 0.7; book.budget.debt = Math.random() < 0.7;
    book.budget.sections = Array.from({ length: some(4) }, (_, i) => ({ id: "s" + i, name: "S" + i, fixed: Math.random() < 0.4, ...(lands && Math.random() < 0.5 ? { country: pick(b.countriesOf(book)) } : {}), lines: cats.splice(0, some(6)).map((category) => ({ category, amount: some(3e5) / 100 })) }));
    const bad = checkDailyBook(book); if (bad.problem) throw new Error(bad.problem);
    return { book, rate: pick([85, 92.42, 88.137]), more: n % 3 ? {} : { AED: 3.6725, EUR: 0.9361 }, to: pick(monies), month: -some(14) + 2 };
  });
  writeFileSync(books, JSON.stringify(all));
} else {
  const cases = JSON.parse(readFileSync(books)), theirs = JSON.parse(readFileSync(swift));
  let figures = 0;
  const close = (a, c, where) => {
    if (typeof a === "number") { figures++; if (Math.abs(a - c) > 1e-6 * Math.max(1, Math.abs(a))) throw new Error(where + ": " + a + " and " + c); return; }
    if (a && typeof a === "object") { const [x, y] = [Object.keys(a).sort(), Object.keys(c ?? {}).sort()]; if (x.join() !== y.join()) throw new Error(where + ": " + x + " and " + y); for (const k of x) close(a[k], c[k], where + "." + k); return; }
    figures++; if (a !== c) throw new Error(where + ": " + JSON.stringify(a) + " and " + JSON.stringify(c));
  };
  cases.forEach(({ book, rate, more, to, month }, n) => {
    b.postBills(book, today);
    const rates = { ...more, INR: rate }, s = b.dailySums(book, rates, today), here = day.monthHolding(today, book.budget.startDay), period = month ? day.movePeriod(here, month) : here, list = s.entriesIn(period), p = s.progress(period);
    const slim = (x) => x.map((i) => [i.id, i.amount, slim(i.parts)]);
    const year = (y) => [y.months, y.before, y.beforeByNow, y.count];
    const mine = {
      period: [period.start, period.end], count: book.entries.length, next: book.bills.map((x) => x.next), balances: Object.fromEntries(s.balances()),
      worth: [undefined, "spending", "savings", "debt"].map((k) => s.netWorth(k)), totals: [s.totals(list).income, s.totals(list).expenses],
      slices: ["expense", "income", "savings"].map((f) => slim(s.slices(list, f))), running: s.running(period), usual: s.usual(period, [1, 2, 3, 4, 5, 6].map((m) => day.movePeriod(period, -m))),
      upcoming: s.upcoming(45).map((x) => x.entry.id), year: ["expense", "income", "savings"].map((f) => year(s.year(thisYear, f))), only: year(s.year(thisYear - 1, "expense", "groceries")), years: s.years,
      send: ["expense", "income", "invest"].flatMap((t) => ["US", "IN", "AE", "JP"].map((c) => s.sendLines(t, c, thisYear, n % 13 || undefined).map((x) => [x.category, x.name, x.amount]))),
      progress: [p.income, p.savings, p.debt, p.daysLeft, p.other, p.planned, p.fixed, p.variable, p.left, p.perDay, p.projection], others: p.others.map((x) => x.category),
      text: [s.text(p.left), s.total(p.left), s.short(p.left), s.short(-p.income * 40)], week: Object.values(day.lastWeek(period.start, 1 + (n % 2))),
      frequent: b.frequent(book, "expense").map((c) => c.id), usualOnes: ["expense", "income", "transfer"].map((t) => b.usualCategory(book, t)), wallet: b.usualWallet(book)?.id ?? "",
      csv: writeTable(book, list, { now: today }), wide: writeTable(book, list, { wallets: book.wallets, now: today, from: period.start, rates }),
    };
    const put = (x) => [x.putIn ?? "none", x.gain ?? "none", x.percent ?? "none", x.cash ?? "none", x.inside ?? "none", x.worth, x.cost ?? "none", x.stake];
    const invests = (o, kind) => { const t = o.investing(kind && o.book.wallets.filter((w) => w.kind === kind)); return [t.count, t.known, t.cashKnown, b.knownText(t), b.cashText(t), put(t), Object.fromEntries([...t.each].map(([id, x]) => [id, [...put(x), x.updated ?? "", b.updatedText(x.updated), x.gain === null ? "" : b.gainWord(x.gain), x.percent === null ? "" : b.shareText(x.percent)]]))]; };
    mine.investing = [invests(s), ...Object.keys(b.KINDS).map((k) => { const t = s.kindTotal(k); return [t.all, t.outside, t.waiting]; }), ...b.HOLDS_CASH.map((k) => invests(s, k)), ...b.countriesOf(book).map((c) => invests(b.dailySums(book, rates, today, c)))];
    mine.countries = b.countriesOf(book); mine.each = mine.countries.map((c) => { const o = b.dailySums(book, rates, today, c), l = o.entriesIn(period), q = o.progress(period); return [o.currency, o.netWorth(), o.totals(l).income, o.totals(l).expenses, q.planned, q.spent, q.left, q.savings, q.debt, o.text(q.left), l.map((x) => o.entryText(x)), slim(o.slices(l, "savings")), year(o.year(thisYear, "expense")), b.usualWallet(book, c)?.id ?? ""]; });
    for (const [name, change] of [["settled", (x) => b.settle(x, rates)], ["shown", (x) => b.showIn(x, to, rates)]]) { const x = structuredClone(book); change(x); const o = b.dailySums(x, rates, today), q = o.progress(period); mine[name] = [x.settings.countries ?? [], x.settings.currency, x.wallets.map((w) => w.country ?? ""), x.budget.sections.map((z) => [z.country ?? "", z.lines.map((y) => y.amount)]), q.planned, q.spent, q.left]; }
    const file = readImport(mine.csv.split("\r\n").length > 2 ? mine.csv : "a,b\n1,2"), got = importInto(file, book, today, { rates }), slimmer = (g) => [g.book.entries.map((e) => [e.type, e.amount, e.toAmount ?? 0, e.note, e.date, b.categoryOf(g.book, e.category)?.name ?? "", e.off === true, e.now === true]), g.book.wallets.map((w) => [w.name, w.currency, w.kind, w.color, w.opening, w.archived, w.start ?? "none", w.valuedOn ?? ""]), g.book.groups.length, g.book.categories.length, g.skipped.map((x) => [x.row, x.reason])];
    mine.back = mine.wide.split("\r\n").length > 2 ? slimmer(importInto(readImport(mine.wide), b.freshBook(), today, { rates })) : [];
    mine.imported = [got.added, got.known, got.skipped.length, got.newCategories.length]; mine.importedIds = got.book.entries.slice(book.entries.length).filter((e) => [e.wallet, e.to ?? e.wallet].every((id) => book.wallets.some((w) => w.id === id))).map((e) => e.id);
    if (book.wallets[0]) { b.removeWallet(book, "w0", today, rates); mine.removed = Object.fromEntries(b.dailySums(book, rates, today).balances()); } else mine.removed = {};
    close(mine, theirs[n], "book " + n);
  });
  console.log("The website and the iPhone agree on " + figures + " figures in " + cases.length + " books");
}
J
cat > "$work/main.swift" <<'S'
import Foundation
struct Case: Decodable { let book: DailyBook, rate: Double, more: [String: Double], to: Money, month: Int }
let cases = try JSONDecoder().decode([Case].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
let today = Day(ProcessInfo.processInfo.environment["DAILY_TODAY"]!)!, thisYear = today.year
func slim(_ list: [DailySums.Slice]) -> [Any] { list.map { [$0.id, $0.amount, slim($0.parts)] as [Any] } }
func year(_ y: DailySums.Year) -> [Any] { [y.months, y.before, y.beforeByNow, y.count] }
let all = try cases.enumerated().map { n, one -> [String: Any] in
    var book = one.book
    book.postBills(through: today)
    let rates = Rates(one.more.merging(["INR": one.rate]) { a, _ in a }), s = DailySums(book, rates: rates, today: today), here = Period.month(holding: today, startDay: book.budget.startDay)
    let period = one.month == 0 ? here : here.moved(one.month), list = s.entries(in: period), p = s.progress(period), flows = DailyBook.Flow.allCases
    let week = Period.lastWeek(before: period.start, firstWeekday: 1 + n % 2), csv = s.csv(period), wide = s.csv(period, wallets: book.wallets)
    var out: [String: Any] = [
        "period": ["\(period.start)", "\(period.end)"], "count": book.entries.count, "next": book.bills.map { "\($0.next)" }, "balances": s.balances(),
        "worth": [s.worth(), s.worth(of: .spending), s.worth(of: .savings), s.worth(of: .debt)], "totals": [s.totals(list).income, s.totals(list).expenses],
        "slices": flows.map { slim(s.slices(list, $0)) }, "running": s.running(period), "usual": s.usual(period, (1...6).map { period.moved(-$0) }),
        "upcoming": s.upcoming(days: 45).map(\.id), "year": flows.map { year(s.year(thisYear, $0)) }, "only": year(s.year(thisYear - 1, .expense, only: "groceries")), "years": s.years,
        "progress": [p.income, p.savings, p.debt, Double(p.daysLeft), p.other, p.planned, p.fixed, p.variable, p.left, p.perDay, p.projection], "others": p.others.map(\.category),
        "text": [s.text(p.left), s.total(p.left), s.currency.short(p.left), s.currency.short(-p.income * 40)], "week": ["\(week.start)", "\(week.end)"],
        "frequent": book.frequent(.expense).map(\.id), "usualOnes": DailyBook.EntryKind.allCases.map { book.usualCategory($0) }, "wallet": book.usualWallet?.id ?? "", "csv": csv, "wide": wide,
    ]
    func put(_ x: DailySums.Invested) -> [Any] { [x.putIn, x.gain, x.percent, x.cash, x.inside, x.worth, x.cost, x.stake].map { $0 ?? "none" as Any } }
    func invests(_ t: DailySums.Together) -> [Any] {
        [t.count, t.known, t.cashKnown, t.knownText ?? "", t.cashText ?? "", put(t.all), t.each.mapValues { x in
            put(x) + [x.updated.map { "\($0)" } ?? "", x.updated.map(DailySums.Invested.updated) ?? "", x.gain.map(DailySums.Invested.word) ?? "", x.percent.map(DailySums.Invested.share) ?? ""] as [Any]
        }]
    }
    out["investing"] = [invests(s.investing())] + DailyBook.Kind.allCases.map { let t = s.kindTotal($0); return [t.all, t.outside, t.waiting] as [Any] } + [DailyBook.Kind.investing, .retirement, .children].map { invests(s.investing(of: $0)) } + book.countries.map { invests(DailySums(book, rates: rates, today: today, country: $0).investing()) }
    out["countries"] = book.countries
    out["each"] = book.countries.map { c -> [Any] in
        let o = DailySums(book, rates: rates, today: today, country: c), l = o.entries(in: period), q = o.progress(period), t = o.totals(l)
        let money: [Any] = [o.currency.rawValue, o.worth(), t.income, t.expenses, q.planned, q.spent, q.left, q.savings, q.debt, o.text(q.left)]
        return money + [l.map(o.entryText), slim(o.slices(l, .savings)), year(o.year(thisYear, .expense)), book.usualWallet(in: c)?.id ?? ""] as [Any]
    }
    for name in ["settled", "shown"] {
        var x = book
        if name == "settled" { x.settle(rates) } else { x.show(in: one.to, rates) }
        let q = DailySums(x, rates: rates, today: today).progress(period)
        let sections = x.budget.sections.map { [$0.country ?? "", $0.lines.map(\.amount)] as [Any] }
        out[name] = [x.settings.countries ?? [], x.settings.currency.rawValue, x.wallets.map { $0.country ?? "" }, sections, q.planned, q.spent, q.left] as [Any]
    }
    out["send"] = [DailySums.Sent.expense, .income, .invest].flatMap { t in ["US", "IN", "AE", "JP"].map { c in s.sendLines(t, in: c, year: thisYear, month: n % 13 == 0 ? nil : n % 13).map { [$0.category, $0.name, $0.amount] as [Any] } } }
    let got = try DailyImport(csv.components(separatedBy: "\r\n").count > 2 ? csv : "a,b\n1,2").into(book, today: today, rates: rates)
    if wide.components(separatedBy: "\r\n").count > 2 {
        let g = try DailyImport(wide).into(.fresh(), today: today, rates: rates)
        let entries = g.book.entries.map { [$0.type.rawValue, $0.amount, $0.toAmount ?? 0, $0.note, "\($0.date)", g.book.category($0.category)?.name ?? "", $0.off == true, $0.now == true] as [Any] }
        out["back"] = [entries, g.book.wallets.map { [$0.name, $0.currency.rawValue, $0.kind.rawValue, $0.color, $0.opening, $0.archived, $0.start.map { $0 as Any } ?? "none", $0.valuedOn.map { "\($0)" } ?? ""] as [Any] }, g.book.groups.count, g.book.categories.count, g.skipped.map { [$0.row, $0.reason] as [Any] }] as [Any]
    } else { out["back"] = [Any]() }
    out["imported"] = [got.added, got.known, got.skipped.count, got.newCategories.count]
    out["importedIds"] = got.book.entries.dropFirst(book.entries.count).filter { e in [e.wallet, e.to ?? e.wallet].allSatisfy { id in book.wallets.contains { $0.id == id } } }.map(\.id)
    if book.wallets.isEmpty { out["removed"] = [String: Double]() } else { book.remove(wallet: "w0", today: today, rates: rates); out["removed"] = DailySums(book, rates: rates, today: today).balances() }
    return out
}
try JSONSerialization.data(withJSONObject: all).write(to: URL(fileURLWithPath: CommandLine.arguments[2]))
S
node "$work/make.mjs" make "$work/books.json"
swiftc -O -enable-bare-slash-regex -o "$work/sums" "$work/main.swift" Shared/Countries.swift Barakah/Daily/Day.swift Barakah/Daily/DailyBook.swift Barakah/Daily/DailyImport.swift 2>&1 | grep error || true
"$work/sums" "$work/books.json" "$work/swift.json"
node "$work/make.mjs" check "$work/books.json" "$work/swift.json"
