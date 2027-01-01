import Charts
import SwiftUI

/// An answer, split into what can be drawn: sentences, figures and charts.
struct Answer {
    struct Slice: Identifiable {
        let id: Int
        let label: String
        let value: Double
        /// The amount as the answer wrote it, with its currency.
        var written: String?
        var shown: String { written ?? value.formatted(.number.precision(.fractionLength(0))) }
    }
    struct Figure: Identifiable { let id: Int; let label: String; let value: String }
    struct Series: Identifiable {
        struct Point: Identifiable { let id: Int; let label: String; let value: Double }
        let id: Int
        var name: String
        let line: Bool
        let points: [Point]
    }
    enum Part {
        case text(String)
        case figures([Figure])
        /// Parts of one whole, as a ring.
        case ring(title: String, [Slice])
        /// Values side by side, such as one for each year.
        case plot(title: String, [Series], unit: String)
        /// A flow or a conversation, as steps from top to bottom.
        case steps([String])
        case table([String], [[String]])
        /// The whole year, which the ring shows best.
        /// A Mermaid diagram the app does not draw itself: its source, without the fence's language tag.
        case diagram(String)
    }
    var parts: [Part] = []

    init(_ source: String) {
        for (index, chunk) in source.components(separatedBy: "```").enumerated() {
            if index % 2 == 1 { parts.append(Self.chart(chunk)) } else { addText(chunk) }
        }
        tidy()
    }

