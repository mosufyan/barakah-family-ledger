import Foundation

/// The rate of a transfer between two currencies. Nothing new is stored: the rate is what arrived against what was sent.
/// The website has the same rules in transferRate.js, tested with the same examples: change both together.
struct TransferRate: Equatable {
    enum Mode: String, CaseIterable, Identifiable {
        case today, mine
        var id: Self { self }
        var name: String { self == .today ? "Today's rate" : "My rate" }
    }
    /// The saved transfer being changed. `arrived` is what it counts as, also when it does not say so itself.
    struct First: Equatable {
        var amount: Double, toAmount: Double?, arrived: Double, from: Money, to: Money
        var rate: Double { TransferRate.rate(amount, arrived, from, to) }
    }
    /// The way round a rate reads well, "1 USD = 93.50 INR", whichever way the money goes.
    struct Pair: Equatable { var one, more: Money, ahead: Bool }

    static let most = 9_999_999_999.99
    /// Decimals the rate's box takes.
    static let digits = 6

    private(set) var mode: Mode
    /// Exact, where `rateText` is what its box shows.
    private(set) var rate: Double?
    private(set) var rateText = ""
    private(set) var arrivedText = ""
    private(set) var from: Money?
    private(set) var to: Money?
    private(set) var amount: Double?
    /// What arrived was typed before any amount, so the amount decides the rate.
    private var waits = false
    private let first: First?

    init(mine: Bool = false, first: First? = nil) {
        mode = mine || first != nil ? .mine : .today
        self.first = first.flatMap { $0.amount > 0 && $0.arrived > 0 ? $0 : nil }
    }

    // MARK: The sums

    static func pair(_ from: Money, _ to: Money) -> Pair {
        from.about <= to.about ? Pair(one: from, more: to, ahead: true) : Pair(one: to, more: from, ahead: false)
    }
    private static func arrives(_ amount: Double, _ rate: Double, _ from: Money, _ to: Money) -> Double {
        to.coins(pair(from, to).ahead ? amount * rate : amount / rate)
    }
    private static func rate(_ amount: Double, _ arrived: Double, _ from: Money, _ to: Money) -> Double {
        pair(from, to).ahead ? arrived / amount : amount / arrived
    }

    /// Today's rate for a pair, or nil while either currency's own is not known.
    static func todays(_ live: [String: Double], _ from: Money, _ to: Money) -> Double? {
        let pair = pair(from, to)
        guard [pair.one, pair.more].allSatisfy({ $0 == .usd || live[$0.rawValue] ?? 0 > 0 }) else { return nil }
        return Rates(live).exchange(1, pair.one, pair.more)
    }

    /// The rate of the newest transfer between two currencies, either way.
    static func last(in book: DailyBook, _ from: Money, _ to: Money) -> Double? {
        let money = Dictionary(book.wallets.map { ($0.id, $0.currency) }, uniquingKeysWith: { $1 })
        var newest: (date: Day, at: Double, rate: Double)?
        for x in book.entries {
            guard x.type == .transfer, x.amount > 0, let arrived = x.toAmount, arrived > 0, let a = money[x.wallet], let b = money[x.to ?? ""],
                  (a == from && b == to) || (a == to && b == from) else { continue }
            if let newest, x.date < newest.date || (x.date == newest.date && (x.at ?? 0) < newest.at) { continue }
            newest = (x.date, x.at ?? 0, rate(x.amount, arrived, a, b))
        }
        return newest?.rate
    }

    // MARK: Words

    private static func places(_ rate: Double) -> Int { rate < 10 ? 4 : rate < 1000 ? 2 : 0 }
    private static func text(_ money: Money, _ rate: Double, _ places: Int) -> String {
        let lakhs = ["INR", "PKR", "BDT", "NPR"].contains(money.rawValue)
        return money.symbol + rate.formatted(.number.precision(.fractionLength(min(2, places)...places)).rounded(rule: .toNearestOrAwayFromZero).locale(Locale(identifier: lakhs ? "en_IN" : "en_US")))
    }
    /// "1 USD = ₹93.50"
    static func words(_ rate: Double, _ from: Money, _ to: Money) -> String {
        let pair = pair(from, to)
        return "1 \(pair.one.rawValue) = \(text(pair.more, rate, places(rate)))"
    }
    /// "₹0.40 less per dollar than today's ₹93.50"
    static func compare(_ rate: Double, _ today: Double, _ from: Money, _ to: Money) -> String {
        let pair = pair(from, to), places = places(today), size = pow(10, Double(places))
        let gap = ((rate * size).rounded() - (today * size).rounded()) / size
        if gap == 0 { return "Same as today's rate" }
        let units = [pair.one, pair.more].map { ($0.name.split(separator: " ").last ?? "").lowercased() }
        return "\(text(pair.more, abs(gap), places)) \(gap < 0 ? "less" : "more") per \(units[0] == units[1] ? pair.one.rawValue : units[0]) than today's \(text(pair.more, today, places))"
    }
    private static func box(_ rate: Double?) -> String {
        guard let rate, rate > 0, rate <= most else { return "" }
        var text = String(format: "%.\(rate < 1 ? digits : 4)f", rate)
        while text.hasSuffix("0") { text.removeLast() }
        if text.hasSuffix(".") { text.removeLast() }
        return text.replacingOccurrences(of: ".", with: Typed.point)
    }

