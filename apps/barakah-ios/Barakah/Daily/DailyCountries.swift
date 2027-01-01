import SwiftUI

/// One of someone's countries, or all of them together. With one country there is nothing to choose.
struct CountrySwitch: View {
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let list = daily.sums.countries
        let chosen = Binding(get: { daily.sums.country ?? "" }, set: { daily.choose($0.isEmpty ? nil : $0) })
        if list.count > 1 {
            CountryPills(choices: [("", "All countries", "All countries")] + list.map { ($0, Land.of($0).flagged, Land.of($0).flagged) }, choice: chosen)
            .accessibilityElement(children: .contain).accessibilityLabel("Country")
        }
    }
}

/// With every country together, the rates behind the totals. Sits at the end of the page.
struct RatesNote: View {
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let list = daily.sums.countries
        if list.count > 1, daily.sums.country == nil {
            let codes = Array(Set(list.map { Land.of($0).money })).filter { $0 != .usd }.sorted { $0.rawValue < $1.rawValue }
            if !codes.isEmpty {
                // With every country together, the rates behind the totals.
                Text(Self.words(daily.sums.rates, codes, Set(daily.book.entries.map(\.date.year))))
                    .font(.caption).foregroundStyle(Color.soft).multilineTextAlignment(.center).frame(maxWidth: .infinity)
            }
        }
    }

    /// "1 USD = ₹90 INR today. 2025 uses ₹88.7 INR, as set in Currencies and rates." Only years with something in them.
    static func words(_ rates: Rates, _ codes: [Money], _ used: Set<Int>) -> String {
        func say(_ from: Rates, _ list: [Money]) -> String {
            list.map { money in
                let rate = from[money]
                return money.symbol.trimmingCharacters(in: .whitespaces) + rate.formatted(.number.precision(.fractionLength(0...(rate < 10 ? 4 : 2)))) + " " + money.rawValue
            }.joined(separator: ", ")
        }
        let set = rates.years.filter { used.contains($0.key) }.sorted { $0.key > $1.key }.compactMap { year, own -> String? in
            // A year at today's rate needs no words of its own.
            let list = codes.filter { (own[$0.rawValue] ?? 0) > 0 }, words = say(Rates(own), list)
            return list.isEmpty || words == say(rates, list) ? nil : "\(String(year)) uses \(words)"
        }
        let others = used.contains { year in codes.contains { (rates.years[year]?[$0.rawValue] ?? 0) <= 0 } }
        return "1 USD = \(say(rates, codes)) today." + (set.isEmpty ? "" : " \(set.joined(separator: "; ")), as set in Currencies and rates.")
            + (others ? " \(set.isEmpty ? "A month" : "Any other month") that has ended uses its own average." : "")
    }
}

/// With every country together, the currency the totals are in. A tap shows the next one, as on Year.
struct MoneyButton: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var problem: String?

    var body: some View {
        let all = Array(NSOrderedSet(array: daily.sums.countries.map { Land.of($0).money.rawValue })) as? [String] ?? []
        if all.count > 1, daily.sums.country == nil, daily.isOwn, let now = all.firstIndex(of: daily.book.settings.currency.rawValue) ?? Optional(0),
           let next = Money(rawValue: all[(now + 1) % all.count]) {
            let sign = daily.book.settings.currency.symbol.trimmingCharacters(in: .whitespaces)
            Button {
                let rates = daily.sums.rates
                do { try daily.changeNow { $0.show(in: next, rates) } } catch { problem = error.localizedDescription }
            } label: {
                Text(sign.isEmpty ? daily.book.settings.currency.rawValue : sign).font(sign.count > 2 ? .footnote.weight(.bold) : .body.weight(.bold))
                    .frame(minWidth: 34, minHeight: 34).padding(.horizontal, 4)
            }
            .tint(.white)
            .sensoryFeedback(.selection, trigger: daily.book.settings.currency)
            .accessibilityLabel("Show amounts in \(next.name)")
            .alert("Not changed", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) { Button("OK") {} } message: { Text(problem ?? "") }
        }
    }
}

/// A few choices beside each other. More open as a list.
struct CountryPills: View {
    /// The id, the name in a list, and a shorter one for the pill.
    let choices: [(id: String, name: String, short: String)]
    @Binding var choice: String

    var body: some View {
        if choices.count <= 4 {
            Segments(choices: choices.map { ($0.id, $0.short) }, choice: $choice)
        } else {
            Menu {
                Picker("Country", selection: $choice) { ForEach(choices, id: \.id) { Text($0.name).tag($0.id) } }
            } label: {
                HStack(spacing: 6) {
                    Text(choices.first { $0.id == choice }?.name ?? "").lineLimit(1)
                    Image(systemName: "chevron.up.chevron.down").font(.footnote).accessibilityHidden(true)
                }
                .font(.subheadline.weight(.semibold)).foregroundStyle(.white).padding(.horizontal, 16)
                .frame(maxWidth: .infinity, minHeight: 44).background(.black.opacity(0.22), in: .capsule)
            }
            .sensoryFeedback(.selection, trigger: choice)
        }
    }
}

/// The household's countries, for the yearly pages. With one there is nothing to choose.
struct HomeSwitch: View {
    @EnvironmentObject private var store: LedgerStore
    /// Adds all of them together, as "".
    var all = false
    @Binding var choice: String

