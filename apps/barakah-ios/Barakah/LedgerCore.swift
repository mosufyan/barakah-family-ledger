import Foundation
import JavaScriptCore

/// The website's own calculations (Resources/ledger-core.js), so totals and
/// edits here always match it. JavaScript runs on one thread at a time: the store's copy is used on
/// the main thread, and heavy file work makes its own copy on a background task.
final class LedgerCore {
    struct Years: Decodable { let years: [String]; let activeYear: String }

    struct Stat: Decodable, Identifiable {
        let id: String
        let label: String
        let value: String
        let change: Double?
        let upIsGood: Bool
        /// "usa-income" and "income" are both income.
        var kind: String {
            let name = id.split(separator: "-").last.map(String.init) ?? id
            return name == "investments" ? "invest" : name
        }
    }

    struct Slice: Decodable, Identifiable {
        let id: String
        let label: String
        let amount: Double
        let value: String
        let color: String
        let icon: String?
        /// Daily's picture for the category, drawn as a coloured badge.
        var symbol: String?
    }

    struct InOut: Decodable { let income: Double; let expenses: Double; let incomeText: String; let expensesText: String }
    struct YearPoint: Decodable, Identifiable {
        let year: String
        let all: InOut
        let homes: [String: InOut]
        var saved: Double?
        var invested: Double?
        var left: Double?
        var id: String { year }
    }

    /// Where income went.
    struct Flow: Decodable { let earned: String; let parts: [Snapshot.Part] }
    /// One country's part of the dashboard.
    struct HomeYear: Decodable, Identifiable {
        let id: String, name: String, inName: String, flag: String, currency: String
        let stats: [Stat]
        let flow: Flow
        let categories: [Slice]
    }

    struct Dashboard: Decodable {
        let insight: String
        let previousYear: String
        let fxRate: String
        let totals: [Stat]
        let rates: [Stat]
        /// All countries together, then each one.
        let flow: Flow
        let homes: [HomeYear]
        let history: [YearPoint]
        /// The same cards as the website's Dashboard. Optional, so an older answer still reads.
        var giving: [Stat]?
        var allocation: [Piece]?
        var wealth: [Piece]?
        /// The biggest of each category, by country.
        var biggestBy: [String: [TopCategory]]?
    }

    /// One part of a whole, such as expenses in where money goes.
    struct Piece: Decodable, Identifiable { let id: String; let label: String; let color: String; let amount: Double; let value: String }
    /// A category with its biggest lines, the biggest first.
    struct TopCategory: Decodable, Identifiable {
        struct Row: Decodable { let name, value: String }
        let name, symbol, color, total: String; let lines: [Row]
        var id: String { name + symbol }
    }
    struct Category: Decodable, Identifiable, Hashable {
        let id: String; let label: String; let icon: String
        /// Daily's picture and colour, so categories show as coloured badges, not emoji.
        var symbol: String?
        var color: String?
    }

    struct Entry: Decodable, Identifiable, Hashable {
        let id: String
        let label: String
        let amount: Double
        let value: String
        let category: String
        /// The category it is listed under: Other, when its own is gone.
        let shownAs: String
        let categoryLabel: String
        let icon: String
        let color: String
        /// Brought in from someone's Daily, so it is changed there.
        var fromDaily: Bool?
        /// Drawn like Daily: Daily's icon, the name without the month, and the month it covers.
        var symbol: String?
        var title: String?
        var period: String?
        var periodName: String?
        let date: String
        /// With every country together: where the line is kept, and its amount there.
        var kind: String?
        var country: String?
        var flag: String?
        var ownAmount: Double?
        var from: String?
    }

    struct Target: Decodable { let amount: Double; let month: String; let year: String }
    struct Sum: Decodable { let total: String; let otherTotal: String }

    /// This year beside the one before: by month, or line by line where nothing has a month.
    struct Dash: Decodable, Equatable {
        struct Part: Decodable, Equatable { let name: String; let now, before: Double; let nowText, beforeText: String }
        let year: Int
        let monthly: Bool
        let months, before: [Double]
        let unfinished: Int
        let compare, loose, total, totalBefore, change: String
        let gap: Double
        let parts: [Part]
    }

