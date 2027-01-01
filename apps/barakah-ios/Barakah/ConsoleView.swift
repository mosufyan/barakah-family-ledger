import SwiftUI
import UniformTypeIdentifiers

/// One sign-in to the Admin console. It lasts 15 minutes, lives in memory only, and every call the
/// console makes goes through here, so an ended sign-in closes every page at once.
@MainActor
final class ConsoleSession: ObservableObject {
    @Published private(set) var expiresAt: Date?
    @Published private(set) var email = ""
    /// False while the console still takes the household authenticator's codes.
    @Published var ownAuthenticator = true
    /// Why the console is asking to sign in again.
    @Published private(set) var notice = ""
    /// Setting up the authenticator needs a code from another app, so only that page may be left for a moment.
    @Published var mayLeave = false
    /// Goes up with every sign-in and sign-out: an answer that belongs to an earlier one is not acted on.
    private var turn = 0
    /// Closed, perhaps by a link that took the app elsewhere: a sign-in still on its way must not outlive it.
    private var closed = false

    struct Problem: LocalizedError {
        let words: String
        var offline = false
        var errorDescription: String? { words }
    }

    func signIn(email: String, password: String, code: String) async throws {
        // A sign-out still on its way would take the new sign-in with it.
        await Self.leaving?.value
        do {
            let _: Server.Done = try await Server.post("api/console/login", ["email": email.trimmingCharacters(in: .whitespaces), "password": password, "code": AppOwnerRules.consoleCode(code)])
        } catch let error as URLError { throw Self.offline(error) }
        try stillOpen()
        struct Me: Decodable { let expiresAt, email: String; let ownAuthenticator: Bool? }
        guard let data = try? await Server.call("api/console/me"), let me = try? JSONDecoder().decode(Me.self, from: data), let until = serverDate(me.expiresAt) else {
            Self.leave()
            throw Problem(words: "Could not sign in. Try again.")
        }
        try stillOpen()
        turn += 1
        notice = ""
        self.email = me.email
        ownAuthenticator = me.ownAuthenticator ?? true
        expiresAt = until
    }

    private func stillOpen() throws {
        guard closed else { return }
        Self.leave()
        throw CancellationError()
    }

    func opened() { closed = false }
    func close() {
        closed = true
        signOut()
    }

    func signOut(_ why: String = "") {
        guard expiresAt != nil else { return }
        turn += 1
        expiresAt = nil
        email = ""
        mayLeave = false
        notice = why
        Self.leave()
    }

    /// Ends the sign-in on the server and forgets it here.
    static func leave() {
        guard leaving == nil, !Server.Cookies.console().isEmpty else { return }
        // Asked for as the app goes away, so iOS is told to let it finish.
        let time = UIApplication.shared.beginBackgroundTask()
        leaving = Task {
            _ = try? await Server.call("api/console/logout", method: "POST", timeout: 6)
            Server.Cookies.forgetConsole()
            leaving = nil
            UIApplication.shared.endBackgroundTask(time)
        }
    }
    private static var leaving: Task<Void, Never>?

    @discardableResult
    func send(_ path: String, method: String = "POST", query: [String: String] = [:], _ body: [String: Any]? = [:], timeout: TimeInterval = 20) async throws -> Data {
        // Nothing is sent once the time is up, even if the page is still closing.
        guard let expiresAt, expiresAt > .now else { throw CancellationError() }
        let mine = turn
        do {
            let json = try body.map { String(decoding: try SafeJSON.data($0), as: UTF8.self) }
            let data = try await Server.call("api/console/\(path)", method: method, query: query, json: json, timeout: timeout)
            guard mine == turn else { throw CancellationError() }
            return data
        } catch let failure as Server.Failure where failure.status == 401 {
            if mine == turn { signOut("You were signed out. Sign in again to carry on.") }
            throw CancellationError()
        } catch let error as URLError {
            throw Self.offline(error)
        }
    }

    func get<T: Decodable>(_ path: String, query: [String: String] = [:]) async throws -> T {
        try read(try await send(path, method: "GET", query: query, nil))
    }

    func read<T: Decodable>(_ data: Data) throws -> T {
        do { return try JSONDecoder().decode(T.self, from: data) } catch { throw Problem(words: "This could not be read. Update the app and try again.") }
    }

    private static func offline(_ error: URLError) -> Error {
        error.code == .cancelled ? CancellationError() : Problem(words: "Can't reach Barakah. Check your connection and try again.", offline: true)
    }
}

