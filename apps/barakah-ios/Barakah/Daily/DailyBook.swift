import Foundation

/// An amount as it is typed, with a little adding up: "12.50+3−1".
enum Typed {
    static var point: String { Locale.current.decimalSeparator ?? "." }

    /// Keeps only what can be read back, so the screen shows exactly what is saved.
    static func clean(_ text: String, digits: Int = 2, point: String = Typed.point) -> String {
        var out = "", whole = 0, cents: Int?
        for letter in text {
            if letter.isNumber, let digit = letter.wholeNumberValue, digit < 10 {
                if let used = cents { if used < digits { cents = used + 1; out += "\(digit)" } } else if whole < 10 { whole += 1; out += "\(digit)" }
            } else if String(letter) == point, cents == nil, digits > 0 {
                if whole == 0 { out += "0" }
                cents = 0
                out += point
            } else if "+-−".contains(letter), out.last.map({ !"+−".contains($0) }) ?? (letter != "+") {
                out += letter == "+" ? "+" : "−"
                (whole, cents) = (0, nil)
            }
        }
        return out
    }

    static func value(_ text: String, _ money: Money = .usd, point: String = Typed.point) -> Double? {
        number(text, point: point).map(money.coins)
    }
    /// The same before it is rounded to coins, for a rate.
    static func number(_ text: String, point: String = Typed.point) -> Double? {
        var sum = 0.0, part = "", sign = 1.0, any = false
        func end() { if let value = Double(part) { sum += sign * value; any = true }; part = "" }
        for letter in text {
            if letter == "+" || letter == "−" { end(); sign = letter == "+" ? 1 : -1 } else { part += String(letter) == point ? "." : String(letter) }
        }
        end()
        return any ? sum : nil
    }

    static func text(_ amount: Double, _ money: Money = .usd, point: String = Typed.point) -> String {
        let size = String(format: "%.\(money.digits)f", abs(amount)), none = "." + String(repeating: "0", count: money.digits)
        return (amount < 0 ? "−" : "") + (size.hasSuffix(none) ? String(size.dropLast(none.count)) : size.replacingOccurrences(of: ".", with: point))
    }
}

/// One person's everyday money, just as the server keeps it.
struct DailyBook: Codable, Equatable {
    enum Kind: String, Codable, CaseIterable, Identifiable {
        case spending, cash, savings, investing, retirement, children, debt, other
        /// Money put aside, not for everyday spending: moving money into one counts as moved to savings.
        static let putAside: Set<Kind> = [.savings, .investing, .retirement, .children]
        /// Kinds that can hold cash and investments together, such as a brokerage account.
        var holdsCash: Bool { [.investing, .retirement, .children].contains(self) }
        var id: Self { self }
        /// The stored word stays "investing", so every saved wallet and file still opens.
        var name: String { self == .investing ? "Investments" : rawValue.capitalized }

        /// What a wallet's form shows for its balance. A debt shows what is still to pay; a wallet that becomes one owes what it showed.
        func shown(_ balance: Double, was: Kind) -> Double { self != .debt ? balance : was == .debt ? 0 - balance : abs(balance) }
        /// The balance a form's amount stands for, or nil when that is what the wallet has already.
        func wanted(_ amount: Double, now: Double?) -> Double? {
            let wanted = self == .debt ? 0 - amount : amount
            return wanted == now ? nil : wanted
        }
    }

    struct Wallet: Codable, Equatable, Identifiable, Hashable {
        var id = DailyBook.newID()
        var name = ""
        var kind = Kind.spending
        var icon = "creditcard.fill"
        var color = "#3D7A9A"
        var currency = Money.usd
        /// Where it is, when that is not its currency's own country.
        var country: String?
        /// What was in it before its first entry. Below zero for money owed.
        var opening = 0.0
        var goal: Double?
        var inNetWorth = true
        var archived = false
        /// Which kind of investment is in it, by Barakah's own names. Nothing for everyday money.
        var invest: String?
        /// How much of an investing, retirement or children wallet is cash rather than in investments.
        var cash: Double?
        /// Money put into such a wallet before its transactions here. Nothing when nobody said, which is not zero.
        var start: Double?
        /// The day its worth was last typed.
        var valuedOn: Day?
        /// "Cash in it" on 1 January of a year, kept by the server and sent back as it came.
        var yearCash: [YearCash]?
        struct YearCash: Codable, Equatable, Hashable { var year: Int, cash: Double }
        /// Which of those two someone took out. The server keeps one that is only missing, as from an app that
        /// does not know it (`keepInvesting` in lib/dailyBook.js), so taking one out is said with null.
        private(set) var cleared: Set<String> = []
        var place: String { country ?? currency.home }

        init(
            id: String = DailyBook.newID(), name: String = "", kind: Kind = .spending, icon: String = "creditcard.fill", color: String = "#3D7A9A", currency: Money = .usd, country: String? = nil,
            opening: Double = 0, goal: Double? = nil, inNetWorth: Bool = true, archived: Bool = false, invest: String? = nil, cash: Double? = nil, start: Double? = nil, valuedOn: Day? = nil
        ) {
            (self.id, self.name, self.kind, self.icon, self.color, self.currency, self.country) = (id, name, kind, icon, color, currency, country)
            (self.opening, self.goal, self.inNetWorth, self.archived, self.invest, self.cash, self.start, self.valuedOn) = (opening, goal, inNetWorth, archived, invest, cash, start, valuedOn)
        }

        private enum CodingKeys: String, CodingKey { case id, name, kind, icon, color, currency, country, opening, goal, inNetWorth, archived, invest, cash, start, valuedOn, yearCash }
        func encode(to encoder: Encoder) throws {
            var box = encoder.container(keyedBy: CodingKeys.self)
            try box.encode(id, forKey: .id)
            try box.encode(name, forKey: .name)
            try box.encode(kind, forKey: .kind)
            try box.encode(icon, forKey: .icon)
            try box.encode(color, forKey: .color)
            try box.encode(currency, forKey: .currency)
            try box.encodeIfPresent(country, forKey: .country)
            try box.encode(opening, forKey: .opening)
            try box.encodeIfPresent(goal, forKey: .goal)
            try box.encode(inNetWorth, forKey: .inNetWorth)
            try box.encode(archived, forKey: .archived)
            try box.encodeIfPresent(invest, forKey: .invest)
            try box.encodeIfPresent(cash, forKey: .cash)
            if let start { try box.encode(start, forKey: .start) } else if cleared.contains("start") { try box.encodeNil(forKey: .start) }
            if let valuedOn { try box.encode(valuedOn, forKey: .valuedOn) } else if cleared.contains("valuedOn") { try box.encodeNil(forKey: .valuedOn) }
            try box.encodeIfPresent(yearCash, forKey: .yearCash)
        }

        /// Takes this wallet's place of an older copy of itself: what that one had and this one does not was taken out.
        mutating func replaces(_ old: Wallet?) {
            cleared = old?.cleared ?? []
            if start == nil, old?.start != nil { cleared.insert("start") }
            if valuedOn == nil, old?.valuedOn != nil { cleared.insert("valuedOn") }
        }
        /// Kinds that can hold cash and investments together, such as a brokerage account.
        var holdsCash: Bool { kind.holdsCash }
        /// The investment it counts as in Family: as marked, or by a kind that puts money aside to grow.
        var countsAs: String? { invest ?? (holdsCash ? DailySums.investingGuess(name) : nil) }
        /// What its worth is made of, when its owner said how much is cash: the cash, and what is in investments.
        func split(_ balance: Double) -> (cash: Double, inside: Double)? {
            guard holdsCash, let cash, cash >= 0 else { return nil }
            let part = min(cash, max(0, balance))
            return (part, max(0, balance - part))
        }
    }

    enum Flow: String, Codable, CaseIterable, Identifiable {
        case expense, income, savings
        var id: Self { self }
        var name: String { self == .expense ? "Expenses" : rawValue.capitalized }
        /// On the tabs: money moved into savings and investing wallets, not income or a saving made.
        var shown: String { self == .savings ? "Saved" : name }
    }

    struct Group: Codable, Equatable, Identifiable, Hashable {
        var id = DailyBook.newID()
        var name = ""
        var color = "#6B7FA8"
        var type = Flow.expense
    }

    struct Category: Codable, Equatable, Identifiable, Hashable {
        var id = DailyBook.newID()
        var name = ""
        var group = ""
        var icon = "tag.fill"
        /// Hidden from new entries. Old ones keep it.
        var removed: Bool?
    }

    enum EntryKind: String, Codable, CaseIterable, Identifiable {
        case expense, income, transfer
        var id: Self { self }
        var name: String { rawValue.capitalized }
    }