    struct Entries: Decodable {
        let kind: String
        var dash: Dash?
        /// What the family means to invest each month. Only with investments.
        let target: Target?
        let total: String
        let otherTotal: String
        let categories: [Category]
        let rows: [Entry]
        /// The same lines by category, as in Daily's breakdown: groups, their categories, each category's months.
        var groups: [Group]?
        /// Whether investments can be typed or picked from Daily here in this year.
        var chosen: Bool?
        /// The kinds that can, or nothing for every kind.
        var pickKinds: [String]?
        /// What someone shows of a kind's worth today.
        var worth: [InvestCount.Worth]?
    }

    /// A transfer in your Daily that may be an investment, to tick.
    struct Offer: Decodable, Identifiable, Hashable {
        let id, entryId, date, period, from, to, type, value, dateName: String
        let amount: Double
        let added: Bool
    }

    struct Group: Decodable, Identifiable, Hashable {
        struct Month: Decodable, Identifiable, Hashable { let id: String; let name: String; let value: String }
        struct Kind: Decodable, Identifiable, Hashable {
            let id: String; let name: String; let symbol: String; let total: String; let rows: [Month]
            /// Lines added in Family, which have no month.
            let typed: [Month]
        }
        let id: String
        let name: String
        let tint: String
        let total: String
        let share: Double
        let cats: [Kind]
    }

    struct Asset: Decodable, Identifiable, Hashable {
        /// Empty until someone types a value of their own.
        let saved: String
        let category: String
        let label: String
        let icon: String
        let color: String
        let value: String
        let share: Double
        let manual: Bool
        let metal: Bool
        let country: String
        let currency: String
        let amount: Double
        let notes: String
        let grams: Double
        let rate: Double
        let percent: Double
        let karat: String
        let group: String
        let rule: String
        /// Something the household owes, so it comes off.
        let owed: Bool
        /// Crops and finds have their own share. 0 for everything else.
        let rate100: Int
        /// How much of it counts, and the choice made for this one alone.
        let counts: Double
        let ownCounts: Double?
        let counted: String
        /// A retirement pot can be counted after tax and the early-withdrawal penalty, in percent.
        let afterTax: Bool
        let taxPct: Double?
        let penaltyPct: Double?
        /// Earlier years fill this one in again when a typed value is deleted.
        let fills: Bool?
        /// Gold or silver bought since the last Zakat day: part of the weight, and not of the amount.
        let newGrams: Double?
        /// Priced by the household itself, so the live price leaves it alone.
        let ownPrice: Bool?
        /// Gold or silver of an earlier year. Its first change makes it this year's own.
        let carried: Bool?
        /// It is there already, typed or carried over, so saving changes it and adds nothing.
        var isThere: Bool { manual || carried == true }
        /// The same kind with nothing in it, to add another.
        var blank: Asset {
            Asset(saved: "", category: category, label: label, icon: icon, color: color, value: "", share: 0, manual: false, metal: metal, country: "", currency: "USD", amount: 0, notes: "",
                  grams: 0, rate: 0, percent: 100, karat: "24", group: group, rule: rule, owed: owed, rate100: rate100, counts: counts, ownCounts: nil, counted: "", afterTax: afterTax,
                  taxPct: nil, penaltyPct: nil, fills: fills, newGrams: nil, ownPrice: nil, carried: nil)
        }
        /// Jewelry is priced like the metal it is made of.
        var pureMetal: String { category.hasPrefix("silver") ? "silver" : "gold" }
        var id: String { category + saved }

        enum CodingKeys: String, CodingKey {
            case saved = "id", category, label, icon, color, value, share, manual, metal, country, currency, amount, notes, grams, rate, percent, karat, group, rule, owed, rate100, counts, ownCounts, counted, afterTax, taxPct, penaltyPct, fills, newGrams, ownPrice, carried
        }
    }

