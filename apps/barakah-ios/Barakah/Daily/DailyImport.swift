import Foundation

/// Reads transactions another app exported as a table of text (CSV). The columns
/// are guessed from their names, and the person can correct every guess.
struct DailyImport {
    enum Field: String, CaseIterable, Identifiable {
        case date, amount, type, category, group, note, wallet, to, toAmount, currency
        var id: Self { self }
        var name: String {
            switch self {
            case .date: "Date"
            case .amount: "Amount"
            case .type: "Expense or income"
            case .category: "Category"
            case .group: "Category group"
            case .note: "Note"
            case .wallet: "Wallet"
            case .to: "To wallet"
            case .toAmount: "To amount"
            case .currency: "Currency"
            }
        }
        /// Exact names first, then parts of names.
        fileprivate var words: [String] {
            switch self {
            case .date: ["date", "transaction date", "day", "time"]
            case .amount: ["amount", "sum", "value", "price", "total"]
            case .type: ["type", "transaction type", "kind"]
            case .category: ["category", "category name", "subcategory"]
            case .group: ["head category", "main category", "category group", "parent category", "group"]
            case .note: ["note", "notes", "description", "memo", "comment", "title", "name"]
            case .wallet: ["wallet", "account", "from wallet", "from account", "wallet name", "account name", "from"]
            case .to: ["to wallet", "to account", "transfer to", "destination", "to"]
            case .toAmount: ["to amount", "amount received", "received"]
            case .currency: ["currency", "currency code"]
            }
        }
    }

    static let mostBytes = 8_000_000

    let heads: [String]
    let rows: [[String]]
    var columns: [Field: Int]
    /// 20/12/2026 rather than 12/20/2026.
    var dayFirst: Bool
    /// The dates could be read either way, so it is worth asking.
    let dayUnsure: Bool
    /// Takes out entries from earlier imports that this file does not have.
    var replace = false
    /// The file's name, shown in the list of earlier imports.
    var name = ""

    init(_ text: String) throws {
        let table = Self.table(text)
        guard let first = table.first, first.count > 1, table.count > 1 else {
            throw DailyProblem("This file has no table of transactions in it. Export a CSV file and choose that.")
        }
        let heads = first.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        let rows = table.dropFirst().filter { $0.contains { !$0.trimmingCharacters(in: .whitespaces).isEmpty } }
        let columns = Self.guess(heads)
        (self.heads, self.rows, self.columns) = (heads, rows, columns)
        let dates = columns[.date].map { place in rows.compactMap { $0.indices.contains(place) ? Self.numbers($0[place]) : nil } } ?? []
        let slashed = dates.filter { $0.0 <= 31 && $0.2 > 31 }
        let mustDay = slashed.contains { $0.0 > 12 }, mustMonth = slashed.contains { $0.1 > 12 }
        dayFirst = mustDay
        dayUnsure = !slashed.isEmpty && !mustDay && !mustMonth
    }

    // MARK: Reading the table

    static func table(_ text: String) -> [[String]] {
        let text = text.hasPrefix("\u{FEFF}") ? String(text.dropFirst()) : text
        let top = text.prefix { !$0.isNewline }
        let comma = [",", ";", "\t"].max { a, b in top.components(separatedBy: a).count < top.components(separatedBy: b).count }!.first!
        var table: [[String]] = [], row: [String] = [], cell = "", quoted = false
        var place = text.startIndex
        func endCell() { row.append(cell); cell = "" }
        while place < text.endIndex {
            let next = text.index(after: place), letter = text[place]
            if quoted {
                if letter == "\"" {
                    if next < text.endIndex, text[next] == "\"" { cell.append("\""); place = text.index(after: next); continue }
                    quoted = false
                } else { cell.append(letter) }
            } else if letter == "\"", cell.isEmpty { quoted = true }
            else if letter == comma { endCell() }
            else if letter.isNewline { endCell(); table.append(row); row = [] }
            else { cell.append(letter) }
            place = next
        }
        if !cell.isEmpty || !row.isEmpty { endCell(); table.append(row) }
        return table
    }

