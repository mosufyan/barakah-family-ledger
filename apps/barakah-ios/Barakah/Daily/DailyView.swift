import SwiftUI

/// One of Daily's pages in the bar, once Daily is open.
struct DailyTab<Page: View>: View {
    @ViewBuilder let page: Page
    @StateObject private var daily = DailyStore.shared
    @Environment(\.scenePhase) private var scene

    var body: some View {
        SwiftUI.Group {
            switch daily.phase {
            case .loading: ProgressView("Opening Daily").frame(maxWidth: .infinity, maxHeight: .infinity)
            case .failed(let words):
                ContentUnavailableView {
                    Label { Text("Can't open Daily") } icon: { Image(systemName: "wifi.slash").foregroundStyle(Color(hex: "#E0664C").gradient) }
                } description: { Text(words) } actions: {
                    Button("Try again") { Task { await daily.refresh() } }.buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
                }
            case .ready: page
            }
        }
        .background(Color("Page").ignoresSafeArea())
        .environmentObject(daily)
        .task(id: scene) { if scene == .active { await daily.refresh() } }
    }
}

/// Opens the form when a widget, a notification or Siri asks for it, whichever page is up.
struct DailyRequests: ViewModifier {
    @ObservedObject private var daily = DailyStore.shared
    @State private var draft: EntryDraft?

    func body(content: Content) -> some View {
        content
            .onChange(of: daily.asked, initial: true) { open() }
            .onChange(of: daily.phase) { open() }
            .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
            .sensoryFeedback(.success, trigger: daily.saves)
            .sensoryFeedback(.error, trigger: daily.unsaved) { _, now in now != nil }
            // Out of date after a lost connection: it keeps trying, so nobody has to tap.
            .task(id: daily.stale) {
                while daily.stale, !Task.isCancelled {
                    try? await Task.sleep(for: .seconds(10))
                    if !Task.isCancelled, UIApplication.shared.applicationState == .active { await daily.refresh() }
                }
            }
            .alert("Not saved", isPresented: Binding(get: { daily.unsaved != nil }, set: { if !$0 { daily.unsaved = nil } })) {
                Button("OK", role: .cancel) {}
            } message: { Text(daily.unsaved ?? "") }
    }

    private func open() {
        guard daily.phase == .ready, let kind = daily.asked else { return }
        daily.asked = nil
        if let place = daily.askedCountry, daily.book.wallets.contains(where: { !$0.archived && $0.place == place }) { daily.choose(place) }
        daily.askedCountry = nil
        var new = EntryDraft(kind)
        if let id = daily.askedCategory, daily.book.categories.contains(where: { $0.id == id && $0.removed != true }) { new.entry.category = id }
        daily.askedCategory = nil
        draft = new
    }
}

// MARK: - The look the pages share

/// A coloured top with the sections of a page, over cards that scroll.
struct DailyPage<Choice: Hashable, Hero: View, Content: View>: View {
    let title: String
    let color: String
    let choices: [(Choice, String)]
    @Binding var choice: Choice
    var adds = true
    @ViewBuilder let hero: Hero
    @ViewBuilder let content: Content

    @EnvironmentObject private var daily: DailyStore
    @State private var draft: EntryDraft?
    @State private var making = false