    struct Zakat: Decodable {
        struct Year: Decodable, Identifiable { let id: String; let counted: Bool }
        struct Karat: Decodable, Identifiable { let id: String; let label: String }
        struct Kind: Decodable, Identifiable { let id: String; let label: String }
        /// What this household's scholar teaches, where scholars differ.
        struct Rules: Decodable, Equatable {
            /// A month and day on the Islamic ("islamic") or the usual ("gregorian") calendar.
            struct Due: Decodable, Equatable { var calendar: String; var month: Int; var day: Int }
            var nisab: String
            /// "hanafi" (87.48 g gold, 612.36 g silver) or "rounded" (85 g, 595 g).
            var standard: String
            var pricePerGram: Double
            var pricedOn: String
            var solar: Bool
            var longTerm: Double
            var due: Due?
            /// How investments of earlier years count: "invested" or "worth". Empty until chosen.
            var investBy: String?
            /// From 2027: this year's new money is left "out", also when this is missing, or "count"ed.
            var newMoney: String?
            var payload: [String: Any] {
                var all = kept
                if let investBy { all["investBy"] = investBy }
                if let newMoney { all["newMoney"] = newMoney }
                return all
            }
            private var kept: [String: Any] {
                ["nisab": nisab, "standard": standard, "pricePerGram": pricePerGram, "pricedOn": pricedOn, "solar": solar, "longTerm": longTerm,
                 "due": due.map { ["calendar": $0.calendar, "month": $0.month, "day": $0.day] as [String: Any] } ?? NSNull()]
            }
        }
        struct Standard: Decodable, Identifiable { let id, label: String; let gold, silver: Double }
        /// The next zakat date: "2027-02-08", its Islamic name when it has one, and days from today.
        struct Next: Decodable, Equatable { let on, islamic: String; let days: Int }
        /// What would be frozen now. `gapWord` is "Left", "Over" or empty.
        struct Freeze: Decodable, Equatable { let due, given, gap, gapWord: String; let equal: Bool; let payments: [String]; let warning: String }
        /// A frozen year: everything else here is then read from its copy.
        struct Frozen: Decodable, Equatable {
            struct Change: Decodable, Equatable { let label, was, now: String }
            let line: String
            let settled: Bool
            let settledLine: String
            let changed: Bool
            let changes: [Change]
            let payments: [String]
        }
        /// What was typed last year, to tick.
        struct Copy: Decodable, Equatable {
            struct Row: Decodable, Equatable, Identifiable { let id, label, detail, metal, country, value, currency: String }
            let from: String
            let rows: [Row]
        }
        /// From 2027: what the people who said yes have, line by line, already worked out and in words. Nothing for earlier years.
        struct Savings: Decodable, Equatable {
            /// A country's amount in its own money, and in the money shown when that is another.
            struct Place: Decodable, Equatable, Identifiable {
                struct Kind: Decodable, Equatable { let name, put, worth: String; let unsure: Bool }
                struct Debt: Decodable, Equatable, Identifiable { let id, name, owed, off: String; let ask: Bool }
                let country, name, flag, value, other: String
                /// Investments: each kind, and both ways to count them.
                let kinds: [Kind]?
                let put, worth: String?
                /// New money: where it is now.
                let cash, invest: String?
                let rows: [Debt]?
                var id: String { country }
            }
            struct Block: Decodable, Equatable { let total: String; let countries: [Place] }
            struct Invest: Decodable, Equatable {
                let total, put, worth: String
                /// The part that counts, when that is not all of it.
                let counts: String?
                let countries: [Place]
                var counted: String? { counts.flatMap { $0.isEmpty ? nil : $0 } }
            }
            /// Accounts someone chose to include, such as retirement.
            struct More: Decodable, Equatable, Identifiable { let id, name, total: String; let countries: [Place] }
            struct Fresh: Decodable, Equatable {
                /// `total` is how much new money there is, `off` how much of it was taken off.
                let total: String
                let off: String?
                let saved: String
                let savedBy: [Place]?
                let `in`, out, away, left: Block
                let moved: [Place]
            }
            struct Metals: Decodable, Equatable {
                struct Row: Decodable, Equatable, Identifiable {
                    let country, name, flag, id, category, label, currency, metal, from: String
                    let ownPrice: Bool
                    let grams, newGrams: Double
                    let karat, price, full: String
                    let percent: Double
                    let counts, zakat: String
                }
                let total: String
                let gold, silver: String?
                let rows: [Row]
            }
            /// What Zakat would be either way.
            struct Ways: Decodable, Equatable { let worth, invested: String }
            struct NewWays: Decodable, Equatable { let out, count: String }
            struct About: Decodable, Equatable {
                struct Bar: Decodable, Equatable, Identifiable { let id, name, text, color: String; let from: Double?; let size: Double; let less: Bool? }
                struct Time: Decodable, Equatable, Identifiable { let id, name, text, color: String }
                struct Diagrams: Decodable, Equatable { let counts, fresh: [Bar]; let year: [Time] }
                let main, cash, invest, fresh, metals, debts, notCounted: [String]
                let `private`: String
                let diagrams: Diagrams
            }
            let from, to, day, asOf, by: String
            let people: Int
            let cash: Block
            let invest: Invest
            let more: [More]
            let fresh: Fresh
            let debts: Block
            let metals: Metals
            let ways: Ways?
            let newMoney: String?
            let newWays: NewWays?
            let notes: [String]
            let about: About
            var countsNew: Bool { newMoney == "count" }
            var byWorth: Bool { by == "worth" }
        }
        let savings: Savings?
        /// What the household sees of somebody who says yes, before anybody has.
        let privateNote: String?
        /// Given so far this year, empty when nothing; and what is left of the due.
        let paid: String
        let left: String
        /// Given more than due, or empty.
        let over: String?
        /// What the figures are in, and what can be chosen. A frozen year has only the money it was frozen with.
        let currency: String?
        let currencies: [String]?
        let yearsNote: String?
        let investBy: String?
        let investNotes: [String]?
        let twiceNote: String?
        let rateNote: String?
        let canFreeze: Bool?
        let freeze: Freeze?
        let frozen: Frozen?
        let copy: Copy?
        let nisabGrams: Double
        let standards: [Standard]
        let islamicMonths: [String]
        let next: Next?
        let due: String
        let total: String
        let owesNothing: Bool
        /// What counts before debts come off. `debts` and `nisab` are empty when there are none.
        let own: String
        let debts: String
        let nisab: String
        let belowNisab: Bool
        let hasLand: Bool
        let rules: Rules
        let groups: [Kind]
        let years: [Year]
        let karats: [Karat]
        let assets: [Asset]
    }

