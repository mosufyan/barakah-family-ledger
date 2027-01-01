import Charts
import SwiftUI

struct DashboardView: View {
    @Environment(\.pageTop) private var top
    @EnvironmentObject private var store: LedgerStore
    @AppStorage("currency") private var currency = "USD"
    @AppStorage("country") private var country = "US"
    @AppStorage("entryType") private var entryType = "expense"
    /// Empty for every country together.
    @State private var chosen = ""
    private var home: String { store.homes.homes.count > 1 && store.homes.homes.contains { $0.id == chosen } ? chosen : "" }

    /// Kept between redraws: a tab change or an open sheet redraws this page, and each fresh read runs the ledger engine.
    private final class Memo { var key = "", rates = "", words = ""; var value: LedgerCore.Dashboard? }
    @State private var memo = Memo()

    private var data: LedgerCore.Dashboard? {
        guard store.revision > 0, !store.year.isEmpty else { return nil }
        let money = store.homes.currency(currency), key = "\(store.year)|\(money)|\(store.revision)"
        if memo.key == key { return memo.value }
        (memo.key, memo.value) = (key, try? store.core.dashboard(store.year, currency: money))
        let rates = try? store.core.rates(store.year, owner: false)
        (memo.rates, memo.words) = (rates?.line ?? "", rates?.words ?? "")
        return memo.value
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                ScrollAway(color: top) {
                    VStack(spacing: 0) {
                        YearSwitch().padding(.horizontal, 16).padding(.bottom, 12)
                        HomeSwitch(all: true, choice: Binding(get: { home }, set: { chosen = $0 }))
                            // The assistant answers for the country on show.
                            .onChange(of: home, initial: true) { Assistant.shared.yearCountry = home }
                            .padding(.horizontal, 16).padding(.bottom, store.homes.homes.count > 1 ? 12 : 0)
                        YearStepper().padding(.horizontal, 16).padding(.bottom, 8)
                    }
                } content: {
                    if let data {
                        let stats = stats(data)
                        VStack(spacing: 16) {
                            if let main = stats.first { Headline(stat: main, place: one(data)?.inName, insight: data.insight).hero(top) }
                            VStack(spacing: 16) {
                                Panel(title: "This year") {
                                    Rows(stats.dropFirst()) { stat in
                                        if let type = Self.types[stat.kind] {
                                            Button { open(type) } label: { StatRow(stat: stat, opens: true) }.buttonStyle(.plain)
                                        } else {
                                            StatRow(stat: stat, opens: false)
                                        }
                                    }
                                    if !memo.rates.isEmpty {
                                        NavigationLink { RatesView().bar(top) } label: {
                                            HStack(spacing: 8) {
                                                Text(memo.rates).font(.subheadline).multilineTextAlignment(.leading)
                                                Spacer(minLength: 4)
                                                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).accessibilityHidden(true)
                                            }
                                            .foregroundStyle(Color.soft).frame(minHeight: 44).contentShape(.rect)
                                        }
                                        .buttonStyle(.plain)
                                    }
                                }
                                if data.history.count > 1 {
                                    Panel(title: "Year by year") { History(points: data.history, home: home) }
                                }
                                ForEach(spending(data), id: \.0) { title, slices in
                                    if !slices.isEmpty { Panel(title: title) { Spending(slices: slices) } }
                                }
                                if home.isEmpty {
                                    Panel(title: "Out of everything earned") { Rows(data.rates[...]) { StatRow(stat: $0, opens: false) } }
                                    if let giving = data.giving, !giving.isEmpty {
                                        Panel(title: "Giving") { Rows(giving[...]) { StatRow(stat: $0, opens: false) } }
                                    }
                                    if let parts = data.allocation, !parts.isEmpty {
                                        Panel(title: "Where money goes") { Donut(pieces: parts) }
                                    }
                                    if store.homes.homes.count > 1, let now = data.history.first(where: { $0.year == store.year }) {
                                        Panel(title: "Spending by country") { ByHome(point: now, homes: data.homes) }
                                    }
                                    if let parts = data.wealth, !parts.isEmpty {
                                        Panel(title: "Wealth mix") { Donut(pieces: parts) }
                                    }
                                }
                                ForEach(biggestBy(data), id: \.0) { title, rows in
                                    Panel(title: title) { TopCategories(rows: rows) }
                                }
                                if home.isEmpty, data.history.count > 1 {
                                    Panel(title: "Savings over the years") { SavingsTrend(points: data.history) }
                                }
                                VStack(spacing: 6) {
                                    HomeClocks(places: store.homes.homes.map(\.place))
                                }
                                .font(.footnote).foregroundStyle(Color.soft)
                                RateWords(memo.words)
                            }
                            .padding(.horizontal, 16).frame(maxWidth: 720)
                        }
                        .padding(.bottom, 24)
                    }
                }
                .refreshable { await store.refresh() }
            }
            .background(Color.page)
            .offersGuide("dashboard")
            .navigationTitle("Family")
            .bar(top)
            .sensoryFeedback(.selection, trigger: store.year)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    CurrencyButton().tint(.white)
                }
                ProfileButton()
            }
        }
    }

    private static let types = ["income": "income", "expenses": "expense", "invest": "invest"]

    private func stats(_ data: LedgerCore.Dashboard) -> [LedgerCore.Stat] {
        one(data).map { Self.savingsFirst($0.stats) } ?? data.totals
    }

    private func one(_ data: LedgerCore.Dashboard) -> LedgerCore.HomeYear? { data.homes.first { $0.id == home } }

    private static func savingsFirst(_ stats: [LedgerCore.Stat]) -> [LedgerCore.Stat] {
        stats.filter { $0.kind == "savings" } + stats.filter { $0.kind != "savings" }
    }

    private func spending(_ data: LedgerCore.Dashboard) -> [(String, [LedgerCore.Slice])] {
        (one(data).map { [$0] } ?? data.homes).map { ("Most spent in \($0.inName)", $0.categories) }
    }

    /// The biggest of each category, for the chosen home or each home with any.
    private func biggestBy(_ data: LedgerCore.Dashboard) -> [(String, [LedgerCore.TopCategory])] {
        (home.isEmpty ? data.homes : data.homes.filter { $0.id == home }).compactMap { place in
            guard let rows = data.biggestBy?[place.id], !rows.isEmpty else { return nil }
            return ("Biggest in \(place.inName), by category", rows)
        }
    }

    private func open(_ type: String) {
        country = home
        entryType = type
        store.show(.transactions)
    }
}

