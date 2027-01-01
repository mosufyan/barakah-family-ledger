import SwiftUI

struct DailyWallets: View {
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dynamicTypeSize) private var typeSize
    @State private var choice = 0
    @State private var card = 0
    @State private var making = false
    @State private var moving: EntryDraft?
    @AppStorage("dailyArchived") private var archived = false
    @AppStorage("dailyEverything") private var everything = false

    var body: some View {
        NavigationStack {
            let sums = daily.sums, open = sums.book.wallets.filter { !$0.archived }, everywhere = daily.book.wallets.filter { !$0.archived }
            DailyPage(title: "Wallets", color: daily.book.settings.walletsColor, choices: [(0, "")], choice: $choice) {
                VStack(spacing: 0) {
                    TabView(selection: $card) {
                        if everything {
                            figure("Everything", sums.worth(everything: true), Theme.gold, under: "Net worth \(sums.total(sums.worth()))").tag(0)
                        } else {
                            figure("Net worth", sums.worth(), Theme.gold).tag(0)
                        }
                        // Each kind with its whole total; wallets left out of net worth are said under it.
                        ForEach(Array(DailyBook.Kind.allCases.enumerated()), id: \.element) { at, kind in
                            let total = sums.kindTotal(kind)
                            if open.contains(where: { $0.kind == kind }) || total.all != 0 {
                                figure(kind.name, total.all, Self.tints[kind] ?? Theme.sky, outside: total.outside).tag(at + 1)
                            }
                        }
                    }
                    .tabViewStyle(.page(indexDisplayMode: .always)).frame(height: 160)
                    .sensoryFeedback(.selection, trigger: card)
                    let outside = sums.worth(everything: true) - sums.worth()
                    if abs(outside) > 0.004 {
                        Button { withAnimation(Motion.or(.snappy)) { everything.toggle(); card = 0 } } label: {
                            Label(everything ? "Show net worth" : "Show everything, \(sums.total(outside)) more", systemImage: "wallet.pass.fill")
                                .font(.footnote.weight(.semibold)).padding(.horizontal, 14).frame(minHeight: 36).background(.black.opacity(0.18), in: .capsule)
                                .frame(minHeight: 44).contentShape(.rect)
                        }
                        .buttonStyle(Pressed()).padding(.bottom, 6)
                        .accessibilityHint("Adds the wallets left out of net worth, such as retirement")
                    }
                    if !daily.isEmpty {
                        // Side by side, or one above the other once the words would not fit whole.
                        let pills = Group {
                            if daily.isOwn { pill("Add a wallet", "plus") { making = true } }
                            if daily.canChange { pill("Transfer", "arrow.left.arrow.right") {
                                var draft = EntryDraft(.transfer)
                                draft.entry.to = (open + everywhere).first { $0.id != draft.entry.wallet }?.id
                                moving = draft
                            }
                            .disabled(everywhere.count < 2) }
                        }
                        if typeSize.isAccessibilitySize { VStack(spacing: 10) { pills } } else { HStack(spacing: 12) { pills } }
                    }
                }
            } content: {
                if daily.isEmpty, daily.isOwn { DailyStart() } else if open.isEmpty, let country = sums.country {
                    EmptyState("No wallets in \(Land.of(country).short)", systemImage: "creditcard", description: Text("Add a bank account, a card or cash you use there."))
                }
                ForEach(DailyBook.Kind.allCases) { kind in
                    let list = open.filter { $0.kind == kind }
                    if !list.isEmpty { cards(kind.name, list) }
                }
                let old = sums.book.wallets.filter(\.archived)
                if !old.isEmpty {
                    Button(archived ? "Hide archived" : "Show \(old.count) archived") { withAnimation(Motion.or(.snappy)) { archived.toggle() } }.frame(minHeight: 44)
                    if archived { cards("Archived", old) }
                }
            }
            .navigationDestination(for: String.self) { WalletPage(id: $0) }
            .sheet(isPresented: $making) { WalletForm(wallet: nil).environmentObject(daily) }
            .sheet(item: $moving) { DailyEntryForm(draft: $0).environmentObject(daily) }
        }
    }

    private static let tints: [DailyBook.Kind: Color] = [
        .spending: Theme.sky, .cash: Color(hex: "#B8F0C8"), .savings: Theme.mint, .investing: Theme.violet,
        .retirement: Color(hex: "#C9E89A"), .children: Color(hex: "#FFC2DD"), .debt: Theme.coral, .other: Color(hex: "#B8C8FF"),
    ]

    private func figure(_ name: String, _ amount: Double, _ tint: Color, outside: Double = 0, under: String? = nil) -> some View {
        VStack(spacing: 4) {
            HStack(spacing: 6) { Circle().fill(tint).frame(width: 9, height: 9).shadow(color: tint, radius: 4).accessibilityHidden(true); Text(name).opacity(0.9) }.font(.callout)
            Text(daily.sums.total(amount)).font(.system(size: 50, weight: .medium, design: .serif)).monospacedDigit().amount().contentTransition(.numericText())
            if let under { Text(under).font(.caption).opacity(0.85).monospacedDigit() }
            else if outside > 0.004 { Text("\(daily.sums.total(outside)) not in net worth").font(.caption).opacity(0.85).monospacedDigit() }
        }
        .padding(.bottom, 34).padding(.horizontal, 8).accessibilityElement(children: .combine)
    }

    private func pill(_ name: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(name, systemImage: icon).font(.subheadline.weight(.semibold)).lineLimit(typeSize.isAccessibilitySize ? 2 : 1).minimumScaleFactor(0.85)
                .frame(maxWidth: .infinity, minHeight: 46).background(.black.opacity(0.22), in: .capsule)
        }
        .buttonStyle(Pressed())
    }

    private func cards(_ title: String, _ list: [DailyBook.Wallet]) -> some View {
        Panel(title: title) {
            VStack(spacing: 0) {
                ForEach(list) { wallet in
                    if wallet.id != list.first?.id { Divider().padding(.leading, 56) }
                    NavigationLink(value: wallet.id) { WalletRow(wallet: wallet) }.buttonStyle(.plain)
                }
            }
        }
    }
}

