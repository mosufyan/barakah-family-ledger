import SwiftUI

/// Fills Barakah's income, expenses and investments from Daily, after showing exactly what will change.
struct DailySendView: View {
    @EnvironmentObject private var store: LedgerStore
    @EnvironmentObject private var daily: DailyStore
    @State private var picked = ""
    @State private var year = Day.today.year
    /// 0 is the whole year.
    @State private var month = 0
    @State private var checking = false
    @StateObject private var run = Runner()

    /// The countries that are in Daily and in Barakah.
    private var homes: [String] { daily.sums.countries.filter { code in store.homes.homes.contains { $0.id == code } } }
    private var country: String? { homes.first { $0 == picked } ?? homes.first { $0 == daily.sums.country } ?? homes.first }

    var body: some View {
        let canEdit = store.member?.canEdit == true, kept = daily.book.settings.sends ?? []
        ScrollView {
            VStack(spacing: 16) {
                VStack(spacing: 6) {
                    Text("Never type it twice").font(.system(.title, design: .serif).weight(.medium))
                    Text("Your income, expenses and investments go into Family as one total for each category. Your single transactions stay private in Daily.").font(.callout).opacity(0.85)
                }
                .multilineTextAlignment(.center).hero(Theme.more)
                VStack(spacing: 16) {
                    if let country {
                        Panel {
                            Line { Text("Country"); Gap(); Picker("Country", selection: Binding(get: { country }, set: { picked = $0 })) { ForEach(homes, id: \.self) { Text(Land.of($0).flagged).tag($0) } } }
                            Divider()
                            Line { Text("Year"); Gap(); Picker("Year", selection: $year) { ForEach(daily.sums.years, id: \.self) { Text(String($0)).tag($0) } } }
                            Divider()
                            Line { Text("Month"); Gap(); Picker("Month", selection: $month) { Text("Whole year").tag(0); ForEach(1...12, id: \.self) { Text(Calendar.current.monthSymbols[$0 - 1]).tag($0) } } }
                        }
                        Button { checking = true } label: { Text("Review and add").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 40) }
                            .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand).disabled(!canEdit)
                        if !canEdit { Text(store.member?.feeds == true ? "Your Daily already goes into Family by itself. There is nothing to send." : "This Daily is just for you. It isn't counted in Family.").font(.footnote).foregroundStyle(Color.soft) }
                        Panel(title: "Keep Family up to date") {
                            if kept.isEmpty { Text("Off. To turn it on, choose Review and add for a whole year, then turn on Keep Family up to date at the end.").foregroundStyle(Color.soft) }
                            ForEach(kept, id: \.country) { one in
                                Line {
                                    VStack(alignment: .leading, spacing: 2) { Text(Land.of(one.country).flagged); Text("Family changes when your Daily changes.").font(.footnote).foregroundStyle(Color.soft) }
                                    Gap()
                                    Button("Turn off") { run { try await daily.change { $0.stopSending(one.country) }; return nil } }.buttonStyle(.bordered)
                                }
                            }
                            let waiting = waiting
                            if !waiting.isEmpty {
                                Label { Text("Please check \(waiting.formatted()). Family has transactions there that may be the same money, so nothing was added. Choose it above, then Review and add.") } icon: { Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                            }
                        }
                        ForEach(daily.sums.asks(country, year: year, month: month == 0 ? nil : month), id: \.type) { ask in list(ask) }
                    } else {
                        EmptyState("No country to send to yet", systemImage: "globe", description: Text("Add a wallet in a country that Family has."))
                    }
                }
                .padding(.horizontal, 16).frame(maxWidth: 720)
            }
            .padding(.bottom, 24)
        }
        .background(Color("Page")).navigationTitle("Send to Family")
        .sheet(isPresented: $checking) { if let country { SendReview(country: country, year: year, month: month == 0 ? nil : month) } }
        .reports(run)
    }

    private func list(_ ask: DailySums.Ask) -> some View {
        let money = Land.of(ask.country).money
        return Panel(title: ask.type.name) {
            if ask.lines.isEmpty {
                Text(ask.type == .invest ? "Nothing yet. Open a wallet, tap Edit and say what kind of investment it is. Money you move into it then shows here." : "No \(ask.type.name.lowercased()) for this time.").foregroundStyle(Color.soft)
            } else {
                Line { Text("Total"); Gap(); Text(money.text(ask.lines.reduce(0) { $0 + $1.amount })).monospacedDigit().amount() }.fontWeight(.semibold)
            }
            ForEach(ask.lines, id: \.category) { line in
                HStack(spacing: 12) {
                    if ask.type == .invest { Badge(icon: "chart.line.uptrend.xyaxis", color: "#2FB79A", size: 36) } else {
                        Badge(icon: daily.book.category(line.category)?.icon ?? "tag.fill", color: daily.book.group(of: line.category)?.color ?? "#6B7FA8", size: 36)
                    }
                    Line { Text(line.name); Gap(); Text(money.text(line.amount)).monospacedDigit().fontWeight(.medium).amount() }
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private var waiting: [String] {
        guard let sends = daily.book.settings.sends, store.member?.canEdit == true, store.revision > 0 else { return [] }
        let asks = sends.flatMap { one in
            daily.sums.years.filter { $0 >= one.from }.flatMap { daily.sums.asks(one.country, year: $0, month: nil) }.map {
                SendReview.payload($0, member: store.member, skip: Set(one.skip ?? []), to: Dictionary((one.to ?? []).map { ($0.category, $0.to) }) { a, _ in a }, replace: [])
            }
        }
        guard let json = try? SafeJSON.data(["asks": asks]) else { return [] }
        return (try? store.core.dailyWaiting(String(decoding: json, as: UTF8.self))) ?? []
    }
}

/// The same check, opened from Barakah's own Transactions page.
struct BringFromDaily: View {
    let country: String
    let year: Int
    @ObservedObject private var daily = DailyStore.shared
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        SwiftUI.Group {
            switch daily.phase {
            case .ready: SendReview(country: country, year: year, month: nil).environmentObject(daily)
            case .loading: NavigationStack { ProgressView("Opening Daily").frame(maxWidth: .infinity, maxHeight: .infinity).page("Send to Family").toolbar { cancel } }
            case .failed(let words):
                NavigationStack {
                    ContentUnavailableView { Label { Text("Can't open Daily") } icon: { Image(systemName: "exclamationmark.triangle").foregroundStyle(Color(hex: "#E0664C").gradient) } } description: { Text(words) } actions: {
                        Button("Try again") { Task { await daily.refresh() } }.buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
                    }
                    .page("Send to Family").toolbar { cancel }
                }
            }
        }
        .task { await daily.refresh() }
    }
    private var cancel: some ToolbarContent { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
}

struct SendReview: View {
    let country: String
    let year: Int
    let month: Int?
    @EnvironmentObject private var store: LedgerStore
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var skip: Set<String> = []
    @State private var to: [String: String] = [:]
    @State private var replace: Set<String> = []
    @State private var keep = false
    /// The wallets that hold investments, a kind for each. Nothing until the form has opened.
    @State private var marked: [String: String] = [:]
    @State private var could: [DailyBook.Wallet] = []
    /// Those shown at once. The rest are one tap away.
    @State private var near: Set<String> = []
    @State private var moved: [String: Double] = [:]
    @State private var problem: String?
    @State private var busy = false
    @State private var done = false

    private var before: DailyBook.Sending? { daily.book.settings.sends?.first { $0.country == country } }
    private var name: String { Land.of(country).name }
    private var chose: Bool { marked != Self.marks(could) }
    private static func marks(_ wallets: [DailyBook.Wallet]) -> [String: String] {
        Dictionary(wallets.compactMap { one in one.invest.map { (one.id, $0) } }) { a, _ in a }
    }

    static func payload(_ ask: DailySums.Ask, member: LedgerStore.Member?, skip: Set<String>, to: [String: String], replace: Set<String>) -> [String: Any] {
        ["member": member?.id ?? "", "country": ask.country, "type": ask.type.rawValue, "period": ask.period,
         "lines": ask.lines.map { ["category": $0.category, "name": $0.name, "group": $0.group, "amount": $0.amount] as [String: Any] },
         "skip": skip.sorted(), "to": to, "replace": replace.sorted(), "owner": member?.isOwner == true]
    }
    private var payload: [String: Any] {
        ["asks": daily.sums.asks(country, year: year, month: month, marked: marked).map { Self.payload($0, member: store.member, skip: skip, to: to, replace: replace) }]
    }
    private var plan: LedgerCore.DailyPlans? {
        guard store.revision > 0, let json = try? SafeJSON.data(payload) else { return nil }
        return try? store.core.dailyPlan(String(decoding: json, as: UTF8.self))
    }

    var body: some View {
        let plan = plan
        NavigationStack {
            SwiftUI.Group {
                if done {
                    ContentUnavailableView {
                        Label { Text("Family is up to date") } icon: { Image(systemName: "checkmark.circle.fill").foregroundStyle(Color(hex: "#2FB79A").gradient) }
                    } description: { Text(keep && month == nil ? "\(name) will now follow your Daily by itself." : "\(name), \(plan?.name ?? String(year)).") } actions: {
                        Button("Done") { dismiss() }.buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
                    }
                } else if let plan, plan.ok { form(plan) } else {
                    EmptyState("Can't add this", systemImage: "exclamationmark.triangle", description: Text(plan?.problem ?? "Open Barakah's dashboard once, then try again."))
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .page(done ? "" : "Check before adding")
            .toolbar {
                if !done {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(busy) }
                    ToolbarItem(placement: .confirmationAction) {
                        if busy { ProgressView() } else {
                            Button("Add") { send(plan?.changes == true) }.fontWeight(.semibold)
                                .disabled(plan?.ok != true || !(plan?.changes == true || chose || (month == nil && keep != (before != nil))))
                        }
                    }
                }
            }
            .interactiveDismissDisabled(busy)
            .sensoryFeedback(.success, trigger: done)
        }
        .onAppear {
            moved = daily.sums.movedInto(country, year: year, month: month)
            let mine = daily.book.wallets.filter { $0.kind != .debt && $0.place == country }
            marked = Self.marks(mine)
            could = mine.enumerated().sorted { a, b in
                (marked[a.element.id] == nil ? 1 : 0, -(moved[a.element.id] ?? 0), a.offset) < (marked[b.element.id] == nil ? 1 : 0, -(moved[b.element.id] ?? 0), b.offset)
            }.map(\.element)
            near = Set(could.filter { marked[$0.id] != nil || (DailyBook.investingGuess($0.name) != "other" && (moved[$0.id] ?? 0) > 0) }.map(\.id))
            // What was copied into Daily is the same money, so it starts as replaced.
            if month == nil, let ask = try? SafeJSON.data(["ids": daily.book.entries.map(\.id), "country": country, "year": year]) {
                replace = Set((try? store.core.dailyCopied(String(decoding: ask, as: UTF8.self))) ?? [])
            }
            guard let before else { return }
            (skip, to, keep) = (Set(before.skip ?? []), Dictionary((before.to ?? []).map { ($0.category, $0.to) }) { a, _ in a }, true)
        }
    }

    private func form(_ plan: LedgerCore.DailyPlans) -> some View {
        Form {
            SwiftUI.Group {
                if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                Section { Text("\(Land.of(country).flag) \(name), \(plan.name ?? "")").fontWeight(.semibold) } footer: { Quiet {
                    Text("Everyone in your household sees these totals. Your single transactions, notes and wallets stay private in Daily.")
                } }
                let shown = plan.plans.filter { !$0.lines.isEmpty || !$0.gone.isEmpty }
                if shown.isEmpty { Text("Daily has nothing for \(name) in \(plan.name ?? "").").foregroundStyle(Color.soft) } else if !plan.changes { Text("Family already has these totals.").foregroundStyle(Color.soft) }
                ForEach(shown) { list($0) }
                if !could.isEmpty { wallets }
                if month == nil {
                    Section { Toggle("Keep Family up to date", isOn: $keep) } footer: { Quiet {
                        Text("From now on these totals change by themselves when your Daily changes, with the choices you made here. You can turn it off at any time.")
                    } }
                }
            }
            .listRowBackground(Color("CardFill"))
        }
        .disabled(busy)
    }

    private var wallets: some View {
        Section {
            let rest = could.filter { !near.contains($0.id) }
            ForEach(could.filter { near.contains($0.id) }) { wallet($0) }
            if !rest.isEmpty { DisclosureGroup("\(near.isEmpty ? "Your wallets" : "Other wallets") (\(rest.count))") { ForEach(rest) { wallet($0) } } }
        } header: { Text("Investment wallets").foregroundStyle(Color.soft) } footer: { Quiet {
            Text("Turn on each wallet that holds investments. What you moved into it, less what you moved out, counts as invested. Moves between two of them do not.")
        } }
    }

    private func words(_ amount: Double) -> String {
        amount == 0 ? "Nothing moved" : "\(Land.of(country).money.text(abs(amount))) moved \(amount > 0 ? "in" : "out")"
    }

    private func wallet(_ wallet: DailyBook.Wallet) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Toggle(isOn: Binding(get: { marked[wallet.id] != nil }, set: { marked[wallet.id] = $0 ? DailyBook.investingGuess(wallet.name) : nil })) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(wallet.name)
                    Text(words(moved[wallet.id] ?? 0)).font(.footnote).foregroundStyle(Color.soft).monospacedDigit()
                }
            }
            if let kind = marked[wallet.id] {
                Picker("Kind", selection: Binding(get: { kind }, set: { marked[wallet.id] = $0 })) { ForEach(DailyBook.investing, id: \.id) { Text($0.name).tag($0.id) } }
                    .font(.subheadline)
            }
        }
    }

    @ViewBuilder private func list(_ plan: LedgerCore.DailyPlans.Plan) -> some View {
        Section(plan.title) {
            LabeledContent("From Daily") { Text(plan.sum).foregroundStyle(Color.soft) }
            LabeledContent("In Family now") { Text(plan.before).foregroundStyle(Color.soft) }
            LabeledContent("After this") { Text(plan.after).fontWeight(.semibold) }
            ForEach(plan.lines) { line in
                VStack(alignment: .leading, spacing: 6) {
                    Toggle(isOn: Binding(get: { line.on }, set: { if $0 { skip.remove(line.category) } else { skip.insert(line.category) } })) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(line.label)
                            Text(line.value).fontWeight(.semibold).monospacedDigit()
                            if !line.was.isEmpty { Text(line.same ? "Already there" : "Was \(line.was)").font(.footnote).foregroundStyle(Color.soft) }
                        }
                    }
                    if line.on {
                        Picker("Category", selection: Binding(get: { line.to }, set: { to[line.category] = $0 })) {
                            ForEach(plan.categories) { Text("\($0.icon) \($0.label)").tag($0.id) }
                        }
                        .font(.subheadline)
                    }
                }
            }
        }
        if !plan.typed.isEmpty {
            Section {
                let others = plan.typed.filter { $0.likely != true }
                ForEach(plan.typed.filter { $0.likely == true }) { typed($0) }
                if !others.isEmpty { DisclosureGroup("Other transactions typed in (\(others.count))") { ForEach(others) { typed($0) } } }
            } header: { Text("Is this the same money?").foregroundStyle(Color.soft) } footer: { Quiet {
                Text("These were typed into Family. Turn one on if it is the same money: it will be taken out, so nothing counts twice.")
            } }
        }
        if !plan.gone.isEmpty {
            Section { ForEach(plan.gone) { row in LabeledContent(row.label) { Text(row.value).foregroundStyle(Color.soft) } } } header: { Text("Will be taken out").foregroundStyle(Color.soft) } footer: { Quiet { Text("Brought in earlier, and now changed or covered by this.") } }
        }
    }

    private func typed(_ row: LedgerCore.DailyPlans.Row) -> some View {
        Toggle(isOn: Binding(get: { row.on == true }, set: { if $0 { replace.insert(row.id) } else { replace.remove(row.id) } })) {
            VStack(alignment: .leading, spacing: 2) { Text(row.label); Text(row.value).font(.subheadline).foregroundStyle(Color.soft).monospacedDigit() }
        }
    }

    private func send(_ changes: Bool) {
        (problem, busy) = (nil, true)
        let (keep, skip, to, had) = (keep, skip, to, before != nil), payload = payload
        let newly = chose ? marked : nil, mine = Set(could.map(\.id)), follow = month == nil && (keep || had)
        Task {
            defer { busy = false }
            do {
                if changes { try await store.save(.ledger("daily_send", payload), year: String(year)) }
                if newly != nil || follow {
                    try await daily.change { book in
                        if let newly { for at in book.wallets.indices where mine.contains(book.wallets[at].id) { book.wallets[at].invest = newly[book.wallets[at].id] } }
                        guard follow else { return }
                        if keep { book.keepSending(country, from: year, skip: skip, to: to) } else { book.stopSending(country) }
                    }
                }
                done = true
            } catch { problem = error.localizedDescription }
        }
    }
}