private struct Headline: View {
    let stat: LedgerCore.Stat
    /// "the USA". Nothing for every country together.
    let place: String?
    let insight: String

    private var title: String {
        let short = stat.value.hasPrefix("-")
        guard let place else { return short ? "Spent beyond what came in" : "Left after everything" }
        return short ? "Spent beyond income in \(place)" : "Kept in \(place)"
    }

    var body: some View {
        VStack(spacing: 4) {
            Text(title).font(.callout).opacity(0.85)
            Text(stat.value)
                .font(.system(size: 50, weight: .medium, design: .serif))
                .minimumScaleFactor(0.4).lineLimit(1)
                .contentTransition(.numericText())
            if place == nil {
                Text(insight).font(.callout).opacity(0.85)
            } else {
                Change(stat: stat, onColour: true)
            }
        }
        .multilineTextAlignment(.center).padding(.vertical, 6)
        // Always on colour, so the lighter green and red are the ones to read.
        .environment(\.colorScheme, .dark)
        .accessibilityElement(children: .combine)
    }
}

/// Rows on one card, so figures line up and can be compared.
private struct Rows<Row: View>: View {
    let stats: ArraySlice<LedgerCore.Stat>
    let row: (LedgerCore.Stat) -> Row
    init(_ stats: ArraySlice<LedgerCore.Stat>, @ViewBuilder row: @escaping (LedgerCore.Stat) -> Row) {
        self.stats = stats
        self.row = row
    }

    var body: some View {
        VStack(spacing: 0) {
            ForEach(stats) { stat in
                row(stat)
                if stat.id != stats.last?.id { Divider().padding(.leading, 52) }
            }
        }
    }
}

private struct StatRow: View {
    let stat: LedgerCore.Stat
    let opens: Bool
    @Environment(\.dynamicTypeSize) private var size

    private var look: (String, String) {
        let looks = [
            ("income", "arrow.down.circle.fill", "#2FB79A"), ("expense", "cart.fill", "#E0664C"), ("net", "chart.pie.fill", "#2F8F83"), ("sadaqah", "hands.sparkles.fill", "#C75F93"), ("mosque", "building.columns.fill", "#3D7A9A"), ("fitrah", "gift.fill", "#C27A2C"), ("donations", "heart.fill", "#E0664C"),
            ("invest", "chart.line.uptrend.xyaxis", "#DDA033"), ("saving", "banknote.fill", "#3D7A9A"), ("giving", "heart.fill", "#5F9A46"), ("zakat", "moon.stars.fill", "#5B63A8"),
        ]
        // The whole id, so "savings-rate" is savings, as on the website.
        return looks.first { stat.id.contains($0.0) }.map { ($0.1, $0.2) } ?? ("chart.pie.fill", "#2F8F83")
    }

    var body: some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading)) : AnyLayout(HStackLayout(spacing: 12))
        layout {
            Badge(icon: look.0, color: look.1)
            Text(stat.label)
            if !size.isAccessibilitySize { Spacer(minLength: 8) }
            VStack(alignment: size.isAccessibilitySize ? .leading : .trailing, spacing: 2) {
                Text(stat.value).fontWeight(.semibold).monospacedDigit().amount().contentTransition(.numericText())
                Change(stat: stat)
            }
            if opens {
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7)).accessibilityHidden(true)
            }
        }
        .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
        .padding(.vertical, 8)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

