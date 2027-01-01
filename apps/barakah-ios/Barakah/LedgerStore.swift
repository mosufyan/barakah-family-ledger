import CryptoKit
import SwiftUI
import os
import WidgetKit

/// Who is signed in, and the household ledger as the server has it.
@MainActor
final class LedgerStore: ObservableObject {
    static let shared = LedgerStore()

    enum Phase: Equatable {
        case loading
        /// The website handles sign-in, the bot check and authenticator setup.
        case signIn
        case ready
        case offline
        /// The server lost the key to the household's data. Only the recovery key opens it.
        case locked(owner: Bool)
        /// The Barakah admin paused the household, or this person. Nothing is lost; nothing is shown.
        case paused(reason: String)
    }

    /// The household's name, and what this person should know about the Barakah admin's access.
    struct Household: Decodable, Equatable {
        struct Grant: Decodable, Equatable { let until: String }
        let name: String
        let paused: String?
        let grant: Grant?
        /// Family and Zakat for everyone here; Daily and what is asked for only for the person it belongs to.
        struct Help: Decodable, Equatable {
            struct Access: Decodable, Equatable {
                let can: String
                let until: String?
                var end: Date? { until.flatMap(Household.when) }
                /// An end that has passed, or cannot be read, is no longer on.
                var on: Bool { until == nil || (end ?? .distantPast) > .now }
            }
            struct Ask: Decodable, Equatable { let what, can: String }
            let family, daily: Access?
            let asks: [Ask]
            static func from(_ help: Help?, _ grant: Grant?) -> Help? {
                help ?? grant.map { Help(family: Access(can: "totals", until: $0.until), daily: nil, asks: []) }
            }
        }
        /// Missing from a website older than this app.
        var help: Help?
        /// The older website only knows yearly totals, for a while.
        var shownHelp: Help? { Help.from(help, grant) }
        /// Roles, sharing person by person and the admin's access came together, so one tells of all.
        var isNewest: Bool { help != nil }
        /// What `api/grant` answers.
        struct GrantRead: Decodable {
            let grant: Grant?
            let help: Help?
            var shown: Help { Help.from(help, grant) ?? Help(family: nil, daily: nil, asks: []) }
        }
        static func when(_ text: String) -> Date? {
            let full = ISO8601DateFormatter()
            full.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            return full.date(from: text) ?? ISO8601DateFormatter().date(from: text)
        }
    }

    struct Member: Decodable, Equatable {
        let id: String
        let name: String
        let email: String
        let role: String
        let canEdit: Bool
        /// Their Daily is counted in Family. A viewer's never is.
        var feeds: Bool { role != "viewer" }
        let mfaEnabled: Bool?
        /// How many sign-in codes are not used yet.
        let recoveryCodesLeft: Int?
        let avatarData: String?
        var isOwner: Bool { role == "owner" }
        var shown: String { name.isEmpty ? email : name }
    }

    @Published private(set) var phase = Phase.loading {
        didSet {
            #if DEBUG
            // Lets a test count how a cold start ended. It says only which page shows.
            if phase != oldValue { Self.startLog.info("phase \(String(describing: self.phase), privacy: .public) after \(Date().timeIntervalSince(Self.started), format: .fixed(precision: 1), privacy: .public)s") }
            #endif
        }
    }
    #if DEBUG
    private static let startLog = Logger(subsystem: "com.mohammedsufyan.familyledger", category: "start")
    private static let started = Date()
    #endif
    @Published private(set) var member: Member?
    @Published private(set) var household: Household?
    @Published private(set) var years: [String] = []
    @Published var year = ""
    /// Goes up with every change, so screens read the numbers again.
    @Published private(set) var revision = 0
    @Published private(set) var saving = false
    /// The last try to read the ledger failed, so the screen may be out of date.
    @Published private(set) var stale = false
    /// Goes up after each save, for a tap of feedback.
    @Published private(set) var saves = 0
    @Published var section: Page?
    /// Counts each request to go to the top of More.
    @Published var moreHome = 0
    /// Someone with a wallet in Daily starts there, anyone else on the shared year.
    @Published var tab: AppTab = UserDefaults.standard.bool(forKey: "usesDaily") ? .daily : .year { didSet { asking = false; more = false } }
    /// More is open over the tabs. Opening any of the bar's pages closes it.
    @Published var more = false
    /// Which half of Year is open.
    @Published var yearPage = YearPage.dashboard
    /// The assistant is open over the page.
    @Published var asking = false