    /// Puts names and currencies on the charts, and takes away what they repeat.
    private mutating func tidy() {
        /// A line says what a slice is worth only when its amount is the slice's. "Groceries: $785 a month, up $148" in another list is about something else.
        func says(_ row: Figure, _ slice: Slice) -> Bool {
            guard row.label.hasPrefix(slice.label), let number = row.value.firstMatch(of: /\d[\d,]*(?:\.\d+)?/).flatMap({ Double($0.0.replacingOccurrences(of: ",", with: "")) }) else { return false }
            return abs(number - abs(slice.value)) <= 0.51
        }
        /// Whether the line says more than the ring does.
        func saysMore(_ row: Figure) -> Bool { row.value.wholeMatch(of: /\D*\d[\d,]*(?:\.\d+)?\**(?:\s*\([\d.]+%\))?\**/) == nil }
        // The one currency the whole answer is in, for a chart that none of its lists puts in words.
        let signs = Set(parts.flatMap { part -> [Character] in
            switch part { case .text(let words): words.filter { "$₹".contains($0) }.map { $0 }; case .figures(let all): all.flatMap { $0.value.filter { "$₹".contains($0) } }; default: [] }
        })
        var rows = parts.flatMap { if case let .figures(rows) = $0 { return rows } else { return [] } }
        for index in parts.indices {
            switch parts[index] {
            case .ring(let title, var slices):
                // Only the list says which currency the amounts are in.
                var found = 0
                for slice in slices.indices {
                    guard let row = rows.first(where: { says($0, slices[slice]) }) else { continue }
                    // The amount alone: "a month, 35% of income" has no room beside a ring, and stays in the list below it.
                    slices[slice].written = row.value.firstMatch(of: /^\D*\d[\d,]*(?:\.\d+)?/).map { String($0.0).replacingOccurrences(of: "*", with: "") } ?? row.value
                    found += 1
                }
                // A slice the answer has no line for, such as "Left over", is written like the others.
                if let sign = slices.compactMap(\.written?.first).first(where: { "$₹".contains($0) }) ?? (signs.count == 1 ? signs.first : nil) {
                    for slice in slices.indices where slices[slice].written == nil {
                        let style = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(2)).locale(Locale(identifier: sign == "₹" ? "en_IN" : "en_US"))
                        slices[slice].written = "\(sign)\(slices[slice].value.formatted(style))"
                    }
                }
                parts[index] = .ring(title: title, slices)
                if found == slices.count { rows.removeAll { row in !saysMore(row) && slices.contains { says(row, $0) } } }
            case .plot(let title, var series, let unit) where series.count > 1:
                // "_Bars show income; the line shows expenses._" names the two.
                guard let next = parts.indices.first(where: { $0 > index }), case .text(let words) = parts[next],
                      let names = words.firstMatch(of: /_?Bars show (.+?); the line shows (.+?)\._?/) else { continue }
                for one in series.indices { series[one].name = String(series[one].line ? names.2 : names.1).capitalized }
                parts[index] = .plot(title: title, series, unit: unit)
                parts[next] = .text(words.replacing(names.0, with: "").trimmingCharacters(in: .whitespacesAndNewlines))
            default: break
            }
        }
        let drawn = parts.contains { if case .ring = $0 { return true } else { return false } }
        parts = parts.compactMap { part in
            if case .text("") = part { return nil }
            guard drawn, case .figures(let all) = part else { return part }
            let left = all.filter { row in rows.contains { $0.label == row.label && $0.value == row.value } }
            return left.isEmpty ? nil : .figures(left)
        }
        // The headline, then the picture, then the words behind it.
        if let picture = parts.firstIndex(where: \.isPicture), picture > 0, case .text(let words) = parts[0] {
            let lines = words.split(separator: "\n", maxSplits: 1).map(String.init)
            if lines[0].count < 110, lines.count == 1 || lines[0].hasSuffix(":") {
                let drawing = parts.remove(at: picture)
                parts.replaceSubrange(0...0, with: [.text(lines[0]), drawing] + lines.dropFirst().map { .text($0) })
            }
        }
        // A list that adds up to a total of its own is a whole, so it gets a ring too.
        // Single transactions are read one by one, so they stay a list.
        let single: Bool = { if case .text(let words)? = parts.first { return words.contains("in your Daily:") && words.contains("transaction") } else { return false } }()
        if !single, !parts.contains(where: \.isPicture), let index = parts.firstIndex(where: { if case .figures = $0 { return true } else { return false } }),
           case .figures(let list) = parts[index] {
            let amounts = list.map { Self.dollars($0.value) }
            var headline: Double?
            if index > 0, case .text(let words) = parts[index - 1] { headline = Self.dollars(words) }
            // The total is a row below its parts, or stands in the sentence above them.
            let count = (2...9).first { count in
                guard count <= list.count, let total = count < list.count ? amounts[count] : headline else { return false }
                let these = amounts.prefix(count).compactMap { $0 }
                return these.count == count && these.allSatisfy { $0 > 0 } && abs(these.reduce(0, +) - total) < 0.05
            }
            if let count, count <= 8 {
                let slices = list.prefix(count).enumerated().map { at, row in
                    Slice(id: at, label: row.label, value: amounts[at] ?? 0, written: row.value.components(separatedBy: ", ").first { $0.contains("$") })
                }
                parts[index] = .ring(title: "", slices.sorted { $0.value > $1.value })
                if count < list.count { parts.insert(.figures(Array(list.dropFirst(count))), at: index + 1) }
            }
        }
    }

    private static func dollars(_ text: String) -> Double? {
        text.firstMatch(of: /\$([\d,]+(?:\.\d+)?)/).flatMap { Double($0.1.replacingOccurrences(of: ",", with: "")) }
    }

    private mutating func addText(_ chunk: String) {
        var lines: [String] = [], figures: [Figure] = [], table: [[String]] = []
        func flushed() -> Part? {
            let text = lines.joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
            lines = []
            return text.isEmpty ? nil : .text(text)
        }
        func endTable() {
            guard let head = table.first else { return }
            if !figures.isEmpty { parts.append(.figures(figures)); figures = [] }
            if let text = flushed() { parts.append(text) }
            let rows = table.dropFirst().map { row in head.indices.map { $0 < row.count ? row[$0] : "" } }
            if head.count == 2, !rows.isEmpty {
                parts.append(.figures(rows.enumerated().map { Figure(id: $0.offset, label: $0.element[0].replacingOccurrences(of: "**", with: ""), value: $0.element[1]) }))
            } else {
                parts.append(.table(head, rows))
            }
            table = []
        }
        for raw in chunk.components(separatedBy: "\n") {
            let line = raw.trimmingCharacters(in: .whitespaces)
            if line.hasPrefix("|") {
                let cells = line.trimmingCharacters(in: CharacterSet(charactersIn: "| ")).components(separatedBy: "|").map { $0.trimmingCharacters(in: .whitespaces) }
                if !cells.allSatisfy({ $0.wholeMatch(of: /:?-+:?/) != nil }) { table.append(cells) }
                continue
            }
            endTable()
            if let match = line.firstMatch(of: /^(?:[-*•]|\d+[.)])\s+\*\*(.+?):?\*\*(?::|\s[—–-]\s)?\s*(.+)$/), match.2.count < 50 {
                if let text = flushed() { parts.append(text) }
                figures.append(Figure(id: figures.count, label: String(match.1), value: String(match.2)))
            } else {
                if !line.isEmpty, !figures.isEmpty { parts.append(.figures(figures)); figures = [] }
                lines.append(line.replacing(/^[-*]\s+/, with: "•  ").replacing(/^#+\s+(.+)$/) { "**" + $0.1.replacing("**", with: "") + "**" })
            }
        }
        endTable()
        if !figures.isEmpty { parts.append(.figures(figures)) }
        if let text = flushed() { parts.append(text) }
    }

    private static func chart(_ source: String) -> Part {
        let lines = source.components(separatedBy: "\n").map { $0.trimmingCharacters(in: .whitespaces) }
        let first = lines.first { !$0.isEmpty && $0 != "mermaid" } ?? ""
        var title = first.firstMatch(of: /title\s+(.+)$/).map { String($0.1) } ?? ""
        if first.hasPrefix("pie") {
            title = lines.compactMap { $0.firstMatch(of: /^title\s+"?([^"]+)"?$/) }.first.map { String($0.1) } ?? title
            let slices = lines.compactMap { $0.firstMatch(of: /^"(.+?)"\s*:\s*[$₹]?\s*([\d.,]+)/) }.enumerated()
                .map { Slice(id: $0.offset, label: String($0.element.1), value: Double($0.element.2.replacingOccurrences(of: ",", with: "")) ?? 0) }
            return slices.allSatisfy { $0.value <= 0 } ? .diagram(Self.mermaidSource(lines)) : .ring(title: title, Self.eight(slices.filter { $0.value > 0 }.sorted { $0.value > $1.value }))
        }
        if first.hasPrefix("xychart") {
            title = lines.compactMap { $0.firstMatch(of: /^title\s+"?([^"]+)"?$/) }.first.map { String($0.1) } ?? title
            func list(_ line: String) -> [String] {
                guard let open = line.firstIndex(of: "["), let close = line.lastIndex(of: "]"), open < close else { return [] }
                let inside = line[line.index(after: open)..<close]
                // A name in quotes may have a comma of its own.
                let quoted = inside.matches(of: /"([^"]*)"/).map { String($0.1) }
                return quoted.isEmpty ? inside.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) } : quoted
            }
            let names = lines.first { $0.hasPrefix("x-axis") }.map(list) ?? []
            let unit = lines.first { $0.hasPrefix("y-axis") }?.firstMatch(of: /"([^"]*)"/).map { String($0.1) } ?? ""
            let series = lines.filter { $0.hasPrefix("bar") || $0.hasPrefix("line") }.enumerated().map { index, line in
                let name = line.prefix { $0 != "[" }.firstMatch(of: /"([^"]*)"/).map { String($0.1) }
                let values = list(line).map { Double($0.replacingOccurrences(of: ",", with: "")) }
                return Series(id: index, name: name ?? "Series \(index + 1)", line: line.hasPrefix("line"), points: zip(names, values).enumerated().compactMap { at, pair in
                    pair.1.map { Series.Point(id: at, label: pair.0, value: $0) }
                })
            }
            if !names.isEmpty, !series.isEmpty, series.count <= 4, series.allSatisfy({ $0.points.count == names.count }) {
                return .plot(title: title, series, unit: unit)
            }
        }
        if first.hasPrefix("flowchart") || first.hasPrefix("graph"), let steps = Self.flow(lines) { return .steps(steps) }
        if first.hasPrefix("sequenceDiagram") {
            let steps = lines.compactMap { $0.firstMatch(of: /^(\w[\w ]*?)\s*-{1,2}>{1,2}[+-]?\s*(\w[\w ]*?)\s*:\s*(.+)$/) }.map { "**\($0.1) to \($0.2):** \($0.3)" }
            if !steps.isEmpty { return .steps(steps) }
        }
        // Anything that isn't a chart was meant to be read as it is.
        let charts = ["pie", "xychart", "flowchart", "graph", "sequenceDiagram", "mindmap", "timeline", "gantt", "quadrantChart", "journey", "sankey", "stateDiagram", "classDiagram", "erDiagram"]
        let isChart = lines.first == "mermaid" || charts.contains { first.hasPrefix($0) }
        return isChart ? .diagram(Self.mermaidSource(lines)) : .text(source.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    private static func mermaidSource(_ lines: [String]) -> String {
        (lines.first == "mermaid" ? Array(lines.dropFirst()) : lines).joined(separator: "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    /// More than eight colors can't be told apart, so the smallest share one.
    private static func eight(_ slices: [Slice]) -> [Slice] {
        guard slices.count > 8 else { return slices }
        return slices.prefix(7) + [Slice(id: slices.count, label: "Others together", value: slices.dropFirst(7).reduce(0) { $0 + $1.value })]
    }

    /// One path reads as steps. With branches, each arrow says where it goes.
    private static func flow(_ lines: [String]) -> [String]? {
        var names: [String: String] = [:], arrows: [(from: String, to: String, note: String)] = []
        // "A & B" is two boxes. Each may carry its label: A["Rent"], B(Food), C{Enough?}.
        func nodes(_ text: Substring) -> [String] {
            text.components(separatedBy: " & ").map { part in
                let part = part.trimmingCharacters(in: CharacterSet(charactersIn: " ;"))
                let id = String(part.prefix { $0.isLetter || $0.isNumber || $0 == "_" })
                if let label = part.dropFirst(id.count).wholeMatch(of: /\s*[\[({>]+[\/"]*(.+?)[\/"]*[\])}]+(?::::\w+)?/) {
                    let text = label.1.replacing(/<br\s*\/?>/, with: " ")
                    // Only the box's own brackets go, not those of the label.
                    let open = text.filter { $0 == "(" }.count, closed = text.filter { $0 == ")" }.count
                    names[id] = text + String(repeating: ")", count: max(0, open - closed))
                }
                return id
            }
        }
        for line in lines.dropFirst() where !["style", "class", "%%", "subgraph", "linkStyle"].contains(where: { line.hasPrefix($0) }) {
            var rest = Substring(line), from: [String] = [], note = ""
            func join(_ to: [String]) { for start in from { for end in to { arrows.append((start, end, note)) } } }
            while let arrow = rest.firstMatch(of: /\s*(?:--\s+([^->|]+?)\s+-->|-{2,}>|-{3,}|==+>|-\.+->)\s*(?:\|"?([^|"]+)"?\|)?/) {
                let here = nodes(rest[..<arrow.range.lowerBound])
                join(here)
                from = here
                note = String(arrow.2 ?? arrow.1 ?? "")
                rest = rest[arrow.range.upperBound...]
            }
            join(nodes(rest))
        }
        guard !arrows.isEmpty, arrows.allSatisfy({ !$0.from.isEmpty && !$0.to.isEmpty }) else { return nil }
        func name(_ id: String) -> String { names[id] ?? id }
        let chain = zip(arrows, arrows.dropFirst()).allSatisfy { $0.to == $1.from } && Set(arrows.map(\.from)).count == arrows.count
        if chain, arrows.allSatisfy({ $0.note.isEmpty }) { return [name(arrows[0].from)] + arrows.map { name($0.to) } }
        return arrows.map { "**\(name($0.from))**\($0.note.isEmpty ? "" : " (\($0.note))") → \(name($0.to))" }
    }
}

private extension Answer.Part {
    var isPicture: Bool {
        switch self {
        case .text, .figures: return false
        default: return true
        }
    }
}

struct AnswerView: View {
    let text: String

    var body: some View {
        let parts = Answer(text).parts
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(parts.enumerated()), id: \.offset) { index, part in
                switch part {
                case let .text(words):
                    let opening = index == 0 && words.count < 110
                    HStack(alignment: .top, spacing: 10) {
                        if index == 0 { Spark() }
                        Text(Self.styled(opening && words.hasSuffix(":") ? String(words.dropLast()) : words))
                            .font(opening ? .callout.weight(.semibold) : .subheadline)
                            .foregroundStyle(.primary)
                            .textSelection(.enabled)
                            .fixedSize(horizontal: false, vertical: true)
                            .padding(.top, index == 0 ? 3 : 0)
                    }
                case let .figures(rows):
                    VStack(spacing: 0) {
                        ForEach(rows) { row in
                            let total = row.label.lowercased().hasPrefix("total"), look = RowLook(row.label, at: row.id)
                            HStack(spacing: 10) {
                                Badge(icon: look.icon, color: look.color, size: 28)
                                Line(alignment: .firstTextBaseline) {
                                    Text(row.label).fontWeight(total ? .semibold : .regular)
                                    Gap(least: 10)
                                    Text(Self.styled(row.value)).fontWeight(.semibold).monospacedDigit().multilineTextAlignment(.trailing)
                                        // A figure shrinks rather than breaks. Longer words may wrap.
                                        .lineLimit(row.value.count < 20 ? 1 : nil).minimumScaleFactor(0.5)
                                }
                            }
                            .font(.subheadline)
                            .padding(.vertical, 7)
                            .accessibilityElement(children: .combine)
                            if row.id < rows.count - 1 { Divider().padding(.leading, 38) }
                        }
                    }
                    .padding(.horizontal, 14).padding(.vertical, 4)
                    .background(Color("CardFill"), in: .rect(cornerRadius: 18, style: .continuous))
                case let .ring(title, slices): Ring(title: title, slices: slices)
                case let .plot(title, series, unit): Plot(title: title, series: series, unit: unit)
                case let .steps(steps): Steps(steps: steps)
                case let .table(head, rows): Sheet(head: head, rows: rows)
                case let .diagram(source):
                    MermaidView(source: source)
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    static func styled(_ text: String) -> AttributedString {
        guard var styled = try? AttributedString(markdown: text, options: .init(interpretedSyntax: .inlineOnlyPreservingWhitespace)) else { return AttributedString(text) }
        // An answer can repeat words from a label or an imported file, so nothing in it is a link to tap.
        for run in styled.runs where run.link != nil { styled[run.range].link = nil }
        return styled
    }
}

/// Barakah's logo beside what it says, as the person's own picture is beside what they ask.
struct Spark: View {
    var size: CGFloat = 28
    var body: some View {
        Image("BarakahHeart").resizable().scaledToFit().frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

/// A picture and a colour for a row, from its own words. Every row gets one, so a list is never plain.
private struct RowLook {
    let icon, color: String

    private static let known: [([String], String, String)] = [
        (["total", "together"], "sum", "#5B62B5"), (["income", "salary", "earned"], "arrow.down.left", "#2FB79A"),
        (["saving"], "banknote.fill", "#3D8A5F"), (["invest", "stock"], "chart.line.uptrend.xyaxis", "#A97418"),
        (["net", "left"], "equal", "#8C6BB8"), (["giving", "charity", "donation", "support"], "heart.fill", "#C9486B"),
        (["zakat", "nisab"], "moon.stars.fill", "#5F9A46"), (["gold", "silver"], "circle.hexagongrid.fill", "#A97418"),
        (["rate", "frozen"], "arrow.left.arrow.right", "#3D7A9A"), (["rent", "mortgage", "housing", "home"], "house.fill", "#3D6FB5"),
        (["grocer"], "basket.fill", "#2F8F6B"), (["restaurant", "dining", "food", "dinner", "lunch", "coffee"], "fork.knife", "#C0632B"),
        (["subscription", "netflix", "music", "tv"], "play.rectangle.fill", "#7A55C0"), (["travel", "flight", "trip"], "airplane", "#2F7FB5"),
        (["car", "fuel", "gas", "transport", "taxi"], "car.fill", "#4C6FA8"), (["school", "education", "tuition"], "graduationcap.fill", "#6C5BB8"),
        (["health", "medic", "doctor", "pharmacy"], "cross.case.fill", "#C24B4B"), (["phone", "internet", "mobile"], "wifi", "#2C86A0"),
        (["bill", "utilit", "electric", "water"], "bolt.fill", "#A97418"), (["shop", "cloth"], "bag.fill", "#B5528F"),
        (["insurance"], "shield.fill", "#3F7A8C"), (["gift"], "gift.fill", "#C9486B"), (["expense", "spen"], "cart.fill", "#C9573E"),
    ]
    private static let colors = ["#2F8F86", "#7A55C0", "#C0632B", "#2F7FB5", "#B5528F", "#5F8A3A"]

    init(_ label: String, at place: Int) {
        // Whole beginnings of words only: "Scarf" is not a car.
        let words = label.lowercased().split { !$0.isLetter }
        let match = Self.known.first { $0.0.contains { start in words.contains { $0.hasPrefix(start) } } }
        icon = match?.1 ?? "tag.fill"
        color = match?.2 ?? Self.colors[place % Self.colors.count]
    }
}
