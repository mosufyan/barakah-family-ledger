import SwiftUI

typealias ZakatPlace = LedgerCore.Zakat.Savings.Place

/// Words above a person's own rows, where the country's total is more than theirs.
private struct OwnHead: View {
    let people: Int
    var body: some View { if people > 1 { Text("Yours").font(.footnote.weight(.semibold)).foregroundStyle(Color.soft) } }
}

/// Why no accounts are listed, or why some are missing.
private struct WhoseNote: View {
    @ObservedObject var mine: ZakatMineModel
    let people: Int

    var body: some View {
        if let failed = mine.failed {
            Panel { Label(failed, systemImage: "exclamationmark.triangle.fill").font(.subheadline) }
        } else if mine.detail?.share != true {
            Panel { Text("These are totals for the household. Only the person whose Daily it is sees the accounts behind them.").font(.footnote).foregroundStyle(Color.soft) }
        } else if people > 1 {
            Panel { Text("The totals are for \(people) people. Only your own accounts are listed, and only you see them.").font(.footnote).foregroundStyle(Color.soft) }
        } else if mine.detail?.part == true {
            Panel { Text("Your private wallets are left out.").font(.footnote).foregroundStyle(Color.soft) }
        }
    }
}

struct ZakatCashPage: View {
    let data: LedgerCore.Zakat, said: LedgerCore.Zakat.Savings
    @ObservedObject var mine: ZakatMineModel
    let act: ZakatActions

    var body: some View {
        ZakatSheet(title: "Banks and cash", line: "In your accounts today", total: said.cash.total, words: said.cash.countries.count > 1 ? "All countries together" : "As of \(said.asOf)") {
            ForEach(said.cash.countries) { place in
                let own = mine.detail?.cash.first { $0.country == place.country }?.rows ?? []
                Panel {
                    LandRow(flag: place.flag, name: place.name, value: place.value, other: place.other, empty: own.isEmpty) {
                        OwnHead(people: said.people)
                        ForEach(own) { SubRow(name: $0.name, value: $0.text ?? $0.worth) }
                    }
                }
            }
            WhoseNote(mine: mine, people: said.people)
            if act.canEdit { Panel { ActionRow(name: "Add cash that is not in Daily", icon: "plus.circle.fill") { act.add("cash-home") } } }
            ZakatNotes(notes: said.about.cash)
        }
    }
}

struct ZakatInvestPage: View {
    let data: LedgerCore.Zakat, said: LedgerCore.Zakat.Savings
    @ObservedObject var mine: ZakatMineModel
    let act: ZakatActions

    var body: some View {
        ZakatSheet(title: "Investments", line: said.byWorth ? "Worth now" : "What you put in", total: said.invest.total, words: said.byWorth ? "You put in: \(said.invest.put)" : "Worth now: \(said.invest.worth)") {
            ForEach(said.invest.countries) { place in
                let own = mine.detail?.invest.first { $0.country == place.country }?.rows ?? []
                Panel {
                    LandRow(flag: place.flag, name: place.name, value: place.value, other: place.other, empty: own.isEmpty && place.kinds?.isEmpty != false) {
                        // One person's accounts are the whole of it. For more people there are the kinds, and then one's own.
                        if own.isEmpty || said.people > 1 {
                            ForEach(Array((place.kinds ?? []).enumerated()), id: \.offset) { _, kind in row(kind.name, kind.put, kind.worth, kind.unsure) }
                        }
                        if !own.isEmpty {
                            OwnHead(people: said.people)
                            ForEach(own) { row($0.name, $0.put, $0.worth, $0.unsure) }
                        }
                    }
                }
            }
            if said.invest.countries.isEmpty { Panel { Text("No investments in Daily yet.").foregroundStyle(Color.soft) } } else { InvestWays(data: data, said: said, act: act) }
            WhoseNote(mine: mine, people: said.people)
            ZakatNotes(notes: said.about.invest)
        }
    }