/// The Barakah admin's console: every household's facts, never its money unless its owner allows it for
/// a while. The sign-in ends as soon as the app leaves the screen.
struct ConsoleView: View {
    @StateObject private var session = ConsoleSession()
    @ObservedObject private var lock = AppLock.shared
    @State private var leftAt: Date?
    @State private var asking = false
    @Environment(\.scenePhase) private var scene
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        // Each side has its own pages: signing out takes every open page, form and question away with it.
        Group {
            if session.expiresAt != nil {
                NavigationStack { ConsoleHome(close: close) }
            } else {
                NavigationStack { ConsoleGate(close: close) }
            }
        }
        .environmentObject(session)
        .onAppear { session.opened() }
        .onDisappear {
            session.close()
            reveal()
        }
        .task(id: session.expiresAt) {
            guard let until = session.expiresAt else { return }
            // The app was left while the sign-in was on its way.
            if scene == .background { return session.signOut("The console signs you out when you leave it.") }
            try? await Task.sleep(for: .seconds(max(0, until.timeIntervalSinceNow)))
            if !Task.isCancelled { session.signOut("The console signed you out after 15 minutes.") }
        }
        .onChange(of: scene) { _, now in
            if now == .active { back() } else if now == .background { left() }
        }
        .onChange(of: lock.locked) { _, locked in if !locked, scene == .active { back() } }
    }

    private func close() {
        session.signOut()
        dismiss()
    }

    /// Away from the screen, nobody should find the console still open. A look at Control Center or one of
    /// iPhone's own questions is not leaving: the app's cover hides the console meanwhile.
    private func left() {
        guard session.expiresAt != nil else { return }
        guard session.mayLeave else { return session.signOut("The console signs you out when you leave it.") }
        if leftAt == nil { leftAt = .now }
        lock.hold()
    }

    /// Back from the authenticator app: only soon, and only for the phone's owner.
    private func back() {
        guard leftAt != nil, !lock.locked, !asking else { return }
        guard session.expiresAt != nil, !ConsoleRules.awayTooLong(since: leftAt) else {
            session.signOut("You were away for a while, so the console signed you out.")
            return reveal()
        }
        // The app's own lock has just asked.
        if lock.enabled { return reveal() }
        asking = true
        Task {
            if await !lock.approve("Open the Admin console") { session.signOut("The console signed you out.") }
            asking = false
            reveal()
        }
    }

    private func reveal() {
        leftAt = nil
        lock.release()
    }
}

// MARK: Sign-in

private struct ConsoleGate: View {
    let close: () -> Void
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var email = ""
    @State private var password = ""
    @State private var code = ""

    var body: some View {
        Form {
            Group {
                Section {
                    VStack(spacing: 12) {
                        Badge(icon: "building.columns.fill", color: "#3D7A9A", size: 60)
                        Text("For the person who looks after every household. Each sign-in lasts 15 minutes.")
                            .multilineTextAlignment(.center).foregroundStyle(Color.soft)
                        if !session.notice.isEmpty {
                            Label(session.notice, systemImage: "clock.badge.exclamationmark.fill").font(.subheadline.weight(.medium))
                                .foregroundStyle(ConsoleLook.gold)
                        }
                    }
                    .frame(maxWidth: .infinity).padding(.vertical, 8)
                }
                Section {
                    TextField("Email", text: $email).textContentType(.username).keyboardType(.emailAddress)
                        .textInputAutocapitalization(.never).autocorrectionDisabled()
                    SecureField("Console password", text: $password).textContentType(.password)
                    // Letters too: a recovery code works here when the authenticator is not at hand.
                    TextField("Code from your authenticator", text: $code).textContentType(.oneTimeCode).keyboardType(.asciiCapable)
                        .textInputAutocapitalization(.never).autocorrectionDisabled().monospacedDigit()
                        // The letter keyboard is taller than the number pad was and covers the button, so its own key signs in.
                        .submitLabel(.go).onSubmit { if ready { signIn() } }
                } footer: { Quiet {
                    Text("Six digits from the authenticator, or one of the console's recovery codes.")
                } }
                Section {
                    Button("Sign in", action: signIn).fontWeight(.semibold).frame(maxWidth: .infinity).disabled(!ready)
                }
            }
            .listRowBackground(Color("CardFill"))
        }
        .scrollDismissesKeyboard(.interactively)
        .page("Admin console")
        .bar(AppOwnerLook.night)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close", action: close) } }
        .reports(run)
    }

