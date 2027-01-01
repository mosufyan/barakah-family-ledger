import SwiftUI

/// The Barakah admin, as the household sees it: a pause, access for a while,
/// and (for the Barakah admin alone) the way into the console.
enum AppOwnerLook {
    static let gold = "#DDA033"
    static let night = "#0C3D42"
    static let coral = "#E0664C"
}

/// Shown in place of the app while the household, or this person, is paused.
struct PausedView: View {
    let reason: String
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        VStack(spacing: 14) {
                            Badge(icon: "pause.fill", color: AppOwnerLook.gold, size: 64)
                            Text(AppOwnerRules.pausedTitle(reason)).font(.title2.weight(.semibold)).multilineTextAlignment(.center)
                                .accessibilityAddTraits(.isHeader)
                            Text(reason).multilineTextAlignment(.center).foregroundStyle(Color.soft)
                            Text("Nothing has been deleted. Everything comes back as it was once it is resumed.")
                                .font(.footnote).multilineTextAlignment(.center).foregroundStyle(Color.soft)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                    }
                    Section {
                        Button("Try again") { run { await store.refresh(); return nil } }
                        Button("Sign out", role: .destructive) { run { try await store.signOut(); return nil } }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Barakah")
            .reports(run)
            .onAppear { AccessibilityNotification.Announcement(AppOwnerRules.pausedTitle(reason)).post() }
        }
    }
}

/// What can be opened to the Barakah admin, with the website's words (src/appHelp/access.js).
enum AccessPart: String, Identifiable {
    case family, daily
    var id: String { rawValue }
    var name: String { self == .family ? "Family and Zakat" : "Your Daily" }
    var icon: String { self == .family ? "house.fill" : "calendar" }
    var color: String { self == .family ? "#2FB79A" : "#8C6BB8" }
    var about: String {
        self == .family ? "Every year, transaction and Zakat line your household has there. Nobody's Daily."
            : "Your wallets, transactions and notes. Wallets you keep private stay hidden, with everything in them."
    }
    static let never = "They can never invite or remove people, change roles or sharing, delete a year, change an exchange rate, export or back up."
}

/// Above every page while the Barakah admin may see something, or asks to.
struct HelpBanners: View {
    let help: LedgerStore.Household.Help
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var giving: AccessAsked?
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        VStack(spacing: 0) {
            if size.isAccessibilitySize, let family = help.family, family.on, let daily = help.daily, daily.on {
                // Two at this text size would cover the page. Each keeps its own Stop on the page this opens.
                row("house.fill", "The Barakah admin can see your Daily, and Family and Zakat", "See until when, or stop it.", Theme.noticeGold) {
                    pill("Open") { store.openMore(.appOwner) }.accessibilityLabel("Open: what the Barakah admin can see")
                }
            } else {
                if let family = help.family, family.on { on(.family, family, canStop: store.member?.isOwner == true) }
                if let daily = help.daily, daily.on { on(.daily, daily, canStop: true) }
            }
            let asks = help.asks.filter { AccessPart(rawValue: $0.what) != nil }
            // Two at once would take a third of every page, so they share one, and are answered on their own page.
            if asks.count > 1 { askedForMore(asks) } else if let ask = asks.first, let part = AccessPart(rawValue: ask.what) { asked(part, ask.can) }
        }
        .reports(run)
        .sheet(item: $giving) { AccessSheet(part: $0.part, asked: $0.can) { await store.refresh() } }
    }

    private func on(_ part: AccessPart, _ access: LedgerStore.Household.Help.Access, canStop: Bool) -> some View {
        let can = AppOwnerRules.canWords(daily: part == .daily, can: access.can)
        let end = access.until == nil && !canStop ? "Until the owner turns it off." : AppOwnerRules.endWords(access.end)
        let more = access.can == "totals" ? " Only totals: never single transactions, notes or anyone's Daily." : part == .daily ? " Your private wallets stay hidden." : ""
        return row(part.icon, "The Barakah admin \(can)", end + more, Theme.noticeGold) {
            if canStop {
                pill("Stop") { run { try await AppHelp.stop(part); await store.refresh(); return "Stopped." } }
                    .accessibilityLabel("Stop: the Barakah admin \(can)")
            }
        }
    }

    private func asked(_ part: AccessPart, _ can: String) -> some View {
        row(part.icon, "The Barakah admin asks to \(can == "edit" ? "look at and change" : "look at") \(part == .family ? "Family and Zakat" : "your Daily")",
            "Nothing is shared unless you choose it. You decide what, and for how long.", Color(hex: "#6B4C98")) {
            answers {
                pill("Choose") { giving = AccessAsked(part: part, can: can) }
                pill("Not now") { run { try await AppHelp.decline(part); await store.refresh(); return nil } }
            }
        }
    }

    private func askedForMore(_ asks: [LedgerStore.Household.Help.Ask]) -> some View {
        row("hands.and.sparkles.fill", "The Barakah admin asks for your Daily, and for Family and Zakat", "Nothing is shared unless you choose it.", Color(hex: "#6B4C98")) {
            answers {
                pill("Choose") { store.openMore(.appOwner) }
                pill("Not now") {
                    run {
                        for ask in asks { if let part = AccessPart(rawValue: ask.what) { try await AppHelp.decline(part) } }
                        await store.refresh(); return nil
                    }
                }
            }
        }
    }

    private func row<Do: View>(_ icon: String, _ title: String, _ about: String, _ color: Color, @ViewBuilder _ buttons: () -> Do) -> some View {
        let big = size > .xxLarge
        let layout = big ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(alignment: .center, spacing: 12))
        return layout {
            if !big { sign(icon) }
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.footnote.weight(.semibold))
                Text(about).font(.caption)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            buttons()
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 16).padding(.vertical, 10)
        .background(color)
        // It stays over every page, so it stops growing before it covers the page.
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        .accessibilityElement(children: .contain)
    }

    private func sign(_ icon: String) -> some View {
        Image(systemName: icon).foregroundStyle(.white).frame(minWidth: 26).accessibilityHidden(true)
    }

    /// Side by side under the words at a large text size, one above the other beside them otherwise.
    private var answers: AnyLayout { size > .xxLarge ? AnyLayout(HStackLayout(spacing: 8)) : AnyLayout(VStackLayout(spacing: 0)) }

    /// The pill stays small; the place to tap is a full 44 points.
    private func pill(_ words: String, _ action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(words).font(.footnote.weight(.semibold)).foregroundStyle(Color(hex: "#8E2F1B"))
                .padding(.horizontal, 14).frame(minHeight: 32).background(.white, in: .capsule)
                .frame(minWidth: 56, minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
    }
}

