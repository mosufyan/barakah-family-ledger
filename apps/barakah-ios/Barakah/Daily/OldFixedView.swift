import SwiftUI

/// On Repeating: a quiet row for what is left in Family's old list of fixed costs.
struct OldFixedRow: View {
    @Binding var old: OldFixed?
    @Binding var opened: OldFixedOffer.Opened?

    var body: some View {
        if let now = old, !now.lines.isEmpty {
            Panel {
                VStack(alignment: .leading, spacing: 4) {
                    Button { opened = .init(old: now) } label: {
                        HStack(spacing: 14) {
                            Badge(icon: "tray.and.arrow.down.fill", color: "#DDA033")
                            VStack(alignment: .leading, spacing: 2) {
                                Text("From your old fixed costs").font(.headline)
                                Text(now.words).font(.subheadline).foregroundStyle(Color.soft)
                            }
                            Spacer(minLength: 4)
                            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7)).accessibilityHidden(true)
                        }
                        .multilineTextAlignment(.leading).frame(minHeight: 54).contentShape(.rect)
                    }
                    .buttonStyle(.plain).accessibilityElement(children: .combine)
                    Button {
                        if let person = LedgerStore.shared.member?.id { UserDefaults.standard.set("1", forKey: OldFixed.hidden(person)) }
                        withAnimation(Motion.or(.snappy)) { old = nil }
                    } label: { Text("Hide this").font(.subheadline).foregroundStyle(Color.soft).frame(minWidth: 44, minHeight: 44, alignment: .leading).contentShape(.rect) }
                        .buttonStyle(.plain).accessibilityLabel("Hide this: your old fixed costs, on this device")
                        .padding(.bottom, -12)
                }
            }
        }
    }
}

/// Works out what that row offers, and opens its list. On the page rather than the row, which goes once everything is added.
struct OldFixedOffer: ViewModifier {
    struct Opened: Identifiable { let id = UUID(); let old: OldFixed }
    @Binding var old: OldFixed?
    @Binding var opened: Opened?
    @EnvironmentObject private var daily: DailyStore
    @ObservedObject private var ledger = LedgerStore.shared
    @StateObject private var run = Runner()

    /// What the list is worked out from.
    private struct Source: Equatable {
        let person: String?, revision: Int, today: Day
        let bills: [DailyBook.Bill], wallets: [DailyBook.Wallet]
    }
    /// Only in one's own Daily, and only for someone who may change Family.
    private var person: String? {
        guard daily.isOwn, daily.phase == .ready, let member = ledger.member, member.canEdit else { return nil }
        return member.id
    }

    func body(content: Content) -> some View {
        content
            .task(id: Source(person: person, revision: ledger.revision, today: daily.sums.today, bills: daily.book.bills, wallets: daily.book.wallets)) {
                guard let person, UserDefaults.standard.string(forKey: OldFixed.hidden(person)) != "1" else { return old = nil }
                old = ledger.core.oldFixed(daily.book, today: daily.sums.today)
            }
            .sheet(item: $opened) { one in
                OldFixedList(old: one.old, today: daily.sums.today) { count in run { OldFixed.added(count) } }.environmentObject(daily)
            }
            .reports(run)
    }
}

/// The old list, nothing chosen at first. What is chosen becomes an ordinary repeating expense.
private struct OldFixedList: View {
    /// As it was when this opened, so a line being filled in cannot move or go.
    let old: OldFixed
    let today: Day
    let done: (Int) -> Void
    @EnvironmentObject private var daily: DailyStore
    @State private var picks: [String: OldFixed.Pick] = [:]

    private final class Count { var value = 0 }
    @State private var count = Count()

    private var chosen: [OldFixed.Pick] { old.lines.compactMap { picks[$0.key] } }
    private var ready: Bool { !chosen.isEmpty && chosen.allSatisfy { $0.bill(in: daily.book, today: today) != nil } }

    var body: some View { ScrollViewReader { sheet(in: $0) } }

