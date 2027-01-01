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
            DailyPage(title: "Wallets", color: daily.book.settings.top(.wallets), choices: [(0, "")], choice: $choice, rates: nil) {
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
                                figure(kind.name, total.all, Self.tints[kind] ?? Theme.sky, outside: total.outside, waits: total.waiting > 0.004 ? (kind == .cash ? "\(sums.total(total.waiting)) waits in Investments" : "and \(sums.total(total.waiting)) in cash") : nil).tag(at + 1)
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
                    if !list.isEmpty { cards(kind.name, list, kind.holdsCash ? sums.investing(of: kind) : nil) }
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

    private func figure(_ name: String, _ amount: Double, _ tint: Color, outside: Double = 0, under: String? = nil, waits: String? = nil) -> some View {
        VStack(spacing: 4) {
            HStack(spacing: 6) { Circle().fill(tint).frame(width: 9, height: 9).shadow(color: tint, radius: 4).accessibilityHidden(true); Text(name).opacity(0.9) }.font(.callout)
            Text(daily.sums.total(amount)).font(.system(size: 50, weight: .medium, design: .serif)).monospacedDigit().amount().contentTransition(.numericText())
            if let waits { Text(waits).font(.caption).opacity(0.85).monospacedDigit() }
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

    private func cards(_ title: String, _ list: [DailyBook.Wallet], _ together: DailySums.Together? = nil) -> some View {
        let each = daily.sums.investing(of: nil).each
        return Panel(title: title) {
            if let together {
                VStack(alignment: .leading, spacing: 10) {
                    InvestFacts(figures: together.all) { daily.sums.total($0) }
                    if together.count > 1 {
                        ForEach([together.knownText, together.cashText].compactMap { $0 }, id: \.self) { Text($0).font(.footnote).foregroundStyle(Color.soft) }
                    }
                }
                .padding(14).background(Color.primary.opacity(0.045), in: .rect(cornerRadius: 18, style: .continuous))
            }
            VStack(spacing: 0) {
                ForEach(list) { wallet in
                    if wallet.id != list.first?.id { Divider().padding(.leading, 56) }
                    NavigationLink(value: wallet.id) { WalletRow(wallet: wallet, invest: each[wallet.id]) }.buttonStyle(.plain)
                }
            }
        }
    }
}

/// "Gain $1,120.00 (20%)" with an arrow up, or a loss with one down. The word is always there, so colour is never alone.
private struct GainLine: View {
    let gain: Double
    let percent: Double?
    let say: (Double) -> String

    var body: some View {
        InvestGain(word: DailySums.Invested.word(gain), text: say(abs(gain)), share: percent.map(DailySums.Invested.share))
    }
}

/// What an investing wallet, or a whole group, is made of. What nobody said has no figure, never a zero.
private struct InvestFacts: View {
    let figures: DailySums.Invested
    let say: (Double) -> String
    @Environment(\.dynamicTypeSize) private var typeSize

    private static let cash = Color(light: "#2C7FB8", dark: "#7CC0EE"), inside = Color(light: "#7B5CC4", dark: "#BBA4F2")

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            let pair = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
            pair {
                // Without its cash, a wallet is one figure: nothing says how much of it is invested.
                if figures.cash == nil {
                    fact("Worth now", figures.worth)
                    if let putIn = figures.putIn { fact("You put in", putIn) }
                } else {
                    fact("Invested now", figures.stake, Self.inside)
                    if let cost = figures.cost { fact("You invested", cost) }
                }
            }
            if let gain = figures.gain { GainLine(gain: gain, percent: figures.percent, say: say) }
            if let cash = figures.cash {
                let stake = max(0, figures.stake)
                if cash + stake > 0 { bar(stake / (cash + stake)) }
                fact("Cash, not invested", cash, Self.cash)
                Text("Account total \(say(figures.worth))" + (figures.putIn.map { ". You put in \(say($0)), cash included." } ?? "")).font(.footnote).foregroundStyle(Color.soft).monospacedDigit()
            }
        }
    }

    private func fact(_ name: String, _ amount: Double, _ tint: Color? = nil) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            HStack(spacing: 6) {
                if let tint { Circle().fill(tint).frame(width: 9, height: 9).accessibilityHidden(true) }
                Text(name).font(.footnote).foregroundStyle(Color.soft)
            }
            Text(say(amount)).font(.headline).monospacedDigit().amount()
        }
        .frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
    }

    /// Investments against cash. Both are in words under it, so it is for the eye alone.
    private func bar(_ share: Double) -> some View {
        GeometryReader { space in
            let gap: CGFloat = share > 0 && share < 1 ? 3 : 0, wide = max(0, space.size.width - gap)
            HStack(spacing: gap) {
                if share > 0 { Capsule().fill(Self.inside).frame(width: share < 1 ? max(0, min(wide - 6, max(6, wide * share))) : wide) }
                if share < 1 { Capsule().fill(Self.cash) }
            }
        }
        .frame(height: 10).accessibilityHidden(true)
    }
}

