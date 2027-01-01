import SwiftUI

/// "Currencies and rates": each year's own exchange rates, one row for each currency, so every country adds up to one total.
struct RatesView: View {
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var editing: LedgerCore.RatesPage.Rate?
    @State private var typed = ""
    @State private var search = ""

    private var data: LedgerCore.RatesPage? {
        guard store.revision > 0, !store.year.isEmpty else { return nil }
        return try? store.core.rates(store.year, owner: canEdit)
    }
    /// Only the household owner sets, freezes or frees a year's rates. The server holds to it too.
    private var canEdit: Bool { store.member?.isOwner == true }

    var body: some View {
        Form {
            if let data {
                SwiftUI.Group {
                    Section {
                        if !data.rates.isEmpty {
                            Picker("Year", selection: $store.year) { ForEach(data.years) { Text($0.name).tag($0.id) } }
                        }
                    } footer: { Quiet {
                        VStack(alignment: .leading, spacing: 4) { ForEach(data.notes, id: \.self) { Text($0) } }
                    } }
                    if canEdit, !data.rates.isEmpty { Section { buttons(data) } }
                    if !data.rates.isEmpty { Section("Rates for \(data.year)") { rows(data) } }
                }
                .listRowBackground(Color.card)
            }
        }
        .modifier(SearchWhen(on: data?.search == true, text: $search, prompt: "Search currencies"))
        .page("Currencies and rates")
        .sensoryFeedback(.selection, trigger: store.year)
        .reports(run)
        .alert("\(editing.map(Self.words) ?? "") for one dollar".capitalizedStart, isPresented: Binding(get: { editing != nil }, set: { if !$0 { editing = nil } }), presenting: editing) { one in
            TextField("Rate", text: $typed).keyboardType(.decimalPad)
            Button("Save") {
                guard let rate = EntryForm.amount(typed), rate > 0 else { return run.problem = "Type a rate above zero." }
                run { try await store.save(one.currency == "INR" ? .ledger("fx_set", ["fxRate": rate]) : .ledger("rates", ["rates": [one.currency: rate], "typed": true])); return data?.live == true ? "Rate saved and frozen" : "Rate saved" }
            }
            Button("Cancel", role: .cancel) {}
        } message: { _ in Text("Changes every total in \(store.year) that uses this rate.") }
    }

    private static func words(_ rate: LedgerCore.RatesPage.Rate) -> String { rate.currency == "INR" ? "rupees" : rate.name }

    @ViewBuilder private func rows(_ data: LedgerCore.RatesPage) -> some View {
        let asked = data.search ? search.trimmingCharacters(in: .whitespaces).lowercased() : ""
        let shown = data.rates.filter { asked.isEmpty || $0.find.contains(asked) }
        ForEach(shown) { one in
            if canEdit, !data.frozen {
                Button {
                    typed = one.rate.formatted(.number.grouping(.never).precision(.fractionLength(0...6)))
                    editing = one
                } label: { row(one, opens: true) }
                .buttonStyle(.plain).accessibilityHint("Changes this rate")
            } else {
                row(one, opens: false)
            }
        }
        if shown.isEmpty { Text("No currency matches.").foregroundStyle(Color.soft) }
    }

