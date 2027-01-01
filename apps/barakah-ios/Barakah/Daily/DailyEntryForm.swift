import SwiftUI

/// What the form opens with: a new transaction, one to change, or a repeating bill.
@MainActor
struct EntryDraft: Identifiable {
    nonisolated let id = UUID()
    var entry: DailyBook.Entry
    var bill: DailyBook.Bill?
    var isNew = false
    /// Set when it is made from the list of repeating ones.
    var repeats: Repeats?

    init(_ type: DailyBook.EntryKind, wallet: String? = nil, repeats: Repeats? = nil) {
        let store = DailyStore.shared, book = store.book
        entry = DailyBook.Entry(type: type, wallet: wallet ?? book.usualWallet(in: store.sums.country)?.id ?? book.usualWallet?.id ?? "", category: book.usualCategory(type), date: DailyStore.shared.sums.today)
        isNew = true
        self.repeats = repeats
    }
    init(_ entry: DailyBook.Entry) { self.entry = entry }
    /// The same transaction again, dated today, as a new one to check and save.
    init(again entry: DailyBook.Entry) {
        var copy = entry
        copy.id = DailyBook.newID()
        copy.date = DailyStore.shared.sums.today
        self.entry = copy
        isNew = true
    }
    init(_ bill: DailyBook.Bill) {
        entry = bill.entry(on: bill.next)
        self.bill = bill
    }
}

struct DailyEntryForm: View {
    let draft: EntryDraft
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var entry: DailyBook.Entry
    @State private var typed: String
    /// The rate of a transfer between currencies.
    @State private var cross: TransferRate
    @State private var fee = ""
    /// Made once, so a save tried again is the same fee.
    @State private var feeID = DailyBook.newID()
    @State private var repeats: Repeats?
    /// A later date counts now ("Add now", as in Buddy) or waits for its day ("Schedule").
    /// A new one counts now; one already saved keeps what it was.
    @State private var addNow: Bool
    /// Made once, so pressing Save again after a lost answer is the same bill.
    @State private var newBill = DailyBook.Bill()
    @State private var picking = false
    /// Which picker is open: wallet, to, day or repeat.
    @State private var choosing: Choosing?
    enum Choosing: String, Identifiable { case wallet, to, day, repeats; var id: Self { self } }
    @State private var deleting = false
    @State private var leaving = false
    /// What the form opened with, so closing asks first only when something was typed or changed.
    private let opened: (entry: DailyBook.Entry, typed: String, cross: TransferRate)
    @State private var busy = false
    @State private var problem: String?
    @State private var receiptAsks = DailyReceiptAsks()
    @FocusState private var onAmount: Bool
    @FocusState private var onArrived: Bool
    @FocusState private var onRate: Bool
    @FocusState private var onFee: Bool
    @FocusState private var onNote: Bool

    init(draft: EntryDraft) {
        self.draft = draft
        _entry = State(initialValue: draft.entry)
        _typed = State(initialValue: draft.isNew ? "" : Typed.text(draft.entry.amount, DailyStore.shared.book.wallet(draft.entry.wallet)?.currency ?? .usd))
        _repeats = State(initialValue: draft.bill?.repeats ?? draft.repeats)
        _addNow = State(initialValue: draft.isNew ? true : draft.entry.now == true)
        let store = DailyStore.shared, saved = draft.entry
        var cross = TransferRate(mine: draft.isNew && TransferRate.usedMine)
        if saved.type == .transfer, let from = store.book.wallet(saved.wallet)?.currency, let into = store.book.wallet(saved.to)?.currency, from != into {
            let amount = Typed.value(_typed.wrappedValue, from)
            if !draft.isNew { cross = TransferRate(first: .init(amount: amount ?? 0, toAmount: saved.toAmount, arrived: store.sums.arrived(saved), from: from, to: into)) }
            Self.follow(&cross, from, into, amount)
        }
        _cross = State(initialValue: cross)
        opened = (draft.entry, _typed.wrappedValue, cross)
    }

    private var edited: Bool {
        daily.canChange && (entry != opened.entry || typed != opened.typed || (exchanged && cross != opened.cross) || !fee.isEmpty)
    }