    private var ready: Bool { !email.isEmpty && !password.isEmpty && AppOwnerRules.consoleCodeReady(code) }

    private func signIn() {
        run {
            try await session.signIn(email: email, password: password, code: code)
            password = ""
            code = ""
            return nil
        }
    }
}

// MARK: The signed-in console

struct ConsoleHousehold: Decodable, Identifiable, Hashable {
    struct Owner: Decodable, Hashable { let name: String }
    struct Until: Decodable, Hashable { let until: String }
    struct Due: Decodable, Hashable { let due: String }
    let id, name, status: String
    let owner: Owner
    let members: Int
    let createdAt: String
    let lastUsedAt: String?
    let storageBytes, signInsLast7, failedSignInsLast14: Int
    let recoveryKey: Bool
    let grant: Until?
    /// Everything this household lets the Barakah admin see or change now.
    var access: [ConsoleAccess.Grant]?
    let handover: Due?
    var paused: Bool { status == "paused" }

    struct All: Decodable { let households: [ConsoleHousehold] }
}

private struct ConsoleHome: View {
    let close: () -> Void
    private struct Totals: Decodable { let households, members, signInsLast7, assistantUseLast30: Int }
    @EnvironmentObject private var session: ConsoleSession
    @State private var totals: Totals?
    @State private var households: [ConsoleHousehold] = []
    @State private var waiting = 0
    @State private var trouble: Error?