    private func row(_ name: String, _ put: String, _ worth: String, _ unsure: Bool) -> some View {
        SubRow(name: name, note: unsure ? "What you put in is not known" : said.byWorth ? "You put in \(put)" : "Worth now \(worth)", value: said.byWorth || unsure ? worth : put)
    }
}

struct ZakatFreshPage: View {
    let data: LedgerCore.Zakat, said: LedgerCore.Zakat.Savings
    @ObservedObject var mine: ZakatMineModel
    let act: ZakatActions

    private var fresh: LedgerCore.Zakat.Savings.Fresh { said.fresh }

    var body: some View {
        ZakatSheet(title: "New this year", line: said.countsNew ? "Counts too, as you chose" : "Not counted yet", total: fresh.total,
                   words: said.countsNew ? "Since \(said.from). You chose to count all you have on your Zakat day." : "Since \(said.from). Not with you for a full year, so it counts next year.") {
            Panel(title: "Where it went") { ZakatFlow(bars: said.about.diagrams.fresh) }
            block("Money that came in", fresh.in.total, fresh.in.countries, mine.detail?.fresh?.in)
            block("Money you spent", ZakatMine.off(fresh.out.total), fresh.out.countries, mine.detail?.fresh?.out)
            saved
            block("Went to accounts not counted", ZakatMine.off(fresh.away.total), fresh.away.countries, mine.detail?.fresh?.away)
            moved
            left
            sent
            WhoseNote(mine: mine, people: said.people)
            ZakatNotes(notes: said.about.fresh)
        }
    }

    private func block(_ title: String, _ total: String, _ places: [ZakatPlace], _ own: [ZakatMine.Place<ZakatMine.Flow>]?) -> some View {
        TotalPanel(title: title, total: total) {
            lands(places) { place in
                let rows = own?.first { $0.country == place.country }?.rows ?? []
                LandRow(flag: place.flag, name: place.name, value: place.value, other: place.other, empty: rows.isEmpty) {
                    OwnHead(people: said.people)
                    ForEach(Array(rows.enumerated()), id: \.offset) { _, row in SubRow(name: row.name, value: row.text) }
                }
            }
        }
    }

    private func lands(_ places: [ZakatPlace], @ViewBuilder _ one: @escaping (ZakatPlace) -> some View) -> some View {
        ForEach(places) { place in
            if place.id != places.first?.id { Divider() }
            one(place)
        }
    }

    private func value(_ places: [ZakatPlace], _ country: String) -> String { places.first { $0.country == country }?.value ?? "0" }

    private var saved: some View {
        TotalPanel(title: "You saved", total: fresh.saved) {
            Text("What came in, less what was spent.").font(.footnote).foregroundStyle(Color.soft)
            lands(fresh.savedBy ?? []) { place in
                LandRow(flag: place.flag, name: place.name, value: place.value, other: place.other) {
                    SubRow(name: "Came in", value: value(fresh.in.countries, place.country))
                    SubRow(name: "Spent", value: ZakatMine.off(value(fresh.out.countries, place.country)))
                }
            }
        }
    }

    @ViewBuilder private var moved: some View {
        if !fresh.moved.isEmpty {
            Panel(title: "Moved between countries") {
                Text("Money between your own accounts is never new.").font(.footnote).foregroundStyle(Color.soft)
                lands(fresh.moved) { place in LandRow(flag: place.flag, name: way(place), value: ZakatMine.plain(place.value), other: ZakatMine.plain(place.other), empty: true) {} }
            }
        }
    }

    /// "USA, sent out" and "India, came in": whichever way it went.
    private func way(_ place: ZakatPlace) -> String { "\(place.name), \(ZakatMine.isMinus(place.value) ? "sent out" : "came in")" }