    private var book: DailyBook { daily.book }
    private var from: Money { book.wallet(entry.wallet)?.currency ?? .usd }
    private var into: Money { book.wallet(entry.to)?.currency ?? from }
    private var amount: Double? { Typed.value(typed, from) }
    private var exchanged: Bool { entry.type == .transfer && book.wallet(entry.to) != nil && from != into }
    private var todays: Double? { TransferRate.todays(daily.live, from, into) }
    /// A fee is one more expense, so only for a new transfer that happens once and counts now.
    private var takesFee: Bool { draft.isNew && exchanged && repeats == nil && !(later && !addNow) }
    private var feeFits: Bool { !takesFee || fee.isEmpty || (Typed.value(fee, from) ?? -1) >= 0 }

    private static func follow(_ cross: inout TransferRate, _ from: Money, _ into: Money, _ amount: Double?) {
        let store = DailyStore.shared, mine = cross.mode == .mine
        cross.follow(from, into, amount) { mine ? TransferRate.last(in: store.book, from, into) ?? TransferRate.todays(store.live, from, into) : nil }
    }
    private func follow() { if exchanged { Self.follow(&cross, from, into, amount) } }
    private var ready: Bool {
        DailyBook.noteFits(entry.note) && book.canSave(entry, amount: amount) && (!exchanged || cross.problem(todays) == nil) && feeFits
    }
    private var title: String {
        if draft.bill != nil { return "Edit repeating \(entry.type.rawValue)" }
        return draft.isNew ? "New \(entry.type.rawValue)" : "Edit \(entry.type.rawValue)"
    }