    var body: some View {
        List {
            Section { SessionRing() }.listRowBackground(Color("CardFill"))
            if !session.ownAuthenticator {
                Section {
                    NavigationLink { ConsoleSignInPage() } label: {
                        ConsoleRow(icon: "exclamationmark.shield.fill", color: AppOwnerLook.gold, title: "Give the console its own authenticator",
                                   about: "It still takes the codes of your household sign-in, so one lost secret would open both.")
                    }
                }
                .listRowBackground(ConsoleLook.gold.opacity(0.14))
            }
            if let totals {
                Section {
                    ConsoleTiles(tiles: [
                        .init(totals.households, "household", "households", "house.fill", "#2F8F83"),
                        .init(totals.members, "person", "people", "person.2.fill", "#4A7FB5"),
                        .init(totals.signInsLast7, "sign-in this week", "sign-ins this week", "key.fill", "#C27A2C"),
                        .init(totals.assistantUseLast30, "assistant change this month", "assistant changes this month", "bubble.left.and.text.bubble.right.fill", "#8C6BB8"),
                    ])
                }
                Section("Look after the app") {
                    link("Overview", "How much the app is used", "chart.bar.fill", "#4A7FB5") { ConsoleOverviewPage() }
                    link("Health", "The server, alerts and security events", "heart.text.square.fill", "#C0577E") { ConsoleHealthPage() }
                    link("Start links", "Begin a new household", "paperplane.fill", "#2F8F83") { ConsoleStartsPage() }
                    link("Requests", waiting == 0 ? "People who asked to join" : "\(waiting) waiting for an answer", "person.crop.circle.badge.questionmark.fill", "#C27A2C", badge: waiting) {
                        ConsoleRequestsPage { waiting = $0 }
                    }
                    link("Assistant", "Services, models, voices and pause", "wand.and.stars", "#8C6BB8") { ConsoleAssistantPage() }
                    link("Ask", "A question about the households", "sparkles", "#6B5CF0") { ConsoleAskPage() }
                    link("Log", "Everything done from the console", "list.bullet.rectangle.fill", "#3D7A9A") { ConsoleLogPage() }
                    link("Sign-in", "The console's authenticator and recovery codes", "lock.shield.fill", "#C2553C") { ConsoleSignInPage() }
                }
                .listRowBackground(Color("CardFill"))
                Section("Households") {
                    ForEach(households) { home in
                        // More keeps a list of its own pages, so a household is linked directly.
                        NavigationLink { ConsoleHouseholdPage(home: home) { await load() } } label: { row(home) }
                    }
                    if households.isEmpty { Text("No households yet. Make a start link to begin one.").foregroundStyle(Color.soft) }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .page("Admin console")
        .bar(AppOwnerLook.night)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Close", action: close) } }
        .consoleLoading(ready: totals != nil, trouble) { await load() }
        .refreshable { await load() }
        // Again on the way back from a page, which may have changed what is shown here.
        .onAppear { Task { await load() } }
    }

    private func link<Page: View>(_ title: String, _ about: String, _ icon: String, _ color: String, badge: Int = 0, @ViewBuilder page: @escaping () -> Page) -> some View {
        NavigationLink(destination: page) { ConsoleRow(icon: icon, color: color, title: title, about: about) }.badge(badge)
    }

    private func row(_ home: ConsoleHousehold) -> some View {
        HStack(spacing: 12) {
            Badge(icon: "house.fill", color: home.paused ? AppOwnerLook.coral : "#2F8F83", size: 34)
            VStack(alignment: .leading, spacing: 4) {
                Text(home.name).fontWeight(.semibold)
                Text("\(home.owner.name.isEmpty ? "No owner" : home.owner.name), \(plural(home.members, "person", "people")), used \(ConsoleRules.ago(serverDate(home.lastUsedAt)).lowercased())")
                    .font(.footnote).foregroundStyle(Color.soft)
                HStack(spacing: 6) {
                    ConsolePill(words: home.paused ? "Paused" : "Active", tone: home.paused ? .stop : .good)
                    if home.grant != nil || home.access?.isEmpty == false { ConsolePill(words: "Help on", tone: .note) }
                    if home.handover != nil { ConsolePill(words: "Handover", tone: .note) }
                }
            }
        }
        .padding(.vertical, 2)
    }

    private func load() async {
        struct Waiting: Decodable { let requests: [ConsoleRequest] }
        do {
            async let sums: Totals = session.get("totals")
            async let homes: ConsoleHousehold.All = session.get("households")
            async let asked: Waiting = session.get("requests")
            let (all, list) = try await (sums, homes)
            (totals, households, trouble) = (all, list.households, nil)
            // Only a count on a row, so the page does not wait for it or fail with it.
            if let asked = try? await asked { waiting = asked.requests.count }
        } catch is CancellationError {} catch { trouble = error }
    }
}

/// The gold ring empties over the 15 minutes; near the end it turns coral.
private struct SessionRing: View {
    @EnvironmentObject private var session: ConsoleSession

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let until = session.expiresAt ?? context.date
            let left = max(0, until.timeIntervalSince(context.date))
            let ending = left < 120
            HStack(spacing: 14) {
                ZStack {
                    Circle().stroke(Color(hex: AppOwnerLook.gold).opacity(0.22), lineWidth: 4)
                    Circle().trim(from: 0, to: min(1, left / (15 * 60))).rotation(.degrees(-90))
                        .stroke(Color(hex: ending ? AppOwnerLook.coral : AppOwnerLook.gold), style: StrokeStyle(lineWidth: 4, lineCap: .round))
                }
                .frame(width: 40, height: 40).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 1) {
                    Text(AppOwnerRules.left(until: until, now: context.date)).font(.headline).monospacedDigit()
                        .foregroundStyle(ending ? ConsoleLook.coral : .primary)
                    Text(session.email).font(.caption).foregroundStyle(Color.soft).lineLimit(1).truncationMode(.middle)
                }
                Spacer()
                Button { session.signOut("You signed out.") } label: { Text("Sign out").frame(minHeight: 30) }.buttonStyle(.bordered)
            }
            .accessibilityElement(children: .contain)
        }
    }
}

// MARK: Pieces every console page shares

enum ConsoleLook {
    /// The console's gold and coral, dark enough to read as words on a light card and bright on a dark one.
    static let gold = Color(light: "#8A5A0B", dark: "#F0BE62"), coral = Color(light: "#B4432B", dark: "#FF9A82"), good = Color(light: "#1A6E65", dark: "#6BD3C5")
}

struct ConsoleRow: View {
    let icon, color, title, about: String

    var body: some View {
        HStack(spacing: 12) {
            Badge(icon: icon, color: color, size: 34)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).fontWeight(.medium).foregroundStyle(Color.primary)
                if !about.isEmpty { Text(about).font(.footnote).foregroundStyle(Color.soft) }
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }
}

struct ConsolePill: View {
    enum Tone { case good, note, stop }
    let words: String
    let tone: Tone

    var body: some View {
        let color = tone == .good ? ConsoleLook.good : tone == .note ? ConsoleLook.gold : ConsoleLook.coral
        Text(words).font(.caption2.weight(.semibold)).padding(.horizontal, 8).padding(.vertical, 3)
            .foregroundStyle(color).background(color.opacity(0.14), in: .capsule)
    }
}

