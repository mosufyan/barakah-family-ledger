import Charts
import SwiftUI

struct DailyOverview: View {
    enum Part: Hashable { case overview, spending, year, list }

    @EnvironmentObject private var daily: DailyStore
    @State private var part = Part.overview
    @State private var search = ""
    /// What is searched for: the typed words, a moment after typing stops, so a long list is not sifted on every key.
    @State private var asked = ""
    /// Whether the words are looked for in every month, and not only the one above.
    @State private var everywhere = false
    @State private var kind: DailyBook.EntryKind?
    @State private var year = Day.today.year
    @AppStorage("dailyFlow") private var flow = DailyBook.Flow.expense

    private var sums: DailySums { daily.sums }

    var body: some View {
        NavigationStack {
            let entries = sums.entries(in: daily.period)
            DailyPage(
                title: "Daily", color: daily.book.settings.top(.overview),
                choices: [(.overview, "Overview"), (.spending, "Spending"), (.year, "Year"), (.list, "List")], choice: $part,
                rates: part == .year ? .year(year) : .month
            ) {
                VStack(spacing: 6) {
                    if part == .year { YearPager(year: $year) } else { MonthPager() }
                    switch part {
                    case .overview: SpendingLine()
                    case .spending: Bars(totals: sums.totals(entries), count: entries.filter(sums.hasCounted).count)
                    case .year: YearTop(year: year, flow: flow)
                    case .list: Strip(totals: sums.totals(entries))
                    }
                }
            } content: {
                if daily.isEmpty, daily.isOwn { DailyStart() }
                switch part {
                case .overview: overview(entries)
                case .spending: DailyRing(entries: entries)
                case .year: YearCards(year: year, flow: $flow)
                case .list: list(entries)
                }
            }
            .offersGuide("daily")
            .onChange(of: daily.month) { everywhere = false }
        }
    }

    @ViewBuilder private func overview(_ entries: [DailyBook.Entry]) -> some View {
        MonthGrid(entries: entries)
        NavigationLink { WeekStory().bar(daily.book.settings.top(.overview)) } label: {
            HStack(spacing: 14) {
                Badge(icon: "sparkles", color: "#8C6BB8")
                VStack(alignment: .leading, spacing: 2) {
                    Text("Last week").font(.headline)
                    Text("What you spent, and where").font(.subheadline).foregroundStyle(Color.soft)
                }
                Spacer()
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7))
            }
            .padding(18).background(Color.card, in: .rect(cornerRadius: 24, style: .continuous))
        }
        .buttonStyle(Pressed())
        let now = sums.progress(daily.period)
        if GivingGoal.has(now, daily.book) { GivingGoal(now: now) }
        if !sums.book.entries.isEmpty {
            let latest = sums.book.entries.filter(sums.hasCounted).enumerated().sorted { ($0.element.date, $0.offset) > ($1.element.date, $1.offset) }.prefix(3).map(\.element)
            Panel(title: "Latest") {
                ForEach(latest) { EntryRow(entry: $0, showsDay: true) }
                Button { part = .list } label: { Text("See all").frame(minWidth: 44, minHeight: 44).contentShape(Rectangle()) }
            }
        }
        Upcoming()
    }

    @ViewBuilder private func list(_ entries: [DailyBook.Entry]) -> some View {
        let words = asked.trimmingCharacters(in: .whitespaces)
        let shown = found(words.isEmpty || !everywhere ? entries : sums.book.entries, words)
        let more = words.isEmpty || everywhere ? 0 : found(sums.book.entries, words).count - shown.count
        let month = MonthPager.name(daily.period)
        HStack(spacing: 10) {
            Image(systemName: "magnifyingglass").foregroundStyle(Color.soft).accessibilityHidden(true)
            TextField("Search \(everywhere ? "every month" : month)", text: $search).submitLabel(.search).autocorrectionDisabled()
            if !search.isEmpty {
                Button { search = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Color.soft).frame(width: 44, height: 44).contentShape(.rect) }.accessibilityLabel("Clear search")
            }
            Menu {
                Picker("Show", selection: $kind) {
                    Text("Everything").tag(DailyBook.EntryKind?.none)
                    ForEach(DailyBook.EntryKind.allCases) { Text($0 == .income ? "Income" : "\($0.name)s").tag(DailyBook.EntryKind?.some($0)) }
                }
            } label: {
                Image(systemName: kind == nil ? "line.3.horizontal.decrease.circle" : "line.3.horizontal.decrease.circle.fill").font(.title3).frame(width: 44, height: 44)
            }
            .accessibilityLabel("Filter").accessibilityValue(kind?.name ?? "Everything")
        }
        .padding(.leading, 16).padding(.trailing, 6).frame(minHeight: 48)
        .background(Color.card, in: .rect(cornerRadius: 18, style: .continuous))
        .task(id: search) {
            if search.trimmingCharacters(in: .whitespaces).isEmpty { asked = ""; everywhere = false; return }
            try? await Task.sleep(for: .milliseconds(250))
            if !Task.isCancelled { asked = search }
        }
        if shown.isEmpty {
            EmptyState(words.isEmpty ? "No transactions" : everywhere ? "Nothing found" : "Nothing found in \(month)", systemImage: words.isEmpty ? "tray" : "magnifyingglass",
                                   description: Text(words.isEmpty ? "Press + to add the first one for this month." : "Try a note, a category, a wallet or an amount."))
        } else { EntryList(entries: shown) }
        if !words.isEmpty, everywhere || more > 0 {
            Button { everywhere.toggle() } label: {
                Text(everywhere ? "Only \(month)" : "Show \(more.formatted()) more from other months")
                    .font(.headline).frame(maxWidth: .infinity, minHeight: 48)
                    .background(Color.card, in: .rect(cornerRadius: 18, style: .continuous)).contentShape(.rect)
            }
            .buttonStyle(Pressed())
        }
    }

    private func found(_ entries: [DailyBook.Entry], _ words: String) -> [DailyBook.Entry] {
        entries.filter { (kind == nil || $0.type == kind) && (words.isEmpty || matches($0, words)) }
    }

    private func matches(_ entry: DailyBook.Entry, _ words: String) -> Bool {
        let book = daily.book
        return [entry.note, book.category(entry.category)?.name ?? "", book.wallet(entry.wallet)?.name ?? "", book.wallet(entry.to)?.name ?? "", String(format: "%.2f", entry.amount)]
            .contains { $0.localizedStandardContains(words) }
    }
}