/// Which part to open, and what was asked for: it is chosen to begin with, and can be changed.
struct AccessAsked: Identifiable {
    let part: AccessPart
    var can = "view"
    var id: String { part.rawValue + can }
}

/// Calls for the household's side of the Barakah admin.
enum AppHelp {
    struct Become: Decodable { let available: Bool; let console: Bool? }

    @MainActor static func now() async throws -> LedgerStore.Household.GrantRead {
        try JSONDecoder().decode(LedgerStore.Household.GrantRead.self, from: try await Server.call("api/grant"))
    }

    /// `hours` 0 is "Until I turn it off", which needs `proof`: a password and code, or a passkey.
    @MainActor static func give(_ part: AccessPart, edit: Bool, hours: Int, proof: [String: Any] = [:]) async throws {
        // An older website reads only the hours, and would open the yearly totals whatever was chosen here.
        guard try await now().help != nil else { throw Problem(DailyStore.needsNewest) }
        var body: [String: Any] = ["what": part.rawValue, "can": edit ? "edit" : "view"]
        if hours > 0 { body["hours"] = hours } else { body.merge(proof) { $1 }; body["untilOff"] = true }
        let _: Server.Done = try await Server.post("api/grant", body)
    }

    @MainActor static func decline(_ part: AccessPart) async throws {
        let _: Server.Done = try await Server.post("api/grant", ["what": part.rawValue, "answer": "no"])
    }

    @MainActor static func stop(_ part: AccessPart) async throws {
        _ = try await Server.call("api/grant", method: "DELETE", query: ["what": part.rawValue])
    }

    @MainActor static func become() async throws -> Become {
        try JSONDecoder().decode(Become.self, from: try await Server.call("api/console/become"))
    }
}

/// Two steps: what the Barakah admin can do, then for how long, with the end shown as a real day and time.
struct AccessSheet: View {
    let part: AccessPart
    let done: () async -> Void
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var edit: Bool
    @State private var hours: Int
    @State private var second = false
    @State private var password = ""
    @State private var code = ""

    init(part: AccessPart, asked: String = "view", done: @escaping () async -> Void) {
        self.part = part
        self.done = done
        _edit = State(initialValue: asked == "edit")
        _hours = State(initialValue: AppOwnerRules.lengths(edit: asked == "edit")[0].hours)
    }

