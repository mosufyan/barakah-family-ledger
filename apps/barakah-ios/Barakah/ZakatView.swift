import SwiftUI

/// What is owed, inside a moon whose lit edge is the share to give.
struct ZakatView: View {
    @Environment(\.pageTop) private var top
    @EnvironmentObject private var store: LedgerStore
    @AppStorage("currency") private var currency = "USD"
    @State private var editing: LedgerCore.Asset?
    @State private var removing: LedgerCore.Asset?
    @State private var problem: String?
    @State private var choosing = false
    @State private var picked: LedgerCore.Asset?
    @State private var pricing = false
    @State private var asked: Set<String> = []
    @State private var freezing = false
    @State private var unfreezing = false
    @State private var comparing = false
    @State private var copying = false
    /// From 2027: one's own accounts behind the lines, the page on show, and what is being added.
    @StateObject private var mine = ZakatMineModel()
    @State private var path: [ZakatPage] = []
    @State private var another = false
    @State private var onlyDebts = false
    @State private var sharing = false
    @StateObject private var run = Runner()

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
    /// A frozen year is only read, by everyone.
    private var canEdit: Bool { store.member?.canEdit == true && data?.frozen == nil }
    /// Only the household owner freezes and unfreezes. The server holds to it too.
    private var isOwner: Bool { store.member?.isOwner == true }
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
        NavigationStack(path: $path) {
            ScrollAway(color: top) {
                YearStepper().padding(.horizontal, 16).padding(.bottom, 8)
            } content: {
                if let data {
                    VStack(spacing: 16) {
                        moon(data).hero(top)
                        VStack(spacing: 16) {
                            frozen(data)
                            if let detail = mine.detail, detail.can, !detail.share, data.frozen == nil { ZakatJoinPanel(year: store.year) { sharing = true } }
                            if let said = data.savings {
                                ZakatSavingsPanels(data: data, said: said, mine: mine, act: actions(data))
                            } else {
                                owned(data)
                                owing(data)
                                rules(data)
                                if !data.years.isEmpty { years(data) }
                            }
                            RateWords(data.rateNote ?? "")
                        }
                        .padding(.horizontal, 16).frame(maxWidth: 720)
                    }
                    .padding(.bottom, 24)
                    .task(id: data.next) { await remind(data) }
                    .task(id: "\(store.year) \(data.rules.nisab) \(data.nisab.isEmpty)") { askPrice(data) }
                }
            }
            .refreshable { await store.refresh(); await readMine() }
            .task(id: "\(store.member?.id ?? "") \(store.member?.feeds == true) \(store.year) \(store.revision) \(data?.currency ?? currency)") { await readMine() }
            .navigationDestination(for: ZakatPage.self) { page($0) }
            .background(Color.page)
            .offersGuide("zakat")
            .navigationTitle("Zakat")
            .bar(top)
            .sensoryFeedback(.selection, trigger: store.year)
            .toolbar {
                ToolbarItemGroup(placement: .topBarTrailing) { CurrencyButton(offered: data?.frozen == nil ? nil : data?.currencies, shown: data?.currency).tint(.white) }
                ProfileButton()
            }
        }
        .sensoryFeedback(.success, trigger: store.saves)
        .sheet(item: $editing, onDismiss: { another = false }) { asset in
            // Gold saved without a weight keeps the form that takes a plain value.
            if let data, data.savings != nil, asset.metal, asset.grams > 0 || asset.amount == 0 {
                MetalForm(asset: asset, data: data, another: another) { removing = $0 }
            } else {
                AssetForm(asset: asset, karats: data?.karats ?? [], another: another) { removing = $0 }
            }
        }
        .sheet(isPresented: $choosing, onDismiss: { if let picked { add(picked.category, or: picked) }; picked = nil; onlyDebts = false }) {
            if let data { AssetPicker(assets: offered(data), groups: data.groups) { picked = $0; choosing = false } }
        }
        .sheet(isPresented: $sharing) { ZakatShareSheet(year: store.year, note: data?.savings?.about.private ?? data?.privateNote ?? "", mine: mine) }
        .onChange(of: store.year) { path = [] }
        .onChange(of: mine.notice) { if let words = mine.notice { run.notice = words; mine.notice = nil } }
        .sensoryFeedback(.success, trigger: mine.saves)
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
        .sheet(isPresented: $freezing) { FreezeSheet(year: store.year, freeze: data?.freeze) { settled in freeze(settled) } }
        .sheet(isPresented: $comparing) { ChangedSheet(changes: data?.frozen?.changes ?? []) }
        .sheet(isPresented: $copying) { if let copy = data?.copy { CopySheet(copy: copy) { run.notice = $0 } } }
        .alert("Unfreeze Zakat for \(store.year)?", isPresented: $unfreezing) {
            Button("Unfreeze", role: .destructive) { unfreeze() }
            Button("Cancel", role: .cancel) {}
        } message: { Text("The frozen figures go, and Zakat is worked out again from your records today.") }
        .reports(run)
        // A sheet says it itself, over its own page.
        .alert("Not saved", isPresented: Binding(get: { mine.problem != nil && !sharing }, set: { if !$0 { mine.problem = nil } })) { Button("OK") {} } message: { Text(mine.problem ?? "") }
        .alert("Not saved", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
            Button("OK") {}
        } message: { Text(problem ?? "") }
    }

    // MARK: From 2027 on

    private func readMine() async {
        let shown = data?.currency ?? store.homes.currency(currency)
        guard let member = store.member, member.feeds, let year = Int(store.year) else { return await mine.open(nil, 0, shown) }
        await mine.open(member.id, year, shown)
    }

    @ViewBuilder private func page(_ page: ZakatPage) -> some View {
        if let data, let said = data.savings {
            let act = actions(data)
            switch page {
            case .cash: ZakatCashPage(data: data, said: said, mine: mine, act: act)
            case .invest: ZakatInvestPage(data: data, said: said, mine: mine, act: act)
            case .fresh: ZakatFreshPage(data: data, said: said, mine: mine, act: act)
            case .metals: ZakatMetalsPage(data: data, said: said, act: act)
            case .debts: ZakatDebtsPage(data: data, said: said, mine: mine, act: act)
            case .notCounted: ZakatNotCountedPage(data: data, said: said, mine: mine)
            case .others: ZakatOthersPage(data: data, said: said, act: act)
            case .rules:
                ScrollView {
                    VStack(spacing: 16) {
                        NewMoneyWays(data: data, said: said, act: act)
                        rules(data)
                    }
                    .padding(16).frame(maxWidth: 720).frame(maxWidth: .infinity)
                }
                .background(Color.page).navigationTitle("Your rules").bar(top)
            }
        } else {
            EmptyState("Nothing to show", systemImage: "moon.stars.fill").frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.page).bar(top)
        }
    }

    private func actions(_ data: LedgerCore.Zakat) -> ZakatActions {
        ZakatActions(
            canEdit: canEdit, edit: { another = false; editing = $0 }, add: { add($0) },
            choose: { onlyDebts = false; choosing = true }, chooseDebt: { onlyDebts = true; choosing = true },
            price: priceMetals, pricing: pricing, set: { set($0) }, share: { sharing = true })
    }

    /// What can be added. From 2027 a second of any kind can, so each kind is offered once, empty.
    private func offered(_ data: LedgerCore.Zakat) -> [LedgerCore.Asset] {
        guard data.savings != nil else { return data.assets.filter { !$0.manual && $0.amount == 0 } }
        var seen: Set<String> = []
        return data.assets.filter { !$0.category.hasPrefix("included-") && (!onlyDebts || $0.owed) && seen.insert($0.category).inserted }.map(\.blank)
    }

    private func add(_ category: String, or given: LedgerCore.Asset? = nil) {
        guard let data, data.savings != nil else { another = false; return editing = given }
        another = data.assets.contains { $0.category == category && $0.isThere }
        editing = given ?? data.assets.first { $0.category == category }?.blank
    }

    /// Every weight that follows the live price, at today's. One's own prices stay.
    private func priceMetals() {
        guard canEdit, let data, !pricing else { return }
        pricing = true
        let year = store.year, metals = Set(data.assets.filter { $0.metal && $0.grams > 0 && $0.ownPrice != true }.map(\.pureMetal))
        Task {
            defer { pricing = false }
            var prices: [String: Double] = [:]
            do { for metal in metals { prices[metal] = try await MetalPrice.perGram(metal, currency: "USD") } } catch {
                return problem = "Could not look up today’s price. Check your connection and try again."
            }
            do {
                try await store.save(.ledger("zakat_prices", ["prices": prices]), year: year)
                run.notice = "Gold and silver are at today’s price"
            } catch { problem = error.localizedDescription }
        }
    }

    // MARK: Freezing

    /// The button for the owner, or what a frozen year says about itself.
    @ViewBuilder private func frozen(_ data: LedgerCore.Zakat) -> some View {
        if let frozen = data.frozen {
            Panel {
                Line(spacing: 12) {
                    Badge(icon: "snowflake", color: FreezeSheet.blue)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Frozen").font(.headline)
                        Text(frozen.line).font(.subheadline).foregroundStyle(Color.soft)
                        if !frozen.settledLine.isEmpty { Text(frozen.settledLine).font(.subheadline).foregroundStyle(Color.soft) }
                    }
                    Gap()
                }
                .accessibilityElement(children: .combine)
                ForEach(frozen.payments, id: \.self) { Text($0).font(.footnote).foregroundStyle(Color.soft) }
                if frozen.changed {
                    Divider()
                    Text("Your records have changed since you froze this. The frozen figures stay.").font(.subheadline)
                    Button { comparing = true } label: {
                        Label("See what changed", systemImage: "arrow.left.arrow.right.circle.fill").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }
                }
                Divider()
                if isOwner {
                    Button { unfreezing = true } label: {
                        Label("Unfreeze", systemImage: "lock.open.fill").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }
                    .disabled(store.saving)
                } else {
                    Text("Only the household owner can unfreeze it.").font(.footnote).foregroundStyle(Color.soft)
                }
            }
        } else if isOwner, data.canFreeze == true, data.freeze != nil {
            Button { freezing = true } label: {
                Panel {
                    HStack(spacing: 12) {
                        Badge(icon: "snowflake", color: FreezeSheet.blue)
                        Text("Freeze Zakat").fontWeight(.semibold)
                        Spacer(minLength: 0)
                    }
                }
            }
            .buttonStyle(Pressed())
            .disabled(store.saving)
        }
    }

    private func freeze(_ settled: Bool) {
        let year = store.year
        run {
            try await store.save(.ledger("zakat_freeze", ["settled": settled, "today": Day.today.description]), year: year)
            return "Zakat for \(year) is frozen"
        }
    }

    private func unfreeze() {
        let year = store.year
        run {
            try await store.save(.ledger("zakat_unfreeze", [:]), year: year)
            return "Zakat for \(year) can change again"
        }
    }

    private func moon(_ data: LedgerCore.Zakat) -> some View {
        VStack(spacing: 14) {
            ZStack {
                Moon(lit: !data.owesNothing)
                VStack(spacing: 4) {
                    Text(data.owesNothing ? "Nothing due yet" : toGive(data) ? "To give for \(store.year)" : "Left to give for \(store.year)").font(.callout).foregroundStyle(.white.opacity(0.8))
                    Text(toGive(data) ? data.due : data.left)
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
            if !toGive(data) {
                Text("\(data.due) due, \(data.paid.isEmpty ? "0" : data.paid) given\(data.frozen == nil ? " so far" : "")\((data.over ?? "").isEmpty ? "" : ", \(data.over ?? "") over").").font(.subheadline.weight(.semibold)).foregroundStyle(.white)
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

    /// Nothing given yet, so the whole due is shown. A year counted as fully given shows what is left: 0.
    private func toGive(_ data: LedgerCore.Zakat) -> Bool { data.paid.isEmpty && data.frozen?.settled != true }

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
        } else if data.frozen == nil {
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
            if asset.category == "investments", let note = data?.twiceNote, !note.isEmpty {
                Label(note, systemImage: "lightbulb.fill").font(.footnote).foregroundStyle(Color.soft)
            }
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
            if canEdit, data.copy?.rows.isEmpty == false {
                Button { copying = true } label: {
                    Label("Copy from last year", systemImage: "doc.on.doc.fill").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                }
            }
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
            if let by = data.investBy, data.savings == nil {
                Divider()
                choice("Investments count as", "Many scholars use today’s market value, and some count all savings held on the day. Ask a scholar you trust.", Binding(get: { by }, set: { var new = rules; new.investBy = $0; set(new) })) {
                    Text("What you invested").tag("invested"); Text("Today’s worth").tag("worth")
                }
                ForEach(data.investNotes ?? [], id: \.self) { Text($0).font(.footnote).foregroundStyle(Color.soft) }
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
            .disabled(canEdit && store.saving).allowsHitTesting(canEdit)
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
        let picker = Picker(name, selection: value, content: options).labelsHidden().disabled(canEdit && (store.saving || pricing))
            // Not "disabled" for someone who only reads, or in a frozen year: that fades the answer until it cannot be read.
            .allowsHitTesting(canEdit)
        return VStack(alignment: .leading, spacing: 2) {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 8) {
                    Text(name).lineLimit(1).fixedSize()
                    Spacer(minLength: 8)
                    picker.fixedSize()
                }
                VStack(alignment: .leading, spacing: 0) {
                    Text(name).fixedSize(horizontal: false, vertical: true)
                    // At the largest text a long choice alone is wider than the phone, and would push the whole page out.
                    ViewThatFits(in: .horizontal) { picker.fixedSize(); picker.fixedSize().fixedShape(.accessibility1) }
                }
            }
            Text(note).font(.footnote).foregroundStyle(Color.soft).fixedSize(horizontal: false, vertical: true)
        }
    }

    private func set(_ rules: LedgerCore.Zakat.Rules) { guard canEdit else { return }; save(.ledger("zakat_rules", rules.payload)) }

    /// Stores the price with the rule, so everyone in the household sees the same least amount.
    private func price(_ rules: LedgerCore.Zakat.Rules) {
        guard canEdit else { return }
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
                Text("Earlier years that count").font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader)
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
            if let note = data.yearsNote, !note.isEmpty { Text(note).font(.subheadline).fixedSize(horizontal: false, vertical: true) }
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

    private func count(_ ids: [String]) { guard canEdit else { return }; save(.ledger("zakat_years", ["ids": ids])) }

    private func save(_ change: LedgerStore.Change) {
        Task { do { try await store.save(change) } catch { problem = error.localizedDescription } }
    }
}

/// The money totals are shown in. Two take turns, more open as a list.
struct CurrencyButton: View {
    @EnvironmentObject private var store: LedgerStore
    @AppStorage("currency") private var currency = "USD"
    /// A frozen year is shown only in the money it was frozen with.
    var offered: [String]?
    var shown: String?

    var body: some View {
        let all = offered.map { $0.map { id in store.homes.currencies.first { $0.id == id } ?? .init(id: id, name: Money(rawValue: id)?.name ?? id, symbol: Money(rawValue: id)?.symbol ?? id) } } ?? store.homes.currencies
        let now = shown ?? store.homes.currency(currency)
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

/// A sheet's name as a heading on its page, where a long one is never cut short.
private struct SheetTitle: View {
    let words: String
    var body: some View {
        Text(words).font(.system(.title2, design: .serif).weight(.semibold)).textCase(nil).foregroundStyle(Color.primary)
            .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader).padding(.bottom, 6)
    }
}

/// What is about to be frozen, and what to do with a small difference.
private struct FreezeSheet: View {
    static let blue = "#2F7FC1"
    let year: String
    let freeze: LedgerCore.Zakat.Freeze?
    let save: (Bool) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var settled = false

    var body: some View {
        NavigationStack {
            Form {
                if let freeze {
                    Section {
                        Line(spacing: 12) {
                            Badge(icon: "snowflake", color: Self.blue)
                            Text("The figures stay as they are now, whatever changes later in Daily, Family, exchange rates or prices. Family’s income and expenses keep working.")
                                .font(.subheadline).fixedSize(horizontal: false, vertical: true)
                        }
                        if !freeze.warning.isEmpty {
                            Line(spacing: 12) {
                                Badge(icon: "exclamationmark.triangle.fill", color: "#C27A2C")
                                Text(freeze.warning).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    } header: { SheetTitle(words: "Freeze Zakat for \(year)?") }
                    .listRowBackground(Color.card)
                    Section {
                        row("Due", freeze.due)
                        row("Given", freeze.given)
                        if !freeze.equal { row(freeze.gapWord, freeze.gap).fontWeight(.semibold) }
                    } footer: { Quiet {
                        VStack(alignment: .leading, spacing: 6) { ForEach(freeze.payments, id: \.self) { Text($0) } }
                    } }
                    .listRowBackground(Color.card)
                    if !freeze.equal {
                        Section { Toggle("Count as fully given", isOn: $settled) } footer: { Quiet {
                            Text("Shows 0 left. What was due and given stays visible, and no transaction is made.")
                        } }
                        .listRowBackground(Color.card)
                    }
                } else {
                    Text("There is no Zakat to freeze in \(year) yet.").listRowBackground(Color.card)
                }
            }
            .page("")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Freeze") { dismiss(); save(settled && freeze?.equal == false) }.fontWeight(.semibold).disabled(freeze == nil)
                }
            }
        }
    }

    private func row(_ name: String, _ value: String) -> some View {
        Line { Text(name); Gap(); Text(value).monospacedDigit().amount() }.accessibilityElement(children: .combine)
    }
}

/// The frozen figures beside what the records would give today.
private struct ChangedSheet: View {
    let changes: [LedgerCore.Zakat.Frozen.Change]
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(Array(changes.enumerated()), id: \.offset) { _, one in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(one.label).fontWeight(.semibold)
                            Line {
                                Text("Frozen \(one.was)").foregroundStyle(Color.soft)
                                Gap()
                                Text("Now \(one.now)")
                            }
                            .font(.subheadline).monospacedDigit()
                        }
                        .padding(.vertical, 2)
                        .accessibilityElement(children: .combine)
                    }
                } header: { SheetTitle(words: "What changed since you froze it") }
                .listRowBackground(Color.card)
            }
            .page("")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Close") { dismiss() } } }
        }
    }
}