    static func guess(_ heads: [String]) -> [Field: Int] {
        let names = heads.map { $0.lowercased().replacingOccurrences(of: "_", with: " ").trimmingCharacters(in: .whitespaces) }
        var found: [Field: Int] = [:]
        for exact in [true, false] {
            for field in Field.allCases where found[field] == nil {
                for word in field.words where found[field] == nil {
                    found[field] = names.indices.first { place in
                        !found.values.contains(place) && (exact ? names[place] == word : word.count > 3 && names[place].contains(word))
                    }
                }
            }
        }
        return found
    }

    /// The three numbers of 12/20/2026, 20.12.26 or 2026-12-20.
    private static func numbers(_ text: String) -> (Int, Int, Int)? {
        let start = text.trimmingCharacters(in: .whitespaces).prefix { $0.isNumber || "/-.".contains($0) }
        let parts = start.split { "/-.".contains($0) }.compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        // 20.12.26 means 2026.
        return (parts[0], parts[1], parts[0] <= 31 && parts[2] < 100 ? 2000 + parts[2] : parts[2])
    }

    private static let worded: [DateFormatter] = ["MMM d, yyyy", "MMMM d, yyyy", "d MMM yyyy", "d MMMM yyyy", "EEEE, MMM d, yyyy", "MMM d yyyy"].map {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = Day.calendar.timeZone
        formatter.dateFormat = $0
        return formatter
    }

    static func day(_ text: String, dayFirst: Bool) -> Day? {
        let plain = plainDigits(text)
        if let (a, b, c) = numbers(plain) {
            if a > 31 { return Day(valid: a, b, c) }
            return dayFirst ? Day(valid: c, b, a) : Day(valid: c, a, b)
        }
        let text = plain.trimmingCharacters(in: .whitespaces)
        return worded.lazy.compactMap { $0.date(from: text) }.first.map { Day($0, in: Day.calendar.timeZone) }
    }

    /// Digits of other scripts (٣, ३, ３) and the Arabic decimal and thousands marks, as 0-9, "." and ",".
    static func plainDigits(_ text: String) -> String {
        let starts: [UInt32] = [0x660, 0x6F0, 0x966, 0x9E6, 0xA66, 0xAE6, 0xB66, 0xBE6, 0xC66, 0xCE6, 0xD66, 0xE50, 0xFF10]
        var plain = String.UnicodeScalarView()
        for scalar in text.unicodeScalars {
            if scalar.isASCII { plain.append(scalar) }
            else if let start = starts.first(where: { scalar.value >= $0 && scalar.value < $0 + 10 }) { plain.append(Unicode.Scalar(UInt8(48 + scalar.value - start))) }
            else if scalar.value == 0x66B { plain.append(".") }
            else if scalar.value == 0x66C { plain.append(",") }
            else { plain.append(scalar) }
        }
        return String(plain)
    }

    /// 1,234,567 or India's 12,34,567: every group after the first is three digits, or twos and a last three.
    private static func grouped(_ groups: [[Character]]) -> Bool {
        guard let first = groups.first, (1...3).contains(first.count), groups.count > 1 else { return false }
        let rest = groups.dropFirst()
        return rest.allSatisfy { $0.count == 3 } || (rest.last?.count == 3 && rest.dropLast().allSatisfy { $0.count == 2 })
    }

    /// A bank writes money out as "1,200.00 DR" and money in as "50,000.00 CR".
    static func bankSide(_ text: String) -> String {
        let plain = plainDigits(text).lowercased()
        guard let found = plain.range(of: "[0-9]\\s*(cr|dr)\\.?\\s*$", options: .regularExpression) else { return "" }
        return plain[found].contains("cr") ? "credit" : "debit"
    }

