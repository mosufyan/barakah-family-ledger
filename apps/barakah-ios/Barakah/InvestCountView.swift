import SwiftUI

/// The list from the server, and one change at a time: shown before and after first, saved only on a yes.
@MainActor final class InvestCountModel: ObservableObject {
    struct Asking: Equatable { let choice: InvestCount.Choice; let change: InvestCount.Change }
    @Published private(set) var list: InvestCount.List?
    @Published private(set) var busy = false
    @Published private(set) var failed: String?
    @Published private(set) var saves = 0
    @Published var asking: Asking?
    @Published var problem: String?
    private var version: String?
    /// Counts up when another country or year is opened, so a late answer never lands there.
    private var turn = 0

    func open(_ country: String, _ year: Int) async {
        turn += 1
        let mine = turn
        if list?.country != country || list?.year != year { (list, asking) = (nil, nil) }
        do {
            let answer = try await send(InvestCount.body(country: country, year: year, today: "\(Day.today)", at: nil))
            guard mine == turn else { return }
            (list, version, failed) = (answer.invest, answer.updatedAt, nil)
        } catch is CancellationError {} catch let failure as Server.Failure where failure.status == 403 {
            if mine == turn { (list, failed) = (nil, nil) }
        } catch {
            guard mine == turn, !Task.isCancelled else { return }
            failed = Self.words(error)
        }
    }

    /// Asks what a choice would do. One that moves no figure in Family is saved at once.
    func choose(_ choice: InvestCount.Choice) { work { try await self.look(choice) } }
    func agree(_ asked: Asking) { work { try await self.keep(asked.choice, asked.change.after) } }

    private func work(_ work: @escaping () async throws -> Void) {
        guard !busy else { return }
        busy = true
        Task {
            do { try await work() } catch is CancellationError {} catch { problem = Self.words(error) }
            busy = false
        }
    }

    private func look(_ choice: InvestCount.Choice) async throws {
        guard let list else { return }
        let mine = turn
        let answer = try await send(InvestCount.body(country: list.country, year: list.year, today: "\(Day.today)", at: version, choice))
        guard mine == turn else { return }
        version = answer.updatedAt ?? version
        guard let change = answer.change else { return }
        if change.asks { asking = Asking(choice: choice, change: change) } else { try await keep(choice, change.after) }
    }

    private func keep(_ choice: InvestCount.Choice, _ after: Double, again: Bool = false) async throws {
        guard let list else { return }
        let mine = turn
        do {
            let answer = try await send(InvestCount.body(country: list.country, year: list.year, today: "\(Day.today)", at: version, choice, agreed: after))
            if mine == turn { (self.list, version) = (answer.invest, answer.updatedAt ?? version); saves += 1 }
            // Daily's version has moved, and Family's figures with it.
            await DailyStore.shared.refresh()
            await LedgerStore.shared.refresh()
        } catch let failure as Server.Failure where failure.status == 409 {
            guard mine == turn else { return }
            // Something changed meanwhile, so what was agreed to may not be what would happen: both are read again.
            let country = list.country, year = list.year
            let fresh = try await send(InvestCount.body(country: country, year: year, today: "\(Day.today)", at: nil))
            guard mine == turn else { return }
            (self.list, version) = (fresh.invest, fresh.updatedAt)
            let next = try await send(InvestCount.body(country: country, year: year, today: "\(Day.today)", at: version, choice))
            guard mine == turn, let change = next.change else { return }
            version = next.updatedAt ?? version
            if change.asks || again { asking = Asking(choice: choice, change: change) } else { try await keep(choice, change.after, again: true) }
        }
    }

    private func send(_ body: [String: Any]) async throws -> InvestCount.Answer {
        let json = String(decoding: try SafeJSON.data(body), as: UTF8.self)
        return try JSONDecoder().decode(InvestCount.Answer.self, from: try await Server.call("api/daily", method: "POST", json: json))
    }