/// Last year's typed rows, to tick. Nothing is ticked at first.
private struct CopySheet: View {
    let copy: LedgerCore.Zakat.Copy
    let done: (String) -> Void
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @State private var ticked: Set<String> = []
    @State private var prices: [String: Double] = [:]
    @State private var looking = false
    @State private var problem: String?

    /// The metals of the ticked rows that are weighed and have no price yet.
    private var missing: [String] {
        Set(copy.rows.filter { ticked.contains($0.id) && weighed($0) }.map(\.metal)).filter { prices[$0] == nil }.sorted()
    }
    private func weighed(_ row: LedgerCore.Zakat.Copy.Row) -> Bool { !row.metal.isEmpty && !row.detail.isEmpty }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    ForEach(copy.rows) { row in
                        let on = ticked.contains(row.id)
                        Button { problem = nil; if on { ticked.remove(row.id) } else { ticked.insert(row.id) } } label: {
                            Line(spacing: 12) {
                                Image(systemName: on ? "checkmark.circle.fill" : "circle").foregroundStyle(on ? Color.brand : Color.soft).font(.title3)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(row.label).foregroundStyle(Color.primary)
                                    if !row.detail.isEmpty { Text(row.detail).font(.footnote).foregroundStyle(Color.soft) }
                                    if weighed(row) { Text("Priced again with today’s price").font(.footnote).foregroundStyle(Color.soft) }
                                }
                                .multilineTextAlignment(.leading)
                                Gap()
                                Text(row.value).monospacedDigit().amount().foregroundStyle(Color.primary)
                            }
                            .contentShape(.rect)
                        }
                        .accessibilityElement(children: .combine)
                        .accessibilityAddTraits(on ? .isSelected : [])
                    }
                } header: {
                    Text("Tick what you still have. Amounts can be changed after.").font(.subheadline).textCase(nil).foregroundStyle(Color.soft)
                }
                .listRowBackground(Color.card)
                if !missing.isEmpty {
                    Section {
                        Text("Today’s price must be looked up first.")
                        Button(action: lookUp) {
                            HStack { Label("Look up today’s price", systemImage: "arrow.clockwise"); Spacer(); if looking { ProgressView() } }
                        }
                        .disabled(looking)
                    }
                    .listRowBackground(Color.card)
                }
                if let problem {
                    Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")).listRowBackground(Color.card)
                }
            }
            .page("Copy from \(copy.from)")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if store.saving { ProgressView() } else { Button("Copy", action: save).fontWeight(.semibold).disabled(looking || !missing.isEmpty) }
                }
            }
            .interactiveDismissDisabled(store.saving)
        }
    }

    private func lookUp() {
        let wanted = missing
        looking = true
        problem = nil
        Task {
            defer { looking = false }
            do {
                for metal in wanted { prices[metal] = try await MetalPrice.perGram(metal, currency: "USD") }
            } catch { problem = "Could not look up today's price. Check your connection and try again." }
        }
    }

    private func save() {
        guard !ticked.isEmpty else { return problem = "Tick at least one." }
        // In the order they are listed, so the same choice is the same change.
        let ids = copy.rows.map(\.id).filter(ticked.contains), from = copy.from
        problem = nil
        Task {
            do {
                try await store.save(.ledger("zakat_copy", ["ids": ids, "prices": prices]))
                done("Copied \(ids.count) from \(from)")
                dismiss()
            } catch { problem = error.localizedDescription }
        }
    }
}

