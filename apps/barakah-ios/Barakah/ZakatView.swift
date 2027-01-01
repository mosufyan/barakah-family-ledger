import SwiftUI

/// What is owed, inside a moon whose lit edge is the share to give.
struct ZakatView: View {
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @AppStorage("currency") private var currency = "USD"
    @State private var editing: LedgerCore.Asset?
    @State private var removing: LedgerCore.Asset?
    @State private var problem: String?
    @State private var choosing = false
    @State private var picked: LedgerCore.Asset?
    @State private var pricing = false
    @State private var asked: Set<String> = []

    /// Kept between redraws, as on the Family dashboard.
    private final class Memo { var key = ""; var value: LedgerCore.Zakat? }
    @State private var memo = Memo()

    private var data: LedgerCore.Zakat? {
        guard store.revision > 0, !store.year.isEmpty else { return nil }
        let money = store.homes.currency(currency), key = "\(store.year)|\(money)|\(store.revision)"
        if memo.key == key { return memo.value }
        (memo.key, memo.value) = (key, try? store.core.zakat(store.year, currency: money))
        return memo.value
    }
    private var canEdit: Bool { store.member?.canEdit == true }
    /// Another value of the same kind stays, so deleting this one brings nothing back.
    private func hasTwin(_ asset: LedgerCore.Asset) -> Bool { data?.assets.contains { $0.manual && $0.category == asset.category && $0.saved != asset.saved } == true }
    /// A new year keeps the choice of nisab but not last year's price. Looked up once for each year while the app is open.
    private func askPrice(_ data: LedgerCore.Zakat) {
        guard canEdit, !data.rules.nisab.isEmpty, data.nisab.isEmpty, !pricing, !store.saving,
              let year = Int(store.year), year >= Calendar(identifier: .gregorian).component(.year, from: Date()),
              asked.insert("\(store.year) \(data.rules.nisab)").inserted else { return }
        price(data.rules)
    }

