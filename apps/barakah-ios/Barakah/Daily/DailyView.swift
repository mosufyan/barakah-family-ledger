import SwiftUI

/// One of Daily's pages in the bar, once Daily is open.
struct DailyTab<Page: View>: View {
    /// A page in the bar has a title and the way to More even while Daily can't open. Under More it needs neither.
    var title: String?
    @ViewBuilder let page: Page
    @StateObject private var daily = DailyStore.shared
    @Environment(\.scenePhase) private var scene
    @Environment(\.pageTop) private var top

    var body: some View {
        SwiftUI.Group {
            if daily.phase == .ready { page }
            else if let title { NavigationStack { waiting.navigationTitle(title).bar(top).toolbar { ProfileButton() } } }
            else { waiting }
        }
        .background(Color.page.ignoresSafeArea())
        .environmentObject(daily)
        .task(id: scene) { if scene == .active { await daily.refresh() } }
    }

    private var waiting: some View {
        SwiftUI.Group {
            switch daily.phase {
            case .loading, .ready: ProgressView("Opening Daily")
            case .failed(let words):
                ContentUnavailableView {
                    Label { Text("Can't open Daily") } icon: { Image(systemName: "wifi.slash").foregroundStyle(Color(hex: "#E0664C").gradient) }
                } description: { Text(words) } actions: {
                    Button("Try again") { Task { await daily.refresh() } }.buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
                    if !daily.isOwn { Button("My Daily") { Task { await daily.visit(nil) } }.buttonStyle(.bordered) }
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.page)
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
    /// One of the bar's own pages, not one under More.
    var main = true
    /// The rates behind this page's totals. Nothing where there are none.
    var rates: RatesNote.Shows? = .month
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
                .background(Color.card)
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
                    if let note = daily.familyNote {
                        Label { Text(note).foregroundStyle(.primary) } icon: { Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.orange) }
                            .font(.subheadline).frame(maxWidth: .infinity, alignment: .leading).padding(14)
                            .background(Color.orange.opacity(0.14), in: .rect(cornerRadius: 14)).padding(.horizontal, 16)
                    }
                    VStack(spacing: 16) { VisitNote(); content; if let rates { RatesNote(shows: rates) } }.padding(.horizontal, 16).frame(maxWidth: 720)
                }
                .padding(.bottom, 16)
            }
            .refreshable { await daily.refresh() }
            // Adding is the + in the bar beside "Ask Barakah", so nothing floats over the page.
        }
        .background(Color.page)
        .navigationTitle(title)
        .bar(color)
        .toolbar {
            ToolbarItem(placement: .topBarLeading) { WhoseBar() }
            ToolbarItem(placement: .topBarTrailing) { MoneyButton() }
            if main { ProfileButton() }
        }
        .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
        .sheet(isPresented: $making) { WalletForm(wallet: nil).environmentObject(daily) }
    }
}

