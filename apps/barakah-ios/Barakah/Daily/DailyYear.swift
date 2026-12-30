import Charts
import SwiftUI

/// Steps through calendar years.
struct YearPager: View {
    @Binding var year: Int
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let years = daily.sums.years
        HStack {
            step("chevron.left", "Year before", -1).disabled(year <= (years.last ?? year)).opacity(year <= (years.last ?? year) ? 0.35 : 1)
            Spacer()
            Text(String(year)).font(.headline).monospacedDigit().contentTransition(.numericText())
            Spacer()
            step("chevron.right", "Year after", 1).disabled(year >= daily.sums.today.year).opacity(year >= daily.sums.today.year ? 0.35 : 1)
        }
        .fontWeight(.semibold).buttonStyle(.plain).fixedShape(.accessibility2)
    }

    private func step(_ icon: String, _ name: String, _ by: Int) -> some View {
        Button { withAnimation(Motion.or(.snappy)) { year += by } } label: { Image(systemName: icon).frame(width: 44, height: 44).contentShape(.rect) }.accessibilityLabel(name)
    }
}

/// A year's total, how it compares, and its months next to the year before.
struct YearTop: View {
    let year: Int
    let flow: DailyBook.Flow
    var only: String?
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let sum = daily.sums.year(year, flow, only: only)
        VStack(spacing: 4) {
            Text(flow == .income ? "Earned in \(String(year))" : flow == .expense ? "Spent in \(String(year))" : sum.total < 0 ? "Spent more than earned in \(String(year))" : "Saved in \(String(year))").font(.callout).opacity(0.85)
            Text(daily.sums.total(flow == .savings ? abs(sum.total) : sum.total)).font(.system(size: 46, weight: .medium, design: .serif)).monospacedDigit().amount().contentTransition(.numericText())
            Text(Self.compare(sum, year, daily.sums)).font(.callout).opacity(0.85).multilineTextAlignment(.center)
            YearChart(sum: sum, year: year, say: say).padding(.top, 10)
            if only == nil { YearFacts(sum: sum, unfinished: year == daily.sums.today.year ? daily.sums.today.month - 1 : -1, say: say).padding(.top, 12) }
        }
    }

    private func say(_ amount: Double) -> String { (amount < 0 ? "−" : "") + daily.sums.total(abs(amount)) }

    static func compare(_ sum: DailySums.Year, _ year: Int, _ sums: DailySums) -> String {
        guard abs(sum.totalBefore) > 0.004 else { return "Nothing to compare in \(String(year - 1))" }
        let now = year == sums.today.year, gap = sum.total - sum.beforeByNow
        let when = now ? "by this day in \(String(year - 1))" : "in \(String(year - 1))"
        if abs(gap) < 1 { return "The same as \(when)" }
        return "\(sums.total(abs(gap))) \(gap > 0 ? "more" : "less") than \(when)"
    }
}

/// The usual month, the highest and the lowest, each in its own colour.
struct YearFacts: View {
    let sum: DailySums.Year
    /// This month, 0 to 11, while its year runs. It is not over, so it is never called the lowest.
    let unfinished: Int
    let say: (Double) -> String

    var body: some View {
        let used = sum.months.indices.filter { sum.months[$0] != 0 }
        if used.count > 1, let high = used.max(by: { sum.months[$0] < sum.months[$1] }) {
            let over = used.filter { $0 != unfinished }
            HStack(spacing: 8) {
                YearTile(icon: "equal", color: Theme.mint, title: "Average", value: say(sum.total / Double(used.count)), said: "Average month")
                YearTile(icon: "arrow.up", color: Theme.gold, title: name(high), value: say(sum.months[high]), said: "Highest month, \(name(high))")
                if let low = over.min(by: { sum.months[$0] < sum.months[$1] }), low != high {
                    YearTile(icon: "arrow.down", color: Theme.sky, title: name(low), value: say(sum.months[low]), said: "Lowest month, \(name(low))")
                }
            }
            .fixedShape(.xxLarge)
        }
    }

    private func name(_ month: Int) -> String { Calendar.current.shortMonthSymbols[month] }
}