/// Everything zakat may be due on, in groups, each with the rule for it.
private struct AssetPicker: View {
    let assets: [LedgerCore.Asset]
    let groups: [LedgerCore.Zakat.Kind]
    let pick: (LedgerCore.Asset) -> Void
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var search = ""
    @State private var naming = false
    @State private var name = ""
    @State private var removing: LedgerCore.Category?

    /// The categories the household made for Zakat.
    private var own: [LedgerCore.Category] { (store.revision > 0 ? try? store.core.customCategories() : nil)?.first { $0.type == "zakat" }?.rows ?? [] }

    private func here(_ group: String?) -> [LedgerCore.Asset] {
        let mine = Set(own.map(\.id))
        return assets.filter { asset in
            (mine.contains(asset.category) ? nil : groups.first { $0.id == asset.group }?.id) == group
                && (search.isEmpty || asset.label.localizedCaseInsensitiveContains(search) || asset.rule.localizedCaseInsensitiveContains(search))
        }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(groups) { group in section(group.label, here(group.id)) }
                section("Your own", here(nil))
                if search.isEmpty {
                    Section { Button("Add a category", systemImage: "plus") { name = ""; naming = true } } footer: { Quiet { Text("For something the list does not have. Swipe one of your own to remove it.") } }
                        .listRowBackground(Color.card)
                }
            }
            .scrollContentBackground(.hidden)
            .overlay { if !search.isEmpty, assets.allSatisfy({ !$0.label.localizedCaseInsensitiveContains(search) && !$0.rule.localizedCaseInsensitiveContains(search) }) { ContentUnavailableView.search(text: search) } }
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Gold, 401(k), loans")
            .page("Add to zakat")
            .reports(run)
            .alert("New category", isPresented: $naming) {
                TextField("Name", text: $name)
                Button("Add") { let name = name; run { try await store.save(.ledger("category_add", ["type": "zakat", "label": name])); return "\(name) added" } }
                Button("Cancel", role: .cancel) {}
            } message: { Text("For Zakat.") }
            .alert("Remove \(removing?.label ?? "")?", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }), presenting: removing) { category in
                Button("Remove", role: .destructive) { run { try await store.save(.ledger("category_remove", ["type": "zakat", "id": category.id])); return "Category removed" } }
                Button("Cancel", role: .cancel) {}
            } message: { _ in Text("Anything already saved under it stays.") }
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
                    .swipeActions(allowsFullSwipe: false) {
                        if let category = own.first(where: { $0.id == asset.category }) { Button("Remove") { removing = category }.tint(.red) }
                    }
                }
            }
            .listRowBackground(Color.card)
        }
    }
}

struct AssetRow: View {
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
    /// There is one of this kind already, and this is a second.
    let another: Bool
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

    init(asset: LedgerCore.Asset, karats: [LedgerCore.Zakat.Karat], another: Bool = false, remove: @escaping (LedgerCore.Asset) -> Void) {
        self.asset = asset
        self.another = another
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
                .listRowBackground(Color.card)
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
                    .listRowBackground(Color.card)
                }
                if asset.isThere {
                    // Asks on the page below, once this sheet is out of the way.
                    Section { Button("Delete", role: .destructive) { dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { remove(asset) } } }.listRowBackground(Color.card)
                }
                if let problem {
                    Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad"))
                        .listRowBackground(Color.card)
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
        .listRowBackground(Color.card)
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
        if asset.isThere { payload["id"] = asset.saved } else if another { payload["another"] = true }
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
                try await store.save(.ledger(asset.isThere ? "zakat_asset_edit" : "zakat_asset_add", payload))
                dismiss()
            } catch { problem = error.localizedDescription }
        }
    }
}
