import SwiftUI

struct DailyBudgetView: View {
    enum Part: Hashable { case plan, remaining, insights }

    @EnvironmentObject private var daily: DailyStore
    @State private var part = Part.remaining
    @State private var editing: DailyBook.Section?
    @State private var settings = false
    @State private var goal = false

    var body: some View {
        NavigationStack {
            let now = daily.sums.progress(daily.period)
            DailyPage(
                title: "Budget", color: daily.book.settings.top(.budget),
                choices: [(.plan, "Plan"), (.remaining, "Remaining"), (.insights, "Insights")], choice: $part
            ) {
                VStack(spacing: 6) {
                    MonthPager()
                    switch part {
                    case .plan: planned(now)
                    case .remaining: Gauge(now: now)
                    case .insights: perDay(now)
                    }
                }
            } content: {
                if daily.isEmpty, daily.isOwn { DailyStart() }
                switch part {
                case .plan: plan(now)
                case .remaining: remaining(now)
                case .insights: insights(now)
                }
            }
            .toolbar { if daily.isOwn { ToolbarItem(placement: .topBarTrailing) { Button("Budget settings", systemImage: "gearshape.fill") { settings = true }.tint(.white) } } }
            .sheet(item: $editing) { SectionForm(section: $0).environmentObject(daily) }
            .sheet(isPresented: $settings) { BudgetSettings().environmentObject(daily) }
            .sheet(isPresented: $goal) { GivingGoalForm().environmentObject(daily) }
        }
    }

    private var sums: DailySums { daily.sums }
    private func big(_ title: String, _ amount: String, _ detail: String) -> some View {
        VStack(spacing: 2) {
            Text(title).font(.callout).opacity(0.85)
            Text(amount).font(.system(size: 50, weight: .medium, design: .serif)).monospacedDigit().amount().contentTransition(.numericText())
            Text(detail).font(.callout).opacity(0.85).multilineTextAlignment(.center)
        }
        .padding(.vertical, 12).accessibilityElement(children: .combine)
    }

    private func planned(_ now: DailySums.Progress) -> some View {
        big("Planned for the month", sums.total(now.planned), now.income > 0 && now.planned > 0 ? "\((now.planned / now.income).formatted(.percent.precision(.fractionLength(0)))) of the \(sums.total(now.income)) that came in" : "The same plan is used every month")
    }
    private func perDay(_ now: DailySums.Progress) -> some View {
        big("Left to spend each day", sums.total(now.perDay), now.daysLeft == 0 ? "This month is over" : now.daysLeft == 1 ? "for the last day" : "for \(now.daysLeft) more days")
    }

    // MARK: Plan