/// One small figure on a coloured top.
struct YearTile: View {
    let icon: String
    let color: Color
    let title, value, said: String

    var body: some View {
        VStack(spacing: 5) {
            HStack(spacing: 5) {
                Image(systemName: icon).font(.system(size: 10, weight: .heavy)).foregroundStyle(.black.opacity(0.75)).frame(width: 20, height: 20).background(color, in: .circle)
                Text(title).font(.footnote.weight(.medium))
            }
            Text(value).font(.subheadline.weight(.semibold)).monospacedDigit().amount()
        }
        .frame(maxWidth: .infinity).padding(.vertical, 10).padding(.horizontal, 6)
        .background(.black.opacity(0.2), in: .rect(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(color.opacity(0.45)))
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(said), \(value)")
    }
}

/// Each month beside the same month a year before. Drawn the same in Daily and in Family.
struct YearChart: View {
    static let now = LinearGradient(colors: [Theme.gold, Theme.coral], startPoint: .top, endPoint: .bottom)
    /// The year before is violet, never grey, and quieter than this year.
    static let then = LinearGradient(colors: [Theme.violet, Color(hex: "#8E7BF0")], startPoint: .top, endPoint: .bottom)

    let sum: DailySums.Year
    let year: Int
    let say: (Double) -> String
    @State private var picked: String?
    /// The bars rise from nothing when the year shows.
    @State private var grown = 0.0
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        let names = Calendar.current.shortMonthSymbols, hasBefore = sum.before.contains { $0 != 0 }
        let top = max(1, sum.months.max() ?? 0, sum.before.max() ?? 0) * 1.05
        // Saved can go below zero in a month that spent more than it earned.
        let floor = min(0, sum.months.min() ?? 0, sum.before.min() ?? 0) * 1.05
        let place = picked.flatMap(names.firstIndex)
        VStack(spacing: 8) {
            Chart {
                ForEach(0..<12, id: \.self) { month in
                    if hasBefore {
                        BarMark(x: .value("Month", names[month]), y: .value("Amount", sum.before[month] * grown), width: .ratio(0.8))
                            .position(by: .value("Year", "a")).cornerRadius(3).foregroundStyle(Self.then).opacity(place == nil || place == month ? 0.8 : 0.4)
                    }
                    BarMark(x: .value("Month", names[month]), y: .value("Amount", sum.months[month] * grown), width: .ratio(0.8))
                        .position(by: .value("Year", "b")).cornerRadius(3).foregroundStyle(sum.months[month] < 0 ? AnyShapeStyle(Color("Bad")) : AnyShapeStyle(Self.now)).opacity(place == nil || place == month ? 1 : 0.55)
                }
                if floor < 0 { RuleMark(y: .value("Zero", 0)).foregroundStyle(.white.opacity(0.5)).lineStyle(StrokeStyle(lineWidth: 1)) }
            }
            .chartXSelection(value: $picked)
            .chartYScale(domain: floor...top)
            .onAppear { rise() }
            .onChange(of: "\(year)\(sum.months)") { grown = 0; rise() }
            .chartYAxis(.hidden)
            .chartXAxis { AxisMarks { value in AxisValueLabel { if let name = value.as(String.self) { Text(name.prefix(1)).foregroundStyle(.white.opacity(0.85)) } } } }
            .frame(height: 140)
            .accessibilityElement(children: .ignore).accessibilityLabel("Month by month").accessibilityHint("The same figures follow as a list")
            HStack(spacing: 16) {
                if let place {
                    Text("\(Calendar.current.monthSymbols[place]): \(say(sum.months[place]))" + (hasBefore ? ", \(say(sum.before[place])) in \(String(year - 1))" : ""))
                } else {
                    YearKey(name: String(year), shade: Self.now)
                    if hasBefore { YearKey(name: String(year - 1), shade: Self.then) }
                }
            }
            .font(.footnote).monospacedDigit()
        }
        .sensoryFeedback(.selection, trigger: picked)
    }

    private func rise() {
        guard !calm else { grown = 1; return }
        withAnimation(Motion.or(.spring(response: 0.8, dampingFraction: 0.8))) { grown = 1 }
    }

}

