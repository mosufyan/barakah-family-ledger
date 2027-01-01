import SwiftUI

/// How the year adds up, read from top to bottom like a receipt.
/// The year's exchange rates, on the Year page: one per currency, so every country adds up to one total.
struct YearRates: View {
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var editing: LedgerCore.Total.Rate?
    @State private var typed = ""

    private var data: LedgerCore.Total? {
        guard store.revision > 0, !store.year.isEmpty else { return nil }
        return try? store.core.total(store.year)
    }
    /// Only the household owner sets, freezes or frees a year's rates. The server holds to it too.
    private var canEdit: Bool { store.member?.isOwner == true }

    var body: some View {
        SwiftUI.Group {
            if let data, !data.rates.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    Text("Rates for \(store.year)").font(.system(.title3, design: .serif).weight(.semibold))
                    rate(data)
                }
            }
        }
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

    private static func words(_ rate: LedgerCore.Total.Rate) -> String { rate.currency == "INR" ? "rupees" : rate.name }

    /// Rupees come first, large. The others are listed under them.
    private func rate(_ data: LedgerCore.Total) -> some View {
        let rates = data.rates.filter { $0.currency == "INR" } + data.rates.filter { $0.currency != "INR" }, first = rates[0]
        return VStack(alignment: .leading, spacing: 16) {
            Line(alignment: .firstTextBaseline) {
                Text("$1 is").foregroundStyle(.white.opacity(0.85))
                Text("\(first.symbol)\(first.rate.formatted(.number.precision(.fractionLength(2...4))))")
                    .font(.system(size: 42, weight: .medium, design: .serif)).contentTransition(.numericText()).amount()
                Gap()
                if canEdit, !data.frozen {
                    pencil(first)
                }
                if data.frozen { Image(systemName: "lock.fill").foregroundStyle(Color(hex: "#FFDC86")).accessibilityLabel("Frozen") }
            }
            ForEach(rates.dropFirst()) { one in
                Line {
                    Text(one.name).foregroundStyle(.white.opacity(0.85))
                    Gap()
                    Text("\(one.symbol)\(one.rate.formatted(.number.precision(.significantDigits(1...6))))").fontWeight(.semibold).monospacedDigit().amount()
                    if canEdit, !data.frozen { pencil(one) }
                }
                .accessibilityElement(children: .contain)
            }
            Text(note(data)).font(.subheadline).foregroundStyle(.white.opacity(0.8))
            if canEdit {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 10) { buttons(data) }
                    VStack(alignment: .leading, spacing: 10) { buttons(data) }
                }
            }
        }
        .foregroundStyle(.white)
        .padding(20)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(DeepTeal())
        .clipShape(.rect(cornerRadius: 28, style: .continuous))
    }

    private func pencil(_ rate: LedgerCore.Total.Rate) -> some View {
        Button {
            typed = rate.rate.formatted(.number.grouping(.never).precision(.fractionLength(0...6)))
            editing = rate
        } label: {
            Image(systemName: "pencil").fontWeight(.semibold).fixedShape()
                .frame(width: 44, height: 44).background(.white.opacity(0.14), in: .circle)
        }
        .accessibilityLabel("Change the rate of \(Self.words(rate))").buttonStyle(Pressed())
    }

    @ViewBuilder private func buttons(_ data: LedgerCore.Total) -> some View {
        if !data.frozen {
            if data.live { pill(data.rates.count > 1 ? "Get today's rates" : "Get today's rate", "arrow.clockwise", action: fetch) }
        }
        pill(data.frozen ? "Unfreeze" : "Freeze", data.frozen ? "lock.open" : "lock") {
            let next = !data.frozen
            run { try await store.save(.ledger("fx_freeze", ["frozen": next])); if !next { await store.refresh() }; return next ? "The rate stays as it is" : data.live ? "Follows today's rate again" : "The rate can change again" }
        }
    }

    private func pill(_ title: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(title, systemImage: icon).font(.subheadline.weight(.semibold)).fixedSize().fixedShape(.accessibility2)
                .padding(.horizontal, 14).frame(minHeight: 44).background(.white.opacity(0.14), in: .capsule)
        }
        .buttonStyle(Pressed())
    }

    private func note(_ data: LedgerCore.Total) -> String {
        if !canEdit { return data.live && !data.frozen ? "Follows today's rate until the household owner freezes it. Every total in \(store.year) uses it." : "\(store.year) keeps this rate in Family, Daily and Zakat. Only the household owner can change it." }
        if data.frozen { return "Frozen for \(store.year), so nothing changes it by accident." }
        if !data.live { 
            // Its rates may come from any day, so no day is named. The website says the same.
            let several = data.rates.count > 1
            return "\(store.year) is over, so \(several ? "its rates stay as they are. You can still type others." : "its rate stays as it is. You can still type another.")"
                + (data.rates.contains { !$0.typed } ? " One nobody has set is only close." : "")
        }
        return "Follows today's rate until you freeze it or type your own. Every total in \(store.year) uses it."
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

    private func home(_ home: LedgerCore.Total.Home) -> some View {
        let dollars = home.currency == "USD"
        return VStack(alignment: .leading, spacing: 0) {
            Text(home.name).font(.system(.title2, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader).padding(.bottom, 8)
            line("Income", Signed.of("income", home.income), color: Color("Good"))
            line("Expenses", Signed.of("expense", home.expenses), color: Color("Minus"))
            Divider().padding(.vertical, 8)
            line(home.kind == "expense" ? "Spent more than earned" : "Saved", home.result, dollars ? nil : home.resultUsd, strong: home.kind == "expense" ? Color("Bad") : Color("Good"))
            line("Invested", home.invested, dollars ? nil : home.investedUsd)
        }
        .padding(20)
        .background(Color("CardFill"), in: .rect(cornerRadius: 26, style: .continuous))
    }

    private func line(_ label: String, _ value: String, _ other: String? = nil, strong: Color? = nil, color: Color? = nil) -> some View {
        Line(alignment: .firstTextBaseline) {
            Text(label).foregroundStyle(strong == nil ? Color.soft : Color.primary)
            Gap(least: 12)
            VStack(alignment: .trailing, spacing: 1) {
                Text(value).monospacedDigit().amount().fontWeight(strong == nil ? .regular : .semibold).foregroundStyle(strong ?? color ?? .primary).contentTransition(.numericText())
                if let other { Text(other).font(.footnote).foregroundStyle(Color.soft).monospacedDigit() }
            }
        }
        .padding(.vertical, 6)
        .accessibilityElement(children: .combine)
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
                                        .background(kind == id ? Color("CardFill") : Color.primary.opacity(0.07), in: .capsule)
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
                        .listRowBackground(Color("CardFill"))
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