    private static func words(_ error: Error) -> String {
        // A website from before this refuses the question without storing anything, or answers without a list.
        if error is DecodingError { return DailyStore.needsNewest }
        if let failure = error as? Server.Failure, failure.message == "Something went wrong sending that. Try again." { return DailyStore.needsNewest }
        if error is URLError { return "Check your connection, then try again." }
        return error.localizedDescription
    }
}

/// "How your investments count": each kind with its figure and choice, opening to change it.
struct InvestCountPanel: View {
    @ObservedObject var model: InvestCountModel
    let again: () -> Void
    @State private var open: Opened?
    private struct Opened: Identifiable { let id: String }

    var body: some View {
        if let list = model.list, !list.groups.isEmpty {
            Panel(title: "How your investments count") {
                Text("Each person chooses for their own Daily.").font(.footnote).foregroundStyle(Color.soft)
                VStack(spacing: 0) {
                    ForEach(list.groups) { group in
                        if group.id != list.groups.first?.id { Divider() }
                        Button { open = Opened(id: group.id) } label: { row(group) }.buttonStyle(.plain)
                            .accessibilityHint("Opens the choices for \(group.name)")
                    }
                }
            }
            .sheet(item: $open) { InvestCountSheet(model: model, kind: $0.id) }
        } else if let failed = model.failed {
            Panel(title: "How your investments count") {
                Text(failed).font(.subheadline).foregroundStyle(Color.soft)
                Button("Try again", action: again).frame(minHeight: 44)
            }
        }
    }

    private func row(_ group: InvestCount.Group) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Line(alignment: .firstTextBaseline) {
                    Text(group.name).fontWeight(.medium).multilineTextAlignment(.leading)
                    Gap()
                    Text(group.big.text).font(.headline).monospacedDigit().amount()
                }
                Line(alignment: .firstTextBaseline) {
                    Text(group.mixed ? "Mixed" : group.countText).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Gap()
                    Text(group.big.label)
                }
                .font(.footnote).foregroundStyle(Color.soft)
                InvestUnder(group: group)
            }
            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7)).accessibilityHidden(true)
        }
        .padding(.vertical, 12).contentShape(.rect).accessibilityElement(children: .combine)
    }
}

/// The figure that is not the big one, and the gain.
private struct InvestUnder: View {
    let group: InvestCount.Group

    var body: some View {
        if let under = group.under { Text("\(under.label) \(under.text)").font(.footnote).foregroundStyle(Color.soft).monospacedDigit() }
        if let waiting = group.waiting { Text("\(waiting.label) \(waiting.text)").font(.footnote).foregroundStyle(Color.soft).monospacedDigit() }
        if let gain = group.gain { InvestGain(word: gain.word, text: gain.text).font(.footnote) }
    }
}

/// "Gain $500 (6.3%)" with its arrow. At the largest text each part has its own line, so an amount is never cut in two.
struct InvestGain: View {
    let word: String
    let text: String
    var share: String?
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let up = word == "Gain", down = word == "Loss"
        let parts = [word, up || down ? text : nil, share.map { "(\($0))" }].compactMap { $0 }
        HStack(alignment: .firstTextBaseline, spacing: 4) {
            if up || down { Image(systemName: up ? "arrow.up" : "arrow.down").imageScale(.small).accessibilityHidden(true) }
            if typeSize.isAccessibilitySize {
                VStack(alignment: .leading, spacing: 0) { ForEach(parts, id: \.self) { Text($0).lineLimit(1).minimumScaleFactor(0.5) } }
            } else { Text(parts.joined(separator: " ")) }
        }
        .monospacedDigit().fontWeight(.semibold).foregroundStyle(up ? Color("Good") : down ? Color("Bad") : Color.primary).accessibilityElement(children: .combine)
    }
}

/// One kind: what counts, what Family shows, and a wallet that differs.
private struct InvestCountSheet: View {
    @ObservedObject var model: InvestCountModel
    let kind: String
    @Environment(\.dismiss) private var dismiss

