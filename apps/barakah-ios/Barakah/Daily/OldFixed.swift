import Foundation

/// The fixed costs Family used to keep, as the shared core reads them, for someone to make repeating in their own Daily.
/// Family's own list stays as it is. Checked on the Mac: scripts/test-daily.sh
struct OldFixed: Decodable, Equatable {
    struct Line: Decodable, Equatable {
        let id, name: String
        /// "IN", and its name and flag.
        let country, place, flag: String
        let currency, moneyName: String
        /// For a month, in that country's money. The USA's list was kept by the year.
        let amount: Double
        /// "₹40,000 a month", or "$120 a year, so $10 a month".
        let was: String
        /// Daily's own category that fits best.
        let category: String
        /// Open wallets that hold this money, the best one first. None means it cannot be added yet.
        let wallets: [String]
        /// Two countries may have a line with the same id.
        var key: String { "\(country)/\(id)" }
        var money: Money { Money(rawValue: currency) ?? .usd }
    }
    let year: String
    /// The first day offered.
    let first: String
    let lines: [Line]

    /// "1 you can make repeating"
    var words: String { "\(lines.count) you can make repeating" }
    static func added(_ count: Int) -> String { "\(count) repeating \(count == 1 ? "transaction" : "transactions") added" }

    /// Hidden on this device, by one person.
    static func hidden(_ member: String) -> String { "barakah-old-fixed-hidden:\(member)" }

    /// One line someone chose, with what they made of it.
    struct Pick: Equatable {
        /// Made once, so adding again after a lost answer is the same repeating transaction.
        let id: String
        let name: String
        let money: Money
        var typed: String
        var wallet: String
        var category: String
        var first: Day

        /// Starts as the core suggests, and never before today.
        init(_ line: Line, first: String, today: Day) {
            (id, name, money) = (DailyBook.newID(), line.name, line.money)
            typed = Typed.text(line.amount, line.money)
            wallet = line.wallets.first ?? ""
            category = line.category
            self.first = max(Day(first) ?? today, today)
        }

        /// The repeating expense, or nothing while something is missing.
        func bill(in book: DailyBook, today: Day) -> DailyBook.Bill? {
            guard let amount = Typed.value(typed, money), amount > 0, let home = book.wallet(wallet), !home.archived, home.currency == money, book.category(category) != nil else { return nil }
            let day = max(first, today)
            return DailyBook.Bill(id: id, type: .expense, amount: amount, wallet: wallet, category: category, note: DailyBook.fit(note: name.trimmingCharacters(in: .whitespacesAndNewlines)), repeats: .month, start: day, next: day)
        }
    }
}

extension DailyBook {
    /// Adds the chosen ones to this book and gives how many are in it now. Running it again, or on a book that
    /// another device already added them to, adds nothing twice.
    mutating func makeRepeating(_ picks: [OldFixed.Pick], today: Day) -> Int {
        func plain(_ name: String) -> String { name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
        let mine = Set(picks.map(\.id))
        // Rent in two countries is two bills, so the money has to be the same too.
        let there = Set(bills.filter { !mine.contains($0.id) }.map { "\(wallet($0.wallet)?.currency.rawValue ?? "") \(plain(title($0.entry(on: $0.next))))" })
        var count = 0
        for pick in picks {
            if bills.contains(where: { $0.id == pick.id }) { count += 1; continue }
            guard let bill = pick.bill(in: self, today: today), !there.contains("\(pick.money.rawValue) \(plain(bill.note))") else { continue }
            put(bill)
            count += 1
        }
        postBills(through: today)
        return count
    }
}
