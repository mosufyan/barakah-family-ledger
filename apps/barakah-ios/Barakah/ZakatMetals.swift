import SwiftUI

/// Gold and silver by country, with how each is counted.
struct ZakatMetalsPage: View {
    typealias Row = LedgerCore.Zakat.Savings.Metals.Row
    let data: LedgerCore.Zakat, said: LedgerCore.Zakat.Savings
    let act: ZakatActions
    @EnvironmentObject private var store: LedgerStore

    private var metals: LedgerCore.Zakat.Savings.Metals { said.metals }

    var body: some View {
        ZakatSheet(title: "Gold and silver", line: "Counts for Zakat", total: metals.total, words: words) {
            price
            card("Gold", "gold", metals.gold)
            card("Silver", "silver", metals.silver)
            if act.canEdit {
                Panel {
                    ActionRow(name: "Add gold", icon: "plus.circle.fill") { act.add("gold") }
                    Divider()
                    ActionRow(name: "Add silver", icon: "plus.circle.fill") { act.add("silver") }
                    Divider()
                    ActionRow(name: "Add gold jewelry", icon: "plus.circle.fill") { act.add("gold-jewelry") }
                }
            }
            ZakatNotes(notes: said.about.metals)
        }
    }

    private var words: String {
        let from = Set(metals.rows.map(\.from).filter { !$0.isEmpty }).sorted()
        return from.isEmpty ? (metals.rows.isEmpty ? "Nothing added yet" : "Weight, price and the share you count") : "Weights copied from \(from.joined(separator: " and "))"
    }

    private var price: some View {
        Panel(title: "Price per gram") {
            pure("gold", "Gold", "1 gram, 24 karat", "sparkles", "#A97418")
            pure("silver", "Silver", "1 gram", "circle.hexagongrid.fill", "#5E7FB0")
            if metals.rows.contains(where: \.ownPrice) { Text("Your own prices stay as you typed them.").font(.footnote).foregroundStyle(Color.soft) }
            if let day = Day(data.rules.pricedOn)?.local, !data.rules.nisab.isEmpty {
                Text("The price of \(data.rules.nisab) was looked up on \(day.formatted(date: .long, time: .omitted)).").font(.footnote).foregroundStyle(Color.soft)
            }
            if act.canEdit, metals.rows.contains(where: { $0.grams > 0 && !$0.ownPrice }) {
                Button(action: act.price) {
                    HStack { Label("Update the price", systemImage: "arrow.clockwise").fontWeight(.semibold); Spacer(); if act.pricing { ProgressView() } }.frame(minHeight: 44).contentShape(.rect)
                }
                .disabled(act.pricing || store.saving)
            }
        }
    }

    /// What a gram of the pure metal counts at now, from the weights that follow the live price.
    @ViewBuilder private func pure(_ metal: String, _ name: String, _ note: String, _ icon: String, _ color: String) -> some View {
        if let row = data.assets.first(where: { $0.metal && $0.pureMetal == metal && $0.grams > 0 && $0.rate > 0 && $0.ownPrice != true }) {
            let rate = metal == "gold" ? row.rate * 24 / (Double(row.karat) ?? 24) : row.rate
            HStack(spacing: 12) {
                Badge(icon: icon, color: color)
                Line(spacing: 6) {
                    VStack(alignment: .leading, spacing: 2) { Text(name); Text(note).font(.caption).foregroundStyle(Color.soft) }
                    Gap()
                    Text(MetalForm.money(rate, row.currency)).fontWeight(.semibold).monospacedDigit().amount().contentTransition(.numericText())
                }
            }
            .accessibilityElement(children: .combine)
        }
    }

    private func card(_ title: String, _ metal: String, _ total: String?) -> some View {
        let rows = metals.rows.filter { $0.metal == metal }
        return TotalPanel(title: title, total: total ?? "") {
            if rows.isEmpty { Text("None added.").font(.subheadline).foregroundStyle(Color.soft) }
            ForEach(Array(rows.enumerated()), id: \.offset) { index, row in
                if index > 0 { Divider() }
                let asset = data.assets.first { $0.category == row.category && $0.saved == row.id }
                LandRow(flag: row.flag, name: [row.name, row.category == metal ? "" : "jewelry"].filter { !$0.isEmpty }.joined(separator: ", "), value: row.counts) {
                    if row.grams > 0 {
                        SubRow(name: "Weight", note: row.karat, value: "\(row.grams.formatted()) g")
                        if row.newGrams > 0 { SubRow(name: "Bought since last Ramadan", note: said.countsNew ? "Counts too" : "Not counted until next year", value: "\(row.newGrams.formatted()) g") }
                        SubRow(name: "Full value", note: "\((said.countsNew ? row.grams : row.grams - row.newGrams).formatted()) g × \(row.price)\(row.ownPrice ? ", your own price" : "")", value: row.full)
                        SubRow(name: "Count", note: "Of the full value", value: "\(row.percent.formatted())%")
                    }
                    SubRow(name: "Counts for Zakat", value: row.counts, strong: true)
                    SubRow(name: "Zakat on it", value: row.zakat, strong: true)
                    if let notes = asset?.notes, !notes.isEmpty { Text(notes).font(.footnote).foregroundStyle(Color.soft) }
                }
                if act.canEdit, let asset { ActionRow(name: "Change \(rows.count > 1 && !asset.label.isEmpty ? asset.label.lowercased() : title.lowercased())", icon: "pencil") { act.edit(asset) } }
            }
        }
    }
}