    let web = LedgerWeb()
    let core = LedgerCore()
    /// The sign-in pages are open over the welcome screen.
    @Published var signingIn = false {
        didSet { if !signingIn { openedLink = false; signInNote = nil } }
    }
    /// The sign-in sheet shows an invite or password link instead of the form.
    @Published private(set) var openedLink = false
    struct SignInNote: Equatable { let id = UUID(); let words: String }
    /// What the website said as it handed back to the app's own form.
    @Published var signInNote: SignInNote?
    private var counted: (revision: Int, homes: LedgerCore.Homes)?
    /// The household's countries, in its own order.
    var homes: LedgerCore.Homes {
        if let counted, counted.revision == revision { return counted.homes }
        guard revision > 0, let now = try? core.homes() else { return .first }
        counted = (revision, now)
        return now
    }
    /// How much of each currency one dollar buys today. Empty when there is no answer.
    func todaysRates() async -> [String: Double] {
        struct Answer: Decodable { let rates: [String: Double] }
        guard let data = try? await Server.call("api/rates"), let answer = try? JSONDecoder().decode(Answer.self, from: data) else { return [:] }
        return answer.rates.filter { $0.value.isFinite && $0.value > 0 }
    }
    /// The money totals are shown in.
    var currency: String { homes.currency(UserDefaults.standard.string(forKey: "currency") ?? "USD") }
    private var activeYear = ""
    /// The server's version of the ledger on screen.
    private(set) var updatedAt = "" {
        // Remembered so a background check can tell a new change from an old one.
        didSet { if !updatedAt.isEmpty { UserDefaults.standard.set(updatedAt, forKey: "seenUpdatedAt") } }
    }
    private var ratesSeen = ""
    private var refreshing: Task<Void, Never>?
    /// How many times in a row the saved sign-in could not be read yet.
    private var notReady = 0

    private init() {
        #if DEBUG
        _ = Self.started
        #endif
        web.onHouseholdChange = { [weak self] in Task { await self?.refresh() } }
        web.onSignInForm = { [weak self] words in
            guard let self, phase != .ready, signingIn else { return }
            signInNote = SignInNote(words: words)
            openedLink = false
        }
    }

    private struct Me: Decodable {
        let authenticated: Bool
        let member: Member?
        let mfaSetupRequired: Bool?
        let household: Household?
    }

    /// Calls that arrive together share one round trip.
    func refresh() async {
        if saving { return }
        if let refreshing { return await refreshing.value }
        let task = Task { await load() }
        refreshing = task
        await task.value
        if refreshing == task { refreshing = nil }
    }