    /// "$1,234.50", "-1.234,50", "(12.00)", "₹1,20,000", "1 234,50 kr". Nil for anything that is not plainly
    /// one amount, such as 1e12, 1.2.3, 12abc34 or a date: a guess there would put wrong money in a wallet.
    /// The same rules as the website's readAmount.
    static func amount(_ given: String) -> Double? {
        var text = Array(plainDigits(given).trimmingCharacters(in: .whitespacesAndNewlines))
        func digit(_ c: Character) -> Bool { ("0"..."9").contains(c) }
        func mark(_ c: Character) -> Bool { c == "." || c == "," }
        func dash(_ c: Character) -> Bool { c == "-" || c == "–" || c == "−" }
        // India's "500/-" and "500,-" mean exactly 500: the mark after the number is not a minus.
        if text.count >= 3, dash(text[text.count - 1]), "/,.".contains(text[text.count - 2]), digit(text[text.count - 3]) { text.removeLast(2) }
        let before = text.prefix { !digit($0) }
        let after = text.reversed().prefix { !digit($0) }.reversed()
        // A minus stands before the number or straight after it; brackets count only when they wrap it.
        let minus = bankSide(String(text)) == "debit" || before.contains(where: dash)
            || (after.first { !$0.isWhitespace }).map(dash) == true || (before.contains("(") && after.contains(")"))
        // Words and signs around the number: a currency, a minus, brackets, "CR". "Rs." ends in a dot of its own.
        var from = text.firstIndex(where: digit) ?? text.count
        if from >= 1, mark(text[from - 1]), !(from >= 2 && text[from - 2].isLetter) { from -= 1 }
        var digits = Array(text[from...])
        while let last = digits.last, !digit(last) { digits.removeLast() }
        // A space or an apostrophe splits thousands only where a group of three follows, or India's twos:
        // "1 234,50", "12 34 567". "12.50 2" is two numbers, and is refused.
        func gap(_ c: Character) -> Bool { [" ", "\u{a0}", "\u{202f}", "'", "’"].contains(c) }
        let all = digits
        func at(_ i: Int) -> Character? { all.indices.contains(i) ? all[i] : nil }
        func isDigit(_ i: Int) -> Bool { at(i).map(digit) == true }
        digits = all.indices.compactMap { i in
            guard gap(all[i]), isDigit(i - 1) else { return all[i] }
            let three = isDigit(i + 1) && isDigit(i + 2) && isDigit(i + 3) && !isDigit(i + 4)
            let two = isDigit(i + 1) && isDigit(i + 2) && at(i + 3).map(gap) == true && isDigit(i + 4)
            return three || two ? nil : all[i]
        }
        guard !digits.isEmpty, digits.allSatisfy({ digit($0) || mark($0) }), digits.dropFirst().contains(where: digit) || digit(digits[0]),
              digit(digits[0]) || (digits.count > 1 && digit(digits[1])) else { return nil }
        var plain = digits
        if let last = digits.lastIndex(where: mark) {
            let sign = digits[last], other: Character = sign == "." ? "," : "."
            let whole = Array(digits[..<last]), after = Array(digits[(last + 1)...])
            if whole.contains(other) {
                // Both marks: the last one is the decimal point, and comes once.
                if whole.contains(sign) || !grouped(whole.split(separator: other, omittingEmptySubsequences: false).map(Array.init)) { return nil }
                plain = whole.filter { $0 != other } + ["."] + after
            } else if whole.contains(sign) {
                // One mark, more than once, splits thousands: 1,234,567 or 1.234.567
                if !grouped(digits.split(separator: sign, omittingEmptySubsequences: false).map(Array.init)) { return nil }
                plain = digits.filter { $0 != sign }
            } else if sign == ",", after.count == 3, grouped([whole, after]) {
                plain = whole + after
            } else {
                plain = whole + ["."] + after
            }
        }
        guard plain.contains(where: digit) else { return nil }
        var number = String(plain)
        if number.hasPrefix(".") { number = "0" + number }
        if number.hasSuffix(".") { number += "0" }
        guard let value = Double(number), value.isFinite else { return nil }
        return minus ? -value : value
    }

    // MARK: Making entries

    struct Result {
        var book: DailyBook
        var added = 0, known = 0
        /// Notes longer than the server keeps: said in the preview, before anything is added.
        var shortened = 0
        var newWallets: [String] = [], newCategories: [String] = []
        /// Wallets the file describes, and entries of earlier imports taken out.
        var setUp: [String] = [], removed = 0
        /// Rows that could not be used, with the reason.
        var skipped: [(row: Int, reason: String)] = []
        /// What this import made, so it can be taken out again.
        var madeWallets: [String] = [], madeCategories: [String] = []
    }

    private struct Row { let number: Int; let date: Day; let amount: Double; let type, category, group, note, wallet, to: String; let currency: Money; var toAmount: Double? = nil; var addedNow = false }