    var body: some View {
        NavigationStack {
            Form {
                SwiftUI.Group {
                    Section {
                        VStack(spacing: 18) {
                            Picker("Type", selection: $entry.type) { ForEach(DailyBook.EntryKind.allCases) { Text($0.name).tag($0) } }
                                .pickerStyle(.segmented)
                            AmountField(label: "Amount", currency: from, typed: $typed, big: true, focused: $onAmount)
                                .font(.system(size: typed.count < 8 ? 54 : typed.count < 12 ? 40 : typed.count < 18 ? 28 : 18, weight: .medium, design: .serif))
                                .fixedShape(.large).frame(maxWidth: .infinity, minHeight: 64).contentShape(.rect).onTapGesture { onAmount = true }
                        }
                        .padding(.vertical, 6)
                    }
                    if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                    Section {
                        // A transfer is always a Transfer, so there is nothing to choose.
                        if entry.type != .transfer {
                            Button { onAmount = false; onNote = false; picking = true } label: {
                                row("Category") {
                                    HStack(spacing: 8) {
                                        Badge(icon: book.category(entry.category)?.icon ?? "tag.fill", color: book.group(of: entry.category)?.color ?? "#6B7FA8", size: 28)
                                        Text(book.category(entry.category)?.name ?? "Choose")
                                    }
                                }
                            }
                            .foregroundStyle(.primary)
                        }
                        walletRow(entry.type == .transfer ? "From" : "Wallet", entry.wallet, .wallet)
                        if entry.type == .transfer {
                            walletRow("To", entry.to, .to)
                            Button("Swap the two wallets", systemImage: "arrow.up.arrow.down") {
                                guard let to = entry.to else { return }
                                (entry.wallet, entry.to) = (to, entry.wallet)
                            }
                            .disabled(entry.to == nil)
                        }
                        if exchanged { crossing }
                        TextField("Note", text: $entry.note, axis: .vertical).lineLimit(1...3).focused($onNote)
                            // The field is never cut behind the writer's back: past the limit the counter
                            // says how much to take out, and Save waits. (Cutting while typing left the
                            // extra letters showing in the field though they were not in the note.)
                            .onChange(of: DailyBook.noteFits(entry.note)) { _, fits in
                                if !fits { AccessibilityNotification.Announcement("A note can be \(DailyBook.noteLimit) characters at most.").post() }
                            }
                        if let count = DailyBook.noteCount(entry.note) {
                            Text(count).font(.footnote).monospacedDigit()
                                .foregroundStyle(DailyBook.noteLength(entry.note) >= DailyBook.noteLimit ? Color("Bad") : Color.soft)
                                .frame(maxWidth: .infinity, alignment: .trailing)
                                .accessibilityLabel("Note, \(count)")
                        }
                    }
                    Section {
                        dayRow
                        Button { choose(.repeats) } label: {
                            row("Repeat") { HStack(spacing: 8) { RhythmBadge(rhythm: repeats); Text(repeats?.name ?? "Never") } }
                        }
                        .foregroundStyle(.primary)
                        if later {
                            Picker("When", selection: $addNow) {
                                Text("Add now").tag(true)
                                Text("Schedule").tag(false)
                            }
                            .pickerStyle(.segmented)
                            .accessibilityLabel("When it counts")
                        }
                    } footer: { Quiet { if let words = repeatWords { Text(words) } } }
                    Section {
                        Toggle("Leave out of the budget", isOn: Binding(get: { entry.off == true }, set: { entry.off = $0 ? true : nil }))
                    }
                    // Receipts only on your own saved expense.
                    if !draft.isNew, draft.bill == nil, daily.isOwn, entry.type == .expense {
                        DailyReceipts(entry: entry.id, asks: receiptAsks)
                    }
                    if !draft.isNew, daily.canChange {
                        Section { Button(draft.bill == nil ? "Delete" : "Stop repeating", role: .destructive) { deleting = true } }
                    }
                    if let by = draft.bill?.by ?? draft.entry.by, let at = draft.bill?.at ?? draft.entry.at {
                        Text("Changed by \(daily.name(by)), \(Date(timeIntervalSince1970: at).formatted(.dateTime.month(.abbreviated).day().hour().minute()))")
                            .font(.footnote).foregroundStyle(Color.soft).listRowBackground(Color.clear)
                    }
                }
                .listRowBackground(Color.card)
            }
            .disabled(busy || !daily.canChange)
            .scrollDismissesKeyboard(.interactively)
            .page(daily.canChange ? title : entry.type.name)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button(daily.canChange ? "Cancel" : "Close") { if edited { leaving = true } else { dismiss() } }
                        .disabled(busy)
                        .confirmationDialog("Discard this transaction?", isPresented: $leaving, titleVisibility: .visible) {
                            Button("Discard changes", role: .destructive) { dismiss() }
                            Button("Keep editing", role: .cancel) {}
                        } message: { Text("What you typed is not saved.") }
                }
                if daily.canChange {
                    ToolbarItem(placement: .confirmationAction) {
                        if busy { ProgressView() } else { Button("Save", action: save).fontWeight(.semibold).disabled(!ready) }
                    }
                }
                if onArrived { SumKeys(typed: arrived, currency: into) { onArrived = false } }
                else if onRate { SumKeys(typed: rate, currency: TransferRate.pair(from, into).more) { onRate = false } }
                else if onFee { SumKeys(typed: $fee, currency: from) { onFee = false } }
                else if onAmount { SumKeys(typed: $typed, currency: from) { onAmount = false } }
            }
            // A swipe down can't lose what was typed: it stops, and Cancel asks first.
            .interactiveDismissDisabled(busy || edited)
            .onAppear { if draft.isNew, daily.canChange { onAmount = true } }
            .onChange(of: entry.type) { _, type in
                entry.category = book.usualCategory(type)
                if type != .transfer { entry.to = nil } else if entry.to == nil {
                    entry.to = book.wallets.first { !$0.archived && $0.id != entry.wallet && $0.kind == .savings }?.id ?? book.wallets.first { !$0.archived && $0.id != entry.wallet }?.id
                }
            }
            .receiptAsks(receiptAsks)
            .sheet(isPresented: $picking) { CategoryPicker(type: entry.type, chosen: $entry.category).environmentObject(daily) }
            .sheet(item: $choosing) { which in
                SwiftUI.Group {
                    switch which {
                    case .wallet: WalletPicker(title: entry.type == .transfer ? "From wallet" : "Wallet", chosen: $entry.wallet, leaveOut: entry.type == .transfer ? entry.to : nil)
                    case .to: WalletPicker(title: "To wallet", chosen: Binding(get: { entry.to ?? "" }, set: { entry.to = $0 }), leaveOut: entry.wallet)
                    case .day: DayPicker(title: draft.bill == nil ? "Date" : "Next on", chosen: $entry.date)
                    case .repeats: RepeatPicker(chosen: $repeats, never: draft.bill == nil)
                    }
                }
                .environmentObject(daily)
                // A date or a rhythm is a short choice: half the screen keeps the form in view. Wallets can be many.
                .presentationDetents(which == .day || which == .repeats ? [.medium, .large] : [.large])
                .presentationDragIndicator(.visible)
            }
            .onChange(of: typed) { _, _ in follow() }
            .onChange(of: from) { _, _ in fee = ""; follow() }
            .onChange(of: entry.to) { _, _ in follow() }
            .alert(draft.bill == nil ? "Delete this transaction?" : "Stop repeating this?", isPresented: $deleting) {
                Button(draft.bill == nil ? "Delete" : "Stop", role: .destructive) {
                    let id = entry.id, bill = draft.bill?.id
                    run { book in if let bill { book.bills.removeAll { $0.id == bill } } else { book.entries.removeAll { $0.id == id } } }
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text(draft.bill == nil ? "The wallet's balance changes back, and any receipts on it are deleted too." : "Transactions it already added stay.")
            }
        }
    }

    private func row(_ name: String, @ViewBuilder _ value: () -> some View) -> some View {
        Line { Text(name); Gap(); value() }.frame(maxWidth: .infinity, minHeight: 32, alignment: .leading).contentShape(.rect)
    }

    private func choose(_ which: Choosing) { onAmount = false; onNote = false; onArrived = false; onRate = false; onFee = false; choosing = which }

    private var rate: Binding<String> { Binding(get: { cross.rateText }, set: { cross.typeRate($0) }) }
    private var arrived: Binding<String> { Binding(get: { cross.arrivedText }, set: { cross.typeArrived($0) }) }

    /// Between two currencies: today's rate or one's own, what arrives, and a fee.
    @ViewBuilder private var crossing: some View {
        let pair = TransferRate.pair(from, into), problem = cross.problem(todays)
        Picker("Exchange rate", selection: Binding(get: { cross.mode }, set: { mode in
            (onRate, onArrived) = (false, false)
            cross.choose(mode, todays ?? TransferRate.last(in: book, from, into))
        })) { ForEach(TransferRate.Mode.allCases) { Text($0.name).tag($0) } }
            .pickerStyle(.segmented)
        if cross.mode == .mine {
            row("1 \(pair.one.rawValue) =") { AmountField(label: "1 \(pair.one.name)", currency: pair.more, typed: rate, digits: TransferRate.digits, focused: $onRate) }
            row("Arrives as") { AmountField(label: "Amount that arrives", currency: into, typed: arrived, focused: $onArrived) }
        } else {
            row("Arrives as") {
                Text(problem == nil ? cross.arrived(todays).map { into.text($0) } ?? "–" : "–").fontWeight(.semibold).monospacedDigit().amount()
            }
            .accessibilityElement(children: .combine)
        }
        Text(cross.words(todays)).font(.footnote).foregroundStyle(problem == nil ? Color.soft : Color("Bad"))
        if takesFee {
            row("Fee") { AmountField(label: "Fee", currency: from, typed: $fee, focused: $onFee) }
            Text(feeFits ? "Optional. Saved as an expense of its own in \(book.wallet(entry.wallet)?.name ?? "this wallet")." : "Use a number above 0.")
                .font(.footnote).foregroundStyle(feeFits ? Color.soft : Color("Bad"))
        }
    }

    private func walletRow(_ name: String, _ id: String?, _ which: Choosing) -> some View {
        let wallet = book.wallet(id ?? "")
        return Button { choose(which) } label: {
            row(name) {
                HStack(spacing: 8) {
                    Badge(icon: wallet?.icon ?? "wallet.pass.fill", color: wallet?.color ?? "#6B7FA8", size: 28)
                    Text(wallet?.name ?? "Choose")
                }
            }
        }
        .foregroundStyle(.primary)
    }

    private var dayRow: some View {
        Button { choose(.day) } label: {
            row(draft.bill == nil ? "Date" : "Next on") {
                HStack(spacing: 8) {
                    Badge(icon: "calendar", color: entry.date == daily.sums.today ? "#2FB79A" : "#4A7FB5", size: 28)
                    Text(entry.date.words(daily.sums.today))
                }
            }
        }
        .foregroundStyle(.primary)
    }

    /// Only a later date that does not repeat has the choice; bills post on their day.
    private var later: Bool { repeats == nil && draft.bill == nil && entry.date > daily.sums.today }

    private var repeatWords: String? {
        guard let repeats else {
            guard later else { return nil }
            let day = entry.date.words(daily.sums.today).lowercasedStart
            return addNow ? "It is in your wallet now, dated \(day)." : "It counts in your wallet from \(day)."
        }
        let first = repeats.first(from: entry.date)
        return "\(first == entry.date ? "Starts" : "First") \(first.words(daily.sums.today).lowercasedStart), then \(repeats.name.lowercased())."
    }

    private func save() {
        guard ready, let amount else { return }
        (onAmount, onNote, onArrived, onRate, onFee) = (false, false, false, false, false)
        var entry = entry
        entry.amount = amount
        entry.note = entry.note.trimmingCharacters(in: .whitespacesAndNewlines)
        // Only a later date that was added now keeps the mark.
        entry.now = later && addNow ? true : nil
        // Kept with the entry, so a later change of rate does not move an old balance.
        entry.toAmount = exchanged ? cross.toSave(todays) : nil
        if exchanged, draft.isNew { TransferRate.remember(cross.mode) }
        let today = daily.sums.today
        let sameDay = entry.date == draft.entry.date

        if let repeats {
            let first = repeats.first(from: entry.date)
            var bill = draft.bill ?? newBill
            // Only a new day or rhythm moves the start: the 31st stays the 31st.
            if draft.bill == nil || !sameDay || repeats != bill.repeats { (bill.start, bill.next) = (first, first) }
            (bill.type, bill.amount, bill.wallet, bill.to, bill.toAmount) = (entry.type, entry.amount, entry.wallet, entry.to, entry.toAmount)
            (bill.category, bill.note, bill.off, bill.repeats) = (entry.category, entry.note, entry.off, repeats)
            // A transaction that already exists is its own first time.
            let keeps = draft.bill == nil && !draft.isNew
            if keeps {
                entry.bill = bill.id
                bill.start = entry.date
                bill.next = first > entry.date ? first : repeats.next(after: entry.date, start: entry.date)
            }
            run { book in
                if keeps { book.put(entry) }
                // Made twice after a lost answer, it must not go back to its first day.
                if let known = book.bills.first(where: { $0.id == bill.id }), draft.bill == nil { bill.next = known.next }
                book.put(bill)
                book.postBills(through: today)
            }
        } else {
            let paid = takesFee ? Typed.value(fee, from) ?? 0 : 0, feeID = feeID
            run { book in
                book.put(entry)
                if paid > 0 { book.put(TransferRate.fee(paid, for: entry, id: feeID, in: book)) }
            }
        }
    }

    private func run(_ edit: @escaping (inout DailyBook) -> Void) {
        // Shown at once; the upload goes on behind the screen and says so if it fails.
        problem = nil
        do { try daily.changeNow(edit); dismiss() } catch { problem = error.localizedDescription }
    }
}