    @ViewBuilder private func plan(_ now: DailySums.Progress) -> some View {
        if now.sections.isEmpty {
            Panel(title: "Plan your spending") {
                Text("Make a section such as Bills or Everyday, pick its categories and set a limit for each. Barakah then shows what is left as you spend.").foregroundStyle(Color.soft)
            }
        }
        ForEach(now.sections) { section in
            Panel {
                Line {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(section.name).font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader)
                        Text(section.fixed ? "Fixed costs" : "Changes each month").font(.footnote).foregroundStyle(Color.soft)
                    }
                    Gap()
                    Text(sums.text(section.planned)).font(.system(.title3, design: .serif).weight(.medium)).monospacedDigit().amount()
                }
                ForEach(section.lines) { line in
                    HStack(spacing: 12) {
                        badge(line.category, 34)
                        Line { Text(daily.book.category(line.category)?.name ?? "Other"); Gap(); Text(sums.text(line.planned)).monospacedDigit().amount() }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
                }
                if daily.isOwn { Button { editing = daily.book.budget.sections.first { $0.id == section.id } } label: { Text("Edit section").frame(minHeight: 44).contentShape(.rect) } }
            }
        }
        if daily.isOwn { Button { editing = DailyBook.Section() } label: { Label("New section", systemImage: "plus").frame(maxWidth: .infinity, minHeight: 40) }.buttonStyle(.bordered) }
    }

    private func badge(_ category: String, _ size: CGFloat) -> some View {
        Badge(icon: daily.book.category(category)?.icon ?? "tag.fill", color: daily.book.group(of: category)?.color ?? "#6B7FA8", size: size)
    }

    // MARK: Remaining

    @ViewBuilder private func remaining(_ now: DailySums.Progress) -> some View {
        if GivingGoal.has(now, daily.book) { GivingGoal(now: now) { goal = true } }
        else if daily.isOwn { Button { goal = true } label: { Label("Set a monthly giving goal", systemImage: "heart.fill").frame(maxWidth: .infinity, minHeight: 40) }.buttonStyle(.bordered) }
        ForEach(now.sections) { section in
            Panel {
                Line {
                    Text(section.name).font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader)
                    Gap()
                    if !section.lines.isEmpty, section.lines.allSatisfy({ giving($0.category) }) {
                        Text("\(sums.text(section.spent)) given of \(sums.text(section.planned))").font(.subheadline).foregroundStyle(Color.soft).monospacedDigit()
                    } else {
                        Text(left(section.planned - section.spent)).font(.subheadline).foregroundStyle(section.spent > section.planned + 0.004 ? Color("Bad") : Color.soft).monospacedDigit()
                    }
                }
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 92), spacing: 10, alignment: .top)], spacing: 16) {
                    ForEach(section.lines) { line in dial(line) }
                }
            }
        }
        if !now.others.isEmpty {
            Panel {
                Line {
                    Text(now.sections.isEmpty ? "Spending" : "Other spending").font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader)
                    Gap()
                    Text(sums.text(now.other)).font(.subheadline).foregroundStyle(Color.soft).monospacedDigit()
                }
                ForEach(now.others) { line in
                    HStack(spacing: 12) {
                        badge(line.category, 34)
                        Line { Text(daily.book.category(line.category)?.name ?? "Other"); Gap(); Text(sums.text(line.spent)).monospacedDigit().amount() }
                    }
                    .frame(maxWidth: .infinity, minHeight: 40, alignment: .leading).accessibilityElement(children: .combine)
                }
            }
        }
        if now.sections.isEmpty { Button { part = .plan } label: { Text("Set limits for categories").frame(maxWidth: .infinity, minHeight: 40) }.buttonStyle(.bordered) }
    }

    private func left(_ amount: Double) -> String { amount < -0.004 ? "\(sums.text(-amount)) over" : "\(sums.text(amount)) left" }
    /// A giving category's limit is a goal to reach: going past it is good news.
    private func giving(_ category: String) -> Bool { daily.book.category(category)?.group == "giving" }

    private func dial(_ line: DailySums.Progress.Line) -> some View {
        let used = line.planned > 0 ? line.spent / line.planned : line.spent > 0 ? 1.01 : 0
        let goal = giving(line.category)
        let over = !goal && line.spent > line.planned + 0.004
        return VStack(spacing: 6) {
            ZStack {
                Circle().stroke(.primary.opacity(0.08), lineWidth: 7)
                Circle().trim(from: 0, to: min(1, used)).stroke(over ? Color("Bad") : Color(hex: daily.book.group(of: line.category)?.color ?? "#6B7FA8"), style: .init(lineWidth: 7, lineCap: .round)).rotationEffect(.degrees(-90))
                Image(systemName: over ? "exclamationmark" : daily.book.category(line.category)?.icon ?? "tag.fill").font(.system(size: 20, weight: .semibold)).foregroundStyle(over ? Color("Bad") : .primary)
            }
            .frame(width: 62, height: 62).accessibilityHidden(true)
            Text(daily.book.category(line.category)?.name ?? "Other").font(.footnote.weight(.medium)).lineLimit(2)
            Text(goal ? (line.spent >= line.planned - 0.004 ? "Goal reached" : "\(sums.text(line.left)) to go") : left(line.left)).font(.caption).foregroundStyle(over ? Color("Bad") : Color.soft).monospacedDigit().lineLimit(2)
        }
        .multilineTextAlignment(.center).frame(maxWidth: .infinity).animation(Motion.or(.snappy), value: used)
        .accessibilityElement(children: .combine)
        .accessibilityValue("\(sums.text(line.spent)) of \(sums.text(line.planned)) \(goal ? "given" : "spent")")
    }

    // MARK: Insights

    @ViewBuilder private func insights(_ now: DailySums.Progress) -> some View {
        let rules = daily.book.budget
        ForEach(rules.insights.filter { !rules.hidden.contains($0) }) { insight in
            Panel(title: insight.name) {
                switch insight {
                case .daily:
                    pair("Days left", "\(now.daysLeft)")
                    pair("Left to spend", sums.text(now.left))
                    pair("Each day", sums.text(now.perDay))
                case .breakdown:
                    let top = max(now.income, now.spent + now.savings + now.debt, 1)
                    part("Income", now.income, top, Color("Good"))
                    if rules.savings { part("Moved to savings", now.savings, top, Color(hex: "#3D7A9A")) }
                    if rules.debt { part("Debt paid", now.debt, top, Color(hex: "#5B63A8")) }
                    part("Fixed", now.fixed, top, Color(hex: "#DDA033"))
                    part("Changes each month", now.variable, top, Color(hex: "#E0664C"))
                    if rules.other { part("Not in the plan", now.other, top, Color(hex: "#6B7FA8")) }
                    if now.toSavings > 0 || now.fromSavings > 0 {
                        Divider()
                        Text("Moves between your own wallets, not taken off").font(.subheadline).foregroundStyle(Color.soft)
                        pair("Moved to savings", sums.text(now.toSavings)).foregroundStyle(Color.soft)
                        pair("Taken out of savings", sums.text(now.fromSavings)).foregroundStyle(Color.soft)
                    }
                case .projection:
                    Text("How the month ends if every limit is used in full.").font(.subheadline).foregroundStyle(Color.soft)
                    pair("Left now", sums.text(now.left))
                    pair("Still in the plan", sums.text(now.projection - now.left))
                    Divider()
                    pair(now.projection < 0 ? "Short by" : "Ends with", sums.text(abs(now.projection)), strong: true, bad: now.projection < 0)
                }
            }
        }
        if rules.hidden.count == DailyBook.Insight.allCases.count {
            EmptyState("Every card is hidden", systemImage: "eye.slash", description: Text("Turn them on in budget settings."))
        }
    }

    private func pair(_ name: String, _ value: String, strong: Bool = false, bad: Bool = false) -> some View {
        Line { Text(name).foregroundStyle(strong ? Color.primary : Color.soft); Gap(); Text(value).monospacedDigit().fontWeight(strong ? .semibold : .medium).foregroundStyle(bad ? Color("Bad") : Color.primary).amount() }
            .frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
    }

    private func part(_ name: String, _ amount: Double, _ top: Double, _ color: Color) -> some View {
        VStack(spacing: 6) { pair(name, sums.text(amount)); Meter(share: amount / top, color: color) }
    }
}

