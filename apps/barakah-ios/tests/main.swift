// Daily's calculations, checked on the Mac: scripts/test-daily.sh
import Foundation

var failed = 0, passed = 0
func check(_ ok: Bool, _ words: String, line: Int = #line) { if ok { passed += 1 } else { failed += 1; print("✗ line \(line): \(words)") } }
func same<T: Equatable>(_ got: T, _ want: T, _ words: String, line: Int = #line) { check(got == want, "\(words): got \(got), wanted \(want)", line: line) }
func near(_ got: Double, _ want: Double, _ words: String, line: Int = #line) { check(abs(got - want) < 0.005, "\(words): got \(got), wanted \(want)", line: line) }
func day(_ text: String) -> Day { Day(text)! }

// Days
same(Day("2026-02-30"), nil, "February 30 is no day")
same(Day("2028-02-29")?.description, "2028-02-29", "leap day")
same(day("2026-12-31").adding(days: 1), day("2027-01-01"), "new year")
same(day("2026-01-31").adding(months: 1), day("2026-02-28"), "short month")
same(day("2026-01-15").adding(months: -1), day("2025-12-15"), "month back over new year")
same(day("2026-03-01").days(to: day("2026-04-01")), 31, "days across a clock change")
same(day("2026-12-20").weekday, 1, "a Sunday")

// Budget months
let calendarMonth = Period.month(holding: day("2026-12-20"), startDay: 1)
same(calendarMonth, Period(start: day("2026-12-01"), end: day("2026-12-31")), "December")
same(calendarMonth.moved(1).end, day("2027-01-31"), "the month after December")
same(calendarMonth.moved(-10), Period(start: day("2026-02-01"), end: day("2026-02-28")), "ten months back")
same(Period.month(holding: day("2026-12-20"), startDay: 25), Period(start: day("2026-11-25"), end: day("2026-12-24")), "payday month, before the day")
same(Period.month(holding: day("2026-12-25"), startDay: 25).start, day("2026-12-25"), "payday month, on the day")
same(Period.lastWeek(before: day("2026-12-20"), firstWeekday: 1), Period(start: day("2026-12-13"), end: day("2026-12-19")), "last week, on a Sunday")
same(Period.lastWeek(before: day("2026-12-20"), firstWeekday: 2), Period(start: day("2026-12-07"), end: day("2026-12-13")), "last week when weeks start on Monday")

// Transfer rates: the same examples as the website's tests/transferRate.test.js
do {
    let usd = Money.usd, inr = Money.inr, jpy = Money(rawValue: "JPY")!, kwd = Money(rawValue: "KWD")!, cad = Money(rawValue: "CAD")!, eur = Money(rawValue: "EUR")!
    let live = ["INR": 93.5, "JPY": 160, "KWD": 0.32, "EUR": 0.9]
    func made(_ from: Money, _ to: Money, _ amount: Double?, _ rate: Double) -> TransferRate {
        var r = TransferRate(mine: true)
        r.follow(from, to, amount) { rate }
        return r
    }
    same(TransferRate.pair(inr, usd), .init(one: usd, more: inr, ahead: false), "a rate reads the same way round")
    same(TransferRate.todays(live, inr, usd), 93.5, "today's rate")
    same(TransferRate.words(93.5, inr, usd), "1 USD = ₹93.50", "a rate in words")
    same(TransferRate.words(3.125, usd, kwd), "1 KWD = $3.125", "a rate in words, dinars")

    var r = made(usd, inr, 1000, 93.5)
    same([r.rateText, r.arrivedText], ["93.5", "93500"], "both boxes filled")
    r.typeRate("93.1")
    same(r.arrivedText, "93100", "the rate fills what arrives")
    r.typeArrived("93250.50")
    same(r.rateText, "93.2505", "what arrives fills the rate")
    r.follow(usd, inr, 2000) { nil }
    same([r.rateText, r.arrivedText], ["93.2505", "186501"], "a new amount keeps the rate")
    same(r.toSave(93.5), 186501, "what is saved")
    r.typeRate("")
    same([r.arrivedText, r.problem(93.5) ?? ""], ["", "Type the rate, or the amount that arrives."], "emptied")

    r = made(inr, usd, 93500, 93.5)
    same(r.arrivedText, "1000", "rupees to dollars")
    r.typeRate("100")
    same(r.arrivedText, "935", "rupees to dollars, own rate")
    r.typeArrived("990")
    same(r.rateText, "94.4444", "rupees to dollars, what arrived")
    r.typeRate("100")
    r.follow(usd, inr, 10) { nil }
    same(r.arrivedText, "1000", "swapped, the rate stays")

    same(made(usd, jpy, 10.55, 160.33).toSave(160), 1691, "whole yen")
    same(made(usd, kwd, 100, 3.0977).toSave(3.125), 32.282, "three digits of a dinar")
    same(made(usd, inr, 0.33, 93.333).toSave(93.5), 30.8, "paise")

    r = made(usd, inr, nil, 93.5)
    r.typeArrived("93000")
    same(r.rateText, "", "no rate before the amount")
    for amount in [1.0, 10, 100, 1000] { r.follow(usd, inr, amount) { nil } }
    same([r.rateText, r.arrivedText, r.problem(93.5) ?? ""], ["93", "93000", ""], "what arrives waits for the amount")

    r = TransferRate(first: .init(amount: 1000, toAmount: 93123.456789, arrived: 93123.456789, from: usd, to: inr))
    r.follow(usd, inr, 1000) { nil }
    same([r.mode.rawValue, r.rateText, r.arrivedText], ["mine", "93.1235", "93123.46"], "a saved transfer opens on its own rate")
    same(r.toSave(80), 93123.456789, "unchanged to the last digit")
    r.follow(usd, inr, 1001) { nil }
    same(r.toSave(80), 93216.58, "changed amount")
    r.follow(usd, inr, 1000) { nil }
    same(r.toSave(80), 93123.456789, "changed back")
    r.follow(usd, jpy, 1000) { 160 }
    same(r.toSave(80), 160000, "another currency")
    r.follow(usd, inr, 1000) { nil }
    same(r.toSave(80), 93123.456789, "and back again")

    r = TransferRate(first: .init(amount: 1000, toAmount: nil, arrived: 93500, from: usd, to: inr))
    r.follow(usd, inr, 1000) { nil }
    same(r.toSave(93.5), nil, "an old transfer stays as it was")
    same(r.problem(nil), nil, "and can be saved offline")
    r.typeRate("90")
    same(r.toSave(93.5), 90000, "until its rate is changed")

    r = made(usd, inr, 1000, 93.5)
    for text in ["0", "−5"] { r.typeRate(text); same(r.problem(93.5), "Use a number above 0.", "refuses \(text)") }
    r.typeRate("9350000")
    same(r.problem(93.5), "That is very far from today's rate, 1 USD = ₹93.50. Check it.", "absurd")
    r.typeRate("9000000000")
    same(r.problem(nil), "That is more than Barakah can keep.", "too much")
    same(made(inr, usd, 0.1, 93.5).problem(93.5), "Less than $0.01 would arrive. Check the amount and the rate.", "too little")

    same(TransferRate.todays([:], usd, inr), nil, "offline")
    same(TransferRate.todays(["INR": 93.5], inr, eur), nil, "one of two rates known")
    r = TransferRate()
    r.follow(usd, inr, 1000) { nil }
    same(r.problem(nil), "Today's rate is not available right now. Choose My rate and type it.", "offline words")
    r.choose(.mine, nil)
    r.typeRate("93.1")
    same(r.problem(nil), nil, "one's own rate works offline")
    same(r.toSave(nil), 93100, "and is saved")

    r = TransferRate()
    r.follow(usd, inr, 1000) { nil }
    same(r.words(93.5), "1 USD = ₹93.50 today", "today's words")
    same(r.toSave(93.5), 93500, "today's sum")
    r.choose(.mine, 93.5)
    same([r.rateText, r.words(93.5)], ["93.5", "Same as today's rate"], "starts from today's")

    same(TransferRate.compare(93.1, 93.5, usd, inr), "₹0.40 less per dollar than today's ₹93.50", "less")
    same(TransferRate.compare(94, 93.5, inr, usd), "₹0.50 more per dollar than today's ₹93.50", "more")
    check(TransferRate.compare(1.36, 1.37, usd, cad).contains("0.01 less per USD than today's "), "two kinds of dollar")
    same(TransferRate.compare(93.501, 93.5, usd, inr), "Same as today's rate", "nearly the same")

    var book = DailyBook.fresh()
    book.wallets = [("us", usd), ("in", inr), ("jp", jpy)].map { DailyBook.Wallet(id: $0.0, name: $0.0, currency: $0.1, opening: 5000) }
    func move(_ id: String, _ date: String, _ amount: Double, _ arrived: Double?, _ from: String = "us", _ to: String = "in") -> DailyBook.Entry {
        DailyBook.Entry(id: id, type: .transfer, amount: amount, wallet: from, to: to, toAmount: arrived, category: DailyBook.transferID, date: day(date))
    }
    book.entries = [move("a", "2026-12-02", 100, 9100), move("b", "2026-12-09", 9300, 100, "in", "us"), move("c", "2026-12-20", 100, nil), move("d", "2026-12-21", 100, 16000, "us", "jp")]
    same(TransferRate.last(in: book, usd, inr), 93, "the newest rate, either way")
    same(TransferRate.last(in: book, inr, jpy), nil, "no rate for a new pair")
    let sent = move("t", "2026-12-20", 1000, 93100), fee = TransferRate.fee(3.99, for: sent, id: "f", in: book)
    same(fee, DailyBook.Entry(id: "f", type: .expense, amount: 3.99, wallet: "us", category: "fees", note: "Transfer fee", date: day("2026-12-20")), "a fee")
    book.entries = [sent, fee]
    let balances = DailySums(book, rates: Rates(live), today: day("2026-12-31")).balances()
    same([balances["us"], balances["in"]], [5000 - 1000 - 3.99, 98100], "both counted")
    book.categories.removeAll { $0.id == "fees" }
    same(TransferRate.fee(1, for: sent, id: "f", in: book).category, book.usualCategory(.expense), "no fee category")
}

// Repeats
func run(_ repeats: Repeats, _ start: String, _ count: Int) -> [String] {
    var list = [repeats.first(from: day(start))]
    while list.count < count { list.append(repeats.next(after: list.last!, start: day(start))) }
    return list.map(\.description)
}
same(run(.month, "2026-01-31", 4), ["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"], "the 31st comes back")
same(run(.workday, "2026-12-18", 3), ["2026-12-18", "2026-12-21", "2026-12-22"], "skips the weekend")
same(run(.workday, "2026-12-19", 1), ["2026-12-21"], "starts on a work day")
same(run(.week2, "2026-12-20", 2), ["2026-12-20", "2027-01-03"], "every second week")
same(run(.monthStart, "2026-12-20", 2), ["2027-01-01", "2027-02-01"], "first of the month")
same(run(.monthEnd, "2026-12-20", 3), ["2026-12-31", "2027-01-31", "2027-02-28"], "last of the month")
same(run(.year, "2028-02-29", 5).last, "2032-02-29", "leap birthday")
same(run(.halfYear, "2026-08-31", 3), ["2026-08-31", "2027-02-28", "2027-08-31"], "half years")
for repeats in Repeats.allCases {
    var now = repeats.first(from: day("2026-01-31"))
    for _ in 0..<60 {
        let next = repeats.next(after: now, start: day("2026-01-31"))
        check(next > now, "\(repeats) must move forward from \(now)")
        now = next
    }
}

// Money in words
same(Money.usd.text(1234.5), "$1,234.50", "dollars")
same(Money.inr.text(-120000, decimals: false), "-₹1,20,000", "rupees")
same(Money.usd.text(-0.001), "$0.00", "no minus zero")
same(Money.usd.short(2690), "$2.7K", "short")
same(Money.usd.short(999.7), "$1K", "short rounds up")
same(Money.inr.short(250000), "₹2.5L", "lakh")
same(Money.usd.short(12), "$12", "small")

// Balances
var book = DailyBook.fresh()
func wallet(_ id: String, _ kind: DailyBook.Kind, _ opening: Double, _ money: Money = .usd) { book.put(DailyBook.Wallet(id: id, name: id, kind: kind, currency: money, opening: opening)) }
wallet("bank", .spending, 1000); wallet("pot", .savings, 0); wallet("loan", .debt, -500); wallet("sbi", .savings, 0, .inr)
func entry(_ id: String, _ type: DailyBook.EntryKind, _ amount: Double, _ on: String, _ category: String, wallet: String = "bank", to: String? = nil, arrived: Double? = nil, off: Bool? = nil) {
    book.put(DailyBook.Entry(id: id, type: type, amount: amount, wallet: wallet, to: to, toAmount: arrived, category: category, off: off, date: day(on)))
}
entry("pay", .income, 3000, "2026-12-01", "salary")
entry("rent", .expense, 1200, "2026-12-02", "rent")
entry("food", .expense, 100, "2026-12-05", "groceries")
entry("food2", .expense, 50, "2026-12-20", "groceries")
entry("later", .expense, 70, "2026-12-31", "electricity")
entry("save", .transfer, 400, "2026-12-06", "savings", to: "pot")
entry("back", .transfer, 100, "2026-12-07", "savings", wallet: "pot", to: "bank")
entry("owed", .transfer, 200, "2026-12-08", "transfer", to: "loan")
entry("india", .transfer, 100, "2026-12-09", "transfer", to: "sbi", arrived: 8600)
entry("gift", .expense, 500, "2026-12-10", "shopping", off: true)
let now = day("2026-12-20")
var sums = DailySums(book, rate: 85, today: now)
let balances = sums.balances()
near(balances["bank"]!, 1000 + 3000 - 1200 - 150 - 400 + 100 - 200 - 100 - 500, "bank, without the entry dated later")
near(balances["pot"]!, 300, "savings")
near(balances["loan"]!, -300, "a payment lowers what is owed")
near(balances["sbi"]!, 8600, "what arrived, in rupees")
near(sums.worth(of: .debt), -300, "debt")
near(sums.worth(), 1550 + 300 - 300 + 8600 / 85, "net worth in dollars")
book.wallets[0].inNetWorth = false
near(DailySums(book, rate: 85, today: now).worth(of: .spending), 0, "left out of net worth")
book.wallets[0].inNetWorth = true
near(DailySums(book, rate: 0, today: now).worth(of: .savings), 8900, "no rate does not divide by zero")

// Overview
let december = sums.entries(in: calendarMonth)
same(sums.totals(december), .init(income: 3000, expenses: 1850), "transfers are neither income nor expense, and the 31st has not come")
let slices = sums.slices(december, .expense)
same(slices.map(\.name), ["Housing", "Lifestyle", "Food and drinks"], "biggest group first")
near(slices[0].amount, 1200, "group total")
same(slices[0].parts.map(\.id), ["rent"], "categories inside")
same(sums.slices(december, .income).map(\.amount), [3000], "income slices")
same(sums.slices(december, .savings).count, 0, "Saved is a summary, not slices")
let line = sums.running(calendarMonth)
same(line.count, 31, "a point a day")
near(line[1], 1200, "after rent"); near(line[30], 1850, "by the end")
same(sums.usual(calendarMonth, [calendarMonth.moved(-1)]), [], "no average before the first month")
entry("nov", .expense, 90, "2026-11-10", "groceries"); entry("oct", .expense, 30, "2026-10-31", "groceries")
sums = DailySums(book, rate: 85, today: now)
let usual = sums.usual(calendarMonth, (1...6).map { calendarMonth.moved(-$0) })
same(usual.count, 31, "average covers the longer month")
near(usual[8], 0, "before anything was spent"); near(usual[30], (90 + 30) / 2, "the mean of two months")

// Budget, with the optional take-offs switched on
book.budget.savings = true; book.budget.debt = true
sums = DailySums(book, rate: 85, today: now)
var plan = sums.progress(calendarMonth)
near(plan.income, 3000, "income"); near(plan.savings, 400, "savings go to both savings wallets"); near(plan.debt, 200, "debt payment")
near(plan.other, 1350, "without a plan everything is other, except what is left out")
near(plan.left, 3000 - 400 - 200 - 1350, "left"); same(plan.daysLeft, 12, "today counts")
near(plan.perDay, 1050 / 12, "per day"); near(plan.projection, plan.left, "no plan, same result")
book.budget.sections = [
    .init(id: "f", name: "Bills", fixed: true, lines: [.init(category: "rent", amount: 1200), .init(category: "internet", amount: 60)]),
    .init(id: "v", name: "Living", lines: [.init(category: "groceries", amount: 400)]),
]
plan = DailySums(book, rate: 85, today: now).progress(calendarMonth)
near(plan.planned, 1660, "planned"); near(plan.fixed, 1200, "fixed"); near(plan.variable, 150, "variable"); near(plan.other, 0, "the 31st has not come")
near(plan.stillToPay, 60, "internet is not paid yet"); near(plan.left, 990, "left after bills to come")
near(plan.projection, 990 - 250, "if all the food money is used")
same(plan.sections[1].lines[0].left, 250, "left in a category")
book.budget.other = false; book.budget.savings = false; book.budget.debt = false
plan = DailySums(book, rate: 85, today: now).progress(calendarMonth)
near(plan.left, 3000 - 1350 - 60, "only the plan")
same(DailySums(book, rate: 85, today: day("2027-01-05")).progress(calendarMonth).daysLeft, 0, "a finished month")
same(DailySums(book, rate: 85, today: now).progress(calendarMonth.moved(1)).daysLeft, 31, "a month to come")
book.budget.order = [.projection]
same(book.budget.insights, [.projection, .daily, .breakdown], "every insight once")

// Removing a wallet leaves the others as they were
let before = DailySums(book, rate: 85, today: now).balances()
var smaller = book
for _ in 1...2 { smaller.remove(wallet: "pot", today: now, rates: Rates(rupees: 85)) }
let after = DailySums(smaller, rate: 85, today: now).balances()
near(after["bank"]!, before["bank"]!, "bank keeps its balance")
check(after["pot"] == nil && !smaller.entries.contains { $0.wallet == "pot" || $0.to == "pot" }, "nothing left of it")
smaller.remove(wallet: "bank", today: now, rates: Rates(rupees: 85))
near(DailySums(smaller, rate: 85, today: now).balances()["loan"]!, -300, "loan keeps its balance")

// Bills
var billed = DailyBook.fresh()
billed.put(DailyBook.Bill(id: "net", amount: 56.54, wallet: "bank", category: "internet", note: "Internet", repeats: .month, start: day("2026-10-31"), next: day("2026-10-31")))
billed.postBills(through: now)
same(billed.entries.map(\.date), [day("2026-10-31"), day("2026-11-30")], "both that came due")
same(billed.bills[0].next, day("2026-12-31"), "back to the 31st")
billed.postBills(through: now)
same(billed.entries.count, 2, "not twice")
billed.entries.removeAll()
billed.postBills(through: now)
same(billed.entries.count, 0, "a deleted one stays deleted")
check(billed.hasDueBills(day("2026-12-31")) && !billed.hasDueBills(now), "due only on the day")

// Coming up
var ahead = DailySums(billed, rate: 85, today: now).upcoming(days: 48)
same(ahead.map(\.entry.date), [day("2026-12-31"), day("2027-01-31")], "the next two")
billed.put(DailyBook.Entry(id: "trip", amount: 9, wallet: "bank", category: "travel", date: day("2027-01-02")))
ahead = DailySums(billed, rate: 85, today: now).upcoming(days: 48)
same(ahead.map { $0.bill == nil }, [false, true, false], "entries dated ahead sit between bills")

// Typing amounts
same(Typed.clean("12.505abc", point: "."), "12.50", "two decimals")
same(Typed.clean("12+-+3", point: "."), "12+3", "one sign at a time")
same(Typed.clean("+.5", point: "."), "0.5", "a leading point")
same(Typed.clean("-3", point: "."), "−3", "below zero")
same(Typed.value("12.50+3−1", point: "."), 14.5, "adds up")
same(Typed.value("1,5+1", point: ","), 2.5, "another decimal mark")
same(Typed.value("12+", point: "."), 12, "unfinished")
same(Typed.value("", point: "."), nil, "nothing"); same(Typed.value("−", point: "."), nil, "only a sign")
for amount in [0.0, 12, 12.5, -3.07, 1234567.89] { same(Typed.value(Typed.text(amount, point: "."), point: "."), amount, "typed \(amount)") }

// Showing another currency
var rupees = book
rupees.show(in: .inr, Rates(rupees: 85)); rupees.show(in: .inr, Rates(rupees: 85))
near(DailySums(rupees, rate: 85, today: now).book.budget.sections[0].lines[0].amount, 102000, "limits are converted once")
near(DailySums(rupees, rate: 85, today: now).worth(), 1430 * 85 + 8600, "net worth in rupees")
same(book.frequent(.expense).first?.id, "groceries", "used most")

// Words said to Siri
let words = DailyBook.fresh()
for (said, type, id) in [("weekly groceries", DailyBook.EntryKind.expense, "groceries"), ("Coffee with Sam", .expense, "coffee"), ("a parking ticket", .expense, "parking"), ("December salary", .income, "salary"), ("salary", .expense, words.usualCategory(.expense)), ("something", .expense, words.usualCategory(.expense)), ("bank fee", .expense, "fees")] {
    same(words.guess(said, type), id, "said \(said)")
}

// Going to the server and back
let packed = try JSONEncoder().encode(book)
same(try JSONDecoder().decode(DailyBook.self, from: packed), book, "the same book back")
check(!String(decoding: packed, as: UTF8.self).contains("null"), "no empty fields sent")

// Reading other apps' files
same(DailyImport.table("a;b\n1;2\n"), [["a", "b"], ["1", "2"]], "semicolons")
same(DailyImport.table("\u{FEFF}a,b\r\n\"x, \"\"y\"\"\",\"two\nlines\"\r\n"), [["a", "b"], ["x, \"y\"", "two\nlines"]], "quotes and Windows lines")
for (text, value) in [("$1,234.50", 1234.5), ("-1.234,50", -1234.5), ("(12.00)", -12), ("₹1,20,000", 120000), ("12,5", 12.5), ("1,234", 1234), ("1.234.567", 1234567), ("−5", -5), ("0.125", 0.125)] {
    same(DailyImport.amount(text), value, "amount \(text)")
}
same(DailyImport.amount("none"), nil, "no amount")
// The same cases as the website's tests/dailyImportFiles.test.js
for (text, value) in [
    ("42.50", 42.5), ("$1,234.50", 1234.5), ("-1.234,50", -1234.5), ("(12.00)", -12), ("₹1,20,000", 120000), ("1,20,000.50", 120000.5),
    ("12,34,567", 1234567), ("1.234.567", 1234567), ("1 234,50 kr", 1234.5), ("1'234.50", 1234.5), ("USD 5", 5), ("5 USD", 5), ("Rs.500", 500),
    ("12-", -12), ("−7", -7), (".5", 0.5), ("5.", 5), ("1,2", 1.2), ("1,234", 1234), ("+5", 5), ("0", 0), ("50%", 50),
] as [(String, Double)] { same(DailyImport.amount(text), value, "reads the amount \(text)") }
// Each of these used to become money: 1e12 was 112, 1.2.3 was 123 and a date was minus twenty million.
for text in ["1e12", "1E5", "1e400", "1.2.3", "12abc34", "0x10", "1/2", "2026-01-05", "1,234,56", "1.234.56", "1,2,3", "..", "", "abc", "Infinity", "NaN", "-", "1.2,3.4"] {
    same(DailyImport.amount(text), nil, "refuses \(text) as an amount")
}
// The website's later cases: both apps must read a file alike, or importing on both adds it twice.
for (text, value) in [
    ("500/-", 500), ("1,20,000/-", 120000), ("500,-", 500), ("12.50 (pending)", 12.5), ("(12.50)", -12.5), ("–12.50", -12.5), ("12.50-", -12.5),
    ("50,000.00 CR", 50000), ("1,200.00 DR", -1200), ("1,200.00Dr.", -1200), ("Rs. 1,200", 1200), ("Rs.500.50", 500.5),
    ("1 234,50 kr", 1234.5), ("12 345 678", 12345678), ("12 34 567", 1234567),
] as [(String, Double)] { same(DailyImport.amount(text), value, "reads the amount \(text)") }
same(DailyImport.amount("12.50 2"), nil, "two numbers are not one amount")
same(DailyImport.amount("1 2"), nil, "nor are 1 2")
same([DailyImport.bankSide("50,000.00 CR"), DailyImport.bankSide("1,200.00Dr."), DailyImport.bankSide("CR 5"), DailyImport.bankSide("12")], ["credit", "debit", "", ""], "CR and DR after the number")
do {
    let bank = try DailyImport("Date,Amount,Note\n2026-01-05,\"50,000.00 CR\",salary\n2026-01-06,\"1,200.00 DR\",power\n").into(.fresh())
    same(bank.book.entries.sorted { $0.date < $1.date }.map { "\($0.type) \($0.amount)" }, ["income 50000.0", "expense 1200.0"], "CR is money in and DR money out when there is no Type column")
    let only = try DailyImport("Date,Amount,Note\n2026-01-05,\"50,000.00 CR\",salary\n").into(.fresh())
    // Money out and money in in columns of their own, whichever comes first (tests/bankColumns.test.js in the website).
    for (heads, out, into) in [("Credit Amount,Debit Amount", ",20.50", "100.00,"), ("Paid out,Paid in", "20.50,0.00", ",100.00"), ("Withdrawal Amt.,Deposit Amt.", "-20.50,", "0,$100.00")] {
        let sides = try DailyImport("Date,Description,\(heads),Balance\n2026-03-01,Pay,\(into),900.00\n2026-03-02,Shop,\(out),879.50\n").into(.fresh())
        check(sides.book.entries.map { "\($0.type) \($0.amount) \($0.note)" } == ["income 100.0 Pay", "expense 20.5 Shop"] && sides.skipped.isEmpty, "a bank's \(heads) become one amount")
    }
    let both = try DailyImport("Date,Note,Debit,Credit\n2026-03-01,a,5,6\n2026-03-02,b,,\n2026-03-03,c,(4.00),\n").into(.fresh())
    check(both.book.entries.map(\.amount) == [4] && both.skipped.count == 2, "a line with both sides, or neither, is left out and said")
    check(try DailyImport("Date,Note,Credit Amount\n2026-03-01,a,5\n").columns[.amount] == nil && DailyImport("Date,Sum,Debit card,Credit card\n2026-03-01,-5,Visa Blue,\n").heads[2] == "Debit card", "one side alone, or a kind of card, is not taken for the amount")
    same(only.book.entries.map { "\($0.type)" }, ["income"], "a file of credits alone is income")
    let plain = try DailyImport("Date,Amount,Note\n2026-01-05,500/-,a\n2026-01-06,700,b\n").into(.fresh())
    same(plain.book.entries.map(\.amount).sorted(), [500, 700], "500/- is 500")
}
same(DailyImport.plainDigits("١٢٣٫٤٥ ३ ３"), "123.45 3 3", "digits of other scripts become plain ones")
same(DailyImport.amount("١٬٢٣٤٫٥٠"), 1234.5, "Arabic digits and marks")
same(DailyImport.amount("१२३.५०"), 123.5, "Devanagari digits")
same(DailyImport.amount("１２３"), 123, "full-width digits")
same(DailyImport.day("२०२६-०३-१५", dayFirst: false), day("2026-03-15"), "a date in Devanagari digits")
same(DailyImport.day("2026-12-20 14:05:00 +0000", dayFirst: false), day("2026-12-20"), "date with a time")
same(DailyImport.day("20/12/2026", dayFirst: true), day("2026-12-20"), "day first")
same(DailyImport.day("Dec 5, 2026", dayFirst: false), day("2026-12-05"), "a month in words")
same(DailyImport.day("13/13/2026", dayFirst: false), nil, "no such day")

let file = """
Date,Type,Amount,Category,Head category,Wallet,To wallet,Note
2026-12-01,Expense,-70.00,Electricity,Housing,Bank one,,Power
2026-12-02,Income,"2,410.50",Salary,Income,Bank two,,
2026-12-02,Transfer,-500,Savings,Savings,Bank one,Bank two,
2026-12-03,Expense,-5,Coffee,Food & drinks,Bank one,,Latte
2026-12-03,Expense,-5,Coffee,Food & drinks,Bank one,,Latte
2026-12-04,Expense,-9,Bowling,Entertainment,Bank one,,
bad,Expense,-9,Bowling,Entertainment,Bank one,,
"""
var reader = try DailyImport(file)
var made = reader.into(.fresh())
same(made.added, 6, "every good row, twins included")
same(made.skipped.map(\.row), [8], "the bad row is reported")
same(made.newWallets, ["Bank one", "Bank two"], "wallets made once")
same(made.newCategories, ["Bowling"], "known categories are reused")
let imported = DailySums(made.book, rate: 85, today: now)
near(imported.balances()[made.book.wallets[1].id]!, 2910.50, "salary and transfer arrive")
let again = reader.into(made.book)
check(again.added == 0 && again.known == 6 && again.book == made.book, "a second import adds nothing")

// Another app's groups and categories, the same file as the website's test.
do {
    let file = try DailyImport("""
    Date,Type,Amount,Category,Head category,Wallet
    2026-12-01,Expense,-9,Uber,Transportation,Bank
    2026-12-01,Expense,-8,Meals,Food & drinks,Bank
    2026-12-01,Expense,-7,Restaurant,Food & drinks,Bank
    2026-12-01,Expense,-6,Hair cut,Miscellaneous,Bank
    2026-12-01,Expense,-5,Parcels,Miscellaneous,Bank
    2026-12-01,Income,4,Prize,Miscellaneous,Bank
    2026-12-01,Expense,-3,Vet,Pets,Bank
    """)
    let start = DailyBook.fresh()
    var book = file.into(start).book
    func groupOf(_ name: String) -> String? { book.categories.first { $0.name == name }?.group }
    same(book.groups.dropFirst(start.groups.count).map(\.name), ["Pets"], "only a group that is really new is made")
    same([groupOf("Uber"), groupOf("Meals"), groupOf("Parcels"), groupOf("Prize")], ["transport", "food", "misc", "income"], "other names for the groups already here")
    same(file.into(start).newCategories, ["Uber", "Meals", "Parcels", "Prize", "Vet"], "Restaurant and Hair cut are already here")
    same(book.entries.map(\.category)[2...3].map { $0 }, ["restaurant", "haircut"], "filed under the ones already here")
    same(book.categories.first { $0.name == "Uber" }?.icon, "car.fill", "an icon from its name")
    let pets = book.groups.last!.color
    check(pets != "#6B7FA8" && book.groups.filter { $0.color == pets }.count == 1, "a new group has a colour of its own")
    let uber = book.categories.first { $0.name == "Uber" }!.id
    for i in book.entries.indices where book.entries[i].category == uber { book.entries[i].category = "taxi" }
    book.categories.removeAll { $0.id == uber }
    check(file.into(book).book == book, "importing again after a tidy-up changes nothing")
    let apart = try DailyImport("Date,Type,Amount,Category,Head category,Wallet\n2026-12-01,Income,4,Subscription,Income,Bank\n2026-12-01,Expense,-4,Gift,Lifestyle,Bank\n2026-12-01,Expense,-4,زكاة,Giving,Bank\n")
    same(apart.into(.fresh()).newCategories, ["Subscription", "Gift", "زكاة"], "names that only look alike stay apart")
    same([DailyIcons.lively("#7A868C"), DailyIcons.lively(nil), DailyIcons.lively("#DDA033")], ["#6B7FA8", "#6B7FA8", "#DDA033"], "no grey slices")
}

reader = try DailyImport("Date;Amount;Category;Account\n01/02/2026;-12,50;Groceries;Bank\n03/02/2026;100,00;Salary;Bank\n")
check(reader.dayUnsure, "asks which comes first")
reader.dayFirst = true
made = reader.into(.fresh())
same(made.book.entries.map(\.date), [day("2026-02-01"), day("2026-02-03")], "day first when told")
same(made.book.entries.map(\.type), [.expense, .income], "the sign decides")
check(!(try DailyImport("Date,Amount\n12/20/2026,1\n")).dayUnsure, "certain dates are not asked about")
do {
    // Junk amounts are left out, never guessed; the same file as the website's test.
    let junk = try DailyImport("Date,Amount,Note\n2026-01-05,1e12,a\n2026-01-06,1.2.3,b\n2026-01-07,9999999999999,c\n2026-01-08,,d\n2026-01-09,-7.25,e\n2026-01-10,1000000000000,f\n").into(.fresh())
    same(junk.skipped.map(\.row), [2, 3, 4, 5], "junk amounts are left out")
    same(Set(junk.skipped.map(\.reason)), Set(["Amount is empty. Write a plain number, like 42.50."] + ["1e12", "1.2.3", "9999999999999"].map { "Amount: \"\($0)\" is not an amount. Write a plain number, like 42.50." }), "and each says why")
    same(junk.added, 2, "the two real amounts are added")
    // A note too long to keep is counted, so the preview can say so.
    let long = String(repeating: "n", count: 230)
    let notes = try DailyImport("Date,Amount,Note\n2026-01-05,-5,\(long)\n2026-01-06,-6,short\n2026-01-07,-7,\(long)x\n").into(.fresh())
    same(notes.shortened, 2, "two notes will be shortened")
    same(notes.book.entries.map { DailyBook.noteLength($0.note) }.max(), 200, "and none is kept longer than 200")
    same(junk.shortened, 0, "none when all fit")
}

made = try DailyImport("Date,Type,Amount,Account\n2026-01-01,Transfer,-50,A\n2026-01-01,Transfer,50,B\n2026-01-02,Transfer,-9,A\n").into(.fresh())
same(made.added, 1, "two halves make one transfer"); same(made.skipped.count, 1, "half a transfer is reported")
near(DailySums(made.book, rate: 85, today: now).balances()[made.book.wallets.first { $0.name == "B" }!.id]!, 50, "it arrives")
check((try? DailyImport("just words")) == nil, "not a table")

// A file that describes its wallets, put in the place of an earlier import
do {
    var mine = try DailyImport("Date,Amount,Note\n2026-01-05,-7,Old\n2026-01-06,0,Lost\n").into(.fresh()).book
    mine.entries.append(DailyBook.Entry(id: "typed", type: .expense, amount: 3, wallet: mine.wallets[0].id, category: "groceries", date: day("2026-01-07")))
    var full = try DailyImport("""
    Date,Type,Amount,Currency,Wallet,To wallet,Note,Wallet kind,In net worth,Archived
    ,Wallet,100,USD,Bank,,,spending,yes,no
    ,Wallet,,USD,Nest,,,savings,no,yes
    2026-01-05,Expense,-7,USD,Bank,,Old,,,
    2026-01-06,Transfer,-20,USD,Bank,Nest,Lost,,,
    """)
    same(full.into(mine).book.entries.count, 5, "without the switch everything stays")
    full.replace = true
    let made = full.into(mine)
    same([made.added, made.removed, made.setUp.count, made.skipped.count], [2, 2, 2, 0], "the old import goes, the typed entry stays")
    check(made.book.entries.contains { $0.id == "typed" }, "typed entries stay")
    let nest = made.book.wallets.first { $0.name == "Nest" }!, bank = made.book.wallets.first { $0.name == "Bank" }!
    check(nest.kind == .savings && !nest.inNetWorth && nest.archived && bank.inNetWorth && !bank.archived, "the wallet's own settings")
    let now = DailySums(made.book, rate: 85, today: day("2026-02-01")).balances()
    near(now[bank.id]!, 73, "opening less spending"); near(now[nest.id]!, 20, "the transfer arrives")
    let twice = full.into(made.book)
    check(twice.added == 0 && twice.removed == 0 && twice.book == made.book, "again changes nothing")
    let looks = try DailyImport("Type,Amount,Wallet,Colour,Icon\nWallet,0,Zeta,#ff7178,gift.fill\nWallet,0,Alpha,#3CCDDF,building.columns.fill\nWallet,0,Odd,red,rocket.fill\n").into(.fresh()).book.wallets
    same(looks.suffix(3).map(\.name), ["Zeta", "Alpha", "Odd"], "wallets keep the file's order")
    same(looks.suffix(3).map(\.color), ["#FF7178", "#3CCDDF", "#3D7A9A"], "a colour comes over, an odd one does not")
    same(looks.suffix(3).map(\.icon), ["gift.fill", "building.columns.fill", "creditcard.fill"], "an icon comes over, an unknown one does not")
}

// Earlier imports, each taken out on its own
do {
    var bank = try DailyImport("Date,Amount,Wallet,Category,Note\n2026-01-05,-7,Card A,Snacks,one\n2026-01-06,-8,Card A,Snacks,two\n")
    bank.name = "bank.csv"
    var other = try DailyImport("Date,Amount,Wallet,Note\n2026-02-01,-3,Card B,three\n")
    other.name = "other.csv"
    var book = other.into(bank.into(.fresh()).book).book
    var typed = book.entries[0]; typed.id = "typed"; typed.note = "typed"; typed.imp = nil
    book.entries.append(typed)
    let list = DailyImport.earlier(book)
    same(list.map(\.name), ["other.csv", "bank.csv"], "newest first")
    same(list.map(\.left), [1, 2], "how many each left")
    let out = DailyImport.remove(list[1].id, from: book)
    same(out.removed, 2, "only that import goes")
    same(out.book.entries.map(\.note).sorted(), ["three", "typed"], "typed and other imports stay")
    check(out.book.wallets.contains { $0.name == "Card A" }, "a wallet still in use stays")
    let both = DailyImport.remove(DailyImport.earlier(out.book)[0].id, from: out.book).book
    check(!both.wallets.contains { $0.name == "Card B" }, "a wallet only that import used goes")
    var old = try DailyImport("Date,Amount,Note\n2026-01-05,-7,Old\n").into(.fresh()).book
    old.entries = old.entries.map { var x = $0; x.imp = nil; return x }
    old.imports = nil
    same(DailyImport.earlier(old).map(\.id), [DailyImport.before], "older imports under one name")
    same(DailyImport.remove(DailyImport.before, from: old).book.entries.count, 0, "and they can go too")
    let json = try JSONEncoder().encode(both)
    same(try JSONDecoder().decode(DailyBook.self, from: json), both, "labels survive a save")
}

// Out again
let whole = Period(start: day("2026-01-01"), end: day("2026-12-31"))
book.entries[2].note = "=HYPERLINK(\"x\")"
let out = DailySums(book, rate: 85, today: now).csv(whole)
check(out.contains("\"'=HYPERLINK(\"\"x\"\")\""), "a note cannot run as a formula")
same(try DailyImport(out).into(.fresh()).added, book.entries.count, "its own file comes back whole")

// Whole years, and what goes to the shared ledger
do {
    var pay = DailyBook.fresh()
    pay.put(DailyBook.Wallet(id: "us", name: "Bank")); pay.put(DailyBook.Wallet(id: "in", name: "India", currency: .inr))
    // Every second Friday from January 2025, the way a salary comes.
    for place in 0..<60 { pay.entries.append(.init(id: "p\(place)", type: .income, amount: 2600, wallet: "us", category: "salary", date: day("2025-01-03").adding(days: place * 14))) }
    pay.entries.append(.init(id: "r", type: .expense, amount: 8500, wallet: "in", category: "rent", date: day("2026-03-05")))
    let sums = DailySums(pay, rate: 85, today: day("2026-12-20"))
    let salary = sums.year(2026, .income, only: "salary"), dates = pay.entries.filter { $0.type == .income && $0.date.year == 2026 && $0.date <= day("2026-12-20") }
    same(salary.count, dates.count, "pay days in the year"); near(salary.total, Double(dates.count) * 2600, "a year of salary")
    for month in 1...12 { near(salary.months[month - 1], Double(dates.filter { $0.date.month == month }.count) * 2600, "salary in month \(month)") }
    near(salary.totalBefore, 26 * 2600, "all of the year before"); near(salary.beforeByNow, 26 * 2600, "the last pay day was on December 19")
    near(DailySums(pay, rate: 85, today: day("2026-12-10")).year(2026, .income).beforeByNow, 25 * 2600, "compares up to the same day")
    near(sums.year(2025, .income).beforeByNow, 0, "nothing before the first year"); near(sums.year(2026, .expense).total, 100, "rupees count in dollars")
    same(sums.years, [2026, 2025], "years with entries"); near(sums.year(2026, .income, only: "bonus").total, 0, "nothing in another category")
    same(sums.sendLines(.income, in: "US", year: 2026, month: 12), [.init(category: "salary", name: "Salary", group: "income", amount: 2600 * Double(dates.filter { $0.date.month == 12 }.count))], "December salary to send")
    near(sums.sendLines(.expense, in: "IN", year: 2026, month: nil)[0].amount, 8500, "rupees are sent as rupees"); same(sums.sendLines(.expense, in: "US", year: 2026, month: nil), [], "never converted")
    near(DailySums(pay, rate: 85, today: day("2028-02-29")).year(2028, .income).beforeByNow, 5 * 2600, "a leap day has a day to compare with")
}

// The widget's quick buttons
do {
    var quick = DailyBook.fresh(); quick.put(DailyBook.Wallet(id: "w", name: "w"))
    for (id, times) in [("groceries", 5), ("fuel", 3), ("coffee", 3), ("rent", 1), ("restaurant", 2)] {
        for i in 0..<times { quick.entries.append(DailyBook.Entry(id: "\(id)\(i)", amount: 1, wallet: "w", category: id, date: day("2026-12-01"))) }
    }
    quick.entries.append(DailyBook.Entry(id: "old", amount: 1, wallet: "w", category: "phone", date: day("2026-01-01")))
    same(quick.frequent(since: day("2026-11-01")).map(\.id), ["groceries", "coffee", "fuel", "restaurant"], "most used first, four at most")
    same(DailyBook.fresh().frequent(since: day("2026-01-01")).count, 0, "none before anything is spent")
}

// A big book stays quick
var big = DailyBook.fresh(); big.put(DailyBook.Wallet(id: "w", name: "w"))
big.entries = (0..<8000).map { DailyBook.Entry(id: "e\($0)", amount: 5, wallet: "w", category: "groceries", date: day("2017-01-01").adding(days: $0 / 2)) }
let clock = Date()
let heavy = DailySums(big, rate: 85, today: now)
_ = heavy.balances(); _ = heavy.progress(calendarMonth); _ = heavy.usual(calendarMonth, (1...6).map { calendarMonth.moved(-$0) }); _ = heavy.slices(big.entries, .expense)
check(Date().timeIntervalSince(clock) < 1.5, "ten years of entries took \(Date().timeIntervalSince(clock))s unoptimised")

// A Daily export with its wallets comes back the same
do {
    var start = try DailyImport("Type,Amount,Currency,Wallet,Wallet kind,In net worth,Colour,Icon,Country\nWallet,100,USD,Zeta,spending,yes,#FF7178,gift.fill,US\nWallet,5000,INR,Alpha,savings,no,#3CCDDF,building.columns.fill,IN\n").into(.fresh()).book
    let zeta = start.wallets.first { $0.name == "Zeta" }!, alpha = start.wallets.first { $0.name == "Alpha" }!
    start.entries.append(DailyBook.Entry(id: "t1", type: .transfer, amount: 10, wallet: zeta.id, to: alpha.id, toAmount: 850, category: "savings", note: "=send home", date: day("2026-03-01")))
    start.entries.append(DailyBook.Entry(id: "t2", type: .expense, amount: 4.5, wallet: zeta.id, category: "other", note: "-tea", date: day("2026-03-02")))
    let sums = DailySums(start, rate: 85, today: day("2026-03-10"))
    let text = sums.csv(Period(start: day("2026-01-01"), end: day("2026-12-31")), wallets: start.wallets)
    check(text.contains("'=send home") && text.contains("'-tea"), "notes cannot run as formulas")
    let back = try DailyImport(text).into(.fresh()).book
    func looks(_ b: DailyBook) -> [String] { b.wallets.filter { ["Zeta", "Alpha"].contains($0.name) }.map { "\($0.name) \($0.kind) \($0.inNetWorth) \($0.color) \($0.icon) \($0.country ?? "") \($0.opening) \($0.currency)" } }
    same(looks(back), looks(start), "wallets come back the same")
    let moved = back.entries.first { $0.type == .transfer }
    same([moved?.amount ?? 0, moved?.toAmount ?? 0], [10, 850], "a transfer between currencies keeps both amounts")
    same(sums.csv(Period(start: day("2026-01-01"), end: day("2026-12-31")), keep: { $0.type == .expense }).components(separatedBy: "\r\n").count, 3, "only the kinds chosen")
}

// Every file Barakah exports from Daily comes back with nothing lost or changed. The made-up files are the
// website's own (tests/fixtures), so both apps are held to the same words, figures and columns.
do {
    let folder = URL(fileURLWithPath: "../barakah-web/tests/fixtures", isDirectory: true)
    func fixture(_ name: String) throws -> Data { try Data(contentsOf: folder.appendingPathComponent(name)) }
    var mine = try JSONDecoder().decode(DailyBook.self, from: fixture("daily-book.json"))
    // With any category that books have come to start with since it was written down.
    mine.categories += DailyBook.fresh().categories.filter { mine.category($0.id) == nil }
    let shared = String(decoding: try fixture("daily-export.csv"), as: UTF8.self)
    let now = day("2026-12-21"), year = Period(start: day("2026-01-05"), end: day("2026-12-31"))
    var rates = Rates(["INR": 85, "KWD": 0.3, "JPY": 150])
    func bring(_ text: String, _ book: DailyBook = .fresh(), replace: Bool = false) throws -> DailyImport.Result {
        var file = try DailyImport(text)
        (file.name, file.replace) = ("made-up.csv", replace)
        return file.into(book, today: now, rates: rates)
    }
    func write(_ book: DailyBook, _ period: Period) -> String { DailySums(book, rates: rates, today: now).csv(period, wallets: book.wallets) }
    func balances(_ book: DailyBook) -> [Double] { let all = DailySums(book, rates: rates, today: now).balances(); return book.wallets.map { ((all[$0.id] ?? 0) * 1000).rounded() / 1000 } }
    /// A book without its ids: what a person would see. The second of two wallets with one name is numbered.
    func seen(_ book: DailyBook) -> [String] {
        func wallet(_ id: String?) -> String { id == "us3" ? "Cash (2) USD" : book.wallet(id).map { "\($0.name) \($0.currency.rawValue)" } ?? "" }
        func category(_ id: String) -> String { "\(book.category(id)?.name ?? "") in \(book.group(of: id)?.name ?? "")" }
        return book.wallets.map { w in var w = w; let name = wallet(w.id); w.id = ""; w.name = name; return "\(w)" }
            + book.groups.map { "\($0.name) \($0.type) \($0.color)" }.sorted() + book.categories.map { "\(category($0.id)) \($0.icon) \($0.removed == true)" }.sorted()
            + book.entries.map { "\($0.date) \($0.type) \($0.amount) \(wallet($0.wallet)) \(wallet($0.to)) \($0.toAmount ?? 0) \(category($0.category)) \($0.note.debugDescription) \($0.off == true) \($0.now == true)" }
    }
    check("\u{FEFF}" + write(mine, year) == shared, "the iPhone writes the same file as the website, letter for letter")
    let back = try bring(shared)
    same([back.added, back.known, back.skipped.count, back.shortened], [mine.entries.count, 0, 0, 0], "every transaction comes back")
    same(seen(back.book), seen(mine), "wallets, looks, groups, hidden categories, notes and both amounts come back the same")
    same(balances(back.book), balances(mine), "to the cent")
    check("\u{FEFF}" + write(back.book, year) == shared, "and out once more it is the same file")
    let twice = try bring(shared, back.book), home = try bring(shared, mine)
    check(twice.added == 0 && twice.known == mine.entries.count && twice.setUp.isEmpty && twice.book == back.book, "a second import adds nothing")
    check(home.added == 0 && home.known == mine.entries.count && home.book == mine, "nor does it in the book it came from")
    let wide = Data([0xFF, 0xFE]) + shared.replacingOccurrences(of: "\u{FEFF}", with: "").data(using: .utf16LittleEndian)!
    same(seen(try bring(DailyImport.text(wide)).book), seen(mine), "as Excel's Unicode text too")
    same(try DailyImport.text(Data("Date,Amount\n2026-01-01,-5\n".utf16.flatMap { [UInt8($0 & 255), UInt8($0 >> 8)] })), "Date,Amount\n2026-01-01,-5\n", "UTF-16 without its mark")
    // Saved again by a spreadsheet that uses semicolons, comma decimals and its own dates.
    func quote(_ text: String) -> String { text.unicodeScalars.contains { ";\"\n\t".unicodeScalars.contains($0) } ? "\"" + text.replacingOccurrences(of: "\"", with: "\"\"") + "\"" : text }
    let euro = DailyImport.table(shared).enumerated().map { place, row in
        row.enumerated().map { at, cell in
            var cell = cell
            if place > 0, at == 0, let on = Day(cell) { cell = String(format: "%02d.%02d.%04d", on.day, on.month, on.year) }
            if place > 0, [2, 8, 19, 20].contains(at), cell.contains(".") { while cell.hasSuffix("0") { cell.removeLast() }; cell = (cell.hasSuffix(".") ? String(cell.dropLast()) : cell).replacingOccurrences(of: ".", with: ",") }
            return quote(cell)
        }.joined(separator: ";")
    }.joined(separator: "\r\n")
    same(seen(try bring(euro).book), seen(mine), "a spreadsheet's own copy comes back the same")
    same(seen(try bring("sep=;\r\n" + euro).book), seen(mine), "with Excel's sep line")
    let turned = DailyImport.table(shared).map { $0.reversed().map { "\"" + $0.replacingOccurrences(of: "\"", with: "\"\"") + "\"" }.joined(separator: ",") }.joined(separator: "\n")
    same(seen(try bring(turned).book), seen(mine), "columns in another order")

    // One month of a longer book.
    var bank = DailyBook.fresh()
    bank.wallets = [DailyBook.Wallet(id: "a", name: "Bank", opening: 1000)]
    bank.entries = [.init(id: "x", amount: 900, wallet: "a", category: "groceries", date: day("2026-11-01")), .init(id: "y", amount: 10, wallet: "a", category: "groceries", date: day("2026-12-05"))]
    let december = write(bank, Period(start: day("2026-12-01"), end: day("2026-12-31"))), all = write(bank, Period(start: day("2026-11-01"), end: day("2026-12-31")))
    let month = try bring(december), longer = try bring(all, month.book)
    same(balances(month.book), [90], "one month brings the balance there is")
    same(balances(longer.book) + [longer.book.wallets[0].opening], [90, 1000], "and a longer file later still does")
    same(balances(DailyImport.remove(longer.book.imports!.last!.id, from: longer.book).book), [90], "taking it out puts the start back")
    let instead = try bring(all, month.book, replace: true)
    same([instead.added, instead.removed], [1, 0], "in place of an earlier import"); same(balances(instead.book), [90], "with the right balance")
    let saved = try JSONDecoder().decode(DailyBook.self, from: JSONEncoder().encode(longer.book))
    check(saved == longer.book, "what an import made survives a save")

    // Transfers and wallets of one name.
    var two = DailyBook.fresh()
    two.wallets = [.init(id: "u", name: "Cash"), .init(id: "r", name: "Cash", currency: .inr), .init(id: "b", name: "Bank")]
    func lands(_ line: String) throws -> String { let e = try bring("Date,Type,Amount,Currency,Wallet,To wallet,To amount,To currency\n\(line)\n", two).book.entries[0]; return "\(e.wallet) \(e.to ?? "") \(e.toAmount ?? 0)" }
    same(try lands("2026-12-01,Transfer,10,USD,Bank,Cash,850,INR"), "b r 850.0", "To currency tells two wallets apart")
    same(try lands("2026-12-01,Transfer,10,USD,Bank,Cash,850,"), "b r 850.0", "so does what arrived")
    same(try lands("2026-12-01,Transfer,10,USD,Bank,Cash,,"), "b u 0.0", "otherwise the same currency")
    same(try lands("2026-12-01,Transfer,10,USD,Bank,Cash,,INR"), "b r 850.0", "100 dollars are never 100 rupees")
    rates.months = ["2025-03": ["INR": 80]]
    same(try lands("2025-03-01,Transfer,100,USD,Bank,Cash,,INR"), "b r 8000.0", "at the rate of its own month")
    let kept = try bring("Date,Type,Amount,Currency,Wallet,Category,Category group,Wallet kind\n,Wallet,5,USD,Bank,,,savings\n2026-12-01,Expense,-2,USD,Bank,Bowling,Odd things,\n", two)
    check(kept.book.wallets == two.wallets && kept.setUp.isEmpty, "a wallet already here is never changed")
    var out = DailyImport.remove(kept.book.imports![0].id, from: kept.book).book
    out.imports = two.imports
    check(out == two, "taking an import out leaves the book as it was, groups too")

    // Entries the file has, left out of its rows, are never taken out.
    var had = two
    had.entries = [.init(id: "iaaa-1", amount: 10, wallet: "b", category: "rent", note: "Rent", date: day("2026-12-01")), .init(id: "iccc-1", amount: 9, wallet: "b", category: "rent", note: "Old", date: day("2026-12-01"))]
    var bread = try DailyImport("Date,Type,Amount,Currency,Wallet,Note\n2026-12-02,Expense,-3,USD,Bank,Bread\n")
    bread.replace = true
    same(bread.into(had, today: now, rates: rates, keep: ["iaaa-1"]).book.entries.map(\.note), ["Rent", "Bread"], "only what the file does not have goes")

    for text in ["=1+1", "+ tip", "-tea", "@x", "'=x", "''-x", "＝wide", "\tx", "\r\nx"] { check(DailyImport.guarded(text) == "'" + text && DailyImport.unguarded("'" + text) == text, "\(text.debugDescription) is safe and comes back") }
    for text in ["-5", "-5.25", "'quote", "tea", ""] { check(DailyImport.guarded(text) == text && DailyImport.unguarded(text) == text, "\(text.debugDescription) needs nothing") }
    same([DailyImport.amount("12,500"), DailyImport.amount("12,500", decimal: ","), DailyImport.amount("1.234", decimal: ","), DailyImport.amount("1.234")], [12500, 12.5, 1234, 1.234], "decimals as the rest of the file writes them")
    same(["46096", "46096.5", "15-Mar-26", "15-Mar-2026", "15 Mar 2026"].map { DailyImport.day($0, dayFirst: false) }, Array(repeating: day("2026-03-15"), count: 5), "Excel's own dates")
    let kinds = try bring("Date,Type,Amount,Category\n2026-12-01,Expense,3,Cashback\n2026-12-01,Expense,4,Refund\n2026-12-01,Income,5,Other\n2026-12-01,Income,6,Refund\n").book
    same(kinds.entries.map { kinds.group(of: $0.category)!.type }, [.expense, .expense, .income, .income], "an expense goes in an expense category")
    same(["Business", "Cable TV", "Shared expenses", "Workout", "Rental car", "Bus", "Movies", "Haircuts", "Rent"].map(DailyImport.icon), ["briefcase.fill", "tv.fill", "tag.fill", "dumbbell.fill", "car.fill", "tram.fill", "popcorn.fill", "scissors", "house.fill"], "icons by whole words")
    for (one, many) in [("Movie", "Movies"), ("Tax", "Taxes"), ("Bus", "Buses"), ("Utility", "Utilities")] { same(DailyImport.key(many), DailyImport.key(one), "\(many) is \(one)") }

    let wrong = try bring("Date,Type,Amount,Currency,Wallet,To wallet,To amount\n31/31/2026,Expense,1,USD,A,,\n\n2026-01-01,Expense,1e5,USD,A,,\n2026-01-01,Expense,,USD,A,,\n2026-01-01,Expense,1,XYZ,A,,\n2026-01-01,Transfer,1,USD,A,,\n2026-01-01,Transfer,1,USD,A,B,abc\n,Wallet,1,USD,,,\n2026-01-01,Expense,1,USD,A,,\n").skipped
    same(wrong.map(\.row), [2, 4, 5, 6, 7, 8, 9], "rows as a spreadsheet numbers them")
    same(wrong.map(\.reason), [
        "Date: \"31/31/2026\" is not a day Barakah can read. Write it like 2026-03-15.", "Amount: \"1e5\" is not an amount. Write a plain number, like 42.50.", "Amount is empty. Write a plain number, like 42.50.",
        "Currency: \"XYZ\" is not one Barakah knows. Use three letters, like USD or INR.", "To wallet is empty, and no other row shows where this transfer arrived. Name the wallet it went to.",
        "To amount: \"abc\" is not an amount. Write a plain number, like 42.50, or leave it empty.", "Wallet is empty. Give this wallet a name.",
    ], "each says its column and how to fix it")
    func problem(_ work: () throws -> Void) -> String { do { try work(); return "" } catch { return error.localizedDescription } }
    check(problem { _ = try DailyImport.text(Data("%PDF-1.7".utf8)) }.contains("reading and printing only"), "a PDF is refused, and why")
    check(problem { _ = try DailyImport.text(Data([0x89, 0x50, 0x4E, 0x47])) }.contains("photo"), "a photo too")
    check(problem { _ = try DailyImport.text(Data([0xD0, 0xCF, 0x11, 0xE0])) }.contains("locked or very old Excel"), "a locked Excel file too")
    check(problem { _ = try DailyImport("{\"ledger\":{},\"daily\":1}") }.contains("backup"), "a backup")
    check(problem { _ = try DailyImport("\u{FEFF}# Summary\nMetric,Value\nIncome,5\n") }.contains("whole year"), "a year's CSV")
    var most = two
    most.entries = (0..<DailyImport.most.entries).map { .init(id: "e\($0)", amount: 1, wallet: "b", category: "rent", date: day("2026-01-01")) }
    same(try bring("Date,Amount,Note\n2026-12-01,-1,one more\n", most).full, "Daily holds up to 20,000 transactions, and this would make 20,001. Export a shorter time, or take rows out of the file.", "more than Daily can hold")

    let example = try bring(DailyImport.sample)
    same([example.added, example.skipped.count, example.newCategories.count], [6, 0, 0], "the sample imports as it is"); same(balances(example.book).suffix(3), [3309.5, 750, 8300], "with the balances it says")
    check(DailyImport.sample == String(decoding: try fixture("daily-sample.csv"), as: UTF8.self), "the same sample as the website's")
    same(DailyImport.guide.map { [$0.name, $0.need, $0.words, $0.example, $0.icon, $0.color] }, try JSONDecoder().decode([[String]].self, from: fixture("daily-columns.json")), "every column explained in the website's words")
    same(DailyImport.guide.map(\.name).sorted(), DailyImport.columnNames.sorted(), "and none left out")
}

// Each ended month at its own rate, balances at today's
do {
    var book = DailyBook.fresh()
    book.wallets.append(DailyBook.Wallet(id: "in", name: "SBI", currency: .inr, opening: 9000))
    for (id, date) in [("old", "2025-03-10"), ("new", "2026-12-05")] {
        book.entries.append(DailyBook.Entry(id: id, type: .expense, amount: 8000, wallet: "in", category: book.settings.expenseCategory, date: day(date)))
    }
    var rates = Rates(["INR": 100]); rates.months = ["2025-03": ["INR": 80]]
    let sums = DailySums(book, rates: rates, today: day("2026-12-21"))
    func spent(_ a: String, _ b: String) -> Double { sums.entries(in: Period(start: day(a), end: day(b))).reduce(0) { $0 + sums.worth($1) } }
    near(spent("2025-03-01", "2025-03-31"), 100, "an ended month at its own rate")
    near(spent("2026-12-01", "2026-12-31"), 80, "this month at today's rate")
    near(sums.worth(), -70, "net worth at today's rate")
    // A year whose rate is set in Family uses it for totals, and moves no balance.
    book.wallets.append(DailyBook.Wallet(id: "us", name: "Bank", currency: .usd, opening: 100))
    book.entries.append(DailyBook.Entry(id: "sent", type: .transfer, amount: 10, wallet: "us", to: "in", category: "", date: day("2025-03-12")))
    let before = DailySums(book, rates: rates, today: day("2026-12-21"))
    rates.years = [2025: ["INR": 50]]
    let fixed = DailySums(book, rates: rates, today: day("2026-12-21"))
    near(fixed.worth(book.entries[0]), 160, "a year at the rate set for it in Family")
    near(fixed.worth(book.entries[1]), 80, "this year still at today's rate")
    same(fixed.balances(), before.balances(), "a year's rate moves no balance")
    near(fixed.worth(), before.worth(), "or net worth")
}

// The Barakah admin
do {
    let base = URL(string: "https://example.test/")!
    func cookie(_ name: String) -> HTTPCookie { HTTPCookie(properties: [.name: name, .value: "v", .domain: "example.test", .path: "/"])! }
    let jar = [cookie("fl_session"), cookie(AppOwnerRules.cookieName)]
    same(AppOwnerRules.cookies(jar, for: "api/ledger").map(\.name), ["fl_session"], "the console's sign-in never goes to household calls")
    same(AppOwnerRules.cookies(jar, for: "api/console/households").map(\.name), ["fl_session", "fl_app"], "it goes to the console")
    same(AppOwnerRules.cookies(jar, for: "api/consoleX").map(\.name), ["fl_session"], "only to the console's own paths")
    same(AppOwnerRules.isConsole(cookie("fl_app")), true, "the console's cookie is known by name")
    // Signing out keeps only the known-device mark.
    let all = [cookie("fl_session"), cookie("__Host-fl_session"), cookie("fl_app"), cookie("fl_device"), cookie("__Host-fl_device"), cookie("fl_device2"), cookie("fl_csrf")]
    same(AppOwnerRules.keptAtSignOut(all).map(\.name), ["fl_device", "__Host-fl_device"], "sign-out keeps the known-device cookie and nothing else")
    same(AppOwnerRules.keptAtSignOut([cookie("fl_session")]).isEmpty, true, "a sign-in is never kept")
    same(AppOwnerRules.isDevice(cookie("xfl_device")), false, "only the exact name counts")
    // The console has a known-device mark of its own. It is not the console's sign-in, and only the console gets it.
    let marks = [cookie("fl_session"), cookie("fl_device"), cookie("fl_app"), cookie("fl_app_device"), cookie("__Host-fl_app"), cookie("__Host-fl_app_device")]
    same(AppOwnerRules.cookies(marks, for: "api/ledger").map(\.name), ["fl_session", "fl_device"], "neither the console's sign-in nor its mark goes to household calls")
    same(AppOwnerRules.cookies(marks, for: "api/auth/login").map(\.name), ["fl_session", "fl_device"], "nor to the household sign-in")
    same(AppOwnerRules.cookies(marks, for: "api/console/login").map(\.name), marks.map(\.name), "the console gets both")
    same(marks.filter(AppOwnerRules.isConsole).map(\.name), ["fl_app", "__Host-fl_app"], "the mark is not taken for the sign-in that stays in memory, so it is stored")
    same(AppOwnerRules.keptAtSignOut(marks).map(\.name), ["fl_device", "fl_app_device", "__Host-fl_app_device"], "a household sign-out keeps both marks and no sign-in")
    same(AppOwnerRules.isConsoleDevice(cookie("fl_app_device2")), false, "only the exact name of the mark counts")
    // The console's code field takes a recovery code too.
    same(AppOwnerRules.consoleCode(" 123 456 "), "123456", "an authenticator code loses its spaces")
    same(AppOwnerRules.consoleCode("AB12C-9F00E"), "ab12c-9f00e", "a recovery code keeps its dash and goes to small letters")
    same(AppOwnerRules.consoleCode("ab12c–9f00e😀"), "ab12c9f00e", "anything else is dropped")
    same(AppOwnerRules.consoleCodeReady("12345"), false, "five digits are not a code")
    same(AppOwnerRules.consoleCodeReady("123456"), true, "six digits are")
    same(AppOwnerRules.consoleCodeReady("1234567"), false, "seven digits are not")
    same(AppOwnerRules.consoleCodeReady("ab12c-9f0"), false, "a recovery code cut short is not ready")
    same(AppOwnerRules.consoleCodeReady("ab12c-9f00e"), true, "a whole recovery code is")
    same(AppOwnerRules.consoleCodeReady("ab12c9f00e"), true, "with or without its dash")
    same(AppOwnerRules.consoleCodeReady("12345-67890"), true, "a recovery code of digits alone")
    _ = base
    same(AppOwnerRules.paused(status: 423, message: "This household is paused. Ask the Barakah admin."), "This household is paused. Ask the Barakah admin.", "423 is a pause, with the server's words")
    same(AppOwnerRules.paused(status: 423, message: nil), "This household is paused. Ask the Barakah admin.", "a pause without words")
    same(AppOwnerRules.paused(status: 401, message: "Sign in required"), nil, "401 is not a pause")
    same(AppOwnerRules.paused(status: 403, message: "x"), nil, "403 is not a pause")
    same(AppOwnerRules.pausedTitle("Your account is paused."), "Your account is paused", "one person paused")
    same(AppOwnerRules.pausedTitle("This household is paused. Ask the Barakah admin."), "This household is paused", "the household paused")
    let now = Date(timeIntervalSince1970: 1_000_000)
    same(AppOwnerRules.left(until: now.addingTimeInterval(899), now: now), "14:59", "time left in a console sign-in")
    same(AppOwnerRules.left(until: now.addingTimeInterval(-5), now: now), "0:00", "never below nothing")
    same(AppOwnerRules.lengths(edit: false).map(\.hours), [24, 1, 168, 720, 0], "looking: a day first, and until turned off last")
    same(AppOwnerRules.lengths(edit: true).map(\.hours), [1, 24, 168], "changing: an hour first, and never without an end")
    same(AppOwnerRules.canWords(daily: true, can: "edit"), "can look at and change your Daily", "what an access allows, in words")
    same(AppOwnerRules.canWords(daily: false, can: "totals"), "can see your yearly totals", "an older access to totals")
    same(AppOwnerRules.endWords(nil), "Until you turn it off.", "an access without an end")
    same(AppOwnerRules.bytes(13_517), "13.2 KB", "storage in words")
}

// "Add now" or "Schedule", as in Buddy, and the Investing wallet.
do {
    let today = Day(2026, 12, 21)
    var b = DailyBook.fresh()
    for (id, kind, opening) in [("card", DailyBook.Kind.spending, 1000.0), ("nest", .savings, 0), ("fund", .investing, 0)] {
        b.put(DailyBook.Wallet(id: id, name: id, kind: kind, currency: .usd, opening: opening))
    }
    b.put(DailyBook.Entry(id: "past", type: .expense, amount: 100, wallet: "card", category: "groceries", note: "past", date: Day(2026, 12, 1)))
    var added = DailyBook.Entry(id: "now", type: .expense, amount: 40, wallet: "card", category: "groceries", note: "now", date: Day(2027, 1, 5))
    added.now = true
    b.put(added)
    b.put(DailyBook.Entry(id: "later", type: .expense, amount: 7, wallet: "card", category: "groceries", note: "later", date: Day(2027, 1, 6)))
    let s = DailySums(b, rate: 85, today: today)
    near(s.balances()["card"] ?? 0, 860, "a later date added now is in the wallet; a scheduled one waits")
    same(s.upcoming(days: 30).map(\.entry.id), ["later"], "only the scheduled one is coming up")
    near(DailySums(b, rate: 85, today: Day(2027, 1, 6)).balances()["card"] ?? 0, 853, "the scheduled one counts on its day")

    let file = try DailyImport("Date;Type;Amount;Currency;Wallet;Note;Scheduled\n2026-12-01;Expense;-10;USD;Card;old;\n2027-01-05;Expense;-40;USD;Card;added now;\n2027-01-06;Expense;-7;USD;Card;planned;yes\n")
    let imported = file.into(.fresh(), today: today).book
    func mark(_ note: String) -> Bool? { imported.entries.first { $0.note == note }?.now }
    same([mark("old"), mark("added now"), mark("planned")], [nil, true, nil], "Buddy's Scheduled column")
    let plain = try DailyImport("Date,Amount,Wallet,Note\n2027-01-05,-40,Card,later\n").into(.fresh(), today: today).book
    same(plain.entries.first?.now, nil, "without the column a later date waits")

    var moves = b
    moves.put(DailyBook.Entry(id: "invested", type: .transfer, amount: 300, wallet: "card", to: "fund", category: "invest", note: "", date: Day(2026, 12, 10)))
    moves.put(DailyBook.Entry(id: "over", type: .transfer, amount: 50, wallet: "nest", to: "fund", category: "invest", note: "", date: Day(2026, 12, 10)))
    let m = DailySums(moves, rate: 85, today: today)
    near(m.worth(of: .investing), 350, "an Investments wallet has its own total")
    check(DailyBook.Kind.investing.name == "Investments" && DailyBook.Kind.investing.rawValue == "investing", "the type reads Investments and is stored as before")
    near(m.saved(moves.entries.first { $0.id == "invested" }!), 300, "money put into investing is savings")
    near(m.saved(moves.entries.first { $0.id == "over" }!), 0, "savings moved into investing changes nothing")
    same(DailyBook.Kind.allCases, [.spending, .cash, .savings, .investing, .retirement, .children, .debt, .other], "kinds in order")
} catch {
    check(false, "Add now and Investing: \(error)")
}

// Transfers only move money between your own wallets: always "Transfer", never income.
do {
    var t = DailyBook.fresh()
    t.settings.transferCategory = "savings"
    t.wallets = [DailyBook.Wallet(id: "chk", name: "Checking", kind: .spending), DailyBook.Wallet(id: "nest", name: "Nest egg", kind: .savings)]
    t.put(DailyBook.Entry(id: "pay", type: .income, amount: 2000, wallet: "chk", category: "salary", note: "", date: Day(2026, 12, 1)))
    t.put(DailyBook.Entry(id: "t1", type: .transfer, amount: 500, wallet: "chk", to: "nest", category: "dividends", note: "", date: Day(2026, 12, 2)))
    t.bills = [DailyBook.Bill(id: "b1", type: .transfer, amount: 100, wallet: "chk", to: "nest", category: "shopping", note: "", repeats: .month, start: Day(2026, 12, 5), next: Day(2027, 1, 5))]
    let fixed = t.transfersAsTransfers()
    same(fixed.entries.first { $0.id == "t1" }!.category, "transfer", "a transfer is filed under Transfer")
    same(fixed.bills[0].category, "transfer", "a repeating transfer too")
    same(fixed.entries.first { $0.id == "pay" }!.category, "salary", "income keeps its category")
    same(fixed.settings.transferCategory, "transfer", "new transfers start as Transfer")
    check(fixed.transfersAsTransfers() == fixed, "running it twice changes nothing more")
    same(t.usualCategory(.transfer), "transfer", "the form starts a transfer as Transfer")
    var bare = t
    bare.categories.removeAll { $0.id == "transfer" }
    bare.groups.removeAll { $0.type == .savings }
    let madeOne = bare.transfersAsTransfers()
    let made = madeOne.categories.first { $0.id == "transfer" }
    check(made != nil && madeOne.groups.first { $0.id == made!.group }?.type == .savings, "a missing Transfer category is made in a savings group")
    var buddy = try DailyImport("Date;Head category;Category;Note;Amount;Currency;Type;Wallet;To wallet\n2026-12-10;Income;Dividends;;250;USD;Transfer;Checking;Nest egg\n")
    let read = buddy.into(t)
    same(read.book.entries.filter { $0.type == .transfer && $0.date == Day(2026, 12, 10) }.map(\.category), ["transfer"], "an import ignores the other app's label")
    _ = buddy
} catch {
    check(false, "Transfers: \(error)")
}

// Budget is income less spending: moves between your own wallets never change it.
do {
    var p = DailyBook.fresh()
    same(p.budget.savings, false, "new books do not take off money moved to savings")
    p.wallets = [DailyBook.Wallet(id: "chk", name: "Checking", kind: .spending), DailyBook.Wallet(id: "nest", name: "Nest egg", kind: .savings)]
    p.put(DailyBook.Entry(id: "pay", type: .income, amount: 2000, wallet: "chk", category: "salary", note: "", date: Day(2026, 12, 1)))
    p.put(DailyBook.Entry(id: "in", type: .transfer, amount: 500, wallet: "chk", to: "nest", category: "transfer", note: "", date: Day(2026, 12, 2)))
    p.put(DailyBook.Entry(id: "out", type: .transfer, amount: 40, wallet: "nest", to: "chk", category: "transfer", note: "", date: Day(2026, 12, 3)))
    p.put(DailyBook.Entry(id: "milk", type: .expense, amount: 300, wallet: "chk", category: "groceries", note: "", date: Day(2026, 12, 4)))
    let now = DailySums(p, rate: 85, today: Day(2026, 12, 20)).progress(Period(start: Day(2026, 12, 1), end: Day(2026, 12, 31)))
    near(now.left, 1700, "left over is income less spending")
    near(now.toSavings, 500, "money moved to savings is shown")
    near(now.fromSavings, 40, "money taken out of savings is shown")
    var old = p
    old.budget.savings = true; old.budget.debt = true; old.budget.plain = nil
    let up = old.upgraded()
    check(!up.budget.savings && !up.budget.debt && up.budget.plain == true, "an older book's take-offs are switched off once")
    var again = up
    again.budget.savings = true
    same(again.upgraded().budget.savings, true, "turned back on, it stays on")
}

// Saved is income less spending; a brokerage wallet can say how much of it is cash.
do {
    var s = DailyBook.fresh()
    s.wallets = [DailyBook.Wallet(id: "chk", name: "Checking", kind: .spending), DailyBook.Wallet(id: "nest", name: "Nest egg", kind: .savings)]
    s.put(DailyBook.Entry(id: "pay", type: .income, amount: 2000, wallet: "chk", category: "salary", note: "", date: Day(2026, 12, 1)))
    s.put(DailyBook.Entry(id: "in", type: .transfer, amount: 500, wallet: "chk", to: "nest", category: "transfer", note: "", date: Day(2026, 12, 2)))
    s.put(DailyBook.Entry(id: "milk", type: .expense, amount: 300, wallet: "chk", category: "groceries", note: "", date: Day(2026, 12, 4)))
    let year = DailySums(s, rate: 85, today: Day(2026, 12, 20)).year(2026, .savings, only: nil)
    near(year.months[11], 1700, "Saved is income less spending, transfers aside")
    same(DailyBook.Flow.savings.shown, "Saved", "the tab says Saved")
    var ba = DailyBook.Wallet(id: "ba", name: "Brokerage", kind: .investing)
    ba.cash = 2000
    check(ba.split(6000)?.cash == 2000 && ba.split(6000)?.inside == 4000, "cash, and what is in investments")
    check(ba.split(1000)?.cash == 1000 && ba.split(1000)?.inside == 0, "cash never more than the balance")
    ba.kind = .spending
    check(ba.split(6000) == nil, "only investing kinds split")
    var k = s
    k.wallets.append(DailyBook.Wallet(id: "ira", name: "IRA", kind: .retirement, opening: 1000, inNetWorth: false))
    k.wallets.append(DailyBook.Wallet(id: "roth", name: "Roth", kind: .retirement, opening: 300))
    let kt = DailySums(k, rate: 85, today: Day(2026, 12, 20)).kindTotal(.retirement)
    check(kt.all == 1300 && kt.outside == 1000, "a kind's total counts every wallet, and says what is outside net worth")
    k.wallets.append(DailyBook.Wallet(id: "gone", name: "Sent to India", kind: .other, opening: 5000, inNetWorth: false))
    let ks = DailySums(k, rate: 85, today: Day(2026, 12, 20))
    check(ks.worth(everything: true) - ks.worth() == 1000, "Show everything leaves out Other wallets kept out of net worth")
}

// What was put into an investing wallet, and its gain: the website's own worked examples.
do {
    struct Figures: Decodable {
        struct One: Decodable { let worth: Double; let putIn, gain, percent, cash, inside: Double?; let updated: String? }
        let count, known, cashKnown: Int, worth: Double, putIn, gain, percent, cash, inside: Double?, each: [String: One], knownText, cashText: String
    }
    struct Example: Decodable { let what: String, today: Day, rates: [String: Double], book: DailyBook, together: Figures, byKind, byCountry: [String: Figures] }
    struct Examples: Decodable { let cases: [Example] }
    func like(_ got: Double?, _ want: Double?, _ words: String) { check(got == nil && want == nil || (got != nil && want != nil && abs(got! - want!) < 1e-9), "\(words): got \(String(describing: got)), wanted \(String(describing: want))") }
    func compare(_ got: DailySums.Together, _ want: Figures, _ what: String) {
        same([got.count, got.known, got.cashKnown], [want.count, want.known, want.cashKnown], "\(what), how many")
        same([got.knownText ?? "", got.cashText ?? ""], [want.knownText, want.cashText], "\(what), in words")
        for (a, b, name) in [(got.all.worth, want.worth, "worth"), (got.all.putIn, want.putIn, "put in"), (got.all.gain, want.gain, "gain"), (got.all.percent, want.percent, "percent"), (got.all.cash, want.cash, "cash"), (got.all.inside, want.inside, "inside")] as [(Double?, Double?, String)] { like(a, b, "\(what), together, \(name)") }
        same(got.each.keys.sorted(), want.each.keys.sorted(), "\(what), which wallets")
        for (id, b) in want.each {
            guard let a = got.each[id] else { continue }
            for (x, y, name) in [(a.worth, b.worth, "worth"), (a.putIn, b.putIn, "put in"), (a.gain, b.gain, "gain"), (a.percent, b.percent, "percent"), (a.cash, b.cash, "cash"), (a.inside, b.inside, "inside")] as [(Double?, Double?, String)] { like(x, y, "\(what), \(id), \(name)") }
            same(a.updated?.description, b.updated, "\(what), \(id), updated")
        }
    }
    // Written by the website's helper; kept beside the repo, so a copy without them says so instead of passing quietly.
    let file = URL(fileURLWithPath: ProcessInfo.processInfo.environment["INVEST_EXAMPLES"] ?? "../../../invest-examples.json")
    if let data = try? Data(contentsOf: file) {
        let examples = try JSONDecoder().decode(Examples.self, from: data)
        check(!examples.cases.isEmpty, "there are worked examples")
        for one in examples.cases {
            let sums = DailySums(one.book, rates: Rates(one.rates), today: one.today)
            compare(sums.investing(), one.together, one.what)
            for (kind, want) in one.byKind { compare(sums.investing(of: DailyBook.Kind(rawValue: kind)!), want, "\(one.what), \(kind)") }
            for (code, want) in one.byCountry { compare(DailySums(one.book, rates: Rates(one.rates), today: one.today, country: code).investing(), want, "\(one.what), \(code)") }
        }
        print("\(examples.cases.count) worked examples of investing wallets agree with the website")
    } else { print("No worked examples of investing wallets here: set INVEST_EXAMPLES") }

    for (name, grows) in [("Interest", true), ("Dividends", true), ("Stock profit", true), ("Capital gains", true), ("Investment income", true), ("Salary", false), ("Bonus", false), ("Gifts received", false), ("Pinterest", false)] { same(DailySums.isGrowth(name), grows, name) }
    same([0.1, 0.125, -0.0312, 0.0001, 0, 12.345].map(DailySums.Invested.share), ["10%", "12.5%", "3.1%", "under 0.1%", "0%", "1,234.5%"], "shares in words")
    same([5, -5, 0].map(DailySums.Invested.word), ["Gain", "Loss", "No change"], "the word for a gain")
    same([day("2026-12-12"), day("2026-09-01")].map(DailySums.Invested.updated), ["Updated 12 Dec 2026", "Updated 1 Sep 2026"], "the day a worth was typed")

    // The form, Update value, and what a save sends.
    let today = day("2026-12-31"), rates = Rates(["INR": 90])
    var b = DailyBook.fresh()
    b.wallets = [.init(id: "bank", name: "Bank", opening: 1000), .init(id: "fund", name: "Fund", kind: .investing, opening: 5000)]
    b.entries = [.init(id: "m", type: .transfer, amount: 1000, wallet: "bank", to: "fund", category: "transfer", date: day("2026-06-15"))]
    func figures() -> DailySums.Invested { DailySums(b, rates: rates, today: today).investing().each["fund"]! }
    func sent() -> [String: Any] { ((try! JSONSerialization.jsonObject(with: JSONEncoder().encode(b)) as! [String: Any])["wallets"] as! [[String: Any]])[1] }
    check(sent()["start"] == nil && sent()["valuedOn"] == nil && figures().putIn == nil && figures().gain == nil, "what the server never sent stays away, and is not zero")
    let before = DailySums(b, rates: rates, today: today), others = (before.worth(), before.balances(), before.totals(b.entries), before.saved(b.entries[0]), before.sendLines(.invest, in: "US", year: 2026, month: nil, marked: ["fund": "stocks"]))
    b.keep(b.wallet("fund")!, worth: nil, putIn: .some(5500), rates: rates, today: today)
    let after = DailySums(b, rates: rates, today: today)
    check(after.worth() == others.0 && after.balances() == others.1 && after.totals(b.entries) == others.2 && after.saved(b.entries[0]) == others.3 && after.sendLines(.invest, in: "US", year: 2026, month: nil, marked: ["fund": "stocks"]) == others.4, "saying what was put in changes no other figure")
    check(b.wallet("fund")?.start == 4500 && figures().putIn == 5500 && figures().gain == 500, "all of it, less what its transactions put in")
    b.value("fund", worth: 7000, cash: 200, rates: rates, today: today)
    check(figures().worth == 7000 && figures().putIn == 5500 && figures().gain == 1500 && figures().cash == 200 && b.wallet("fund")?.valuedOn == today, "a new worth moves the gain, not what was put in")
    b.keep(b.wallet("fund")!, worth: nil, putIn: .some(nil), rates: rates, today: today)
    check(sent()["start"] is NSNull && sent()["valuedOn"] as? String == "2026-12-31", "emptied, it is sent as null")
    b.keep(b.wallet("fund")!, worth: nil, putIn: .some(0), rates: rates, today: today)
    check(sent()["start"] as? Double == -1000, "typed less than was moved in, it starts below zero")
    var other = b.wallet("fund")!
    other.kind = .savings
    b.keep(other, worth: nil, putIn: .none, rates: rates, today: today)
    check(sent()["start"] is NSNull && sent()["valuedOn"] is NSNull, "another kind of wallet has neither")
    b.keep(.init(id: "new", name: "New", kind: .children), worth: nil, putIn: .some(0), rates: rates, today: today)
    check(b.wallet("new")?.start == 0 && b.wallet("new")?.valuedOn == nil, "a new empty wallet has had nothing put in")
    b.wallets[1].kind = .investing
    b.wallets[1].start = 10
    b.remove(wallet: "bank", today: today, rates: rates)
    check(b.wallet("fund")?.start == 1010, "money from a deleted wallet stays put in")

    // Out to a file and back, whole and from a later day.
    b = .fresh()
    b.wallets = [.init(id: "bank", name: "Bank", opening: 1000), .init(id: "fund", name: "Fund", kind: .investing, country: "US", opening: 5000, cash: 50, start: 4500, valuedOn: day("2026-12-12")), .init(id: "roth", name: "Roth", kind: .retirement, country: "US", opening: 10)]
    b.entries = [.init(id: "m", type: .transfer, amount: 1000, wallet: "bank", to: "fund", category: "transfer", date: day("2026-06-15"))]
    for from in ["2026-01-01", "2026-07-01"] {
        let text = DailySums(b, rates: rates, today: today).csv(Period(start: day(from), end: today), wallets: b.wallets)
        let back = try DailyImport(text).into(.fresh(), today: today, rates: rates).book
        let fund = back.wallets.first { $0.name == "Fund" }!, now = DailySums(back, rates: rates, today: today).investing().each[fund.id]!
        check(now.putIn == 5500 && now.worth == 6000 && now.gain == 500 && now.cash == 50 && fund.valuedOn == day("2026-12-12"), "an investing wallet comes back from a file that starts on \(from)")
        check(back.wallets.first { $0.name == "Roth" }!.start == nil, "and one nobody said stays unknown")
    }
}

// Older entries brought in later were already in what was put in, so both figures move, and go back with the import.
do {
    let heads = "Date,Type,Amount,Currency,Category,Category group,Wallet,Wallet kind,Put in\n"
    let first = try DailyImport(heads + "2026-03-01,Wallet,1000.00,USD,,,Broker,investing,800.00\n2026-03-02,Income,50.00,USD,Salary,Income,Broker,,\n").into(.fresh())
    func broker(_ book: DailyBook) -> DailyBook.Wallet? { book.wallets.first { $0.name == "Broker" } }
    same(broker(first.book)?.start, 800, "what was put in comes with the wallet")
    let older = try DailyImport(heads + "2026-02-01,Wallet,0.00,USD,,,Broker,,\n2026-02-02,Income,100.00,USD,Salary,Income,Broker,,\n2026-02-03,Income,30.00,USD,Dividends,Income,Broker,,\n").into(first.book)
    same([broker(older.book)?.opening, broker(older.book)?.start], [870, 700], "a dividend comes off the opening and not off what was put in")
    same(older.book.imports?.last?.openings?.first?.start, -100, "how far it moved is kept")
    let back = DailyImport.remove(older.book.imports!.last!.id, from: older.book).book
    same([broker(back)?.opening, broker(back)?.start], [1000, 800], "taking the import out puts both back")
}

// A wallet that puts money aside counts as what its name says, as on the website.
for (name, kind) in [("My Roth IRA", "roth-ira"), ("College savings", "529-plan"), ("401 (k) Acme", "401k"), ("EPF", "pf"), ("ETFs", "etf"), ("Shares", "stocks"), ("Mira", "other"), ("Nest egg", "other")] {
    same(DailySums.investingGuess(name), kind, name)
}

// How investments reach Family: the server's answer, what is sent back, and what Family keeps.
do {
    let answer = #"{"ok":true,"updatedAt":"2026-12-31T10:00:00.000Z","saved":false,"invest":{"country":"US","name":"USA","year":2026,"current":true,"currency":"USD","canPick":true,"total":8500,"totalText":"$8,500","groups":[{"kind":"529-plan","name":"529 plan","count":"all","countText":"Everything I moved in","mixed":true,"show":"invested","canShow":true,"choices":["all","invested","pick","none"],"big":{"label":"What I invested","amount":8500,"text":"$8,500"},"under":{"label":"Today’s worth","amount":9000,"text":"$9,000"},"gain":null,"notes":["Only you see today’s worth."],"wallets":[{"id":"w1","name":"College fund","currency":"USD","count":"invested","countText":"Only what’s invested","own":true,"private":false,"amount":8500,"text":"$8,500","cash":[{"year":2026,"label":"Cash in it on 1 Jan 2026","amount":null}],"notes":[]}]}]},"change":{"asks":true,"before":8500,"after":7000.1,"beforeText":"$8,500","afterText":"$7,000.10","years":[{"year":2025,"beforeText":"$1","afterText":"$2"}],"notes":["1 line steps aside."]}}"#
    let read = try JSONDecoder().decode(InvestCount.Answer.self, from: Data(answer.utf8)), group = read.invest.groups[0]
    check(group.gain == nil && group.wallets[0].cash?[0].amount == nil && group.wallets[0].own, "what is not known stays unknown")
    same(read.change!.words, "Before: $8,500\nAfter: $7,000.10\n\nAlso changes\n2025: $1 to $2\n\n1 line steps aside.", "before and after in words")
    func sent(_ choice: InvestCount.Choice?, _ agreed: Double? = nil) throws -> NSDictionary {
        try JSONSerialization.jsonObject(with: JSONSerialization.data(withJSONObject: InvestCount.body(country: "US", year: 2026, today: "2026-12-31", at: "v1", choice, agreed: agreed))) as! NSDictionary
    }
    func wanted(_ invest: String) throws -> NSDictionary { try JSONSerialization.jsonObject(with: Data("{\"invest\":{\"country\":\"US\",\"year\":2026,\(invest)},\"today\":\"2026-12-31\",\"expectedUpdatedAt\":\"v1\"}".utf8)) as! NSDictionary }
    same(try sent(nil), try wanted(#""save":false"#), "asking for the list")
    same(try sent(.count(kind: "529-plan", "none")), try wanted(#""save":false,"change":{"groups":[{"kind":"529-plan","count":"none"}]}"#), "asking what a choice would do stores nothing")
    same(try sent(.show(kind: "etf", "worth"), read.change!.after), try wanted(#""save":true,"after":7000.1,"change":{"groups":[{"kind":"etf","show":"worth"}]}"#), "a yes is for the figure that was shown")
    same(try sent(.wallet(id: "w1", nil)), try wanted(#""save":false,"change":{"wallets":[{"id":"w1","count":null}]}"#), "a wallet goes with its group again")
    same(try sent(.cash(id: "w1", year: 2026, nil)), try wanted(#""save":false,"change":{"cash":[{"id":"w1","year":2026,"amount":null}]}"#), "cash emptied is unknown, not zero")

    let worth = try JSONDecoder().decode([InvestCount.Worth].self, from: Data(#"[{"kind":"529-plan","name":"529 plan","worth":9000,"worthText":"$9,000","investedText":"Invested $8,500","gain":null}]"#.utf8))
    check(worth[0].gain == nil && worth[0].worthText == "$9,000", "a shared worth with no gain says none")

    // A save keeps what the server stores about it, and adds nothing it never sent.
    let coder = JSONEncoder(), stored = #"{"id":"w","name":"W","kind":"investing","icon":"a","color":"b","currency":"USD","opening":1,"inNetWorth":true,"archived":false,"yearCash":[{"year":2026,"cash":500}]}"#
    let wallet = try JSONDecoder().decode(DailyBook.Wallet.self, from: Data(stored.utf8))
    same(try JSONSerialization.jsonObject(with: coder.encode(wallet)) as! NSDictionary, try JSONSerialization.jsonObject(with: Data(stored.utf8)) as! NSDictionary, "a wallet's cash at a year's start goes back as it came")
    var settings = DailyBook.Settings()
    check((try JSONSerialization.jsonObject(with: coder.encode(settings)) as! [String: Any])["invest"] == nil, "no choices, nothing sent")
    settings.invest = [.init(country: "US", from: 2026, kind: "etf", count: "invested", show: "worth"), .init(country: "US", from: 2026, wallet: "w", count: "none")]
    same(try JSONDecoder().decode(DailyBook.Settings.self, from: coder.encode(settings)), settings, "choices go back as they came")
}

// What cannot be saved: the same rules as the website (lib/assistant/daily.js) and the server.
do {
    var b = DailyBook.fresh()
    b.put(DailyBook.Wallet(id: "cash", name: "Cash", kind: .cash, currency: .usd, opening: 100))
    b.put(DailyBook.Wallet(id: "card", name: "Card", kind: .spending, currency: .usd, opening: 0))
    b.put(DailyBook.Wallet(id: "rupees", name: "SBI", kind: .savings, currency: .inr, opening: 0))
    let food = b.usualCategory(.expense), moved = b.usualCategory(.transfer)
    let spend = DailyBook.Entry(id: "s", type: .expense, amount: 0, wallet: "cash", category: food, date: day("2026-12-20"))
    var move = spend; move.type = .transfer; move.category = moved; move.to = "card"
    check(b.canSave(spend, amount: 12.5), "an expense with an amount, a wallet and a category")
    check(b.canSave(move, amount: 40), "a transfer between two wallets")
    for bad in [nil, 0, -5, Double.nan, Double.infinity, -Double.infinity] as [Double?] {
        check(!b.canSave(spend, amount: bad), "no amount above zero: \(String(describing: bad))")
    }
    var lost = spend; lost.wallet = "no-such-wallet"
    check(!b.canSave(lost, amount: 10), "a wallet that is not in the book")
    var empty = spend; empty.wallet = ""
    check(!b.canSave(empty, amount: 10), "no wallet")
    var odd = spend; odd.category = "no-such-category"
    check(!b.canSave(odd, amount: 10), "a category that is not in the book")
    var toSelf = move; toSelf.to = "cash"
    check(!b.canSave(toSelf, amount: 10), "a transfer to the same wallet")
    var nowhere = move; nowhere.to = nil
    check(!b.canSave(nowhere, amount: 10), "a transfer to no wallet")
    var gone = move; gone.to = "no-such-wallet"
    check(!b.canSave(gone, amount: 10), "a transfer to a wallet that is not in the book")
    var abroad = move; abroad.to = "rupees"
    check(b.canSave(abroad, amount: 10), "what arrived may be left empty")
    check(b.canSave(abroad, amount: 10, arrived: 860), "what arrived, above zero")
    for bad in [0, -1, Double.nan] { check(!b.canSave(abroad, amount: 10, arrived: bad), "what arrived must be above zero: \(bad)") }

    // A book from the server with an entry that points nowhere still adds up, and never stops the app.
    var broken = b
    broken.entries = [
        DailyBook.Entry(id: "x1", type: .expense, amount: 30, wallet: "no-such-wallet", category: food, date: day("2026-12-01")),
        DailyBook.Entry(id: "x2", type: .transfer, amount: 25, wallet: "cash", to: "cash", category: moved, date: day("2026-12-02")),
        DailyBook.Entry(id: "x3", type: .transfer, amount: 5, wallet: "cash", to: "no-such-wallet", category: moved, date: day("2026-12-03")),
    ]
    let held = DailySums(broken, rate: 85, today: day("2026-12-20")).balances()
    near(held["cash"] ?? .nan, 95, "a move to the same wallet changes nothing; one to nowhere leaves")
    check(held["card"] == 0, "other wallets are as they were")

    // What the server sends is read strictly: a kind it does not know, or an amount that is not a number, is refused, not guessed.
    let good = #"{"id":"g","type":"expense","amount":5,"wallet":"cash","category":"food","note":"","date":"2026-12-20"}"#
    check((try? JSONDecoder().decode(DailyBook.Entry.self, from: Data(good.utf8))) != nil, "a good entry is read")
    for bad in [
        good.replacingOccurrences(of: #""type":"expense""#, with: #""type":"gift""#),
        good.replacingOccurrences(of: #""amount":5"#, with: #""amount":"5""#),
        good.replacingOccurrences(of: #""date":"2026-12-20""#, with: #""date":"2026-02-30""#),
        "{}", "[]", "not json",
    ] {
        check((try? JSONDecoder().decode(DailyBook.Entry.self, from: Data(bad.utf8))) == nil, "refused: \(bad.prefix(60))")
    }
}

// Links: every one the widgets, notifications, Siri, the icon's menu and the guides use lands on its own screen.
do {
    func link(_ words: String) -> AppLink { AppLink(URL(string: "familyledger://\(words)")!) }
    same(link("wallets"), .daily(.wallets), "wallets is the Wallets tab, not More")
    same(link("daily/wallets"), .daily(.wallets), "the Wallets widget")
    same(link("budget"), .daily(.budget), "budget")
    same(link("daily/budget"), .daily(.budget), "a guide's Budget")
    same(link("daily"), .daily(.daily), "the Daily widget and reminders")
    same(link("daily/add/expense"), .daily(.daily, add: "expense"), "the small Daily widget")
    same(link("daily/add/income"), .daily(.daily, add: "income"), "Income on a widget")
    same(link("daily/add/transfer"), .daily(.daily, add: "transfer"), "Transfer on a widget")
    same(link("daily/add/expense?category=groceries"), .daily(.daily, add: "expense", category: "groceries"), "a quick category")
    same(link("daily/add/expense?category=fuel&country=IN"), .daily(.daily, add: "expense", category: "fuel", country: "IN"), "a category in one country")
    same(link("daily/add/nonsense"), .daily(.daily, add: "expense"), "an unknown kind is an expense")
    same(link("daily/add"), .daily(.daily, add: "expense"), "no kind is an expense")
    same(link("daily/tools"), .page("tools"), "Daily tools is a page under More")
    same(link("tools"), .page("tools"), "tools")
    same(link("add/US/income"), .add("/US/income"), "the Add widget and Control Center")
    same(link("add/IN/expense"), .add("/IN/expense"), "the icon's menu and a reminder's button")
    same(link("dashboard"), .dashboard, "Family")
    same(link("year"), .dashboard, "year")
    same(link("transactions"), .transactions(kind: nil), "transactions")
    same(link("transactions/fixed"), .transactions(kind: "expense"), "an old link to Family's fixed costs opens Expenses")
    same(AppLink.kind("fixed"), "expense", "a phone that last showed Fixed starts on Expenses")
    same(AppLink.kinds, ["expense", "income", "invest"], "the kinds Family lists")
    for kind in AppLink.kinds { same(AppLink.kind(kind), kind, "\(kind) stays") }
    same(AppLink.kind("nonsense"), nil, "an unknown kind is none")
    same(link("add/US/fixed"), .add("/US/fixed"), "an old widget's fixed cost still opens Daily's form")
    same(["US", "fixed"].compactMap(DailyBook.EntryKind.init).first ?? .expense, .expense, "as an expense")
    same(link("transactions/invest"), .transactions(kind: "invest"), "a guide's investments")
    same(link("transactions/nonsense"), .transactions(kind: nil), "an unknown kind changes nothing")
    same(link("assistant"), .assistant, "the island and the icon's menu")
    same(link("confirm"), .confirm, "Confirm on the island")
    same(link("zakat"), .zakat, "the Zakat widget, Siri and a reminder open Zakat's tab")
    same(link("page/zakat"), .zakat, "and so does a link from when it was under More")
    same(link("activity"), .page("activity"), "Siri's Activity")
    same(link("page/security"), .page("security"), "a guide's page")
    same(link("rates"), .page("rates"), "Currencies and rates")
    same(link("page/rates"), .page("rates"), "the exchange rates guide")
    same(link("page/appOwner"), .page("appOwner"), "the Barakah admin's guide")
    same(link("more"), .more, "More")
    same(link("open?url=https%3A%2F%2Fexample.com%2F%3Finvite%3Dabc"), .web(URL(string: "https://example.com/?invite=abc")), "an invite link from an email")
    same(link("nowhere"), .web(nil), "an unknown link opens nothing")
    same(AppLink(URL(string: "https://example.com/x")!), .web(URL(string: "https://example.com/x")), "a web link is checked by the caller")
    // Every link Siri's "Open a screen" and the notifications make is one of the above.
    for place in ["daily", "daily/budget", "daily/wallets", "dashboard", "transactions", "assistant", "zakat", "activity"] {
        if case .web = link(place) { check(false, "\(place) must open a screen") } else { check(true, place) }
    }
}

// Family's old fixed costs, made repeating.
do {
    let today = day("2026-12-31")
    var book = DailyBook.fresh()
    book.wallets = [.init(id: "us", name: "Everyday", currency: .usd), .init(id: "in", name: "Hyderabad", currency: .inr)]
    func line(_ id: String, _ name: String, _ amount: Double, _ money: String = "USD", _ wallets: [String] = ["us"]) -> OldFixed.Line {
        .init(id: id, name: name, country: money == "USD" ? "US" : "IN", place: "", flag: "", currency: money, moneyName: "", amount: amount, was: "", category: "rent", wallets: wallets)
    }
    func pick(_ one: OldFixed.Line, first: String = "2027-01-01") -> OldFixed.Pick { .init(one, first: first, today: today) }

    let rent = pick(line("a", "Rent", 1800)), wifi = pick(line("b", "Internet", 999.5, "INR", ["in"]))
    let made = rent.bill(in: book, today: today)!
    same([made.type.rawValue, made.repeats.rawValue, made.note, made.wallet, made.category], ["expense", "month", "Rent", "us", "rent"], "an ordinary monthly expense")
    near(made.amount, 1800, "its amount")
    same([made.start, made.next], [day("2027-01-01"), day("2027-01-01")], "from the day offered")
    var twice = book
    same(twice.makeRepeating([rent, wifi], today: today), 2, "both are added")
    same(twice.bills.map(\.note), ["Rent", "Internet"], "in their order")
    near(twice.bills[1].amount, 999.5, "rupees stay rupees")
    same(twice.entries, [], "nothing is added for the past")
    let once = twice
    same(twice.makeRepeating([rent, wifi], today: today), 2, "again after a lost answer")
    check(twice == once, "adds nothing twice")
    same(twice.makeRepeating([pick(line("a", " rent ", 1800))], today: today), 0, "a name another device made repeating meanwhile is left alone")
    check(twice == once, "and changes nothing")
    var india = once
    same(india.makeRepeating([pick(line("c", "Rent", 20000, "INR", ["in"]))], today: today), 1, "rent in another country is another bill")
    same(india.bills.count, once.bills.count + 1, "and is added")

    // Categories Family once had of its own.
    var kinds = book
    kinds.groups = [.init(id: "misc", name: "Everything else")]
    kinds.categories = [.init(id: "other", name: "Other", group: "misc")]
    let pets = DailyBook.OldCategory(id: "family-expense-pets", name: "Pet care", group: "misc", icon: "pawprint.fill", used: 2)
    do {
        try kinds.bring([pets, .init(id: "x", name: " OTHER ", group: "misc", icon: "tag.fill", used: 0), .init(id: "y", name: "Lost", group: "gone", icon: "tag.fill", used: 0)])
        same(kinds.categories.map(\.name), ["Other", "Pet care"], "only what is missing, and only into a group that is there")
        let brought = kinds
        try kinds.bring([pets])
        check(kinds == brought, "brought twice, it is there once")
        kinds.categories += (0..<498).map { .init(id: "c\($0)", name: "c\($0)", group: "misc") }
    } catch { check(false, "categories could not be brought: \(error)") }
    let full = kinds
    do { try kinds.bring([.init(id: "z", name: "One more", group: "misc", icon: "tag.fill", used: 0)]); check(false, "501 categories were accepted") } catch { check(kinds == full, "a full Daily stays as it was") }

    // Once it has moved on, the same change made again does not take it back to its first day.
    twice.postBills(through: day("2027-02-10"))
    let moved = twice
    _ = twice.makeRepeating([rent], today: day("2027-02-10"))
    check(twice == moved, "a repeating transaction keeps its place")

    // Today is the earliest, also when the list was open over midnight.
    var late = rent
    late.first = day("2026-11-01")
    same(late.bill(in: book, today: today)?.next, today, "never before today")
    var now = book
    _ = now.makeRepeating([late], today: today)
    same(now.entries.map(\.date), [today], "today's is added once, and none for November")
    same(now.bills.first?.next, day("2027-01-31"), "then the next month")
    same(pick(line("a", "Rent", 1), first: "2026-01-01").first, today, "an old first day becomes today")

    // Something missing: it cannot be added.
    var bad = rent; bad.typed = ""
    same(bad.bill(in: book, today: today), nil, "no amount")
    bad = rent; bad.typed = "0"
    same(bad.bill(in: book, today: today), nil, "nothing")
    bad = rent; bad.wallet = "in"
    same(bad.bill(in: book, today: today), nil, "a wallet in other money")
    bad = rent; bad.category = "gone"
    same(bad.bill(in: book, today: today), nil, "a category that is gone")
    same(pick(line("c", "Gas", 5, "USD", [])).bill(in: book, today: today), nil, "no wallet")
    var closed = book; closed.wallets[0].archived = true
    same(rent.bill(in: closed, today: today), nil, "a closed wallet")
    same(pick(line("d", String(repeating: "a", count: 300), 5)).bill(in: book, today: today)?.note.count, DailyBook.noteLimit, "a long name fits a note")
    same([OldFixed.added(1), OldFixed.added(3)], ["1 repeating transaction added", "3 repeating transactions added"], "what it says after")
    check(OldFixed.hidden("a") != OldFixed.hidden("b"), "hidden for one person only")
}

// The phone's own word for how it checks who is holding it.
do {
    same(Biometry.touch.name, "Touch ID", "a Touch ID phone")
    same(Biometry.passcode.name, "passcode", "no face or finger set up")
    same(Biometry.touch.symbol, "touchid", "its picture")
    same(Biometry.passcode.symbol, "lock.fill", "a lock for a passcode")
    same(Biometry.touch.orPasscode, "Touch ID or your passcode", "what is needed")
    same(Biometry.passcode.orPasscode, "Your passcode", "only the passcode")
    same(Biometry.face.reword("Lock with Face ID"), "Lock with Face ID", "a Face ID phone reads the guides as written")
    same(Biometry.touch.reword("Tap Confirm. Face ID checks that it's you."), "Tap Confirm. Touch ID checks that it's you.", "Touch ID in a guide")
    same(Biometry.optic.reword("Lock the app with Face ID"), "Lock the app with Optic ID", "Optic ID in a guide")
    same(Biometry.passcode.reword("asks for Face ID or your passcode first."), "asks for your passcode first.", "never 'passcode or your passcode'")
    same(Biometry.passcode.reword("Tap Confirm. Face ID checks that it's you."), "Tap Confirm. Your passcode checks that it's you.", "a sentence starts with a capital")
    same(Biometry.passcode.reword("Turn on Lock with Face ID."), "Turn on Lock with passcode.", "the switch's own name")
    same(Biometry.passcode.reword("Barakah opens and Face ID checks it is you."), "Barakah opens and your passcode checks it is you.", "in the middle of a sentence")
    for kind in [Biometry.touch, .optic, .passcode] { check(!kind.reword("Face ID, Face ID or your passcode. Face ID").contains("Face ID"), "\(kind) never says Face ID") }
}

// A note is never longer than the server keeps, counted the way the server counts.
do {
    same(DailyBook.fit(note: "Rent"), "Rent", "a short note is left alone")
    let long = String(repeating: "a", count: 250)
    same(DailyBook.fit(note: long).count, 200, "cut at the limit")
    same(DailyBook.noteCount("Rent"), nil, "no counter far from the limit")
    same(DailyBook.noteCount(String(repeating: "a", count: 159)), nil, "none at 159")
    same(DailyBook.noteCount(String(repeating: "a", count: 160)), "160 of 200 characters", "the counter appears 40 before the end")
    same(DailyBook.noteCount(long.prefix(200).description), "200 of 200 characters. A note can't be longer.", "it says so at the limit")
    same(DailyBook.noteCount(String(repeating: "a", count: 212)), "212 of 200 characters. Take out 12 to save.", "past the limit it says how much to take out")
    same(DailyBook.noteFits(String(repeating: "a", count: 200)), true, "200 can be saved")
    same(DailyBook.noteFits(String(repeating: "a", count: 201)), false, "201 cannot, so Save waits")
    same(DailyBook.noteFits(String(repeating: "a", count: 200) + "  \n"), true, "spaces at the end do not count")
    // An emoji counts as two or more on the server, so 150 of them would be refused whole.
    let faces = String(repeating: "👨‍👩‍👧", count: 150), fits = DailyBook.fit(note: faces)
    check(fits.utf16.count <= 200, "emoji are counted as the server counts them")
    check(fits.unicodeScalars.count % 5 == 0 && !fits.isEmpty, "never half an emoji")
    same(DailyBook.fit(note: fits), fits, "fitting twice changes nothing")
}

// Sums asked for again give the same answer, and a changed book gives a new one.
do {
    var book = DailyBook.fresh()
    book.wallets = [DailyBook.Wallet(id: "cash", name: "Cash", kind: .spending, opening: 100)]
    let food = book.categories.first { book.group(of: $0.id)?.type == .expense }!.id
    book.entries = (1...28).map { DailyBook.Entry(id: "k\($0)", type: .expense, amount: Double($0), wallet: "cash", category: food, date: Day(2026, 12, $0)) }
    let december = Period(start: day("2026-12-01"), end: day("2026-12-31"))
    let sums = DailySums(book, rate: 85, today: day("2026-12-20"))
    let first = sums.progress(december), again = sums.progress(december)
    same(first, again, "the same month twice")
    same(sums.entries(in: december).count, 28, "the month's list")
    same(sums.entries(in: december.moved(-1)).count, 0, "another month is its own answer")
    near(sums.running(december).last ?? 0, sums.running(december).last ?? -1, "the running line twice")
    same(sums.year(2026, .expense), sums.year(2026, .expense), "the year twice")
    check(sums.year(2026, .expense, only: food) == sums.year(2026, .expense), "one category that holds everything")
    same(sums.year(2026, .expense, only: "none").count, 0, "a category with nothing is not the whole year's answer")
    same(sums.upcoming(days: 45).count, 8, "dated ahead")
    same(sums.upcoming(days: 5).count, 5, "a shorter look ahead is its own answer")
    book.entries.removeLast(10)
    let later = DailySums(book, rate: 85, today: day("2026-12-20"))
    same(later.entries(in: december).count, 18, "a changed book is counted afresh")
    check(later.progress(december) != first, "and so are its sums")
    same(sums.entries(in: december).count, 28, "the earlier sums still answer for the earlier book")
}

// A plain day from the server, such as the zakat date, is that same day on the phone wherever it is.
do {
    let kept = NSTimeZone.default
    for zone in ["America/Los_Angeles", "Asia/Kolkata", "Pacific/Auckland", "GMT"] {
        NSTimeZone.default = TimeZone(identifier: zone)!
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: zone)!
        let parts = calendar.dateComponents([.year, .month, .day, .hour], from: day("2027-03-10").local)
        same([parts.year, parts.month, parts.day, parts.hour], [2027, 3, 10, 0], "March 10 is shown as March 10 in \(zone)")
        // Late in the evening west of Greenwich, today is still the phone's day, as in a backup's file name.
        let evening = calendar.date(from: DateComponents(year: 2026, month: 12, day: 28, hour: 22))!
        same(Day(evening, in: calendar.timeZone).description, "2026-12-28", "ten at night on December 28 is December 28 in \(zone)")
    }
    NSTimeZone.default = kept
}

// The calendar's short amounts round an exact half up, as the website does.
same([Money(rawValue: "INR")!.short(-496.5), Money.usd.short(497.5), Money.usd.short(2250), Money.usd.short(12_500), Money.usd.short(3), Money.usd.short(1.49)],
     ["-₹497", "$498", "$2.3K", "$13K", "$3", "$1"], "short amounts round halves up")

// The Admin console's words, answers and checks
do {
    func read<T: Decodable>(_ type: T.Type, _ text: String) -> T? { try? JSONDecoder().decode(type, from: Data(text.utf8)) }
    same(ConsoleRules.action("pause"), "Paused the household", "a logged action in words")
    same(ConsoleRules.action("something_new-here"), "Something new here", "an action the app does not know is still words")
    same(ConsoleRules.event(""), "Other", "no kind at all")
    same(ConsoleRules.grouped("ABCDEFGHIJ"), "ABCD EFGH IJ", "the key in fours")
    same(ConsoleRules.grouped(""), "", "no key")
    // The name typed before a handover.
    same(ConsoleRules.typed(" Rahman\u{2019}s home ", matches: "Rahman's home"), true, "the keyboard's curly quote is the same name")
    same(ConsoleRules.typed("rahman's home", matches: "Rahman's home"), false, "capitals count")
    same(ConsoleRules.typed("Rahman", matches: "Rahman's home"), false, "part of a name is not enough")
    same(ConsoleRules.typed("", matches: ""), false, "an unnamed household is never confirmed by typing nothing")
    // Leaving for the authenticator app.
    let now = Date(timeIntervalSince1970: 1_000_000)
    same(ConsoleRules.awayTooLong(since: now.addingTimeInterval(-60), now: now), false, "a minute away is fine")
    same(ConsoleRules.awayTooLong(since: now.addingTimeInterval(-181), now: now), true, "over three minutes is not")
    same(ConsoleRules.awayTooLong(since: now.addingTimeInterval(60), now: now), true, "a clock set back does not keep it open")
    same(ConsoleRules.ago(nil), "Never", "never used")
    same([0.5, 1.2, 9.9].map { ConsoleRules.ago(now.addingTimeInterval(-$0 * 86_400), now: now) }, ["Today", "Yesterday", "9 days ago"], "last used")
    same(ConsoleRules.share(1, of: 3), "33%", "a share")
    same(ConsoleRules.share(0, of: 0), "None", "a share of nobody")
    // What a household may have.
    let full = read(ConsoleAllowance.self, #"{"assistant":true,"smart":false,"aloud":true,"live":false,"shares":true,"perDay":null,"limits":{"questions":40},"languages":null}"#)!
    var draft = AllowanceDraft(full)
    same(draft.languages.count, ConsoleRules.languages.count, "no list of languages means all of them")
    same(draft.body["languages"] is NSNull, true, "and all of them are sent as no list")
    same(draft.body["perDay"] is NSNull, true, "the older single limit is cleared, as on the website")
    same(draft.body["smart"] as? Bool, false, "a feature that is off stays off")
    same(draft.body["limits"] as? [String: Int], ["questions": 40], "an empty box is not sent")
    same(JSONSerialization.isValidJSONObject(draft.body), true, "it can be sent")
    draft.languages = ["ur-IN", "en-US"]
    same(draft.body["languages"] as? [String], ["en-US", "ur-IN"], "chosen languages, in order")
    draft.languages = []
    same(draft.body["languages"] as? [String], [], "none chosen is an empty list, not all")
    for (typed, good) in [("0", true), ("200", true), ("201", false), ("-1", false), ("+5", false), ("1.5", false), ("abc", false), ("", true), (" 12 ", true), ("99999999999999999999", false), ("٤٠", true)] {
        draft.limits["questions"] = typed
        same(draft.problem == nil, good, "a limit of \"\(typed)\"")
    }
    draft.limits["questions"] = "٤٠"
    same((draft.body["limits"] as? [String: Int])?["questions"], 40, "Arabic digits are numbers")
    same(read(ConsoleOwn.self, "{}")?.isEmpty, true, "nothing set apart")
    same(read(ConsoleOwn.self, #"{"smart":true}"#)?.isEmpty, false, "something set apart")
    same(read(ConsoleAllowance.self, #"{"assistant":"yes"}"#) == nil, true, "an answer that is not on or off is refused, not guessed")
    // The whole app's assistant.
    let app = read(ConsoleAssistant.self, #"{"ok":true,"assistant":{"chatProvider":"grok","chatFallbackEnabled":true,"chatLlmModel":"grok-old","chatClaudeModel":"","voiceSttModel":"","voiceTtsVoiceId":"","voiceRealtimeModel":"","incidentMode":false,"incidentMessage":"a","maintenanceMode":true,"maintenanceMessage":"b"},"defaults":{},"services":{"grok":true,"claude":false},"models":{"grok":[["grok-4.7","Grok 4.7"]],"claude":[["c"]]}}"#)!
    var changed = app.assistant
    same(changed.pauses(comparedWith: app.assistant), false, "a pause already on is not asked about again")
    changed.incidentMode = true
    same(changed.pauses(comparedWith: app.assistant), true, "switching a pause on is asked about")
    changed.incidentMessage = String(repeating: "x", count: 900)
    same((changed.body["incidentMessage"] as? String)?.count, 300, "a message is cut to the longest the server keeps")
    same(changed.body.count, 11, "every setting is sent")
    same(ConsoleRules.models(app.models["grok"]!, saved: "grok-old").map(\.name), ["Grok 4.7", "grok-old (saved)"], "a saved model that is no longer offered stays")
    same(ConsoleRules.models(app.models["claude"]!, saved: "").map(\.name), ["c"], "a model without words shows its name")
    // The Assistant card.
    let use = read(ConsoleMetrics.Assistant.self, #"{"today":1,"last30":9,"liveTalksLast30":2,"byKind":[{"kind":"draft_confirmed","count":9},{"kind":"odd_kind","count":3}],"usedToday":[{"kind":"live","count":1},{"kind":"question","count":7}]}"#)!
    same(ConsoleRules.useFacts(use).map { "\($0.0): \($0.1)" }, ["Confirmed changes today: 1", "Confirmed changes this month: 9", "Odd kind this month: 3", "Chats with the owner this month: 2", "Questions asked today: 7"], "use in words, as on the website")
}

// One figure for one period on every page, with money that has passed, was added now for a later day, or waits for its day.
do {
    let today = day("2026-12-21"), month = Period(start: day("2026-12-01"), end: day("2026-12-31")), rates = Rates(rupees: 85)
    var book = DailyBook.fresh()
    book.wallets = [.init(id: "bank", name: "Bank", opening: 1000), .init(id: "vault", name: "Vault", kind: .savings)]
    func add(_ id: String, _ type: DailyBook.EntryKind, _ amount: Double, _ date: String, wallet: String = "bank", to: String? = nil, now: Bool? = nil) {
        book.entries.append(.init(id: id, type: type, amount: amount, wallet: wallet, to: to, category: type == .income ? "salary" : type == .transfer ? "transfer" : "groceries", note: id, date: day(date), now: now))
    }
    add("past pay", .income, 500, "2026-12-02"); add("pay now", .income, 50, "2026-12-30", now: true); add("later pay", .income, 9, "2026-12-30")
    add("past food", .expense, 60, "2026-12-05"); add("now food", .expense, 40, "2026-12-28", now: true); add("later food", .expense, 7, "2026-12-29")
    add("now move", .transfer, 20, "2026-12-27", to: "vault", now: true); add("later move", .transfer, 5, "2026-12-29", to: "vault")
    book.budget.sections = [.init(id: "s", name: "Living", lines: [.init(category: "groceries", amount: 300)])]
    var sums = DailySums(book, rates: rates, today: today)
    let list = sums.entries(in: month), plan = sums.progress(month)
    same(list.count, 8, "the list still shows what waits")
    same(sums.totals(list), .init(income: 550, expenses: 100), "Spending and List")
    near(sums.running(month)[20], 100, "Overview"); near(sums.running(month).last!, 100, "the end of Overview's line")
    near(sums.year(2026, .expense).months.reduce(0, +), 100, "Year"); same(sums.slices(list, .expense).map(\.amount), [100], "categories")
    same(sums.slices(list, .income).map(\.amount), [550], "income by category")
    same([plan.income, plan.spent, plan.sections[0].lines[0].left, plan.left, plan.toSavings], [550, 100, 200, 450, 20], "Budget")
    near(sums.balances()["bank"]!, 1430, "the wallet"); same(sums.sendLines(.expense, in: "US", year: 2026, month: 12).map(\.amount), [100], "what Family is sent")
    same(sums.upcoming(days: 45).map(\.id), ["later food", "later move", "later pay"], "what waits is coming up")
    same(book.entries.filter { !sums.hasCounted($0) }.count, 3, "three are marked as scheduled")
    sums = DailySums(book, rates: rates, today: day("2026-12-31"))
    same([sums.totals(list).expenses, sums.running(month).last!, sums.progress(month).spent, sums.year(2026, .expense).months.reduce(0, +)], [107, 107, 107, 107], "all of it on the last day")

    // The same with several countries, together and one at a time.
    book.wallets.append(.init(id: "india", name: "India", currency: .inr))
    add("ip", .expense, 850, "2026-12-03", wallet: "india"); add("in", .expense, 1700, "2026-12-26", wallet: "india", now: true); add("il", .expense, 8500, "2026-12-27", wallet: "india")
    for (country, amount) in [(nil, 130.0), ("IN", 2550), ("US", 100)] as [(String?, Double)] {
        let sums = DailySums(book, rates: rates, today: today, country: country), list = sums.entries(in: month)
        for figure in [sums.totals(list).expenses, sums.running(month)[20], sums.progress(month).spent, sums.year(2026, .expense).months.reduce(0, +), sums.slices(list, .expense)[0].amount] { near(figure, amount, "every page in \(country ?? "all")") }
    }

    // Added now for next month: in next month's pages, and nothing scheduled there.
    var ahead = DailyBook.fresh()
    ahead.wallets = [.init(id: "bank", name: "Bank", opening: 100)]
    ahead.entries = [.init(id: "a", amount: 30, wallet: "bank", category: "groceries", date: day("2027-01-05"), now: true), .init(id: "b", amount: 4, wallet: "bank", category: "groceries", date: day("2027-01-06"))]
    let next = DailySums(ahead, rates: rates, today: today), january = month.moved(1)
    same([next.totals(next.entries(in: month)).expenses, next.totals(next.entries(in: january)).expenses, next.running(january).last!, next.progress(january).spent], [0, 30, 30, 30], "January")
}

// Deleting a wallet
do {
    let today = day("2026-12-21"), rates = Rates(rupees: 85)
    func left(_ gone: String, _ kept: String, _ entry: DailyBook.Entry, _ other: DailyBook.Wallet) -> Double {
        var book = DailyBook.fresh()
        book.wallets = [.init(id: "bank", name: "Bank", opening: 1000), other]
        book.entries = [entry]
        book.remove(wallet: gone, today: today, rates: rates)
        same(book.entries.count, 0, "its transfers go too")
        return DailySums(book, rates: rates, today: today).balances()[kept]!
    }
    let vault = DailyBook.Wallet(id: "vault", name: "Vault", kind: .savings), india = DailyBook.Wallet(id: "india", name: "India", currency: .inr)
    func move(_ amount: Double, _ to: String, _ date: String, arrived: Double? = nil, now: Bool? = nil) -> DailyBook.Entry { .init(id: "t", type: .transfer, amount: amount, wallet: "bank", to: to, toAmount: arrived, category: "transfer", date: day(date), now: now) }
    near(left("vault", "bank", move(300, "vault", "2026-12-28"), vault), 1000, "a transfer that has not happened")
    near(left("bank", "vault", move(300, "vault", "2026-12-28"), vault), 0, "nor on the other side")
    near(left("vault", "bank", move(300, "vault", "2026-12-28", now: true), vault), 700, "one added now has happened")
    near(left("bank", "india", move(100, "india", "2026-12-01"), india), 8500, "dollars arrive as rupees")
    near(left("bank", "india", move(100, "india", "2026-12-01", arrived: 8300), india), 8300, "the amount that arrived")
}

// A wallet that becomes a debt: what the form shows, then what it saves. Nothing leaves the wallet as it is.
for (was, kind, now, shows, saves) in [(.spending, .debt, 500, 500, -500), (.spending, .debt, -500, 500, nil), (.debt, .debt, -500, 500, nil), (.debt, .debt, 20, -20, nil), (.debt, .spending, -500, -500, nil), (.spending, .savings, 500, 500, nil), (.spending, .debt, 0, 0, nil)] as [(DailyBook.Kind, DailyBook.Kind, Double, Double, Double?)] {
    same(kind.shown(now, was: was), shows, "\(was) to \(kind), \(now)")
    same(kind.wanted(shows, now: now), saves, "\(was) to \(kind), \(now), saved")
}
same(DailyBook.Kind.debt.wanted(80, now: nil), -80, "a new debt")

// The widget's figures are for one month, and say so once it is over.
do {
    let until = Period.month(holding: day("2026-12-21"), startDay: 1).over
    same(until, day("2027-01-01").local, "a month is over at the next midnight")
    var daily = Snapshot.Daily(title: "Left to spend", amount: "$5", detail: "", used: 0, until: until)
    same(daily.isOver(until.addingTimeInterval(-1)), false, "the last second of the month"); same(daily.isOver(until), true, "the first of the next")
    daily.until = nil
    same(daily.isOver(until), false, "a file from an earlier version")
}

// The admin changing a line: each currency's own digits, and an amount left alone goes back as it was.
do {
    let us = Locale(identifier: "en_US"), german = Locale(identifier: "de_DE")
    for (amount, money, shown) in [(12.345, "KWD", "12.345"), (12.345, "BHD", "12.345"), (12.345, "OMR", "12.345"), (12.347, "USD", "12.35"), (1500, "JPY", "1500"), (40, "USD", "40"), (1234.5, "XXX", "1234.5")] {
        same(ConsoleRules.shown(amount, money, us), shown, "\(amount) \(money)")
        same(ConsoleRules.amount(shown, first: shown, kept: amount, us), amount, "\(money) left alone keeps every digit")
    }
    same(ConsoleRules.amount("12.346", first: "12.345", kept: 12.345, us), 12.346, "a changed amount is the new one")
    same(ConsoleRules.shown(12.345, "KWD", german), "12,345", "a comma where the phone writes one")
    same(ConsoleRules.amount("12,346", first: "12,345", kept: 12.345, german), 12.346, "and it is read back as one")
    same(ConsoleRules.amount("", first: "", kept: 0, us), nil, "a new line needs an amount")
    same(ConsoleRules.amount("-5", first: "5", kept: 5, us), nil, "never below nothing")
}

// The first day of a year, before anything is in it.
do {
    let new = day("2027-01-01")
    same(new.newest(of: ["2026", "2024", "2025"]), "2026", "no 2027 yet: the newest one, not the one last opened")
    same(new.newest(of: ["2027", "2026"]), "2027", "2027 once it is there")
    same(new.newest(of: ["2028", "2026"]), "2026", "never one that has not begun")
    same(new.newest(of: ["2028"]), nil, "nor the only one")
    var old = DailyBook.fresh()
    old.settings.currency = .usd
    old.wallets = [.init(id: "in", name: "India", kind: .spending, icon: "creditcard.fill", color: "#3D7A9A", currency: .inr, opening: 0)]
    old.entries = [DailyBook.Entry(id: "d", type: .expense, amount: 8800, wallet: "in", category: "groceries", date: day("2026-12-31")), DailyBook.Entry(id: "j", type: .expense, amount: 9000, wallet: "in", category: "groceries", date: new)]
    var rates = Rates(["INR": 90]); rates.years = [2026: ["INR": 88]]; rates.months = ["2026-12": ["INR": 80]]
    let sums = DailySums(old, rates: rates, today: new)
    same(sums.years, [2027, 2026], "both years can be looked at")
    same(sums.year(2026, .expense, only: nil).months[11], 100, "last year keeps the rate set for it")
    same(sums.year(2027, .expense, only: nil).months[0], 100, "this year uses today's")
    let january = Period.month(holding: new, startDay: 1)
    same(january.start, new, "January begins")
    same(sums.progress(january).spent, 100, "and counts only its own")
    same(january.moved(-1), Period(start: day("2026-12-01"), end: day("2026-12-31")), "December is one step back")
}

// What the assistant's conversation leans on, kept and sent back as the website does
do {
    var thread = AssistantThread()
    same(thread.sent, ["pendingWrite": "", "before": ""], "a new conversation leans on nothing")
    thread.take(["output": "Which country?", "pendingWrite": "suggest a grocery budget"])
    same(thread.sent, ["pendingWrite": "suggest a grocery budget", "before": ""], "a question of ours is kept for \u{201C}usa\u{201D}")
    thread.take(["about": "how much did I spend this month?"])
    same(thread.sent, ["pendingWrite": "", "before": "how much did I spend this month?"], "the next answer replaces it, for \u{201C}and last month?\u{201D}")
    thread.take(["pendingWrite": NSNull(), "about": 5])
    same(thread, AssistantThread(), "anything odd, or nothing, ends the matter")
}

// Page colours: readable, kept when missing, and refused when they are not colours. The website's tests use the same darkened ones.
do {
    for (picked, drawn) in [("#FFFFFF", "#727272"), ("#FFD400", "#897200"), ("#FF0000", "#E20000"), ("#6B3F7A", "#6B3F7A"), ("#145C5F", "#145C5F"), ("#000000", "#000000")] {
        same(PageColour.darkened(picked), drawn, "\(picked) under white words")
    }
    for bad in ["", "red", "#FFF", "#12345G", "#1234567", "145C5F0", "#١٢٣٤٥٦", "#145C5F;}"] {
        same(PageColour.valid(bad), nil, "\(bad) is not a colour")
        var book = DailyBook.Settings(); book.budgetColor = bad; book.zakatColor = bad; book.budgetBody = bad
        same(book.pickedTop(.budget), "#8A5A12", "a bad top is the first one"); same(book.pickedTop(.zakat), "#232B58", "and so is zakat's")
        same(book.pickedRest(.budget), "#8A5A12", "a bad rest matches the top")
        let before = book; book.setTop(.family, bad); book.setRest(.family, bad); same(book, before, "a bad colour is never set")
    }
    same(PageColour.valid("#6b3f7a"), "#6B3F7A", "small letters are the same colour")
    same(DailyIcons.pages.count, 12, "twelve ready-made colours")
    for picked in DailyIcons.pages { same(PageColour.darkened(picked), picked, "\(picked) needs no darkening") }
    for picked in DailyIcons.pages + ["#FFFFFF", "#FFD400", "#FF0000", "#00FF00", "#0000FF", "#00FFFF", "#FF00FF", "#808080", "#000000"] {
        for (shades, minus, good, soft) in [(PageColour.light(picked), "#B3261E", "#1B7A5A", "#4F6264"), (PageColour.dark(picked), "#FF8F80", "#7DCEA0", "#A9BCBE")] {
            let night = shades.card != "#FFFFFF", name = "\(picked) by \(night ? "night" : "day")"
            check(PageColour.contrast("#FFFFFF", shades.fill) >= 4.5, "\(name): white on a fill")
            check(PageColour.contrast(shades.onAccent, shades.accent) >= 4.5, "\(name): words on a button")
            check(PageColour.contrast(shades.accent, shades.card) >= 4.5, "\(name): coloured words on a card")
            check(PageColour.contrast(shades.accent, shades.page) >= 4.5, "\(name): coloured words on the page")
            check(PageColour.contrast(minus, PageColour.mixed(shades.accent, shades.day, over: shades.card)) >= 4.5, "\(name): a day's figures")
            check(PageColour.contrast(good, shades.card) >= 4.5 && PageColour.contrast(minus, shades.card) >= 4.5, "\(name): amounts on a card")
            check(PageColour.contrast(soft, shades.card) >= 4.5 && PageColour.contrast(soft, shades.page) >= 4.5, "\(name): quiet words")
        }
    }

    // A book from before these colours, and from a website that does not know them.
    let old = try! JSONDecoder().decode(DailyBook.Settings.self, from: Data(##"{"currency":"USD","overviewColor":"#6B3F7A","budgetColor":"#8A5A12","walletsColor":"#2C5C78","decimals":true,"roundTotals":true,"expenseCategory":"other","incomeCategory":"income","transferCategory":"transfer"}"##.utf8))
    same(old.pickedRest(.overview), "#6B3F7A", "the rest matches the top until someone says otherwise")
    same([old.pickedTop(.family), old.pickedTop(.zakat)], ["#145C5F", "#232B58"], "Family and Zakat start as they look today")
    let sent = try! JSONSerialization.jsonObject(with: try! JSONEncoder().encode(old)) as! [String: Any]
    for key in ["familyColor", "zakatColor", "overviewBody", "budgetBody", "walletsBody", "familyBody", "zakatBody"] { check(sent[key] == nil, "\(key) is not sent when it never came, so the server keeps it") }

    // Two colours, matching again, and back to the original.
    var mine = old
    check(mine.matchesTop(.overview), "matching is the start")
    mine.match(.overview, false); same(mine.overviewBody, "#6B3F7A", "turned off, the page looks the same at first")
    mine.setRest(.overview, "#9a3f22"); same([mine.pickedTop(.overview), mine.pickedRest(.overview)], ["#6B3F7A", "#9A3F22"], "two colours")
    mine.setTop(.overview, "#FFD400"); same(mine.overviewColor, "#FFD400", "what was picked is what is kept")
    check(mine.top(.overview) != "#FFD400", "and it is darkened where it is drawn")
    mine.match(.overview, true); same(mine.overviewBody, "", "matching is sent as an empty word"); same(mine.pickedRest(.overview), "#FFD400", "and follows the top")
    for page in PageKind.allCases { mine.setTop(page, "#5A4FA3"); mine.setRest(page, "#7A2E4A"); same([mine.pickedTop(page), mine.pickedRest(page)], ["#5A4FA3", "#7A2E4A"], "\(page) takes its own") }
    let back = try! JSONDecoder().decode(DailyBook.Settings.self, from: try! JSONEncoder().encode(mine)); same(back, mine, "all ten are kept")
    mine.resetColours()
    same(PageKind.allCases.map(mine.pickedTop), ["#145C5F", "#8A5A12", "#2C5C78", "#145C5F", "#232B58"], "the first tops")
    same(PageKind.allCases.map(mine.pickedRest), Array(repeating: "#145C5F", count: 5), "over today's green")
    same(mine.expenseCategory, "other", "nothing else changes")
}

// Zakat from 2027 on: one's own accounts, and each choice as it is sent
do {
    let place = #""country":"IN","name":"India","flag":"🇮🇳","total":"₹4,20,000","other":"$4,751""#
    let account = #"{"id":"ppf","name":"PPF","icon":"","color":"","put":"₹4,20,000","worth":"₹4,20,000","invests":true,"unsure":false,"on":false}"#
    let text = """
    {"ok":true,"updatedAt":"v2","zakat":{"share":true,"can":true,"part":false,"cash":[{\(place),"rows":[]}],"invest":[],
     "fresh":{"in":[{\(place),"rows":[{"name":"Salary","icon":"","color":"","text":"₹10"}]}],"out":[],"away":[],"left":[{\(place)}]},
     "notCounted":[{"id":"retirement","name":"Retirement","countries":[{\(place),"worth":"₹4,20,000","worthOther":"$4,751","rows":[\(account),\(account)]}]}],
     "debts":[{\(place),"rows":[{"id":"loan","name":"House Loan","icon":"","color":"","type":"loan","owed":"₹9,00,000","off":"₹0","monthly":null,"all":false,"ask":true,"currency":"INR"}]}],
     "sent":[{"id":"s","name":"Sent to India","text":"$1,500","way":"USA to India","arrived":true}]}}
    """
    let got = try! JSONDecoder().decode(ZakatMine.Answer.self, from: Data(text.utf8)).zakat
    same(got.notCounted[0].words, "2 accounts, none included", "how many accounts are included")
    same(got.fresh?.in[0].rows[0].name, "Salary", "where new money came from")
    check(got.debts[0].rows[0].ask && got.debts[0].rows[0].monthly == nil, "a loan asks for its payment once")
    let closed = #"{"ok":true,"zakat":{"share":false,"can":false,"part":false,"cash":[],"invest":[],"fresh":null,"notCounted":[],"debts":[],"sent":[]}}"#
    check(try! JSONDecoder().decode(ZakatMine.Answer.self, from: Data(closed.utf8)).zakat.fresh == nil, "a year that cannot count this way still reads")

    func sent(_ choice: ZakatMine.Choice?) -> String { String(decoding: try! JSONSerialization.data(withJSONObject: ZakatMine.body(year: 2027, today: "2027-01-01", currency: "INR", choice), options: [.sortedKeys]), as: UTF8.self) }
    same(sent(nil), #"{"today":"2027-01-01","zakat":{"currency":"INR","year":2027}}"#, "only asking changes nothing")
    same(sent(.share(true)), #"{"today":"2027-01-01","zakat":{"change":{"share":true},"currency":"INR","year":2027}}"#, "a yes")
    same(sent(.include(["a", "b"], false)), #"{"today":"2027-01-01","zakat":{"change":{"include":{"on":false,"wallets":["a","b"]}},"currency":"INR","year":2027}}"#, "a whole country out again")
    same(sent(.debt(id: "l", type: "loan", monthly: 250, all: false)), #"{"today":"2027-01-01","zakat":{"change":{"debt":{"all":false,"monthly":250,"type":"loan","wallet":"l"}},"currency":"INR","year":2027}}"#, "a loan's payment")
    same(sent(.debt(id: "l", type: "card", monthly: nil, all: false)), #"{"today":"2027-01-01","zakat":{"change":{"debt":{"all":false,"monthly":null,"type":"card","wallet":"l"}},"currency":"INR","year":2027}}"#, "a card has none")
    same(sent(.sent(id: "s", arrived: false)), #"{"today":"2027-01-01","zakat":{"change":{"sent":{"arrived":false,"wallet":"s"}},"currency":"INR","year":2027}}"#, "money that went to somebody else")

    same([ZakatMine.off("$640"), ZakatMine.off("$0"), ZakatMine.off("₹0.00"), ZakatMine.off("-$5"), ZakatMine.off("")], ["\u{2212}$640", "$0", "₹0.00", "-$5", ""], "a minus only on what is taken off")
    same(ZakatMine.plain("-$15,000"), "$15,000", "and none where the words say which way")
    // This year's new money: left out with a minus, or counted without one.
    check(ZakatMine.newMoneyLine(total: "$30", off: "$30", counts: false) == ("Not counted yet", "\u{2212}$30"), "new money left out")
    check(ZakatMine.newMoneyLine(total: "$30", off: "$0", counts: true) == ("Counts too, as you chose", "$30"), "new money counted")
    check(ZakatMine.newMoneyLine(total: "$30", off: "$20", counts: false).value == "\u{2212}$20", "what was really taken off is shown")
    same([0.5, 1, 72, 100, 101].map { ZakatMine.percent($0) }, [nil, 1, 72, 100, nil], "a percentage of one's own")
    same(ZakatMine.percent(nil), nil, "and nothing typed is none")
}

print("\(passed) passed, \(failed) failed")
exit(failed == 0 ? 0 : 1)