    struct Metal: Decodable { let rate: Double; let adjusted: Double; let amount: Double }

    struct Total: Decodable {
        struct Home: Decodable, Identifiable { let id, name, flag, currency, kind, income, expenses, result, invested, resultUsd, investedUsd: String }
        let rate: Double
        let frozen: Bool
        let live: Bool
        let source: String
        let homes: [Home]
        let savings: String
        let net: String
        let invested: String
    }

    /// "Currencies and rates" at one year. The words are the website's too.
    struct RatesPage: Decodable {
        struct Year: Decodable, Identifiable { let id, name: String }
        /// How much of a currency one dollar buys, and the words a search finds it by.
        struct Rate: Decodable, Identifiable {
            let currency, name, flag, shown, find: String, rate: Double
            var id: String { currency }
        }
        let year, line, words: String
        let frozen, live, search: Bool
        let years: [Year]
        let notes: [String]
        let rates: [Rate]
    }

    struct Event: Decodable {
        let kind: String
        let at: String
        let message: String
        /// Who made a ledger change, as the server wrote it. Empty for sign-ins and sharing.
        let by: String
        let mine: Bool
    }
    struct CategoryList: Decodable { let type: String; let rows: [Category] }
    struct Outcome: Decodable { let ok: Bool; let message: String }

    private let core: JSValue

    init() {
        let context = JSContext()!
        let file = Bundle.main.url(forResource: "ledger-core", withExtension: "js")!
        NativeCipher.install(in: context)
        context.evaluateScript(try! String(contentsOf: file, encoding: .utf8), withSourceURL: file)
        core = context.objectForKeyedSubscript("LedgerCore")
    }

    private func call<T: Decodable>(_ name: String, _ args: Any...) throws -> T {
        let text = core.invokeMethod(name, withArguments: args)?.toString() ?? ""
        core.context.exception = nil
        return try JSONDecoder().decode(T.self, from: Data(text.utf8))
    }