    // MARK: The form

    private func samePair(_ a: Money, _ b: Money) -> Bool { (a == from && b == to) || (a == to && b == from) }

    /// Follows the two currencies and the amount sent. `start` gives the rate for a pair not seen yet.
    mutating func follow(_ from: Money, _ to: Money, _ amount: Double?, start: () -> Double?) {
        let fresh = !samePair(from, to)
        if !fresh, from == self.from, amount == self.amount { return }
        // What was typed is in the other currency once the wallets are swapped.
        if waits, from != self.from { (waits, arrivedText) = (false, "") }
        (self.from, self.to, self.amount) = (from, to, amount)
        if fresh {
            waits = false
            if let first, samePair(first.from, first.to) { use(first.rate) } else { use(start()) }
        } else if waits, let amount, amount > 0, let arrived = Typed.value(arrivedText, to) {
            rate = Self.rate(amount, arrived, from, to)
            rateText = Self.box(rate)
        } else if !waits { fill() }
    }
    private mutating func use(_ rate: Double?) {
        self.rate = rate.flatMap { $0 > 0 ? $0 : nil }
        rateText = Self.box(self.rate)
        fill()
    }
    private mutating func fill() {
        arrivedText = ""
        guard let amount, let rate, let from, let to, amount > 0, rate > 0 else { return }
        let sum = untouched ? first?.arrived ?? 0 : Self.arrives(amount, rate, from, to)
        if sum > 0, sum <= Self.most { arrivedText = Typed.text(sum, to) }
    }
    private var untouched: Bool {
        guard let first else { return false }
        return first.from == from && first.to == to && first.amount == amount && first.rate == rate
    }

    mutating func choose(_ mode: Mode, _ today: Double?) {
        self.mode = mode
        if mode == .mine, rate == nil, arrivedText.isEmpty { use(today) }
    }
    mutating func typeRate(_ text: String) {
        guard text != rateText else { return }
        let value = Typed.number(text)
        (rateText, rate, waits) = (text, value.flatMap { $0 > 0 ? $0 : nil }, false)
        fill()
    }
    mutating func typeArrived(_ text: String) {
        guard text != arrivedText, let from, let to else { return }
        arrivedText = text
        let arrived = Typed.value(text, to) ?? 0, amount = amount ?? 0
        waits = arrived > 0 && amount <= 0
        rate = arrived > 0 && amount > 0 ? Self.rate(amount, arrived, from, to) : nil
        rateText = Self.box(rate)
    }

    /// What arrives, or nil when it is not known yet.
    func arrived(_ today: Double?) -> Double? {
        guard let from, let to else { return nil }
        if mode == .mine { return Typed.value(arrivedText, to) }
        guard let today, let amount, today > 0, amount > 0 else { return nil }
        return Self.arrives(amount, today, from, to)
    }
    /// What to keep with the transfer. One that nobody changed stays as it was, to the last digit.
    func toSave(_ today: Double?) -> Double? { mode == .mine && untouched ? first?.toAmount : arrived(today) }

    /// Why it cannot be saved yet, or nothing.
    func problem(_ today: Double?) -> String? {
        guard let from, let to else { return nil }
        let mine = mode == .mine, today = today ?? 0
        if mine, untouched { return nil }
        if !mine, today <= 0 { return "Today's rate is not available right now. Choose My rate and type it." }
        if mine, rateText.isEmpty, arrivedText.isEmpty { return "Type the rate, or the amount that arrives." }
        if mine, rate == nil, !waits { return "Use a number above 0." }
        guard let amount, amount > 0 else { return nil }
        let exact = mine ? rate ?? 0 : today, sum = Self.arrives(amount, exact, from, to)
        if exact > Self.most || sum > Self.most { return "That is more than Barakah can keep." }
        if sum <= 0 { return "Less than \(to.text(pow(10, -Double(to.digits)))) would arrive. Check the amount and the rate." }
        if mine, today > 0, exact > today * 100 || exact < today / 100 { return "That is very far from today's rate, \(Self.words(today, from, to)). Check it." }
        return nil
    }
    /// The line under the boxes: what is wrong, or how the rate compares.
    func words(_ today: Double?) -> String {
        if let problem = problem(today) { return problem }
        guard let from, let to else { return "" }
        if mode == .today { return "\(Self.words(today ?? 0, from, to)) today" }
        guard let rate else { return "" }
        guard let today, today > 0 else { return "Today's rate is not available to compare with." }
        return Self.compare(rate, today, from, to)
    }

    // MARK: The fee, and what this iPhone remembers

    /// The fee of a transfer, as an expense of its own on the same day and in the wallet it was sent from.
    static func fee(_ amount: Double, for transfer: DailyBook.Entry, id: String, in book: DailyBook) -> DailyBook.Entry {
        let fees = book.categories.first { $0.id == "fees" && $0.removed != true }
        return DailyBook.Entry(id: id, type: .expense, amount: amount, wallet: transfer.wallet, category: fees?.id ?? book.usualCategory(.expense), note: "Transfer fee", date: transfer.date, now: transfer.now)
    }

    private static let key = "transferRate"
    /// Whether someone used their own rate last time.
    static var usedMine: Bool { UserDefaults.standard.string(forKey: key) == Mode.mine.rawValue }
    static func remember(_ mode: Mode) { UserDefaults.standard.set(mode.rawValue, forKey: key) }
}