    var body: some View {
        let homes = store.homes
        if homes.homes.count > 1 {
            CountryPills(choices: (all ? [("", homes.together, homes.together)] : []) + homes.homes.map { ($0.id, "\($0.flag) \($0.name)", "\($0.flag) \($0.name)") }, choice: $choice)
                .accessibilityElement(children: .contain).accessibilityLabel("Country")
        }
    }
}

/// The countries of the household's Family page.
struct HouseholdCountries: View {
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @State private var chosen = LedgerStore.shared.homes.homes.map(\.id)
    @State private var problem: String?

    private func years(_ code: String) -> [String] { store.homes.homes.first { $0.id == code }?.years ?? [] }

    var body: some View {
        NavigationStack {
            Form {
                SwiftUI.Group {
                    if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                    CountryRows(
                        chosen: $chosen, most: store.homes.most,
                        note: "Choose every country your family earns, spends or invests in. Each one gets its own lists in its own currency. A country stays while it has transactions or an investment target.",
                        detail: { years($0).isEmpty ? "" : "used in \(years($0).joined(separator: ", "))" }, locked: { !years($0).isEmpty })
                }
                .listRowBackground(Color.card)
            }
            .disabled(store.saving).scrollDismissesKeyboard(.interactively).page("Your countries")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(store.saving) }
                ToolbarItem(placement: .confirmationAction) {
                    if store.saving { ProgressView() } else { Button("Save", action: save).fontWeight(.semibold).disabled(chosen.isEmpty) }
                }
            }
            .interactiveDismissDisabled(store.saving)
        }
    }

    private func save() {
        let list = chosen, before = Set(store.homes.homes.map(\.id))
        guard list != store.homes.homes.map(\.id) else { return dismiss() }
        problem = nil
        Task {
            // A new country starts with today's rate. Without an answer it can be set on Total.
            let new = list.filter { !before.contains($0) }.map { Land.of($0).money }.contains { $0 != .usd && $0 != .inr }
            let rates = new ? await store.todaysRates() : [:]
            do {
                try await store.save(.ledger("homes", ["homes": list, "rates": rates]))
                if let added = list.first(where: { !before.contains($0) }) { UserDefaults.standard.set(added, forKey: "country") }
                dismiss()
            } catch { problem = error.localizedDescription }
        }
    }
}

/// The chosen countries, then every other one with a search.
struct CountryRows: View {
    @Binding var chosen: [String]
    var most = 40
    let note: String
    /// What a country is used for, such as "2 wallets".
    let detail: (String) -> String
    let locked: (String) -> Bool
    @State private var search = ""

    var body: some View {
        let words = search.trimmingCharacters(in: .whitespaces)
        let found = Land.all.filter { country in
            !chosen.contains(country.code) && (words.isEmpty || [country.name, country.short, country.money.rawValue, country.money.name].contains { $0.localizedStandardContains(words) })
        }
        Section { ForEach(chosen, id: \.self) { row(Land.of($0)) } } header: { Text("Chosen").foregroundStyle(Color.soft) } footer: { Quiet { Text(note) } }
        Section("More countries") {
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass").foregroundStyle(Color.soft).accessibilityHidden(true)
                TextField("Search countries or currencies", text: $search).submitLabel(.search).autocorrectionDisabled()
                if !search.isEmpty {
                    Button { search = "" } label: { Image(systemName: "xmark.circle.fill").foregroundStyle(Color.soft).frame(width: 44, height: 44).contentShape(.rect) }
                        .buttonStyle(.plain).accessibilityLabel("Clear search")
                }
            }
            if chosen.count >= most { Text("That is the most: \(most) countries.").foregroundStyle(Color.soft) } else {
                ForEach(found) { row($0) }
                if found.isEmpty { Text("No country by that name.").foregroundStyle(Color.soft) }
            }
        }
    }

    private func row(_ country: Land) -> some View {
        let detail = detail(country.code)
        return Toggle(isOn: Binding(get: { chosen.contains(country.code) }, set: { on in
            chosen.removeAll { $0 == country.code }
            if on { chosen.append(country.code) }
        })) {
            HStack(spacing: 12) {
                Text(country.flag).font(.title2).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text(country.name)
                    Text(country.money.name + (detail.isEmpty ? "" : ", \(detail)")).font(.footnote).foregroundStyle(Color.soft)
                }
            }
        }
        .disabled(locked(country.code) && chosen.contains(country.code))
    }
}

/// Which countries someone keeps money in.
struct CountriesForm: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var chosen = DailyStore.shared.sums.countries

    private func used(_ code: String) -> Int { daily.book.wallets.filter { $0.place == code }.count }
    private func locked(_ code: String) -> Bool { used(code) > 0 || daily.book.budget.sections.contains { $0.country == code } }

    var body: some View {
        DailySheet(title: "Your countries", ready: !chosen.isEmpty) {
            let list = Array(chosen.prefix(40)), rates = daily.sums.rates
            return { book in
                if !book.wallets.isEmpty || !book.budget.sections.isEmpty { book.settle(rates) }
                // Someone starting out sees totals in the money of the country they chose.
                else if book.entries.isEmpty { book.settings.currency = Land.of(list[0]).money }
                book.settings.countries = list
            }
        } content: {
            CountryRows(
                chosen: $chosen,
                note: "Daily shows each country in its own currency, and all of them together." + (chosen.contains(where: locked) ? " A country stays while it has wallets or budget limits." : ""),
                detail: { let count = used($0); return count == 0 ? "" : "\(count) wallet\(count == 1 ? "" : "s")" }, locked: locked)
        }
    }
}