    func load(_ json: String) throws -> Years { try call("load", json) }
    func json() -> String { core.invokeMethod("ledger", withArguments: []).toString() }
    func years() throws -> Years { try call("years") }
    struct Risk: Decodable { let level, label, hint: String }
    func risk(_ action: String) throws -> Risk { try call("risk", action) }
    func total(_ year: String) throws -> Total { try call("total", year) }
    func rates(_ year: String, owner: Bool) throws -> RatesPage { try call("rates", year, owner) }
    /// Each year's own exchange rates, for Daily's totals.
    func fixedRates(_ thisYear: Int) -> [Int: [String: Double]] {
        let all: [String: [String: Double]] = (try? call("fixedRates", thisYear)) ?? [:]
        return Dictionary(uniqueKeysWithValues: all.compactMap { key, rates in Int(key).map { ($0, rates) } })
    }
    /// `server` is what api/activity sent, as JSON. An empty role means this device alone.
    func activity(server: String = "[]", role: String = "", me: String = "") throws -> [Event] { try call("activity", server, role, me) }
    func customCategories() throws -> [CategoryList] { try call("customCategories") }
    /// Family's old fixed costs that do not repeat in this Daily yet, from the latest year holding any.
    /// What someone spent is not needed for it, so it stays out: a book can hold years.
    func oldFixed(_ book: DailyBook, today: Day) -> OldFixed? {
        var small = book
        (small.entries, small.imports) = ([], nil)
        guard let data = try? JSONEncoder().encode(small) else { return nil }
        return try? call("oldFixed", String(decoding: data, as: UTF8.self), today.description)
    }
    /// Family's own categories that this Daily does not have.
    func oldCategories(_ book: DailyBook) -> [DailyBook.OldCategory] {
        var small = book
        (small.entries, small.imports) = ([], nil)
        guard let data = try? JSONEncoder().encode(small) else { return [] }
        return (try? call("oldCategories", String(decoding: data, as: UTF8.self))) ?? []
    }
    func languages() throws -> [Category] { try call("languages") }

    /// "csv" text or "excel" sheets for one year, or the "pdf" page for its choices as JSON.
    func export(_ format: String, _ choice: String) -> String? {
        let text = core.invokeMethod(format, withArguments: [choice])
        defer { core.context.exception = nil }
        return core.context.exception == nil ? text?.toString() : nil
    }

    /// "December 2026", or the first and last day.
    func dailySpanName(_ period: Period) -> String {
        core.invokeMethod("dailySpanName", withArguments: ["\(period.start)", "\(period.end)"])?.toString() ?? "\(period.start) to \(period.end)"
    }

    /// How to do one thing. The words and pictures come from the same list as the website's.
    struct Guide: Decodable, Identifiable {
        struct Block: Decodable {
            let kind: String
            var title, value, note, color, icon: String?
            var items: [String]?
            var values: [Double]?
            var on: Which?
            var percent: Double?
            var tap: Bool?
        }
        /// Which choice is picked, or whether a switch is on.
        enum Which: Decodable {
            case choice(Int), state(Bool)
            init(from decoder: Decoder) throws {
                let one = try decoder.singleValueContainer()
                self = if let state = try? one.decode(Bool.self) { .state(state) } else { .choice(try one.decode(Int.self)) }
            }
        }
        struct Step: Decodable { let words: String, scene: [Block] }
        let id, group, icon, color, title, about, open: String
        let good: [String], steps: [Step]
    }
    /// `homes` are the household's home names, so the pictures show its own countries.
    func guides(_ role: String, typed: String = "", homes: [String] = []) -> [Guide] {
        // The list says "Face ID"; a phone with Touch ID or only a passcode reads its own word.
        let text = Biometry.now.reword(core.invokeMethod("guides", withArguments: [role, typed, homes])?.toString() ?? "")
        core.context.exception = nil
        return (try? JSONDecoder().decode([Guide].self, from: Data(text.utf8))) ?? []
    }
    func goodToKnow() -> GoodToKnow {
        // Built into the app, so it is always there and always reads.
        try! JSONDecoder().decode(GoodToKnow.self, from: Data((core.invokeMethod("goodToKnow", withArguments: [])?.toString() ?? "").utf8))
    }
    func roleChangeNote(from: String, to: String, name: String) -> String { core.invokeMethod("roleChangeNote", withArguments: [from, to, name])?.toString() ?? "" }
    func firstGuide(_ page: String, canEdit: Bool) -> String { core.invokeMethod("firstGuide", withArguments: [page, canEdit])?.toString() ?? "" }