    var body: some View {
        VStack(spacing: 0) {
            // The app's own "No connection" line already says it when the whole app is cut off.
            if daily.stale, !LedgerStore.shared.stale {
                Button { Task { await daily.refresh() } } label: {
                    Label("Not up to date. Tap to try again.", systemImage: "wifi.slash").font(.footnote.weight(.medium)).frame(maxWidth: .infinity, minHeight: 44)
                }
                .background(Color("CardFill"))
            }
            ScrollAway(color: color) {
                VStack(spacing: 8) {
                    CountrySwitch()
                    if choices.count > 1 { Segments(choices: choices, choice: $choice) }
                }
                .padding(.horizontal, 16).padding(.bottom, choices.count > 1 || daily.sums.countries.count > 1 ? 12 : 0)
            } content: {
                VStack(spacing: 16) {
                    hero.hero(color)
                    VStack(spacing: 16) { VisitNote(); content; RatesNote() }.padding(.horizontal, 16).frame(maxWidth: 720)
                }
                .padding(.bottom, 16)
            }
            .refreshable { await daily.refresh() }
            // Adding is the + in the bar beside "Ask Barakah", so nothing floats over the page.
        }
        .background(Color("Page"))
        .navigationTitle(title)
        .bar(color)
        .toolbar {
            ToolbarItem(placement: .topBarLeading) { WhoseBar() }
            ToolbarItem(placement: .topBarTrailing) { MoneyButton() }
        }
        .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
        .sheet(isPresented: $making) { WalletForm(wallet: nil).environmentObject(daily) }
    }
}

/// Whose Daily is on the screen, and who else can see it.
struct WhoseBar: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var sharing = false

    var body: some View {
        if !daily.others.isEmpty || daily.isOwn {
            HStack(spacing: 8) {
                if !daily.others.isEmpty {
                    Menu {
                        Picker("Whose Daily", selection: Binding(get: { daily.whose?.id ?? "" }, set: { id in Task { await daily.visit(daily.others.first { $0.id == id }) } })) {
                            Text("My Daily").tag("")
                            ForEach(daily.others) { Text("\($0.name)'s Daily").tag($0.id) }
                        }
                    } label: { chip(daily.whose.map { "\($0.name)'s Daily" } ?? "My Daily", "chevron.down", trailing: true) }
                    .accessibilityLabel("Whose Daily, \(daily.whose?.name ?? "mine")")
                }
                if daily.isOwn {
                    Button { sharing = true } label: { chip(daily.sharing.on ? "Household can see" : "Only you", daily.sharing.on ? "person.2.fill" : "lock.fill") }
                        .accessibilityHint("Opens sharing")
                }
            }
            .buttonStyle(.plain).foregroundStyle(.white).fixedShape(.accessibility1)
            .sheet(isPresented: $sharing) { DailySharing().environmentObject(daily) }
        }
    }

    /// Sits in the title bar now, so it shows only its sign; the words are still read aloud.
    private func chip(_ words: String, _ icon: String, trailing: Bool = false) -> some View {
        Image(systemName: trailing ? "person.crop.circle" : icon).font(.body.weight(.semibold))
            .frame(minWidth: 44, minHeight: 44).contentShape(.rect)
            .accessibilityLabel(words)
    }
}

/// Says whose Daily this is, or that sharing stopped.
struct VisitNote: View {
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        if let words = daily.notice ?? daily.whose.map({ "You're looking at \($0.name)'s Daily. " + ($0.canEdit ? "You can add and change transactions. Each change shows your name." : "You can look, not change.") }) {
            Label(words, systemImage: daily.notice == nil ? "person.2.fill" : "info.circle.fill")
                .font(.subheadline).frame(maxWidth: .infinity, alignment: .leading).padding(14)
                .background(Color.accentColor.opacity(0.14), in: .rect(cornerRadius: 18, style: .continuous))
        }
    }
}

/// "Omar added Bread, $3.00"
extension DailyStore.Change {
    @MainActor func words(_ daily: DailyStore) -> String {
        let who = daily.name(by)
        switch kind {
        case "sharing": return "\(who) turned sharing \(what)"
        case "many": return "\(who) changed \(count ?? 0) things at once"
        case "plan": return "\(who) changed categories or the budget"
        default:
            let thing = kind == "wallet" ? "the wallet \(title ?? "")" : kind == "bill" ? "repeating \(title ?? "")" : title ?? ""
            let money = amount.flatMap { amount in currency.flatMap(Money.init(rawValue:)).map { ", \($0.text(amount))" } } ?? ""
            return "\(who) \(what) \(thing)\(money)"
        }
    }
    var when: String { Date(timeIntervalSince1970: at).formatted(.dateTime.month(.abbreviated).day().hour().minute()) }
}