    private var hasCode: Bool { store.member?.mfaEnabled == true }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    choice("View only", "They can look. They cannot change anything.", "eye.fill", "#3D7A9A", on: !edit) { edit = false }
                    choice("View and edit", "They can also add, change and delete single transactions. Each change is marked as theirs.", "pencil", "#DDA033", on: edit) { edit = true }
                } header: { Text("What can the Barakah admin do?").foregroundStyle(Color.soft) } footer: { Quiet { Text(part.about) } }
                    .listRowBackground(Color("CardFill"))
                Section {
                    Label { Text(AccessPart.never).font(.footnote).foregroundStyle(Color.soft) } icon: { Image(systemName: "lock.fill").foregroundStyle(Color("Good")) }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page(part.name)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Next") { second = true }.fontWeight(.semibold) }
            }
            .navigationDestination(isPresented: $second) { length }
            .onChange(of: edit) { hours = AppOwnerRules.lengths(edit: edit)[0].hours }
        }
        .interactiveDismissDisabled(run.busy)
    }

    private var length: some View {
        Form {
            Group {
                Section {
                    ForEach(AppOwnerRules.lengths(edit: edit), id: \.hours) { one in
                        Button { hours = one.hours } label: {
                            HStack {
                                Text(one.name).foregroundStyle(Color.primary)
                                Spacer()
                                tick(hours == one.hours)
                            }
                            .frame(minHeight: 32).contentShape(.rect)
                        }
                        .accessibilityAddTraits(hours == one.hours ? .isSelected : [])
                    }
                } header: { Text(edit ? "View and edit" : "View only").foregroundStyle(Color.soft) }
                Section {
                    // The end moves on while the page is open.
                    TimelineView(.everyMinute) { _ in
                        Label {
                            Text(hours > 0 ? "Ends by itself on \(AppOwnerRules.fullTime(.now.addingTimeInterval(Double(hours) * 3600))). You can stop it sooner."
                                : "Stays on until you stop it. We email you once a month while it is on.")
                        } icon: { Image(systemName: "clock.fill").foregroundStyle(Color(hex: AppOwnerLook.gold)) }
                    }
                }
                if hours == 0 { proof }
            }
            .listRowBackground(Color("CardFill"))
        }
        .page("For how long?")
        .toolbar {
            ToolbarItem(placement: .confirmationAction) {
                if hours > 0 || hasCode {
                    Button("Allow") { allow(["password": password, "code": code]) }
                        .fontWeight(.semibold).disabled(hours == 0 && (password.isEmpty || code.isEmpty))
                }
            }
        }
        .reports(run)
    }

    @ViewBuilder private var proof: some View {
        Section {
            Button {
                run {
                    let passkey = try await Passkeys.proof()
                    try await give(["passkey": passkey])
                    return nil
                }
            } label: { Label("Use a passkey", systemImage: "person.badge.key.fill") }
        } header: { Text("Show that it is you").foregroundStyle(Color.soft) } footer: { Quiet {
            Text(hasCode ? "Or use your password and authenticator." : "No passkey yet? Add one, or set up your authenticator under Sign-in and security.")
        } }
        if hasCode {
            Section {
                SecurityView.AccountEmail()
                SecureField("Your password", text: $password).textContentType(.password)
                HStack {
                    TextField("Authenticator or backup code", text: $code).textContentType(.oneTimeCode).textInputAutocapitalization(.never).autocorrectionDisabled().frame(minHeight: 32)
                    PasteCode(code: $code)
                }
            }
        }
    }

    private func allow(_ proof: [String: Any]) { run { try await give(proof); return nil } }

    private func give(_ proof: [String: Any]) async throws {
        try await AppHelp.give(part, edit: edit, hours: hours, proof: proof)
        await done()
        dismiss()
    }

    private func choice(_ name: String, _ about: String, _ icon: String, _ color: String, on: Bool, pick: @escaping () -> Void) -> some View {
        Button(action: pick) {
            HStack(spacing: 12) {
                Badge(icon: icon, color: color, size: 36)
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).fontWeight(.semibold).foregroundStyle(Color.primary)
                    Text(about).font(.footnote).foregroundStyle(Color.soft)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                tick(on)
            }
            .contentShape(.rect)
        }
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    private func tick(_ on: Bool) -> some View {
        Image(systemName: on ? "checkmark.circle.fill" : "circle").imageScale(.large)
            .foregroundStyle(on ? Color("Good") : Color.soft).accessibilityHidden(true)
    }
}