    struct Entry: Codable, Equatable, Identifiable, Hashable {
        var id = DailyBook.newID()
        var type = EntryKind.expense
        /// In the wallet's own currency.
        var amount = 0.0
        var wallet = ""
        var to: String?
        /// What arrived, when the other wallet is in another currency.
        var toAmount: Double?
        var category = ""
        var note = ""
        /// Left out of the budget.
        var off: Bool?
        var date = Day.today
        /// The bill that made it.
        var bill: String?
        /// Who last changed it and when, in seconds. The server fills these in.
        var by: String?
        var at: Double?
        /// Which import brought it in, so that import can be taken out on its own.
        var imp: String?
        /// "Add now": dated later but already in the wallets, as in Buddy. Without it a later date waits for its day.
        var now: Bool?

        /// Whether it is in the wallets on that day.
        func counts(by today: Day) -> Bool { date <= today || now == true }
    }

    /// One import, so it can be taken out again.
    struct Import: Codable, Equatable, Identifiable, Hashable {
        var id = DailyBook.newID()
        var name = ""
        var at = 0.0
        var added = 0
        var wallets: [String] = []
        var categories: [String] = []
        var groups: [String]?
        /// The day each wallet's start is for, and what this import moved it by, so taking it out puts it back.
        var openings: [Opening]?
        /// `start` is how far what was put in moved with it.
        struct Opening: Codable, Equatable, Hashable { var wallet: String, by: Double, day: Day; var start: Double? }
    }

    struct Bill: Codable, Equatable, Identifiable, Hashable {
        var id = DailyBook.newID()
        var type = EntryKind.expense
        var amount = 0.0
        var wallet = ""
        var to: String?
        var toAmount: Double?
        var category = ""
        var note = ""
        var off: Bool?
        var repeats = Repeats.month
        var start = Day.today
        var next = Day.today
        var by: String?
        var at: Double?

        func entry(on day: Day) -> Entry {
            // The same id on every phone, so two of them cannot add it twice.
            Entry(id: "\(id)-\(day)", type: type, amount: amount, wallet: wallet, to: to, toAmount: toAmount, category: category, note: note, off: off, date: day, bill: id)
        }
    }

    struct Line: Codable, Equatable, Identifiable, Hashable {
        var category: String
        var amount: Double
        var id: String { category }
    }

    struct Section: Codable, Equatable, Identifiable, Hashable {
        var id = DailyBook.newID()
        var name = ""
        /// Rent and bills, which come every month whatever happens.
        var fixed = false
        /// Whose money the limits are in, once there is more than one country.
        var country: String?
        var lines: [Line] = []
    }

    enum Insight: String, Codable, CaseIterable, Identifiable {
        case daily, breakdown, projection
        var id: Self { self }
        var name: String {
            switch self {
            case .daily: "Daily budget"
            case .breakdown: "Budget breakdown"
            case .projection: "Projection"
            }
        }
    }

    struct Budget: Codable, Equatable {
        var startDay = 1
        /// Count spending in categories that are not in the plan.
        var other = true
        /// Take money moved to savings, and debts paid, off what is left. Off by default: Budget is income less spending.
        var savings = false
        var debt = false
        /// Set once an older book has had those switched off (see `plainBudget`).
        var plain: Bool? = true
        var hidden: [Insight] = []
        var order: [Insight] = Insight.allCases
        var sections: [Section] = []

        /// Every insight once, whatever an older version saved.
        var insights: [Insight] { order.filter(Insight.allCases.contains) + Insight.allCases.filter { !order.contains($0) } }
    }

    struct Settings: Codable, Equatable {
        var currency = Money.usd
        var overviewColor = "#145C5F"
        var budgetColor = "#8A5A12"
        var walletsColor = "#2C5C78"
        var familyColor: String?
        var zakatColor: String?
        /// The rest of each page, empty where it matches the top. One the server never sent stays away here too, so a save cannot wipe it.
        var overviewBody: String?
        var budgetBody: String?
        var walletsBody: String?
        var familyBody: String?
        var zakatBody: String?
        var decimals = true
        var roundTotals = true
        var expenseCategory = "other"
        var incomeCategory = "income"
        var transferCategory = DailyBook.transferID
        var wallet: String?
        /// The countries someone chose, in their order.
        var countries: [String]?
        /// The countries whose totals Barakah gets by itself, with what was chosen when it was turned on.
        var sends: [Sending]?
        /// How investments reach Family. The server reads and changes it; here it is only kept.
        var invest: [InvestChoice]?
    }
    struct InvestChoice: Codable, Equatable { var country: String, from: Int; var kind, wallet, count, show: String? }
    struct Sending: Codable, Equatable {
        struct Choice: Codable, Equatable { var category: String, to: String }
        var country: String
        var from: Int
        var skip: [String]?
        var to: [Choice]?
    }

    /// What a wallet can hold, the same list as Barakah's investments.
    static let investing: [(id: String, name: String)] = [
        ("stocks", "Stocks / shares"), ("mutual-funds", "Mutual funds"), ("etf", "ETFs"), ("bonds", "Bonds"), ("gold", "Gold"), ("silver", "Silver"), ("nps", "NPS"), ("ppf", "PPF"),
        ("pf", "PF / EPF"), ("crypto", "Crypto"), ("401k", "401(k)"), ("ira", "IRA"), ("roth-ira", "Roth IRA"), ("hsa", "HSA"), ("529-plan", "529 plan"), ("health-insurance", "Health insurance"),
        ("term-insurance", "Term insurance"), ("critical-illness", "Critical illness insurance"), ("hdfc-sanchay-plus", "HDFC Life Sanchay Plus"), ("other", "Other"),
    ]