private struct WalletRow: View {
    let wallet: DailyBook.Wallet
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let balance = daily.balances[wallet.id] ?? 0
        HStack(spacing: 14) {
            Badge(icon: wallet.icon, color: wallet.color, size: 42)
            VStack(alignment: .leading, spacing: 6) {
                Line {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(wallet.name).lineLimit(2).multilineTextAlignment(.leading)
                        if !wallet.inNetWorth { Text("Not in net worth").font(.caption).foregroundStyle(Color.soft) }
                    }
                    Gap()
                    VStack(alignment: .trailing, spacing: 2) {
                        Text(wallet.currency.text(balance, decimals: daily.book.settings.decimals)).fontWeight(.medium).monospacedDigit().amount()
                        if wallet.currency != daily.sums.currency {
                            Text("about \(daily.sums.total(daily.sums.convert(balance, from: wallet.currency, to: daily.sums.currency)))").font(.caption).foregroundStyle(Color.soft).monospacedDigit().amount()
                        }
                    }
                }
                if let split = wallet.split(balance) {
                    let text = { (amount: Double) in wallet.currency.text(amount, decimals: daily.book.settings.decimals) }
                    Text("Cash \(text(split.cash)) · Invested \(text(split.invested))").font(.caption).foregroundStyle(Color.soft).monospacedDigit()
                }
                if let goal = wallet.goal, goal > 0 { Meter(share: balance / goal, color: Color(hex: wallet.color)) }
            }
            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7)).accessibilityHidden(true)
        }
        .frame(minHeight: 62).contentShape(.rect).accessibilityElement(children: .combine)
    }
}

private struct WalletPage: View {
    let id: String
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var draft: EntryDraft?
    @State private var editing = false
    @State private var all = false