    private var left: some View {
        TotalPanel(title: "New money still with you", total: fresh.total) {
            lands(fresh.left.countries) { place in
                LandRow(flag: place.flag, name: place.name, value: place.value, other: place.other) {
                    if let saved = fresh.savedBy?.first(where: { $0.country == place.country }) { SubRow(name: "Saved", value: saved.value) }
                    SubRow(name: "To accounts not counted", value: ZakatMine.off(value(fresh.away.countries, place.country)))
                    if let moved = fresh.moved.first(where: { $0.country == place.country }) {
                        SubRow(name: ZakatMine.isMinus(moved.value) ? "Sent to another country" : "Came from another country", value: moved.value)
                    }
                    if let cash = place.cash { SubRow(name: "Now in your banks", value: cash, strong: true) }
                    if let invest = place.invest { SubRow(name: "Now in investments", value: invest, strong: true) }
                }
            }
            Text("Amounts are rounded.").font(.footnote).foregroundStyle(Color.soft)
        }
    }

    @ViewBuilder private var sent: some View {
        if let all = mine.detail?.sent, !all.isEmpty {
            Panel(title: "Money you sent") {
                Text("Turn it on when the money is in your own account there, so it is still yours. Leave it off when it went to somebody else.").font(.footnote).foregroundStyle(Color.soft)
                ForEach(all) { one in
                    ZakatSwitch(mine: mine, id: one.id, name: one.name, note: one.way.isEmpty ? one.text : "\(one.text), \(one.way)", value: "", on: one.arrived, frozen: data.frozen != nil) { mine.choose(.sent(id: one.id, arrived: $0), moves: [one.id: $0]) }
                }
            }
        }
    }
}

/// An account with its amount and a switch that saves at once.
private struct ZakatSwitch: View {
    @ObservedObject var mine: ZakatMineModel
    let id: String, name: String, note: String, value: String
    let on: Bool, frozen: Bool
    let turn: (Bool) -> Void

    var body: some View {
        Toggle(isOn: Binding(get: { mine.isOn(id, on) }, set: turn)) {
            SubRow(name: name, note: note, value: value)
        }
        .tint(.brand).disabled(mine.busy || frozen).frame(minHeight: 44)
    }
}

struct ZakatNotCountedPage: View {
    let data: LedgerCore.Zakat, said: LedgerCore.Zakat.Savings
    @ObservedObject var mine: ZakatMineModel

    private var groups: [ZakatMine.Group] { mine.detail?.notCounted ?? [] }

    var body: some View {
        let accounts = groups.flatMap(\.accounts), on = accounts.filter(\.on).count
        ZakatSheet(title: "Not counted", line: on == 0 ? "None included" : "Included", total: on == 0 ? plural(accounts.count, "account") : "\(on) of \(accounts.count)",
                   words: said.countsNew ? "Turn on any account to include it. It then counts in full." : "Turn on any account to include it. New money you put in this year still waits until next year.") {
            ForEach(groups) { group in
                TotalPanel(title: group.name, total: group.countries.count == 1 ? group.countries[0].total : "") {
                    ForEach(group.countries) { place in
                        if place.id != group.countries.first?.id { Divider() }
                        LandRow(flag: place.flag, name: place.name, value: place.total, other: place.other) {
                            if place.rows.count > 1 { all(place) }
                            ForEach(place.rows) { row in
                                ZakatSwitch(mine: mine, id: row.id, name: row.name, note: row.unsure ? "What you put in is not known" : row.invests ? "Worth now \(row.worth)" : "", value: row.invests && !row.unsure ? row.put : row.worth, on: row.on, frozen: data.frozen != nil) {
                                    mine.choose(.include([row.id], $0), moves: [row.id: $0])
                                }
                            }
                        }
                    }
                }
            }
            if groups.isEmpty { WhoseNote(mine: mine, people: said.people) }
            ZakatNotes(notes: said.about.notCounted)
        }
    }

    private func all(_ place: ZakatMine.Place<ZakatMine.Account>) -> some View {
        Toggle("Include all in \(place.name)", isOn: Binding(get: { place.rows.allSatisfy { mine.isOn($0.id, $0.on) } }, set: { on in
            mine.choose(.include(place.rows.map(\.id), on), moves: Dictionary(place.rows.map { ($0.id, on) }, uniquingKeysWith: { $1 }))
        }))
        .font(.subheadline.weight(.semibold)).tint(.brand).disabled(mine.busy || data.frozen != nil).frame(minHeight: 44)
    }
}

