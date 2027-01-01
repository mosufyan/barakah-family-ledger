import Foundation

/// How a person's investments reach Family: what the server worked out, and the choices sent back to it.
/// It does all the sums. Nothing here is counted on the phone.
enum InvestCount {
    struct Figure: Decodable, Equatable { let label: String; let amount: Double; let text: String }
    struct Gain: Decodable, Equatable { let word: String; let amount: Double; let text: String }
    struct Cash: Decodable, Equatable, Identifiable {
        let year: Int, label: String
        /// Nothing until someone typed it: not zero.
        let amount: Double?
        /// What it must have been, for a wallet that was new that year.
        let suggest: Double?
        let suggestText: String?
        var id: Int { year }
    }
    struct Wallet: Decodable, Equatable, Identifiable {
        let id, name, count: String
        /// Its own money, which can be another than its country's.
        let currency: String?
        /// Whether it has a choice of its own, or goes with its group.
        let own: Bool
        let `private`: Bool?
        let amount: Double
        let text: String
        /// What the figure is: "Invested", or "Moved in, cash included" while the cash is not known.
        let label: String?
        let unsure: Bool?
        let cash: [Cash]?
        let notes: [String]?
    }
    struct Group: Decodable, Equatable, Identifiable {
        let kind, name, count, countText: String
        let mixed: Bool
        let show: String
        let canShow: Bool
        let choices: [String]
        let big: Figure
        let under: Figure?
        let gain: Gain?
        /// Cash in these wallets today, and the choice that leaves it out.
        let waiting: Figure?
        let suggest: String?
        let notes: [String]?
        let wallets: [Wallet]
        var id: String { kind }
    }
    struct List: Decodable, Equatable {
        let country: String, year: Int
        let current: Bool, canPick: Bool
        let total: Double, totalText: String
        let groups: [Group]
    }
    struct Change: Decodable, Equatable {
        struct Year: Decodable, Equatable { let year: Int; let beforeText, afterText: String }
        let asks: Bool
        let before, after: Double
        let beforeText, afterText: String
        let years: [Year]?
        let notes: [String]?

        /// What someone says yes to, in words.
        var words: String {
            var lines = ["Before: \(beforeText)", "After: \(afterText)"]
            if let years, !years.isEmpty { lines += ["", "Also changes"] + years.map { "\($0.year): \($0.beforeText) to \($0.afterText)" } }
            if let notes, !notes.isEmpty { lines += [""] + notes }
            return lines.joined(separator: "\n")
        }
    }
    /// The answer, and the same when something changed meanwhile.
    struct Answer: Decodable { let updatedAt: String?; let saved: Bool?; let invest: List; let change: Change? }

    /// One choice, as it is sent.
    enum Choice: Equatable {
        case count(kind: String, String), show(kind: String, String)
        /// Nothing goes with the group again.
        case wallet(id: String, String?)
        case cash(id: String, year: Int, Double?)

        var json: [String: Any] {
            switch self {
            case let .count(kind, count): ["groups": [["kind": kind, "count": count]]]
            case let .show(kind, show): ["groups": [["kind": kind, "show": show]]]
            case let .wallet(id, count): ["wallets": [["id": id, "count": count ?? NSNull()] as [String: Any]]]
            case let .cash(id, year, amount): ["cash": [["id": id, "year": year, "amount": amount ?? NSNull()] as [String: Any]]]
            }
        }
    }

    /// - Parameter agreed: what the year comes to after the change, as the person was shown it. With it, the change is saved.
    static func body(country: String, year: Int, today: String, at version: String?, _ choice: Choice? = nil, agreed: Double? = nil) -> [String: Any] {
        var invest: [String: Any] = ["country": country, "year": year, "save": agreed != nil]
        if let choice { invest["change"] = choice.json }
        if let agreed { invest["after"] = agreed }
        return ["invest": invest, "today": today, "expectedUpdatedAt": version ?? NSNull()]
    }

    static let counts: [(id: String, name: String, hint: String)] = [
        ("all", "Everything I moved in", "All money moved in, less what you took out."),
        ("invested", "Only what’s invested", "Leaves out cash still waiting in the wallet."),
        ("pick", "Pick transactions myself", "Tick transfers, or type amounts."),
        ("none", "Don’t count", "Nothing from here goes into Family."),
    ]
    static func name(_ count: String) -> String { counts.first { $0.id == count }?.name ?? count }

    // MARK: What Family keeps, written by the server only

    /// A kind's worth today that someone chose to show in Family: a sum, never a wallet, with nobody named. Totals never use it.
    struct Worth: Decodable, Equatable, Identifiable {
        let kind, name: String
        let worth: Double
        let worthText, investedText: String
        /// Nothing unless it is known for everyone.
        let gain: Gain?
        var id: String { kind }
    }
}
