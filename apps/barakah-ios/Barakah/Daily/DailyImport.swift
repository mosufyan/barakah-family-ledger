import Foundation

/// Reads transactions another app exported as a table of text (CSV). The columns
/// are guessed from their names, and the person can correct every guess.
struct DailyImport {
    enum Field: String, CaseIterable, Identifiable {
        case date, amount, type, category, group, note, wallet, to, toAmount, toCurrency, currency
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
            case .toCurrency: "To currency"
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
            case .toCurrency: ["to currency", "currency received"]
            case .currency: ["currency", "currency code"]
            }
        }
    }

    static let mostBytes = 8_000_000

    let heads: [String]
    let rows: [[String]]
    /// Each row's number as a spreadsheet shows it, empty rows counted.
    let lines: [Int]
    var columns: [Field: Int]
    /// Its cells are split by semicolons, as Excel does where a comma is the decimal mark.
    let semicolons: Bool
    /// 20/12/2026 rather than 12/20/2026.
    var dayFirst: Bool
    /// The dates could be read either way, so it is worth asking.
    let dayUnsure: Bool
    /// Takes out entries from earlier imports that this file does not have.
    var replace = false
    /// The file's name, shown in the list of earlier imports.
    var name = ""

    init(_ text: String) throws {
        let table = Self.table(text), top = String(text.prefix(200))
        if top.range(of: "^\\s*[{\\[]\\s*\"", options: .regularExpression) != nil { throw DailyProblem("This is a backup, with no table of transactions in it. Open Reports and backup, then Import, to bring it back.") }
        if top.range(of: "^\\uFEFF?\"?# Summary", options: .regularExpression) != nil { throw DailyProblem("This is the CSV of a whole year from Reports, which is for reading: it has no table of transactions Barakah can bring back. Use that year's Excel file, or a backup.") }
        guard let first = table.first, first.count > 1, table.count > 1 else {
            throw DailyProblem("This file has no table of transactions in it. Export a CSV file and choose that.")
        }
        var heads = first.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        let kept = table.enumerated().dropFirst().filter { $0.element.contains { !$0.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty } }
        var rows = kept.map(\.element)
        let sides = Self.joinSides(heads, rows)
        if let sides { (heads, rows) = (sides.heads, sides.rows) }
        var columns = Self.guess(heads)
        if let sides { (columns[.amount], columns[.type]) = (sides.out, sides.into) }
        (self.heads, self.rows, self.columns, lines) = (heads, rows, columns, kept.map { $0.offset + 1 })
        let dates = columns[.date].map { place in rows.map { $0.indices.contains(place) ? $0[place] : "" } } ?? []
        let slashed = dates.compactMap(Self.numbers).filter { $0.0 <= 31 && $0.2 > 31 }
        let mustDay = slashed.contains { $0.0 > 12 }, mustMonth = slashed.contains { $0.1 > 12 }
        dayUnsure = !slashed.isEmpty && !mustDay && !mustMonth
        semicolons = Self.opened(text).comma == ";"
        // Dots, and semicolons between cells, are how places that write the day first save a file.
        dayFirst = mustDay || (dayUnsure && (semicolons || dates.contains { $0.range(of: "^\\s*[0-9]{1,2}\\.", options: .regularExpression) != nil }))
    }

    // MARK: Reading the file

    /// The text of a chosen file. Excel saves "Unicode text" as UTF-16, with or without its mark at the start,
    /// and older bank exports use Windows letters.
    static func text(_ data: Data) throws -> String {
        let bytes = [UInt8](data.prefix(400))
        if let wrong = wrongFile(bytes) { throw DailyProblem(wrong) }
        func zeros(_ odd: Int) -> Int { bytes.enumerated().filter { $0.offset % 2 == odd && $0.element == 0 }.count }
        let some = Double(bytes.count) * 0.3
        let wide: String.Encoding? = bytes.starts(with: [0xFF, 0xFE]) || bytes.starts(with: [0xFE, 0xFF]) ? .utf16
            : bytes.count >= 4 && Double(zeros(1)) > some && zeros(0) == 0 ? .utf16LittleEndian : bytes.count >= 4 && Double(zeros(0)) > some && zeros(1) == 0 ? .utf16BigEndian : nil
        guard let text = String(data: data, encoding: wide ?? .utf8) ?? String(data: data, encoding: .windowsCP1252) ?? String(data: data, encoding: .isoLatin1) else {
            throw DailyProblem("This file can't be read as text. Export it as CSV.")
        }
        return text
    }

    /// Why a chosen file cannot be Daily's, by how it starts: a PDF or a picture is for reading only.
    static func wrongFile(_ bytes: [UInt8]) -> String? {
        if bytes.starts(with: [0x25, 0x50, 0x44, 0x46]) { return "A PDF is for reading and printing only. To bring transactions in, export a CSV or Excel file and choose that." }
        if bytes.starts(with: [0x89, 0x50, 0x4E, 0x47]) || bytes.starts(with: [0xFF, 0xD8, 0xFF]) || bytes.starts(with: [0x47, 0x49, 0x46, 0x38]) { return "A photo is for looking at only. To bring transactions in, export a CSV or Excel file and choose that." }
        if bytes.starts(with: [0xD0, 0xCF, 0x11, 0xE0]) { return "This is a locked or very old Excel file. If Barakah locked it, open Reports and backup, then Import. If not, save it again as .xlsx or CSV." }
        return nil
    }

    /// A spreadsheet runs a cell that starts like a formula, so such words get a ' in front in a CSV file
    /// (OWASP), and words that already start with ' before such a sign get one more. Reading takes one off,
    /// so what comes back is exactly what was typed. A plain negative number needs nothing.
    private static func risky(_ text: String) -> Bool { text.unicodeScalars.first { $0 != "'" }.map { "=+-@\t\r\n\u{FF1D}\u{FF0B}\u{FF0D}\u{FF20}".unicodeScalars.contains($0) } ?? false }
    static func guarded(_ text: String) -> String { risky(text) && text.range(of: "^-[0-9]+(\\.[0-9]+)?\\z", options: .regularExpression) == nil ? "'" + text : text }
    static func unguarded(_ text: String) -> String { text.unicodeScalars.first == "'" && risky(text) ? String(String.UnicodeScalarView(text.unicodeScalars.dropFirst())) : text }

    /// The text without its mark, with one kind of line break and without Excel's own "sep=;" line, and what splits its cells.
    private static func opened(_ given: String) -> (text: [Unicode.Scalar], comma: Unicode.Scalar) {
        var text: [Unicode.Scalar] = []
        text.reserveCapacity(given.unicodeScalars.count)
        var after = false
        for scalar in given.unicodeScalars {
            if scalar == "\r" { text.append("\n") } else if !(scalar == "\n" && after) { text.append(scalar) }
            after = scalar == "\r"
        }
        if text.first == "\u{FEFF}" { text.removeFirst() }
        let top = text.prefix { $0 != "\n" }
        let line = String(String.UnicodeScalarView(top)).replacingOccurrences(of: "\"", with: "").lowercased()
        if line.hasPrefix("sep="), top.count < text.count, let sign = line.unicodeScalars.dropFirst(4).first, line.unicodeScalars.dropFirst(5).allSatisfy({ ",;\t".unicodeScalars.contains($0) }) {
            text.removeFirst(top.count + 1)
            if ",;\t".unicodeScalars.contains(sign) { return (text, sign) }
        }
        let head = text.prefix { $0 != "\n" }
        var best: (sign: Unicode.Scalar, count: Int) = (",", head.filter { $0 == "," }.count)
        for sign in [";", "\t"] as [Unicode.Scalar] { let count = head.filter { $0 == sign }.count; if count > best.count { best = (sign, count) } }
        return (text, best.sign)
    }

    static func table(_ given: String) -> [[String]] {
        let (text, comma) = opened(given)
        var table: [[String]] = [], row: [String] = [], cell = String.UnicodeScalarView(), quoted = false, place = 0
        func endCell() { row.append(String(cell)); cell = String.UnicodeScalarView() }
        while place < text.count {
            let letter = text[place]
            if quoted {
                if letter != "\"" { cell.append(letter) }
                else if place + 1 < text.count, text[place + 1] == "\"" { cell.append("\""); place += 1 }
                else { quoted = false }
            } else if letter == "\"", cell.isEmpty { quoted = true }
            else if letter == comma { endCell() }
            else if letter == "\n" { endCell(); table.append(row); row = [] }
            else { cell.append(letter) }
            place += 1
        }
        if !cell.isEmpty || !row.isEmpty { endCell(); table.append(row) }
        return table
    }

    /// How banks name the two columns money goes out and comes in by, and the balance after each line.
    private static let sideOut = "\\b(debits?|withdrawals?|withdrawn|(paid|money) out)\\b", sideIn = "\\b(credits?|deposits?|(paid|money) in)\\b", sideLeft = "\\bbalance\\b"
    private static func has(_ text: String, _ pattern: String) -> Bool { text.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil }

    /// A bank's file often has money out in one column and money in in another. They become one amount, and whether it is
    /// an expense or income. A line with both or neither keeps no amount, so it is left out and shown, never guessed.
    private static func joinSides(_ heads: [String], _ rows: [[String]]) -> (out: Int, into: Int, heads: [String], rows: [[String]])? {
        let names = heads.map { $0.replacingOccurrences(of: "_", with: " ") }
        func only(_ side: String, _ other: String) -> Int? {
            let places = names.indices.filter { has(names[$0], side) && !has(names[$0], other) && !has(names[$0], sideLeft) }
            return places.count == 1 ? places[0] : nil
        }
        guard let out = only(sideOut, sideIn), let into = only(sideIn, sideOut), !names.contains(where: { has($0, "^\\s*amount\\s*$") }) else { return nil }
        func cell(_ row: [String], _ place: Int) -> String { row.indices.contains(place) ? row[place] : "" }
        // "Credit card" and "Debit card" are kinds of card, not sides: every line of a pair holds an amount or nothing.
        guard rows.allSatisfy({ row in [out, into].allSatisfy { has(cell(row, $0), "^[^\\p{L}]*(\\p{L}{1,3}\\.?)?[^\\p{L}]*(cr|dr)?\\.?\\s*$") } }) else { return nil }
        func holds(_ text: String) -> Bool { plainDigits(text).contains { ("1"..."9").contains($0) } }
        func bare(_ text: String) -> String {
            var text = text
            for (from, to) in [("^\\s*[-–−]", ""), ("\\s*(cr|dr)\\.?\\s*$", ""), ("^\\s*\\((.*)\\)\\s*$", "$1")] {
                text = text.replacingOccurrences(of: from, with: to, options: [.regularExpression, .caseInsensitive])
            }
            return text.trimmingCharacters(in: .whitespacesAndNewlines)
        }
        var named = heads
        (named[out], named[into]) = ("Amount", "Expense or income")
        return (out, into, named, rows.map { row in
            var next = row
            while next.count <= max(out, into) { next.append("") }
            let paid = holds(next[out]), got = holds(next[into])
            (next[out], next[into]) = paid == got ? ("", "") : (bare(paid ? next[out] : next[into]), paid ? "expense" : "income")
            return next
        })
    }

    static func guess(_ heads: [String]) -> [Field: Int] {
        let names = heads.map { $0.lowercased().replacingOccurrences(of: "_", with: " ").trimmingCharacters(in: .whitespaces) }
        var found: [Field: Int] = [:]
        for exact in [true, false] {
            for field in Field.allCases where found[field] == nil {
                for word in field.words where found[field] == nil {
                    found[field] = names.indices.first { place in
                        !found.values.contains(place) && (exact ? names[place] == word : word.count > 3 && names[place].contains(word)
                            && !(field == .amount && [sideOut, sideIn, sideLeft].contains { has(names[place], $0) }))
                    }
                }
            }
        }
        return found
    }

    /// The three numbers of 12/20/2026, 20.12.26 or 2026-12-20.
    private static func numbers(_ text: String) -> (Int, Int, Int)? {
        let start = plainDigits(text).trimmingCharacters(in: .whitespacesAndNewlines).prefix { ("0"..."9").contains($0) || "/-.".contains($0) }
        let parts = start.split { "/-.".contains($0) }.compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        // 20.12.26 means 2026.
        return (parts[0], parts[1], parts[0] <= 31 && parts[2] < 100 ? 2000 + parts[2] : parts[2])
    }

    private static let months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

    static func day(_ text: String, dayFirst: Bool) -> Day? {
        if let (a, b, c) = numbers(text) {
            if a > 31 { return Day(valid: a, b, c) }
            return dayFirst ? Day(valid: c, b, a) : Day(valid: c, a, b)
        }
        let plain = plainDigits(text).trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        // A real date in an Excel file is a count of days since the end of 1899.
        if plain.wholeMatch(of: /[0-9]{5}(\.[0-9]+)?/) != nil, let count = Double(plain), count >= 20_000, count < 80_000 { return Day(1899, 12, 30).adding(days: Int(count)) }
        // Excel also writes 15-Mar-26.
        let found: (month: Substring, day: Substring, year: Substring)
        if let m = plain.wholeMatch(of: /(?:[a-z]+, )?([a-z]{3,9}) ([0-9]{1,2}),? ([0-9]{4})/) { found = (m.1, m.2, m.3) }
        else if let m = plain.wholeMatch(of: /(?:[a-z]+, )?([0-9]{1,2})[ -]([a-z]{3,9})[ -]([0-9]{4}|[0-9]{2})/) { found = (m.2, m.1, m.3) }
        else { return nil }
        guard let month = months.firstIndex(of: String(found.month.prefix(3))), let day = Int(found.day), let year = Int(found.year) else { return nil }
        return Day(valid: year < 100 ? 2000 + year : year, month + 1, day)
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
    /// - Parameter decimal: the file's own decimal mark, when the rest of the file shows it: "12,500" is twelve and a half dinars there.
    static func amount(_ given: String, decimal: Character? = nil) -> Double? {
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
            } else if decimal == "," ? sign == "." && grouped([whole, after]) : sign == "," && after.count == 3 && grouped([whole, after]) {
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

    /// "," when a file writes its decimals with a comma, as Excel does in much of Europe: some amount shows it
    /// ("12,50") and none shows the opposite ("12.50" or "1,234.50").
    private static func decimal(_ cells: [String]) -> Character? {
        let all = cells.joined(separator: "\n")
        func seen(_ signs: String...) -> Bool { signs.contains { all.range(of: $0, options: .regularExpression) != nil } }
        return seen("[0-9],[0-9]{1,2}(?![0-9,])", "[0-9],[0-9]{4,}", "\\.[0-9]{3},[0-9]") && !seen("[0-9]\\.[0-9]{1,2}(?![0-9.])", "[0-9]\\.[0-9]{4,}", ",[0-9]{2,3}[.,][0-9]") ? "," : nil
    }

    /// An amount with its currency's decimals, and more only when it has more, so it reads back as the same number.
    static func text(_ amount: Double, _ digits: Int = 2) -> String {
        let amount = amount == 0 ? 0 : amount
        for places in max(2, digits)..<8 {
            let text = String(format: "%.\(places)f", amount)
            if abs((Double(text) ?? 0) - amount) < 1e-9 { return text }
        }
        return String(format: "%.8f", amount)
    }

    /// The currency a cell names, by code, symbol or name. Nil when it names one Barakah does not know.
    private static func currency(named text: String) -> Money? {
        let said = text.uppercased()
        if let money = Money(rawValue: said), money.known { return money }
        if said.contains("INR") || said == "₹" { return .inr }
        if said.contains("USD") || said == "$" { return .usd }
        return Money.allCases.first { $0.symbol.trimmingCharacters(in: .whitespacesAndNewlines).uppercased() == said || $0.name.uppercased() == said }
    }
    /// "IN" or "India", as its code.
    private static func country(named text: String) -> String {
        let said = text.lowercased()
        return said.isEmpty ? "" : (Land.all.first { $0.code.lowercased() == said } ?? Land.all.first { [$0.name, $0.short].contains { $0.lowercased() == said } })?.code ?? ""
    }

    /// As much as the server takes, never half a letter: it counts an emoji as two or more.
    static func fit(_ text: String, _ most: Int) -> String {
        var kept = text.prefix(most)
        while kept.utf16.count > most { kept = kept.dropLast() }
        return String(kept)
    }
    /// A name as it is compared: "CASH" is "Cash".
    static func folded(_ name: String) -> String { name.lowercased() }
    private static func same(_ a: String, _ b: String) -> Bool { a.compare(b, options: .caseInsensitive) == .orderedSame }
    private static func alike(_ a: String, _ b: String) -> Bool { a.compare(b, options: [.caseInsensitive, .diacriticInsensitive]) == .orderedSame }

    /// Each wallet's name in a file, by its id. Two wallets in one currency with the same name would become one
    /// when the file comes back, so the second is "Cash (2)".
    static func walletNames(_ book: DailyBook) -> [String: String] {
        var names: [String: String] = [:], used = Set<String>()
        for wallet in book.wallets {
            func key(_ name: String) -> String { "\(folded(name))|\(wallet.currency.rawValue)" }
            var name = wallet.name, n = 2
            while used.contains(key(name)) { let end = " (\(n))"; name = fit(wallet.name, 60 - end.count) + end; n += 1 }
            used.insert(key(name))
            names[wallet.id] = name
        }
        return names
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
        /// Why the book would be more than the server keeps. Nothing when it fits.
        var full = ""
    }

    private struct Row { let number: Int; let date: Day; let amount: Double; let currency: Money; let type, category, group, note, wallet, to: String; let toAmount: Double; let toCurrency: Money?; let off, addedNow: Bool }
    private struct Described { let name: String; let currency: Money; let country: String; let opening: Double; let day: Day?; let kind: DailyBook.Kind?; let inNetWorth, archived: Bool; let color, icon, invest: String?; let goal, cash, start: Double?; let valuedOn: Day? }
    private struct Look { let category: Bool; let name, group: String; let type: DailyBook.Flow; let hidden: Bool; let color: String; let icon: String? }

    /// An entry some import made, by the shape of its id.
    static func imported(_ entry: DailyBook.Entry) -> Bool {
        let id = entry.id.utf8
        guard id.first == 105, let dash = id.lastIndex(of: 45) else { return false }
        func digit(_ c: UInt8) -> Bool { (48...57).contains(c) }
        let hash = id[id.index(after: id.startIndex)..<dash], turn = id[id.index(after: dash)...]
        return !hash.isEmpty && !turn.isEmpty && hash.allSatisfy { digit($0) || (97...122).contains($0) } && turn.allSatisfy(digit)
    }

    /// Puts every row into a copy of the book. Importing the same file again adds nothing twice, even into the
    /// book it was exported from: a row that says the same as a typed entry is that entry, each one once, so
    /// true twins on one day all stay.
    /// A row whose type is "Wallet" describes a wallet, with what was in it as its Date began. "Group" and
    /// "Category" rows do the same for those. Only what this import makes is set up that way: a wallet that is
    /// already here stays as it is. The website has the same rules in table.js: change both together.
    /// - Parameter keep: entries of the file left out of its rows, so `replace` never takes them out.
    func into(_ start: DailyBook, today: Day = .today, rates: Rates = Rates(), keep: [String] = []) -> Result {
        var result = Result(book: start)
        // This import's own label, on every entry it adds and in the list of earlier imports.
        var made = DailyBook.Import(at: Date().timeIntervalSince1970.rounded(.down))
        var madeGroups: [String] = [], madeOpenings: [DailyBook.Import.Opening] = []
        var good: [Row] = [], described: [Described] = [], looks: [Look] = []

        // MARK: Each row
        func raw(_ row: [String], _ place: Int?) -> String { place.flatMap { row.indices.contains($0) ? row[$0].trimmingCharacters(in: .whitespacesAndNewlines) : nil } ?? "" }
        let headings = heads.map { $0.lowercased() }
        let places = Dictionary(uniqueKeysWithValues: ["wallet kind", "in net worth", "archived", "country", "investment", "colour", "color", "icon", "goal", "cash in it", "category kind", "left out of budget", "scheduled", "put in", "updated"].map { ($0, headings.firstIndex(of: $0)) })
        let amounts = rows.map { raw($0, columns[.amount]) }
        var decimal = Self.decimal(amounts + rows.map { raw($0, columns[.toAmount]) })
        // Dinars alone, "12,500" in every row, show no decimal mark; semicolons between cells do.
        if decimal == nil, semicolons, !amounts.contains(where: { $0.range(of: "[0-9]\\.[0-9]", options: .regularExpression) != nil }),
           rows.contains(where: { Money(rawValue: raw($0, columns[.currency]).uppercased())?.digits == 3 }) { decimal = "," }
        func number(_ text: String) -> Double? { Self.amount(text, decimal: decimal).flatMap { abs($0) <= 1e12 ? $0 : nil } }
        func shown(_ text: String) -> String { "\"\(text.prefix(40))\"" }
        for (place, row) in rows.enumerated() {
            let line = lines[place]
            func cell(_ field: Field) -> String { raw(row, columns[field]) }
            func words(_ field: Field) -> String { Self.unguarded(cell(field)) }
            func extra(_ head: String) -> String { raw(row, places[head] ?? nil) }
            func says(_ head: String) -> String { extra(head).lowercased() }
            func skip(_ reason: String) { result.skipped.append((line, reason)) }
            let type = cell(.type).lowercased(), money = cell(.currency), sign = cell(.amount)
            let color = says("colour").isEmpty ? says("color") : says("colour")
            let hex = color.range(of: "^#[0-9a-f]{6}$", options: .regularExpression) != nil ? color.uppercased() : nil
            if type == "group" || type == "category", cell(.date).isEmpty {
                let what = type == "group" ? "Category group" : "Category"
                guard !words(type == "group" ? .group : .category).isEmpty else { skip("\(what) is empty. Give it a name, or take this row out."); continue }
                looks.append(Look(category: type == "category", name: Self.fit(words(.category), 60), group: Self.fit(words(.group), 60), type: DailyBook.Flow(rawValue: says("category kind")) ?? .expense,
                                  hidden: says("archived") == "yes", color: hex ?? "", icon: DailyIcons.all.first { $0 == extra("icon") }))
                continue
            }
            guard let currency = money.isEmpty ? (sign.contains("₹") ? .inr : sign.contains("$") ? .usd : start.settings.currency) : Self.currency(named: money) else {
                skip("Currency: \(shown(money)) is not one Barakah knows. Use three letters, like USD or INR."); continue
            }
            if type == "wallet" {
                guard !cell(.wallet).isEmpty else { skip("Wallet is empty. Give this wallet a name."); continue }
                guard let opening = sign.isEmpty ? 0 : number(sign) else { skip("Amount: \(shown(sign)) is not an amount. Write a plain number, like 42.50."); continue }
                described.append(Described(
                    name: words(.wallet), currency: currency, country: Self.country(named: extra("country")), opening: opening, day: Self.day(cell(.date), dayFirst: dayFirst),
                    kind: DailyBook.Kind(rawValue: says("wallet kind")), inNetWorth: says("in net worth") != "no", archived: says("archived") == "yes", color: hex,
                    icon: DailyIcons.all.first { $0 == says("icon") || $0 == extra("icon") }, invest: DailyBook.investing.first { [$0.id, $0.name.lowercased()].contains(says("investment")) }?.id,
                    goal: number(extra("goal")), cash: number(extra("cash in it")),
                    start: number(extra("put in")), valuedOn: Self.day(extra("updated"), dayFirst: dayFirst)
                ))
                continue
            }
            guard let date = Self.day(cell(.date), dayFirst: dayFirst) else {
                skip(columns[.date] == nil ? "No Date column is chosen. Choose it under Columns." : cell(.date).isEmpty ? "Date is empty. Write a day like 2026-03-15." : "Date: \(shown(cell(.date))) is not a day Barakah can read. Write it like 2026-03-15."); continue
            }
            guard let amount = number(sign) else {
                skip(columns[.amount] == nil ? "No Amount column is chosen. Choose it under Columns." : sign.isEmpty ? "Amount is empty. Write a plain number, like 42.50." : "Amount: \(shown(sign)) is not an amount. Write a plain number, like 42.50."); continue
            }
            let moves = type.contains("transfer") || !cell(.to).isEmpty
            guard let toAmount = moves && !cell(.toAmount).isEmpty ? number(cell(.toAmount)) : 0 else { skip("To amount: \(shown(cell(.toAmount))) is not an amount. Write a plain number, like 42.50, or leave it empty."); continue }
            var toCurrency: Money?
            if moves, !cell(.toCurrency).isEmpty {
                toCurrency = Self.currency(named: cell(.toCurrency))
                if toCurrency == nil { skip("To currency: \(shown(cell(.toCurrency))) is not one Barakah knows. Use three letters, like USD or INR."); continue }
            }
            // A note too long to keep is shortened, and counted so the person is told before anything is added.
            let note = DailyBook.fit(note: words(.note))
            if note != words(.note) { result.shortened += 1 }
            good.append(Row(
                number: line, date: date, amount: amount, currency: currency, type: type.isEmpty ? Self.bankSide(sign) : type, category: words(.category), group: words(.group), note: note, wallet: words(.wallet), to: words(.to),
                toAmount: abs(toAmount), toCurrency: toCurrency, off: says("left out of budget") == "yes",
                addedNow: places["scheduled"]! != nil && date > today && !["yes", "true", "1"].contains(says("scheduled"))
            ))
        }

        // MARK: Wallets
        var names: [String: [DailyBook.Wallet]]?
        /// Wallets already here, by the name a file gives them.
        func named(_ name: String) -> [DailyBook.Wallet] {
            if names == nil {
                let labels = Self.walletNames(result.book)
                names = Dictionary(grouping: result.book.wallets) { Self.folded(labels[$0.id] ?? $0.name) }
            }
            return names![Self.folded(name)] ?? []
        }
        func walletFor(_ given: String, _ currency: Money) -> String {
            if given.isEmpty, let usual = result.book.usualWallet, usual.currency == currency { return usual.id }
            let name = Self.fit(given.isEmpty ? "Imported" : given, 60), list = named(name)
            if let found = list.first(where: { $0.currency == currency }) ?? (columns[.currency] == nil ? list.first : nil) { return found.id }
            let new = DailyBook.Wallet(name: name, currency: currency)
            result.book.wallets.append(new)
            names = nil
            result.newWallets.append(name)
            made.wallets.append(new.id)
            return new.id
        }
        /// The wallet a one-row transfer goes to, never the one it leaves. Nothing when the row names no other.
        func arrivesIn(_ row: Row, _ from: String) -> String? {
            let own = Self.folded(row.to) == Self.folded(row.wallet)
            if let currency = row.toCurrency {
                let id = own && currency == row.currency ? from : walletFor(row.to, currency)
                return id == from ? nil : id
            }
            let list = named(Self.fit(row.to, 60)).filter { $0.id != from }
            if list.isEmpty { return own ? nil : walletFor(row.to, row.currency) }
            // Two of one name: a different amount arriving says it is the one in another currency.
            let crossed = row.toAmount > 0 && row.toAmount != abs(row.amount)
            return (list.first { ($0.currency != row.currency) == crossed } ?? list[0]).id
        }

        // MARK: Groups and categories
        let usual = DailyBook.fresh()
        func typeOf(_ c: DailyBook.Category) -> DailyBook.Flow? { result.book.groups.first { $0.id == c.group }?.type }
        func nameOfGroup(_ c: DailyBook.Category) -> String { result.book.groups.first { $0.id == c.group }?.name ?? "" }
        /// One every book starts with, that nobody has changed yet.
        func untouched(_ c: DailyBook.Category) -> Bool { usual.category(c.id).map { $0.name == c.name && $0.group == c.group && $0.icon == c.icon && c.removed != true } ?? false }
        func addGroup(_ name: String, _ color: String, _ type: DailyBook.Flow) -> String {
            let new = DailyBook.Group(name: Self.fit(name, 60), color: color.isEmpty ? DailyIcons.fresh(result.book) : color, type: type)
            result.book.groups.append(new)
            madeGroups.append(new.id)
            return new.id
        }
        func addCategory(_ name: String, _ group: String, _ icon: String, hidden: Bool = false) -> String {
            let new = DailyBook.Category(name: Self.fit(name, 60), group: group, icon: icon, removed: hidden ? true : nil)
            result.book.categories.append(new)
            result.newCategories.append(new.name)
            made.categories.append(new.id)
            return new.id
        }
        func usualGroup(_ type: DailyBook.Flow) -> String {
            let found = type == .savings ? result.book.groups.first { $0.type == .savings } : result.book.group(of: result.book.usualCategory(type == .income ? .income : .expense))
            return found?.id ?? result.book.groups.first?.id ?? "misc"
        }
        func key(_ name: String, _ group: String) -> String { "\(Self.folded(name))|\(Self.folded(group))" }
        for look in looks where !look.category {
            if let at = result.book.groups.firstIndex(where: { $0.type == look.type && Self.same($0.name, look.group) }) {
                let here = result.book.groups[at]
                if !look.color.isEmpty, usual.groups.first(where: { $0.id == here.id })?.color == here.color { result.book.groups[at].color = look.color }
            } else if result.book.groups.count < Self.most.groups { _ = addGroup(look.group, look.color, look.type) }
        }
        let inUse = Set(start.entries.map(\.category) + start.bills.map(\.category))
        var taken = Set<String>(), ready: [String: [String]] = [:]
        // Those already in the group they name go first, so one that is new in another group never takes them.
        let settled = looks.filter(\.category).map { look in
            (look, result.book.categories.contains { Self.folded($0.name) == Self.folded(look.name) && typeOf($0) == look.type && Self.same(nameOfGroup($0), look.group) })
        }
        for (look, _) in settled.filter(\.1) + settled.filter({ !$0.1 }) {
            let group = result.book.groups.first { $0.type == look.type && Self.same($0.name, look.group) }?.id ?? (look.group.isEmpty ? usualGroup(look.type) : addGroup(look.group, look.color, look.type))
            let list = result.book.categories.filter { Self.folded($0.name) == Self.folded(look.name) && typeOf($0) == look.type && !taken.contains($0.id) }
            // The one every book starts with, moved or hidden in the file's book, unless it is already in use here.
            var here = list.first { $0.group == group } ?? list.first { untouched($0) && !inUse.contains($0.id) }
            if let one = here, untouched(one), let at = result.book.categories.firstIndex(where: { $0.id == one.id }) {
                result.book.categories[at].name = look.name
                result.book.categories[at].group = group
                result.book.categories[at].icon = look.icon ?? one.icon
                if look.hidden, !inUse.contains(one.id) { result.book.categories[at].removed = true }
            }
            // Moved to another group since: it stays where it is now.
            here = here ?? list.first { !made.categories.contains($0.id) }
            let id = here?.id ?? addCategory(look.name, group, look.icon ?? Self.icon(look.name), hidden: look.hidden)
            taken.insert(id)
            ready[key(look.name, look.group), default: []].append(id)
        }
        func findCategory(_ row: Row, _ type: DailyBook.Flow) -> String {
            let all = result.book.categories
            func pick(_ list: [DailyBook.Category]) -> DailyBook.Category? { list.first { typeOf($0) == type } ?? list.first }
            let said = (ready[key(row.category, row.group)] ?? []).compactMap { result.book.category($0) }
            // The same name in the same group is the same category, whichever way the money went.
            if let exact = pick(said) ?? (row.group.isEmpty ? nil : pick(all.filter { Self.same($0.name, row.category) && Self.same(nameOfGroup($0), row.group) })) { return exact.id }
            // An expense called Refund is not income: only a group of its own kind will do.
            let alike = all.filter { typeOf($0) == type && Self.alike($0.name, row.category) }
            if let found = alike.first(where: { Self.same($0.name, row.category) }) ?? alike.first { return found.id }
            let wantedName = Self.key(row.category)
            if !wantedName.isEmpty, let found = all.first(where: { $0.removed != true && Self.key($0.name) == wantedName && typeOf($0) == type }) { return found.id }
            let groups = result.book.groups.filter { $0.type == type }
            // Another app's "Transportation" belongs in Transport, not in a second group beside it.
            let wanted = Self.key(row.group)
            let other = wanted.isEmpty ? nil : Self.groupWords.first { $0.1.split(separator: " ").contains { $0 == wanted } }?.0
            var group = (groups.first { Self.same($0.name, row.group) } ?? groups.first { !wanted.isEmpty && Self.key($0.name) == wanted } ?? groups.first { other != nil && $0.id == (type == .income ? "income" : other) })?.id
            if group == nil, !row.group.isEmpty, result.book.groups.count < Self.most.groups { group = addGroup(row.group, "", type) }
            // One that newer books start with keeps the icon it has there.
            let starter = usual.categories.first { c in Self.same(c.name, row.category) && usual.groups.first { $0.id == c.group }?.type == type }
            return addCategory(row.category, group ?? usualGroup(type), starter?.icon ?? Self.icon(row.category))
        }
        var asked: [[String]: String] = [:]
        func categoryFor(_ row: Row, _ kind: DailyBook.EntryKind) -> String {
            // Whatever another app called it, a transfer is a transfer.
            if kind == .transfer || row.category.isEmpty { return result.book.usualCategory(kind) }
            let ask = [kind.rawValue, row.category, row.group]
            if let known = asked[ask] { return known }
            let found = findCategory(row, kind == .income ? .income : .expense)
            asked[ask] = found
            return found
        }

        // MARK: Each wallet the file describes
        var madeHere = Set<String>(), opensOn: [(id: String, day: Day?, opening: Double?, start: Double?)] = []
        let earlierWallets = Set((start.imports ?? []).flatMap(\.wallets))
        for row in described {
            let before = result.book.wallets.count
            let id = walletFor(row.name, row.currency)
            guard let at = result.book.wallets.firstIndex(where: { $0.id == id }) else { continue }
            if result.book.wallets.count > before { madeHere.insert(id) }
            // One an earlier import made starts where this file says, when this file takes that import's place.
            let instead = replace && earlierWallets.contains(id) && !madeHere.contains(id)
            if row.day != nil || instead {
                opensOn.removeAll { $0.id == id }
                opensOn.append((id, row.day, instead ? row.opening : nil, instead ? row.start : nil))
            }
            guard madeHere.contains(id) else { continue }
            var wallet = result.book.wallets[at]
            (wallet.opening, wallet.inNetWorth, wallet.archived) = (row.opening, row.inNetWorth, row.archived)
            if let kind = row.kind { wallet.kind = kind }
            if !row.country.isEmpty { wallet.country = row.country }
            if let invest = row.invest { wallet.invest = invest }
            if let color = row.color { wallet.color = color }
            if let icon = row.icon { wallet.icon = icon }
            if let goal = row.goal, goal > 0 { wallet.goal = goal }
            if let cash = row.cash, cash >= 0 { wallet.cash = cash }
            if wallet.holdsCash { (wallet.start, wallet.valuedOn) = (row.start, row.valuedOn) }
            result.book.wallets[at] = wallet
            if let day = row.day { madeOpenings.append(.init(wallet: id, by: 0, day: day)) }
            if !result.setUp.contains(wallet.name) { result.setUp.append(wallet.name) }
        }

        // MARK: Transactions
        var planned: [(row: Row, entry: DailyBook.Entry)] = [], times: [String: Int] = [:]
        func add(_ row: Row, _ kind: DailyBook.EntryKind, back: Row? = nil, to: String? = nil) {
            var entry = DailyBook.Entry(id: "", type: kind, amount: abs(row.amount), wallet: walletFor(row.wallet, row.currency), note: row.note, date: row.date)
            if kind == .transfer {
                let into = to ?? walletFor(back?.wallet ?? "", back?.currency ?? row.currency)
                entry.to = into
                let from = result.book.wallet(entry.wallet)?.currency ?? row.currency, arriving = result.book.wallet(into)?.currency ?? row.currency
                if let back, back.currency != row.currency { entry.toAmount = abs(back.amount) }
                else if back == nil, row.toAmount != 0, from != arriving || row.toAmount != entry.amount { entry.toAmount = row.toAmount }
                // Without what arrived, 100 dollars must not be read as 100 rupees: it is worked out now, and kept.
                else if from != arriving { entry.toAmount = arriving.coins(rates.on(year: row.date.year, month: row.date.month, today: (today.year, today.month)).exchange(entry.amount, from, arriving)) }
            }
            let key = "\(row.date)|\(entry.amount)|\(kind.rawValue)|\(entry.wallet)|\(entry.to ?? "")|\(row.category)|\(row.note)"
            times[key, default: 0] += 1
            entry.id = "i\(Self.hash(key))-\(times[key]!)"
            planned.append((row, entry))
        }
        let signed = good.contains { $0.amount < 0 }
        var halves: [Row] = []
        for row in good {
            if row.type.contains("transfer") || !row.to.isEmpty {
                if !row.to.isEmpty, let to = arrivesIn(row, walletFor(row.wallet, row.currency)) { add(row, .transfer, to: to) } else { halves.append(row) }
            } else if row.type.contains("income") || row.type.contains("deposit") || row.type == "credit" { add(row, .income) }
            else if row.type.contains("expense") || row.type.contains("spend") || row.type == "debit" { add(row, .expense) }
            else if signed { add(row, row.amount < 0 ? .expense : .income) }
            else { add(row, result.book.categories.first { Self.alike($0.name, row.category) }.flatMap { result.book.group(of: $0.id) }?.type == .income ? .income : .expense) }
        }
        // Some apps write a transfer as two rows, one leaving and one arriving.
        while let out = halves.first {
            halves.removeFirst()
            let other = halves.firstIndex { $0.date == out.date && ($0.wallet != out.wallet || $0.currency != out.currency) && ($0.amount < 0) != (out.amount < 0) && ($0.currency != out.currency || abs($0.amount) == abs(out.amount)) }
            guard let other else { result.skipped.append((out.number, "To wallet is empty, and no other row shows where this transfer arrived. Name the wallet it went to.")); continue }
            let back = halves.remove(at: other)
            out.amount < 0 ? add(out, .transfer, back: back) : add(back, .transfer, back: out)
        }

        var seen = Set(keep)
        let already = Set(start.entries.map(\.id))
        for one in planned where already.contains(one.entry.id) { seen.insert(one.entry.id) }
        // Entries already here that no row has claimed by its id, by what they say.
        func same(_ e: DailyBook.Entry) -> String {
            let note = e.note.replacingOccurrences(of: "\r\n", with: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            return "\(e.date)|\(Self.text(e.amount))|\(e.type.rawValue)|\(e.wallet)|\(e.to ?? "")|\(Self.unguarded(note))"
        }
        var waiting: [String: [DailyBook.Entry]] = [:]
        for entry in start.entries where !seen.contains(entry.id) { waiting[same(entry), default: []].append(entry) }
        let startNames = Dictionary(start.categories.map { ($0.id, $0.name) }) { a, _ in a }
        var older: [String: [(day: Day, by: Double, put: Double)]] = [:]
        for (row, planned) in planned {
            // One already here keeps the category it was given since, and brings no empty category back.
            if already.contains(planned.id) { result.known += 1; continue }
            let says = same(planned)
            if let list = waiting[says], let twin = list.firstIndex(where: { e in
                let name = startNames[e.category] ?? ""
                return planned.type == .transfer || row.category.isEmpty || Self.key(name) == Self.key(row.category) || Self.folded(name) == Self.folded(row.category)
            }) {
                seen.insert(waiting[says]!.remove(at: twin).id)
                result.known += 1
                continue
            }
            var entry = planned
            entry.category = categoryFor(row, entry.type)
            if row.off { entry.off = true }
            if row.addedNow { entry.now = true }
            entry.imp = made.id
            result.book.entries.append(entry)
            seen.insert(entry.id)
            result.added += 1
            func moved(_ id: String, _ by: Double) { older[id, default: []].append((row.date, by, Self.putIn(by: entry, into: id, of: result.book))) }
            moved(entry.wallet, entry.type == .income ? entry.amount : -entry.amount)
            if entry.type == .transfer, let to = entry.to { moved(to, entry.toAmount ?? entry.amount) }
        }
        if replace {
            let before = result.book.entries.count
            result.book.entries.removeAll { !seen.contains($0.id) && Self.imported($0) }
            result.removed = before - result.book.entries.count
        }
        for (id, day, opening, says) in opensOn where !madeHere.contains(id) {
            guard let at = result.book.wallets.firstIndex(where: { $0.id == id }) else { continue }
            let wallet = result.book.wallets[at]
            var by = 0.0, put = 0.0
            if let opening {
                // What the file says was in it that day, less what is here from before then.
                let before = result.book.entries.filter { e in day.map { e.date < $0 } ?? false }.reduce(0.0) { sum, e in
                    sum + (e.wallet == id ? (e.type == .income ? e.amount : -e.amount) : 0) + (e.to == id ? e.toAmount ?? e.amount : 0)
                }
                by = opening - before - wallet.opening
                if let start = wallet.start, let says {
                    put = says - start - result.book.entries.filter { e in day.map { e.date < $0 } ?? false }.reduce(0.0) { $0 + Self.putIn(by: $1, into: id, of: result.book) }
                }
                if abs(by) < 1e-9, abs(put) < 1e-9 { continue }
                result.setUp.append(wallet.name)
            } else {
                // An earlier import set it up as of a later day. Older entries were already in that figure, so they come off it.
                guard let day, let known = (start.imports ?? []).flatMap({ $0.openings ?? [] }).filter({ $0.wallet == id }).map(\.day).min(), day < known, result.added > 0 else { continue }
                let early = (older[id] ?? []).filter { $0.day < known }
                by = -early.reduce(0) { $0 + $1.by }
                if wallet.start != nil { put = -early.reduce(0) { $0 + $1.put } }
            }
            result.book.wallets[at].opening = wallet.currency.coins(wallet.opening + by)
            put = wallet.currency.coins(put)
            if put != 0, let start = wallet.start { result.book.wallets[at].start = wallet.currency.coins(start + put) }
            if let day { madeOpenings.append(.init(wallet: id, by: wallet.currency.coins(by), day: day, start: put == 0 ? nil : put)) }
        }
        if replace {
            let used = Set(result.book.entries.flatMap { [$0.wallet, $0.to] } + result.book.bills.flatMap { [$0.wallet, $0.to] })
            result.book.wallets.removeAll { $0.name == "Imported" && $0.opening == 0 && !used.contains($0.id) && $0.id != result.book.settings.wallet }
            let still = Set(result.book.entries.compactMap(\.imp))
            result.book.imports = result.book.imports?.filter { still.contains($0.id) }
        }
        result.skipped.sort { $0.row < $1.row }
        if result.added > 0 || !made.wallets.isEmpty || !made.categories.isEmpty {
            let clean = String(String.UnicodeScalarView((name.isEmpty ? "A file" : name).unicodeScalars.map { $0.value < 32 ? " " : $0 }))
            made.name = Self.fit(clean, 80)
            made.added = result.added
            made.groups = madeGroups.isEmpty ? nil : madeGroups
            made.openings = madeOpenings.isEmpty ? nil : madeOpenings
            result.book.imports = Array(((result.book.imports ?? []) + [made]).suffix(50))
        }
        result.full = Self.full(result.book)
        return result
    }

    /// The most a book can hold, the same as the server keeps (lib/dailyBook.js).
    static let most = (entries: 20_000, wallets: 200, categories: 500, groups: 60, bytes: 6_000_000)
    /// Why a book is more than the server keeps, in words for the preview.
    private static func full(_ book: DailyBook) -> String {
        for (count, limit, words) in [(book.entries.count, most.entries, "transactions"), (book.wallets.count, most.wallets, "wallets"), (book.categories.count, most.categories, "categories"), (book.groups.count, most.groups, "category groups")] where count > limit {
            func text(_ n: Int) -> String { n.formatted(.number.locale(Locale(identifier: "en_US"))) }
            return "Daily holds up to \(text(limit)) \(words), and this would make \(text(count)). Export a shorter time, or take rows out of the file."
        }
        // Counting letters takes a moment, so only a book that could be near the limit is counted.
        let coder = JSONEncoder()
        coder.outputFormatting = .withoutEscapingSlashes
        if book.entries.count > 2000, let data = try? coder.encode(book), data.count > most.bytes { return "This is more than Daily can hold. Export a shorter time, or take rows out of the file." }
        return ""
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

    /// What one transaction adds to the money put into a wallet, as it is kept: the same as `putInBy` in book.js.
    private static func putIn(by entry: DailyBook.Entry, into id: String, of book: DailyBook) -> Double {
        switch entry.type {
        case .transfer: (entry.to == id ? entry.toAmount ?? entry.amount : 0) - (entry.wallet == id ? entry.amount : 0)
        case .income: entry.wallet == id && !DailySums.isGrowth(book.categories.first { $0.id == entry.category }?.name ?? "") ? entry.amount : 0
        default: 0
        }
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
        // What this import took off a wallet's start, for entries older than it knew, goes back with them.
        for one in record?.openings ?? [] {
            guard let at = book.wallets.firstIndex(where: { $0.id == one.wallet }) else { continue }
            let money = book.wallets[at].currency
            if one.by != 0 { book.wallets[at].opening = money.coins(book.wallets[at].opening - one.by) }
            if let put = one.start, let start = book.wallets[at].start { book.wallets[at].start = money.coins(start - put) }
        }
        let wallets = Set((record?.wallets ?? []).filter { !usedWallets.contains($0) })
        let categories = Set((record?.categories ?? []).filter { !usedCategories.contains($0) })
        book.wallets.removeAll { wallets.contains($0.id) }
        book.categories.removeAll { categories.contains($0.id) }
        let groups = Set((record?.groups ?? []).filter { id in !book.categories.contains { $0.group == id } })
        book.groups.removeAll { groups.contains($0.id) }
        book.imports = book.imports?.filter { $0.id != id }
        return (book, count - book.entries.count)
    }

    /// One of several: "taxes" is "tax", "movies" is "movie", "groceries" is "grocery".
    private static func single(_ w: String) -> String {
        if w == "buses" { return "bus" }
        if w.count > 4, w.hasSuffix("ies") { return w.dropLast(3) + "y" }
        if w.count > 4, w.hasSuffix("ie") { return w.dropLast(2) + "y" }
        if w.count > 4, ["xes", "zes", "sses", "shes", "ches"].contains(where: w.hasSuffix) { return String(w.dropLast(2)) }
        return w.count > 3 && w.hasSuffix("s") && !w.hasSuffix("ss") ? String(w.dropLast()) : w
    }
    /// "Food & drinks" and "Food and drink", or "Hair cut" and "Haircuts", read the same.
    private static func words(_ name: String) -> [String] {
        name.decomposedStringWithCanonicalMapping.unicodeScalars
            .filter { ![.nonspacingMark, .spacingMark, .enclosingMark].contains($0.properties.generalCategory) }
            .split { ![.uppercaseLetter, .lowercaseLetter, .titlecaseLetter, .modifierLetter, .otherLetter, .decimalNumber, .letterNumber, .otherNumber].contains($0.properties.generalCategory) }
            .map { String(String.UnicodeScalarView($0)).lowercased() }.filter { $0 != "and" }.map(single)
    }
    static func key(_ name: String) -> String { words(name).joined() }

    /// What other apps call the groups every book starts with.
    private static let groupWords: [(String, String)] = [
        ("home", "housing home house household"),
        ("food", "food fooddrink fooddining dining"),
        ("transport", "transport transportation autotransport"),
        ("life", "lifestyle"),
        ("fun", "entertainment leisure"),
        ("giving", "giving charity donation"),
        ("misc", "misc miscellaneou miscellaneous other general uncategorized"),
        ("income", "income"),
        ("savings", "saving transfer"),
    ]
    /// The first word that fits gives a new category its icon. A whole word fits, or its beginning where a * says so: "Business" is no bus.
    private static let iconWords: [(String, String)] = [
        ("restaurant dining lunch dinner", "fork.knife"), ("grocer* food supermarket*", "basket.fill"), ("coffee cafe", "cup.and.saucer.fill"), ("uber taxi cab lyft", "car.fill"), ("fuel petrol", "fuelpump.fill"),
        ("bus train metro transport* transit", "tram.fill"), ("flight airline airfare", "airplane"), ("travel* trip visa", "suitcase.fill"), ("phone* telephone* mobile", "phone.fill"), ("internet wifi broadband", "wifi"),
        ("tv television cable", "tv.fill"), ("electric* utilit*", "bolt.fill"), ("insurance", "umbrella.fill"), ("service repair*", "wrench.adjustable.fill"), ("baby child* kid family", "figure.and.child.holdinghands"),
        ("pharmac* medicine*", "pills.fill"), ("doctor dentist* dental", "stethoscope"), ("health* medical*", "cross.case.fill"), ("workout gym fitness cardio", "dumbbell.fill"), ("hair*", "scissors"),
        ("cloth* shoe", "tshirt.fill"), ("school education* tuition*", "graduationcap.fill"), ("subscription* streaming", "play.rectangle.fill"), ("entertainment movy cinema", "popcorn.fill"), ("zakat mosque", "moon.stars.fill"),
        ("donation* charity* sadaqah", "heart.fill"), ("gift*", "gift.fill"), ("cashback card", "creditcard.fill"), ("refund*", "arrow.uturn.backward"), ("tax", "building.columns.fill"),
        ("stock* share crypto* invest*", "chart.line.uptrend.xyaxis"), ("saving*", "banknote.fill"), ("salary* work business*", "briefcase.fill"), ("car", "car.fill"), ("rent house* housing home mortgage*", "house.fill"),
        ("shop*", "cart.fill"),
    ]
    static func icon(_ name: String) -> String {
        let said = words(name)
        return iconWords.first { one in one.0.split(separator: " ").contains { word in said.contains { word.hasSuffix("*") ? $0.hasPrefix(word.dropLast()) : $0 == word } } }?.1 ?? "tag.fill"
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

extension DailyImport {
    /// Every column of a Barakah file, always all of them and in this order. `guide` says what each one means.
    static let columnNames = [
        "Date", "Type", "Amount", "Currency", "Category", "Category group", "Wallet", "To wallet", "To amount", "To currency", "Note", "Left out of budget",
        "Wallet kind", "In net worth", "Archived", "Country", "Colour", "Icon", "Investment", "Goal", "Cash in it", "Category kind", "Scheduled", "Put in", "Updated",
    ]

    struct Column: Identifiable { let name, need, words, example, icon, color: String; var id: String { name } }
    /// What each column means, for the Import page. The website lists the same (IMPORT_COLUMNS in table.js).
    static let guide: [Column] = [
        ("Date", "Needed", "The day it happened. On a Wallet row: the day its starting balance is for.", "2026-03-15", "calendar", "#3D7A9A"),
        ("Amount", "Needed", "How much, in the wallet's own currency. Money out has a minus when there is no Type.", "-42.50", "banknote.fill", "#2FB79A"),
        ("Type", "", "Expense, Income or Transfer. Barakah's own file also has Wallet, Group and Category rows, which set those up.", "Expense", "tag.fill", "#8C6BB8"),
        ("Currency", "", "Three letters. Left out, it is your usual currency.", "USD", "percent", "#C27A2C"),
        ("Wallet", "", "Where the money came from or went to. A new one is made for you.", "Checking", "creditcard.fill", "#4F8FBF"),
        ("Category", "", "What it was for. A new one is made for you.", "Groceries", "basket.fill", "#5F9A46"),
        ("Category group", "", "The group the category belongs to.", "Food and drinks", "chart.pie.fill", "#E0664C"),
        ("Note", "", "Anything that helps you remember it, up to 200 characters.", "Weekly shop", "doc.text.fill", "#DDA033"),
        ("To wallet", "Transfers only", "The wallet the money went to.", "Savings", "arrow.left.arrow.right", "#5B63A8"),
        ("To amount", "Transfers between currencies", "What arrived, in the other wallet's currency. Left out, Barakah works it out from that day's rate.", "8300.00", "arrow.down.circle.fill", "#2FB79A"),
        ("To currency", "Transfers between currencies", "The other wallet's currency.", "INR", "percent", "#C75F93"),
        ("Left out of budget", "", "yes for one that should not count in the budget.", "yes", "chart.bar.fill", "#E0664C"),
        ("Scheduled", "Later dates only", "yes waits for its day. no counts in the wallet now.", "yes", "lock.fill", "#8C6BB8"),
        ("Wallet kind", "Wallet rows", "spending, cash, savings, investing, retirement, children, debt, other.", "savings", "wallet.pass.fill", "#3D7A9A"),
        ("In net worth", "Wallet rows", "yes or no.", "yes", "chart.line.uptrend.xyaxis", "#5F9A46"),
        ("Archived", "Wallet and Category rows", "yes for a wallet put away, or a hidden category.", "no", "shippingbox.fill", "#8A6A4F"),
        ("Country", "Wallet rows", "Two letters, or the country's name.", "US", "map.fill", "#2FB79A"),
        ("Colour", "Wallet and Group rows", "The colour it is shown in.", "#4F8FBF", "paintpalette.fill", "#C75F93"),
        ("Icon", "Wallet and Category rows", "The name of its picture in Barakah.", "gift.fill", "star.fill", "#DDA033"),
        ("Investment", "Wallet rows", "What an investments wallet holds.", "ETFs", "chart.line.uptrend.xyaxis", "#5B63A8"),
        ("Goal", "Wallet rows", "How much you want to have in it.", "5000.00", "star.fill", "#2FB79A"),
        ("Cash in it", "Wallet rows", "How much of an investments wallet is cash.", "250.00", "banknote.fill", "#C27A2C"),
        ("Category kind", "Group and Category rows", "expense, income or savings.", "expense", "chart.pie.fill", "#4F8FBF"),
        ("Put in", "Wallet rows", "What you had put into an investments wallet before its first transaction here.", "4000.00", "plus", "#5F9A46"),
        ("Updated", "Wallet rows", "The day you last typed what an investments wallet is worth.", "2026-03-15", "calendar", "#3D7A9A"),
    ].map { Column(name: $0.0, need: $0.1, words: $0.2, example: $0.3, icon: $0.4, color: $0.5) }

    /// A made-up file with every kind of row, to fill in or to look at. It imports as it is.
    static let sample = [
        columnNames.joined(separator: ","),
        "2026-03-01,Wallet,1000.00,USD,,,Sample checking,,,,,,spending,yes,no,US,#4F8FBF,creditcard.fill,,,,,,,",
        "2026-03-01,Wallet,250.00,USD,,,Sample savings,,,,,,savings,yes,no,US,#2FB79A,banknote.fill,,5000.00,,,,,",
        "2026-03-01,Wallet,0.00,INR,,,Sample India,,,,,,spending,yes,no,IN,#DDA033,building.columns.fill,,,,,,,",
        "2026-03-01,Income,3000.00,USD,Salary,Income,Sample checking,,,,March pay,,,,,,,,,,,,,,",
        "2026-03-02,Expense,-42.50,USD,Groceries,Food and drinks,Sample checking,,,,\"Weekly shop, with fruit\",,,,,,,,,,,,,,",
        "2026-03-04,Income,12.00,USD,Refund,Income,Sample checking,,,,Returned a lamp,,,,,,,,,,,,,,",
        "2026-03-05,Transfer,-500.00,USD,Transfer,Savings and transfers,Sample checking,Sample savings,,USD,To savings,,,,,,,,,,,,,,",
        "2026-03-06,Transfer,-100.00,USD,Transfer,Savings and transfers,Sample checking,Sample India,8300.00,INR,Sent home,,,,,,,,,,,,,,",
        "2026-03-07,Expense,-60.00,USD,Gifts given,Lifestyle,Sample checking,,,,Not in the budget,yes,,,,,,,,,,,,,",
    ].joined(separator: "\r\n") + "\r\n"
}

extension DailySums {
    /// The rows of a Daily export, the same as the website's (tableRows in table.js). With `wallets`, rows that
    /// describe each wallet come first, in order, then each group and category that is not one every book starts
    /// with. A wallet's row says what was in it as the period began, so a file of one month brings the right
    /// balance back.
    func tableRows(_ period: Period, wallets described: [DailyBook.Wallet] = [], keep: (DailyBook.Entry) -> Bool = { _ in true }) -> [[String]] {
        let book = whole, labels = DailyImport.walletNames(book)
        let wallets = Dictionary(book.wallets.map { ($0.id, $0) }) { a, _ in a }
        let categories = Dictionary(book.categories.map { ($0.id, $0) }) { a, _ in a }
        let groups = Dictionary(book.groups.map { ($0.id, $0) }) { a, _ in a }
        func digits(_ id: String?) -> Int { id.flatMap { wallets[$0]?.currency.digits } ?? 2 }
        func yes(_ on: Bool) -> String { on ? "yes" : "no" }
        func line(_ cells: [String: String?]) -> [String] { DailyImport.columnNames.map { (cells[$0] ?? nil) ?? "" } }
        var before = Dictionary(described.map { ($0.id, $0.opening) }) { a, _ in a }
        if !described.isEmpty {
            for entry in book.entries where entry.date < period.start && entry.counts(by: today) {
                before[entry.wallet]? += entry.type == .income ? entry.amount : -entry.amount
                if entry.type == .transfer, let to = entry.to { before[to]? += entry.toAmount ?? (wallets[to]?.currency ?? currency).coins(arrived(entry)) }
            }
        }
        let put = putIn(Dictionary(described.compactMap { w in w.start.map { (w.id, $0) } }) { a, _ in a }, before: period.start)
        var rows = [DailyImport.columnNames]
        for w in described {
            rows.append(line([
                "Date": "\(period.start)", "Type": "Wallet", "Amount": DailyImport.text(w.currency.coins(before[w.id] ?? w.opening), w.currency.digits), "Currency": w.currency.rawValue, "Wallet": labels[w.id] ?? w.name,
                "Wallet kind": w.kind.rawValue, "In net worth": yes(w.inNetWorth), "Archived": yes(w.archived), "Country": w.country, "Colour": w.color, "Icon": w.icon,
                "Investment": w.invest.flatMap { id in DailyBook.investing.first { $0.id == id }?.name }, "Goal": w.goal.map { DailyImport.text($0, w.currency.digits) }, "Cash in it": w.cash.map { DailyImport.text($0, w.currency.digits) },
                "Put in": put[w.id].map { DailyImport.text(w.currency.coins($0), w.currency.digits) }, "Updated": w.valuedOn.map { "\($0)" },
            ]))
        }
        if !described.isEmpty {
            let start = DailyBook.fresh()
            func first(_ id: String) -> DailyBook.Group? { start.groups.first { $0.id == id } }
            func same(_ g: DailyBook.Group?) -> Bool { g.map { g in first(g.id).map { $0.name == g.name && $0.type == g.type } ?? false } ?? false }
            for g in book.groups where !same(g) || first(g.id)?.color != g.color { rows.append(line(["Type": "Group", "Category group": g.name, "Colour": g.color, "Category kind": g.type.rawValue])) }
            func changed(_ c: DailyBook.Category) -> Bool {
                !(start.category(c.id).map { $0.name == c.name && $0.group == c.group && $0.icon == c.icon } == true && c.removed != true && same(groups[c.group]))
            }
            // An "Other" of one's own next to the usual "Other": both are written, so neither is taken for the other.
            let shared = Set(book.categories.filter(changed).map { DailyImport.folded($0.name) })
            for c in book.categories where shared.contains(DailyImport.folded(c.name)) {
                rows.append(line(["Type": "Category", "Category": c.name, "Category group": groups[c.group]?.name, "Category kind": groups[c.group]?.type.rawValue, "Icon": c.icon, "Archived": yes(c.removed == true)]))
            }
        }
        // By day, and within a day in the book's own order.
        let kept = entries(in: period).filter(keep).enumerated().sorted { ($0.element.date, $0.offset) < ($1.element.date, $1.offset) }.map(\.element)
        for e in kept {
            let category = categories[e.category]
            rows.append(line([
                "Date": "\(e.date)", "Type": e.type.name, "Amount": (e.type == .income ? "" : "-") + DailyImport.text(e.amount, digits(e.wallet)), "Currency": wallets[e.wallet]?.currency.rawValue,
                "Category": category?.name, "Category group": category.flatMap { groups[$0.group]?.name }, "Wallet": labels[e.wallet],
                "To wallet": e.to.flatMap { labels[$0] }, "To amount": e.toAmount.flatMap { $0 == 0 ? nil : DailyImport.text($0, digits(e.to)) }, "To currency": e.to.flatMap { wallets[$0]?.currency.rawValue }, "Note": e.note,
                "Left out of budget": e.off == true ? "yes" : "", "Scheduled": e.now == true ? "no" : e.date > today ? "yes" : "",
            ]))
        }
        return rows
    }

    /// The same rows as a CSV file (RFC 4180): commas, quotes where they are needed, and Windows line ends.
    func csv(_ period: Period, wallets: [DailyBook.Wallet] = [], keep: (DailyBook.Entry) -> Bool = { _ in true }) -> String {
        func cell(_ text: String) -> String {
            let safe = DailyImport.guarded(text)
            return safe.unicodeScalars.contains { ",\"\n\r;\t\u{2028}\u{2029}".unicodeScalars.contains($0) } ? "\"" + safe.replacingOccurrences(of: "\"", with: "\"\"", options: .literal) + "\"" : safe
        }
        return tableRows(period, wallets: wallets, keep: keep).map { $0.map(cell).joined(separator: ",") }.joined(separator: "\r\n") + "\r\n"
    }
}