struct ZakatDebtsPage: View {
    let data: LedgerCore.Zakat, said: LedgerCore.Zakat.Savings
    @ObservedObject var mine: ZakatMineModel
    let act: ZakatActions
    @State private var changing: ZakatMine.Debt?

    private var none: Bool { data.debts.isEmpty }

    var body: some View {
        ZakatSheet(title: "Debts", line: "Taken off for Zakat", total: none ? said.debts.total : ZakatMine.off(data.debts), words: none ? "You have no loans or credit cards to pay" : "Credit cards, and a year of loan payments") {
            ForEach(said.debts.countries) { place in
                let own = mine.detail?.debts.first { $0.country == place.country }?.rows ?? []
                Panel {
                    LandRow(flag: place.flag, name: place.name, value: ZakatMine.off(place.value), other: ZakatMine.off(place.other)) {
                        if own.isEmpty || said.people > 1 {
                            ForEach(place.rows ?? []) { row in SubRow(name: row.name, note: note(row.id == "loans", row.owed, row.off, row.ask), value: ZakatMine.off(row.off)) }
                        }
                        if !own.isEmpty {
                            OwnHead(people: said.people)
                            ForEach(own) { debt($0) }
                        }
                    }
                }
            }
            if !data.typedDebts.isEmpty {
                Panel(title: "Debts you added") { ZakatTyped(assets: data.typedDebts, act: act) }
            }
            WhoseNote(mine: mine, people: said.people)
            Panel {
                Text("Credit cards come off in full. For a long loan, such as a home loan, only the next 12 months of payments come off. You can change this for each debt.").font(.footnote).foregroundStyle(Color.soft)
                if act.canEdit { ActionRow(name: "Add a debt that is not in Daily", icon: "plus.circle.fill") { act.chooseDebt() } }
            }
            ZakatNotes(notes: said.about.debts)
        }
        .sheet(item: $changing) { DebtSheet(mine: mine, debt: $0) }
    }

    private func debt(_ one: ZakatMine.Debt) -> some View {
        Button { changing = one } label: {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 4) {
                    SubRow(name: one.name, note: note(one.type == "loan" && !one.all, one.owed, one.off, one.ask), value: ZakatMine.off(one.off))
                    if one.ask { Label("Add its monthly payment", systemImage: "exclamationmark.circle.fill").font(.caption.weight(.semibold)).foregroundStyle(Color(light: "#96610F", dark: "#F2B84B")) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if data.frozen == nil { Chevron() }
            }
            .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain).allowsHitTesting(data.frozen == nil)
    }

    private func note(_ year: Bool, _ owed: String, _ off: String, _ ask: Bool) -> String {
        guard ZakatMine.off(owed) != owed else { return "" }
        return ask && ZakatMine.off(off) == off ? "Owed \(owed), nothing off yet" : "Owed \(owed), \(year ? "next 12 months" : "all of it")"
    }
}

/// How one debt of one's own comes off.
private struct DebtSheet: View {
    @ObservedObject var mine: ZakatMineModel
    let debt: ZakatMine.Debt
    @Environment(\.dismiss) private var dismiss
    @State private var loan: Bool
    @State private var all: Bool
    @State private var typed: String
    @FocusState private var focused: Bool

    init(mine: ZakatMineModel, debt: ZakatMine.Debt) {
        (self.mine, self.debt) = (mine, debt)
        _loan = State(initialValue: debt.type == "loan")
        _all = State(initialValue: debt.all)
        _typed = State(initialValue: debt.monthly.map { Typed.text($0, Money(rawValue: debt.currency) ?? .usd) } ?? "")
    }