    private var group: InvestCount.Group? { model.list?.groups.first { $0.kind == kind } }

    var body: some View {
        NavigationStack {
            Form {
                if let group, let list = model.list {
                    Group {
                        Section {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(group.big.label).font(.footnote).foregroundStyle(Color.soft)
                                Text(group.big.text).font(.system(.largeTitle, design: .serif, weight: .medium)).minimumScaleFactor(0.6).monospacedDigit().amount()
                                InvestUnder(group: group)
                            }
                            .padding(.vertical, 4).accessibilityElement(children: .combine)
                            notes(group.notes)
                        }
                        Section {
                            ForEach(InvestCount.counts.filter { group.choices.contains($0.id) }, id: \.id) { one in
                                choice(one.name, one.hint, on: group.count == one.id, again: group.mixed, suggested: group.suggest == one.id) { model.choose(.count(kind: kind, one.id)) }
                            }
                        } header: { SoftTitle(words: group.mixed ? "Count in \(String(list.year)): Mixed" : "Count in \(String(list.year))") }
                        if group.canShow {
                            Section("Show in Family") {
                                choice("What I invested", nil, on: group.show != "worth") { model.choose(.show(kind: kind, "invested")) }
                                choice("Today’s worth", "Everyone in Family sees this group’s total. Never wallet names or balances.", on: group.show == "worth") { model.choose(.show(kind: kind, "worth")) }
                            }
                        }
                        ForEach(group.wallets) { wallet in
                            Section {
                                one(wallet, group)
                                ForEach(wallet.cash ?? []) { CashField(model: model, wallet: wallet.id, currency: wallet.currency.flatMap(Money.init(rawValue:)) ?? Land.of(list.country).money, cash: $0) }
                                if wallet.unsure == true { ForEach(wallet.notes ?? [], id: \.self) { Label($0, systemImage: "exclamationmark.circle.fill").font(.footnote).labelStyle(HintStyle()) } } else { notes(wallet.notes) }
                            } header: { if wallet.id == group.wallets.first?.id { SoftTitle(words: "One wallet can be different") } }
                        }
                    }
                    .listRowBackground(Color.card)
                }
            }
            .disabled(model.busy)
            .overlay { if model.busy { ProgressView().controlSize(.large).padding(24).background(.regularMaterial, in: .rect(cornerRadius: 20, style: .continuous)) } }
            .scrollDismissesKeyboard(.interactively)
            .page(group?.name ?? "")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() }.disabled(model.busy) } }
            .sensoryFeedback(.success, trigger: model.saves)
            .onChange(of: model.saves) { AccessibilityNotification.Announcement("Saved").post() }
            .onChange(of: group == nil) { _, gone in if gone { dismiss() } }
            .alert("Change investments in \(String(model.list?.year ?? Day.today.year))?", isPresented: Binding(get: { model.asking != nil }, set: { if !$0 { model.asking = nil } }), presenting: model.asking) { asked in
                Button("Yes, change it") { model.agree(asked) }
                Button("Cancel", role: .cancel) {}
            } message: { Text($0.change.words) }
            .alert("Not changed", isPresented: Binding(get: { model.problem != nil }, set: { if !$0 { model.problem = nil } })) { Button("OK") {} } message: { Text(model.problem ?? "") }
        }
    }

    private func notes(_ notes: [String]?) -> some View {
        ForEach(notes ?? [], id: \.self) { Text($0).font(.footnote).foregroundStyle(Color.soft) }
    }

    private func choice(_ name: String, _ hint: String?, on: Bool, again: Bool = false, suggested: Bool = false, _ pick: @escaping () -> Void) -> some View {
        // While a wallet differs, the group's own choice can be tapped again to bring every wallet along.
        Button { if !on || again { pick() } } label: {
            HStack(spacing: 12) {
                Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(Color.brand).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).foregroundStyle(Color.primary)
                    if suggested { Text("Suggested").font(.footnote.weight(.semibold)).foregroundStyle(Color.brand) }
                    if let hint { Text(hint).font(.footnote).foregroundStyle(Color.soft) }
                }
                Spacer(minLength: 0)
            }
            .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain).accessibilityElement(children: .combine).accessibilityAddTraits(on ? .isSelected : [])
    }

    private func one(_ wallet: InvestCount.Wallet, _ group: InvestCount.Group) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Line(alignment: .firstTextBaseline) { Text(wallet.name).fontWeight(.medium); Gap(); Text(wallet.text).monospacedDigit().amount() }.accessibilityElement(children: .combine)
            if let label = wallet.label, !label.isEmpty { Text(label).font(.footnote).foregroundStyle(Color.soft) }
            Picker("How \(wallet.name) counts", selection: Binding(get: { wallet.own ? wallet.count : "" }, set: { new in
                if new != (wallet.own ? wallet.count : "") { model.choose(.wallet(id: wallet.id, new.isEmpty ? nil : new)) }
            })) {
                Text("Same as the group").tag("")
                ForEach(InvestCount.counts.filter { group.choices.contains($0.id) }, id: \.id) { Text($0.name).tag($0.id) }
            }
            .pickerStyle(.menu).labelsHidden().tint(Color.brand).padding(.leading, -12)
        }
        .padding(.vertical, 2)
    }
}