struct ChangesList: View {
    let log: [DailyStore.Change]
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        if !log.isEmpty {
            Section("Changes") {
                ForEach(Array(log.prefix(40).enumerated()), id: \.offset) { _, line in
                    VStack(alignment: .leading, spacing: 2) {
                        Text(line.words(daily))
                        Text(line.when).font(.footnote).foregroundStyle(Color.soft)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}

/// Who else can see this Daily, and what stays private. Off until its person turns it on.
struct DailySharing: View {
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var on = DailyStore.shared.sharing.on
    @State private var hidden = Set(DailyStore.shared.sharing.private)
    @State private var busy = false
    @State private var problem: String?

    private static let roles = ["owner": "Owner, can add and change transactions", "editor": "Editor, can add and change transactions", "viewer": "Viewer, can only look"]

    var body: some View {
        NavigationStack {
            Form {
                SwiftUI.Group {
                    if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                    Section {
                        Toggle("Share my Daily with the household", isOn: $on)
                    } footer: { Quiet {
                        Text(on ? "Everyone below can open your Daily. Wallets, categories, the budget and settings stay yours to change." : "Off. Only you can see your Daily.")
                    } }
                    if on {
                        Section("Who will see it") {
                            if daily.everyoneElse.isEmpty { Text("Nobody else is in the household yet.").foregroundStyle(Color.soft) }
                            ForEach(daily.everyoneElse) { person in
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(person.name)
                                    Text(Self.roles[person.role ?? ""] ?? "").font(.footnote).foregroundStyle(Color.soft)
                                }
                            }
                        }
                        Section {
                            ForEach(daily.book.wallets) { wallet in
                                Toggle(isOn: Binding(get: { hidden.contains(wallet.id) }, set: { if $0 { hidden.insert(wallet.id) } else { hidden.remove(wallet.id) } })) {
                                    Label { Text(wallet.name) } icon: { Badge(icon: wallet.icon, color: wallet.color, size: 30) }
                                }
                            }
                        } header: { Text("Private wallets").foregroundStyle(Color.soft) } footer: { Quiet {
                            Text("Nobody else sees a private wallet or anything in it, and nothing says it is there.")
                        } }
                    }
                    ChangesList(log: daily.sharing.log)
                }
                .listRowBackground(Color("CardFill"))
            }
            .disabled(busy)
            .page("Sharing")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(busy) }
                ToolbarItem(placement: .confirmationAction) {
                    if busy { ProgressView() } else {
                        Button("Save") {
                            busy = true
                            Task {
                                do { try await daily.share(on: on, hidden: daily.book.wallets.map(\.id).filter(hidden.contains)); dismiss() } catch { problem = error.localizedDescription }
                                busy = false
                            }
                        }
                        .fontWeight(.semibold)
                    }
                }
            }
        }
    }
}

/// Steps through budget months.
struct MonthPager: View {
    @EnvironmentObject private var daily: DailyStore

    static func name(_ period: Period) -> String {
        var style = Date.FormatStyle(timeZone: Day.calendar.timeZone)
        if period.start.day == 1 { return period.start.date.formatted(style.month(.wide).year()) }
        style = style.month(.abbreviated).day()
        return "\(period.start.date.formatted(style)) – \(period.end.date.formatted(style))"
    }

