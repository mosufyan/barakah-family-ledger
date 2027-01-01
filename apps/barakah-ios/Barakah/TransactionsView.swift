import SwiftUI

struct TransactionsView: View {
    @EnvironmentObject private var store: LedgerStore
    @AppStorage("country") private var saved = "US"
    private var home: LedgerCore.Homes.Home { store.homes.home(saved) }
    /// "" is every country together.
    private var country: String { saved.isEmpty && store.homes.homes.count > 1 ? "" : home.id }
    /// Read here so a change of money redraws the page.
    @AppStorage("currency") private var currency = "USD"
    @AppStorage("entryType") private var type = "expense"
    @State private var search = ""
    @State private var category = ""
    /// Your own Daily, as the server sends it, when this home chooses its investments.
    @State private var ownBook: String?
    @State private var notes: [String: String] = [:]
    @State private var switching: Bool?
    @State private var addingInvest = false
    @State private var pickingInvest = false
    @State private var editing: Draft?
    @State private var bringing: Bring?
    @State private var filling = false
    @State private var problem: String?
    @State private var problemTitle = "Not changed"
    /// The year's lines a section a month, or grouped by category as in Daily.
    @State private var byCategory = false

    private static let types = [("expense", "Expenses"), ("income", "Income"), ("invest", "Invest"), ("fixed", "Fixed")]

    private struct Bring: Identifiable { let id = UUID(); let kind: String; let years: [LedgerCore.Earlier] }

    struct Draft: Identifiable {
        let id = UUID()
        let entry: LedgerCore.Entry?
        let kind: String
        let categories: [LedgerCore.Category]
        /// Set when it is not the country on show.
        var country: String?
    }

    /// Kept between redraws: the body reads `data` several times, and each fresh read runs the ledger engine.
    private final class Memo { var key = ""; var value: LedgerCore.Entries? }
    @State private var memo = Memo()

    private var data: LedgerCore.Entries? {
        guard store.revision > 0, !store.year.isEmpty else { return nil }
        let key = "\(store.year)|\(country)|\(type)|\(store.revision)|\(store.homes.currency(currency))"
        if memo.key == key { return memo.value }
        let value = try? store.core.entries(store.year, country: country, type: type, currency: store.currency)
        memo.key = key
        memo.value = value
        return value
    }

    private func shown(_ data: LedgerCore.Entries) -> [LedgerCore.Entry] {
        let words = search.trimmingCharacters(in: .whitespaces)
        let rows = category.isEmpty ? data.rows : data.rows.filter { $0.shownAs == category }
        if words.isEmpty { return rows }
        return rows.filter { $0.label.localizedStandardContains(words) || $0.categoryLabel.localizedStandardContains(words) }
    }

    private var narrowed: Bool { !category.isEmpty || !search.trimmingCharacters(in: .whitespaces).isEmpty }

    /// While a search or category is chosen, the total is of what is on screen.
    private func total(_ data: LedgerCore.Entries) -> LedgerCore.Sum {
        let all = LedgerCore.Sum(total: data.total, otherTotal: data.otherTotal)
        guard narrowed else { return all }
        return (try? store.core.subtotal(store.year, country: country, amount: shown(data).reduce(0) { $0 + $1.amount }, currency: store.currency)) ?? all
    }