/// Something still to do, in amber beside its words.
private struct HintStyle: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) { configuration.icon.foregroundStyle(Color(red: 0.87, green: 0.63, blue: 0.2)).accessibilityHidden(true); configuration.title }
    }
}

/// "Cash in it on 1 Jan 2026". Left empty it stays unknown, never zero.
private struct CashField: View {
    @ObservedObject var model: InvestCountModel
    let wallet: String
    let currency: Money
    let cash: InvestCount.Cash
    @State private var typed: String
    @FocusState private var focused: Bool

    init(model: InvestCountModel, wallet: String, currency: Money, cash: InvestCount.Cash) {
        (self.model, self.wallet, self.currency, self.cash) = (model, wallet, currency, cash)
        _typed = State(initialValue: cash.amount.map { Typed.text($0, currency) } ?? "")
    }

    private var was: String { cash.amount.map { Typed.text($0, currency) } ?? "" }

    var body: some View {
        let amount = Typed.value(typed, currency)
        VStack(alignment: .leading, spacing: 8) {
            Line { Text(cash.label); Gap(); AmountField(label: cash.label, currency: currency, typed: $typed, empty: "Amount", focused: $focused) }
            if let suggest = cash.suggest, let words = cash.suggestText, typed.isEmpty, cash.amount == nil {
                Button(words) { focused = false; model.choose(.cash(id: wallet, year: cash.year, suggest)) }
                    .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
            }
            if typed != was {
                Button("Save") { focused = false; model.choose(.cash(id: wallet, year: cash.year, typed.isEmpty ? nil : amount)) }
                    .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand).disabled(!typed.isEmpty && (amount ?? -1) < 0)
            }
        }
        .toolbar { if focused { SumKeys(typed: $typed, currency: currency) { focused = false } } }
        .onChange(of: cash) { typed = was }
    }
}

/// What someone chose to show everyone: a kind's worth today. Totals never use it.
struct InvestWorthPanel: View {
    let worths: [InvestCount.Worth]

    var body: some View {
        Panel(title: "Today’s worth") {
            ForEach(worths) { one in
                VStack(alignment: .leading, spacing: 4) {
                    Line(alignment: .firstTextBaseline) {
                        Text(one.name).fontWeight(.medium)
                        Gap()
                        Text(one.worthText).font(.headline).monospacedDigit().amount()
                    }
                    Text(one.investedText).font(.footnote).foregroundStyle(Color.soft).monospacedDigit()
                    if let gain = one.gain { InvestGain(word: gain.word, text: gain.text).font(.footnote) }
                }
                .accessibilityElement(children: .combine)
            }
            Text("Totals always use what was invested.").font(.footnote).foregroundStyle(Color.soft)
        }
    }
}