/// Figures two by two, both of a row the same height whatever their words.
struct ConsoleTiles: View {
    struct Tile: Identifiable {
        let value: Int
        let words, icon, color: String
        var id: String { icon }
        init(_ value: Int, _ one: String, _ many: String, _ icon: String, _ color: String) {
            (self.value, words, self.icon, self.color) = (value, value == 1 ? one : many, icon, color)
        }
    }
    let tiles: [Tile]

    var body: some View {
        Grid(horizontalSpacing: 10, verticalSpacing: 10) {
            ForEach(Array(stride(from: 0, to: tiles.count, by: 2)), id: \.self) { at in
                GridRow { ForEach(tiles[at..<min(at + 2, tiles.count)]) { tile($0) } }
            }
        }
        .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
        .listRowBackground(Color.clear)
    }

    private func tile(_ tile: Tile) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Badge(icon: tile.icon, color: tile.color, size: 30).padding(.bottom, 4)
            Text(tile.value.formatted()).font(.title.weight(.bold)).monospacedDigit()
            Text(tile.words).font(.footnote).foregroundStyle(Color.soft).fixedSize(horizontal: false, vertical: true)
        }
        .frame(maxWidth: .infinity, minHeight: 76, maxHeight: .infinity, alignment: .topLeading)
        .padding(14)
        .background(Color("CardFill"), in: .rect(cornerRadius: 18, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

struct ConsoleFact: View {
    let label: String
    let value: String
    var bad = false

    init(_ label: String, _ value: String, bad: Bool = false) { (self.label, self.value, self.bad) = (label, value, bad) }

    var body: some View {
        LabeledContent(label) { Text(value).monospacedDigit().foregroundStyle(bad ? ConsoleLook.coral : Color.soft) }
    }
}

/// The time left, in the bar of every page inside the console.
private struct ConsoleClock: View {
    @EnvironmentObject private var session: ConsoleSession

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { context in
            let until = session.expiresAt ?? context.date
            let words = AppOwnerRules.left(until: until, now: context.date)
            Text(words).font(.subheadline.weight(.semibold)).monospacedDigit()
                .foregroundStyle(until.timeIntervalSince(context.date) < 120 ? Theme.coral : Theme.gold)
                .fixedSize()
                .accessibilityLabel("\(words) left in this sign-in")
        }
    }
}

private struct ConsoleLoading: ViewModifier {
    let ready: Bool
    let trouble: Error?
    let retry: () async -> Void

    func body(content: Content) -> some View {
        content.overlay {
            if !ready {
                if let trouble {
                    if (trouble as? ConsoleSession.Problem)?.offline == true { Unreachable(retry: retry) } else {
                        ContentUnavailableView {
                            Label { Text("That did not load") } icon: { Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(ConsoleLook.gold) }
                        } description: { Text(trouble.localizedDescription) } actions: {
                            Button("Try again") { Task { await retry() } }.buttonStyle(.bordered)
                        }
                    }
                } else { ProgressView() }
            }
        }
        // What is on the page is from before, so say so rather than let it pass for new.
        .safeAreaInset(edge: .bottom) {
            if ready, let trouble {
                Label("Not up to date. \(trouble.localizedDescription)", systemImage: "wifi.exclamationmark")
                    .font(.footnote.weight(.medium)).foregroundStyle(ConsoleLook.coral)
                    .padding(.horizontal, 16).padding(.vertical, 10).background(.regularMaterial, in: .rect(cornerRadius: 14, style: .continuous)).padding(.horizontal)
            }
        }
    }
}

extension View {
    /// A page inside the console: its look, and the time left.
    func consolePage(_ title: String) -> some View {
        page(title).bar(AppOwnerLook.night).toolbar { ToolbarItem(placement: .topBarTrailing) { ConsoleClock() } }
    }

    func consoleLoading(ready: Bool, _ trouble: Error?, retry: @escaping () async -> Void) -> some View {
        modifier(ConsoleLoading(ready: ready, trouble: trouble, retry: retry))
    }
}

enum ConsoleClipboard {
    /// Stays on this phone (no Universal Clipboard) and clears itself after 10 minutes.
    static func copy(_ text: String) -> String {
        UIPasteboard.general.setItems([[UTType.plainText.identifier: text]], options: [.localOnly: true, .expirationDate: Date().addingTimeInterval(600)])
        return "Copied. It clears itself in 10 minutes."
    }
}

func consoleTime(_ text: String?) -> String { serverDate(text)?.formatted(date: .abbreviated, time: .shortened) ?? "Not yet" }