/// One weight of gold or silver: how much there is, at which price, and how much of it counts.
struct MetalForm: View {
    let asset: LedgerCore.Asset
    let data: LedgerCore.Zakat
    /// There is one of this kind already, and this is a second.
    let another: Bool
    let remove: (LedgerCore.Asset) -> Void
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @State private var grams: String
    @State private var fresh: String
    @State private var karat: String
    @State private var percent: Double
    @State private var own: Bool
    /// One's own price for a gram of this very karat.
    @State private var typed: String
    /// Today's price of the pure metal, when it was looked up just now.
    @State private var pure: Double?
    @State private var currency: String
    @State private var country: String
    @State private var notes: String
    @State private var looking = false
    @State private var problem: String?
    @FocusState private var focused: Bool

    init(asset: LedgerCore.Asset, data: LedgerCore.Zakat, another: Bool, remove: @escaping (LedgerCore.Asset) -> Void) {
        (self.asset, self.data, self.another, self.remove) = (asset, data, another, remove)
        func text(_ number: Double) -> String { number > 0 ? number.formatted(.number.grouping(.never).precision(.fractionLength(0...2))) : "" }
        _grams = State(initialValue: text(asset.grams))
        _fresh = State(initialValue: text(asset.newGrams ?? 0))
        _karat = State(initialValue: asset.karat.isEmpty ? "24" : asset.karat)
        _percent = State(initialValue: asset.percent)
        _own = State(initialValue: asset.ownPrice == true)
        _typed = State(initialValue: asset.ownPrice == true ? text(asset.rate) : "")
        _currency = State(initialValue: asset.currency)
        _country = State(initialValue: asset.country.isEmpty ? (LedgerStore.shared.homes.homes.first { $0.currency == asset.currency } ?? LedgerStore.shared.homes.homes.first)?.id ?? "US" : asset.country)
        _notes = State(initialValue: asset.notes)
    }

    private var isGold: Bool { asset.pureMetal == "gold" }
    private var weight: Double { EntryForm.amount(grams) ?? 0 }
    private var bought: Double { EntryForm.amount(fresh) ?? 0 }
    private var counting: Bool { data.savings?.countsNew == true }

    /// The live price for this karat. Until it is looked up again, the one it was saved with.
    private var live: Double? {
        if let pure { return try? store.core.metal(asset.pureMetal, pureRate: pure, karat: karat, grams: 1, percent: 100).rate }
        return asset.ownPrice != true && asset.rate > 0 && karat == asset.karat && currency == asset.currency ? asset.rate : nil
    }
    private var rate: Double? { own ? EntryForm.amount(typed).flatMap { $0 > 0 ? $0 : nil } : live }

    /// "silver" leaves a price as it is: it is already for the right karat.
    private func metal(_ grams: Double, _ percent: Double) -> LedgerCore.Metal? {
        guard let rate, grams >= 0 else { return nil }
        return try? store.core.metal("silver", pureRate: rate, karat: karat, grams: grams, percent: percent)
    }
    /// What is saved: without the grams bought since last Ramadan. The shared rules add those where new money counts.
    private var saved: LedgerCore.Metal? { weight > 0 && bought <= weight ? metal(weight - bought, percent) : nil }
    private func shown(_ percent: Double) -> Double? { weight > 0 && bought <= weight ? metal(counting ? weight : weight - bought, percent)?.amount : nil }

    private var countries: [String] { let all = store.homes.homes.map(\.id); return all.contains(country) ? all : all + [country] }
    private var currencies: [String] { let all = store.homes.currencies.map(\.id); return all.contains(currency) ? all : all + [currency] }
    private func money(_ amount: Double?) -> String { amount.map { Self.money($0, currency) } ?? "–" }