    var body: some View {
        NavigationStack {
            // The same page as Daily: the switches slide away and everything under them scrolls as one.
            ScrollAway(color: Theme.transactions) {
                VStack(spacing: 10) {
                    YearSwitch()
                    HomeSwitch(all: true, choice: Binding(get: { country }, set: { saved = $0 }))
                    Segments(choices: Self.types, choice: $type)
                    YearStepper()
                }
                .foregroundStyle(.white).padding(.horizontal, 16).padding(.bottom, 8)
            } content: {
                if let data {
                    VStack(spacing: 16) {
                        hero(data).hero(Theme.transactions)
                        VStack(spacing: 16) { list(data) }.padding(.horizontal, 16).frame(maxWidth: 720)
                    }
                    .padding(.bottom, 24)
                    .onChange(of: data.kind + country) { category = "" }
                }
            }
            .refreshable { await store.refresh() }
            .background(Color("Page"))
            .offersGuide("transactions")
            .navigationTitle("Family")
            .bar(Theme.transactions)
            .toolbar {
                if country.isEmpty { ToolbarItem(placement: .topBarTrailing) { CurrencyButton().tint(.white) } }
                if let data {
                    ToolbarItemGroup(placement: .topBarTrailing) {
                        // Income, expenses and investments come from Daily by themselves; only fixed costs are typed here.
                        if store.member?.canEdit == true, type == "fixed", !country.isEmpty, let earlier = try? store.core.earlier(store.year, kind: data.kind), !earlier.isEmpty {
                            Button("Bring from an earlier year", systemImage: "clock.arrow.trianglehead.counterclockwise.rotate.90") {
                                bringing = Bring(kind: data.kind, years: earlier)
                            }
                            .tint(.white)
                        }
                        if store.member?.canEdit == true, type == "fixed", country.isEmpty {
                            Menu("Add fixed cost", systemImage: "plus") {
                                ForEach(store.homes.homes) { one in
                                    Button("\(one.flag) \(one.name)") { add(in: one.id) }
                                }
                            }
                            .tint(.white)
                        } else if store.member?.canEdit == true, type == "fixed" {
                            Button {
                                editing = Draft(entry: nil, kind: data.kind, categories: data.categories)
                            } label: { Label("Add fixed cost", systemImage: "plus") }.tint(.white)
                        }
                        if store.member?.canEdit == true, type == "invest", data.chosen == true {
                            Button("Pick from Daily", systemImage: "tray.and.arrow.down") { pickingInvest = true }.tint(.white)
                            Button("Add investment", systemImage: "plus") { addingInvest = true }.tint(.white)
                        }
                    }
                }
            }
            .onChange(of: store.adding, initial: true) { _, asked in if asked { startAdding() } }
            .sensoryFeedback(.success, trigger: store.saves)
            .sheet(item: $editing) { EntryForm(draft: $0, country: $0.country ?? home.id, type: type) }
            .sheet(isPresented: $addingInvest) {
                if let data { InvestForm(country: country, categories: data.categories) }
            }
            .sheet(isPresented: $pickingInvest, onDismiss: { Task { await loadOwnBook() } }) { InvestPick(country: country) }
            .confirmationDialog(switching == true ? "Choose investments in \(home.inName) yourself?" : "Let Daily work out investments in \(home.inName)?",
                                isPresented: Binding(get: { switching != nil }, set: { if !$0 { switching = nil } }), titleVisibility: .visible) {
                Button(switching == true ? "Choose them myself" : "Use Daily", role: switching == true ? .destructive : nil) {
                    let chosen = switching == true
                    Task {
                        do {
                            try await store.save(.ledger("invest_source", ["country": country, "chosen": chosen]))
                            if !chosen { await DailyStore.shared.refillFamily() }
                        } catch {
                            problemTitle = "Not changed"
                            problem = error.localizedDescription
                        }
                    }
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text(switching == true
                    ? "Daily stops working out investments in \(home.inName). The transactions it worked out are deleted, in every year. Any you added before come back. Then add what you invested, or pick transfers from Daily."
                    : "Daily works out investments in \(home.inName) again. Investments you added step aside.")
            }
            .task(id: "\(store.year)|\(country)|\(type)|\(data?.chosen == true)|\(store.revision)") {
                if type == "invest", data?.chosen == true { await loadOwnBook() } else { notes = [:] }
            }
            .sheet(isPresented: $filling) { BringFromDaily(country: country, year: Int(store.year) ?? Day.today.year) }
            .sheet(item: $bringing) { BringView(kind: $0.kind, years: $0.years) }
            .alert(problemTitle, isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
                Button("OK") {}
            } message: { Text(problem ?? "") }
        }
    }

    /// What the year comes to, beside the year before, on the coloured top as in Daily's Year.
    private func hero(_ data: LedgerCore.Entries) -> some View {
        let sum = total(data)
        return VStack(spacing: 4) {
            Text(Self.words[type, default: ""] + " \(store.year)").font(.callout).opacity(0.85)
            VStack(spacing: 0) {
                Text(Signed.of(type, sum.total)).font(.system(size: 46, weight: .medium, design: .serif)).monospacedDigit().amount().contentTransition(.numericText())
                    .accessibilityLabel("\(narrowed ? "Total shown" : "Total") \(sum.total)")
                if !sum.otherTotal.isEmpty { Text("≈ \(sum.otherTotal)").font(.callout).opacity(0.85).amount() }
            }
            .fixedShape(.accessibility1)
            if !narrowed, let dash = data.dash {
                FamilyYear(dash: dash, say: { (try? store.core.subtotal(store.year, country: country, amount: $0.rounded(), currency: store.currency).total) ?? "" })
            }
        }
    }
    private static let words = ["expense": "Spent in", "income": "Earned in", "invest": "Invested in", "fixed": "Fixed costs in"]

    /// Under the coloured top: how to list, then the lines on cards.
    @ViewBuilder private func list(_ data: LedgerCore.Entries) -> some View {
        if type == "invest", !country.isEmpty, store.member?.canEdit == true {
            VStack(alignment: .leading, spacing: 8) {
                Picker("Where investments come from", selection: Binding(get: { data.chosen == true }, set: { if $0 != (data.chosen == true) { switching = $0 } })) {
                    Text("From Daily").tag(false)
                    Text("Chosen by you").tag(true)
                }
                .pickerStyle(.segmented)
                Text(data.chosen == true ? "Add what you invested, or pick the transfers from Daily that were investments." : "Worked out from money moved into investment wallets in Daily.")
                    .font(.footnote).foregroundStyle(Color.soft).padding(.horizontal, 4)
            }
        }
        if !data.rows.isEmpty {
            Picker("How to list", selection: $byCategory.animation(Motion.or(.snappy))) {
                Text("By month").tag(false)
                Text("By category").tag(true)
            }
            .pickerStyle(.segmented)
            .sensoryFeedback(.selection, trigger: byCategory)
        }
        if shown(data).isEmpty {
            empty.frame(maxWidth: .infinity)
        } else if byCategory, let groups = data.groups {
            ShareStrip(parts: groups.map { .init(amount: $0.share, color: $0.tint) })
            LazyVStack(spacing: 16) { ForEach(groups) { groupCard($0, data) } }
        } else {
            // The same look as Daily: a card a month, newest first.
            LazyVStack(spacing: 16) {
                ForEach(months(shown(data))) { month in
                    VStack(alignment: .leading, spacing: 8) {
                        if !month.name.isEmpty {
                            HStack {
                                Text(month.name).font(.headline).accessibilityAddTraits(.isHeader)
                                Spacer()
                                Signed(type: type, value: (try? store.core.subtotal(store.year, country: country, amount: month.amount, currency: store.currency).total) ?? "")
                                    .font(.subheadline)
                            }
                            .padding(.horizontal, 4)
                        }
                        card {
                            ForEach(month.rows) { entry in
                                if entry.id != month.rows.first?.id { Divider().padding(.leading, 52) }
                                row(entry, data).padding(.vertical, 6)
                            }
                        }
                    }
                }
            }
        }
    }

    private func card(@ViewBuilder _ lines: () -> some View) -> some View {
        VStack(spacing: 0, content: lines).padding(.horizontal, 14).padding(.vertical, 4)
            .background(Color("CardFill"), in: .rect(cornerRadius: 20, style: .continuous))
    }

    private struct Month: Identifiable { let id, name: String; let rows: [LedgerCore.Entry]; let amount: Double }

    /// Newest month first, a whole year after its months, lines typed here in one section.
    /// One group of the By category list: its total and share, then each category, opening to its months.
    private func groupCard(_ group: LedgerCore.Group, _ data: LedgerCore.Entries) -> some View {
        let tint = Color(hex: group.tint)
        return VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Circle().fill(tint).frame(width: 12, height: 12).accessibilityHidden(true)
                    Text(group.name).font(.headline).foregroundStyle(.primary)
                    Spacer()
                    Signed(type: type, value: group.total).font(.subheadline)
                }
                GeometryReader { box in
                    Capsule().fill(tint.opacity(0.18))
                        .overlay(alignment: .leading) { Capsule().fill(tint).frame(width: max(4, box.size.width * group.share)) }
                }
                .frame(height: 6)
                .accessibilityHidden(true)
                Text("\(Int((group.share * 100).rounded()))% of the year").font(.caption).foregroundStyle(Color.primary.opacity(0.62))
            }
            .padding(.horizontal, 4).accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
            card {
                ForEach(group.cats) { cat in
                    if cat.id != group.cats.first?.id { Divider().padding(.leading, 46) }
                    if cat.rows.isEmpty, cat.typed.count == 1 {
                        // One line added in Family has nothing to open: it is changed right here.
                        changeable(cat.typed[0].id, data) { catLine(cat, group, "Added in Family") }.padding(.vertical, 8)
                    } else {
                        DisclosureGroup {
                            VStack(spacing: 0) {
                                ForEach(cat.rows + cat.typed) { month in
                                    changeable(month.id, data) { Line {
                                        Text(month.name).foregroundStyle(Color.soft)
                                        Gap()
                                        Signed(type: type, value: month.value).font(.subheadline)
                                    }
                                    .frame(minHeight: 44) }
                                }
                            }
                            .padding(.leading, 46)
                        } label: {
                            catLine(cat, group, plural(cat.rows.count + cat.typed.count, "transaction")).accessibilityElement(children: .combine)
                        }
                        .tint(tint).padding(.vertical, 8)
                    }
                }
            }
        }
    }

    private func catLine(_ cat: LedgerCore.Group.Kind, _ group: LedgerCore.Group, _ detail: String) -> some View {
        Line {
            Badge(icon: cat.symbol, color: group.tint, size: 34)
            VStack(alignment: .leading, spacing: 2) {
                Text(cat.name).foregroundStyle(Color.primary).multilineTextAlignment(.leading)
                Text(detail).font(.caption).foregroundStyle(Color.soft)
            }
            Gap()
            Signed(type: type, value: cat.total)
        }
        .frame(minHeight: 44)
    }

    /// A line of the By category list. One kept in Family opens to edit, as in the By month list and in Daily; one from Daily only shows.
    @ViewBuilder private func changeable(_ id: String, _ data: LedgerCore.Entries, @ViewBuilder _ line: () -> some View) -> some View {
        if store.member?.canEdit == true, let entry = data.rows.first(where: { $0.id == id }), entry.fromDaily != true {
            Button { edit(entry, data) } label: { line().contentShape(.rect) }
                .buttonStyle(.plain)
                .accessibilityElement(children: .combine)
                .accessibilityHint("Opens the transaction to edit")
        } else {
            line().accessibilityElement(children: .combine)
        }
    }

    /// A new line needs its own country's categories.
    private func add(in home: String) {
        guard let list = try? store.core.entries(store.year, country: home, type: type) else { return }
        editing = Draft(entry: nil, kind: list.kind, categories: list.categories, country: home)
    }

    private func edit(_ entry: LedgerCore.Entry, _ data: LedgerCore.Entries) {
        // From every country's list, a line is changed in its own country and money.
        if let home = entry.country, let list = try? store.core.entries(store.year, country: home, type: type), let own = list.rows.first(where: { $0.id == entry.id }) {
            editing = Draft(entry: own, kind: list.kind, categories: list.categories, country: home)
            return
        }
        editing = Draft(entry: entry, kind: data.kind, categories: data.categories)
    }

    private func months(_ rows: [LedgerCore.Entry]) -> [Month] {
        let rank = { (key: String) in key.isEmpty ? "0" : key.count == 4 ? key + "-00" : key }
        return Dictionary(grouping: rows, by: { $0.period ?? "" })
            .map { key, rows in
                Month(id: key, name: rows[0].periodName ?? "", rows: rows.sorted { $0.amount > $1.amount }, amount: rows.reduce(0) { $0 + $1.amount })
            }
            .sorted { rank($0.id) > rank($1.id) }
    }

    @ViewBuilder private func row(_ entry: LedgerCore.Entry, _ data: LedgerCore.Entries) -> some View {
        let canEdit = store.member?.canEdit == true
        Button {
            if entry.fromDaily == true {
                (problemTitle, problem) = ("From Daily", "This total comes from Daily. Change it there, and it is brought in again.")
                return
            }
            edit(entry, data)
        } label: {
            Line(spacing: 12) {
                Badge(icon: entry.symbol ?? "tag.fill", color: entry.color.isEmpty ? "#6B7FA8" : entry.color)
                VStack(alignment: .leading, spacing: 2) {
                    let title = entry.title ?? entry.label
                    Text(title).foregroundStyle(.primary).lineLimit(2)
                    // The second line never repeats the first.
                    let second = entry.fromDaily == true ? (entry.categoryLabel != title ? entry.categoryLabel : "From Daily")
                        : notes[entry.id].map { entry.categoryLabel != title ? "\(entry.categoryLabel) · \($0)" : $0 } ?? (entry.categoryLabel != title ? entry.categoryLabel : "")
                    if let from = entry.from { Text("\(entry.flag ?? "") \(from)").font(.footnote).foregroundStyle(Color.soft) }
                    else if !second.isEmpty { Text(second).font(.footnote).foregroundStyle(Color.soft) }
                }
                Gap()
                Signed(type: type, value: entry.value)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        // Not "disabled": that fades the figures for someone who may only read them.
        .allowsHitTesting(canEdit).accessibilityRemoveTraits(canEdit ? [] : .isButton)
        .accessibilityElement(children: .combine)
        .accessibilityHint(canEdit ? "Opens the transaction to edit" : "")
    }

    /// Your own Daily, to show which picked lines changed there since.
    @State private var refreshedFor = ""

    private func loadOwnBook() async {
        guard let data = try? await Server.call("api/daily", query: ["today": Day.today.description]),
              let all = try? JSONSerialization.jsonObject(with: data) as? [String: Any], let book = all["book"] as? [String: Any],
              let json = try? SafeJSON.data(book) else { return }
        let text = String(decoding: json, as: UTF8.self)
        ownBook = text
        // Loading Daily can bring Family up to date on the server; take that version now, so a change made next is made on it.
        // Once per screen: the refresh starts this load again, and it must not keep going round.
        let key = "\(store.year)|\(country)"
        if all["barakah"] as? Bool == true, refreshedFor != key { refreshedFor = key; await store.refresh() }
        notes = (try? store.core.investNotes(store.year, country: country, book: text)) ?? [:]
    }

    private var empty: some View {
        Group {
            if search.isEmpty, !category.isEmpty {
                EmptyState("Nothing in this category", systemImage: "line.3.horizontal.decrease", description: Text("Clear the filter to see every transaction."))
            } else if search.isEmpty {
                EmptyState("Nothing here yet", systemImage: "tray", description: Text(
                    type == "invest" && data?.chosen == true ? (store.member?.canEdit == true ? "Add what you invested in \(store.year), or pick it from Daily." : "No investments for \(store.year).")
                        : type != "fixed" ? "These come from Daily by themselves. Anything added in Daily for \(store.year) appears here."
                        : store.member?.canEdit == true ? "Tap + to add the first fixed cost for \(store.year)." : "No fixed costs for \(store.year)."
                ))
            } else {
                ContentUnavailableView.search(text: search)
            }
        }
        .padding(.top, 12)
        .allowsHitTesting(false)
    }

    /// Reads the choice again, because it was made a moment ago outside this screen.
    private func startAdding() {
        store.adding = false
        let chosen = store.homes.home(UserDefaults.standard.string(forKey: "country") ?? "").id
        let type = UserDefaults.standard.string(forKey: "entryType") ?? "expense"
        guard store.member?.canEdit == true, let list = try? store.core.entries(store.year, country: chosen, type: type) else { return }
        editing = Draft(entry: nil, kind: list.kind, categories: list.categories)
    }
}

/// This year beside the one before, as in Daily's Year.
private struct FamilyYear: View {
    let dash: LedgerCore.Dash
    let say: (Double) -> String

    var body: some View {
        let both = !dash.totalBefore.isEmpty
        VStack(spacing: 14) {
            Text(dash.compare).font(.callout).multilineTextAlignment(.center)
            if dash.monthly {
                let sum = DailySums.Year(months: dash.months, before: dash.before)
                YearChart(sum: sum, year: dash.year, say: say)
                YearFacts(sum: sum, unfinished: dash.unfinished, say: say)
                if !dash.loose.isEmpty { Text(dash.loose).font(.footnote).opacity(0.85).multilineTextAlignment(.center) }
            } else {
                let top = max(1, dash.parts.map { max($0.now, $0.before) }.max() ?? 1)
                VStack(spacing: 14) { ForEach(dash.parts.indices, id: \.self) { pair(dash.parts[$0], top, both) } }
                HStack(spacing: 16) {
                    YearKey(name: String(dash.year), shade: YearChart.now)
                    if both { YearKey(name: String(dash.year - 1), shade: YearChart.then) }
                }
                .font(.footnote).accessibilityHidden(true)
                if both {
                    HStack(spacing: 8) {
                        YearTile(icon: "calendar", color: Theme.gold, title: String(dash.year), value: dash.total, said: String(dash.year))
                        YearTile(icon: "calendar", color: Theme.violet, title: String(dash.year - 1), value: dash.totalBefore, said: String(dash.year - 1))
                        YearTile(icon: dash.gap < 0 ? "arrow.down" : dash.gap > 0 ? "arrow.up" : "equal", color: Theme.mint, title: "Change", value: dash.change, said: "Change")
                    }
                    .fixedShape(.xxLarge)
                }
            }
        }
    }

    /// One line, such as Rent: this year's bar over last year's.
    private func pair(_ part: LedgerCore.Dash.Part, _ top: Double, _ both: Bool) -> some View {
        VStack(alignment: .leading, spacing: 5) {
            Line {
                Text(part.name).fontWeight(.semibold)
                Gap()
                Text(part.nowText).fontWeight(.semibold).monospacedDigit().amount()
            }
            bar(part.now / top, YearChart.now)
            if both {
                bar(part.before / top, YearChart.then)
                Text("\(part.beforeText) in \(String(dash.year - 1))").font(.footnote).monospacedDigit().opacity(0.85)
            }
        }
        .font(.subheadline).accessibilityElement(children: .combine)
    }

    private func bar(_ share: Double, _ shade: LinearGradient) -> some View {
        GeometryReader { box in Capsule().fill(shade).frame(width: share <= 0 ? 0 : max(5, box.size.width * share)) }.frame(height: 9).accessibilityHidden(true)
    }
}

/// Money that came in is green with a plus, money that was spent red with a minus. Anything else is plain.
struct Signed: View {
    let type: String
    let value: String

    static func of(_ type: String, _ value: String) -> String {
        value.hasPrefix("-") || !value.contains(where: { "123456789".contains($0) }) ? value : (type == "income" ? "+" : type == "expense" ? "−" : "") + value
    }
    static func color(_ type: String) -> Color { type == "income" ? Color("Good") : type == "expense" ? Color("Minus") : .primary }

    var body: some View {
        Text(Self.of(type, value)).fontWeight(.semibold).monospacedDigit().amount().foregroundStyle(Self.color(type))
    }
}

/// The amount first, then what it was for.
struct EntryForm: View {
    let draft: TransactionsView.Draft
    @State private var country: String
    /// Which list a new entry goes in. One being edited stays where it is.
    @State private var type: String
    @State private var picking = false
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @State private var label: String
    @State private var typed: String
    @State private var category: String
    @State private var problem: String?
    @State private var confirmDelete = false
    @FocusState private var onAmount: Bool
    @FocusState private var onLabel: Bool

    init(draft: TransactionsView.Draft, country: String, type: String) {
        self.draft = draft
        _country = State(initialValue: country)
        _type = State(initialValue: type)
        _label = State(initialValue: draft.entry?.label ?? "")
        _typed = State(initialValue: draft.entry.map {
            Typed.text($0.amount)
        } ?? "")
        let known = draft.categories.contains { $0.id == draft.entry?.category }
        _category = State(initialValue: known ? draft.entry!.category : Self.usual(draft.kind, draft.categories))
    }

    private static func usual(_ kind: String, _ categories: [LedgerCore.Category]) -> String {
        (kind.contains("fixed") ? ["fixed", "other"] : ["other", "income"]).first { id in categories.contains { $0.id == id } } ?? categories.first?.id ?? ""
    }

    private var home: LedgerCore.Homes.Home { store.homes.home(country) }
    private var amount: Double? { Typed.value(typed) }
    private var list: LedgerCore.Entries? { draft.entry == nil ? try? store.core.entries(store.year, country: country, type: type) : nil }
    private var kind: String { list?.kind ?? draft.kind }
    private var categories: [LedgerCore.Category] { list?.categories ?? draft.categories }

    private static let point = Locale.current.decimalSeparator ?? "."

    /// Digits, one decimal point and two decimals. Nothing else can be typed or
    /// pasted, so what is on screen is exactly what is saved.
    static func clean(_ text: String) -> String {
        var whole = "", cents: String?
        for character in text {
            if let digit = character.wholeNumberValue, character.isNumber {
                if cents == nil { if whole.count < 12 { whole += "\(digit)" } } else if cents!.count < 2 { cents! += "\(digit)" }
            } else if String(character) == point, cents == nil {
                cents = ""
            }
        }
        return cents.map { (whole.isEmpty ? "0" : whole) + point + $0 } ?? whole
    }

    static func amount(_ text: String) -> Double? { Double(text.replacingOccurrences(of: point, with: ".")) }

    /// An investment without words is called by its type, so only its amount is needed.
    private var ready: Bool { (kind.contains("invest") || !label.trimmingCharacters(in: .whitespaces).isEmpty) && (amount ?? 0) > 0 }
    private var words: String {
        let typed = label.trimmingCharacters(in: .whitespaces)
        return typed.isEmpty ? (categories.first { $0.id == category }?.label ?? "Investment") : typed
    }
    private var noun: String {
        if kind.contains("income") { return "income" }
        if kind.contains("invest") { return "investment" }
        return kind.contains("fixed") ? "fixed cost" : "expense"
    }

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        VStack(spacing: 16) {
                            if draft.entry == nil {
                                Picker("Type", selection: $type) {
                                    ForEach([("expense", "Expense"), ("income", "Income"), ("invest", "Invest"), ("fixed", "Fixed")], id: \.0) { Text($0.1).tag($0.0) }
                                }
                                .pickerStyle(.segmented)
                            }
                            AmountField(label: "Amount", currency: home.money, typed: $typed, big: true, focused: $onAmount)
                                .font(.system(size: typed.count < 8 ? 54 : typed.count < 12 ? 40 : typed.count < 18 ? 28 : 18, weight: .medium, design: .serif))
                                .fixedShape(.large).frame(maxWidth: .infinity, minHeight: 64).contentShape(.rect).onTapGesture { onAmount = true }
                        }
                        .padding(.vertical, 6)
                    }
                    if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                    Section {
                        TextField(kind.contains("invest") ? "What was it for? (optional)" : "What was it for?", text: $label).focused($onLabel).submitLabel(.done).accessibilityLabel("Description")
                        Button { (onAmount, onLabel) = (false, false); picking = true } label: {
                            Line {
                                Text(kind.contains("invest") ? "Type" : "Category")
                                Gap()
                                let chosen = categories.first { $0.id == category }
                                if let chosen { Badge(icon: chosen.symbol ?? "tag.fill", color: chosen.color ?? "#4A7FB5", size: 26) }
                                Text(chosen?.label ?? "Choose").foregroundStyle(Color.soft)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
                        }
                        .foregroundStyle(.primary)
                        if draft.entry == nil, store.homes.homes.count > 1 {
                            Picker("Country", selection: $country) { ForEach(store.homes.homes) { Text("\($0.flag) \($0.name)").tag($0.id) } }
                        }
                    } footer: { Quiet { Text("Goes in \(store.year), for the whole household.") } }
                    if let entry = draft.entry, entry.fromDaily != true {
                        Section {
                            // The last thing in the form, as in Daily.
                            Button("Delete", role: .destructive) { confirmDelete = true }
                        }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .disabled(store.saving)
            .scrollDismissesKeyboard(.interactively)
            .scrollContentBackground(.hidden)
            .background(Color("Page"))
            .navigationTitle("\(draft.entry == nil ? "Add" : "Edit") \(home.name) \(noun)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if store.saving { ProgressView() } else { Button("Save", action: save).fontWeight(.semibold).disabled(!ready) }
                }
                if onAmount { SumKeys(typed: $typed, currency: home.money) { onAmount = false } }
            }
            .interactiveDismissDisabled(store.saving)
            .onAppear { if draft.entry == nil { onAmount = true } }
            .onChange(of: kind) { _, kind in if !categories.contains(where: { $0.id == category }) || draft.entry == nil { category = Self.usual(kind, categories) } }
            .sheet(isPresented: $picking) { LedgerCategories(categories: categories, chosen: $category, title: kind.contains("invest") ? "Type" : "Category") }
            .alert("Delete \(draft.entry?.label ?? "this transaction")?", isPresented: $confirmDelete) {
                Button("Delete", role: .destructive) { remove() }
                Button("Cancel", role: .cancel) {}
            } message: { Text("It is deleted for the whole household.") }
        }
    }

    private func remove() {
        guard let entry = draft.entry else { return }
        problem = nil
        Task {
            do {
                try await store.save(.delete(id: entry.id, kind: draft.kind))
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                dismiss()
            } catch {
                problem = error.localizedDescription
            }
        }
    }

    private func save() {
        // Finishes typing first, so the last digits count.
        (onAmount, onLabel) = (false, false)
        let kind = kind
        problem = nil
        Task {
            await Task.yield()
            guard ready, let amount else { return }
            let change: LedgerStore.Change = draft.entry.map {
                .edit(id: $0.id, kind: kind, label: words, amount: amount, category: category)
            } ?? .add(kind: kind, label: words, amount: amount, category: category)
            do {
                try await store.save(change)
                if draft.entry == nil {
                    // The list then shows what was just added.
                    if UserDefaults.standard.string(forKey: "country") != "" { UserDefaults.standard.set(country, forKey: "country") }
                    UserDefaults.standard.set(type, forKey: "entryType")
                }
                dismiss()
            } catch {
                problem = error.localizedDescription
            }
        }
    }
}