/// Whose Daily is on the screen, and who else can see it.
struct WhoseBar: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var sharing = false
    /// With the profile button, Budget's title has no room beside two signs here on the smallest phones.
    private var tight: Bool { UIScreen.main.bounds.width < 390 && !daily.others.isEmpty }

    var body: some View {
        if !daily.others.isEmpty || daily.isOwn {
            HStack(spacing: 8) {
                if !daily.others.isEmpty {
                    Menu {
                        Picker("Whose Daily", selection: Binding(get: { daily.whose?.id ?? "" }, set: { id in Task { await daily.visit(daily.others.first { $0.id == id }) } })) {
                            Text("My Daily").tag("")
                            ForEach(daily.others) { Text("\($0.name)'s Daily").tag($0.id) }
                        }
                        if tight, daily.isOwn { Button("Sharing", systemImage: daily.sharing.on ? "person.2.fill" : "lock.fill") { sharing = true } }
                    } label: { chip(daily.whose.map { "\($0.name)'s Daily" } ?? "My Daily", "chevron.down", trailing: true) }
                    .accessibilityLabel("Whose Daily, \(daily.whose?.name ?? "mine")")
                }
                if daily.isOwn, !tight {
                    Button { sharing = true } label: { chip("\(daily.seenBy)\(daily.sharing.on ? " can see" : "")", daily.sharing.on ? "person.2.fill" : "lock.fill") }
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
            HStack(spacing: 12) {
                Badge(icon: daily.notice == nil ? "person.2.fill" : "info.circle.fill", color: "#8C6BB8", size: 34)
                Text(words).font(.subheadline)
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(14)
            .background(Color(hex: "#8C6BB8").opacity(0.14), in: .rect(cornerRadius: 18, style: .continuous))
            .accessibilityElement(children: .combine)
        } else if daily.myRole == "viewer" {
            HStack(spacing: 12) {
                Badge(icon: "lock.fill", color: "#2F8F83", size: 34)
                Text("This Daily is just for you. It isn't counted in Family.").font(.subheadline)
            }
            .frame(maxWidth: .infinity, alignment: .leading).padding(14)
            .background(Color(hex: "#2F8F83").opacity(0.14), in: .rect(cornerRadius: 18, style: .continuous))
            .accessibilityElement(children: .combine)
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

/// Who else can see this Daily, and what stays private. Off until its person shares it.
struct DailySharing: View {
    private enum Sees: String, CaseIterable, Identifiable {
        case me, people, everyone
        var id: Self { self }
        var look: (icon: String, color: String, name: String, about: String) {
            switch self {
            case .me: ("lock.fill", "#7A5BB5", "Only me", "Nobody else can open it")
            case .people: ("person.2.fill", "#2F8F83", "People I choose", "You pick each person")
            case .everyone: ("house.fill", "#C27A2C", "Everyone", "The whole household, and people who join later")
            }
        }
    }
    /// More people than this get a search field.
    private static let few = 8

    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var size
    // What is chosen here. `daily.sharing` is what holds now.
    @State private var sees: Sees
    @State private var every: Bool
    @State private var chosen: [String: Bool]
    @State private var hidden: Set<String>
    @State private var search = ""
    @State private var said: String?
    @State private var busy = false
    @State private var problem: String?

    init() {
        let now = DailyStore.shared.sharing
        _sees = State(initialValue: !now.on ? .me : now.everyone != nil ? .everyone : .people)
        _every = State(initialValue: now.everyone?.edit == true || now.isOld)
        _chosen = State(initialValue: Dictionary((now.people ?? []).map { ($0.id, $0.edit) }) { first, _ in first })
        _hidden = State(initialValue: Set(now.private))
    }

    var body: some View {
        NavigationStack { ScrollViewReader { page in
            Form {
                SwiftUI.Group {
                    if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")).id("told") }
                    if let said { Label { Text(said) } icon: { Badge(icon: "lock.fill", color: "#7A5BB5", size: 30) }.id("told") }
                    Section {
                        ForEach(Sees.allCases.filter { $0 != .people || !daily.sharing.isOld }) { choice($0) }
                    } header: { Text("Who can see my Daily") } footer: {
                        if daily.sharing.isOld { Quiet { Text("Choosing single people, or view only, needs the newest Barakah website. Try again after it is updated.") } }
                    }
                    switch sees {
                    case .me: EmptyView()
                    case .people: peoplePart
                    case .everyone: everyonePart
                    }
                    if sees != .me {
                        Section {
                            ForEach(daily.book.wallets) { wallet in
                                Toggle(isOn: Binding(get: { hidden.contains(wallet.id) }, set: { if $0 { hidden.insert(wallet.id) } else { hidden.remove(wallet.id) } })) {
                                    Label { Text(wallet.name) } icon: { Badge(icon: wallet.icon, color: wallet.color, size: 30) }
                                }
                            }
                        } header: { Text("Private wallets").foregroundStyle(Color.soft) } footer: { Quiet {
                            Text("Nobody else can open a private wallet or see its transactions. If your Daily counts in Family, its money is still part of Family's totals.")
                        } }
                    }
                    ChangesList(log: daily.sharing.log)
                }
                .listRowBackground(Color.card)
            }
            .disabled(busy)
            .page("Sharing")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(busy) }
                ToolbarItem(placement: .confirmationAction) {
                    if busy { ProgressView() } else {
                        Button("Save", action: save).fontWeight(.semibold).disabled(sees == .people && chosen.isEmpty)
                    }
                }
            }
            .sensoryFeedback(.selection, trigger: sees)
            // What happened is said at the top, so the page goes there.
            .onChange(of: "\(said ?? "")\(problem ?? "")") { _, words in
                guard !words.isEmpty else { return }
                Task { try? await Task.sleep(for: .milliseconds(60)); withAnimation(Motion.or(.snappy)) { page.scrollTo("told", anchor: .top) } }
            }
        } }
    }

    private func choice(_ one: Sees) -> some View {
        Button { withAnimation(.snappy) { (sees, said) = (one, nil) } } label: {
            Line(spacing: 12) {
                HStack {
                    Badge(icon: one.look.icon, color: one.look.color)
                    if size.isAccessibilitySize { Spacer(); tick(one) }
                }
                VStack(alignment: .leading, spacing: 1) {
                    Text(one.look.name).fontWeight(.semibold)
                    Text(one.look.about).font(.footnote).foregroundStyle(Color.soft)
                }
                Gap(least: 0)
                if !size.isAccessibilitySize { tick(one) }
            }
            .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(sees == one ? [.isButton, .isSelected] : .isButton)
    }

    private func tick(_ one: Sees) -> some View {
        Image(systemName: sees == one ? "checkmark.circle.fill" : "circle").font(.title2)
            .foregroundStyle(Color(hex: one.look.color)).accessibilityHidden(true)
    }

    @ViewBuilder private var peoplePart: some View {
        let all = daily.everyoneElse, words = all.count > Self.few ? search.trimmingCharacters(in: .whitespaces) : ""
        let found = all.filter { words.isEmpty || "\($0.name) \(role($0).name)".localizedCaseInsensitiveContains(words) }
        let on = found.filter { chosen[$0.id] != nil }, off = found.filter { chosen[$0.id] == nil }
        if all.isEmpty {
            Section { Text("Nobody else is in the household yet.").foregroundStyle(Color.soft) }
        } else {
            if all.count > Self.few {
                Section {
                    HStack(spacing: 12) {
                        Image(systemName: "magnifyingglass").foregroundStyle(Color.brand).accessibilityHidden(true)
                        TextField("Search people", text: $search).autocorrectionDisabled().frame(maxWidth: .infinity, minHeight: 44)
                    }
                    if found.isEmpty { Text("No one by that name.").foregroundStyle(Color.soft) }
                }
            }
            if !on.isEmpty || words.isEmpty {
                Section {
                    if on.isEmpty { Text("Add at least one person below.").foregroundStyle(Color.soft) }
                    ForEach(on) { person in
                        VStack(alignment: .leading, spacing: 10) {
                            row(person) { pill("Stop", "Stop sharing with \(person.name)", "#B4412A") { stop(person.id) } }
                            if person.role == "viewer" {
                                Text("Can view. A Viewer never changes a Daily shared with them.").font(.footnote).foregroundStyle(Color.soft)
                            } else {
                                rights("What \(person.name) can do", Binding(get: { chosen[person.id] ?? false }, set: { chosen[person.id] = $0 }))
                            }
                        }
                    }
                } header: { Text("Can see it (\(chosen.count))").foregroundStyle(Color.soft) } footer: { whatEditing }
            }
            if !off.isEmpty {
                Section("Add people") {
                    ForEach(off) { person in
                        row(person) { pill("Add", "Share with \(person.name)", "#1B7A4B") { withAnimation(.snappy) { (chosen[person.id], said) = (false, nil) } } }
                    }
                }
            }
        }
    }

    private var everyonePart: some View {
        Section {
            VStack(alignment: .leading, spacing: 10) {
                Line(spacing: 12) {
                    Badge(icon: "house.fill", color: "#C27A2C")
                    VStack(alignment: .leading, spacing: 1) {
                        Text("Everyone").fontWeight(.semibold)
                        Text("People who join later too").font(.footnote).foregroundStyle(Color.soft).fixedSize(horizontal: false, vertical: true)
                    }
                    Gap(least: 0)
                    if daily.sharing.everyone != nil { pill("Stop", "Stop sharing with everyone", "#B4412A") { stop(nil) } }
                }
                if daily.sharing.isOld { Text("Everyone can view and edit.").font(.subheadline.weight(.semibold)) } else { rights("What everyone can do", $every) }
                if every { Text("Viewers can only view.").font(.footnote).foregroundStyle(Color.soft) }
            }
        } header: { Text("Can see it").foregroundStyle(Color.soft) } footer: { whatEditing }
    }

    private var whatEditing: some View {
        Quiet { Text("Someone who can edit may add and change transactions, and each change shows their name. Wallets, categories, the budget and settings stay yours to change.") }
    }

    private func role(_ person: DailyStore.Person) -> GoodToKnow.Role { GoodToKnow.role(person.role ?? "") }

    private func row(_ person: DailyStore.Person, @ViewBuilder button: () -> some View) -> some View {
        Line(spacing: 12) {
            Badge(icon: role(person).symbol, color: role(person).color)
            VStack(alignment: .leading, spacing: 1) {
                Text(person.name).fontWeight(.semibold).fixedSize(horizontal: false, vertical: true)
                Text(role(person).name).font(.footnote).foregroundStyle(Color.soft)
            }
            .accessibilityElement(children: .combine)
            Gap(least: 0)
            button()
        }
    }

    /// Borderless, so a tap elsewhere on its row never presses it.
    private func pill(_ words: String, _ label: String, _ color: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(words).font(.subheadline.weight(.semibold)).foregroundStyle(.white).lineLimit(1).fixedSize()
                .padding(.horizontal, 16).frame(minWidth: 64, minHeight: 44).background(Color(hex: color), in: .capsule)
        }
        .buttonStyle(.borderless).accessibilityLabel(label)
    }

    private func rights(_ label: String, _ edit: Binding<Bool>) -> some View {
        let big = size.isAccessibilitySize
        let layout = big ? AnyLayout(VStackLayout(spacing: 4)) : AnyLayout(HStackLayout(spacing: 4))
        return layout {
            ForEach([false, true], id: \.self) { one in
                Button { withAnimation(.snappy) { edit.wrappedValue = one } } label: {
                    Text(one ? "Can view and edit" : "Can view").font(.subheadline.weight(.semibold)).multilineTextAlignment(.center)
                        .foregroundStyle(edit.wrappedValue == one ? .white : .primary)
                        .padding(.horizontal, 6).frame(maxWidth: .infinity, minHeight: 44)
                        .background(edit.wrappedValue == one ? Color.fill : .clear, in: .capsule).contentShape(.capsule)
                }
                .buttonStyle(.borderless)
                .accessibilityAddTraits(edit.wrappedValue == one ? .isSelected : [])
            }
        }
        .padding(3).background(Color.brand.opacity(0.18), in: .rect(cornerRadius: big ? 30 : 100, style: .continuous))
        .sensoryFeedback(.selection, trigger: edit.wrappedValue)
        .accessibilityElement(children: .contain).accessibilityLabel(label)
    }

    private func save() {
        let who = DailyStore.Who(everyone: sees == .everyone ? .init(edit: every) : nil, people: sees == .people ? chosen.sorted { $0.key < $1.key }.map { .init(id: $0.key, edit: $0.value) } : [])
        (busy, problem) = (true, nil)
        Task {
            do { try await daily.share(on: sees != .me, hidden: daily.book.wallets.map(\.id).filter(hidden.contains), who: who); dismiss() } catch { problem = error.localizedDescription }
            busy = false
        }
    }

    /// Takes effect at once, whatever else is still being chosen here. Nobody named means everyone.
    private func stop(_ id: String?) {
        let now = daily.sharing, people = now.people ?? []
        (said, problem) = (nil, nil)
        guard id == nil ? now.everyone != nil : people.contains(where: { $0.id == id }) else { return drop(id) }
        busy = true
        Task {
            let left = id == nil ? [] : people.filter { $0.id != id }
            do {
                try await daily.share(on: !left.isEmpty, hidden: now.private, who: .init(people: left))
                drop(id)
                let words = id.map { "Stopped. \(daily.name($0)) can't see your Daily any more." } ?? "Stopped. Nobody else can see your Daily now."
                said = words
                AccessibilityNotification.Announcement(words).post()
            } catch { problem = error.localizedDescription }
            busy = false
        }
    }
    private func drop(_ id: String?) {
        withAnimation(.snappy) {
            if let id { chosen[id] = nil }
            if id == nil || chosen.isEmpty { sees = .me }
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
                        if !daily.sums.hasCounted(entry) { Text("Scheduled").font(.caption2).foregroundStyle(Color.soft) }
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
                    .background(Color.card, in: .rect(cornerRadius: 20, style: .continuous))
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
                        .frame(width: 46, height: 46).background(icon == name ? Color(hex: Badge.colourful(color)) : Color.page, in: .circle)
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
        "#8F3A56": "Berry", "#9A3F22": "Rust", "#8A5A12": "Bronze", "#2F6B3F": "Forest green", "#2B3A4A": "Slate", "#1E6E8C": "Lagoon", "#5A4FA3": "Iris", "#7A2E4A": "Wine",
    ]

    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 44), spacing: 8)], spacing: 8) {
            ForEach(choices, id: \.self) { value in
                Button { color = value } label: {
                    Circle().fill(Color(hex: value)).strokeBorder(Color.primary.opacity(0.2)).frame(width: 36, height: 36)
                        .overlay { if value == color { Image(systemName: "checkmark").font(.footnote.bold()).fixedShape().foregroundStyle(.white) } }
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
                .listRowBackground(Color.card)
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
    /// What an empty field says. Where empty means not known, a grey 0 would read as an amount.
    var empty = "0"
    /// Decimals it takes, when not the currency's own: a rate has more.
    var digits: Int?
    @FocusState.Binding var focused: Bool

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text(currency.symbol).foregroundStyle(Color.soft).accessibilityHidden(true)
            TextField(empty, text: $typed)
                .keyboardType(.decimalPad).focused($focused)
                .multilineTextAlignment(big ? .center : .trailing)
                .fixedSize(horizontal: big, vertical: false)
                .onChange(of: typed) { _, text in
                    let cleaned = Typed.clean(text, digits: digits ?? currency.digits)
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