/// An arc that empties as money is spent.
private struct Gauge: View {
    let now: DailySums.Progress
    @EnvironmentObject private var daily: DailyStore
    /// The arc sweeps out to what is left, rather than appearing all at once.
    @State private var drawn = 0.0
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        let share = now.share
        ZStack {
            Arc(share: 1).stroke(.white.opacity(0.22), style: .init(lineWidth: 16, lineCap: .round))
            if share > 0 { Arc(share: drawn).stroke(share > 0.5 ? Theme.mint : share > 0.2 ? Theme.gold : Theme.coral, style: .init(lineWidth: 16, lineCap: .round)).shadow(color: (share > 0.5 ? Theme.mint : share > 0.2 ? Theme.gold : Theme.coral).opacity(0.6), radius: 6) }
            VStack(spacing: 2) {
                Text(now.left < 0 ? "Overspent by" : "Left to spend").font(.callout).opacity(0.85)
                Text(daily.sums.total(abs(now.left))).font(.system(size: 42, weight: .medium, design: .serif)).monospacedDigit().amount().contentTransition(.numericText())
                Text(now.income <= 0 ? "Add income to see what is left" : now.daysLeft > 0 ? "\(daily.sums.total(now.perDay)) a day" : "This month is over").font(.callout).opacity(0.85)
            }
            .multilineTextAlignment(.center).padding(.horizontal, 44).padding(.top, 40).fixedShape(.accessibility1)
        }
        .frame(maxWidth: 320).frame(height: 176)
        .accessibilityElement(children: .combine)
        .onAppear { sweep(to: share) }
        .onChange(of: share) { _, new in sweep(to: new) }
    }

    private func sweep(to share: Double) {
        guard !calm else { drawn = share; return }
        withAnimation(Motion.or(.spring(response: 0.9, dampingFraction: 0.85).delay(0.1))) { drawn = share }
    }

    private struct Arc: Shape {
        var share: Double
        var animatableData: Double { get { share } set { share = newValue } }
        func path(in rect: CGRect) -> Path {
            Path { $0.addArc(center: CGPoint(x: rect.midX, y: rect.maxY - 8), radius: min(rect.width / 2, rect.height) - 14, startAngle: .degrees(180), endAngle: .degrees(180 + 180 * share), clockwise: false) }
        }
    }
}