private struct LedgerCategories: View {
    let categories: [LedgerCore.Category]
    @Binding var chosen: String
    var title = "Category"
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""

    var body: some View {
        NavigationStack {
            List(categories.filter { search.isEmpty || $0.label.localizedStandardContains(search) }) { item in
                Button { chosen = item.id; dismiss() } label: {
                    HStack(spacing: 12) {
                        Badge(icon: item.symbol ?? "tag.fill", color: item.color ?? "#6B7FA8").accessibilityHidden(true)
                        Text(item.label)
                        Spacer()
                        if item.id == chosen { Image(systemName: "checkmark").foregroundStyle(Color.brand) }
                    }
                    .contentShape(.rect)
                }
                .foregroundStyle(.primary).accessibilityAddTraits(item.id == chosen ? .isSelected : [])
                .listRowBackground(Color("CardFill"))
            }
            .page(title)
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: title == "Category" ? "Search categories" : "Search types")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

/// An investment typed in Family, for a home that chooses its own: its month, and every month after if it repeats.
struct InvestForm: View {
    let country: String
    let categories: [LedgerCore.Category]
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @State private var label = ""
    @State private var typed = ""
    @State private var category = "stocks"
    @State private var month = 1
    @State private var repeats = false
    @State private var picking = false
    @State private var problem: String?
    @FocusState private var onAmount: Bool

    private static let monthNames = Calendar.current.monthSymbols
    /// No NPS or PPF in the USA, no 401(k) or IRA in India, and insurance is not an investment.
    private static let notIn = ["US": ["nps", "ppf", "pf", "hdfc-sanchay-plus"], "IN": ["401k", "ira", "roth-ira", "hsa", "529-plan"]]
    private static let notInvesting = ["term-insurance", "health-insurance", "critical-illness"]
    private var types: [LedgerCore.Category] {
        let skip = Set((Self.notIn[country] ?? []) + Self.notInvesting)
        return categories.filter { !skip.contains($0.id) }
    }
    private var home: LedgerCore.Homes.Home { store.homes.home(country) }
    private var yearNo: Int { Int(store.year) ?? Day.today.year }
    /// The last month it can go in: this month in this year, December in a year gone by.
    private var last: Int { yearNo == Day.today.year ? Day.today.month : yearNo < Day.today.year ? 12 : 1 }
    /// What was typed, sums like "100+50" worked out.
    private var amount: Double? { Typed.value(typed, home.money) }
    private var chosen: LedgerCore.Category? { types.first { $0.id == category } }

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        VStack(spacing: 16) {
                            AmountField(label: "Amount", currency: home.money, typed: $typed, big: true, focused: $onAmount)
                                .font(.system(size: typed.count < 8 ? 54 : typed.count < 12 ? 40 : 28, weight: .medium, design: .serif))
                                .fixedShape(.large).frame(maxWidth: .infinity, minHeight: 64).contentShape(.rect).onTapGesture { onAmount = true }
                        }
                        .padding(.vertical, 6)
                    }
                    Section {
                        Button { onAmount = false; picking = true } label: {
                            Line {
                                Text("Type")
                                Gap()
                                if let chosen { Badge(icon: chosen.symbol ?? "chart.line.uptrend.xyaxis", color: chosen.color ?? "#4A7FB5", size: 26) }
                                Text(chosen?.label ?? "Choose").foregroundStyle(Color.soft)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
                        }
                        .foregroundStyle(.primary)
                        TextField("What was it? (optional)", text: $label).textInputAutocapitalization(.sentences)
                    }
                    Section {
                        Picker("Month", selection: $month) { ForEach(1...12, id: \.self) { Text("\(Self.monthNames[$0 - 1]) \(store.year)").tag($0) } }
                        Toggle("Every month to \(Self.monthNames[last - 1])", isOn: $repeats).disabled(month > last).tint(Color.brand)
                    } footer: { Quiet {
                        Text(repeats && month <= last ? "Adds \(plural(last - month + 1, "transaction")), one a month." : "Counts in \(home.inName)'s totals for \(store.year).")
                    } }
                }
                .listRowBackground(Color("CardFill"))
            }
            .scrollContentBackground(.hidden)
            .background(Color("Page"))
            .scrollDismissesKeyboard(.interactively)
            .navigationTitle("Add investment")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if store.saving { ProgressView() } else {
                        Button("Add") { save() }.fontWeight(.semibold).disabled((amount ?? 0) <= 0)
                    }
                }
                if onAmount { SumKeys(typed: $typed, currency: home.money) { onAmount = false } }
            }
            .interactiveDismissDisabled(store.saving)
            .sheet(isPresented: $picking) { LedgerCategories(categories: types, chosen: $category, title: "Type") }
            .alert("Not added", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) { Button("OK") {} } message: { Text(problem ?? "") }
            .onAppear {
                month = min(yearNo == Day.today.year ? Day.today.month : 1, 12)
                if !types.contains(where: { $0.id == category }) { category = types.first?.id ?? "other" }
                onAmount = true
            }
        }
    }

    private func save() {
        onAmount = false
        let words = label.trimmingCharacters(in: .whitespaces)
        let payload: [String: Any] = ["country": country, "label": words.isEmpty ? (chosen?.label ?? "Investment") : words, "amount": amount ?? 0,
                                      "category": category, "month": month, "repeat": repeats && month <= last, "today": Day.today.description]
        Task {
            do {
                try await store.save(.ledger("invest_add", payload))
                UINotificationFeedbackGenerator().notificationOccurred(.success)
                dismiss()
            } catch { problem = error.localizedDescription }
        }
    }
}