/// What was spent so far, against a usual month. Drag to read a day.
private struct SpendingLine: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var picked: Int?

    private struct Point: Identifiable { let day: Int, amount: Double; var id: Int { day } }

    var body: some View {
        let sums = daily.sums, period = daily.period
        let line = sums.running(period)
        let shown = period.contains(sums.today) ? period.start.days(to: sums.today) + 1 : sums.today < period.start ? 0 : line.count
        let usual = sums.usual(period, (1...6).map { period.moved(-$0) })
        let day = picked.map { min(max($0, 1), line.count) }
        VStack(spacing: 2) {
            if let day {
                Text(period.start.adding(days: day - 1).words(sums.today)).font(.callout).opacity(0.85)
                Text(sums.text(line[day - 1])).font(.system(size: 46, weight: .medium, design: .serif)).monospacedDigit().amount()
                Text("\(sums.text(line[day - 1] - (day > 1 ? line[day - 2] : 0))) that day" + (usual.isEmpty ? "" : ", usually \(sums.total(usual[day - 1])) by then")).font(.callout).opacity(0.85)
            } else {
                let now = shown > 0 ? line[shown - 1] : line.last ?? 0
                Text(daily.month == 0 ? "Spent this month" : "Spent").font(.callout).opacity(0.85)
                Text(sums.total(now)).font(.system(size: 46, weight: .medium, design: .serif)).monospacedDigit().amount().contentTransition(.numericText())
                Text(compare(now, usual, shown)).font(.callout).opacity(0.85)
            }
            Chart {
                ForEach(usual.indices, id: \.self) { place in
                    LineMark(x: .value("Day", place + 1), y: .value("Usual", usual[place]), series: .value("Line", "usual"))
                        .lineStyle(.init(lineWidth: 2, dash: [5, 5])).foregroundStyle(.white.opacity(0.6))
                }
                ForEach(0..<shown, id: \.self) { place in
                    AreaMark(x: .value("Day", place + 1), y: .value("Spent", line[place])).foregroundStyle(LinearGradient(colors: [Theme.mint.opacity(0.42), Theme.mint.opacity(0.02)], startPoint: .top, endPoint: .bottom))
                    LineMark(x: .value("Day", place + 1), y: .value("Spent", line[place]), series: .value("Line", "spent"))
                        .lineStyle(.init(lineWidth: 3, lineCap: .round, lineJoin: .round)).foregroundStyle(LinearGradient(colors: [Theme.mint, Theme.gold], startPoint: .leading, endPoint: .trailing))
                }
                if let day {
                    RuleMark(x: .value("Day", day)).foregroundStyle(.white.opacity(0.6)).lineStyle(.init(lineWidth: 1))
                    PointMark(x: .value("Day", day), y: .value("Spent", line[day - 1])).foregroundStyle(Theme.gold).symbolSize(90)
                } else if shown > 0 {
                    PointMark(x: .value("Day", shown), y: .value("Spent", line[shown - 1])).foregroundStyle(Theme.gold).symbolSize(70)
                }
            }
            .chartXScale(domain: 1...max(2, line.count))
            .chartYScale(domain: 0...max(1, (line.max() ?? 0) * 1.1, (usual.max() ?? 0) * 1.1))
            .chartYAxis(.hidden)
            .chartXAxis {
                AxisMarks(values: [1, 8, 15, 22, 29].filter { $0 <= line.count }) { value in
                    AxisValueLabel { if let day = value.as(Int.self) { Text("\(period.start.adding(days: day - 1).day)").foregroundStyle(.white.opacity(0.85)) } }
                }
            }
            .chartXSelection(value: $picked)
            .frame(height: 170).padding(.top, 8)
            .drawsIn("\(period.start)\(daily.sums.country ?? "")")
            .accessibilityLabel("Spending through the month")
            .accessibilityValue(shown > 0 ? "\(sums.total(line[shown - 1])) so far. \(compare(line[shown - 1], usual, shown))" : "Nothing yet")
            if !usual.isEmpty {
                HStack(spacing: 16) {
                    Label { Text("Spent") } icon: { Capsule().fill(Theme.gold).frame(width: 16, height: 3) }
                    Label { Text("Usual month") } icon: { HStack(spacing: 3) { ForEach(0..<3, id: \.self) { _ in Capsule().fill(.white.opacity(0.7)).frame(width: 4, height: 2) } } }
                }
                .font(.caption).opacity(0.9).accessibilityHidden(true)
            }
        }
        .sensoryFeedback(.selection, trigger: picked)
    }

    private func compare(_ now: Double, _ usual: [Double], _ shown: Int) -> String {
        guard shown > 0, shown <= usual.count else { return !usual.isEmpty ? "This month has not started" : now > 0 ? "No earlier months to compare with" : daily.whose.map({ !$0.canEdit }) == true ? "Nothing spent yet" : "Add spending and it draws itself here" }
        let gap = now - usual[shown - 1]
        if abs(gap) < 1 { return "The same as usual" }
        return "\(daily.sums.total(abs(gap))) \(gap > 0 ? "more" : "less") than usual by now"
    }
}