    var body: some View {
        HStack {
            Button { daily.month -= 1 } label: { Image(systemName: "chevron.left").frame(width: 44, height: 44).contentShape(.rect) }
                .accessibilityLabel("Month before")
            Spacer()
            Button { daily.month = 0 } label: { Text(Self.name(daily.period)).font(.headline).lineLimit(1).minimumScaleFactor(0.7).frame(minHeight: 44) }
                .accessibilityHint(daily.month == 0 ? "" : "Goes back to this month")
            Spacer()
            Button { daily.month += 1 } label: { Image(systemName: "chevron.right").frame(width: 44, height: 44).contentShape(.rect) }
                .accessibilityLabel("Month after")
        }
        .fontWeight(.semibold).buttonStyle(.plain).fixedShape(.accessibility2)
        .sensoryFeedback(.selection, trigger: daily.month)
    }
}

extension Day {
    /// "Today", "Tomorrow", "Sat, Dec 20"
    func words(_ today: Day) -> String {
        switch today.days(to: self) {
        case 0: return "Today"
        case 1: return "Tomorrow"
        case -1: return "Yesterday"
        default:
            let style = Date.FormatStyle(timeZone: Day.calendar.timeZone).weekday(.abbreviated).month(.abbreviated).day()
            return date.formatted(year == today.year ? style : style.year())
        }
    }
}

/// One transaction: what, where, how much. Opens the form.
struct EntryRow: View {
    let entry: DailyBook.Entry
    var showsDay = false
    @EnvironmentObject private var daily: DailyStore
    @State private var draft: EntryDraft?
    @State private var deleting = false
    @State private var problem: String?

    private var book: DailyBook { daily.book }
    private var detail: String {
        var parts: [String] = []
        if showsDay { parts.append(entry.date.words(daily.sums.today)) }
        if !entry.note.isEmpty, let name = book.category(entry.category)?.name { parts.append(name) }
        let from = book.wallet(entry.wallet)?.name ?? ""
        parts.append(entry.type == .transfer ? "\(from) to \(book.wallet(entry.to)?.name ?? "")" : from)
        return parts.filter { !$0.isEmpty }.joined(separator: ", ")
    }

    var body: some View {
        Button { draft = EntryDraft(entry) } label: {
            HStack(spacing: 12) {
                Badge(icon: book.category(entry.category)?.icon ?? "tag.fill", color: book.group(of: entry.category)?.color ?? "#6B7FA8")
                Line(spacing: 8) {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(book.title(entry)).lineLimit(2)
                        Text(detail).font(.footnote).foregroundStyle(Color.soft).lineLimit(2)
                    }
                    Gap()
                    VStack(alignment: .trailing, spacing: 2) {
                        AmountText(entry: entry)
                        if entry.off == true { Text("Not in budget").font(.caption2).foregroundStyle(Color.soft) }
                    }
                }
            }
            .multilineTextAlignment(.leading)
            .frame(maxWidth: .infinity, minHeight: 48, alignment: .leading)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityHint("Opens it to change or delete")
        // Touch and hold for the quick actions; VoiceOver offers the same ones.
        .contextMenu {
            if daily.canChange {
                Button { draft = EntryDraft(entry) } label: { Label("Change", systemImage: "pencil") }
                Button { draft = EntryDraft(again: entry) } label: { Label("Add again today", systemImage: "plus.square.on.square") }
                Button(role: .destructive) { deleting = true } label: { Label("Delete", systemImage: "trash") }
            }
        }
        .confirmationDialog("Delete this transaction?", isPresented: $deleting, titleVisibility: .visible) {
            Button("Delete", role: .destructive) {
                let id = entry.id
                Task {
                    do { try await daily.change { $0.entries.removeAll { $0.id == id } } } catch is CancellationError {} catch { problem = error.localizedDescription }
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("The wallet's balance changes back, and any receipts on it are deleted too.") }
        .alert("That did not save", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
            Button("OK", role: .cancel) {}
        } message: { Text(problem ?? "") }
        .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
    }
}

struct AmountText: View {
    let entry: DailyBook.Entry
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let words = daily.sums.entryText(entry)
        SwiftUI.Group {
            switch entry.type {
            case .income: Text("+\(words)").foregroundStyle(Color("Good")).accessibilityLabel("Income, \(words)")
            case .expense: Text(words.hasPrefix("-") ? words : "−\(words)").foregroundStyle(Color("Minus")).accessibilityLabel("Expense, \(words)")
            case .transfer: Text(words).foregroundStyle(Color.soft).accessibilityLabel("Transfer, \(words)")
            }
        }
        .monospacedDigit().fontWeight(.medium).amount()
    }
}

/// Rows by day, newest first, with what each day came to.
struct EntryList: View {
    let entries: [DailyBook.Entry]
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let days = Dictionary(grouping: entries, by: \.date).sorted { $0.key > $1.key }
        LazyVStack(spacing: 16) {
            ForEach(days, id: \.key) { day, list in
                let sum = daily.sums.totals(list).left
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Text(day.words(daily.sums.today)).font(.headline).accessibilityAddTraits(.isHeader)
                        Spacer()
                        if abs(sum) > 0.004 { Text(daily.sums.total(sum)).font(.subheadline).monospacedDigit().foregroundStyle(Color.soft) }
                    }
                    .padding(.horizontal, 4)
                    VStack(spacing: 0) {
                        ForEach(list) { entry in
                            if entry.id != list.first?.id { Divider().padding(.leading, 52) }
                            EntryRow(entry: entry).padding(.vertical, 6)
                        }
                    }
                    .padding(.horizontal, 14).padding(.vertical, 4)
                    .background(Color("CardFill"), in: .rect(cornerRadius: 20, style: .continuous))
                }
            }
        }
    }
}