/// Transfers from your Daily into investment wallets this year: tick the ones that were investments.
struct InvestPick: View {
    let country: String
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @State private var book: [String: Any]?
    @State private var offer: [LedgerCore.Offer] = []
    @State private var ticked: Set<String> = []
    @State private var loading = true
    @State private var problem: String?

    private var home: LedgerCore.Homes.Home { store.homes.home(country) }

    var body: some View {
        NavigationStack {
            List {
                if !offer.isEmpty {
                    Section {
                        ForEach(offer) { one in
                            Button {
                                guard !one.added else { return }
                                if ticked.contains(one.id) { ticked.remove(one.id) } else { ticked.insert(one.id) }
                            } label: {
                                Line(spacing: 12) {
                                    Image(systemName: one.added || ticked.contains(one.id) ? "checkmark.circle.fill" : "circle")
                                        .font(.title3).foregroundStyle(one.added ? Color.soft : Color.accentColor)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(one.to).foregroundStyle(.primary)
                                        Text("\(one.dateName) · from \(one.from)\(one.added ? " · added" : "")").font(.footnote).foregroundStyle(Color.soft)
                                    }
                                    Gap()
                                    Text(one.value).fontWeight(.semibold).monospacedDigit().foregroundStyle(.primary).amount()
                                }
                                .contentShape(.rect)
                            }
                            .buttonStyle(.plain)
                            .opacity(one.added ? 0.6 : 1)
                            .accessibilityAddTraits(ticked.contains(one.id) || one.added ? .isSelected : [])
                            .listRowBackground(Color("CardFill"))
                        }
                    } footer: { Quiet {
                        Text("Money moved in \(store.year) into your investment, retirement and children wallets in \(home.inName). Tick only what was invested, not cash left waiting. You can change an amount after.")
                    } }
                }
            }
            .overlay {
                if loading { ProgressView() } else if offer.isEmpty {
                    EmptyState("Nothing to pick", systemImage: "tray", description: Text("Your Daily has no money moved into investment wallets in \(home.inName) in \(store.year)."))
                }
            }
            .scrollContentBackground(.hidden)
            .background(Color("Page"))
            .sensoryFeedback(.selection, trigger: ticked)
            .navigationTitle("Pick from Daily")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Add \(ticked.count)") { save() }.disabled(ticked.isEmpty || store.saving) }
            }
            .sensoryFeedback(.selection, trigger: ticked)
            .alert("Not added", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) { Button("OK") {} } message: { Text(problem ?? "") }
            .task { await load() }
        }
    }

    private func load() async {
        defer { loading = false }
        do {
            let data = try await Server.call("api/daily", query: ["today": Day.today.description])
            guard let all = try JSONSerialization.jsonObject(with: data) as? [String: Any], let own = all["book"] as? [String: Any] else { return }
            book = own
            let json = String(decoding: try SafeJSON.data(own), as: UTF8.self)
            offer = try store.core.investOffer(store.year, country: country, book: json, today: Day.today.description)
        } catch { problem = "Your Daily could not be loaded. Try again." }
    }

    private func save() {
        guard let book else { return }
        let payload: [String: Any] = ["country": country, "ids": Array(ticked), "book": book, "today": Day.today.description]
        Task {
            do {
                try await store.save(.ledger("invest_pick", payload))
                dismiss()
            } catch { problem = error.localizedDescription }
        }
    }
}