/// The month as a calendar, darker on days that cost more.
private struct MonthGrid: View {
    let entries: [DailyBook.Entry]
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dynamicTypeSize) private var size
    @State private var opened: Day?

    var body: some View {
        let sums = daily.sums, period = daily.period, first = Calendar.current.firstWeekday
        let days = Dictionary(grouping: entries, by: \.date).mapValues(sums.totals)
        let top = days.values.map(\.expenses).max() ?? 0
        let blanks = (period.start.weekday - first + 7) % 7
        let due = Set(sums.upcoming(days: 45).map(\.entry.date))
        Panel(title: "Day by day") {
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 5), count: 7), spacing: 5) {
                ForEach((0..<7).map { "name\($0)" }, id: \.self) { name in
                    let place = Int(name.dropFirst(4)) ?? 0
                    Text(Calendar.current.veryShortWeekdaySymbols[(place + first - 1) % 7]).font(.caption2.weight(.semibold)).foregroundStyle(Color.soft).accessibilityHidden(true)
                }
                ForEach((0..<blanks).map { "blank\($0)" }, id: \.self) { _ in Color.clear.frame(height: 1).accessibilityHidden(true) }
                ForEach((0..<period.length).map { period.start.adding(days: $0) }) { day in
                    let sum = days[day] ?? .init()
                    // The root, so one big day such as rent does not wash out the rest.
                    let share = top > 0 ? (sum.expenses / top).squareRoot() : 0
                    let strong = share > 0.6
                    Button { opened = day } label: {
                        VStack(spacing: 1) {
                            Text("\(day.day)").font(.caption.weight(day == sums.today ? .bold : .medium))
                            if sum.income > 0 { Text("+" + sums.currency.short(sum.income)).foregroundStyle(strong ? .white : Color("Good")) }
                            if sum.expenses > 0 { Text("−" + sums.currency.short(sum.expenses)).foregroundStyle(strong ? .white : Color("Minus")) }
                            if due.contains(day), sum == .init() { Circle().fill(Color.brand).frame(width: 5, height: 5) }
                        }
                        .font(.system(size: 10, weight: .semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6)
                        .foregroundStyle(strong ? .white : .primary)
                        .frame(maxWidth: .infinity, minHeight: 50)
                        .background {
                            let shape = RoundedRectangle(cornerRadius: 11, style: .continuous)
                            shape.fill(strong ? Color.fill : sum.expenses > 0 ? Color.day(share / 0.6) : day <= sums.today ? Color.page : .clear)
                            if strong { shape.fill(.black.opacity((share - 0.6) * 0.5)) }
                            if day > sums.today { shape.strokeBorder(.secondary.opacity(0.25)) }
                            if day == sums.today { shape.strokeBorder(Color.brand, lineWidth: 2) }
                        }
                    }
                    .buttonStyle(.plain)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel(day.words(sums.today))
                    .accessibilityValue([sum.expenses > 0 ? "spent \(sums.text(sum.expenses))" : "nothing spent", sum.income > 0 ? "income \(sums.text(sum.income))" : "", due.contains(day) ? "something is due" : ""].filter { !$0.isEmpty }.joined(separator: ", "))
                    .accessibilityAddTraits(.isButton)
                }
            }
            .fixedShape(.large)
        }
        .sheet(item: $opened) { DaySheet(day: $0).environmentObject(daily) }
    }
}