    /// Rupees are grouped in lakhs, as everywhere else in the app.
    static func money(_ number: Double, _ currency: String) -> String {
        (Money(rawValue: currency) ?? .usd).symbol + number.formatted(.number.precision(.fractionLength(2)).locale(Locale(identifier: currency == "INR" ? "en_IN" : "en_US")))
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    VStack(spacing: 4) {
                        Text(shown(percent).map { Self.money($0, currency) } ?? Self.money(0, currency)).font(.system(size: 48, weight: .medium, design: .serif)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5).contentTransition(.numericText())
                        Text("Zakat on it: \(Self.money((shown(percent) ?? 0) * data.ratePart, currency))").font(.subheadline).foregroundStyle(Color.soft).monospacedDigit()
                    }
                    .frame(maxWidth: .infinity).listRowBackground(Color.clear).accessibilityElement(children: .combine)
                    .animation(Motion.or(.snappy), value: shown(percent))
                }
                Group {
                    Section("How much you have") {
                        number("Weight", $grams, unit: "grams", label: "Weight in grams")
                        if isGold { Picker("Purity", selection: $karat) { ForEach(data.karats) { Text($0.label).tag($0.id) } } }
                        number("Bought since last Ramadan", $fresh, unit: "grams", label: "Grams bought since last Ramadan", note: bought > weight ? "More than the whole weight" : counting ? "Counts too, as you chose" : "Not counted until next year")
                    }
                    prices
                    Section("How much to count") {
                        NavigationLink { MetalShares(percent: $percent, was: asset.isThere ? asset.percent : nil, grams: weight, value: { shown($0).map { Self.money($0, currency) } }) } label: {
                            Line { Text("Count"); Gap(); Text("\(percent.formatted())% of the price").foregroundStyle(Color.brand) }
                        }
                        LabeledContent("Full value") { Text(money(shown(100))).monospacedDigit() }
                        LabeledContent { Text(money(shown(percent))).monospacedDigit().foregroundStyle(Color.primary) } label: { Text("Counts for Zakat") }.fontWeight(.semibold)
                    }
                    Section {
                        Picker("Where it is", selection: $country) { ForEach(countries, id: \.self) { Text(Land.of($0).flagged).tag($0) } }
                        Picker("Currency", selection: $currency) { ForEach(currencies, id: \.self) { Text($0 == "USD" ? "US dollars" : $0 == "INR" ? "Indian rupees" : Money(rawValue: $0)?.name ?? $0).tag($0) } }
                        TextField("Note", text: $notes).focused($focused)
                    }
                    if asset.isThere { Section { Button("Delete", role: .destructive) { dismiss(); DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { remove(asset) } } } }
                    if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                }
                .listRowBackground(Color.card)
            }
            .scrollDismissesKeyboard(.interactively)
            .page(asset.label)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if store.saving { ProgressView() } else { Button("Save", action: save).fontWeight(.semibold).disabled(saved == nil) }
                }
                ToolbarItemGroup(placement: .keyboard) { if focused { Spacer(); Button("Done") { focused = false } } }
            }
            .interactiveDismissDisabled(store.saving)
            .onChange(of: currency) { pure = nil; typed = ""; if !own { lookUp() } }
            .onChange(of: karat) { if pure == nil, !own { lookUp() } }
            .onChange(of: own) { if live == nil { lookUp() } }
            .onAppear { if live == nil, !looking { lookUp() } }
        }
    }

    private var prices: some View {
        Section {
            Picker("Price", selection: $own) { Text("Live price").tag(false); Text("My own price").tag(true) }.pickerStyle(.segmented).labelsHidden().padding(.vertical, 4)
            if own { number("Your price", $typed, unit: nil, label: "Your price for a gram", note: isGold ? "For 1 gram of your \(karat) karat gold" : "For 1 gram of your silver") }
            LabeledContent(own ? "Live price, to compare" : isGold ? "Gold, \(karat) karat" : "Silver") {
                if looking { ProgressView() } else { Text(money(live)).monospacedDigit() }
            }
            if !own { Button { lookUp() } label: { Label("Update the price", systemImage: "arrow.clockwise") }.disabled(looking) }
        } header: { SoftTitle(words: "Price per gram") } footer: { Quiet {
            Text(own ? "Use your jeweller’s price, for example. It stays until you change it or choose the live price." : "From xaus.com\(pure == nil ? "" : ", updated today"). Nothing about your household is sent.")
        } }
    }

    private func number(_ name: String, _ text: Binding<String>, unit: String?, label: String, note: String = "") -> some View {
        Line {
            VStack(alignment: .leading, spacing: 2) {
                Text(name)
                if !note.isEmpty { Text(note).font(.caption).foregroundStyle(Color.soft) }
            }
            .fixedSize(horizontal: false, vertical: true)
            Gap()
            HStack(spacing: 4) {
                if unit == nil { Text((Money(rawValue: currency) ?? .usd).symbol).foregroundStyle(Color.soft).accessibilityHidden(true) }
                TextField("0", text: text).keyboardType(.decimalPad).multilineTextAlignment(.trailing).monospacedDigit().focused($focused).frame(minWidth: 60).accessibilityLabel(label)
                    .onChange(of: text.wrappedValue) { _, now in let clean = EntryForm.clean(now); if clean != now { text.wrappedValue = clean } }
                if let unit { Text(unit).foregroundStyle(Color.soft).accessibilityHidden(true) }
            }
        }
    }

    private func lookUp() {
        guard !looking else { return }
        looking = true
        problem = nil
        let asked = currency, perDollar = (try? store.core.rate(store.year, currency: asked).rate) ?? (Money(rawValue: asked) ?? .usd).about
        Task {
            do {
                let price = try await MetalPrice.perGram(asset.pureMetal, currency: asked, perDollar: perDollar)
                if asked == currency { pure = price }
            } catch { if !own { problem = "Could not look up today’s price. Check your connection, or type your own price." } }
            looking = false
            if asked != currency { lookUp() }
        }
    }

    private func save() {
        guard let saved else { return }
        focused = false
        var payload: [String: Any] = [
            "category": asset.category, "label": asset.label, "amount": saved.amount, "currency": currency, "country": country, "notes": notes,
            "counts": asset.ownCounts.map { $0 as Any } ?? NSNull(), "grams": weight, "newGrams": bought, "ownPrice": own,
            "liveRatePerGram": saved.rate, "adjustedRatePerGram": saved.adjusted, "adjustPercent": percent, "karat": karat,
        ]
        if asset.isThere { payload["id"] = asset.saved } else if another { payload["another"] = true }
        problem = nil
        Task {
            do {
                try await store.save(.ledger(asset.isThere ? "zakat_asset_edit" : "zakat_asset_add", payload))
                dismiss()
            } catch { problem = error.localizedDescription }
        }
    }
}