/// The first thing someone sees in an empty Daily.
struct DailyStart: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var making = false
    @State private var importing = false
    @State private var choosing = false

    var body: some View {
        Panel(title: "Start with a wallet") {
            Text("A wallet is a bank account, a card or cash. Add the ones you use, then log what you spend. Only you can see your Daily.")
                .foregroundStyle(Color.soft)
            Line {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Countries you use money in")
                    Text(daily.sums.countries.map { Land.of($0).flagged }.joined(separator: ", ")).font(.subheadline).foregroundStyle(Color.soft)
                }
                Gap()
                Button { choosing = true } label: { Text("Choose").frame(minWidth: 44, minHeight: 44).contentShape(Rectangle()) }.accessibilityLabel("Choose countries")
            }
            Button { making = true } label: { Text("Add a wallet").frame(maxWidth: .infinity, minHeight: 34) }.buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
            Button { importing = true } label: { Text("Bring in transactions from another app").frame(maxWidth: .infinity, minHeight: 34) }.buttonStyle(.bordered)
        }
        .sheet(isPresented: $making) { WalletForm(wallet: nil).environmentObject(daily) }
        .sheet(isPresented: $importing) { DailyImportView().environmentObject(daily) }
        .sheet(isPresented: $choosing) { CountriesForm().environmentObject(daily) }
    }
}

/// Icons to choose from, all of them Apple's own symbols.

struct IconPicker: View {
    @Binding var icon: String
    let color: String

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 48), spacing: 8)], spacing: 8) {
            ForEach(DailyIcons.all, id: \.self) { name in
                Button { icon = name } label: {
                    Image(systemName: name).font(.system(size: 18, weight: .medium)).foregroundStyle(icon == name ? .white : .primary)
                        .frame(width: 46, height: 46).background(icon == name ? Color(hex: Badge.colourful(color)) : Color("Page"), in: .circle)
                }
                .buttonStyle(.plain).accessibilityAddTraits(icon == name ? .isSelected : [])
            }
        }
        .padding(.vertical, 6)
        .sensoryFeedback(.selection, trigger: icon)
    }
}