extension Day: Identifiable { var id: Self { self } }

private struct DaySheet: View {
    let day: Day
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var draft: EntryDraft?

    var body: some View {
        let entries = daily.sums.book.entries.filter { $0.date == day }
        let due = daily.sums.upcoming(days: 60).filter { $0.entry.date == day && $0.bill != nil }
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    if entries.isEmpty, due.isEmpty { EmptyState("Nothing on this day", systemImage: "calendar") }
                    if !entries.isEmpty { EntryList(entries: entries) }
                    if !due.isEmpty { Panel(title: "Coming up") { ForEach(due) { ComingRow(item: $0) } } }
                }
                .padding()
            }
            .page(day.words(daily.sums.today))
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Done") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button("Add", systemImage: "plus") { var new = EntryDraft(.expense); new.entry.date = day; draft = new }.disabled(daily.isEmpty)
                }
            }
            .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
        }
        .presentationDetents([.medium, .large])
    }
}

// MARK: - Coming up

struct ComingRow: View {
    let item: DailySums.Coming
    @EnvironmentObject private var daily: DailyStore
    @State private var draft: EntryDraft?

    var body: some View {
        let days = daily.sums.today.days(to: item.entry.date), book = daily.book
        Button { draft = item.bill.map { EntryDraft($0) } ?? EntryDraft(item.entry) } label: {
            HStack(spacing: 12) {
                Badge(icon: book.category(item.entry.category)?.icon ?? "tag.fill", color: book.group(of: item.entry.category)?.color ?? "#6B7FA8")
                Line(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(book.title(item.entry)).lineLimit(2)
                        Text("\(days == 0 ? "Today" : days == 1 ? "Tomorrow" : "In \(days) days")\(item.bill.map { ", \($0.repeats.name.lowercased())" } ?? "")").font(.footnote).foregroundStyle(Color.soft)
                    }
                    Gap()
                    AmountText(entry: item.entry)
                }
            }
            .multilineTextAlignment(.leading).frame(maxWidth: .infinity, minHeight: 48, alignment: .leading).contentShape(.rect)
        }
        .buttonStyle(.plain).accessibilityElement(children: .combine)
        .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
    }
}

private struct Upcoming: View {
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let list = daily.sums.upcoming(days: 45)
        Panel(title: "Coming up") {
            if list.isEmpty {
                Text("Rent, salary and subscriptions show here once you set them to repeat.").foregroundStyle(Color.soft)
            } else {
                Track(items: list)
                ForEach(list.prefix(3)) { ComingRow(item: $0) }
            }
            NavigationLink("See all repeating") { DailyBills().bar(daily.book.settings.top(.overview)) }.frame(minHeight: 44)
        }
    }
}

