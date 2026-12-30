import SwiftUI

/// Wallet, date and repeat are chosen from a list of badges, the way categories are.

/// A short word in a coloured circle, for how often something repeats.
struct RhythmBadge: View {
    let rhythm: Repeats?
    var size: CGFloat = 28

    static func look(_ rhythm: Repeats?) -> (String, String) {
        switch rhythm {
        case nil: ("1×", "#8C6BB8")
        case .day: ("1D", "#2FB79A")
        case .workday: ("M–F", "#2FB79A")
        case .week: ("1W", "#4F8FBF")
        case .week2: ("2W", "#4F8FBF")
        case .week3: ("3W", "#4F8FBF")
        case .week4: ("4W", "#4F8FBF")
        case .month: ("1M", "#8C6BB8")
        case .month2: ("2M", "#8C6BB8")
        case .month3: ("3M", "#8C6BB8")
        case .month4: ("4M", "#8C6BB8")
        case .monthStart: ("1st", "#8C6BB8")
        case .monthEnd: ("End", "#8C6BB8")
        case .halfYear: ("6M", "#DDA033")
        case .year: ("1Y", "#DDA033")
        }
    }

    var body: some View {
        let (short, color) = Self.look(rhythm)
        Text(short).font(.system(size: size * 0.34, weight: .bold)).foregroundStyle(.white).minimumScaleFactor(0.6).lineLimit(1)
            .frame(width: size, height: size).background(Color(hex: color).gradient, in: .circle)
            .accessibilityHidden(true)
    }
}

/// One row of a picker: badge, name, a line under it, and a tick on the one chosen.
private struct PickRow<Look: View>: View {
    let name: String
    var detail: String?
    let chosen: Bool
    @ViewBuilder let look: () -> Look
    let pick: () -> Void

    var body: some View {
        Button(action: pick) {
            HStack(spacing: 12) {
                look()
                VStack(alignment: .leading, spacing: 1) {
                    Text(name)
                    if let detail { Text(detail).font(.footnote).foregroundStyle(Color.soft).monospacedDigit() }
                }
                Spacer()
                if chosen { Image(systemName: "checkmark").foregroundStyle(Color.brand) }
            }
            .contentShape(.rect)
        }
        .foregroundStyle(.primary)
        .accessibilityAddTraits(chosen ? .isSelected : [])
    }
}

struct WalletPicker: View {
    let title: String
    @Binding var chosen: String
    /// The other side of a transfer, which cannot also be this side.
    var leaveOut: String?
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""

    var body: some View {
        let book = daily.book
        let open = book.wallets.filter { $0.id != leaveOut && (!$0.archived || $0.id == chosen) }
        let fits = open.filter { search.isEmpty || $0.name.localizedStandardContains(search) }
        // The wallets used most lately come first.
        var used: [String: Int] = [:]
        for entry in book.entries.suffix(300) { used[entry.wallet, default: 0] += 1 }
        let often = search.isEmpty ? Array(open.filter { used[$0.id] != nil }.sorted { used[$0.id]! > used[$1.id]! }.prefix(6)) : []
        let countries = daily.sums.countries
        return NavigationStack {
            List {
                SwiftUI.Group {
                    if !often.isEmpty { Section("Most used") { ForEach(often, content: row) } }
                    if countries.count > 1 {
                        ForEach(countries.sorted { a, _ in a == daily.sums.country }, id: \.self) { code in
                            let list = fits.filter { $0.place == code }
                            if !list.isEmpty { Section(Land.of(code).flagged) { ForEach(list, content: row) } }
                        }
                    } else {
                        ForEach(DailyBook.Kind.allCases) { kind in
                            let list = fits.filter { $0.kind == kind }
                            if !list.isEmpty { Section(kind.name) { ForEach(list, content: row) } }
                        }
                    }
                    if fits.isEmpty { Text("No wallet is called that.").foregroundStyle(Color.soft) }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page(title)
            .modifier(SearchWhen(on: open.count > 8, text: $search, prompt: "Search wallets"))
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }

    private func row(_ wallet: DailyBook.Wallet) -> some View {
        PickRow(name: wallet.name, detail: wallet.currency.text(daily.balances[wallet.id] ?? 0, decimals: daily.book.settings.decimals), chosen: wallet.id == chosen) {
            Badge(icon: wallet.icon, color: wallet.color, size: 34)
        } pick: { chosen = wallet.id; dismiss() }
    }
}

/// Search only where there is enough to search.
private struct SearchWhen: ViewModifier {
    let on: Bool
    @Binding var text: String
    let prompt: String
    func body(content: Content) -> some View {
        if on { content.searchable(text: $text, placement: .navigationBarDrawer(displayMode: .always), prompt: prompt) } else { content }
    }
}

struct DayPicker: View {
    let title: String
    @Binding var chosen: Day
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let today = daily.sums.today
        NavigationStack {
            List {
                SwiftUI.Group {
                    Section {
                        ForEach([("Today", today), ("Yesterday", today.adding(days: -1)), ("Tomorrow", today.adding(days: 1))], id: \.0) { name, day in
                            PickRow(name: name, detail: day.local.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day()), chosen: day == chosen) {
                                Badge(icon: "calendar", color: day == today ? "#2FB79A" : "#4A7FB5", size: 34)
                            } pick: { chosen = day; dismiss() }
                        }
                    }
                    Section("Another day") {
                        DatePicker("Day", selection: Binding(get: { chosen.local }, set: { chosen = Day($0); dismiss() }), displayedComponents: .date)
                            .datePickerStyle(.graphical).labelsHidden().tint(Color.brand)
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page(title)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }
}

struct RepeatPicker: View {
    @Binding var chosen: Repeats?
    /// A repeating transaction always repeats, so it has no "Never".
    var never = true
    @Environment(\.dismiss) private var dismiss

    private static let groups: [(String, [Repeats])] = [
        ("Days", [.day, .workday]),
        ("Weeks", [.week, .week2, .week3, .week4]),
        ("Months", [.month, .month2, .month3, .month4, .monthStart, .monthEnd]),
        ("Years", [.halfYear, .year]),
    ]

    var body: some View {
        NavigationStack {
            List {
                SwiftUI.Group {
                    if never { Section { row(nil) } }
                    ForEach(Self.groups, id: \.0) { name, list in Section(name) { ForEach(list) { row($0) } } }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Repeat")
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }

    private func row(_ rhythm: Repeats?) -> some View {
        PickRow(name: rhythm?.name ?? "Never", chosen: rhythm == chosen) { RhythmBadge(rhythm: rhythm, size: 34) } pick: { chosen = rhythm; dismiss() }
    }
}