    var body: some View {
        ScrollView {
            if let data {
                VStack(spacing: 16) {
                    VStack(spacing: 12) {
                        moon(data)
                        // The year, changed with arrows as in Daily and Year.
                        YearStepper()
                    }
                    .hero(Theme.zakat)
                    VStack(spacing: 16) {
                        owned(data)
                        owing(data)
                        rules(data)
                        if !data.years.isEmpty { years(data) }
                    }
                    .padding(.horizontal, 16).frame(maxWidth: 720)
                }
                .padding(.bottom, 24)
                .task(id: data.next) { await remind(data) }
                .task(id: "\(store.year) \(data.rules.nisab) \(data.nisab.isEmpty)") { askPrice(data) }
            }
        }
        .background(Color("Page"))
        .refreshable { await store.refresh() }
        .offersGuide("zakat")
        .navigationTitle("Zakat")
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) { CurrencyButton().tint(.white) }
        }
        .sensoryFeedback(.success, trigger: store.saves)
        .sheet(item: $editing) { AssetForm(asset: $0, karats: data?.karats ?? []) { removing = $0 } }
        .sheet(isPresented: $choosing, onDismiss: { editing = picked; picked = nil }) {
            if let data { AssetPicker(assets: data.assets.filter { !$0.manual && $0.amount == 0 }, groups: data.groups) { picked = $0; choosing = false } }
        }
        .alert(
            "Delete your \(removing?.label.lowercased() ?? "") value?",
            isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }),
            presenting: removing
        ) { asset in
            Button("Delete", role: .destructive) {
                save(.ledger("zakat_asset_delete", ["id": asset.saved, "category": asset.category]))
            }
            Button("Cancel", role: .cancel) {}
        } message: { asset in
            Text(asset.metal || asset.fills != true || hasTwin(asset) ? "It will no longer count towards zakat in \(store.year)." : "The app will work it out from earlier years again.")
        }
        .alert("Not saved", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
            Button("OK") {}
        } message: { Text(problem ?? "") }
    }

    private func moon(_ data: LedgerCore.Zakat) -> some View {
        VStack(spacing: 14) {
            ZStack {
                Moon(lit: !data.owesNothing)
                VStack(spacing: 4) {
                    Text(data.owesNothing ? "Nothing due yet" : data.paid.isEmpty ? "To give for \(store.year)" : "Left to give for \(store.year)").font(.callout).foregroundStyle(.white.opacity(0.8))
                    Text(data.paid.isEmpty ? data.due : data.left)
                        .font(.system(size: 44, weight: .medium, design: .serif))
                        .contentTransition(.numericText())
                        .lineLimit(1).minimumScaleFactor(0.5)
                    dueDate(data)
                }
                .multilineTextAlignment(.center)
                // The moon keeps its size; the same figures follow in the list.
                .fixedShape(.accessibility1)
                .padding(.horizontal, 52)
            }
            .frame(maxWidth: 350)
            .aspectRatio(1, contentMode: .fit)
            if !data.paid.isEmpty {
                Text("\(data.due) due, \(data.paid) given so far.").font(.subheadline.weight(.semibold)).foregroundStyle(.white)
                    .multilineTextAlignment(.center).fixedShape(.accessibility3)
            }
            Text(words(data))
                .font(.subheadline).foregroundStyle(.white.opacity(0.8)).multilineTextAlignment(.center)
                .fixedShape(.accessibility3)
                .frame(maxWidth: 320)
                .padding(.bottom, 8)
        }
        .frame(maxWidth: .infinity)
        .animation(Motion.or(.snappy), value: data.due)
        .animation(Motion.or(.snappy), value: data.left)
        .accessibilityElement(children: .combine)
    }

    private func words(_ data: LedgerCore.Zakat) -> String {
        if data.belowNisab { return "\(data.total) is below the least amount of \(data.nisab), so no zakat is due on it.\(data.hasLand ? " \(data.due) is due on crops and finds." : "")" }
        if data.owesNothing { return "Add what you own and the edge of the moon lights up with the part to give." }
        if data.hasLand { return "\(data.rules.solar ? "2.577%" : "2.5%") of \(data.total), and the larger share due on crops and finds." }
        return data.rules.solar ? "2.577% of \(data.total), for a solar year." : "The lit edge is one part in forty of \(data.total)."
    }

    /// January to December in the phone's language. A calendar made by name has no language of its own, and then says M01.
    private static let usualMonths: [String] = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.locale = .current
        return calendar.standaloneMonthSymbols
    }()

    @ViewBuilder private func dueDate(_ data: LedgerCore.Zakat) -> some View {
        let reminders = Reminders.saved()
        if let next = data.next, let day = Day(next.on)?.local {
            Text("\(next.islamic.isEmpty ? "" : next.islamic + ", ")\(day.formatted(.dateTime.month(.wide).day())), \(next.days == 0 ? "today" : next.days == 1 ? "tomorrow" : "in \(next.days) days")")
                .font(.subheadline.weight(.medium)).foregroundStyle(Color(hex: "#FFDC86"))
        } else if reminders.zakat, let next = reminders.nextZakat {
            let days = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: Date()), to: Calendar.current.startOfDay(for: next)).day ?? 0
            Text("\(next.formatted(.dateTime.month(.wide).day())), \(days == 0 ? "today" : days == 1 ? "tomorrow" : "in \(days) days")")
                .font(.subheadline.weight(.medium)).foregroundStyle(Color(hex: "#FFDC86"))
        } else {
            Text("Set your zakat date under Your rules").font(.subheadline.weight(.medium)).foregroundStyle(Color(hex: "#FFDC86"))
                .font(.subheadline.weight(.medium)).buttonStyle(.plain).foregroundStyle(Color(hex: "#FFDC86"))
        }
    }

    private func rows(_ assets: [LedgerCore.Asset]) -> some View {
        ForEach(assets) { asset in
            Button { editing = asset } label: { AssetRow(asset: asset) }
                .buttonStyle(.plain)
                // Not "disabled": that fades the figures for someone who may only read them.
                .allowsHitTesting(canEdit).accessibilityRemoveTraits(canEdit ? [] : .isButton)
        }
    }

    private func owned(_ data: LedgerCore.Zakat) -> some View {
        let counted = data.assets.filter { !$0.owed && ($0.manual || $0.amount != 0) }
        return Panel(title: "What counts") {
            ForEach(data.groups) { group in
                let here = counted.filter { $0.group == group.id }
                if !here.isEmpty {
                    Text(group.label).font(.subheadline.weight(.semibold)).foregroundStyle(Color.soft).accessibilityAddTraits(.isHeader)
                    rows(here)
                }
            }
            // The household's own categories belong to no group.
            rows(counted.filter { asset in !data.groups.contains { $0.id == asset.group } })
            if canEdit {
                Button { choosing = true } label: {
                    Label("Add something you own or owe", systemImage: "plus.circle.fill").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                }
            }
        }
    }

    @ViewBuilder private func owing(_ data: LedgerCore.Zakat) -> some View {
        let debts = data.assets.filter { $0.owed && $0.manual }
        if !debts.isEmpty {
            Panel(title: "What you owe") {
                rows(debts)
                Divider()
                sum("What counts", data.own)
                sum("Taken off", data.debts.isEmpty ? "0" : "\u{2212}" + data.debts)
                sum("Left to give from", data.total, strong: true)
            }
        }
    }

    private func sum(_ name: String, _ value: String, strong: Bool = false) -> some View {
        Line { Text(name); Gap(); Text(value).monospacedDigit().amount() }.fontWeight(strong ? .semibold : .regular).accessibilityElement(children: .combine)
    }

    private func rules(_ data: LedgerCore.Zakat) -> some View {
        let rules = data.rules
        return Panel(title: "Your rules") {
            Text("Scholars differ on these. Choose what yours teaches, and every figure here follows.").font(.footnote).foregroundStyle(Color.soft)
            choice("Least amount (nisab)", nisabNote(data), Binding(get: { rules.nisab }, set: { next in
                var new = rules
                new.nisab = next
                new.pricePerGram = 0
                next.isEmpty ? set(new) : price(new)
            })) {
                let grams = data.standards.first { $0.id == rules.standard } ?? data.standards.first
                Text("Not checked").tag("")
                Text("\((grams?.silver ?? 612.36).formatted()) g of silver").tag("silver")
                Text("\((grams?.gold ?? 87.48).formatted()) g of gold").tag("gold")
            }
            choice("Weights for the nisab", "The Hanafi school weighs the old coins a little heavier.", Binding(get: { rules.standard }, set: { var new = rules; new.standard = $0; set(new) })) {
                ForEach(data.standards) { Text($0.id == "hanafi" ? "Hanafi" : "Rounded").tag($0.id) }
            }
            .accessibilityHint(data.standards.map(\.label).joined(separator: ". "))
            if !rules.nisab.isEmpty, canEdit {
                Button { price(rules) } label: { Label(pricing ? "Looking up" : "Look up today's price", systemImage: "arrow.clockwise").frame(minHeight: 44) }.disabled(pricing || store.saving)
            }
            Divider()
            choice("Shares kept for years", "Only the part the companies hold in cash and stock counts. About a quarter is a common estimate.", Binding(get: { rules.longTerm }, set: { var new = rules; new.longTerm = $0; set(new) })) {
                ForEach(Array(Set([100, 50, 30, 25, rules.longTerm])).sorted(by: >), id: \.self) { Text($0 == 100 ? "All of it" : "\($0.formatted())%").tag($0) }
            }
            Divider()
            choice("Your zakat year", "A solar year is 11 days longer, so its share is a little larger.", Binding(get: { rules.solar }, set: { var new = rules; new.solar = $0; set(new) })) {
                Text("Lunar, 2.5%").tag(false); Text("Solar, 2.577%").tag(true)
            }
            Divider()
            zakatDay(data)
        }
    }

    /// The day each year everything is added up, kept with the household so every phone and the website agree.
    @ViewBuilder private func zakatDay(_ data: LedgerCore.Zakat) -> some View {
        let rules = data.rules
        let due = rules.due
        let months = due?.calendar == "islamic" ? data.islamicMonths : Self.usualMonths
        choice("Your zakat date", data.next == nil ? "An Islamic date comes about 11 days earlier each year." : "Next: \(nextWords(data))", Binding(get: { due?.calendar ?? "" }, set: { calendar in
            var new = rules
            new.due = calendar.isEmpty ? nil : .init(calendar: calendar, month: due?.calendar == calendar ? due!.month : calendar == "islamic" ? 9 : 1, day: due?.calendar == calendar ? due!.day : 1)
            set(new)
        })) {
            Text("Not set").tag(""); Text("Islamic calendar").tag("islamic"); Text("Usual calendar").tag("gregorian")
        }
        if let due {
            Line {
                Picker("Month", selection: Binding(get: { due.month }, set: { var new = rules; new.due?.month = $0; new.due?.day = min(due.day, days(due.calendar, $0)); set(new) })) {
                    ForEach(Array(months.enumerated()), id: \.offset) { Text($0.element).tag($0.offset + 1) }
                }
                Gap()
                Picker("Day", selection: Binding(get: { due.day }, set: { var new = rules; new.due?.day = $0; set(new) })) {
                    ForEach(1...days(due.calendar, due.month), id: \.self) { Text("\($0)").tag($0) }
                }
            }
            .disabled(!canEdit || store.saving)
        }
    }

    private func days(_ calendar: String, _ month: Int) -> Int { calendar == "islamic" ? 30 : [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][max(0, min(11, month - 1))] }

    private func nextWords(_ data: LedgerCore.Zakat) -> String {
        guard let next = data.next, let day = Day(next.on)?.local else { return "" }
        return "\(next.islamic.isEmpty ? "" : next.islamic + ", ")\(day.formatted(date: .long, time: .omitted))."
    }

    /// This phone's zakat reminder follows the household's date.
    private func remind(_ data: LedgerCore.Zakat) async {
        var reminders = Reminders.saved()
        guard reminders.zakat, let due = data.rules.due, let next = data.next,
              let day = Day(next.on)?.local else { return }
        let islamic = due.calendar == "islamic"
        if reminders.zakatIslamicYear == islamic, reminders.nextZakat.map({ Calendar.current.isDate($0, inSameDayAs: day) }) == true { return }
        reminders.zakatDate = day
        reminders.zakatIslamicYear = islamic
        _ = await reminders.apply()
    }

    private func nisabNote(_ data: LedgerCore.Zakat) -> String {
        if data.rules.nisab.isEmpty { return "When it is checked, no zakat is due on wealth below it." }
        if data.nisab.isEmpty { return "Look up the price to check it." }
        let day = Day(data.rules.pricedOn)?.local.formatted(date: .abbreviated, time: .omitted) ?? data.rules.pricedOn
        return "\(data.nisab) with the price of \(day)."
    }

    private func choice<Value: Hashable>(_ name: String, _ note: String, _ value: Binding<Value>, @ViewBuilder _ options: () -> some View) -> some View {
        // A long choice, such as 612.36 g of silver, goes on a line of its own when it does not fit beside
        // the name, and is never squeezed onto two lines over the note below.
        let picker = Picker(name, selection: value, content: options).labelsHidden().disabled(!canEdit || store.saving || pricing)
        return VStack(alignment: .leading, spacing: 2) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 8) {
                    Text(name).lineLimit(1).fixedSize()
                    Spacer(minLength: 8)
                    picker.fixedSize()
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text(name).fixedSize(horizontal: false, vertical: true)
                    picker.fixedSize()
                }
            }
            Text(note).font(.footnote).foregroundStyle(Color.soft).fixedSize(horizontal: false, vertical: true)
        }
    }

    private func set(_ rules: LedgerCore.Zakat.Rules) { save(.ledger("zakat_rules", rules.payload)) }

    /// Stores the price with the rule, so everyone in the household sees the same least amount.
    private func price(_ rules: LedgerCore.Zakat.Rules) {
        pricing = true
        // The year may be changed while the price is on its way.
        let year = store.year
        Task {
            defer { pricing = false }
            var new = rules
            do {
                new.pricePerGram = try await MetalPrice.perGram(rules.nisab, currency: "USD")
            } catch { return problem = "Could not look up today's price. Check your connection and try again." }
            new.pricedOn = Day.today.description
            do { try await store.save(.ledger("zakat_rules", new.payload), year: year) } catch { problem = error.localizedDescription }
        }
    }

    private func years(_ data: LedgerCore.Zakat) -> some View {
        Panel {
            HStack {
                Text("Earlier years to count").font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader)
                Spacer()
                if canEdit {
                    let ids = data.years.map(\.id).sorted()
                    Menu {
                        Button("All") { count(ids) }
                        Button("Last 2") { count(Array(ids.suffix(2))) }
                        if ids.count > 1 { Button("All but the last one") { count(Array(ids.dropLast())) } }
                        Button("None") { count([]) }
                    } label: { Text("Choose").frame(minWidth: 44, minHeight: 44).contentShape(.rect) }
                    .disabled(store.saving)
                }
            }
            ForEach(data.years) { year in
                Toggle(year.id, isOn: Binding(
                    get: { year.counted },
                    set: { on in count(data.years.filter { $0.id == year.id ? on : $0.counted }.map(\.id)) }
                ))
                .disabled(!canEdit || store.saving)
            }
            Text("Savings and investments from these years are added for you. Gold and silver are only what you enter.")
                .font(.footnote).foregroundStyle(Color.soft)
        }
    }

    private func count(_ ids: [String]) { save(.ledger("zakat_years", ["ids": ids])) }

    private func save(_ change: LedgerStore.Change) {
        Task { do { try await store.save(change) } catch { problem = error.localizedDescription } }
    }
}