struct ColorPick: View {
    @Binding var color: String
    var choices = DailyIcons.colors
    private static let names = [
        "#3D7A9A": "Sea blue", "#4F8FBF": "Sky blue", "#2FB79A": "Mint", "#5F9A46": "Leaf green", "#DDA033": "Gold", "#C27A2C": "Amber", "#E0664C": "Coral", "#C75F93": "Rose",
        "#8C6BB8": "Violet", "#5B63A8": "Indigo", "#6B7FA8": "Slate blue", "#8A6A4F": "Brown", "#145C5F": "Teal", "#2C5C78": "Harbour blue", "#3B4A8A": "Navy", "#6B3F7A": "Plum",
        "#8F3A56": "Berry", "#9A3F22": "Rust", "#8A5A12": "Bronze", "#2F6B3F": "Forest green", "#2B3A4A": "Slate",
    ]

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 44), spacing: 8)], spacing: 8) {
            ForEach(choices, id: \.self) { value in
                Button { color = value } label: {
                    Circle().fill(Color(hex: value)).strokeBorder(Color.primary.opacity(0.2)).frame(width: 36, height: 36)
                        .overlay { if value == color { Image(systemName: "checkmark").font(.footnote.bold()).foregroundStyle(.white) } }
                        .frame(width: 44, height: 44).contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel(Self.names[value] ?? "Colour").accessibilityAddTraits(value == color ? .isSelected : [])
            }
        }
        .padding(.vertical, 4)
        .sensoryFeedback(.selection, trigger: color)
    }
}

/// A form in a sheet that saves one change to the book.
struct DailySheet<Content: View>: View {
    let title: String
    var ready = true
    var save = "Save"
    /// Returns the change, or nothing when the sheet should stay open.
    /// Runs before the change is saved, and after it, such as making a wallet private.
    var first: (() async throws -> Void)?
    var after: (() async throws -> Void)?
    let change: () -> ((inout DailyBook) -> Void)?
    @ViewBuilder let content: Content

    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var problem: String?
    @State private var busy = false

    var body: some View {
        NavigationStack {
            Form {
                SwiftUI.Group {
                    if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                    content
                }
                .listRowBackground(Color("CardFill"))
            }
            .disabled(busy)
            .scrollDismissesKeyboard(.interactively)
            .page(title)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(busy) }
                ToolbarItem(placement: .confirmationAction) {
                    if busy { ProgressView() } else {
                        Button(save) {
                            guard let edit = change() else { return }
                            busy = true
                            Task {
                                do { try await first?(); try await daily.change(edit); try await after?(); dismiss() } catch is CancellationError {} catch { problem = error.localizedDescription }
                                busy = false
                            }
                        }
                        .fontWeight(.semibold).disabled(!ready)
                    }
                }
            }
            .interactiveDismissDisabled(busy)
        }
    }
}

/// An amount with a little adding up. The keys over the keyboard add + and −.
struct AmountField: View {
    let label: String
    let currency: Money
    @Binding var typed: String
    var big = false
    @FocusState.Binding var focused: Bool

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text(currency.symbol).foregroundStyle(Color.soft).accessibilityHidden(true)
            TextField("0", text: $typed)
                .keyboardType(.decimalPad).focused($focused)
                .multilineTextAlignment(big ? .center : .trailing)
                .fixedSize(horizontal: big, vertical: false)
                .onChange(of: typed) { _, text in
                    let cleaned = Typed.clean(text, digits: currency.digits)
                    if cleaned != text { typed = cleaned }
                }
                .accessibilityLabel("\(label) in \(currency.name)")
        }
        .monospacedDigit()
    }
}

struct SumKeys: ToolbarContent {
    @Binding var typed: String
    let currency: Money
    let done: () -> Void

    var body: some ToolbarContent {
        ToolbarItemGroup(placement: .keyboard) {
            Button { typed += "+" } label: { Image(systemName: "plus").frame(minWidth: 44, minHeight: 36) }.accessibilityLabel("Plus")
            Button { typed += "−" } label: { Image(systemName: "minus").frame(minWidth: 44, minHeight: 36) }.accessibilityLabel("Minus")
            Spacer()
            if typed.dropFirst().contains(where: { "+−".contains($0) }), let sum = Typed.value(typed, currency) {
                Text("= \(currency.text(sum))").font(.subheadline).monospacedDigit().foregroundStyle(Color.soft)
            }
            Button("Done", action: done).fontWeight(.semibold)
        }
    }
}