/// How much of the price counts: the usual shares with what each comes to, or any number from 1 to 100.
private struct MetalShares: View {
    @Binding var percent: Double
    /// The share it was saved with.
    let was: Double?
    let grams: Double
    let value: (Double) -> String?
    @State private var typed = ""
    @FocusState private var focused: Bool

    private var isOwn: Bool { !ZakatMine.shares.contains(percent) }

    var body: some View {
        Form {
            Section {
                ForEach(ZakatMine.shares, id: \.self) { share in
                    Button { percent = share; typed = ""; focused = false } label: {
                        row("\(Int(share))%", share == 100 ? "The full price" : share == was ? "What you chose before" : "", value(share) ?? "", on: percent == share)
                    }
                    .buttonStyle(.plain).accessibilityAddTraits(percent == share ? .isSelected : [])
                }
                Button { focused = true } label: { row("Your own percentage", "Type any number from 1 to 100", isOwn ? value(percent) ?? "" : "", on: isOwn) }
                    .buttonStyle(.plain).accessibilityAddTraits(isOwn ? .isSelected : [])
                HStack {
                    Spacer()
                    TextField("e.g. 72", text: $typed).keyboardType(.decimalPad).multilineTextAlignment(.trailing).focused($focused).frame(maxWidth: 110).accessibilityLabel("Your own percentage")
                        .onChange(of: typed) { _, now in
                            let clean = EntryForm.clean(now)
                            if clean != now { typed = clean }
                            if let given = ZakatMine.percent(EntryForm.amount(clean)) { percent = given }
                        }
                    Text("%").foregroundStyle(Color.soft)
                }
                if !typed.isEmpty, ZakatMine.percent(EntryForm.amount(typed)) == nil { Text("Type a number from 1 to 100.").font(.footnote).foregroundStyle(Color("Bad")) }
            } header: { SoftTitle(words: grams > 0 ? "For your \(grams.formatted()) grams" : "How much of the price") } footer: { Quiet {
                Text("Many people count less than the full price because a jeweller pays less when you sell. Ask a scholar you trust.")
            } }
            .listRowBackground(Color.card)
        }
        .page("How much to count")
        .toolbar { ToolbarItemGroup(placement: .keyboard) { if focused { Spacer(); Button("Done") { focused = false } } } }
        .onAppear { if isOwn { typed = percent.formatted(.number.grouping(.never)) } }
        .sensoryFeedback(.selection, trigger: percent)
    }

    private func row(_ name: String, _ note: String, _ value: String, on: Bool) -> some View {
        HStack(spacing: 12) {
            Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(Color.brand).accessibilityHidden(true)
            Line(spacing: 6) {
                VStack(alignment: .leading, spacing: 2) { Text(name); if !note.isEmpty { Text(note).font(.caption).foregroundStyle(Color.soft) } }
                Gap()
                Text(value).fontWeight(.semibold).monospacedDigit().amount()
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .frame(minHeight: 44).contentShape(.rect).accessibilityElement(children: .combine)
    }
}