private struct Change: View {
    let stat: LedgerCore.Stat
    /// On the page's coloured top, where the usual green and red are too close to it.
    var onColour = false

    var body: some View {
        if let change = stat.change, abs(change) >= 0.5 {
            let up = change > 0
            let percent = abs(change).formatted(.number.precision(.fractionLength(0)))
            HStack(spacing: 3) {
                Image(systemName: up ? "arrow.up.right" : "arrow.down.right").imageScale(.small)
                Text("\(percent)%")
            }
            .font(.footnote.weight(.semibold))
            .foregroundStyle(onColour ? (up == stat.upIsGood ? Theme.mint : Color(hex: "#FFC2B2")) : Color(up == stat.upIsGood ? "Good" : "Bad"))
            .accessibilityElement()
            .accessibilityLabel("\(up ? "Up" : "Down") \(percent) percent from last year")
        } else if stat.change != nil {
            Text("Same as last year").font(.footnote).foregroundStyle(Color.soft)
        }
    }
}

/// Tap a year to open it.
private struct History: View {
    let points: [LedgerCore.YearPoint]
    let home: String
    @EnvironmentObject private var store: LedgerStore

    private func amounts(_ point: LedgerCore.YearPoint) -> LedgerCore.InOut {
        point.homes[home] ?? point.all
    }

    var body: some View {
        let recent = points.suffix(6)
        let most = recent.map { max(amounts($0).income, amounts($0).expenses) }.max() ?? 1
        VStack(spacing: 16) {
            HStack(alignment: .bottom, spacing: 8) {
                ForEach(recent) { point in
                    let amount = amounts(point)
                    let chosen = point.year == store.year
                    Button { withAnimation(Motion.or(.snappy)) { store.year = point.year } } label: {
                        VStack(spacing: 8) {
                            HStack(alignment: .bottom, spacing: 4) {
                                bar(amount.income / max(most, 1), Color("Good"))
                                bar(amount.expenses / max(most, 1), Color("Spent"))
                            }
                            .opacity(chosen ? 1 : 0.4)
                            Text(point.year).font(.footnote.weight(chosen ? .bold : .regular)).monospacedDigit()
                                .foregroundStyle(chosen ? Color.primary : Color.soft)
                        }
                        .frame(maxWidth: .infinity)
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("\(point.year). Income \(amount.incomeText), expenses \(amount.expensesText)")
                    .accessibilityAddTraits(chosen ? .isSelected : [])
                }
            }
            HStack(spacing: 18) {
                key("Income", Color("Good"))
                key("Expenses", Color("Spent"))
                Spacer()
            }
            .accessibilityHidden(true)
        }
    }

    private func bar(_ part: Double, _ color: Color) -> some View {
        UnevenRoundedRectangle(topLeadingRadius: 7, topTrailingRadius: 7).fill(color)
            .frame(maxWidth: 26).frame(height: max(3, 140 * part))
    }

    private func key(_ name: String, _ color: Color) -> some View {
        HStack(spacing: 6) {
            Circle().fill(color).frame(width: 9, height: 9)
            Text(name).font(.footnote).foregroundStyle(Color.soft)
        }
    }
}

private struct Spending: View {
    let slices: [LedgerCore.Slice]