struct YearKey: View {
    let name: String
    let shade: LinearGradient

    var body: some View {
        HStack(spacing: 6) { RoundedRectangle(cornerRadius: 3).fill(shade).frame(width: 12, height: 12); Text(name) }
    }
}

/// Every category's year. Each one opens its months.
struct YearCards: View {
    let year: Int
    @Binding var flow: DailyBook.Flow
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let sums = daily.sums
        let entries = sums.entries(in: Period(start: Day(year, 1, 1), end: min(Day(year, 12, 31), max(sums.today, Day(year, 1, 1)))))
        let groups = sums.slices(entries, flow), slices = flow == .savings ? groups : groups.flatMap(\.parts).sorted { $0.amount > $1.amount }
        Panel(title: "Whole year by category") {
            Picker("Show", selection: $flow) { ForEach(DailyBook.Flow.allCases) { Text($0.shown).tag($0) } }.pickerStyle(.segmented)
            if flow == .savings {
                let saved = sums.year(year, .savings, only: nil)
                ForEach(0..<12, id: \.self) { m in
                    HStack {
                        Text(Calendar.current.monthSymbols[m]).foregroundStyle(Color.soft)
                        Spacer()
                        Text(saved.months[m] < 0 ? "−" + sums.text(-saved.months[m]) : sums.text(saved.months[m]))
                            .monospacedDigit().foregroundStyle(saved.months[m] < 0 ? Color("Bad") : saved.months[m] == 0 ? Color.soft : Color.primary)
                    }
                    .padding(.vertical, 3)
                }
                Text("Income less spending each month. Below zero means more was spent than earned.").font(.footnote).foregroundStyle(Color.soft)
            } else if slices.isEmpty {
                EmptyState("Nothing in \(String(year))", systemImage: "calendar", description: Text("Add transactions and each category's year adds up here."))
            } else {
                let all = slices.reduce(0) { $0 + max(0, $1.amount) }
                let hadBefore = sums.year(year, flow).before.contains { $0 != 0 }
                ShareStrip(parts: slices.map { .init(amount: $0.amount, color: $0.color) })
                VStack(spacing: 0) {
                    ForEach(slices) { slice in
                        if slice.id != slices.first?.id { Divider().padding(.leading, 52) }
                        NavigationLink { CategoryYear(id: slice.id, name: slice.name, flow: flow, year: year).bar(daily.book.settings.overviewColor) } label: { row(slice, slices[0].amount, all, hadBefore) }.buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private func row(_ slice: DailySums.Slice, _ top: Double, _ all: Double, _ hadBefore: Bool) -> some View {
        let sum = daily.sums.year(year, flow, only: slice.id)
        return HStack(spacing: 12) {
            Badge(icon: slice.icon, color: slice.color)
            VStack(spacing: 6) {
                Line(spacing: 8) {
                    Text(slice.name).lineLimit(2).multilineTextAlignment(.leading)
                    if all > 0, slice.amount > 0 {
                        Text(slice.amount / all < 0.01 ? "Under 1%" : "\(Int((slice.amount / all * 100).rounded()))%").font(.footnote.weight(.semibold)).monospacedDigit().foregroundStyle(Color.soft).fixedSize()
                    }
                    Gap()
                    Text(daily.sums.total(slice.amount)).monospacedDigit().fontWeight(.medium).amount()
                }
                Meter(share: slice.amount / max(top, 0.01), color: Color(hex: slice.color))
                if sum.totalBefore != 0 || hadBefore {
                    Text(sum.totalBefore != 0 ? YearTop.compare(sum, year, daily.sums) : "Nothing in \(String(year - 1))").font(.footnote).foregroundStyle(Color.soft).multilineTextAlignment(.leading).frame(maxWidth: .infinity, alignment: .leading)
                }
            }
            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7)).accessibilityHidden(true)
        }
        .padding(.vertical, 10).contentShape(.rect).accessibilityElement(children: .combine)
    }
}

/// Where the whole year went, as one band of the categories' own colours. The list below names them.
struct ShareStrip: View {
    struct Part { let amount: Double; let color: String }
    let parts: [Part]

    var body: some View {
        let all = parts.reduce(0) { $0 + max(0, $1.amount) }
        // Anything under 2% would be a sliver, so those share the last piece.
        let shown = parts.filter { $0.amount / max(all, 0.01) >= 0.02 }
        let rest = 1 - shown.reduce(0) { $0 + $1.amount } / max(all, 0.01)
        if all > 0 {
            GeometryReader { box in
                let room = box.size.width - CGFloat(shown.count) * 2
                HStack(spacing: 2) {
                    ForEach(shown.indices, id: \.self) { Rectangle().fill(Color(hex: Badge.colourful(shown[$0].color)).gradient).frame(width: max(0, room * shown[$0].amount / all)) }
                    if rest > 0.001 { Rectangle().fill(Theme.violet.gradient) }
                }
            }
            .frame(height: 16).clipShape(.capsule).accessibilityHidden(true)
        }
    }
}

/// One category, such as Salary: a whole year, each month, and the year before.
struct CategoryYear: View {
    let id: String
    let name: String
    let flow: DailyBook.Flow
    @State var year: Int
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let sums = daily.sums, sum = sums.year(year, flow, only: id)
        let used = sum.months.filter { $0 != 0 }.count, best = sum.months.indices.max { sum.months[$0] < sum.months[$1] } ?? 0
        let entries = sums.book.entries.filter { $0.date.year == year && $0.counts(by: sums.today) && sums.counts($0, flow) != 0 && sums.place($0, flow) == id }
        ScrollView {
            VStack(spacing: 16) {
                VStack(spacing: 6) {
                    YearPager(year: $year)
                    YearTop(year: year, flow: flow, only: id)
                }
                .hero(daily.book.settings.overviewColor)
                VStack(spacing: 16) {
                    if used > 0 {
                        Panel(title: "In short") {
                            fact("Times", "\(sum.count)")
                            fact("Average for a month", sums.total(sum.total / Double(used)))
                            fact("Average each time", sums.total(sum.total / Double(max(sum.count, 1))))
                            fact("Highest month", "\(Calendar.current.monthSymbols[best]), \(sums.total(sum.months[best]))")
                            if sum.totalBefore != 0 { fact("All of \(String(year - 1))", sums.total(sum.totalBefore)) }
                        }
                    }
                    Panel(title: "Month by month") {
                        VStack(spacing: 0) {
                            ForEach(0..<12, id: \.self) { month in
                                if month > 0 { Divider() }
                                let now = sum.months[month], then = sum.before[month]
                                Line {
                                    Text(Calendar.current.monthSymbols[month])
                                    Gap()
                                    VStack(alignment: .trailing, spacing: 2) {
                                        Text(sums.text(now)).monospacedDigit().fontWeight(now == 0 ? .regular : .medium).foregroundStyle(now == 0 ? Color.soft : Color.primary).amount()
                                        if then != 0 { Text("\(sums.text(then)) in \(String(year - 1))").font(.footnote).monospacedDigit().foregroundStyle(Color.soft) }
                                    }
                                }
                                .frame(minHeight: 48).accessibilityElement(children: .combine)
                            }
                        }
                    }
                    if !entries.isEmpty {
                        NavigationLink { ScrollView { EntryList(entries: entries).padding() }.page("\(name), \(String(year))").bar(daily.book.settings.overviewColor) } label: {
                            Text(entries.count == 1 ? "See the transaction" : "See all \(entries.count) transactions").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 50)
                                .background(Color("CardFill"), in: .rect(cornerRadius: 18, style: .continuous))
                        }
                    }
                }
                .padding(.horizontal, 16).frame(maxWidth: 720)
            }
            .padding(.bottom, 24)
        }
        .background(Color("Page")).navigationTitle(name)
    }

    private func fact(_ name: String, _ value: String) -> some View {
        Line { Text(name).foregroundStyle(Color.soft); Gap(); Text(value).fontWeight(.medium).monospacedDigit().amount() }.accessibilityElement(children: .combine)
    }
}