    func dashboard(_ year: String, currency: String) throws -> Dashboard { try call("dashboard", year, currency) }
    /// One country's list, or every country's together for "", in `currency`.
    func entries(_ year: String, country: String, type: String, currency: String = "USD") throws -> Entries {
        try call("transactions", year, country, type, currency)
    }

    func subtotal(_ year: String, country: String, amount: Double, currency: String = "USD") throws -> Sum { try call("subtotal", year, country, amount, currency) }
    /// `book` is your own Daily as the server sends it, in JSON.
    func investOffer(_ year: String, country: String, book: String, today: String) throws -> [Offer] { try call("investOffer", year, country, book, today) }
    func investNotes(_ year: String, country: String, book: String) throws -> [String: String] { try call("investNotes", year, country, book) }

    func zakat(_ year: String, currency: String) throws -> Zakat { try call("zakat", year, currency) }
    func metal(_ category: String, pureRate: Double, karat: String, grams: Double, percent: Double) throws -> Metal {
        try call("metal", category, pureRate, karat, grams, percent)
    }

    /// The category the website would pick for these words.
    func guess(_ label: String, kind: String) throws -> Category { try call("guess", label, kind) }

    struct DailyPlans: Decodable {
        struct Line: Decodable, Identifiable { let id, category, label, value, to, toLabel, icon, was: String; let same, on: Bool }
        struct Row: Decodable, Identifiable { let id, label, value: String; let on, likely: Bool? }
        /// Income, expenses or investments.
        struct Plan: Decodable, Identifiable {
            let type, title, sum, before, after: String
            let lines: [Line]
            let gone, typed: [Row]
            let categories: [Category]
            var id: String { type }
        }
        let ok, changes: Bool
        let problem: String
        let name: String?
        let plans: [Plan]
    }

    /// The countries of the yearly pages, and the money their totals can be shown in.
    struct Homes: Decodable {
        struct Home: Decodable, Identifiable, Hashable {
            let id, name, inName, flag, currency, zone: String
            /// The years it has entries or a target in.
            let years: [String]
            var place: HomePlace { HomePlace(id: id, name: name, inName: inName, currency: currency, zone: zone) }
            var money: Money { Money(rawValue: currency) ?? .usd }
        }
        struct Coin: Decodable, Identifiable { let id, name, symbol: String }
        let most: Int
        let homes: [Home]
        let currencies: [Coin]

        static let first = Homes(
            most: 12, homes: HomePlace.first.map { Home(id: $0.id, name: $0.name, inName: $0.inName, flag: Land.of($0.id).flag, currency: $0.currency, zone: $0.zone, years: []) },
            currencies: [Money.usd, .inr].map { Coin(id: $0.rawValue, name: $0.name, symbol: $0.symbol) })
        /// The one asked for, or the household's first when it is no longer there.
        func home(_ id: String) -> Home { homes.first { $0.id == id } ?? homes.first ?? Self.first.homes[0] }
        func currency(_ id: String) -> String { currencies.contains { $0.id == id } ? id : "USD" }
        /// Every home together, however many the household has.
        var together: String { "All countries" }
    }
    func homes() throws -> Homes { try call("homes") }
    /// "usa-expense" as "USA expense".
    func plain(_ text: String) -> String { core.invokeMethod("plain", withArguments: [text])?.toString() ?? text }
    struct Dollar: Decodable { let rate: Double }
    func rate(_ year: String, currency: String) throws -> Dollar { try call("rate", year, currency) }
    /// Typed entries copied into Daily before, so a send replaces them.
    func dailyCopied(_ ask: String) throws -> [String] { try call("dailyCopied", ask) }

