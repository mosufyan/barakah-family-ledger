import Foundation

/// A person's own accounts behind their part of the household's Zakat from 2027 on, and the choices they make about them.
/// The server works everything out and sends it only to that person. Nothing here is counted on the phone.
enum ZakatMine {
    /// The first year that counts this way.
    static let firstYear = 2027

    struct Account: Decodable, Equatable, Identifiable {
        let id, name, put, worth: String
        let invests, unsure: Bool
        /// Counted now: always for a bank, and only by choice for retirement and the like.
        let on: Bool
        /// A bank's or cash wallet's balance.
        let text: String?
    }
    /// A category, or an account new money went to.
    struct Flow: Decodable, Equatable { let name, text: String }
    struct Debt: Decodable, Equatable, Identifiable {
        let id, name: String
        /// "card" comes off in full, "loan" only for the next 12 months.
        let type: String
        let owed, off: String
        let monthly: Double?
        let all: Bool
        /// A loan whose monthly payment is not known yet, so nothing of it comes off.
        let ask: Bool
        let currency: String
    }
    /// One country's part, in its own money, with dollars beside it.
    struct Place<Row: Decodable & Equatable>: Decodable, Equatable, Identifiable {
        let country, name, flag, total, other: String
        let worth, worthOther: String?
        let rows: [Row]
        var id: String { country }
    }
    struct Fresh: Decodable, Equatable { let `in`, out, away: [Place<Flow>] }
    struct Group: Decodable, Equatable, Identifiable {
        let id, name: String
        let countries: [Place<Account>]
        var accounts: [Account] { countries.flatMap(\.rows) }
        /// "4 accounts, none included"
        var words: String {
            let all = accounts.count, on = accounts.filter(\.on).count
            if all == 1 { return on == 1 ? "1 account, included" : "1 account, not included" }
            return "\(all) accounts, \(on == 0 ? "none" : on == all ? "all" : "\(on)") included"
        }
    }
    /// Money in a wallet such as "Sent to India", and whether it reached the person's own accounts there.
    struct Sent: Decodable, Equatable, Identifiable { let id, name, text, way: String; let arrived: Bool }

    struct Detail: Decodable, Equatable {
        /// They said yes, and whether their Daily can count in this year at all.
        let share, can: Bool
        /// Wallets they keep private are left out.
        let part: Bool
        let cash, invest: [Place<Account>]
        let fresh: Fresh?
        let notCounted: [Group]
        let debts: [Place<Debt>]
        let sent: [Sent]
    }
    struct Answer: Decodable { let updatedAt: String?; let zakat: Detail; let familyNote: String? }

    /// One choice, as it is sent.
    enum Choice: Equatable {
        case share(Bool)
        case include([String], Bool)
        case debt(id: String, type: String, monthly: Double?, all: Bool)
        case sent(id: String, arrived: Bool)

        var json: [String: Any] {
            switch self {
            case let .share(on): ["share": on]
            case let .include(wallets, on): ["include": ["wallets": wallets, "on": on] as [String: Any]]
            case let .debt(id, type, monthly, all): ["debt": ["wallet": id, "type": type, "monthly": monthly ?? NSNull(), "all": all] as [String: Any]]
            case let .sent(id, arrived): ["sent": ["wallet": id, "arrived": arrived] as [String: Any]]
            }
        }
    }

    /// - Parameter currency: what the page is shown in, which the small second amounts follow.
    static func body(year: Int, today: String, currency: String, _ choice: Choice? = nil) -> [String: Any] {
        var zakat: [String: Any] = ["year": year, "currency": currency]
        if let choice { zakat["change"] = choice.json }
        return ["zakat": zakat, "today": today]
    }

    /// An amount that is taken off. Nothing at all gets no minus.
    static func off(_ text: String) -> String {
        guard text.contains(where: { ("1"..."9").contains($0) }), !isMinus(text) else { return text }
        return "\u{2212}" + text
    }
    static func isMinus(_ text: String) -> Bool { text.hasPrefix("-") || text.hasPrefix("\u{2212}") }
    /// The same amount without its minus, for a line whose words already say which way it went.
    static func plain(_ text: String) -> String { isMinus(text) ? String(text.dropFirst()) : text }

    /// The line for this year's new money on Zakat's own page: taken off, or counted like the rest.
    static func newMoneyLine(total: String, off: String?, counts: Bool) -> (note: String, value: String) {
        counts ? ("Counts too, as you chose", total) : ("Not counted yet", self.off(off ?? total))
    }

    /// Which of the usual shares of the price a weight can count with.
    static let shares: [Double] = [100, 95, 90, 85, 80, 75, 70]
    /// A percentage somebody typed: 1 to 100, or nothing.
    static func percent(_ typed: Double?) -> Double? { typed.flatMap { $0 >= 1 && $0 <= 100 ? $0 : nil } }
}