    /// An entry some import made, by the shape of its id.
    static func imported(_ entry: DailyBook.Entry) -> Bool { entry.id.range(of: "^i[0-9a-z]+-[0-9]+$", options: .regularExpression) != nil }

    /// Puts every row into a copy of the book. Importing the same file again adds nothing twice.
    /// A row whose type is "Wallet" describes a wallet: its amount is what was in it before its first entry,
    /// and the columns "Wallet kind", "In net worth", "Archived", "Colour" and "Icon" say the rest.
    /// - Parameter today: for a later-dated row. Buddy's export says which of those were scheduled;
    ///   the rest were added with "Add now", so they are already in the wallets.
    func into(_ start: DailyBook, today: Day = .today) -> Result {
        var result = Result(book: start)
        // This import's own label, on every entry it adds and in the list of earlier imports.
        let tag = DailyBook.newID()
        func text(_ row: [String], _ field: Field) -> String {
            guard let place = columns[field], row.indices.contains(place) else { return "" }
            return row[place].trimmingCharacters(in: .whitespacesAndNewlines)
        }
        var good: [Row] = []
        let scheduledAt = heads.firstIndex { $0.lowercased() == "scheduled" }
        let places = ["wallet kind", "in net worth", "archived", "country", "investment", "colour", "icon", "color"].map { head in heads.firstIndex { $0.lowercased() == head } }
        for (place, row) in rows.enumerated() {
            let number = place + 2
            if text(row, .type).lowercased() == "wallet" {
                guard !text(row, .wallet).isEmpty else { result.skipped.append((number, "A wallet without a name")); continue }
                guard let opening = text(row, .amount).isEmpty ? 0 : Self.amount(text(row, .amount)), abs(opening) <= 1e12 else { result.skipped.append((number, "No amount")); continue }
                let says = places.map { place in place.flatMap { row.indices.contains($0) ? row[$0].trimmingCharacters(in: .whitespacesAndNewlines).lowercased() : nil } ?? "" }
                let id = wallet(text(row, .wallet), Money(rawValue: text(row, .currency).uppercased()).flatMap { $0.known ? $0 : nil } ?? start.settings.currency, &result)
                guard let at = result.book.wallets.firstIndex(where: { $0.id == id }) else { continue }
                result.book.wallets[at].opening = opening
                result.book.wallets[at].inNetWorth = says[1] != "no"
                result.book.wallets[at].archived = says[2] == "yes"
                if let country = Land.all.first(where: { [$0.code, $0.name, $0.short].contains { $0.lowercased() == says[3] } }) { result.book.wallets[at].country = country.code }
                if let kind = DailyBook.investing.first(where: { $0.id == says[4] || $0.name.lowercased() == says[4] }) { result.book.wallets[at].invest = kind.id }
                if let kind = DailyBook.Kind(rawValue: says[0]) { result.book.wallets[at].kind = kind }
                // Its colour and icon, as the other app showed them.
                let colour = says[5].isEmpty ? says[7] : says[5]
                if colour.range(of: "^#[0-9a-f]{6}$", options: .regularExpression) != nil { result.book.wallets[at].color = colour.uppercased() }
                if let icon = DailyIcons.all.first(where: { $0 == says[6] }) { result.book.wallets[at].icon = icon }
                result.setUp.append(result.book.wallets[at].name)
                continue
            }
            guard let date = Self.day(text(row, .date), dayFirst: dayFirst) else { result.skipped.append((number, "No date")); continue }
            guard let amount = Self.amount(text(row, .amount)), abs(amount) <= 1e12 else { result.skipped.append((number, "No amount")); continue }
            let money = text(row, .currency).uppercased(), sign = text(row, .amount)
            let given = Money(rawValue: money).flatMap { $0.known ? $0 : nil }
            let currency = given ?? (money.contains("INR") || sign.contains("₹") ? Money.inr : money.contains("USD") || sign.contains("$") ? .usd : start.settings.currency)
            let wrote = text(row, .note), note = DailyBook.fit(note: wrote)
            if note != wrote { result.shortened += 1 }
            good.append(Row(
                number: number, date: date, amount: amount, type: text(row, .type).lowercased().isEmpty ? Self.bankSide(text(row, .amount)) : text(row, .type).lowercased(), category: text(row, .category), group: text(row, .group),
                note: note, wallet: text(row, .wallet), to: text(row, .to), currency: currency,
                toAmount: text(row, .toAmount).isEmpty ? nil : Self.amount(text(row, .toAmount)),
                addedNow: scheduledAt.map { at in date > today && !["yes", "true", "1"].contains(row.indices.contains(at) ? row[at].trimmingCharacters(in: .whitespacesAndNewlines).lowercased() : "") } ?? false
            ))
        }

        let signed = good.contains { $0.amount < 0 }
        var ids: [String: Int] = [:]
        let already = Set(start.entries.map(\.id))
        var seen = Set<String>()
        func add(_ row: Row, _ kind: DailyBook.EntryKind, to: Row? = nil) {
            let wallet = wallet(row.wallet, row.currency, &result)
            var target: String?, arrived: Double?
            if kind == .transfer {
                // One row names the wallet it goes to, which may be in another currency.
                let named = to == nil && !row.to.isEmpty ? result.book.wallets.filter { $0.name.compare(String(row.to.prefix(60)), options: .caseInsensitive) == .orderedSame } : []
                target = named.count == 1 ? named[0].id : self.wallet(to?.wallet ?? row.to, to?.currency ?? row.currency, &result)
                if let to, to.currency != row.currency { arrived = abs(to.amount) }
                else if to == nil, let given = row.toAmount, given != 0, result.book.wallet(target ?? "")?.currency != result.book.wallet(wallet)?.currency { arrived = abs(given) }
            }
            let key = "\(row.date)|\(abs(row.amount))|\(kind.rawValue)|\(wallet)|\(target ?? "")|\(row.category)|\(row.note)"
            ids[key, default: 0] += 1
            let entry = DailyBook.Entry(
                id: "i\(Self.hash(key))-\(ids[key]!)", type: kind, amount: abs(row.amount), wallet: wallet, to: target, toAmount: arrived,
                category: category(row, kind, &result), note: row.note, date: row.date
            )
            seen.insert(entry.id)
            if already.contains(entry.id) { result.known += 1 } else {
                var entry = entry
                entry.imp = tag
                if row.addedNow { entry.now = true }
                result.book.entries.append(entry)
                result.added += 1
            }
        }

        var halves: [Row] = []
        for row in good {
            if row.type.contains("transfer") || !row.to.isEmpty {
                if !row.to.isEmpty, row.to != row.wallet { add(row, .transfer) } else { halves.append(row) }
            } else if row.type.contains("income") || row.type.contains("deposit") || row.type == "credit" { add(row, .income) }
            else if row.type.contains("expense") || row.type.contains("spend") || row.type == "debit" { add(row, .expense) }
            else if signed { add(row, row.amount < 0 ? .expense : .income) }
            else { add(row, known(row.category, in: result.book).flatMap { result.book.group(of: $0.id) }?.type == .income ? .income : .expense) }
        }
        // Some apps write a transfer as two rows, one leaving and one arriving.
        while let out = halves.first {
            halves.removeFirst()
            let other = halves.firstIndex { $0.date == out.date && $0.wallet != out.wallet && ($0.amount < 0) != (out.amount < 0) && ($0.currency != out.currency || abs($0.amount) == abs(out.amount)) }
            guard let other else { result.skipped.append((out.number, "A transfer without its other wallet")); continue }
            let back = halves.remove(at: other)
            out.amount < 0 ? add(out, .transfer, to: back) : add(back, .transfer, to: out)
        }
        if replace {
            let before = result.book.entries.count
            result.book.entries.removeAll { !seen.contains($0.id) && Self.imported($0) }
            result.removed = before - result.book.entries.count
            let used = Set(result.book.entries.flatMap { [$0.wallet, $0.to] } + result.book.bills.flatMap { [$0.wallet, $0.to] })
            result.book.wallets.removeAll { $0.name == "Imported" && $0.opening == 0 && !used.contains($0.id) && $0.id != result.book.settings.wallet }
            let still = Set(result.book.entries.compactMap(\.imp))
            result.book.imports = result.book.imports?.filter { still.contains($0.id) }
        }
        result.skipped.sort { $0.row < $1.row }
        if result.added > 0 || !result.madeWallets.isEmpty {
            let clean = String(String(name.isEmpty ? "A file" : name).map { $0.isASCII && ($0.asciiValue ?? 32) < 32 ? " " : $0 }.prefix(80))
            let made = DailyBook.Import(id: tag, name: clean, at: Date().timeIntervalSince1970.rounded(.down), added: result.added, wallets: result.madeWallets, categories: result.madeCategories)
            result.book.imports = Array(((result.book.imports ?? []) + [made]).suffix(50))
        }
        return result
    }