    private func sheet(in page: ScrollViewProxy) -> some View {
        DailySheet(title: "Old fixed costs", ready: ready, save: "Add", after: {
            guard count.value > 0 else { throw DailyProblem("Nothing was added. These already repeat in your Daily.") }
            done(count.value)
        }) {
            let chosen = chosen, today = today, count = count
            return { count.value = $0.makeRepeating(chosen, today: today) }
        } content: {
            Section {
                // The whole name is too long for the bar between its two buttons.
                Text("From your old fixed costs").font(.system(.title2, design: .serif).weight(.medium)).accessibilityAddTraits(.isHeader)
                Text("Family no longer keeps fixed costs. Choose what you still pay, and Daily adds it every month.")
                Label {
                    Text("These become real expenses. Leave out anything you already record, or it counts twice.").foregroundStyle(.primary)
                } icon: { Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Color(light: "#9A6A12", dark: "#FFD27A")) }
                    .padding(12).frame(maxWidth: .infinity, alignment: .leading)
                    .background(Theme.gold.opacity(0.18), in: .rect(cornerRadius: 14, style: .continuous))
                    .accessibilityElement(children: .combine)
            }
            .listRowSeparator(.hidden).listSectionSpacing(14)
            ForEach(old.lines, id: \.key) { line in
                OldFixedLine(line: line, today: today, pick: Binding(get: { picks[line.key] }, set: { picks[line.key] = $0 })) {
                    OldFixed.Pick(line, first: old.first, today: today)
                } show: { row in
                    withAnimation(Motion.or(.snappy)) { page.scrollTo(row, anchor: .center) }
                }
            }
        }
        .sensoryFeedback(.selection, trigger: picks.count)
    }
}

/// One old fixed cost. Choosing it opens what the repeating transaction will be.
private struct OldFixedLine: View {
    let line: OldFixed.Line
    let today: Day
    @Binding var pick: OldFixed.Pick?
    let start: () -> OldFixed.Pick
    /// Brings one of this line's rows into the middle of the page.
    let show: (String) -> Void
    @EnvironmentObject private var daily: DailyStore
    @State private var picking = false
    @FocusState private var onAmount: Bool

    private var wallets: [DailyBook.Wallet] { line.wallets.compactMap(daily.book.wallet) }

    var body: some View {
        let category = daily.book.category(pick?.category ?? line.category), none = wallets.isEmpty
        Section {
            Button {
                onAmount = false
                withAnimation(Motion.or(.snappy)) { pick = pick == nil ? start() : nil }
            } label: {
                HStack(spacing: 12) {
                    Image(systemName: pick == nil ? "circle" : "checkmark.circle.fill").font(.title3).foregroundStyle(pick == nil ? Color.soft : Color.brand).accessibilityHidden(true)
                    Badge(icon: category?.icon ?? "tag.fill", color: daily.book.group(of: category?.id)?.color ?? "#6B7FA8", size: 34).accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(line.name).font(.headline).foregroundStyle(.primary)
                        Text("\(line.flag) \(line.place) · \(line.was)").font(.footnote).foregroundStyle(Color.soft).monospacedDigit()
                    }
                    Spacer(minLength: 0)
                }
                .multilineTextAlignment(.leading).frame(minHeight: 44).contentShape(.rect)
            }
            .buttonStyle(.plain).disabled(none)
            .accessibilityElement(children: .combine)
            .accessibilityAddTraits(pick == nil ? [] : .isSelected)
            // Its own row, so it is not dimmed with the line it explains.
            if none { Text("Add a wallet in \(line.moneyName) first.").font(.footnote).foregroundStyle(Color("Bad")) }
            if let now = pick {
                Line {
                    Text("Amount a month")
                    Gap()
                    AmountField(label: "Amount a month for \(line.name)", currency: line.money, typed: part(\.typed, now), big: true, focused: $onAmount)
                }
                .id("amount \(line.key)")
                // The keyboard's own buttons would sit on top of the amount being typed.
                .task(id: onAmount) {
                    guard onAmount, (try? await Task.sleep(for: .milliseconds(400))) != nil else { return }
                    show("amount \(line.key)")
                }
                .toolbar { if onAmount { SumKeys(typed: part(\.typed, now), currency: line.money) { onAmount = false } } }
                Picker("Wallet", selection: part(\.wallet, now)) { ForEach(wallets) { Text($0.name).tag($0.id) } }
                Button { onAmount = false; picking = true } label: {
                    Line {
                        Text("Category")
                        Gap()
                        Text(category?.name ?? "Choose").foregroundStyle(Color.soft)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
                }
                .foregroundStyle(.primary)
                .sheet(isPresented: $picking) { CategoryPicker(type: .expense, chosen: part(\.category, now)).environmentObject(daily) }
                // Today is the earliest, so nothing is added for the past.
                DatePicker("First on", selection: Binding(get: { now.first.local }, set: { pick?.first = Day($0) }), in: today.local..., displayedComponents: .date)
            }
        }
        .listSectionSpacing(14)
    }

    private func part(_ path: WritableKeyPath<OldFixed.Pick, String>, _ now: OldFixed.Pick) -> Binding<String> {
        Binding(get: { pick?[keyPath: path] ?? now[keyPath: path] }, set: { pick?[keyPath: path] = $0 })
    }
}