    var body: some View {
        if let wallet = daily.book.wallet(id) {
            let balance = daily.balances[id] ?? 0
            let entries = daily.book.entries.filter { $0.wallet == id || $0.to == id }.enumerated().sorted { ($0.element.date, $0.offset) > ($1.element.date, $1.offset) }.map(\.element)
            ScrollView {
                VStack(spacing: 16) {
                    VStack(spacing: 6) {
                        Image(systemName: wallet.icon).font(.title).accessibilityHidden(true)
                        Text(wallet.kind == .debt && balance < 0 ? "Still to pay" : "Balance").font(.callout).opacity(0.85)
                        Text(wallet.currency.text(wallet.kind == .debt && balance < 0 ? -balance : balance, decimals: daily.book.settings.decimals))
                            .font(.system(size: 46, weight: .medium, design: .serif)).monospacedDigit().amount()
                        if let goal = wallet.goal, goal > 0 {
                            ProgressView(value: min(1, max(0, balance / goal))).tint(.white).padding(.top, 8).accessibilityHidden(true)
                            Text(balance >= goal ? "You reached your goal of \(wallet.currency.text(goal))" : "\(wallet.currency.text(goal - balance)) to go to \(wallet.currency.text(goal))").font(.callout)
                        }
                    }
                    .foregroundStyle(.white).multilineTextAlignment(.center).padding(24).frame(maxWidth: .infinity, minHeight: 190)
                    .background { RoundedRectangle(cornerRadius: 28, style: .continuous).fill(Color(hex: wallet.color)).overlay { RoundedRectangle(cornerRadius: 28, style: .continuous).fill(LinearGradient(colors: [.black.opacity(0.25), .black.opacity(0.5)], startPoint: .top, endPoint: .bottom)) } }
                    .accessibilityElement(children: .combine)
                    HStack(spacing: 10) {
                        action("Expense", "minus", .expense); action("Income", "plus", .income); action("Transfer", "arrow.left.arrow.right", .transfer)
                    }
                    if entries.isEmpty {
                        EmptyState("No transactions yet", systemImage: "tray", description: Text("What you add to this wallet shows here."))
                    } else {
                        EntryList(entries: all ? entries : Array(entries.prefix(15)))
                        if !all, entries.count > 15 { Button("See all \(entries.count) transactions") { all = true }.frame(minHeight: 44) }
                    }
                }
                .padding(16).frame(maxWidth: 720).frame(maxWidth: .infinity)
            }
            .page(wallet.name).bar(daily.book.settings.walletsColor)
            .toolbar { if daily.isOwn { ToolbarItem(placement: .primaryAction) { Button("Edit") { editing = true } } } }
            .sheet(isPresented: $editing) { WalletForm(wallet: wallet).environmentObject(daily) }
            .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
        } else {
            Color("Page").onAppear { dismiss() }
        }
    }