// MARK: - Forms

private struct SectionForm: View {
    @State private var section: DailyBook.Section
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var typed: [String: String] = [:]
    @State private var adding = ""
    @State private var picking = false
    @State private var deleting = false
    @StateObject private var run = Runner()

    init(section: DailyBook.Section) {
        let store = DailyStore.shared, sums = store.sums, isNew = !store.book.budget.sections.contains { $0.id == section.id }
        var section = section
        // With more than one country, each section is one country's, in its money.
        if sums.countries.count > 1 {
            let code = isNew ? sums.country ?? sums.countries[0] : store.book.country(of: section)
            let was = section.country.map { Land.of($0).money } ?? store.book.settings.currency, money = Land.of(code).money
            section.lines = section.lines.map { .init(category: $0.category, amount: money.coins(sums.convert($0.amount, from: was, to: money))) }
            section.country = code
        }
        _section = State(initialValue: section)
    }

    private var money: Money { section.country.map { Land.of($0).money } ?? daily.book.settings.currency }
    private var isNew: Bool { !daily.book.budget.sections.contains { $0.id == section.id } }
    /// A category has one limit in each country, so those in its other sections are taken.
    private var taken: Set<String> { Set(daily.book.budget.sections.filter { $0.id != section.id && (daily.sums.countries.count < 2 || daily.book.country(of: $0) == section.country) }.flatMap(\.lines).map(\.category)) }

    var body: some View {
        DailySheet(title: isNew ? "New section" : "Edit section", ready: !section.name.trimmingCharacters(in: .whitespaces).isEmpty) {
            var section = section
            section.name = String(section.name.trimmingCharacters(in: .whitespaces).prefix(60))
            for place in section.lines.indices {
                let id = section.lines[place].category
                section.lines[place].amount = max(0, typed[id].flatMap { Typed.value($0, money) } ?? section.lines[place].amount)
            }
            return { $0.put(section) }
        } content: {
            Section {
                TextField("Name, such as Bills", text: $section.name)
                if daily.sums.countries.count > 1, let country = section.country {
                    if isNew {
                        Picker("Country", selection: Binding(get: { country }, set: { section.country = $0 })) { ForEach(daily.sums.countries, id: \.self) { Text(Land.of($0).flagged).tag($0) } }
                    } else { LabeledContent("Country") { Text(Land.of(country).flagged).foregroundStyle(Color.soft) } }
                }
                Toggle("Fixed costs", isOn: $section.fixed)
            } footer: { Quiet { Text("Fixed costs, such as rent, are taken off what is left even before you pay them.") } }
            Section("Limits for each month") {
                ForEach(section.lines) { line in LimitRow(line: line, money: money, typed: Binding(get: { typed[line.category] ?? (line.amount > 0 ? Typed.text(line.amount, money) : "") }, set: { typed[line.category] = $0 })) }
                    .onDelete { section.lines.remove(atOffsets: $0) }
                Button("Add a category", systemImage: "plus") { picking = true }
            }
            if !isNew { Section { Button("Delete section", role: .destructive) { deleting = true } } }
        }
        .sheet(isPresented: $picking) { CategoryPicker(type: .expense, chosen: $adding).environmentObject(daily) }
        .onChange(of: adding) { _, id in
            defer { adding = "" }
            guard !id.isEmpty, !section.lines.contains(where: { $0.category == id }) else { return }
            if taken.contains(id) { run.problem = "That category already has a limit in another section." } else { section.lines.append(.init(category: id, amount: 0)) }
        }
        .alert("Delete this section?", isPresented: $deleting) {
            Button("Delete", role: .destructive) { let id = section.id; run { try await daily.change { $0.budget.sections.removeAll { $0.id == id } }; dismiss(); return nil } }
            Button("Cancel", role: .cancel) {}
        } message: { Text("Its limits go. Your transactions stay.") }
        .reports(run)
    }
}