/// The money totals are shown in. Two take turns, more open as a list.
struct CurrencyButton: View {
    @EnvironmentObject private var store: LedgerStore
    @AppStorage("currency") private var currency = "USD"

    var body: some View {
        let all = store.homes.currencies, now = store.homes.currency(currency)
        let name = now == "USD" ? "US dollars" : now == "INR" ? "Indian rupees" : Money(rawValue: now)?.name ?? now
        let sign = Text((Money(rawValue: now) ?? .usd).symbol.trimmingCharacters(in: .whitespaces)).font(.title3.weight(.semibold))
        if all.count > 2 {
            Menu {
                Picker("Currency", selection: Binding(get: { now }, set: { currency = $0 })) { ForEach(all) { Text($0.name).tag($0.id) } }
            } label: { sign.frame(minWidth: 28) }
            .accessibilityLabel("Showing \(name)")
        } else if let other = all.first(where: { $0.id != now }) {
            Button { withAnimation(Motion.or(.snappy)) { currency = other.id } } label: { sign.frame(minWidth: 28) }
                .accessibilityLabel("Showing \(name)").accessibilityHint("Switches the currency")
        }
    }
}

private extension LedgerCore.Asset {
    var symbol: String {
        switch category {
        case "gold", "silver": "seal.fill"
        case "gold-jewelry", "silver-jewelry": "sparkles"
        case "cash": "building.columns.fill"
        case "cash-home": "banknote.fill"
        case "deposits": "lock.fill"
        case "wallets": "iphone"
        case "stocks": "chart.line.uptrend.xyaxis"
        case "mutual-funds": "chart.pie.fill"
        case "bonds": "doc.text.fill"
        case "crypto": "bitcoinsign"
        case "sukuk": "scroll.fill"
        case "reits": "building.2.fill"
        case "stock-awards": "ticket.fill"
        case "401k", "ira", "pension", "nps": "hourglass"
        case "ppf": "lock.shield.fill"
        case "pf": "briefcase.fill"
        case "inventory": "shippingbox.fill"
        case "business-cash": "storefront.fill"
        case "receivables", "debt-bills": "doc.plaintext.fill"
        case "property-sale": "house.fill"
        case "rent-saved": "key.fill"
        case "loans-given": "arrow.left.arrow.right"
        case "deposits-back": "arrow.uturn.backward"
        case "animals-sale": "pawprint.fill"
        case "crops-rain": "cloud.rain.fill"
        case "crops-watered": "drop.fill"
        case "treasure": "cube.fill"
        case "debt-cards": "creditcard.fill"
        case "debt-loans": "percent"
        case "debt-people": "person.2.fill"
        default: "chart.bar.fill"
        }
    }