/// More, then Barakah admin. Everyone can open their own Daily; the household's owner also Family and Zakat.
struct AppOwnerPage: View {
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var help: LedgerStore.Household.Help?
    @State private var old = false
    @State private var failed = false
    @State private var console = false
    @State private var giving: AccessAsked?
    @State private var consoleOpen = false

    private var isOwner: Bool { store.member?.isOwner == true }

    var body: some View {
        Form {
            if let help {
                Group {
                    Section {
                        Text("If you ask the Barakah admin for help, you can let them see what they need for a while. Everything they open or change is listed in Activity. \(AccessPart.never)")
                            .font(.footnote).foregroundStyle(Color.soft)
                    }
                    if old {
                        Section { Label { Text("Giving access needs the newest Barakah website. Try again after it is updated.") } icon: { Image(systemName: "info.circle.fill").foregroundStyle(Color(hex: "#3D7A9A")) } }
                    }
                    if isOwner { section(.family, help.family, help) }
                    section(.daily, help.daily, help)
                    if console {
                        Section {
                            Button { consoleOpen = true } label: {
                                Label { Text("Admin console").foregroundStyle(Color.primary) } icon: { Badge(icon: "building.columns.fill", color: "#3D7A9A", size: 34) }
                            }
                        } footer: { Quiet {
                            Text("You are the Barakah admin. The console asks for its own password and a code, and signs you out after 15 minutes.")
                        } }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .overlay { if help == nil { if failed { Unreachable { await load() } } else { ProgressView() } } }
        .page("Barakah admin")
        .refreshable { await load() }
        .task { await load() }
        // Stopped from the banner above, or run out: this page must not go on saying it is on.
        .onChange(of: store.household?.shownHelp) { Task { await load() } }
        .reports(run)
        .sheet(item: $giving) { asked in
            AccessSheet(part: asked.part, asked: asked.can) { await load(); await store.refresh(); run.notice = "On. You see a banner until it ends." }
        }
        // Its own space, apart from the household's tabs, banner and assistant.
        // However it closes (a link from a widget or a notification can take the app elsewhere), the console's sign-in ends.
        .fullScreenCover(isPresented: $consoleOpen, onDismiss: {
            ConsoleSession.leave()
            // What was changed in there is this household's too: the pages behind it must not show the old figures.
            Task { await store.refresh(); await DailyStore.shared.refresh() }
        }) { ConsoleView() }
    }

    private func section(_ part: AccessPart, _ access: LedgerStore.Household.Help.Access?, _ help: LedgerStore.Household.Help) -> some View {
        Section {
            HStack(spacing: 12) {
                Badge(icon: part.icon, color: part.color, size: 36)
                VStack(alignment: .leading, spacing: 2) {
                    Text(part.name).fontWeight(.semibold)
                    if let access, access.on {
                        Text("On: they \(AppOwnerRules.canWords(daily: part == .daily, can: access.can))").font(.subheadline.weight(.medium))
                        Text(AppOwnerRules.endWords(access.end)).font(.footnote).foregroundStyle(Color.soft)
                    } else {
                        Label("Closed. The Barakah admin sees nothing here.", systemImage: "lock.fill").labelStyle(.close).font(.footnote).foregroundStyle(Color("Good"))
                    }
                    if let can = help.asks.first(where: { $0.what == part.rawValue })?.can {
                        Text("They ask to \(can == "edit" ? "look at and change this" : "look at this").").font(.footnote.weight(.semibold))
                    }
                }
            }
            .accessibilityElement(children: .combine)
            let asked = help.asks.first { $0.what == part.rawValue }?.can
            if let access, access.on {
                if !old { Button("Change") { giving = AccessAsked(part: part, can: access.can == "edit" ? "edit" : asked ?? "view") } }
                Button("Stop", role: .destructive) {
                    run { try await AppHelp.stop(part); await load(); await store.refresh(); return "Stopped. The Barakah admin sees nothing here now." }
                }
            } else if !old {
                Button("Give access") { giving = AccessAsked(part: part, can: asked ?? "view") }.fontWeight(.semibold)
            }
        } footer: { Quiet { Text(part.about) } }
    }

    private func load() async {
        async let become = isOwner ? try? AppHelp.become() : nil
        do {
            let now = try await AppHelp.now()
            (help, old, failed) = (now.shown, now.help == nil, false)
        } catch {
            failed = help == nil
        }
        console = await become?.console == true
    }
}