private struct LimitRow: View {
    let line: DailyBook.Line
    let money: Money
    @Binding var typed: String
    @EnvironmentObject private var daily: DailyStore
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: 12) {
            Badge(icon: daily.book.category(line.category)?.icon ?? "tag.fill", color: daily.book.group(of: line.category)?.color ?? "#6B7FA8", size: 32)
            Line {
                Text(daily.book.category(line.category)?.name ?? "Other")
                Gap()
                AmountField(label: "Limit for \(daily.book.category(line.category)?.name ?? "Other")", currency: money, typed: $typed, focused: $focused)
            }
        }
        .contentShape(.rect).onTapGesture { focused = true }
    }
}

struct BudgetSettings: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var rules = DailyStore.shared.book.budget

    var body: some View {
        DailySheet(title: "Budget settings") {
            let rules = rules
            return { book in
                let sections = book.budget.sections
                book.budget = rules
                book.budget.sections = sections
            }
        } content: {
            Section {
                Picker("Month starts on day", selection: $rules.startDay) { ForEach(1...28, id: \.self) { Text("\($0)").tag($0) } }
            } footer: { Quiet { Text("Choose your payday to follow the month from one salary to the next.") } }
            Section("Take off what is left") {
                Toggle("Spending outside the plan", isOn: $rules.other)
                Toggle("Money moved to savings", isOn: $rules.savings)
                Toggle("Money paid off debts", isOn: $rules.debt)
            }
            Section {
                ForEach(rules.insights) { insight in
                    Toggle(insight.name, isOn: Binding(get: { !rules.hidden.contains(insight) }, set: { on in rules.hidden.removeAll { $0 == insight }; if !on { rules.hidden.append(insight) } }))
                }
                .onMove { from, to in
                    var order = rules.insights
                    order.move(fromOffsets: from, toOffset: to)
                    rules.order = order
                }
            } header: { Text("Insight cards").foregroundStyle(Color.soft) } footer: { Quiet { Text("Press and hold a card's name, then drag to move it.") } }
        }
    }
}

/// The month's giving goal: every giving category with a monthly amount, read as something to reach.
struct GivingGoal: View {
    let now: DailySums.Progress
    var change: (() -> Void)?
    @EnvironmentObject private var daily: DailyStore

    static func lines(_ now: DailySums.Progress, _ book: DailyBook) -> [DailySums.Progress.Line] {
        now.sections.flatMap(\.lines).filter { book.category($0.category)?.group == "giving" && $0.planned > 0 }
    }
    static func has(_ now: DailySums.Progress, _ book: DailyBook) -> Bool { !lines(now, book).isEmpty }

    var body: some View {
        let lines = Self.lines(now, daily.book)
        let planned = lines.reduce(0) { $0 + $1.planned }, given = lines.reduce(0) { $0 + $1.spent }
        let done = given >= planned - 0.004
        Panel {
            Line {
                Text("Giving goal").font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader)
                Gap()
                if let change, daily.isOwn { Button("Change", action: change).frame(minHeight: 44) }
            }
            HStack(spacing: 16) {
                ZStack {
                    Circle().stroke(Color(hex: "#5F9A46").opacity(0.15), lineWidth: 7)
                    Circle().trim(from: 0, to: planned > 0 ? min(1, given / planned) : 0).stroke(Color(hex: done ? "#2F8A5B" : "#5F9A46"), style: .init(lineWidth: 7, lineCap: .round)).rotationEffect(.degrees(-90))
                    Image(systemName: done ? "checkmark" : "heart.fill").font(.system(size: 20, weight: .semibold)).foregroundStyle(Color(hex: done ? "#2F8A5B" : "#5F9A46"))
                        .symbolEffect(.bounce, value: done)
                }
                .frame(width: 58, height: 58).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text("\(daily.sums.text(given)) given of \(daily.sums.text(planned))").font(.headline).monospacedDigit()
                    Text(done ? "Goal reached this month" : "\(daily.sums.text(planned - given)) to go this month").font(.subheadline).foregroundStyle(Color.soft)
                }
                Spacer(minLength: 0)
            }
            .animation(Motion.or(.snappy), value: given)
            .sensoryFeedback(.success, trigger: done) { was, now in !was && now }
            .accessibilityElement(children: .combine)
        }
    }
}