    func dailyPlan(_ asks: String) throws -> DailyPlans { try call("dailyPlan", asks) }
    /// The years that "Keep Family up to date" wants someone to check first.
    func dailyWaiting(_ asks: String) throws -> [String] { try call("dailyWaiting", asks) }

    // MARK: Excel files for everything

    /// What an Excel file holds: Barakah data with what would come in, its pages for Daily, or a problem.
    struct ExcelRead: Decodable {
        struct Year: Decodable, Identifiable { let id: String; let label: String; let here: Bool; let lines: Int }
        struct Plan: Decodable { let years: [Year] }
        struct Page: Decodable { let name: String; let csv: String }
        let kind: String
        let made: String?
        let plan: Plan?
        let pages: [Page]?
        let problem: String?
    }
    struct Brought: Decodable { let added: [String]; let replaced: [String]; let kept: [String] }

    /// Every year, this person's Daily, and the page Barakah reads back, ready for Workbook.make.
    func wholeExcel(_ daily: DailyBook?) throws -> [Workbook.Sheet] {
        let book = try daily.map { String(decoding: try JSONEncoder().encode($0), as: UTF8.self) } ?? ""
        let text = core.invokeMethod("wholeExcel", withArguments: [book])?.toString() ?? ""
        core.context.exception = nil
        return try JSONDecoder().decode([Workbook.Sheet].self, from: Data(text.utf8))
    }

    func readExcel(_ file: Data) throws -> ExcelRead { try call("readExcel", file.base64EncodedString()) }

    /// The Daily book inside a whole-Barakah file, read on its own because it is large.
    func excelDaily(_ file: Data) throws -> DailyBook? {
        let text = core.invokeMethod("readExcel", withArguments: [file.base64EncodedString()])?.toString() ?? ""
        core.context.exception = nil
        guard let all = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any], let part = all["daily"] as? [String: Any] else { return nil }
        return try JSONDecoder().decode(DailyBook.self, from: try SafeJSON.data(part))
    }

    /// The ledger with the chosen years put in, and what changed. The loaded ledger stays as it is.
    func bringYears(_ file: Data, years: [String], replace: Bool) throws -> (ledger: [String: Any], brought: Brought) {
        let ask = String(decoding: try SafeJSON.data(["years": years, "replace": replace]), as: UTF8.self)
        let text = core.invokeMethod("bringYears", withArguments: [file.base64EncodedString(), ask])?.toString() ?? ""
        defer { core.context.exception = nil }
        guard core.context.exception == nil, let all = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any], let ledger = all["ledger"] as? [String: Any] else {
            throw Problem("These years could not be read from the file.")
        }
        return (ledger, try JSONDecoder().decode(Brought.self, from: Data(text.utf8)))
    }

    /// A Daily book as the table Daily's import reads.
    func dailyTable(_ book: DailyBook) throws -> String {
        let json = String(decoding: try JSONEncoder().encode(book), as: UTF8.self)
        defer { core.context.exception = nil }
        return core.invokeMethod("dailyTable", withArguments: [json])?.toString() ?? ""
    }

    private struct Locked: Decodable { let ok: Bool; let file: String?; let problem: String? }

    /// Locks a workbook with a password the way Excel does, so Excel and Numbers open it with the password.
    func lockExcel(_ workbook: Data, password: String) throws -> Data { try locking("lockExcel", workbook, password) }
    /// Opens a locked Excel file, checking the password and that nothing was changed.
    func openExcel(_ file: Data, password: String) throws -> Data { try locking("openExcel", file, password) }

    private func locking(_ name: String, _ file: Data, _ password: String) throws -> Data {
        core.invokeMethod(name, withArguments: [file.base64EncodedString(), password])
        let answer: Locked = try call("lockResult")
        guard answer.ok, let text = answer.file, let data = Data(base64Encoded: text) else { throw Problem(answer.problem ?? "The file could not be locked.") }
        return data
    }

    /// True for a password-locked Office file.
    static func isLockedExcel(_ file: Data) -> Bool { file.starts(with: [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]) }

    func apply(_ intent: String) throws -> Outcome {
        core.invokeMethod("apply", withArguments: [intent])
        return try call("applyResult")
    }
}