    var tint: String {
        switch group {
        case "metal": pureMetal == "gold" ? "#DDA033" : "#6B7FA8"
        case "money": "#3F8F6B"
        case "invest": "#5B63A8"
        case "retire": "#3D7A9A"
        case "business": "#B8743F"
        case "property": "#8C6BB8"
        case "owed": "#2FA08A"
        case "land": "#5F9A46"
        case "debt": "#C2553F"
        default: color.isEmpty ? "#5B63A8" : color
        }
    }
}

/// Everything zakat may be due on, in groups, each with the rule for it.
private struct AssetPicker: View {
    let assets: [LedgerCore.Asset]
    let groups: [LedgerCore.Zakat.Kind]
    let pick: (LedgerCore.Asset) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""

    private func here(_ group: String?) -> [LedgerCore.Asset] {
        assets.filter { asset in
            (group.map { $0 == asset.group } ?? !groups.contains { $0.id == asset.group })
                && (search.isEmpty || asset.label.localizedCaseInsensitiveContains(search) || asset.rule.localizedCaseInsensitiveContains(search))
        }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(groups) { group in section(group.label, here(group.id)) }
                section("Your own", here(nil))
            }
            .scrollContentBackground(.hidden)
            .overlay { if !search.isEmpty, assets.allSatisfy({ !$0.label.localizedCaseInsensitiveContains(search) && !$0.rule.localizedCaseInsensitiveContains(search) }) { ContentUnavailableView.search(text: search) } }
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Gold, 401(k), loans")
            .page("Add to zakat")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }

    @ViewBuilder private func section(_ title: String, _ rows: [LedgerCore.Asset]) -> some View {
        if !rows.isEmpty {
            Section(title) {
                ForEach(rows) { asset in
                    Button { pick(asset) } label: {
                        HStack(spacing: 12) {
                            Badge(icon: asset.symbol, color: asset.tint)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(asset.label).foregroundStyle(Color.primary)
                                // A plain .secondary would be a faint shade of the button's colour.
                                if !asset.rule.isEmpty { Text(asset.rule).font(.footnote).foregroundStyle(Color.soft).multilineTextAlignment(.leading) }
                            }
                        }
                        .padding(.vertical, 2)
                    }
                }
            }
            .listRowBackground(Color("CardFill"))
        }
    }
}