/// Sets the monthly goal: the limit on a giving category, kept in the budget so the website shares it.
private struct GivingGoalForm: View {
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var country: String
    @State private var category: String
    @State private var typed = ""
    @State private var removing = false
    @StateObject private var run = Runner()

    init() {
        let store = DailyStore.shared
        _country = State(initialValue: store.sums.country ?? store.sums.countries.first ?? "US")
        let giving = store.book.categories.filter { $0.group == "giving" && $0.removed != true }
        _category = State(initialValue: (giving.first { $0.id == "charity" } ?? giving.first)?.id ?? "")
    }

    private var several: Bool { daily.sums.countries.count > 1 }
    private var giving: [DailyBook.Category] { daily.book.categories.filter { $0.group == "giving" && $0.removed != true } }
    private func found(_ book: DailyBook) -> DailyBook.Section? {
        book.budget.sections.first { (!several || book.country(of: $0) == country) && $0.lines.contains { $0.category == category } }
    }
    private func money(_ section: DailyBook.Section?) -> Money {
        section?.country.map { Land.of($0).money } ?? (several ? Land.of(country).money : daily.book.settings.currency)
    }
    private var current: Double { found(daily.book)?.lines.first { $0.category == category }?.amount ?? 0 }
    private var amount: Double { Typed.value(typed, money(found(daily.book))) ?? 0 }

    var body: some View {
        DailySheet(title: "Giving goal", ready: amount > 0 && !category.isEmpty) {
            let (country, category, several, value) = (country, category, several, amount)
            return { book in
                let sections = book.budget.sections.filter { !several || book.country(of: $0) == country }
                var section = sections.first { $0.lines.contains { $0.category == category } }
                    ?? sections.first { $0.name == "Giving" }
                    ?? DailyBook.Section(name: "Giving", country: several ? country : nil)
                if several, section.country == nil {
                    // Pin the section to its country, in that country's money, as the section form does.
                    let was = book.settings.currency, now = Land.of(country).money
                    section.lines = section.lines.map { .init(category: $0.category, amount: now.coins(DailyStore.shared.sums.convert($0.amount, from: was, to: now))) }
                    section.country = country
                }
                let money = section.country.map { Land.of($0).money } ?? book.settings.currency
                if let at = section.lines.firstIndex(where: { $0.category == category }) { section.lines[at].amount = money.coins(value) }
                else { section.lines.append(.init(category: category, amount: money.coins(value))) }
                book.put(section)
            }
        } content: {
            Section {
                Text("How much you hope to give each month. Barakah shows how close you are, and going past it counts as good news.").foregroundStyle(Color.soft)
                if several { Picker("Country", selection: $country) { ForEach(daily.sums.countries, id: \.self) { Text(Land.of($0).flagged).tag($0) } } }
                if giving.count > 1 { Picker("Counts giving to", selection: $category) { ForEach(giving) { Text($0.name).tag($0.id) } } }
                LabeledContent("Each month") {
                    TextField(Typed.text(0, money(found(daily.book))), text: $typed).keyboardType(.decimalPad).multilineTextAlignment(.trailing).monospacedDigit()
                }
            }
            if current > 0 { Section { Button("Delete goal", role: .destructive) { removing = true } } }
        }
        .onAppear { typed = current > 0 ? Typed.text(current, money(found(daily.book))) : "" }
        .onChange(of: country) { typed = current > 0 ? Typed.text(current, money(found(daily.book))) : "" }
        .onChange(of: category) { typed = current > 0 ? Typed.text(current, money(found(daily.book))) : "" }
        .alert("Delete this giving goal?", isPresented: $removing) {
            Button("Delete", role: .destructive) {
                let (country, category, several) = (country, category, several)
                run {
                    try await daily.change { book in
                        guard let at = book.budget.sections.firstIndex(where: { (!several || book.country(of: $0) == country) && $0.lines.contains { $0.category == category } }) else { return }
                        book.budget.sections[at].lines.removeAll { $0.category == category }
                        if book.budget.sections[at].lines.isEmpty, book.budget.sections[at].name == "Giving" { book.budget.sections.remove(at: at) }
                    }
                    dismiss()
                    return nil
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("Your giving stays in your transactions.") }
        .reports(run)
    }
}