    private var money: Money { Money(rawValue: debt.currency) ?? .usd }
    private var monthly: Double? { Typed.value(typed, money) }
    private var ready: Bool { !loan || all || (monthly ?? -1) >= 0 }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(spacing: 4) {
                        Text(debt.owed).font(.system(size: 44, weight: .medium, design: .serif)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5)
                        Text("Owed today").font(.subheadline).foregroundStyle(Color.soft)
                    }
                    .frame(maxWidth: .infinity).listRowBackground(Color.clear).accessibilityElement(children: .combine)
                }
                Section {
                    Picker("This is a", selection: $loan) { Text("Credit card").tag(false); Text("Loan").tag(true) }
                    if loan {
                        Toggle("Take all of it off", isOn: $all).tint(.brand)
                        if !all { Line { Text("You pay each month"); Gap(); AmountField(label: "You pay each month", currency: money, typed: $typed, empty: "Amount", focused: $focused) } }
                    }
                } header: { SoftTitle(words: "How it comes off") } footer: { Quiet {
                    Text(!loan ? "A card comes off in full." : all ? "All of what you owe comes off. Ask a scholar you trust if this fits your loan." : "Only the next 12 months of payments come off, and never more than you owe.")
                } }
                .listRowBackground(Color.card)
            }
            .scrollDismissesKeyboard(.interactively)
            .page(debt.name)
            .disabled(mine.busy)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if mine.busy { ProgressView() } else { Button("Save", action: save).fontWeight(.semibold).disabled(!ready) }
                }
                if focused { SumKeys(typed: $typed, currency: money) { focused = false } }
            }
            .interactiveDismissDisabled(mine.busy)
            .zakatProblems(mine)
        }
    }

    private func save() {
        focused = false
        mine.choose(.debt(id: debt.id, type: loan ? "loan" : "card", monthly: loan ? monthly : nil, all: loan && all)) { dismiss() }
    }
}

extension View {
    /// Says why a choice was not saved, over whatever is open.
    func zakatProblems(_ mine: ZakatMineModel) -> some View {
        alert("Not saved", isPresented: Binding(get: { mine.problem != nil }, set: { if !$0 { mine.problem = nil } })) { Button("OK") {} } message: { Text(mine.problem ?? "") }
    }
}

/// Things typed here, each opening to change.
struct ZakatTyped: View {
    let assets: [LedgerCore.Asset]
    let act: ZakatActions

    var body: some View {
        ForEach(assets) { asset in
            Button { act.edit(asset) } label: {
                HStack(spacing: 8) { AssetRow(asset: asset).frame(maxWidth: .infinity, alignment: .leading); if act.canEdit { Chevron() } }
            }
            .buttonStyle(.plain).allowsHitTesting(act.canEdit).accessibilityRemoveTraits(act.canEdit ? [] : .isButton)
        }
    }
}

struct ZakatOthersPage: View {
    let data: LedgerCore.Zakat, said: LedgerCore.Zakat.Savings
    let act: ZakatActions

    var body: some View {
        ZakatSheet(title: "Other things you added", line: "Counts for Zakat", total: said.about.diagrams.counts.first { $0.id == "more" }?.text ?? "", words: "Typed here, and not in Daily") {
            Panel {
                if data.others.isEmpty { Text("Nothing added yet.").foregroundStyle(Color.soft) }
                ZakatTyped(assets: data.others, act: act)
                if act.canEdit { ActionRow(name: "Add something else you own", icon: "plus.circle.fill", action: act.choose) }
            }
            ZakatNotes(notes: ["Add only what is not in Daily, so nothing counts twice.", "Each one has its own rule, and you can choose how much of it counts.", "What you add here is for this year. Gold and silver are the ones that carry over by themselves."])
        }
    }
}

// MARK: Who counts

/// Exactly what one's own Daily adds for the household to see, then a yes, or taking it out again.
struct ZakatShareSheet: View {
    let year: String
    /// The same words as the website's, whoever has said yes so far.
    let note: String
    @ObservedObject var mine: ZakatMineModel
    @Environment(\.dismiss) private var dismiss
    @State private var sure = false