extension String {
    /// "Today" inside a sentence.
    var lowercasedStart: String { ["Today", "Tomorrow", "Yesterday"].contains(self) ? lowercased() : self }
}

// MARK: - Choosing a category

struct CategoryPicker: View {
    let type: DailyBook.EntryKind
    @Binding var chosen: String
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""
    @State private var making = false

    private var flow: DailyBook.Flow { type == .expense ? .expense : type == .income ? .income : .savings }

    var body: some View {
        let book = daily.book
        // The kind that fits comes first, but nothing is out of reach.
        let groups = book.groups.filter { $0.type == flow } + book.groups.filter { $0.type != flow }
        let frequent = search.isEmpty ? book.frequent(type) : []
        NavigationStack {
            List {
                SwiftUI.Group {
                    if !frequent.isEmpty { Section("Most used") { ForEach(frequent, content: row) } }
                    ForEach(groups) { group in
                        let list = book.categories.filter { $0.group == group.id && $0.removed != true && (search.isEmpty || $0.name.localizedStandardContains(search)) }
                        if !list.isEmpty { Section(group.name) { ForEach(list, content: row) } }
                    }
                }
                .listRowBackground(Color.card)
            }
            .page("Category")
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always), prompt: "Search categories")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .primaryAction) { Button("New", systemImage: "plus") { making = true } }
            }
            .sheet(isPresented: $making) { CategoryForm(category: nil, flow: flow).environmentObject(daily) }
        }
    }

    private func row(_ category: DailyBook.Category) -> some View {
        Button { chosen = category.id; dismiss() } label: {
            HStack(spacing: 12) {
                Badge(icon: category.icon, color: daily.book.group(of: category.id)?.color ?? "#6B7FA8", size: 34)
                Text(category.name)
                Spacer()
                if category.id == chosen { Image(systemName: "checkmark").foregroundStyle(Color.brand) }
            }
            .contentShape(.rect)
        }
        .foregroundStyle(.primary)
        .accessibilityAddTraits(category.id == chosen ? .isSelected : [])
    }
}