    private func action(_ name: String, _ icon: String, _ type: DailyBook.EntryKind) -> some View {
        Button {
            var new = EntryDraft(type, wallet: id)
            if type == .transfer { new.entry.to = daily.book.wallets.first { !$0.archived && $0.id != id }?.id }
            draft = new
        } label: {
            VStack(spacing: 6) { Image(systemName: icon).font(.headline).frame(height: 20); Text(name).font(.footnote.weight(.medium)).lineLimit(1).minimumScaleFactor(0.7) }
                .frame(maxWidth: .infinity, minHeight: 62).background(Color("CardFill"), in: .rect(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(Pressed()).disabled(type == .transfer && daily.book.wallets.filter { !$0.archived }.count < 2)
    }
}

struct WalletForm: View {
    let isNew: Bool
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var wallet: DailyBook.Wallet
    @State private var typed = ""
    @State private var goal = ""
    @State private var usual = false
    /// Its type and balance as it was opened, or nothing for a new one.
    private let given: (kind: DailyBook.Kind, balance: Double)?
    @State private var removing = false
    @State private var secret = false
    @StateObject private var run = Runner()
    @FocusState private var onBalance: Bool
    @FocusState private var onGoal: Bool
    @State private var cash = ""
    @FocusState private var onCash: Bool

    init(wallet: DailyBook.Wallet?) {
        isNew = wallet == nil
        var start = wallet ?? DailyBook.Wallet()
        let shown = DailyStore.shared.sums
        start.country = wallet?.place ?? shown.country ?? shown.countries[0]
        if wallet == nil { start.currency = Land.of(start.place).money }
        _wallet = State(initialValue: start)
        _goal = State(initialValue: start.goal.map { Typed.text($0, start.currency) } ?? "")
        _cash = State(initialValue: start.cash.map { Typed.text($0, start.currency) } ?? "")
        given = wallet.map { ($0.kind, $0.currency.coins(DailyStore.shared.balances[$0.id] ?? 0)) }
        if let wallet, let given {
            _typed = State(initialValue: Typed.text(wallet.kind.shown(given.balance, was: given.kind), wallet.currency))
            _usual = State(initialValue: DailyStore.shared.book.settings.wallet == wallet.id)
        }
        _secret = State(initialValue: DailyStore.shared.sharing.private.contains(wallet?.id ?? ""))
    }

    private static let starts: [(String, DailyBook.Kind, String, String)] = [
        ("Bank account", .spending, "building.columns.fill", "#3D7A9A"), ("Credit card", .spending, "creditcard.fill", "#E0664C"), ("Cash", .spending, "banknote.fill", "#5F9A46"),
        ("Savings", .savings, "chart.line.uptrend.xyaxis", "#2FB79A"), ("Rainy day fund", .savings, "umbrella.fill", "#4F8FBF"), ("Trip", .savings, "airplane", "#8C6BB8"), ("House", .savings, "house.fill", "#DDA033"),
        ("Investments", .investing, "chart.line.uptrend.xyaxis", "#1F9E7A"), ("Retirement", .retirement, "leaf.fill", "#6B8E3D"), ("Child's education", .children, "graduationcap.fill", "#C75F93"),
        ("Loan", .debt, "building.columns.fill", "#6B7FA8"), ("Personal debt", .debt, "person.2.fill", "#C75F93"), ("Car loan", .debt, "car.fill", "#5B63A8"),
    ]

    /// Its country's own currency first, then the person's others, then the rest.
    private var currencies: [Money] {
        var near: [Money] = []
        for money in [Land.of(wallet.place).money, wallet.currency] + daily.sums.countries.map({ Land.of($0).money }) + [.usd] where !near.contains(money) { near.append(money) }
        return near + Money.allCases.filter { !near.contains($0) }
    }
    private var used: Bool { daily.book.entries.contains { $0.wallet == wallet.id || $0.to == wallet.id } }

    var body: some View {
        let sharing = daily.sharing, id = wallet.id, secret = secret, daily = daily
        let changed = sharing.on && secret != sharing.private.contains(id)
        // Made private before it is saved, so the household never sees it, even for a moment.
        let keep: () async throws -> Void = { try await daily.share(on: true, hidden: secret ? sharing.private + [id] : sharing.private.filter { $0 != id }) }
        return DailySheet(title: isNew ? "New wallet" : "Edit wallet", ready: !wallet.name.trimmingCharacters(in: .whitespaces).isEmpty, first: changed && secret ? keep : nil, after: changed && !secret ? keep : nil) {
            var wallet = wallet
            wallet.name = String(wallet.name.trimmingCharacters(in: .whitespaces).prefix(60))
            wallet.goal = wallet.kind == .debt ? nil : Typed.value(goal, wallet.currency).flatMap { $0 > 0 ? $0 : nil }
            if wallet.kind == .debt { wallet.invest = nil }
            // Empty means not tracked; only kinds that hold investments keep it.
            wallet.cash = wallet.holdsCash ? Typed.value(cash, wallet.currency).flatMap { $0 >= 0 ? $0 : nil } : nil
            let wanted = wallet.kind.wanted(Typed.value(typed, wallet.currency) ?? 0, now: given?.balance)
            let usual = usual, isNew = isNew, sums = daily.sums
            return { book in
                // The first wallet somewhere new must not move the limits already set.
                if !book.countries.contains(wallet.place), !book.wallets.isEmpty || book.settings.countries != nil { book.settle(sums.rates) }
                if let wanted {
                    // What was in it at the start moves, so its transactions stay as they are.
                    let moved = isNew ? 0 : (DailySums(book, rates: sums.rates, today: sums.today).balances()[wallet.id] ?? 0) - (book.wallet(wallet.id)?.opening ?? 0)
                    wallet.opening = wallet.currency.coins(wanted - moved)
                } else { wallet.opening = book.wallet(wallet.id)?.opening ?? wallet.opening }
                book.put(wallet)
                if usual { book.settings.wallet = wallet.id } else if book.settings.wallet == wallet.id { book.settings.wallet = nil }
            }
        } content: {
            if isNew {
                Section("Start from") {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 10) {
                            ForEach(Self.starts, id: \.0) { name, kind, icon, color in
                                Button {
                                    (wallet.name, wallet.kind, wallet.icon, wallet.color) = (name, kind, icon, color)
                                } label: {
                                    VStack(spacing: 6) { Badge(icon: icon, color: color, size: 44); Text(name).font(.caption).lineLimit(2).multilineTextAlignment(.center) }.frame(width: 84)
                                }
                                .buttonStyle(.plain).accessibilityAddTraits(wallet.name == name ? .isSelected : [])
                            }
                        }
                        .padding(.vertical, 4)
                    }
                }
            }
            Section {
                TextField("Name", text: $wallet.name)
                Picker("Type", selection: $wallet.kind) { ForEach(DailyBook.Kind.allCases) { Text($0.name).tag($0) } }
                    .onChange(of: wallet.kind) { old, new in
                        // The balance as each type shows it, until someone types another.
                        guard let given, typed == Typed.text(old.shown(given.balance, was: given.kind), wallet.currency) else { return }
                        typed = Typed.text(new.shown(given.balance, was: given.kind), wallet.currency)
                    }
                Picker("Country", selection: Binding(get: { wallet.place }, set: { code in
                    wallet.country = code
                    if !used { wallet.currency = Land.of(code).money }
                })) {
                    let mine = daily.sums.countries
                    Section("Yours") { ForEach(mine, id: \.self) { Text(Land.of($0).flagged).tag($0) } }
                    Section("More countries") { ForEach(Land.all.filter { !mine.contains($0.code) }) { Text("\($0.flag) \($0.name)").tag($0.code) } }
                }
                Picker("Currency", selection: $wallet.currency) { ForEach(currencies) { Text("\($0.name) (\($0.rawValue))").tag($0) } }.disabled(used)
                amount(wallet.kind == .debt ? "Still to pay" : isNew ? "In it today" : "Balance now", $typed, $onBalance)
                if wallet.kind != .debt { amount("Goal", $goal, $onGoal) }
                if wallet.holdsCash { amount("Cash in it", $cash, $onCash) }
                if wallet.kind != .debt {
                    Picker("Investment", selection: $wallet.invest) {
                        Text("No").tag(String?.none)
                        ForEach(DailyBook.investing, id: \.id) { Text($0.name).tag(String?.some($0.id)) }
                    }
                }
            } footer: { Quiet {
                let words = [used ? "The currency can't change once a wallet has transactions." : "", wallet.invest != nil && wallet.kind != .debt ? "Money you move into this wallet can fill Investments in Barakah." : wallet.kind == .investing ? "Say what it holds, and money you move into it can fill Investments in Barakah." : ""].filter { !$0.isEmpty }
                if !words.isEmpty { Text(words.joined(separator: " ")) }
            } }
            Section {
                Toggle("Count in net worth", isOn: $wallet.inNetWorth)
                Toggle("Use for new transactions", isOn: $usual)
                if !isNew { Toggle("Archive", isOn: $wallet.archived) }
            } footer: { Quiet { if !isNew { Text("An archived wallet is hidden from lists. Its history stays.") } } }
            if daily.sharing.on {
                Section {
                    Toggle("Private", isOn: $secret)
                } footer: { Quiet { Text("Nobody you share with sees this wallet or its transactions.") } }
            }
            Section("Colour") { ColorPick(color: $wallet.color) }
            Section("Icon") { IconPicker(icon: $wallet.icon, color: wallet.color) }
            if !isNew { Section { Button("Delete wallet", role: .destructive) { removing = true } } }
        }
        .alert("Delete \(wallet.name)?", isPresented: $removing) {
            Button("Delete", role: .destructive) { let id = wallet.id, sums = daily.sums; run { try await daily.change { $0.remove(wallet: id, today: sums.today, rates: sums.rates) }; dismiss(); return nil } }
            Button("Cancel", role: .cancel) {}
        } message: {
            let count = daily.book.entries.filter { $0.wallet == wallet.id || $0.to == wallet.id }.count
            Text(count == 0 ? "This can't be undone." : "Its \(count) transaction\(count == 1 ? "" : "s") go too, and this can't be undone. To keep them, archive it instead.")
        }
        .reports(run)
    }

    private func amount(_ name: String, _ typed: Binding<String>, _ focus: FocusState<Bool>.Binding) -> some View {
        Line { Text(name); Gap(); AmountField(label: name, currency: wallet.currency, typed: typed, focused: focus) }
            .contentShape(.rect).onTapGesture { focus.wrappedValue = true }
            .toolbar { if focus.wrappedValue { SumKeys(typed: typed, currency: wallet.currency) { focus.wrappedValue = false } } }
    }
}