/// The next 45 days as a line, with a mark on each day something is due.
private struct Track: View {
    let items: [DailySums.Coming]
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let today = daily.sums.today, days = Dictionary(grouping: items, by: \.entry.date).sorted { $0.key < $1.key }
        VStack(spacing: 6) {
            GeometryReader { space in
                let width = space.size.width - 14
                Capsule().fill(Color.page).frame(height: 6).frame(maxHeight: .infinity)
                ForEach(days, id: \.key) { day, list in
                    Circle().fill(Color(hex: daily.book.group(of: list[0].entry.category)?.color ?? "#6B7FA8"))
                        .overlay { Circle().strokeBorder(Color.card, lineWidth: 2) }
                        .frame(width: 16, height: 16)
                        .position(x: 7 + width * Double(today.days(to: day)) / 45, y: space.size.height / 2)
                }
            }
            .frame(height: 18)
            HStack { Text("Today"); Spacer(); Text("45 days") }.font(.caption).foregroundStyle(Color.soft)
        }
        .accessibilityHidden(true)
    }
}

// MARK: - Spending

private struct Bars: View {
    let totals: DailySums.Totals
    let count: Int
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let top = max(totals.income, totals.expenses, abs(totals.left), 1)
        VStack(spacing: 14) {
            Text(count == 1 ? "1 transaction" : "\(count) transactions").font(.callout).opacity(0.85)
            HStack(alignment: .bottom, spacing: 22) {
                bar("Income", totals.income, top, Theme.mint)
                bar("Expenses", totals.expenses, top, Theme.coral)
                bar(totals.left < 0 ? "Overspent" : "Left", totals.left, top, totals.left < 0 ? Theme.red : Theme.gold)
            }
        }
    }

    private func bar(_ name: String, _ amount: Double, _ top: Double, _ tint: Color) -> some View {
        VStack(spacing: 6) {
            Text(daily.sums.total(amount)).font(.system(.headline, design: .serif)).monospacedDigit().amount().contentTransition(.numericText())
            RoundedRectangle(cornerRadius: 10, style: .continuous).fill(LinearGradient(colors: [tint, tint.opacity(0.7)], startPoint: .top, endPoint: .bottom)).frame(height: max(6, 120 * abs(amount) / top)).shadow(color: tint.opacity(0.5), radius: 8, y: 4)
                .growsUp("\(daily.month)\(daily.sums.country ?? "")", delay: name == "Income" ? 0 : name == "Expenses" ? 0.08 : 0.16)
            Text(name).font(.footnote).opacity(0.9)
        }
        .frame(maxWidth: .infinity, minHeight: 176, alignment: .bottom)
        .animation(Motion.or(.snappy), value: amount)
        .accessibilityElement(children: .combine)
    }
}

private struct Strip: View {
    let totals: DailySums.Totals
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        Line {
            part("Income", totals.income); Gap(); part("Expenses", totals.expenses); Gap(); part("Balance", totals.left)
        }
        .frame(maxWidth: .infinity)
    }

    private func part(_ name: String, _ amount: Double) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(name).font(.footnote).opacity(0.85)
            Text(daily.sums.total(amount)).font(.system(.title3, design: .serif).weight(.medium)).monospacedDigit().amount()
        }
        .accessibilityElement(children: .combine)
    }
}

/// Where money went, as a ring and as rows that open.
struct DailyRing: View {
    let entries: [DailyBook.Entry]
    @EnvironmentObject private var daily: DailyStore
    @AppStorage("dailyFlow") private var flow = DailyBook.Flow.expense
    @AppStorage("dailySplit") private var split = false
    @State private var angle: Double?
    @State private var open: Set<String> = []