    private func row(_ one: LedgerCore.RatesPage.Rate, opens: Bool) -> some View {
        HStack(spacing: 12) {
            Text(one.flag).font(.title2).fixedShape().accessibilityHidden(true)
            Line {
                Text(one.name).foregroundStyle(Color.primary)
                Gap()
                Text(one.shown).fontWeight(.semibold).monospacedDigit().foregroundStyle(opens ? Color.brand : Color.primary).amount()
            }
        }
        .frame(maxWidth: .infinity, minHeight: 36, alignment: .leading).contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private func buttons(_ data: LedgerCore.RatesPage) -> some View {
        if data.live, !data.frozen { Button(data.rates.count > 1 ? "Get today's rates" : "Get today's rate", systemImage: "arrow.clockwise", action: fetch) }
        Button(data.frozen ? "Unfreeze" : "Freeze", systemImage: data.frozen ? "lock.open" : "lock") {
            let next = !data.frozen, year = store.year
            run { try await store.save(.ledger("fx_freeze", ["frozen": next])); if !next { await store.refresh() }; return next ? "\(year) rates are frozen" : data.live ? "\(year) rates follow today's again" : "\(year) rates can change again" }
        }
    }

    /// The server looks the rate up, the same way as for the assistant.
    private func fetch() {
        struct Made: Decodable { struct Draft: Decodable { let id, checksum: String }; let draft: Draft }
        struct Saved: Decodable { let summary: String? }
        let year = store.year, mine = (data?.rates ?? []).map(\.currency), others = mine.filter { $0 != "INR" }
        run {
            if !others.isEmpty {
                let rates = await store.todaysRates().filter { others.contains($0.key) }
                guard !rates.isEmpty else { throw Problem("Today's rates could not be looked up. Try again in a moment.") }
                try await store.save(.ledger("rates", ["rates": rates]), year: year)
                if !mine.contains("INR") { return "Today's rates are saved" }
            }
            let made: Made = try await Server.post("api/assistant/draft", ["intent": ["action": "fx_fetch", "yearId": year, "payload": [:]] as [String: Any]])
            let _: Saved = try await Server.post(
                "api/assistant/draft/confirm",
                ["id": made.draft.id, "checksum": made.draft.checksum, "expectedUpdatedAt": store.updatedAt], timeout: 40)
            await store.changedElsewhere()
            return others.isEmpty ? "Today's rate is saved" : "Today's rates are saved"
        }
    }
}

/// What changed, newest first, by day.
struct ActivityView: View {
    @EnvironmentObject private var store: LedgerStore
    @State private var kind = "all"
    @State private var who = "all"
    /// Sign-ins, security and sharing from the server, as JSON for the shared list.
    @State private var server = "[]"
    @State private var failed = false

    private static let kinds = [("all", "All"), ("money", "Money"), ("daily", "Daily"), ("sharing", "Sharing"), ("security", "Security"), ("settings", "Settings")]
    private typealias Shown = (id: Int, at: Date, event: LedgerCore.Event)

    private var everything: [Shown] {
        guard store.revision > 0, let events = try? store.core.activity(server: store.member == nil ? "[]" : server, role: store.member?.role ?? "", me: store.member?.id ?? "") else { return [] }
        return events.enumerated().compactMap { item in serverDate(item.element.at).map { (id: item.offset, at: $0, event: item.element) } }
    }