    /// Imports made before each one was labelled, kept under one name.
    static let before = "before"
    struct Earlier: Identifiable, Equatable { let id, name: String; let at: Double; let left: Int }

    /// Every earlier import, newest first, with how many of its transactions are still there.
    static func earlier(_ book: DailyBook) -> [Earlier] {
        var left: [String: Int] = [:]
        for entry in book.entries where imported(entry) { left[entry.imp ?? before, default: 0] += 1 }
        var list = (book.imports ?? []).reversed().map { Earlier(id: $0.id, name: $0.name, at: $0.at, left: left[$0.id] ?? 0) }
        if let old = left[before] { list.append(Earlier(id: before, name: "Imports from before this list", at: 0, left: old)) }
        return list
    }

    /// Takes out one import: its transactions, and the wallets and categories it made that nothing else uses.
    static func remove(_ id: String, from start: DailyBook) -> (book: DailyBook, removed: Int) {
        var book = start
        let record = book.imports?.first { $0.id == id }
        let count = book.entries.count
        book.entries.removeAll { imported($0) && (id == before ? $0.imp == nil : $0.imp == id) }
        let busy = book.entries.map { ($0.wallet, $0.to, $0.category) } + book.bills.map { ($0.wallet, $0.to, $0.category) }
        let usedWallets = Set(busy.flatMap { [$0.0, $0.1 ?? ""] } + [book.settings.wallet ?? ""])
        let s = book.settings
        let usedCategories = Set(busy.map(\.2) + [s.expenseCategory, s.incomeCategory, s.transferCategory] + book.budget.sections.flatMap { $0.lines.map(\.category) })
        let wallets = Set((record?.wallets ?? []).filter { !usedWallets.contains($0) })
        let categories = Set((record?.categories ?? []).filter { !usedCategories.contains($0) })
        book.wallets.removeAll { wallets.contains($0.id) }
        book.categories.removeAll { categories.contains($0.id) }
        book.imports = book.imports?.filter { $0.id != id }
        return (book, count - book.entries.count)
    }