    var body: some View {
        let groups = daily.sums.slices(entries, flow)
        let slices = split && flow != .savings ? groups.flatMap(\.parts).sorted { $0.amount > $1.amount } : groups
        let total = slices.reduce(0) { $0 + $1.amount }
        let picked = angle.flatMap { place in
            var sum = 0.0
            return slices.first { sum += $0.amount; return place <= sum }
        }
        Panel {
            Line {
                Picker("Show", selection: $flow) { ForEach(DailyBook.Flow.allCases) { Text($0.shown).tag($0) } }.pickerStyle(.menu).labelsHidden()
                Gap()
                if flow != .savings {
                    Picker("Split by", selection: $split) { Text("Groups").tag(false); Text("Categories").tag(true) }.pickerStyle(.segmented).frame(maxWidth: 210)
                }
            }
            if flow == .savings {
                SavedSummary(totals: daily.sums.totals(entries))
            } else if slices.isEmpty {
                EmptyState("Nothing here yet", systemImage: "chart.pie", description: Text("Add \(flow == .income ? "income" : "an expense") and it shows here."))
            } else {
                Chart(slices) { slice in
                    SectorMark(angle: .value(slice.name, slice.amount), innerRadius: .ratio(0.68), angularInset: 1.5).cornerRadius(5)
                        .foregroundStyle(Color(hex: slice.color)).opacity(picked == nil || picked?.id == slice.id ? 1 : 0.35)
                }
                .chartAngleSelection(value: $angle)
                .frame(height: 230)
                .overlay {
                    VStack(spacing: 2) {
                        Text(picked?.name ?? flow.name).font(.subheadline).foregroundStyle(Color.soft).lineLimit(1)
                        Text(daily.sums.total(picked?.amount ?? total)).font(.system(size: 30, weight: .medium, design: .serif)).monospacedDigit().amount()
                        if let picked { Text((picked.amount / total).formatted(.percent.precision(.fractionLength(0)))).font(.subheadline).foregroundStyle(Color.soft) }
                    }
                    .frame(maxWidth: 140).fixedShape(.xLarge).allowsHitTesting(false)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(flow.name), \(daily.sums.total(total))").accessibilityHint("The same figures follow as a list")
                VStack(spacing: 0) {
                    ForEach(slices) { slice in
                        if slice.id != slices.first?.id { Divider().padding(.leading, 48) }
                        if slice.parts.isEmpty { link(slice, total) } else {
                            Button { withAnimation(Motion.or(.snappy)) { _ = open.remove(slice.id) == nil ? open.insert(slice.id).inserted : false } } label: {
                                row(slice, total, icon: open.contains(slice.id) ? "chevron.up" : "chevron.down")
                            }
                            .buttonStyle(.plain)
                            .accessibilityValue(open.contains(slice.id) ? "Open" : "Closed")
                            if open.contains(slice.id) { ForEach(slice.parts) { link($0, total).padding(.leading, 22) } }
                        }
                    }
                }
            }
        }
        .sensoryFeedback(.selection, trigger: picked?.id)
    }

    private func link(_ slice: DailySums.Slice, _ total: Double) -> some View {
        NavigationLink {
            let list = entries.filter { flow == .savings ? $0.to == slice.id || $0.wallet == slice.id : $0.category == slice.id }.filter { flow == .savings ? $0.type == .transfer : $0.type.rawValue == flow.rawValue }
            ScrollView { EntryList(entries: list).padding() }.page(slice.name).bar(daily.book.settings.top(.overview))
        } label: { row(slice, total, icon: "chevron.right") }.buttonStyle(.plain)
    }

    private func row(_ slice: DailySums.Slice, _ total: Double, icon: String) -> some View {
        HStack(spacing: 12) {
            Badge(icon: slice.icon, color: slice.color, size: 36)
            Line(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(slice.name).lineLimit(2).multilineTextAlignment(.leading)
                    Text((slice.amount / max(total, 0.01)).formatted(.percent.precision(.fractionLength(0)))).font(.footnote).foregroundStyle(Color.soft)
                }
                Gap()
                Text(daily.sums.total(slice.amount)).monospacedDigit().fontWeight(.medium).amount()
            }
            Image(systemName: icon).font(.caption.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7)).frame(width: 16).accessibilityHidden(true)
        }
        .frame(maxWidth: .infinity, minHeight: 56, alignment: .leading).contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

// MARK: - Last week

private struct WeekStory: View {
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let sums = daily.sums
        let week = Period.lastWeek(before: sums.today, firstWeekday: Calendar.current.firstWeekday)
        let entries = sums.entries(in: week)
        let spent = sums.totals(entries).expenses
        let usual = sums.usual(week, (1...4).map { Period(start: week.start.adding(days: -7 * $0), end: week.end.adding(days: -7 * $0)) }).last
        let slices = sums.slices(entries, .expense).flatMap(\.parts).sorted { $0.amount > $1.amount }
        let days = (0..<7).map { place in
            let day = week.start.adding(days: place)
            return (day, sums.totals(entries.filter { $0.date == day }).expenses)
        }
        ScrollView {
            VStack(spacing: 16) {
                VStack(spacing: 6) {
                    Text(MonthPager.name(week)).font(.callout).opacity(0.85)
                    Text(sums.total(spent)).font(.system(size: 60, weight: .medium, design: .serif)).amount()
                    Text(headline(spent, usual)).font(.system(.title3, design: .serif)).multilineTextAlignment(.center)
                }
                .foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 230).padding(20)
                .background(LinearGradient(colors: [Color(hex: "#5B3F8A"), Color(hex: "#8F3A56")], startPoint: .topLeading, endPoint: .bottomTrailing), in: .rect(cornerRadius: 28, style: .continuous))
                .accessibilityElement(children: .combine)
                Panel(title: "Each day") {
                    Chart(days, id: \.0) { day, amount in
                        BarMark(x: .value("Day", day.date.formatted(Date.FormatStyle(timeZone: Day.calendar.timeZone).weekday(.abbreviated))), y: .value("Spent", amount), width: .ratio(0.6))
                            .cornerRadius(6).foregroundStyle(Color(hex: "#8C6BB8"))
                            .annotation(position: .top) { if amount > 0 { Text(sums.currency.short(amount)).font(.caption2).monospacedDigit() } }
                    }
                    .chartYAxis(.hidden).frame(height: 180)
                }
                if !slices.isEmpty {
                    Panel(title: "Where most of it went") {
                        ForEach(slices.prefix(5)) { slice in
                            VStack(spacing: 6) {
                                HStack(spacing: 12) {
                                    Badge(icon: slice.icon, color: slice.color, size: 34)
                                    Line { Text(slice.name); Gap(); Text(sums.text(slice.amount)).monospacedDigit().fontWeight(.medium).amount() }
                                }
                                Meter(share: slice.amount / slices[0].amount, color: Color(hex: slice.color)).padding(.leading, 46)
                            }
                            .accessibilityElement(children: .combine)
                        }
                    }
                }
                Panel {
                    Text(entries.count == 1 ? "1 transaction" : "\(entries.count) transactions").font(.system(.title2, design: .serif).weight(.medium))
                    if let big = entries.filter({ $0.type == .expense }).max(by: { sums.worth($0) < sums.worth($1) }) {
                        Text("The biggest").foregroundStyle(Color.soft)
                        EntryRow(entry: big, showsDay: true)
                    } else { Text("A quiet week. Nothing was spent.").foregroundStyle(Color.soft) }
                }
            }
            .padding(16).frame(maxWidth: 720).frame(maxWidth: .infinity)
        }
        .page("Last week")
    }

    private func headline(_ spent: Double, _ usual: Double?) -> String {
        guard let usual, usual > 0 else { return "spent last week" }
        let gap = spent - usual
        if abs(gap) < usual * 0.03 { return "about the same as other weeks" }
        return "\(daily.sums.total(abs(gap))) \(gap > 0 ? "more" : "less") than other weeks"
    }
}