private struct AssetRow: View {
    let asset: LedgerCore.Asset

    private var source: String {
        if !asset.manual { return "From earlier years" }
        let place = Land.of(asset.country.isEmpty ? "US" : asset.country).short
        if asset.grams > 0 { return "\(asset.grams.formatted()) grams, \(place)" }
        return asset.notes.isEmpty ? "\(place), entered by you" : asset.notes
    }

    var body: some View {
        Line(spacing: 12) {
            Badge(icon: asset.symbol, color: asset.tint)
            VStack(alignment: .leading, spacing: 2) {
                Text(asset.label)
                Text(source).font(.caption).foregroundStyle(Color.soft).lineLimit(2)
                if asset.rate100 > 0 {
                    Text("\(asset.rate100)% is due on this").font(.caption).foregroundStyle(Color.soft)
                } else if asset.counts != 100 {
                    Text("\(asset.counts.formatted())% counts, \(asset.counted)").font(.caption).foregroundStyle(Color.soft)
                }
            }
            Gap()
            Text((asset.owed ? "\u{2212}" : "") + asset.value).fontWeight(.semibold).monospacedDigit().amount().contentTransition(.numericText())
        }
        .padding(.vertical, 2)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

/// A moon with exactly one fortieth of its face lit.
struct Moon: View {
    let lit: Bool
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var glow = 0.0

    var body: some View {
        Face(glow: glow)
            .onAppear { light() }
            .onChange(of: lit) { light() }
            .accessibilityHidden(true)
    }

    private func light() {
        withAnimation(calm ? nil : .easeInOut(duration: 1.4)) { glow = lit ? 1 : 0 }
    }

    private struct Face: View, Animatable {
        var glow: Double
        var animatableData: Double { get { glow } set { glow = newValue } }

        var body: some View {
            Canvas { context, size in
                let r = size.width / 2 - 34, c = CGPoint(x: size.width / 2, y: size.height / 2)
                let disc = Path(ellipseIn: CGRect(x: c.x - r, y: c.y - r, width: 2 * r, height: 2 * r))
                context.fill(disc, with: .radialGradient(
                    Gradient(colors: [Color(hex: "#2B3A6B"), Color(hex: "#1B2550")]),
                    center: CGPoint(x: c.x - r * 0.3, y: c.y), startRadius: 0, endRadius: r * 1.5))
                for (x, y, q) in [(-0.35, -0.5, 0.15), (0.12, 0.62, 0.11), (-0.5, 0.48, 0.09), (0.36, -0.58, 0.08)] {
                    context.fill(Path(ellipseIn: CGRect(x: c.x + (x - q) * r, y: c.y + (y - q) * r, width: 2 * q * r, height: 2 * q * r)),
                                 with: .color(Color(hex: "#16204A").opacity(0.55)))
                }
                guard glow > 0 else { return }
                // Between two curves as wide as r and 0.95r lies 1/40 of the disc.
                let inner = r * (1 - 0.05 * glow)
                let edge = Path { path in
                    path.addArc(center: c, radius: r, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
                    for degrees in stride(from: 90.0, through: -90, by: -2) {
                        let a = degrees * .pi / 180
                        path.addLine(to: CGPoint(x: c.x + inner * cos(a), y: c.y + r * sin(a)))
                    }
                    path.closeSubpath()
                }
                context.drawLayer { layer in
                    layer.addFilter(.blur(radius: 14))
                    layer.opacity = glow
                    layer.fill(edge, with: .color(Color(hex: "#FFDC86")))
                    layer.stroke(edge, with: .color(Color(hex: "#FFDC86")), lineWidth: 5)
                }
                context.fill(edge, with: .linearGradient(
                    Gradient(colors: [Color(hex: "#FFF6DA"), Color(hex: "#FFDC86")]),
                    startPoint: CGPoint(x: c.x, y: c.y - r), endPoint: CGPoint(x: c.x, y: c.y + r)))
            }
        }
    }
}

/// Today's price of a gram. The request carries nothing about the household.
enum MetalPrice {
    private struct Spot: Decodable {
        struct Gold: Decodable { let price: Double }
        let xau: Gold?
        let silver_usd_oz: Double?
        let fx_rate: Double?
    }

    /// - Parameter perDollar: how much of the currency one dollar buys. The price is asked for in dollars or rupees, and any other money is worked out from dollars.
    static func perGram(_ metal: String, currency: String, perDollar: Double = 1) async throws -> Double {
        if currency != "USD", currency != "INR" { return try await perGram(metal, currency: "USD") * perDollar }
        let url = URL(string: "https://xaus.com/api/v1/spot?currency=\(currency)&unit=gram")!
        let session = URLSession(configuration: .ephemeral)
        defer { session.finishTasksAndInvalidate() }
        let (data, response) = try await session.data(from: url)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        let spot = try JSONDecoder().decode(Spot.self, from: data)
        let price = metal == "gold" ? spot.xau?.price ?? 0 : (spot.silver_usd_oz ?? 0) / 31.1034768 * (currency == "INR" ? spot.fx_rate ?? 0 : 1)
        guard price > 0 else { throw URLError(.cannotParseResponse) }
        return price
    }
}

/// One thing the household owns. Gold and silver are weighed, the rest is typed.
struct AssetForm: View {
    let asset: LedgerCore.Asset
    let karats: [LedgerCore.Zakat.Karat]
    let remove: (LedgerCore.Asset) -> Void
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @State private var typed: String
    @State private var grams: String
    @State private var currency: String
    @State private var country: String
    @State private var karat: String
    @State private var percent: Double
    @State private var notes: String
    /// Empty follows the household's rule.
    @State private var counts: Double?
    /// A retirement pot counted after tax and the early-withdrawal penalty. Empty leaves the share above.
    @State private var tax: String
    @State private var penalty: String
    /// The price of pure metal, when it was looked up just now.
    @State private var pure: Double?
    @State private var looking = false
    @State private var problem: String?
    @FocusState private var focused: Bool

    init(asset: LedgerCore.Asset, karats: [LedgerCore.Zakat.Karat], remove: @escaping (LedgerCore.Asset) -> Void) {
        self.asset = asset
        self.karats = karats
        self.remove = remove
        func text(_ number: Double) -> String {
            number > 0 ? number.formatted(.number.grouping(.never).precision(.fractionLength(0...2))) : ""
        }
        _typed = State(initialValue: text(asset.amount))
        _grams = State(initialValue: text(asset.grams))
        _currency = State(initialValue: asset.currency)
        _country = State(initialValue: asset.country.isEmpty ? (LedgerStore.shared.homes.homes.first { $0.currency == asset.currency } ?? LedgerStore.shared.homes.homes.first)?.id ?? "US" : asset.country)
        _karat = State(initialValue: asset.karat)
        _percent = State(initialValue: asset.percent)
        _notes = State(initialValue: asset.notes)
        _counts = State(initialValue: asset.ownCounts)
        _tax = State(initialValue: asset.taxPct.map { $0.formatted() } ?? "")
        _penalty = State(initialValue: asset.penaltyPct.map { $0.formatted() } ?? "")
    }

    private var cashingOut: Bool { asset.afterTax && (EntryForm.amount(tax) != nil || EntryForm.amount(penalty) != nil) }

    /// The same limits as the website. A larger number would be dropped on saving and all of the value counted.
    private var tooMuch: String? {
        guard asset.afterTax else { return nil }
        if let tax = EntryForm.amount(tax), tax > 60 { return "Tax can be up to 60%." }
        if let penalty = EntryForm.amount(penalty), penalty > 50 { return "The penalty can be up to 50%." }
        return nil
    }

    private var metal: LedgerCore.Metal? {
        guard asset.metal, let grams = EntryForm.amount(grams), grams > 0 else { return nil }
        if let pure { return try? store.core.metal(asset.pureMetal, pureRate: pure, karat: karat, grams: grams, percent: percent) }
        // Until the price is looked up again, keep the one it was saved with.
        guard asset.rate > 0, karat == asset.karat, currency == asset.currency else { return nil }
        return try? store.core.metal("silver", pureRate: asset.rate, karat: karat, grams: grams, percent: percent)
    }
    private var amount: Double? { metal?.amount ?? (weighs ? nil : EntryForm.amount(typed)) }
    /// Gold saved without a weight keeps its typed value until grams are entered.
    private var weighs: Bool { asset.metal && !grams.isEmpty }
    private var coin: Money { Money(rawValue: currency) ?? .usd }
    private var sign: String { coin.symbol }
    /// What this was saved with stays a choice.
    private var countries: [String] { let all = store.homes.homes.map(\.id); return all.contains(country) ? all : all + [country] }
    private var currencies: [String] { let all = store.homes.currencies.map(\.id); return all.contains(currency) ? all : all + [currency] }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    HStack(alignment: .firstTextBaseline, spacing: 4) {
                        Text(sign).foregroundStyle(Color.soft).accessibilityHidden(true)
                        if weighs {
                            Text(metal.map { money($0.amount) } ?? "0").contentTransition(.numericText())
                        } else {
                            TextField("0", text: $typed).keyboardType(.decimalPad).fixedSize().focused($focused).minimumScaleFactor(1)
                                .onChange(of: typed) { _, text in
                                    let clean = EntryForm.clean(text)
                                    if clean != text { typed = clean }
                                }
                                .accessibilityLabel("Value in \(currency == "INR" ? "rupees" : currency == "USD" ? "dollars" : coin.name)")
                        }
                    }
                    // A field shrinks at once where a text would only when it has to, so long amounts take smaller letters instead.
                    .font(.system(size: weighs || typed.count < 9 ? 48 : typed.count < 13 ? 36 : 26, weight: .medium, design: .serif))
                    .lineLimit(1).minimumScaleFactor(0.5)
                    .frame(maxWidth: .infinity)
                    .animation(Motion.or(.snappy), value: metal?.amount)
                    .listRowBackground(Color.clear)
                }
                if asset.metal { weighing }
                Section {
                    Picker("Where it is", selection: $country) { ForEach(countries, id: \.self) { Text("\(Land.of($0).flagged)").tag($0) } }
                    Picker("Currency", selection: $currency) { ForEach(currencies, id: \.self) { Text($0 == "USD" ? "US dollars" : $0 == "INR" ? "Indian rupees" : Money(rawValue: $0)?.name ?? $0).tag($0) } }
                    if !asset.owed, asset.rate100 == 0, !cashingOut {
                        Picker("How much of it counts", selection: $counts) {
                            Text(asset.ownCounts != nil ? "The usual" : asset.counts == 100 ? "The usual, all of it" : "The usual, \(asset.counts.formatted())%").tag(Double?.none)
                            ForEach(Array(Set([100, 75, 50, 30, 25, 0] + (asset.ownCounts.map { [$0] } ?? []))).sorted(by: >), id: \.self) {
                                Text($0 == 100 ? "All of it" : $0 == 0 ? "None of it" : "\($0.formatted())%").tag(Double?.some($0))
                            }
                        }
                    }
                    TextField("Note", text: $notes)
                } footer: { Quiet {
                    if !asset.rule.isEmpty { Text(asset.rule) }
                } }
                .listRowBackground(Color("CardFill"))
                if asset.afterTax {
                    Section {
                        Line { Text("Tax"); Gap(); TextField("e.g. 22", text: $tax).keyboardType(.decimalPad).multilineTextAlignment(.trailing).frame(maxWidth: 90); Text("%").foregroundStyle(Color.soft) }
                        Line { Text("Early-withdrawal penalty"); Gap(); TextField("e.g. 10", text: $penalty).keyboardType(.decimalPad).multilineTextAlignment(.trailing).frame(maxWidth: 90); Text("%").foregroundStyle(Color.soft) }
                    } header: {
                        Text("If you cashed it out today").foregroundStyle(Color.soft)
                    } footer: { Quiet {
                        Text(cashingOut
                             ? tooMuch ?? "\(max(0, 100 - (EntryForm.amount(tax) ?? 0) - (EntryForm.amount(penalty) ?? 0)).formatted())% of the value counts."
                             : "Many scholars count only what you would keep. Leave these empty to use the share above.")
                    } }
                    .listRowBackground(Color("CardFill"))
                }
                if asset.manual {
                    // Asks on the page below, once this sheet is out of the way.
                    Section { Button("Delete", role: .destructive) { dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { remove(asset) } } }.listRowBackground(Color("CardFill"))
                }
                if let problem {
                    Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad"))
                        .listRowBackground(Color("CardFill"))
                }
            }
            .scrollDismissesKeyboard(.interactively)
            .page(asset.label)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if store.saving { ProgressView() } else { Button("Save", action: save).fontWeight(.semibold).disabled(amount == nil) }
                }
            }
            .interactiveDismissDisabled(store.saving)
            .onChange(of: currency) { pure = nil; if weighs { lookUp() } }
            .onChange(of: karat) { if pure == nil, weighs { lookUp() } }
            .onAppear { focused = !asset.metal && !asset.manual }
        }
    }

    private var weighing: some View {
        Section {
            HStack {
                Text("Weight")
                Spacer()
                TextField("0", text: $grams).keyboardType(.decimalPad).multilineTextAlignment(.trailing)
                    .onChange(of: grams) { _, text in
                        let clean = EntryForm.clean(text)
                        if clean != text { grams = clean }
                        if pure == nil, asset.rate <= 0, !clean.isEmpty, !looking { lookUp() }
                    }
                    .accessibilityLabel("Weight in grams")
                Text("grams").foregroundStyle(Color.soft)
            }
            if asset.pureMetal == "gold" {
                Picker("Purity", selection: $karat) { ForEach(karats) { Text($0.label).tag($0.id) } }
            }
            Picker("Count", selection: $percent) {
                ForEach([100.0, 95, 90, 85, 80, 75, 70], id: \.self) { Text("\(Int($0))% of the price").tag($0) }
                if ![100.0, 95, 90, 85, 80, 75, 70].contains(percent) { Text("\(percent.formatted())% of the price").tag(percent) }
            }
            Button { lookUp() } label: {
                LabeledContent("Price per gram") {
                    if looking { ProgressView() } else if let rate = metal?.rate {
                        Text("\(sign)\(money(rate))")
                    } else { Text("Look up today's price") }
                }
            }
            .disabled(looking)
        } footer: { Quiet {
            Text("The price comes from xaus.com, the same place the website uses. Nothing about your household is sent. Tap it to look again.")
        } }
        .listRowBackground(Color("CardFill"))
    }

    /// Rupees are grouped in lakhs, as everywhere else in the app.
    private func money(_ number: Double) -> String {
        number.formatted(.number.precision(.fractionLength(2)).locale(Locale(identifier: currency == "INR" ? "en_IN" : "en_US")))
    }

    private func lookUp() {
        looking = true
        problem = nil
        let asked = currency, perDollar = (try? store.core.rate(store.year, currency: asked).rate) ?? coin.about
        Task {
            do {
                let price = try await MetalPrice.perGram(asset.pureMetal, currency: asked, perDollar: perDollar)
                if asked == currency { pure = price }
            } catch {
                problem = "Could not look up today's price. Check your connection, or clear the weight and type a value."
            }
            looking = false
            if asked != currency { lookUp() }
        }
    }

    private func save() {
        guard let amount else { return }
        if let tooMuch { return problem = tooMuch }
        var payload: [String: Any] = [
            "category": asset.category, "label": asset.label, "amount": amount,
            "currency": currency, "country": country, "notes": notes,
            "counts": counts.map { $0 as Any } ?? NSNull(),
        ]
        if asset.afterTax {
            payload["taxPct"] = EntryForm.amount(tax).map { $0 as Any } ?? NSNull()
            payload["penaltyPct"] = EntryForm.amount(penalty).map { $0 as Any } ?? NSNull()
        }
        if asset.manual { payload["id"] = asset.saved }
        if let metal {
            payload["grams"] = EntryForm.amount(grams) ?? 0
            payload["liveRatePerGram"] = metal.rate
            payload["adjustedRatePerGram"] = metal.adjusted
            payload["adjustPercent"] = percent
            payload["karat"] = karat
        }
        problem = nil
        Task {
            do {
                try await store.save(.ledger(asset.manual ? "zakat_asset_edit" : "zakat_asset_add", payload))
                dismiss()
            } catch { problem = error.localizedDescription }
        }
    }
}