    private func load() async {
        do {
            // Asked first and by itself, so a phone that is only slow to hand over its saved sign-in
            // is told apart from a server that cannot be reached.
            _ = try await Server.Cookies.read()
            notReady = 0
            let me = try JSONDecoder().decode(Me.self, from: try await Server.call("api/auth/me"))
            guard me.authenticated, let member = me.member, me.mfaSetupRequired != true else {
                forget()
                return
            }
            if let reason = me.household?.paused, !reason.isEmpty { return pause(member, reason) }
            let data: Data
            do { data = try await Server.call("api/ledger") } catch let failure as Server.Failure where failure.code == "data_locked" {
                phase = .locked(owner: member.isOwner)
                return
            } catch let failure as Server.Failure where failure.status == 423 {
                return pause(member, AppOwnerRules.paused(status: 423, message: failure.message) ?? "")
            }
            // A save that started meanwhile is newer than this copy, and someone
            // who signed out meanwhile must not see it at all.
            if saving || Task.isCancelled { return }
            // Every page redraws when any of these is set, even to the same value, and the
            // 30-second check runs this each time: set only what changed, so a quiet check costs nothing.
            let changed = try take(data)
            if self.member != member { self.member = member }
            if household != me.household { household = me.household }
            if signingIn { signingIn = false }
            if stale { stale = false }
            let wasReady = phase == .ready
            if !wasReady { phase = .ready }
            if changed || !wasReady { updateWidgets() }
        } catch let failure as Server.Failure where failure.status == 401 {
            forget()
        } catch is Server.Cookies.NotReady {
            if Task.isCancelled { return }
            // iOS has not handed over the saved sign-in yet, which can take a while right after the app
            // starts. That is not a lost connection: the opening page stays and the app asks again.
            if phase == .ready { stale = true; return }
            notReady += 1
            if phase == .loading, notReady < 2 { return await load() }
            phase = .offline
        } catch {
            if Task.isCancelled { return }
            // Keep showing what is already on screen.
            if phase == .ready { stale = true } else { phase = .offline }
        }
    }

    /// Paused: the person stays signed in, so they can sign out or try again, but the
    /// household's money leaves memory until the Barakah admin resumes it.
    private func pause(_ member: Member, _ reason: String) {
        if case .paused = phase, self.member == member { return phase = .paused(reason: reason) }
        drop()
        self.member = member
        signingIn = false
        phase = .paused(reason: reason)
    }

    /// Nothing about the household stays in memory after signing out.
    private func forget() {
        if phase == .signIn { return }
        let wasReady = phase == .ready
        drop()
        phase = .signIn
        web.showSignIn(reload: wasReady)
    }