struct Meter: View {
    let share: Double
    let color: Color

    var body: some View {
        GeometryReader { space in
            Capsule().fill(.primary.opacity(0.08))
            Capsule().fill(color).frame(width: share > 0 ? max(6, space.size.width * min(1, share)) : 0)
        }
        .frame(height: 6).accessibilityHidden(true)
    }
}


/// What was saved: income less spending. Moving money between your own wallets never counts.
struct SavedSummary: View {
    let totals: DailySums.Totals
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let left = totals.income - totals.expenses
        VStack(spacing: 8) {
            row("Income", daily.sums.text(totals.income))
            row("Spending", daily.sums.text(totals.expenses))
            Divider()
            row(left < 0 ? "Spent more than earned" : "Saved", daily.sums.total(abs(left)), strong: true, bad: left < 0)
            Text("Income less spending. Moving money between your own wallets doesn't change it.")
                .font(.footnote).foregroundStyle(Color.soft).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 6)
    }

    private func row(_ name: String, _ value: String, strong: Bool = false, bad: Bool = false) -> some View {
        HStack {
            Text(name).foregroundStyle(Color.soft)
            Spacer()
            Text(value).monospacedDigit().fontWeight(strong ? .semibold : .regular).foregroundStyle(bad ? Color("Bad") : Color.primary)
        }
    }
}