    var body: some View {
        NavigationStack {
            Form {
                if let detail = mine.detail {
                    Group {
                        Section {
                            HStack(alignment: .top, spacing: 12) {
                                Badge(icon: detail.share ? "person.crop.circle.badge.checkmark" : "person.crop.circle.badge.plus", color: "#2E9468")
                                Text(detail.share ? "These totals count in the household’s Zakat, from \(String(ZakatMine.firstYear)) on." : "Only these totals go to the household’s Zakat, from \(String(ZakatMine.firstYear)) on. Nothing is shared until you say yes.")
                                    .font(.subheadline).fixedSize(horizontal: false, vertical: true)
                            }
                            if !note.isEmpty { Text(note).font(.subheadline).fixedSize(horizontal: false, vertical: true) }
                        }
                        totals("Banks and cash", detail.cash)
                        totals("Investments, put in and worth now", detail.invest, worth: true)
                        if let fresh = detail.fresh { totals("Came in this Zakat year", fresh.in); totals("Spent this Zakat year", fresh.out); totals("Went to accounts not counted", fresh.away) }
                        let debts = detail.debts.filter { !$0.rows.isEmpty }
                        if !debts.isEmpty { totals("Debts that come off", debts) }
                        let on = detail.notCounted.filter { $0.accounts.contains(where: \.on) }
                        if !on.isEmpty { Section("Accounts you included") { ForEach(on) { Text("\($0.name): \($0.words)") } } }
                        Section("Also shared, as totals") { ForEach(["Investments by kind, such as stocks or bonds", "Credit cards and loans, each as one sum", "How much you moved between countries"], id: \.self) { mark($0, "checkmark.circle.fill", Color("Good")) } }
                        Section("Never shared") {
                            ForEach(["The names of your accounts", "Your transactions and categories", "Anything in a private wallet\(detail.part ? ", which is left out of these totals" : "")"], id: \.self) { mark($0, "lock.fill", Color.brand) }
                        }
                        Section {
                            if detail.share { Button("Take mine out", role: .destructive) { sure = true }.frame(maxWidth: .infinity, minHeight: 32) } else {
                                Button { mine.choose(.share(true)) { dismiss() } } label: { Text("Count my money").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 32) }
                                    .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand).listRowInsets(.init()).listRowBackground(Color.clear)
                            }
                        } footer: { Quiet { Text("You can change this at any time.") } }
                    }
                    .listRowBackground(Color.card)
                }
            }
            .disabled(mine.busy)
            .overlay { if mine.busy { ProgressView().controlSize(.large).padding(24).background(.regularMaterial, in: .rect(cornerRadius: 20, style: .continuous)) } }
            .page(mine.detail?.share == true ? "Your money in Zakat" : "Count my money")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() }.disabled(mine.busy) } }
            .interactiveDismissDisabled(mine.busy)
            .alert("Take your money out of Zakat?", isPresented: $sure) {
                Button("Take mine out", role: .destructive) { mine.choose(.share(false)) { dismiss() } }
                Button("Cancel", role: .cancel) {}
            } message: { Text("The household’s Zakat for \(year) is worked out again without your accounts. Your Daily stays as it is.") }
            .zakatProblems(mine)
        }
    }

    private func mark(_ words: String, _ icon: String, _ color: Color) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 10) { Image(systemName: icon).foregroundStyle(color).accessibilityHidden(true); Text(words) }.font(.subheadline)
    }

    @ViewBuilder private func totals<Row>(_ title: String, _ places: [ZakatMine.Place<Row>], worth: Bool = false) -> some View {
        if !places.isEmpty {
            Section(title) {
                ForEach(places) { place in
                    Line {
                        Text("\(place.flag) \(place.name)")
                        Gap()
                        VStack(alignment: .trailing, spacing: 1) {
                            Text(place.total).fontWeight(.semibold)
                            if worth, let now = place.worth { Text("Worth now \(now)").font(.caption).foregroundStyle(Color.soft) }
                        }
                        .monospacedDigit().amount()
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}
