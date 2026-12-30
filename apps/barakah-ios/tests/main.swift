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
same(sums.totals(december), .init(income: 3000, expenses: 1920), "transfers are neither income nor expense")
let slices = sums.slices(december, .expense)
same(slices.map(\.name), ["Housing", "Lifestyle", "Food and drinks"], "biggest group first")
near(slices[0].amount, 1270, "group total")
same(slices[0].parts.map(\.id), ["rent", "electricity"], "categories inside")
same(sums.slices(december, .income).map(\.amount), [3000], "income slices")
same(sums.slices(december, .savings).count, 0, "Saved is a summary, not slices")
let line = sums.running(calendarMonth)
same(line.count, 31, "a point a day")
near(line[1], 1200, "after rent"); near(line[30], 1920, "by the end")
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
near(plan.other, 1420, "without a plan everything is other, except what is left out")
near(plan.left, 3000 - 400 - 200 - 1420, "left"); same(plan.daysLeft, 12, "today counts")
near(plan.perDay, 980 / 12, "per day"); near(plan.projection, plan.left, "no plan, same result")
book.budget.sections = [
    .init(id: "f", name: "Bills", fixed: true, lines: [.init(category: "rent", amount: 1200), .init(category: "internet", amount: 60)]),
    .init(id: "v", name: "Living", lines: [.init(category: "groceries", amount: 400)]),
]
plan = DailySums(book, rate: 85, today: now).progress(calendarMonth)
near(plan.planned, 1660, "planned"); near(plan.fixed, 1200, "fixed"); near(plan.variable, 150, "variable"); near(plan.other, 70, "other")
near(plan.stillToPay, 60, "internet is not paid yet"); near(plan.left, 920, "left after bills to come")
near(plan.projection, 920 - 250, "if all the food money is used")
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
smaller.remove(wallet: "pot"); smaller.remove(wallet: "pot")
let after = DailySums(smaller, rate: 85, today: now).balances()
near(after["bank"]!, before["bank"]!, "bank keeps its balance")
check(after["pot"] == nil && !smaller.entries.contains { $0.wallet == "pot" || $0.to == "pot" }, "nothing left of it")
smaller.remove(wallet: "bank")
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
    same(Set(junk.skipped.map(\.reason)), ["No amount"], "and said to have no amount")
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

// The App owner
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
    same(AppOwnerRules.paused(status: 423, message: "This household is paused. Ask the App owner."), "This household is paused. Ask the App owner.", "423 is a pause, with the server's words")
    same(AppOwnerRules.paused(status: 423, message: nil), "This household is paused. Ask the App owner.", "a pause without words")
    same(AppOwnerRules.paused(status: 401, message: "Sign in required"), nil, "401 is not a pause")
    same(AppOwnerRules.paused(status: 403, message: "x"), nil, "403 is not a pause")
    same(AppOwnerRules.pausedTitle("Your account is paused."), "Your account is paused", "one person paused")
    same(AppOwnerRules.pausedTitle("This household is paused. Ask the App owner."), "This household is paused", "the household paused")
    let now = Date(timeIntervalSince1970: 1_000_000)
    same(AppOwnerRules.left(until: now.addingTimeInterval(899), now: now), "14:59", "time left in a console sign-in")
    same(AppOwnerRules.left(until: now.addingTimeInterval(-5), now: now), "0:00", "never below nothing")
    same(AppOwnerRules.grantHours, [1, 24, 168], "an hour, a day or a week")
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
    check(ba.split(6000)?.cash == 2000 && ba.split(6000)?.invested == 4000, "cash and invested parts")
    check(ba.split(1000)?.cash == 1000 && ba.split(1000)?.invested == 0, "cash never more than the balance")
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
    same(link("transactions/fixed"), .transactions(kind: "fixed"), "a guide's fixed expenses")
    same(link("transactions/invest"), .transactions(kind: "invest"), "a guide's investments")
    same(link("transactions/nonsense"), .transactions(kind: nil), "an unknown kind changes nothing")
    same(link("assistant"), .assistant, "the island and the icon's menu")
    same(link("confirm"), .confirm, "Confirm on the island")
    same(link("zakat"), .page("zakat"), "the Zakat widget")
    same(link("activity"), .page("activity"), "Siri's Activity")
    same(link("page/security"), .page("security"), "a guide's page")
    same(link("page/appOwner"), .page("appOwner"), "the App owner's guide")
    same(link("more"), .more, "More")
    same(link("open?url=https%3A%2F%2Fexample.com%2F%3Finvite%3Dabc"), .web(URL(string: "https://example.com/?invite=abc")), "an invite link from an email")
    same(link("nowhere"), .web(nil), "an unknown link opens nothing")
    same(AppLink(URL(string: "https://example.com/x")!), .web(URL(string: "https://example.com/x")), "a web link is checked by the caller")
    // Every link Siri's "Open a screen" and the notifications make is one of the above.
    for place in ["daily", "daily/budget", "daily/wallets", "dashboard", "transactions", "assistant", "zakat", "activity"] {
        if case .web = link(place) { check(false, "\(place) must open a screen") } else { check(true, place) }
    }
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

// The App console's words, answers and checks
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

print("\(passed) passed, \(failed) failed")
exit(failed == 0 ? 0 : 1)