    private func known(_ name: String, in book: DailyBook) -> DailyBook.Category? {
        book.categories.first { $0.name.compare(name, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }
    }

    private func wallet(_ name: String, _ currency: Money, _ result: inout Result) -> String {
        if name.isEmpty, let usual = result.book.usualWallet, usual.currency == currency { return usual.id }
        let name = String((name.isEmpty ? "Imported" : name).prefix(60))
        let same = result.book.wallets.filter { $0.name.compare(name, options: .caseInsensitive) == .orderedSame }
        if let same = same.first(where: { $0.currency == currency }) ?? same.first(where: { _ in columns[.currency] == nil }) { return same.id }
        let made = DailyBook.Wallet(name: name, currency: currency)
        result.book.wallets.append(made)
        result.newWallets.append(name)
        result.madeWallets.append(made.id)
        return made.id
    }

    private func category(_ row: Row, _ kind: DailyBook.EntryKind, _ result: inout Result) -> String {
        // Whatever another app called it, a transfer is a transfer.
        if kind == .transfer || row.category.isEmpty { return result.book.usualCategory(kind) }
        if let same = known(row.category, in: result.book) { return same.id }
        let flow: DailyBook.Flow = kind == .income ? .income : kind == .transfer ? .savings : .expense
        let fallback = result.book.group(of: result.book.usualCategory(kind))?.id ?? result.book.groups.first?.id ?? "misc"
        var group = result.book.groups.first { $0.type == flow && $0.name.compare(row.group, options: .caseInsensitive) == .orderedSame }?.id
        if group == nil, !row.group.isEmpty, result.book.groups.count < 60 {
            let made = DailyBook.Group(name: String(row.group.prefix(60)), type: flow)
            result.book.groups.append(made)
            group = made.id
        }
        let made = DailyBook.Category(name: String(row.category.prefix(60)), group: group ?? fallback)
        result.book.categories.append(made)
        result.newCategories.append(made.name)
        result.madeCategories.append(made.id)
        return made.id
    }

    /// The same words always give the same id (FNV-1a).
    static func hash(_ text: String) -> String {
        String(text.utf8.reduce(0xcbf2_9ce4_8422_2325 as UInt64) { ($0 ^ UInt64($1)) &* 0x100_0000_01b3 }, radix: 36)
    }
}

struct DailyProblem: LocalizedError {
    let errorDescription: String?
    /// The server was not reached, so trying again may work.
    var offline = false
    /// The request went out and no answer came back, so it may have been saved.
    var unsure = false
    init(_ text: String, offline: Bool = false, unsure: Bool = false) { (errorDescription, self.offline, self.unsure) = (text, offline, unsure) }
}

extension DailySums {
    /// The rows of a Daily export. With `wallets`, each comes first in its order, with what the importer needs to set it up the same.
    func tableRows(_ period: Period, wallets: [DailyBook.Wallet] = [], keep: (DailyBook.Entry) -> Bool = { _ in true }) -> [[String]] {
        let names = Dictionary(whole.wallets.map { ($0.id, $0) }) { a, _ in a }
        let more = !wallets.isEmpty
        func fixed(_ amount: Double, _ wallet: String?) -> String { String(format: "%.\(max(2, wallet.flatMap { names[$0]?.currency.digits } ?? 2))f", amount) }
        let kept = entries(in: period).filter(keep)
        // Only when something dated later was added now: "Scheduled" tells an import which of those wait for their day.
        let timed = kept.contains { $0.now == true }
        let head = ["Date", "Type", "Amount", "Currency", "Category", "Category group", "Wallet", "To wallet", "To amount", "Note"] + (more ? ["Wallet kind", "In net worth", "Archived", "Country", "Colour", "Icon", "Investment"] : []) + (timed ? ["Scheduled"] : [])
        let described = wallets.map { w in
            ["", "Wallet", fixed(w.opening, w.id), w.currency.rawValue, "", "", w.name, "", "", "", w.kind.rawValue, w.inNetWorth ? "yes" : "no", w.archived ? "yes" : "no",
             w.country ?? "", w.color, w.icon, w.invest.flatMap { id in DailyBook.investing.first { $0.id == id }?.name } ?? ""] + (timed ? [""] : [])
        }
        let lines = kept.sorted { ($0.date, $0.id) < ($1.date, $1.id) }.map { entry -> [String] in
            [
                "\(entry.date)", entry.type.name, (entry.type == .income ? "" : "-") + fixed(entry.amount, entry.wallet), names[entry.wallet]?.currency.rawValue ?? "",
                book.category(entry.category)?.name ?? "", book.group(of: entry.category)?.name ?? "", names[entry.wallet]?.name ?? "",
                entry.to.flatMap { names[$0]?.name } ?? "", entry.toAmount.map { fixed($0, entry.to) } ?? "", entry.note,
            ] + (more ? Array(repeating: "", count: 7) : []) + (timed ? [entry.now == true ? "no" : entry.date > today ? "yes" : ""] : [])
        }
        return [head] + described + lines
    }

    /// The same kind of file, for a spreadsheet or another app.
    func csv(_ period: Period, wallets: [DailyBook.Wallet] = [], keep: (DailyBook.Entry) -> Bool = { _ in true }) -> String {
        func cell(_ text: String) -> String {
            // A spreadsheet would run a cell that starts like a formula; amounts are written here and stay numbers.
            let number = text.range(of: "^-[0-9]+(\\.[0-9]+)?$", options: .regularExpression) != nil
            let safe = !number && text.first.map { "=+-@\t\r".contains($0) } == true ? "'" + text : text
            return safe.contains { ",\"\n\r;".contains($0) } ? "\"" + safe.replacingOccurrences(of: "\"", with: "\"\"") + "\"" : safe
        }
        return tableRows(period, wallets: wallets, keep: keep).map { $0.map(cell).joined(separator: ",") }.joined(separator: "\r\n") + "\r\n"
    }
}