    var body: some View {
        let all = everything.filter { who == "all" || (who == "me") == $0.event.mine }
        let shown = all.filter { kind == "all" || $0.event.kind == kind }
        let days = Dictionary(grouping: shown) { Calendar.current.startOfDay(for: $0.at) }.sorted { $0.key > $1.key }
        List {
            Section {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        ForEach(Self.kinds, id: \.0) { id, label in
                            let count = id == "all" ? all.count : all.filter { $0.event.kind == id }.count
                            if count > 0 || id == "all" || id == kind {
                                Button { kind = id } label: {
                                    Text("\(label) \(Text("\(count)").foregroundStyle(Color.soft))").font(.subheadline.weight(.semibold))
                                        .padding(.horizontal, 14).frame(minHeight: 44)
                                        .background(kind == id ? Color.card : Color.primary.opacity(0.07), in: .capsule)
                                        .shadow(color: kind == id ? .black.opacity(0.12) : .clear, radius: 2, y: 1)
                                }
                                .buttonStyle(.plain)
                                .accessibilityAddTraits(kind == id ? .isSelected : [])
                                .accessibilityLabel("\(label), \(count)")
                            }
                        }
                    }
                    .padding(.horizontal, 2)
                }
                .scrollClipDisabled()
                if store.member != nil {
                    Picker("Whose", selection: $who) {
                        Text("Everyone").tag("all"); Text("Me").tag("me"); Text("Others").tag("others")
                    }
                    .pickerStyle(.segmented)
                }
            } footer: { Quiet {
                if failed { Text("Sign-ins and sharing could not be loaded just now. Changes to Family are shown.") }
            } }
            .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
            .listRowBackground(Color.clear)
            .listRowSeparator(.hidden)
            ForEach(days, id: \.key) { day in
                Section {
                    ForEach(day.value.sorted { $0.at > $1.at }, id: \.id) { item in
                        HStack(alignment: .top, spacing: 14) {
                            let look = Self.look(item.event)
                            Image(systemName: look.icon).font(.footnote.weight(.bold)).fixedShape().foregroundStyle(look.color)
                                .frame(width: 34, height: 34).background(look.color.opacity(0.14), in: .circle).accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.event.message)
                                Text(item.event.by.isEmpty ? item.at.formatted(date: .omitted, time: .shortened) : "\(item.at.formatted(date: .omitted, time: .shortened)) · \(item.event.by)")
                                    .font(.footnote).foregroundStyle(Color.soft)
                            }
                        }
                        .accessibilityElement(children: .combine)
                        .listRowBackground(Color.card)
                    }
                } header: {
                    Text(String().capitalizedFirst(day.key)).textCase(nil).foregroundStyle(Color.soft)
                }
            }
        }
        .overlay {
            if shown.isEmpty {
                if all.isEmpty { EmptyState("No activity yet", systemImage: "clock", description: Text("Every change, sign-in and share is listed here.")) }
                else { EmptyState("Nothing here", systemImage: "line.3.horizontal.decrease.circle", description: Text("Nothing matches these filters.")) }
            }
        }
        .offersGuide("activity")
        .page("Activity")
        .task(id: store.member?.id) { await load() }
        .refreshable { await store.refresh(); await load() }
    }

    private func load() async {
        guard store.member != nil else { server = "[]"; return }
        struct Feed: Decodable { let events: [Item] }
        struct Item: Codable { let kind: String; let at: String; let message: String; let by: String; let mine: Bool }
        do {
            let feed = try JSONDecoder().decode(Feed.self, from: try await Server.call("api/activity"))
            server = String(decoding: try JSONEncoder().encode(feed.events), as: UTF8.self)
            failed = false
        } catch {
            failed = true
        }
    }

    private static func look(_ event: LedgerCore.Event) -> (icon: String, color: Color) {
        let words = event.message.lowercased()
        switch event.kind {
        case "daily": return ("calendar", .brand)
        case "sharing": return ("person.2.fill", .indigo)
        case "security": return (words.contains("wrong") ? "lock.trianglebadge.exclamationmark.fill" : "lock.fill", words.contains("wrong") ? Color("Bad") : .orange)
        case "settings": return ("gearshape.fill", Color(hex: "#6B7FA8"))
        default:
            if words.hasPrefix("added") || words.hasPrefix("add ") || words.hasPrefix("brought") { return ("plus", Color("Good")) }
            if words.hasPrefix("delete") || words.hasPrefix("remove") { return ("minus", Color("Bad")) }
            if words.contains("fx") || words.contains("rate") { return ("arrow.left.arrow.right", .brand) }
            return ("banknote.fill", Color("Good"))
        }
    }
}

private extension String {
    var capitalizedStart: String { prefix(1).uppercased() + dropFirst() }
    /// "Today" and "Yesterday", then real dates.
    func capitalizedFirst(_ day: Date) -> String {
        Calendar.current.isDateInToday(day) ? "Today" : Calendar.current.isDateInYesterday(day) ? "Yesterday" : day.formatted(.dateTime.weekday(.wide).day().month(.wide).year())
    }
}