    private static let guesses: [(kind: String, words: Regex<Substring>)] = [
        ("roth-ira", /\broth\b/), ("529-plan", /\b529\b|college sav/), ("401k", /\b401\s?\(?k/), ("ira", /\bira\b/), ("hsa", /\bhsa\b/), ("crypto", /crypto|bitcoin|\bbtc\b/), ("gold", /\bgold\b/), ("silver", /\bsilver\b/),
        ("ppf", /\bppf\b/), ("pf", /\be?pf\b/), ("nps", /\bnps\b/), ("mutual-funds", /mutual|\bmf\b|\bsip\b/), ("etf", /\betfs?\b/), ("bonds", /\bbonds?\b/),
        ("stocks", /stock|share|broker|robinhood|etrade|zerodha|\b[ib]a\b/),
    ]
    /// The kind of investment a wallet's name points to, the same as on the website.
    static func investingGuess(_ name: String) -> String {
        let name = name.lowercased()
        if !name.contains(/\broth\b/), name.contains(/\b401\s?\(?k/) { return "401k" }
        return guesses.first { name.contains($0.words) }?.kind ?? "other"
    }

    /// Turns "Keep Family up to date" on for a country, with what was chosen when it was checked.
    mutating func keepSending(_ country: String, from year: Int, skip: Set<String>, to: [String: String]) {
        let before = settings.sends?.first { $0.country == country }
        stopSending(country)
        settings.sends = (settings.sends ?? []) + [Sending(
            country: country, from: min(year, before?.from ?? year), skip: skip.isEmpty ? nil : skip.sorted(),
            to: to.isEmpty ? nil : to.sorted { $0.key < $1.key }.map { Sending.Choice(category: $0.key, to: $0.value) }
        )]
    }
    mutating func stopSending(_ country: String) {
        let rest = (settings.sends ?? []).filter { $0.country != country }
        settings.sends = rest.isEmpty ? nil : rest
    }

    var version = 1
    var wallets: [Wallet] = []
    var groups: [Group] = []
    var categories: [Category] = []
    var entries: [Entry] = []
    var bills: [Bill] = []
    var imports: [Import]?
    var budget = Budget()
    var settings = Settings()

    static func newID() -> String {
        String(UUID().uuidString.replacingOccurrences(of: "-", with: "").prefix(14)).lowercased()
    }

    // MARK: - Finding things

    func wallet(_ id: String?) -> Wallet? { wallets.first { $0.id == id } }
    func category(_ id: String?) -> Category? { categories.first { $0.id == id } }
    /// Whether an entry can be saved: an amount above zero, a wallet and a category in this book, and for a
    /// transfer a second, different wallet. `arrived` is what came into the other wallet, when it was typed.
    /// The website and the server hold to the same (lib/assistant/daily.js).
    func canSave(_ entry: Entry, amount: Double?, arrived: Double? = nil) -> Bool {
        guard let amount, amount.isFinite, amount > 0, wallet(entry.wallet) != nil, category(entry.category) != nil else { return false }
        if entry.type == .transfer, wallet(entry.to) == nil || entry.to == entry.wallet { return false }
        if let arrived, !(arrived.isFinite && arrived > 0) { return false }
        return true
    }
    func group(of category: String?) -> Group? { self.category(category).flatMap { c in groups.first { $0.id == c.group } } }
    /// The longest note the server keeps. It counts as the website does, where an emoji is two or more.
    static let noteLimit = 200
    static func noteLength(_ note: String) -> Int { note.utf16.count }
    /// As much of a note as the server takes, never half a letter or emoji.
    static func fit(note: String) -> String {
        guard noteLength(note) > noteLimit else { return note }
        var kept = Substring(note.prefix(noteLimit))
        while kept.utf16.count > noteLimit { kept = kept.dropLast() }
        return String(kept)
    }
    static func noteFits(_ note: String) -> Bool { noteLength(note.trimmingCharacters(in: .whitespacesAndNewlines)) <= noteLimit }
    /// What shows under the field: nothing until the note is near its limit.
    static func noteCount(_ note: String) -> String? {
        let length = noteLength(note)
        guard length >= noteLimit - 40 else { return nil }
        if length > noteLimit { return "\(length) of \(noteLimit) characters. Take out \(length - noteLimit) to save." }
        return length == noteLimit ? "\(noteLimit) of \(noteLimit) characters. A note can't be longer." : "\(length) of \(noteLimit) characters"
    }
    func title(_ entry: Entry) -> String {
        entry.note.isEmpty ? category(entry.category)?.name ?? entry.type.name : entry.note
    }

    // MARK: - Countries

    /// The countries someone chose, and any other their wallets are in.
    var countries: [String] {
        var all: [String] = []
        for code in (settings.countries ?? []) + wallets.map(\.place) where !all.contains(code) { all.append(code) }
        return all.isEmpty ? [settings.currency.home] : all
    }
    /// A section made before there were countries belongs to the one that uses the totals' currency.
    func country(of section: Section) -> String {
        if let country = section.country { return country }
        let all = countries
        return all.first { Land.of($0).money == settings.currency } ?? all[0]
    }
    /// One section's limits in its own country's money.
    private func homeLines(_ section: Section, _ rates: Rates) -> [Line] {
        if section.country != nil { return section.lines }
        let money = Land.of(country(of: section)).money
        return section.lines.map { Line(category: $0.category, amount: rates.exchange($0.amount, settings.currency, money)) }
    }

    /// Writes down each country, so choosing another currency for totals moves nothing.
    mutating func settle(_ rates: Rates) {
        let list = countries
        for place in budget.sections.indices {
            let code = country(of: budget.sections[place]), money = Land.of(code).money
            budget.sections[place].lines = homeLines(budget.sections[place], rates).map { Line(category: $0.category, amount: money.coins($0.amount)) }
            budget.sections[place].country = code
        }
        for place in wallets.indices { wallets[place].country = wallets[place].place }
        settings.countries = list
    }

    /// What one country holds: its wallets, everything that touched them, and its limits. No country is everything.
    func inside(_ country: String?, _ rates: Rates) -> DailyBook {
        var book = self
        guard let country else {
            for place in budget.sections.indices {
                guard let own = budget.sections[place].country else { continue }
                book.budget.sections[place].lines = budget.sections[place].lines.map { Line(category: $0.category, amount: rates.exchange($0.amount, Land.of(own).money, settings.currency)) }
            }
            return book
        }
        book.wallets = wallets.filter { $0.place == country }
        let ids = Set(book.wallets.map(\.id))
        book.entries = entries.filter { ids.contains($0.wallet) || ($0.type == .transfer && ids.contains($0.to ?? "")) }
        book.bills = bills.filter { ids.contains($0.wallet) || ($0.type == .transfer && ids.contains($0.to ?? "")) }
        book.budget.sections = budget.sections.filter { self.country(of: $0) == country }.map { section in
            var section = section
            section.lines = homeLines(section, rates)
            return section
        }
        book.settings.currency = Land.of(country).money
        return book
    }

    /// Where a new entry starts.
    var usualWallet: Wallet? { usualWallet(in: nil) }
    func usualWallet(in country: String?) -> Wallet? {
        let open = wallets.filter { !$0.archived && (country == nil || $0.place == country) }
        return open.first { $0.id == settings.wallet } ?? open.first { $0.kind == .spending } ?? open.first
    }
    /// The one category every transfer has.
    static let transferID = "transfer"

    /// A transfer only moves money between your own wallets: never income, spending or a saving.
    /// Every transfer and repeating transfer gets the Transfer category, made if the book has none.
    /// The same rule as the website's `transfersAsTransfers`; safe to run every time.
    func transfersAsTransfers() -> DailyBook {
        var book = self
        if let at = book.categories.firstIndex(where: { $0.id == DailyBook.transferID }) {
            book.categories[at].removed = nil
        } else {
            // A book already at its limits is left as it is rather than made unsaveable.
            if book.categories.count >= 500 { return book }
            var group = book.groups.first { $0.type == .savings }
            if group == nil {
                if book.groups.count >= 60 { return book }
                let id = book.groups.contains { $0.id == "savings" } ? "transfers" : "savings"
                let made = Group(id: id, name: "Savings and transfers", color: "#3D7A9A", type: .savings)
                book.groups.append(made)
                group = made
            }
            book.categories.append(Category(id: DailyBook.transferID, name: "Transfer", group: group!.id, icon: "arrow.left.arrow.right"))
        }
        for i in book.entries.indices where book.entries[i].type == .transfer { book.entries[i].category = DailyBook.transferID }
        for i in book.bills.indices where book.bills[i].type == .transfer { book.bills[i].category = DailyBook.transferID }
        book.settings.transferCategory = DailyBook.transferID
        return book
    }

    /// Budget is income less spending. Books made before this took off money moved to savings and
    /// debts by default, so they are switched off once; turning either back on stays on.
    func plainBudget() -> DailyBook {
        var book = self
        if book.budget.plain == true { return book }
        book.budget.savings = false
        book.budget.debt = false
        book.budget.plain = true
        return book
    }

    /// Every rule a saved book is brought up to, the same as the website's `upgradeDaily`.
    func upgraded() -> DailyBook { transfersAsTransfers().plainBudget() }

    func usualCategory(_ type: EntryKind) -> String {
        if type == .transfer { return DailyBook.transferID }
        let wanted = type == .expense ? settings.expenseCategory : type == .income ? settings.incomeCategory : settings.transferCategory
        let open = categories.filter { $0.removed != true }
        return open.first { $0.id == wanted }?.id ?? open.first { $0.group == category(wanted)?.group }?.id ?? open.first?.id ?? wanted
    }

    /// Categories used most in the last 200 entries.
    func frequent(_ type: EntryKind, most: Int = 8) -> [Category] {
        var counts: [String: Int] = [:]
        for entry in entries.sorted(by: { $0.date > $1.date }).lazy.filter({ $0.type == type }).prefix(200) { counts[entry.category, default: 0] += 1 }
        return categories.filter { counts[$0.id] != nil && $0.removed != true }
            .sorted { (counts[$0.id]!, $1.name) > (counts[$1.id]!, $0.name) }.prefix(most).map { $0 }
    }

    // MARK: - Changes. Each one can safely be made twice.

    /// Shows totals in another currency. With one country, the plan's limits are converted to it.
    mutating func show(in currency: Money, _ rates: Rates) {
        let from = settings.currency
        guard currency != from else { return }
        if countries.count > 1 { settle(rates) } else {
            for place in budget.sections.indices {
                let own = budget.sections[place].country.map { Land.of($0).money } ?? from
                budget.sections[place].lines = budget.sections[place].lines.map { Line(category: $0.category, amount: currency.coins(rates.exchange($0.amount, own, currency))) }
                budget.sections[place].country = nil
            }
        }
        settings.currency = currency
    }

    mutating func put(_ entry: Entry) { Self.put(entry, in: &entries) }
    mutating func put(_ wallet: Wallet) {
        var wallet = wallet
        wallet.replaces(self.wallet(wallet.id))
        Self.put(wallet, in: &wallets)
    }

    /// What an investing wallet is worth today and how much of it is cash, saved together. What was put in stays as it is.
    mutating func value(_ id: String, worth: Double, cash: Double?, rates: Rates, today: Day) {
        guard var wallet = wallet(id) else { return }
        let moved = (DailySums(self, rates: rates, today: today).balances()[id] ?? 0) - wallet.opening
        (wallet.opening, wallet.cash, wallet.valuedOn) = (wallet.currency.coins(worth - moved), cash, today)
        put(wallet)
    }

    /// Keeps a wallet as its form left it.
    /// - Parameter worth: its balance when another was typed, or nothing when it is as it was.
    /// - Parameter putIn: all that was put in so far when that was typed, with nothing inside when it was emptied.
    mutating func keep(_ given: Wallet, worth: Double?, putIn: Double??, rates: Rates, today: Day) {
        var wallet = given
        let old = self.wallet(given.id), holds = wallet.holdsCash
        if let worth {
            // What was in it at the start moves, so its transactions stay as they are.
            let moved = old == nil ? 0 : (DailySums(self, rates: rates, today: today).balances()[wallet.id] ?? 0) - (old?.opening ?? 0)
            wallet.opening = wallet.currency.coins(worth - moved)
        } else { wallet.opening = old?.opening ?? wallet.opening }
        wallet.valuedOn = !holds ? nil : worth != nil ? today : old?.valuedOn
        wallet.start = holds ? old?.start : nil
        put(wallet)
        guard holds, let putIn else { return }
        wallet.start = putIn.map { DailySums(self, rates: rates, today: today).start($0, for: wallet) }
        put(wallet)
    }
    mutating func put(_ category: Category) { Self.put(category, in: &categories) }
    mutating func put(_ group: Group) { Self.put(group, in: &groups) }
    mutating func put(_ bill: Bill) { Self.put(bill, in: &bills) }
    mutating func put(_ section: Section) { Self.put(section, in: &budget.sections) }

    private static func put<T: Identifiable>(_ item: T, in list: inout [T]) {
        if let place = list.firstIndex(where: { $0.id == item.id }) { list[place] = item } else { list.append(item) }
    }

    /// Takes a wallet away with its entries. Money that moved to or from another
    /// wallet stays counted there, in that wallet's own currency, so no other balance changes.
    /// A transfer still waiting for its day never happened, so it counts nowhere.
    /// It is no longer a transfer to count, so what was put into the other wallet keeps it too.
    mutating func remove(wallet id: String, today: Day, rates: Rates) {
        guard wallet(id) != nil else { return }
        let sums = DailySums(self, rates: rates, today: today)
        var moved: [String: Double] = [:]
        for entry in entries where entry.type == .transfer && sums.hasCounted(entry) {
            if entry.to == id { moved[entry.wallet, default: 0] -= entry.amount }
            if entry.wallet == id, let to = entry.to { moved[to, default: 0] += sums.arrived(entry) }
        }
        for place in wallets.indices {
            guard let amount = moved[wallets[place].id] else { continue }
            let money = wallets[place].currency
            wallets[place].opening = money.coins(wallets[place].opening + amount)
            if let start = wallets[place].start { wallets[place].start = money.coins(start + amount) }
        }
        entries.removeAll { $0.wallet == id || $0.to == id }
        bills.removeAll { $0.wallet == id || $0.to == id }
        wallets.removeAll { $0.id == id }
        if settings.wallet == id { settings.wallet = nil }
    }

    /// Adds every bill that has come due, and moves each on to its next day.
    mutating func postBills(through today: Day) {
        for place in bills.indices {
            var left = 800
            while bills[place].next <= today, left > 0 {
                let bill = bills[place]
                put(bill.entry(on: bill.next))
                bills[place].next = bill.repeats.next(after: bill.next, start: bill.start)
                left -= 1
            }
        }
    }
    func hasDueBills(_ today: Day) -> Bool { bills.contains { $0.next <= today } }
}

// MARK: - Sums

/// The figures on every page, worked out once for a book and a rate.
struct DailySums {
    /// What the country on the screen holds, in its own money. All of it when none is chosen.
    let book: DailyBook
    let whole: DailyBook
    let rates: Rates
    let today: Day
    let countries: [String]
    /// Nothing means every country together.
    let country: String?
    private let here: Set<String>
    private let wallets: [String: DailyBook.Wallet]
    private let categories: [String: DailyBook.Category]
    private let groups: [String: DailyBook.Group]
    /// Each ended month's own rates, made once: a sum asks for them once per transaction.
    private let monthly: [Int: Rates]
    /// The same for the years whose rate is set in Family.
    private let yearly: [Int: Rates]
    /// Every wallet's balance, counted once for all the pages that ask.
    private var held: [String: Double] = [:]
    /// A page asks for the same month's list, sums and year again on every redraw, while scrolling or
    /// switching tabs. Each answer is worked out once and kept until the book, the rates or the day
    /// changes, which makes a new DailySums and so a new, empty store.
    private let kept = Kept()
    private final class Kept: @unchecked Sendable {
        private let lock = NSLock()
        private var answers: [AnyHashable: Any] = [:]
        func answer<T>(_ key: AnyHashable, _ work: () -> T) -> T {
            if let known = lock.withLock({ answers[key] }) as? T { return known }
            let made = work()
            lock.withLock { answers[key] = made }
            return made
        }
    }
    private struct Asked: Hashable { let what: String; var period: Period?; var number = 0; var flow = ""; var only = "" }

    init(_ book: DailyBook, rate: Double, today: Day) { self.init(book, rates: Rates(rupees: rate), today: today) }
    init(_ whole: DailyBook, rates: Rates, today: Day, country chosen: String? = nil) {
        let countries = whole.countries
        let country = countries.count > 1 ? chosen.flatMap { countries.contains($0) ? $0 : nil } : nil
        let book = whole.inside(country, rates)
        (self.book, self.whole, self.rates, self.today, self.countries, self.country) = (book, whole, rates, today, countries, country)
        here = Set(book.wallets.map(\.id))
        // A repeated id can only come from a damaged book, and must not crash the app.
        // Wallets elsewhere are still needed for money that crossed a border.
        wallets = Dictionary(whole.wallets.map { ($0.id, $0) }) { a, _ in a }
        categories = Dictionary(book.categories.map { ($0.id, $0) }) { a, _ in a }
        groups = Dictionary(book.groups.map { ($0.id, $0) }) { a, _ in a }
        var monthly: [Int: Rates] = [:]
        for key in rates.months.keys {
            let parts = key.split(separator: "-").compactMap { Int($0) }
            guard parts.count == 2 else { continue }
            monthly[parts[0] * 100 + parts[1]] = rates.on(year: parts[0], month: parts[1], today: (today.year, today.month))
        }
        self.monthly = monthly
        var yearly: [Int: Rates] = [:]
        for year in rates.years.keys { for month in 1...12 { yearly[year * 100 + month] = rates.totals(year: year, month: month, today: (today.year, today.month)) } }
        self.yearly = yearly
        held = count()
    }

    var currency: Money { book.settings.currency }

    func convert(_ amount: Double, from: Money, to: Money) -> Double { rates.exchange(amount, from, to) }
    /// Money that moved on a day, at that month's own rate once the month has ended. Balances use today's.
    func convert(_ amount: Double, from: Money, to: Money, on day: Day) -> Double {
        from == to ? amount : (monthly[day.year * 100 + day.month] ?? rates).exchange(amount, from, to)
    }
    /// The same for a total: a year whose rate is set in Family uses that rate. Balances never do, so they stay put.
    private func counted(_ amount: Double, from: Money, to: Money, on day: Day) -> Double {
        from == to ? amount : (yearly[day.year * 100 + day.month] ?? monthly[day.year * 100 + day.month] ?? rates).exchange(amount, from, to)
    }
    /// Money that came from another country counts as what arrived.
    func cameIn(_ entry: DailyBook.Entry) -> Bool { country != nil && entry.type == .transfer && !here.contains(entry.wallet) }
    /// In the wallet's own currency, or in this country's when it came from another.
    func entryText(_ entry: DailyBook.Entry) -> String {
        let decimals = book.settings.decimals
        if cameIn(entry) { return (wallets[entry.to ?? ""]?.currency ?? currency).text(arrived(entry), decimals: decimals) }
        return (wallets[entry.wallet]?.currency ?? currency).text(entry.amount, decimals: decimals)
    }
    /// In the currency Daily shows.
    func worth(_ entry: DailyBook.Entry) -> Double {
        if cameIn(entry) { return counted(arrived(entry), from: wallets[entry.to ?? ""]?.currency ?? currency, to: currency, on: entry.date) }
        return counted(entry.amount, from: wallets[entry.wallet]?.currency ?? currency, to: currency, on: entry.date)
    }

    /// With every country together the amounts are converted, so cents and paise would only be noise.
    private var mixed: Bool { countries.count > 1 && country == nil }
    func text(_ amount: Double) -> String { currency.text(amount, decimals: book.settings.decimals && !mixed) }
    func total(_ amount: Double) -> String { currency.text(amount, decimals: !book.settings.roundTotals && book.settings.decimals && !mixed) }

    // MARK: Wallets

    /// Each wallet's balance today, in its own currency. Entries dated later wait for their day, unless added now.
    func balances() -> [String: Double] { held }

    private func count() -> [String: Double] {
        var all = Dictionary(book.wallets.map { ($0.id, $0.opening) }) { a, _ in a }
        for entry in book.entries where entry.counts(by: today) {
            switch entry.type {
            case .expense: all[entry.wallet]? -= entry.amount
            case .income: all[entry.wallet]? += entry.amount
            case .transfer:
                all[entry.wallet]? -= entry.amount
                if let to = entry.to { all[to]? += arrived(entry) }
            }
        }
        return all
    }

    func arrived(_ entry: DailyBook.Entry) -> Double {
        if let amount = entry.toAmount { return amount }
        return convert(entry.amount, from: wallets[entry.wallet]?.currency ?? currency, to: wallets[entry.to ?? ""]?.currency ?? currency, on: entry.date)
    }

    // MARK: Investing, retirement and children wallets

    /// What was put in, what it is worth now, its cash and its gain. What nobody said stays nothing:
    /// it is never guessed, and never counted as zero.
    struct Invested: Equatable {
        var worth = 0.0
        var putIn, gain: Double?
        /// The gain as a part of what is invested, when that is above zero. Cash neither gains nor loses, so it is left out.
        var percent: Double?
        /// The worth without cash that waits. Where the cash is not known, all of it.
        var stake = 0.0
        /// What was put in without cash that waits. Nothing when the cash is not known, or nothing is invested now.
        var cost: Double?
        var cash, inside: Double?
        var updated: Day?

        fileprivate init(_ money: Money, worth: Double, putIn: Double?, split: (cash: Double, inside: Double)?, against: Double? = nil, stake: Double? = nil, waiting: Double? = nil, updated: Day? = nil) {
            self.worth = money.coins(worth)
            let waiting = waiting ?? split?.cash ?? 0
            self.stake = money.coins(stake ?? (self.worth - (split?.cash ?? 0)))
            self.putIn = putIn.map(money.coins)
            if let put = self.putIn {
                let gain = money.coins(money.coins(against ?? worth) - put)
                self.gain = gain
                // With nothing invested now, or more waiting than was put in, there is no cost to say.
                let spent = money.coins(put - money.coins(waiting))
                let part = split == nil || money.coins((against ?? worth) - waiting) > 0 ? spent : 0
                if part > 0 { percent = gain / part; if split != nil { cost = part } }
            }
            (cash, inside) = (split.map { money.coins($0.cash) }, split.map { money.coins($0.inside) })
            self.updated = updated
        }

        /// The words for a gain, the same in both apps.
        static func word(_ gain: Double) -> String { gain > 0 ? "Gain" : gain < 0 ? "Loss" : "No change" }
        /// A share as people read it: "10%", "12.5%", "under 0.1%".
        static func share(_ part: Double) -> String {
            let tenths = (abs(part) * 1000).rounded()
            guard tenths > 0 else { return part == 0 ? "0%" : "under 0.1%" }
            return (tenths / 10).formatted(.number.precision(.fractionLength(0...1)).locale(Locale(identifier: "en_US"))) + "%"
        }
        /// "Updated 12 Dec 2026".
        static func updated(_ day: Day) -> String {
            "Updated \(day.day) \(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][day.month - 1]) \(day.year)"
        }
    }
    /// Several wallets together, at today's rates, in this page's currency. What was put in, and the gain, are
    /// from the wallets that have it: `known` of `count`. `cashKnown` of them say how much is cash.
    struct Together: Equatable {
        let each: [String: Invested]
        let all: Invested
        let count: Int, known: Int, cashKnown: Int
        /// "2 of 5 wallets have what you put in", when some do not.
        var knownText: String? { known < count ? "\(known) of \(count) wallets \(known == 1 ? "has" : "have") what you put in" : nil }
        /// The same for cash. Nothing when no wallet says.
        var cashText: String? { cashKnown > 0 && cashKnown < count ? "\(cashKnown) of \(count) wallets \(cashKnown == 1 ? "says" : "say") how much is cash. The rest counts as invested." : nil }
    }

    /// Income an investment makes by itself, by its category's name: gain, never money put in. The same words as `isGrowth` in book.js.
    private static let grown = try! NSRegularExpression(pattern: "(?<![A-Za-z0-9_])(?:interest|dividends?|profits?|capital gains?|investments?|investing)(?![A-Za-z0-9_])", options: .caseInsensitive)
    static func isGrowth(_ name: String) -> Bool { grown.firstMatch(in: name, range: NSRange(name.startIndex..., in: name)) != nil }

    /// The same rules as `investing` in the website's book.js: change both together.
    func investing(_ list: [DailyBook.Wallet]? = nil) -> Together {
        let own = (list ?? book.wallets).filter(\.holdsCash)
        let put = putIn(Dictionary(own.compactMap { w in w.start.map { (w.id, $0) } }) { a, _ in a })
        let each = Dictionary(own.map { w in
            let worth = w.currency.coins(held[w.id] ?? 0)
            return (w.id, Invested(w.currency, worth: worth, putIn: put[w.id], split: w.split(worth), updated: w.valuedOn))
        }) { a, _ in a }
        func sum(_ some: [DailyBook.Wallet], _ part: (Invested) -> Double?) -> Double {
            some.reduce(0) { $0 + convert(each[$1.id].flatMap(part) ?? 0, from: $1.currency, to: currency) }
        }
        let said = own.filter { put[$0.id] != nil }, split = own.filter { each[$0.id]?.cash != nil }
        let all = Invested(
            currency, worth: sum(own) { $0.worth }, putIn: said.isEmpty ? nil : sum(said) { $0.putIn },
            split: split.isEmpty ? nil : (sum(split) { $0.cash }, sum(split) { $0.inside }), against: sum(said) { $0.worth }, stake: sum(own) { $0.stake }, waiting: sum(said) { $0.cash }
        )
        return Together(each: each, all: all, count: own.count, known: said.count, cashKnown: split.count)
    }

    /// Every investing wallet, or one kind of them, counted once for the pages that ask on each redraw.
    func investing(of kind: DailyBook.Kind?) -> Together {
        kept.answer(Asked(what: "investing", only: kind?.rawValue ?? "")) { investing(book.wallets.filter { kind == nil || $0.kind == kind }) }
    }

    /// What to store as put in before a wallet's transactions, when all of it so far comes to `typed`.
    func start(_ typed: Double, for wallet: DailyBook.Wallet) -> Double {
        let money = wallet.currency
        return money.coins(typed - money.coins(putIn([wallet.id: 0])[wallet.id] ?? 0))
    }

    /// Adds transfers in, less transfers out, and income that is not the investment's own. Spending there, such as a fee, is not taken off.
    /// - Parameter before: only what happened before that day, for a file that starts then, or nothing for everything up to today.
    /// A file rounds each amount that was converted, as its other amounts are.
    func putIn(_ starts: [String: Double], before: Day? = nil) -> [String: Double] {
        guard !starts.isEmpty else { return [:] }
        var all = starts
        let grown = Set(book.categories.filter { Self.isGrowth($0.name) }.map(\.id))
        for entry in book.entries where entry.counts(by: today) && before.map({ entry.date < $0 }) ?? true {
            if entry.type == .transfer {
                all[entry.wallet]? -= entry.amount
                if let to = entry.to, all[to] != nil { all[to]! += before == nil ? arrived(entry) : entry.toAmount ?? (wallets[to]?.currency ?? currency).coins(arrived(entry)) }
            } else if entry.type == .income, !grown.contains(entry.category) { all[entry.wallet]? += entry.amount }
        }
        return all
    }

    /// - Parameter kind: one kind of wallet, or net worth across all of them.
    /// Every wallet of a kind, and how much of that is left out of net worth. Cash that waits in Investments counts as Cash:
    /// `waiting` is how much moved there. Retirement and Children keep theirs, since it is not free to spend.
    func kindTotal(_ kind: DailyBook.Kind) -> (all: Double, outside: Double, waiting: Double) {
        let balances = balances()
        let list = book.wallets.filter { $0.kind == kind }
        func of(_ some: [DailyBook.Wallet]) -> Double { some.reduce(0) { $0 + convert(balances[$1.id] ?? 0, from: $1.currency, to: currency) } }
        func waits(_ some: [DailyBook.Wallet]) -> Double { some.reduce(0) { $0 + convert($1.split(balances[$1.id] ?? 0)?.cash ?? 0, from: $1.currency, to: currency) } }
        let ready = kind == .cash || kind == .investing ? book.wallets.filter { $0.kind == .investing } : [], sign = kind == .cash ? 1.0 : -1.0
        let moved = sign * waits(ready), movedOut = sign * waits(ready.filter { !$0.inNetWorth })
        return (of(list) + moved, of(list.filter { !$0.inNetWorth }) + movedOut, abs(moved))
    }

    /// Net worth, or with `everything` the wallets left out of net worth too, such as retirement.
    /// Never Other ones: money already sent or paid out is gone, not held.
    func worth(of kind: DailyBook.Kind? = nil, everything: Bool = false) -> Double {
        let balances = balances()
        return book.wallets.filter { ($0.inNetWorth || (everything && $0.kind != .other)) && (kind == nil || $0.kind == kind) }
            .reduce(0) { $0 + convert(balances[$1.id] ?? 0, from: $1.currency, to: currency) }
    }

    // MARK: Lists

    /// Whether an entry is in the totals yet: its day has come, or it was added now. Every total here asks this.
    func hasCounted(_ entry: DailyBook.Entry) -> Bool { entry.counts(by: today) }

    /// Everything dated in a period, with what still waits for its day, for lists.
    func entries(in period: Period) -> [DailyBook.Entry] {
        kept.answer(Asked(what: "entries", period: period)) { book.entries.filter { period.contains($0.date) } }
    }

    struct Totals: Equatable {
        var income = 0.0, expenses = 0.0
        var left: Double { income - expenses }
    }

    func totals(_ entries: [DailyBook.Entry]) -> Totals {
        entries.reduce(into: Totals()) { sum, entry in
            guard hasCounted(entry) else { return }
            if entry.type == .income { sum.income += worth(entry) }
            if entry.type == .expense { sum.expenses += worth(entry) }
        }
    }

    /// Money put into savings or investing wallets, less what was taken out again.
    func saved(_ entry: DailyBook.Entry) -> Double { moved(entry, .savings) }
    private func moved(_ entry: DailyBook.Entry, _ kind: DailyBook.Kind) -> Double {
        guard entry.type == .transfer else { return 0 }
        // Money put aside is savings whether it waits in a savings wallet or is invested.
        let kinds: Set<DailyBook.Kind> = kind == .savings ? DailyBook.Kind.putAside : [kind]
        func isKind(_ id: String) -> Bool { (country == nil || here.contains(id)) && wallets[id].map { kinds.contains($0.kind) } == true }
        let into = isKind(entry.to ?? ""), from = isKind(entry.wallet)
        return into == from ? 0 : into ? worth(entry) : -worth(entry)
    }

    // MARK: Overview

    struct Slice: Identifiable, Equatable {
        let id: String, name: String, icon: String, color: String
        let amount: Double
        var parts: [Slice] = []
    }

    /// Where money went, biggest first: groups with their categories inside.
    func slices(_ entries: [DailyBook.Entry], _ flow: DailyBook.Flow) -> [Slice] {
        var sums: [String: Double] = [:]
        for entry in entries where hasCounted(entry) {
            switch flow {
            case .expense: if entry.type == .expense { sums[entry.category, default: 0] += worth(entry) }
            case .income: if entry.type == .income { sums[entry.category, default: 0] += worth(entry) }
            // By the wallet it went to, which says more than the category.
            // Saved is income less spending, shown as a summary, not slices.
            case .savings: break
            }
        }
        if flow == .savings { return [] }
        let byGroup = Dictionary(grouping: sums) { categories[$0.key]?.group ?? "" }
        return byGroup.map { id, items in
            let group = groups[id], color = DailyIcons.lively(group?.color)
            let parts = items.map { Slice(id: $0.key, name: categories[$0.key]?.name ?? "Other", icon: categories[$0.key]?.icon ?? "tag.fill", color: color, amount: $0.value) }.sorted(by: Self.bigger)
            return Slice(id: id, name: group?.name ?? "Other", icon: parts.first?.icon ?? "tag.fill", color: color, amount: items.reduce(0) { $0 + $1.value }, parts: parts)
        }.filter { $0.amount > 0.004 }.sorted(by: Self.bigger)
    }
    private static func bigger(_ a: Slice, _ b: Slice) -> Bool { (b.amount, a.name) < (a.amount, b.name) }

    /// What had been spent by the end of each day. Money added now for a later day is spent today.
    func running(_ period: Period) -> [Double] {
        kept.answer(Asked(what: "running", period: period)) {
            var days = [Double](repeating: 0, count: period.length)
            for entry in entries(in: period) where entry.type == .expense && hasCounted(entry) {
                days[period.start.days(to: entry.date > today && today >= period.start ? today : entry.date)] += worth(entry)
            }
            var sum = 0.0
            return days.map { sum += $0; return sum }
        }
    }

    /// The same for a usual period: the mean of earlier ones since the first entry.
    func usual(_ period: Period, _ earlier: [Period]) -> [Double] {
        guard let first = book.entries.map(\.date).min() else { return [] }
        let whole = earlier.filter { $0.start >= first || $0.contains(first) }.map(running)
        guard !whole.isEmpty else { return [] }
        return (0..<period.length).map { day in
            whole.reduce(0) { $0 + $1[min(day, $1.count - 1)] } / Double(whole.count)
        }
    }

    struct Coming: Identifiable, Equatable {
        let entry: DailyBook.Entry
        let bill: DailyBook.Bill?
        var id: String { entry.id }
    }

    /// Bills and entries dated ahead, soonest first.
    func upcoming(days: Int) -> [Coming] { kept.answer(Asked(what: "upcoming", number: days)) { comingUp(days) } }
    private func comingUp(_ days: Int) -> [Coming] {
        let end = today.adding(days: days)
        var list = book.entries.filter { !$0.counts(by: today) && $0.date <= end }.map { Coming(entry: $0, bill: nil) }
        for bill in book.bills {
            var day = bill.next
            while day <= end {
                if day > today { list.append(Coming(entry: bill.entry(on: day), bill: bill)) }
                day = bill.repeats.next(after: day, start: bill.start)
            }
        }
        return list.sorted { ($0.entry.date, $0.id) < ($1.entry.date, $1.id) }
    }

    // MARK: Whole years

    /// What an entry adds to spending, income or savings.
    func counts(_ entry: DailyBook.Entry, _ flow: DailyBook.Flow) -> Double {
        switch flow {
        case .expense: entry.type == .expense ? worth(entry) : 0
        case .income: entry.type == .income ? worth(entry) : 0
        // What was saved: income less spending. Transfers never count.
        case .savings: entry.type == .income ? worth(entry) : entry.type == .expense ? -worth(entry) : 0
        }
    }
    /// The category an entry is listed under; for Saved, one bucket.
    func place(_ entry: DailyBook.Entry, _ flow: DailyBook.Flow) -> String {
        flow == .savings ? "saved" : entry.category
    }

    struct Year: Equatable {
        /// January to December, and the same months a year earlier.
        var months = [Double](repeating: 0, count: 12), before = [Double](repeating: 0, count: 12)
        /// The year before, up to the same day. All of it once the year is over.
        var beforeByNow = 0.0
        var count = 0
        var total: Double { months.reduce(0, +) }
        var totalBefore: Double { before.reduce(0, +) }
    }

    /// A calendar year next to the one before it, up to today.
    /// - Parameter only: one category or savings wallet, or nothing for all of them.
    func year(_ year: Int, _ flow: DailyBook.Flow, only: String? = nil) -> Year {
        kept.answer(Asked(what: only == nil ? "year" : "yearOnly", number: year, flow: flow.rawValue, only: only ?? "")) { wholeYear(year, flow, only: only) }
    }
    private func wholeYear(_ year: Int, _ flow: DailyBook.Flow, only: String?) -> Year {
        var sum = Year()
        let cut = year == today.year ? Day(year - 1, today.month, min(today.day, Day.length(year - 1, today.month))) : Day(year - 1, 12, 31)
        for entry in book.entries where entry.counts(by: today) && (entry.date.year == year || entry.date.year == year - 1) {
            // The cheap question first: one category's row must not convert every other category's money.
            guard only == nil || place(entry, flow) == only else { continue }
            let amount = counts(entry, flow)
            guard amount != 0 else { continue }
            if entry.date.year == year { sum.months[entry.date.month - 1] += amount; sum.count += 1 } else {
                sum.before[entry.date.month - 1] += amount
                if entry.date <= cut { sum.beforeByNow += amount }
            }
        }
        return sum
    }

    /// Years with entries up to today, newest first, and always this one.
    var years: [Int] { Set(book.entries.lazy.filter { $0.counts(by: today) }.map(\.date.year)).union([today.year]).sorted(by: >) }

    // MARK: Into the shared ledger

    /// The kind of investment a wallet's name points to. The same words as `investingGuess` in the website's book.js.
    static func investingGuess(_ name: String) -> String {
        let name = name.lowercased(), all = NSRange(name.startIndex..., in: name)
        return guesses.first { $0.words.firstMatch(in: name, range: all) != nil }?.kind ?? "other"
    }
    private static let guesses: [(kind: String, words: NSRegularExpression)] = [
        ("roth-ira", #"\broth\b"#), ("529-plan", #"\b529\b|college sav"#), ("401k", #"\b401\s?\(?k"#), ("ira", #"\bira\b"#), ("hsa", #"\bhsa\b"#), ("crypto", #"crypto|bitcoin|\bbtc\b"#),
        ("gold", #"\bgold\b"#), ("silver", #"\bsilver\b"#), ("ppf", #"\bppf\b"#), ("pf", #"\be?pf\b"#), ("nps", #"\bnps\b"#), ("mutual-funds", #"mutual|\bmf\b|\bsip\b"#),
        ("etf", #"\betfs?\b"#), ("bonds", #"\bbonds?\b"#), ("stocks", #"stock|share|broker|robinhood|etrade|zerodha|\b[ib]a\b"#),
    ].map { ($0.0, try! NSRegularExpression(pattern: $0.1.replacingOccurrences(of: "\\b", with: "(?:(?<![a-z0-9_])(?=[a-z0-9_])|(?<=[a-z0-9_])(?![a-z0-9_]))"))) }

    struct SendLine: Encodable, Equatable { let category: String, name: String, group: String, amount: Double }

    enum Sent: String, CaseIterable, Identifiable {
        case income, expense, invest
        var id: Self { self }
        var name: String { switch self { case .income: "Income"; case .expense: "Expenses"; case .invest: "Investments" } }
    }
    struct Ask { let country: String, type: Sent, period: String, lines: [SendLine] }

    /// One total for each category, from the wallets in one country and in its money.
    /// Investments are what was moved into wallets marked as one, less what came out again.
    /// - Parameter month: 1 to 12, or nothing for the whole year.
    /// - Parameter marked: which wallets those are while someone is still choosing, a kind for each wallet id.
    func sendLines(_ type: Sent, in country: String, year: Int, month: Int?, marked: [String: String]? = nil) -> [SendLine] {
        var sums: [String: Double] = [:]
        let home = Land.of(country).money
        func here(_ id: String?) -> DailyBook.Wallet? { wallets[id ?? ""].flatMap { $0.place == country ? $0 : nil } }
        func kind(_ wallet: DailyBook.Wallet?) -> String? {
            guard let wallet else { return nil }
            return marked == nil ? wallet.countsAs : marked?[wallet.id]
        }
        for entry in whole.entries where entry.counts(by: today) && entry.date.year == year && (month == nil || entry.date.month == month) {
            if type != .invest {
                guard entry.type.rawValue == type.rawValue, let wallet = here(entry.wallet) else { continue }
                sums[entry.category, default: 0] += convert(entry.amount, from: wallet.currency, to: home, on: entry.date)
            } else if entry.type == .transfer {
                let from = here(entry.wallet), to = here(entry.to)
                // Moving money from one investment to another invests nothing new.
                let out = kind(from), into = kind(to)
                if out != nil, into != nil { continue }
                if let to, let kind = into { sums[kind, default: 0] += convert(arrived(entry), from: to.currency, to: home, on: entry.date) }
                if let from, let kind = out { sums[kind, default: 0] -= convert(entry.amount, from: from.currency, to: home, on: entry.date) }
            }
        }
        return sums.map { id, amount in
            type == .invest ? SendLine(category: "invest-\(id)", name: DailyBook.investing.first { $0.id == id }?.name ?? "Other", group: "", amount: home.coins(amount))
                : SendLine(category: id, name: categories[id]?.name ?? "Other", group: categories[id]?.group ?? "", amount: home.coins(amount))
        }.filter { $0.amount > 0 }.sorted { ($1.amount, $0.name, $0.category) < ($0.amount, $1.name, $1.category) }
    }
    /// What was moved into each wallet of a country, less what was moved out, in the money of the country.
    func movedInto(_ country: String, year: Int, month: Int?) -> [String: Double] {
        var sums: [String: Double] = [:]
        let home = Land.of(country).money
        for entry in whole.entries where entry.type == .transfer && entry.counts(by: today) && entry.date.year == year && (month == nil || entry.date.month == month) {
            if let to = wallets[entry.to ?? ""], to.place == country { sums[to.id, default: 0] += convert(arrived(entry), from: to.currency, to: home, on: entry.date) }
            if let from = wallets[entry.wallet], from.place == country { sums[from.id, default: 0] -= convert(entry.amount, from: from.currency, to: home, on: entry.date) }
        }
        return sums.mapValues(home.coins)
    }
    func asks(_ country: String, year: Int, month: Int?, marked: [String: String]? = nil) -> [Ask] {
        // Investments go in by themselves once their person chose how they count.
        Sent.allCases.filter { $0 != .invest || !(whole.settings.invest ?? []).contains { $0.country == country } }.map { Ask(country: country, type: $0, period: month.map { String(format: "%d-%02d", year, $0) } ?? String(year), lines: sendLines($0, in: country, year: year, month: month, marked: marked)) }
    }

    // MARK: Budget

    struct Progress: Equatable {
        /// How much of this month's spending money is still left, from 0 to 1. Budget's gauge and the widget's bar both draw this.
        var share: Double {
            let start = income - savings - debt
            return start > 0 ? min(1, max(0, left / start)) : 0
        }
        struct Line: Identifiable, Equatable {
            let category: String
            let planned: Double, spent: Double
            var left: Double { planned - spent }
            var id: String { category }
        }
        struct Section: Identifiable, Equatable {
            let id: String, name: String, fixed: Bool
            let lines: [Line]
            var planned: Double { lines.reduce(0) { $0 + $1.planned } }
            var spent: Double { lines.reduce(0) { $0 + $1.spent } }
        }

        let sections: [Section]
        /// Spending outside the plan, by category.
        let others: [Line]
        let income: Double, savings: Double, debt: Double
        /// For information: money moved into and back out of savings and investing.
        let toSavings: Double, fromSavings: Double
        let daysLeft: Int

        var other: Double { others.reduce(0) { $0 + $1.spent } }
        var planned: Double { sections.reduce(0) { $0 + $1.planned } }
        var fixed: Double { sections.filter(\.fixed).reduce(0) { $0 + $1.spent } }
        var variable: Double { sections.filter { !$0.fixed }.reduce(0) { $0 + $1.spent } }
        var spent: Double { fixed + variable + other }
        /// Fixed costs in the plan that have not been paid yet.
        var stillToPay: Double { sections.filter(\.fixed).flatMap(\.lines).reduce(0) { $0 + max(0, $1.left) } }
        /// After everything spent, saved, paid off or still owed to fixed costs.
        var left: Double { income - savings - debt - spent - stillToPay }
        var perDay: Double { daysLeft > 0 ? max(0, left) / Double(daysLeft) : 0 }
        /// How the period ends if every plan is used up in full.
        var projection: Double { left - sections.filter { !$0.fixed }.flatMap(\.lines).reduce(0) { $0 + max(0, $1.left) } }
    }

    /// Each country's plan in its own money, then together.
    private func together(_ period: Period) -> Progress {
        let rules = book.budget, list = entries(in: period).filter { $0.off != true && hasCounted($0) }
        var sections: [Progress.Section] = [], extra: [String: Double] = [:]
        for code in countries {
            let own = DailySums(whole, rates: rates, today: today, country: code), now = own.progress(period)
            func into(_ amount: Double) -> Double { convert(amount, from: own.currency, to: currency) }
            sections += now.sections.map { section in
                .init(id: section.id, name: "\(section.name), \(Land.of(code).short)", fixed: section.fixed, lines: section.lines.map { .init(category: $0.category, planned: into($0.planned), spent: into($0.spent)) })
            }
            for line in now.others { extra[line.category, default: 0] += into(line.spent) }
        }
        return Progress(
            sections: sections,
            others: extra.map { .init(category: $0.key, planned: 0, spent: $0.value) }.sorted { ($1.spent, $0.category) < ($0.spent, $1.category) },
            income: totals(list).income,
            // Taking money back out of savings is not extra money to spend this month.
            savings: rules.savings ? max(0, list.reduce(0) { $0 + moved($1, .savings) }) : 0,
            debt: rules.debt ? list.reduce(0) { $0 + moved($1, .debt) } : 0,
            toSavings: list.reduce(0) { $0 + max(0, moved($1, .savings)) },
            fromSavings: list.reduce(0) { $0 + max(0, -moved($1, .savings)) },
            daysLeft: today > period.end ? 0 : max(today, period.start).days(to: period.end) + 1
        )
    }

    func progress(_ period: Period) -> Progress { kept.answer(Asked(what: "progress", period: period)) { counted(period) } }
    private func counted(_ period: Period) -> Progress {
        if country == nil, countries.count > 1 { return together(period) }
        let rules = book.budget
        let list = entries(in: period).filter { $0.off != true && hasCounted($0) }
        var spent: [String: Double] = [:]
        for entry in list where entry.type == .expense { spent[entry.category, default: 0] += worth(entry) }
        let planned = Set(rules.sections.flatMap(\.lines).map(\.category))
        return Progress(
            sections: rules.sections.map { section in
                .init(id: section.id, name: section.name, fixed: section.fixed, lines: section.lines.map { .init(category: $0.category, planned: $0.amount, spent: spent[$0.category] ?? 0) })
            },
            others: !rules.other ? [] : spent.filter { !planned.contains($0.key) }
                .map { .init(category: $0.key, planned: 0, spent: $0.value) }.sorted { ($1.spent, $0.category) < ($0.spent, $1.category) },
            income: totals(list).income,
            // Taking money back out of savings is not extra money to spend this month.
            savings: rules.savings ? max(0, list.reduce(0) { $0 + moved($1, .savings) }) : 0,
            debt: rules.debt ? list.reduce(0) { $0 + moved($1, .debt) } : 0,
            toSavings: list.reduce(0) { $0 + max(0, moved($1, .savings)) },
            fromSavings: list.reduce(0) { $0 + max(0, -moved($1, .savings)) },
            daysLeft: today > period.end ? 0 : max(today, period.start).days(to: period.end) + 1
        )
    }
}

// MARK: - A new book

extension DailyBook {
    /// The four categories spent on most often since a day.
    func frequent(since start: Day) -> [Category] {
        var times: [String: Int] = [:]
        for entry in entries where entry.type == .expense && entry.date >= start { times[entry.category, default: 0] += 1 }
        return Array(categories.filter { $0.removed != true && times[$0.id] != nil }.sorted { (times[$0.id]!, $1.id) > (times[$1.id]!, $0.id) }.prefix(4))
    }

    /// The category whose name is in the words someone said, or the one they usually start with.
    func guess(_ words: String, _ type: EntryKind) -> String {
        func stem(_ word: Substring) -> String { word.count > 3 && word.hasSuffix("s") ? String(word.dropLast()) : String(word) }
        let said = Set(words.lowercased().split { !$0.isLetter && !$0.isNumber }.map(stem))
        let flow: Flow = type == .income ? .income : type == .transfer ? .savings : .expense
        let fits = categories.filter { $0.removed != true && group(of: $0.id)?.type == flow }
        // The longest name first, so "Gifts given" is tried before "Gifts".
        return fits.sorted { ($0.name.count, $1.id) > ($1.name.count, $0.id) }.first {
            let name = $0.name.lowercased().split { !$0.isLetter && !$0.isNumber }.map(stem)
            return !name.isEmpty && said.isSuperset(of: name)
        }?.id ?? usualCategory(type)
    }

    /// Everyday categories to start from. Each can be changed or removed.
    static func fresh() -> DailyBook {
        var book = DailyBook()
        func add(_ id: String, _ name: String, _ color: String, type: Flow = .expense, _ list: [(String, String, String)]) {
            book.groups.append(Group(id: id, name: name, color: color, type: type))
            book.categories += list.map { Category(id: $0.0, name: $0.1, group: id, icon: $0.2) }
        }
        add("home", "Housing", "#DDA033", [
            ("rent", "Rent", "house.fill"), ("electricity", "Electricity", "bolt.fill"), ("water", "Water", "drop.fill"), ("internet", "Internet", "wifi"),
            ("phone", "Phone", "iphone"), ("utilities", "Utilities", "wrench.adjustable.fill"), ("insurance", "Insurance", "umbrella.fill"),
            ("repairs", "Repairs", "hammer.fill"), ("supplies", "Home supplies", "shippingbox.fill"), ("tax", "Taxes", "building.columns.fill"),
        ])
        add("food", "Food and drinks", "#4F8FBF", [
            ("groceries", "Groceries", "basket.fill"), ("restaurant", "Restaurants", "fork.knife"), ("coffee", "Coffee", "cup.and.saucer.fill"), ("snacks", "Snacks", "birthday.cake.fill"),
        ])
        add("transport", "Transport", "#8C6BB8", [
            ("fuel", "Fuel", "fuelpump.fill"), ("taxi", "Taxi", "car.fill"), ("transit", "Public transport", "tram.fill"), ("parking", "Parking", "parkingsign"),
            ("flight", "Flights", "airplane"), ("car", "Car costs", "car.side.fill"),
        ])
        add("life", "Lifestyle", "#E0664C", [
            ("shopping", "Shopping", "cart.fill"), ("clothes", "Clothes", "tshirt.fill"), ("health", "Health", "cross.case.fill"), ("baby", "Baby", "figure.and.child.holdinghands"),
            ("education", "Education", "book.fill"), ("haircut", "Haircut", "scissors"), ("gifts", "Gifts given", "gift.fill"),
        ])
        add("fun", "Entertainment", "#C75F93", [
            ("subscriptions", "Subscriptions", "play.rectangle.fill"), ("cinema", "Cinema", "popcorn.fill"), ("sports", "Sports", "figure.run"),
            ("travel", "Holidays", "beach.umbrella.fill"), ("hobby", "Hobbies", "paintpalette.fill"),
        ])
        add("giving", "Giving", "#5F9A46", [
            ("zakat", "Zakat", "moon.stars.fill"), ("sadaqah", "Sadaqah", "hands.sparkles.fill"), ("mosque", "Mosque", "moon.stars.fill"),
            ("fitrah", "Fitrah", "hands.sparkles.fill"), ("qurbani", "Qurbani", "moon.stars.fill"), ("charity", "Charity", "heart.fill"),
        ])
        add("misc", "Everything else", "#6B7FA8", [("other", "Other", "tag.fill"), ("fees", "Bank fees", "percent")])
        add("income", "Income", "#2FB79A", type: .income, [
            ("income", "Income", "arrow.down.circle.fill"), ("salary", "Salary", "briefcase.fill"), ("bonus", "Bonus", "star.fill"), ("cashback", "Cashback", "creditcard.fill"),
            ("interest", "Interest", "percent"), ("dividends", "Dividends", "chart.pie.fill"), ("profit", "Stock profit", "chart.line.uptrend.xyaxis"),
            ("refund", "Refund", "arrow.uturn.backward"), ("received", "Gifts received", "gift.fill"),
        ])
        add("savings", "Savings and transfers", "#3D7A9A", type: .savings, [
            ("savings", "Savings", "banknote.fill"), ("transfer", "Transfer", "arrow.left.arrow.right"), ("invest", "Investing", "chart.bar.fill"),
        ])
        return book
    }
}

/// The icons and colours a person can choose, the same as on the website.
enum DailyIcons {
    static let all = [
        "creditcard.fill", "banknote.fill", "building.columns.fill", "wallet.pass.fill", "chart.line.uptrend.xyaxis", "chart.pie.fill", "chart.bar.fill", "percent",
        "house.fill", "bolt.fill", "drop.fill", "flame.fill", "wifi", "iphone", "tv.fill", "wrench.adjustable.fill", "hammer.fill", "shippingbox.fill", "umbrella.fill", "bed.double.fill",
        "basket.fill", "cart.fill", "bag.fill", "fork.knife", "cup.and.saucer.fill", "birthday.cake.fill", "carrot.fill", "takeoutbag.and.cup.and.straw.fill",
        "car.fill", "car.side.fill", "fuelpump.fill", "tram.fill", "bus.fill", "bicycle", "airplane", "parkingsign", "suitcase.fill", "beach.umbrella.fill", "map.fill",
        "tshirt.fill", "scissors", "cross.case.fill", "pills.fill", "stethoscope", "figure.run", "dumbbell.fill", "figure.and.child.holdinghands", "pawprint.fill", "leaf.fill",
        "book.fill", "graduationcap.fill", "briefcase.fill", "laptopcomputer", "gamecontroller.fill", "popcorn.fill", "music.note", "camera.fill", "paintpalette.fill", "play.rectangle.fill",
        "gift.fill", "heart.fill", "moon.stars.fill", "hands.sparkles.fill", "star.fill", "tag.fill", "arrow.left.arrow.right", "arrow.down.circle.fill", "arrow.uturn.backward", "lock.fill", "doc.text.fill", "phone.fill", "envelope.fill",
    ]
    /// Greys saved by earlier versions, drawn in slate blue so a chart never has a grey slice.
    static func lively(_ color: String?) -> String {
        guard let color, !["#7A868C", "#5B6B6C", "#8A959B", "#8A949A", "#808080"].contains(color.uppercased()) else { return "#6B7FA8" }
        return color
    }
    /// A colour no group has yet, never slate, so two groups can be told apart in the ring.
    static func fresh(_ book: DailyBook) -> String {
        let list = colors.filter { $0 != "#6B7FA8" }
        return list.first { color in !book.groups.contains { $0.color.uppercased() == color } } ?? list[book.groups.count % list.count]
    }
    static let colors = ["#3D7A9A", "#4F8FBF", "#2FB79A", "#5F9A46", "#DDA033", "#C27A2C", "#E0664C", "#C75F93", "#8C6BB8", "#5B63A8", "#6B7FA8", "#8A6A4F"]
    /// Dark enough for white words on top.
    static let pages = ["#145C5F", "#2C5C78", "#3B4A8A", "#6B3F7A", "#8F3A56", "#9A3F22", "#8A5A12", "#2F6B3F", "#2B3A4A", "#1E6E8C", "#5A4FA3", "#7A2E4A"]
}