private struct WalletRow: View {
    let wallet: DailyBook.Wallet
    var invest: DailySums.Invested?
    @EnvironmentObject private var daily: DailyStore

    var body: some View {
        let balance = daily.balances[wallet.id] ?? 0
        // Once its cash is known, the figure is what is invested; the whole account is in the lines under it.
        let split = invest?.cash != nil, main = split ? invest?.stake ?? balance : balance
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
                        Text(wallet.currency.text(main, decimals: daily.book.settings.decimals)).fontWeight(.medium).monospacedDigit().amount()
                        if split { Text("Invested").font(.caption).foregroundStyle(Color.soft) }
                        if wallet.currency != daily.sums.currency {
                            Text("about \(daily.sums.total(daily.sums.convert(main, from: wallet.currency, to: daily.sums.currency)))").font(.caption).foregroundStyle(Color.soft).monospacedDigit().amount()
                        }
                    }
                }
                if let invest {
                    let say = { (amount: Double) in wallet.currency.text(amount, decimals: daily.book.settings.decimals) }
                    if let gain = invest.gain { GainLine(gain: gain, percent: invest.percent, say: say).font(.subheadline) }
                    else if daily.isOwn { Text("Add what you put in").font(.subheadline.weight(.medium)).foregroundStyle(Color.brand) }
                    let parts = (split ? [invest.cost.map { "You invested \(say($0))" }, invest.cash.map { "Cash, not invested \(say($0))" }, "Account total \(say(invest.worth))"] : [invest.putIn.map { "You put in \(say($0))" }]).compactMap { $0 }
                    if !parts.isEmpty {
                        VStack(alignment: .leading, spacing: 2) { ForEach(parts, id: \.self) { Text($0) } }
                            .font(.caption).foregroundStyle(Color.soft).monospacedDigit()
                    }
                }
                if let goal = wallet.goal, goal > 0 { Meter(share: balance / goal, color: Color(hex: wallet.color)) }
            }
            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7)).accessibilityHidden(true)
        }
        .padding(.vertical, invest == nil ? 0 : 12).frame(minHeight: 62).contentShape(.rect).accessibilityElement(children: .combine)
    }
}

private struct WalletPage: View {
    let id: String
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var draft: EntryDraft?
    @State private var editing = false
    /// The form, opened at what was put in.
    @State private var adding = false
    @State private var valuing = false
    @State private var all = false