    private func drop() {
        // An open form or chat would otherwise stay on top of the next screen.
        for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
            for window in scene.windows { window.rootViewController?.dismiss(animated: false) }
        }
        member = nil
        household = nil
        stale = false
        unanswered = nil
        years = []
        year = ""
        updatedAt = ""
        section = nil
        UserDefaults.standard.removeObject(forKey: "usesDaily")
        tab = .year
        yearPage = .dashboard
        Assistant.shared.forget()
        SmartAnswers.shared.forget()
        DailyStore.shared.forget()
        Files.clear()
        _ = try? core.load("{}")
        UserDefaults.standard.removeObject(forKey: "seenUpdatedAt")
        // The next person to sign in decides again.
        UserDefaults.standard.removeObject(forKey: SiriAccess.key)
        UserDefaults.standard.removeObject(forKey: "widgetAmounts")
        if Snapshot().write() { WidgetCenter.shared.reloadAllTimelines() }
        QuickActions.show(homes: [])
    }

    /// Takes a newer copy of the ledger. Returns false when it is the copy already shown.
    @discardableResult
    private func take(_ data: Data) throws -> Bool {
        guard let body = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              let ledger = body["ledger"], let updatedAt = body["updatedAt"] as? String else {
            throw URLError(.cannotParseResponse)
        }
        // Today's rates can move while nobody changes anything.
        let rates = body["rates"] as? String ?? ""
        if updatedAt == self.updatedAt, rates == ratesSeen { return false }
        let json = String(decoding: try SafeJSON.data(ledger), as: UTF8.self)
        let loaded = try core.load(json)
        self.updatedAt = updatedAt
        ratesSeen = rates
        years = loaded.years
        activeYear = loaded.activeYear
        // This year, if the household has it: a later one may have been added already, and has nothing in it yet.
        if !years.contains(year) { year = currentYear }
        revision += 1
        return true
    }

    enum Change {
        case add(kind: String, label: String, amount: Double, category: String)
        case edit(id: String, kind: String, label: String, amount: Double, category: String)
        case delete(id: String, kind: String)
        /// Any other edit the website's engine knows, such as "zakat_asset_add".
        case ledger(_ action: String, _ payload: [String: Any])
        /// Years from a whole-Barakah Excel file, put into the ledger as it is when it is saved.
        case years(_ file: Data, _ chosen: [String])
    }

    /// Saves one change. If someone else saved first, it is made again on
    /// their version, so neither change is lost.
    func save(_ change: Change, year: String? = nil) async throws {
        guard !saving else { throw Problem("The last change is still being saved.") }
        saving = true
        defer { saving = false }
        let intent = try Self.intent(change, year: year ?? self.year)
        let earlier = unanswered
        if let earlier {
            let data: Data
            do { data = try await Server.call("api/ledger") } catch is URLError {
                throw Problem("Still no answer from the server. Try again in a moment. Nothing will be added twice.")
            }
            try take(data)
            if try arrived(earlier, again: intent) { return }
        }
        // Always the copy that `updatedAt` belongs to.
        var before = core.json()
        var kept: [String] = []
        do {
            var conflicts = 0
            while true {
                do { if case let .years(file, chosen) = change { try await bring(chosen, from: file) } else { try apply(intent) } } catch where conflicts > 0 {
                    // Made again on someone else's newer version, and what it was for is gone:
                    // a delete is then already done, an edit has nothing left to change.
                    if intent.contains("\"txn_delete\"") { finished(); return }
                    if intent.contains("\"txn_edit\"") { throw Problem("Someone else just deleted this transaction, so your change was not saved.") }
                    throw error
                }
                unanswered = Unanswered(intent: intent, ids: Self.ids(core.json()).subtracting(Self.ids(before)))
                do {
                    kept = try await put()
                    unanswered = nil
                    break
                } catch let failure as Server.Failure where failure.status == 409 && conflicts < Self.retries {
                    // Many people may save at once: take their version, make this change on it, and try again.
                    conflicts += 1
                    unanswered = nil
                    // The newer version may be this same change, arriving late.
                    try take(failure.body)
                    // From here on theirs is the copy `updatedAt` belongs to, also when the next line stops this save.
                    before = core.json()
                    if let earlier, try arrived(earlier, again: intent) { return }
                    // A short, random wait, so phones that clashed do not clash again.
                    try? await Task.sleep(nanoseconds: UInt64.random(in: 60_000_000...200_000_000) * UInt64(conflicts))
                }
            }
        } catch {
            // Only a lost answer leaves it open whether the server has the change.
            if !Self.mayHaveArrived(error) { unanswered = nil }
            _ = try? core.load(before)
            revision += 1
            if let failure = error as? Server.Failure, failure.status == 409 || failure.status == 401 {
                updatedAt = ""
                Task { await refresh() }
            }
            if unanswered != nil { throw Problem("The server did not answer, so this may not be saved yet. Try again: it will not be added twice.") }
            if let failure = error as? Server.Failure, failure.status == 409 {
                throw Problem("Many changes were being saved at the same moment, so this one was not saved. Nothing else was lost. Try again.")
            }
            if error is URLError { throw Problem("Could not reach the server. The change was not saved.") }
            throw error
        }
        finished()
        // The server writes who froze a year and when, and keeps a frozen year's Zakat as it was: its copy is then the right one.
        guard !kept.isEmpty || intent.contains("\"action\":\"zakat_freeze\"") || intent.contains("\"action\":\"zakat_unfreeze\"") else { return }
        updatedAt = ""
        if let data = try? await Server.call("api/ledger") { try take(data) }
        guard let refused = kept.first else { return }
        // Any other change was saved, and must not be made twice.
        if intent.contains("\"action\":\"zakat_") || intent.contains("\"action\":\"bring_years\"") {
            throw Problem("Zakat for \(refused) was not changed. It is frozen, or its figures changed just now. Look again.")
        }
    }

    /// How many times a change is made again on a newer version before giving up.
    static let retries = 8

    private func finished() {
        showYears()
        stale = false
        revision += 1
        saves += 1
        updateWidgets()
    }

    /// A save whose answer never came. The server may have it.
    private struct Unanswered { let intent: String; let ids: Set<String> }
    private var unanswered: Unanswered?

    /// - Returns: true when the server already has this very change.
    private func arrived(_ earlier: Unanswered, again intent: String) throws -> Bool {
        unanswered = nil
        guard !earlier.ids.isEmpty, !earlier.ids.isDisjoint(with: Self.ids(core.json())) else { return false }
        finished()
        if earlier.intent == intent { return true }
        throw Problem("Your earlier change was saved after all. Check the list, then save this one again if it is still needed.")
    }

    private static func mayHaveArrived(_ error: Error) -> Bool {
        if let failure = error as? Server.Failure { return failure.status >= 500 }
        guard let error = error as? URLError else { return false }
        return ![.notConnectedToInternet, .cannotFindHost, .cannotConnectToHost, .dnsLookupFailed, .dataNotAllowed, .secureConnectionFailed].contains(error.code)
    }

    /// Every id in the ledger. One that only a lost save made shows that it arrived.
    private static func ids(_ json: String) -> Set<String> {
        var found: Set<String> = []
        func look(_ value: Any) {
            if let list = value as? [Any] { list.forEach(look) }
            guard let object = value as? [String: Any] else { return }
            if let id = object["id"] as? String { found.insert(id) }
            object.values.forEach(look)
        }
        if let ledger = try? JSONSerialization.jsonObject(with: Data(json.utf8)) { look(ledger) }
        return found
    }

    /// A change can add or delete a year.
    private func showYears() {
        guard let now = try? core.years(), now.years != years else { return }
        let added = now.years.first { !years.contains($0) }
        years = now.years
        activeYear = now.activeYear
        if let added { year = added } else if !years.contains(year) { year = activeYear }
    }

    /// The assistant or the server saved something, so read it again.
    func changedElsewhere() async {
        await refresh()
        saves += 1
    }

    private func apply(_ intent: String) throws {
        let outcome = try core.apply(intent)
        if !outcome.ok { throw Problem(outcome.message) }
    }

    /// Works on the ledger as it is now, so a year that was not chosen keeps whatever anyone saved in it meanwhile.
    private func bring(_ chosen: [String], from file: Data) async throws {
        let now = core.json()
        let ledger = try await Task.detached { () -> String in
            let core = LedgerCore()
            _ = try core.load(now)
            return String(decoding: try SafeJSON.data(["action": "restore", "payload": ["ledger": try core.bringYears(file, years: chosen, replace: true).ledger]]), as: UTF8.self)
        }.value
        try apply(ledger)
    }

    /// - Returns: the years whose Zakat the server kept as it was.
    private func put() async throws -> [String] {
        let body = "{\"expectedUpdatedAt\":\"\(updatedAt)\",\"ledger\":\(core.json())}"
        let saved = try await Server.call("api/ledger", method: "PUT", json: body)
        struct Saved: Decodable { let updatedAt: String; let zakatKept: [String]? }
        let read = try JSONDecoder().decode(Saved.self, from: saved)
        updatedAt = read.updatedAt
        return read.zakatKept ?? []
    }

    private static func intent(_ change: Change, year: String) throws -> String {
        var intent: [String: Any] = ["yearId": year]
        switch change {
        case let .add(kind, label, amount, category):
            intent["action"] = "txn_add"
            intent["kind"] = kind
            intent["payload"] = ["label": label, "amount": amount, "category": category] as [String: Any]
        case let .edit(id, kind, label, amount, category):
            intent["action"] = "txn_edit"
            intent["kind"] = kind
            intent["payload"] = ["id": id, "label": label, "amount": amount, "category": category] as [String: Any]
        case let .delete(id, kind):
            intent["action"] = "txn_delete"
            intent["kind"] = kind
            intent["payload"] = ["id": id]
        case let .ledger(action, payload):
            intent["action"] = action
            intent["payload"] = payload
        case let .years(file, chosen):
            // Only to know the same import again; bring() does the work.
            intent["action"] = "bring_years"
            intent["payload"] = ["file": SHA256.hash(data: file).map { String(format: "%02x", $0) }.joined(), "years": chosen] as [String: Any]
        }
        return String(decoding: try SafeJSON.data(intent, options: .sortedKeys), as: UTF8.self)
    }

    func signOut() async throws {
        await DailyStore.shared.settle()
        // Without a connection this phone still forgets the sign-in; the server's copy runs out by itself.
        _ = try? await Server.call("api/auth/logout", method: "POST", json: "{}", timeout: 6)
        refreshing?.cancel()
        refreshing = nil
        // Signing out takes the kept email and password off this phone too, and the sign-in cookie with them.
        SavedSignIn.forget()
        web.forgetSignIn()
        refreshing?.cancel()
        refreshing = nil
        forget()
    }

    /// Widgets and notifications, and invite, reset and review links:
    /// familyledger://add/US, familyledger://zakat, familyledger://open?url=…
    func open(_ url: URL) {
        let target: URL?
        switch AppLink(url) {
        // Widgets, Control Center and reminders: familyledger://add/US/income adds to Daily.
        case let .add(words): return addToDaily(words)
        // familyledger://page/security opens that page under More, as "Try it" in a guide does.
        case let .page(name): return tryOut("page/" + name)
        case .more: return tryOut("more")
        case .dashboard: return show(.dashboard)
        case .zakat: return tab = .zakat
        case let .transactions(kind):
            // familyledger://transactions/invest opens that kind, as a guide's "Try it" does.
            if let kind { UserDefaults.standard.set(kind, forKey: "entryType") }
            return show(.transactions)
        case .assistant: return asking = true
        case .confirm:
            asking = true
            return Assistant.shared.showPending()
        case let .daily(page, add, category, country):
            // familyledger://daily/add/income
            if let add {
                DailyStore.shared.askedCategory = category
                DailyStore.shared.askedCountry = country
                DailyStore.shared.asked = DailyBook.EntryKind(rawValue: add) ?? .expense
            }
            switch page {
            case .daily: tab = .daily
            case .budget: tab = .budget
            case .wallets: tab = .wallets
            }
            return
        case let .web(link): target = link
        }
        guard let target, Server.isOurs(target) else { return }
        if phase == .ready {
            // Emails link to a page by name; the app has its own for each.
            let page = URLComponents(url: target, resolvingAgainstBaseURL: false)?.queryItems?.first { $0.name == "open" }?.value
            switch page {
            case "access": return openMore(.people)
            case "activity": return openMore(.activity)
            case "chat": return openMore(member?.isOwner == true ? .chats : .people)
            default: openMore(.link)
            }
        }
        openedLink = phase != .ready
        signingIn = openedLink
        web.open(target)
    }

    func show(_ page: YearPage) {
        yearPage = page
        tab = .year
    }

    /// More, or one of its pages, over the page that is open.
    func openMore(_ page: Page? = nil) {
        asking = false
        section = page
        more = true
    }

    /// Opens the assistant over the page, and starts it the way that was asked for.
    func ask(_ way: AskWay? = nil) {
        asking = true
        if let way { Assistant.shared.asked = way }
    }

    /// "Try it" in a guide: the place it is about, such as "transactions" or "page/security".
    func tryOut(_ place: String) {
        if place == "page/zakat" {
            // It was a page under More until 1.0.2.
            tab = .zakat
        } else if place.hasPrefix("page/") {
            let page = Page(rawValue: String(place.dropFirst(5)))
            // A link to an owner's page opens More for anyone else: the server would refuse it anyway.
            openMore(page.map { Page.forOwner.contains($0) && member?.isOwner != true } == true ? nil : page)
        } else if place == "more" {
            // Back to the top of More, even from a page inside it (the Guide list is one).
            openMore()
            moreHome += 1
        } else if place == "add" {
            addToDaily("")
        } else if let url = URL(string: "familyledger://\(place)") {
            open(url)
        }
    }

    /// Opens Daily's form. - Parameter words: "IN/income". Anything unknown means an expense
    /// in the country Daily is showing; an older widget's fixed expense or investment is an expense.
    func addToDaily(_ words: String) {
        let parts = words.split(separator: "/").map(String.init)
        let daily = DailyStore.shared
        section = nil
        tab = .daily
        let country = parts.first { code in homes.homes.contains { $0.id == code } }
        let kind = parts.lazy.compactMap(DailyBook.EntryKind.init).first ?? .expense
        // Someone looking at another person's shared Daily cannot add to it: go back to their own first.
        Task {
            await daily.goHome()
            daily.askedCountry = country
            daily.askedCategory = nil
            daily.asked = kind
        }
    }

    /// Picks up what a widget button or Siri left for the app.
    func takeRequest() {
        if let way = Snapshot.defaults.string(forKey: "askedToTalk").flatMap(AskWay.init) {
            Snapshot.defaults.removeObject(forKey: "askedToTalk")
            ask(way)
        }
        guard let words = Snapshot.defaults.string(forKey: "askedToAdd") else { return }
        Snapshot.defaults.removeObject(forKey: "askedToAdd")
        addToDaily(words)
    }

    // MARK: - Widgets and changes by others

    /// This calendar year, whatever year the screens are showing. On 1 January it may not be in Family yet: then the newest one before it.
    var currentYear: String { Day.today.newest(of: years) ?? activeYear }

    func updateWidgets() {
        guard phase == .ready else { return }
        let year = currentYear
        var snapshot = Snapshot(signedIn: true, canEdit: member?.canEdit == true, year: year)
        let reminders = Reminders.saved()
        if reminders.zakat {
            snapshot.zakat = reminders.nextZakat
            snapshot.zakatAfter = reminders.upcomingZakat.dropFirst().first
        }
        snapshot.homes = homes.homes.map(\.place)
        QuickActions.show(homes: homes.homes)
        if UserDefaults.standard.bool(forKey: "widgetAmounts"), let data = try? core.dashboard(year, currency: currency), let net = data.totals.first {
            snapshot.money = .init(
                title: net.value.hasPrefix("-") ? "Overspent in \(year)" : "Left in \(year)",
                left: net.value,
                parts: data.flow.parts,
                kept: data.homes.map { home in .init(title: "Kept in \(home.inName)", value: home.stats.first { $0.kind == "savings" }?.value ?? "") }
            )
        }
        if UserDefaults.standard.bool(forKey: "widgetAmounts") { snapshot.daily = DailyStore.shared.widget ?? Snapshot.read().daily }
        snapshot.quick = DailyStore.shared.quick ?? Snapshot.read().quick
        snapshot.waitingUntil = Assistant.shared.waitingUntil
        if snapshot.write() { WidgetCenter.shared.reloadAllTimelines(); Notifications.setActions() }
    }

    /// Run by iOS now and then while the app is closed.
    /// - Returns: whether someone else changed the ledger since it was last seen.
    func checkForChanges() async -> Bool {
        struct Version: Decodable {
            struct Me: Decodable { let id: String }
            let updatedAt: String
            let updatedBy: String?
            let member: Me
        }
        guard let seen = UserDefaults.standard.string(forKey: "seenUpdatedAt"),
              let data = try? await Server.call("api/ledger"),
              let now = try? JSONDecoder().decode(Version.self, from: data), now.updatedAt != seen else { return false }
        await refresh()
        UserDefaults.standard.set(now.updatedAt, forKey: "seenUpdatedAt")
        return now.updatedBy != now.member.id
    }
}

enum AppTab: Hashable { case daily, budget, wallets, year, zakat }
enum YearPage: Hashable { case dashboard, transactions }

struct Problem: LocalizedError {
    let errorDescription: String?
    init(_ text: String) { errorDescription = text }
}