    var body: some View {
        let most = max(slices.map(\.amount).max() ?? 1, 1)
        VStack(spacing: 16) {
            ForEach(slices) { slice in
                HStack(spacing: 12) {
                    Badge(icon: slice.symbol ?? "tag.fill", color: slice.color.isEmpty ? "#6B7FA8" : slice.color).accessibilityHidden(true)
                    VStack(spacing: 6) {
                        Line {
                            Text(slice.label)
                            Gap()
                            Text(slice.value).amount().fontWeight(.semibold).monospacedDigit().contentTransition(.numericText())
                        }
                        GeometryReader { space in
                            Capsule().fill(Badge.bar(slice.color.isEmpty ? "#2F8F83" : slice.color)).frame(width: max(6, space.size.width * slice.amount / most))
                        }
                        .frame(height: 5)
                        .accessibilityHidden(true)
                    }
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// A ring of parts with a list of what each one is.
private struct Donut: View {
    let pieces: [LedgerCore.Piece]
    @State private var grown = 0.0
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        HStack(spacing: 20) {
            Chart(pieces) { piece in
                SectorMark(angle: .value("Amount", piece.amount * grown), innerRadius: .ratio(0.62), angularInset: 1.5)
                    .cornerRadius(4).foregroundStyle(Color(hex: piece.color))
            }
            .frame(width: 128, height: 128)
            .accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 10) {
                ForEach(pieces) { piece in
                    HStack(spacing: 8) {
                        Circle().fill(Color(hex: piece.color)).frame(width: 9, height: 9)
                        VStack(alignment: .leading, spacing: 1) {
                            Text(piece.label).font(.footnote).foregroundStyle(Color.soft)
                            Text(piece.value).font(.subheadline.weight(.semibold)).monospacedDigit()
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            Spacer(minLength: 0)
        }
        .onAppear { withAnimation(calm ? nil : .easeOut(duration: 0.8)) { grown = 1 } }
    }
}

/// Each home's spending this year, side by side.
private struct ByHome: View {
    let point: LedgerCore.YearPoint
    let homes: [LedgerCore.HomeYear]

    var body: some View {
        let rows = homes.map { place in (place, point.homes[place.id]?.expenses ?? 0, point.homes[place.id]?.expensesText ?? "") }
        let most = max(rows.map(\.1).max() ?? 1, 1)
        VStack(spacing: 14) {
            ForEach(rows, id: \.0.id) { place, amount, text in
                VStack(spacing: 6) {
                    Line {
                        Text("\(place.flag) \(place.name)")
                        Gap()
                        Text(text).fontWeight(.semibold).monospacedDigit()
                    }
                    GeometryReader { space in
                        Capsule().fill(Color("Spent")).frame(width: max(6, space.size.width * amount / most))
                    }
                    .frame(height: 6)
                    .accessibilityHidden(true)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// Each category with its biggest line. A tap shows the ones after it.
private struct TopCategories: View {
    let rows: [LedgerCore.TopCategory]

    var body: some View {
        VStack(spacing: 14) {
            ForEach(rows) { row in
                if row.lines.count > 1 {
                    DisclosureGroup {
                        VStack(spacing: 12) {
                            ForEach(Array(row.lines.dropFirst().enumerated()), id: \.offset) { _, line in
                                Line { Text(line.name).foregroundStyle(Color.soft); Gap(); Text(line.value).monospacedDigit().amount() }
                                    .font(.subheadline).accessibilityElement(children: .combine)
                            }
                        }
                        .padding(.leading, 52).padding(.top, 12)
                    } label: { top(row) }
                    .tint(Color(hex: Badge.colourful(row.color)))
                } else {
                    top(row)
                }
            }
        }
    }

    private func top(_ row: LedgerCore.TopCategory) -> some View {
        HStack(spacing: 12) {
            Badge(icon: row.symbol, color: row.color)
            VStack(alignment: .leading, spacing: 2) {
                Text(row.name).foregroundStyle(Color.primary).lineLimit(2).multilineTextAlignment(.leading)
                Text(row.lines[0].name).font(.footnote).foregroundStyle(Color.soft)
            }
            Gap()
            Text(row.lines[0].value).fontWeight(.semibold).monospacedDigit().amount()
        }
        .foregroundStyle(Color.primary).frame(minHeight: 44).contentShape(.rect).accessibilityElement(children: .combine)
    }
}

/// What was saved, invested and left, year by year.
private struct SavingsTrend: View {
    let points: [LedgerCore.YearPoint]
    @EnvironmentObject private var store: LedgerStore

    var body: some View {
        let recent = Array(points.suffix(6))
        let parts: [(String, KeyPath<LedgerCore.YearPoint, Double?>, Color)] = [("Saved", \.saved, Color("Good")), ("Invested", \.invested, Color(hex: "#7B5CC4")), ("Left", \.left, Color(hex: "#E09A2B"))]
        VStack(spacing: 12) {
            Chart {
                ForEach(recent) { point in
                    ForEach(parts, id: \.0) { name, path, color in
                        BarMark(x: .value("Year", point.year), y: .value("Amount", point[keyPath: path] ?? 0), width: .ratio(0.7))
                            .position(by: .value("Part", name)).cornerRadius(3).foregroundStyle(color)
                            .opacity(point.year == store.year ? 1 : 0.55)
                    }
                }
                RuleMark(y: .value("Zero", 0)).foregroundStyle(.secondary.opacity(0.4))
            }
            .chartYAxis(.hidden)
            .frame(height: 170)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(recent.map { "\($0.year): saved \(Int(($0.saved ?? 0).rounded())), invested \(Int(($0.invested ?? 0).rounded())), left \(Int(($0.left ?? 0).rounded()))" }.joined(separator: ". "))
            HStack(spacing: 16) {
                ForEach(parts, id: \.0) { name, _, color in
                    HStack(spacing: 6) { Circle().fill(color).frame(width: 9, height: 9); Text(name).font(.footnote).foregroundStyle(Color.soft) }
                }
                Spacer()
            }
            .accessibilityHidden(true)
        }
    }
}