    var body: some View {
        if let wallet = daily.book.wallet(id) {
            let balance = daily.balances[id] ?? 0, invest = daily.sums.investing([wallet]).each[id]
            let entries = daily.book.entries.filter { $0.wallet == id || $0.to == id }.enumerated().sorted { ($0.element.date, $0.offset) > ($1.element.date, $1.offset) }.map(\.element)
            ScrollView {
                VStack(spacing: 16) {
                    VStack(spacing: 6) {
                        Image(systemName: wallet.icon).font(.title).accessibilityHidden(true)
                        Text(wallet.kind == .debt && balance < 0 ? "Still to pay" : invest != nil ? (invest?.cash == nil ? "Worth now" : "Account total") : "Balance").font(.callout).opacity(0.85)
                        Text(wallet.currency.text(wallet.kind == .debt && balance < 0 ? -balance : balance, decimals: daily.book.settings.decimals))
                            .font(.system(size: 46, weight: .medium, design: .serif)).monospacedDigit().amount()
                        if let day = invest?.updated { Text(DailySums.Invested.updated(day)).font(.footnote).opacity(0.85) }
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
                    if let invest {
                        Panel {
                            InvestFacts(figures: invest) { wallet.currency.text($0, decimals: daily.book.settings.decimals) }
                            if daily.isOwn {
                                if invest.putIn == nil { wide("Add what you put in", "plus") { adding = true } }
                                wide("Update value", "pencil") { valuing = true }
                            }
                        }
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
            .page(wallet.name).bar(daily.book.settings.top(.wallets))
            .toolbar { if daily.isOwn { ToolbarItem(placement: .primaryAction) { Button("Edit") { editing = true } } } }
            .sheet(isPresented: $editing) { WalletForm(wallet: wallet).environmentObject(daily) }
            .sheet(isPresented: $adding) { WalletForm(wallet: wallet, atPutIn: true).environmentObject(daily) }
            .sheet(isPresented: $valuing) { ValueForm(wallet: wallet).environmentObject(daily) }
            .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
        } else {
            Color.page.onAppear { dismiss() }
        }
    }

    private func wide(_ name: String, _ icon: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(name, systemImage: icon).font(.subheadline.weight(.semibold)).foregroundStyle(Color.brand)
                .frame(maxWidth: .infinity, minHeight: 46).background(Color.brand.opacity(0.12), in: .capsule)
        }
        .buttonStyle(Pressed())
    }

    private func action(_ name: String, _ icon: String, _ type: DailyBook.EntryKind) -> some View {
        Button {
            var new = EntryDraft(type, wallet: id)
            if type == .transfer { new.entry.to = daily.book.wallets.first { !$0.archived && $0.id != id }?.id }
            draft = new
        } label: {
            VStack(spacing: 6) { Image(systemName: icon).font(.headline).frame(height: 20); Text(name).font(.footnote.weight(.medium)).lineLimit(1).minimumScaleFactor(0.7) }
                .frame(maxWidth: .infinity, minHeight: 62).background(Color.card, in: .rect(cornerRadius: 18, style: .continuous))
        }
        .buttonStyle(Pressed()).disabled(type == .transfer && daily.book.wallets.filter { !$0.archived }.count < 2)
    }
}

private let cashHint = "Part of what it is worth now, not extra."

/// One amount in a wallet's form, with a few words under it when it needs them.
private struct AmountRow: View {
    let name: String
    let currency: Money
    @Binding var typed: String
    @FocusState.Binding var focused: Bool
    var hint: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Line { Text(name); Gap(); AmountField(label: name, currency: currency, typed: $typed, empty: "Amount", focused: $focused).accessibilityHint(hint ?? "") }
            if let hint { Text(hint).font(.footnote).foregroundStyle(Color.soft).fixedSize(horizontal: false, vertical: true).accessibilityHidden(true) }
        }
        .contentShape(.rect).onTapGesture { focused = true }
        .toolbar { if focused { SumKeys(typed: $typed, currency: currency) { focused = false } } }
    }
}

/// What an investing wallet is worth today and how much of it is cash, saved together. What was put in stays as it is.
private struct ValueForm: View {
    let wallet: DailyBook.Wallet
    @EnvironmentObject private var daily: DailyStore
    @State private var worth: String
    @State private var cash: String
    @FocusState private var onWorth: Bool
    @FocusState private var onCash: Bool

    init(wallet: DailyBook.Wallet) {
        self.wallet = wallet
        _worth = State(initialValue: Typed.text(wallet.currency.coins(DailyStore.shared.balances[wallet.id] ?? 0), wallet.currency))
        _cash = State(initialValue: wallet.cash.map { Typed.text($0, wallet.currency) } ?? "")
    }

    var body: some View {
        let value = Typed.value(worth, wallet.currency), part = Typed.value(cash, wallet.currency)
        DailySheet(title: "Update value", ready: value != nil && (cash.isEmpty || (part ?? -1) >= 0)) {
            guard let value else { return nil }
            let id = wallet.id, sums = daily.sums
            return { $0.value(id, worth: value, cash: part, rates: sums.rates, today: sums.today) }
        } content: {
            Section {
                AmountRow(name: "Worth now", currency: wallet.currency, typed: $worth, focused: $onWorth)
                AmountRow(name: "Cash in it", currency: wallet.currency, typed: $cash, focused: $onCash, hint: cashHint)
            }
        }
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
    /// All that was put in so far, and the same as it was opened: left alone, what is stored stays.
    @State private var putIn: String
    private let putShown: String
    private let atPutIn: Bool
    @FocusState private var onPutIn: Bool

    init(wallet: DailyBook.Wallet?, atPutIn: Bool = false) {
        isNew = wallet == nil
        self.atPutIn = atPutIn
        let before = wallet.flatMap { w in DailyStore.shared.sums.investing([w]).each[w.id]?.putIn.map { Typed.text($0, w.currency) } } ?? ""
        putShown = before
        _putIn = State(initialValue: before)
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
        return DailySheet(title: isNew ? "New wallet" : "Edit wallet", ready: !wallet.name.trimmingCharacters(in: .whitespaces).isEmpty && (!wallet.holdsCash || putIn.isEmpty || Typed.value(putIn, wallet.currency) != nil), first: changed && secret ? keep : nil, after: changed && !secret ? keep : nil) {
            var wallet = wallet
            wallet.name = String(wallet.name.trimmingCharacters(in: .whitespaces).prefix(60))
            wallet.goal = wallet.kind == .debt ? nil : Typed.value(goal, wallet.currency).flatMap { $0 > 0 ? $0 : nil }
            if wallet.kind == .debt { wallet.invest = nil }
            // Empty means not tracked; only kinds that hold investments keep it.
            wallet.cash = wallet.holdsCash ? Typed.value(cash, wallet.currency).flatMap { $0 >= 0 ? $0 : nil } : nil
            let wanted = wallet.kind.wanted(Typed.value(typed, wallet.currency) ?? 0, now: given?.balance)
            let usual = usual, isNew = isNew, sums = daily.sums, all = Typed.value(putIn, wallet.currency), said = putIn != putShown, valued = !isNew || !typed.isEmpty
            return { book in
                // The first wallet somewhere new must not move the limits already set.
                if !book.countries.contains(wallet.place), !book.wallets.isEmpty || book.settings.countries != nil { book.settle(sums.rates) }
                // A new wallet with nothing in it has had nothing put in. Any other that says nothing stays unknown.
                let putIn: Double?? = said ? .some(all) : isNew && (wanted ?? 0) == 0 ? .some(0) : .none
                book.keep(wallet, worth: valued ? wanted : nil, putIn: putIn, rates: sums.rates, today: sums.today)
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
                amount(wallet.kind == .debt ? "Still to pay" : wallet.holdsCash ? "Worth now" : isNew ? "In it today" : "Balance now", $typed, $onBalance)
                if wallet.holdsCash {
                    amount("You put in so far", $putIn, $onPutIn, "Everything you have moved in, less what you took out. Leave empty if you don't know.")
                        .task { if atPutIn { try? await Task.sleep(for: .milliseconds(500)); onPutIn = true } }
                    amount("Cash in it", $cash, $onCash, cashHint)
                }
                if wallet.kind != .debt { amount("Goal", $goal, $onGoal) }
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

    private func amount(_ name: String, _ typed: Binding<String>, _ focus: FocusState<Bool>.Binding, _ hint: String? = nil) -> some View {
        AmountRow(name: name, currency: wallet.currency, typed: typed, focused: focus, hint: hint)
    }
}
