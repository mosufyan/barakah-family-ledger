import SwiftUI
import UserNotifications
import WidgetKit

/// The signed-in person's own everyday money. The server keeps it and gives it to
/// nobody else; on this phone it stays in memory only.
@MainActor
final class DailyStore: ObservableObject {
    static let shared = DailyStore()

    enum Phase: Equatable { case loading, ready, failed(String) }

    @Published private(set) var phase = Phase.loading
    @Published private(set) var book = DailyBook.fresh() { didSet { PageLooks.shared.take(book.settings, own: isOwn) } }
    @Published private(set) var sums = DailySums(.fresh(), rate: 1, today: .today)
    /// Every wallet's balance today, in its own currency.
    @Published private(set) var balances: [String: Double] = [:]
    @Published private(set) var saving = false
    /// Goes up after each save, for a tap of feedback.
    @Published private(set) var saves = 0
    /// What is on screen may be out of date.
    @Published private(set) var stale = false
    @Published private(set) var familyNote: String?
    /// Months before or after this one, for Overview and Budget together.
    @Published var month = 0
    /// The country on the screen, or nothing for all of them. Remembered on this phone until someone signs out.
    private var country = UserDefaults.standard.string(forKey: countryKey)
    private static let countryKey = "dailyCountry"
    /// Every currency's rate, once the server has given them. The household's own rupee rate always wins.
    /// Only what the server gave for today, never a stand-in.
    private(set) var live: [String: Double] = [:]
    private var months: [String: [String: Double]] = [:]
    private var ratesAt = Date.distantPast
    /// Someone asked for the form from a widget or a notification.
    @Published var asked: DailyBook.EntryKind?
    var askedCategory: String?
    /// A widget or Siri asked for this country's wallets. Used only if there is a wallet there.
    var askedCountry: String?

    private var updatedAt: String?
    /// Changes when someone signs out, so nothing on its way can land afterwards.
    private var session = UUID()
    private var loading: Task<Void, Never>?
    private var last: Task<Void, Error>?
    /// Changes being saved now.
    private var changing = 0

    var period: Period { Period.month(holding: sums.today, startDay: book.budget.startDay).moved(month) }
    var isEmpty: Bool { book.wallets.isEmpty }

    private struct Answer: Decodable {
        let book: DailyBook?
        let updatedAt: String?
        /// The server also brought Barakah up to date.
        let barakah: Bool?
        /// Why Family could not take something from this Daily.
        let familyNote: String?
        let sharing: Sharing?
        let others: [Person]?
        let people: [Person]?
        let me: String?
        let of: Whose?
        let log: [Change]?
    }

    // MARK: Sharing

    struct Person: Decodable, Identifiable, Hashable { let id, name: String; var role: String? }
    /// Someone else's Daily that they share. Their private wallets never reach this phone.
    struct Whose: Decodable, Equatable { let id, name: String; let canEdit: Bool }
    struct Change: Decodable, Hashable {
        let at: Double
        let by: String
        let what, kind: String
        let title: String?
        let type: String?
        let amount: Double?
        let currency: String?
        let count: Int?
    }
    /// What someone may do in a Daily shared with them.
    struct Right: Codable, Equatable { var edit = false }
    struct Shared: Codable, Equatable { let id: String; var edit = false }
    struct Sharing: Decodable, Equatable {
        var on = false
        /// The whole household, with people who join later. Otherwise only `people`.
        var everyone: Right?
        var people: [Shared]?
        var `private`: [String] = []
        var log: [Change] = []

        /// A website from before sharing person by person never sends `people`. It knows only "off", and
        /// "everyone, view and edit", and would read anything narrower as everyone.
        var isOld: Bool { people == nil }
        var read: Sharing {
            var now = self
            if isOld { now.everyone = on ? Right(edit: true) : nil }
            return now
        }
    }
    static let needsNewest = "This needs the newest Barakah website. Try again after it is updated."
    /// Who someone chose to share with.
    struct Who: Equatable { var everyone: Right?; var people: [Shared] = [] }
    /// Nothing while this is the person's own Daily.
    @Published private(set) var whose: Whose?
    @Published private(set) var sharing = Sharing()
    /// Whether `sharing` came from the server. Until then nothing about sharing is sent.
    private(set) var knowsSharing = false
    @Published private(set) var others: [Person] = []
    @Published private(set) var people: [Person] = []
    @Published private(set) var log: [Change] = []
    /// Said once after someone stopped sharing.
    @Published var notice: String?
    /// A change that was shown at once and then could not be saved. It has been taken back.
    @Published var unsaved: String?
    /// What the server last agreed to. `book` is this plus the changes still on their way.
    private var agreed = DailyBook.fresh()
    private var waiting: [(id: UUID, edit: (inout DailyBook) throws -> Void)] = []
    private var me: String?
    /// Whether this phone may change what is on the screen. The server checks again.
    var canChange: Bool { whose?.canEdit ?? true }
    var isOwn: Bool { whose == nil }
    /// The Barakah admin is nobody in the household (lib/adminAccess.js).
    func name(_ id: String?) -> String { id == "barakah-admin" ? "Barakah admin" : people.first { $0.id == id }?.name ?? "Someone who left" }
    /// The owner first, then by name.
    var everyoneElse: [Person] {
        people.filter { $0.id != me }.sorted {
            ($0.role == "owner") != ($1.role == "owner") ? $0.role == "owner" : $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending
        }
    }
    var myRole: String? { people.first { $0.id == me }?.role }
    /// Who can see one's own Daily, in a word or two that go before "can see it".
    var seenBy: String {
        guard sharing.on else { return "Only you" }
        if sharing.everyone != nil { return "Everyone" }
        let shown = sharing.people ?? []
        return shown.count == 1 ? name(shown[0].id) : "\(shown.count) people"
    }
    /// The person's own figures stay in widgets while they look at someone else's.
    private var ownWidget: Snapshot.Daily?
    private var ownQuick: [Snapshot.Quick]?

    /// Opens someone else's shared Daily, or one's own again with nothing.
    /// One at a time, and only once the changes made here are saved: a new Daily on the screen drops what is still waiting.
    func visit(_ person: Person?) async {
        let before = moving
        let task = Task {
            await before?.value
            await settle()
            await open(person)
        }
        moving = task
        await task.value
    }
    private var moving: Task<Void, Never>?
    /// Seconds to wait for the changes on their way before saying they may be lost.
    static var patience = 10.0

    /// Waits for every change made here to be saved, or given up with a word about it.
    func settle() async {
        let mine = session, end = Date.now.addingTimeInterval(Self.patience)
        while mine == session, !waiting.isEmpty || changing > 0 {
            guard end > .now else {
                unsaved = "The server did not answer, so your last change may not be saved. Look for it in \(whose.map { "\($0.name)'s" } ?? "your") Daily before adding it again."
                return
            }
            try? await Task.sleep(for: .milliseconds(40))
        }
    }

    private func open(_ person: Person?) async {
        if isOwn { (ownWidget, ownQuick) = (widget, quick) }
        session = UUID()
        loading?.cancel()
        (loading, last, updatedAt) = (nil, nil, nil)
        (month, stale, saving, notice, familyNote) = (0, false, false, nil, nil)
        (waiting, changing, knowsSharing) = ([], 0, false)
        whose = person.map { Whose(id: $0.id, name: $0.name, canEdit: false) }
        log = []
        phase = .loading
        await refresh()
    }

    /// Siri, backups and restoring always mean one's own Daily.
    func goHome() async { if !isOwn { await visit(nil) } }

    /// Says who may open one's own Daily, and which wallets stay private.
    /// - Parameter who: left out, only the private wallets change, so someone stopped on another device is never let in again from here.
    func share(on: Bool, hidden: [String], who: Who? = nil) async throws {
        guard isOwn else { throw DailyProblem("Open your own Daily to change sharing.") }
        guard phase == .ready, knowsSharing else { throw DailyProblem("Your sharing is not loaded yet. Try again in a moment.") }
        let mine = session
        var on = on
        let old = sharing.isOld, narrow = who.map { on && ($0.everyone?.edit != true || !$0.people.isEmpty) } ?? false
        if old {
            guard !narrow else { throw DailyProblem(Self.needsNewest) }
            // It needs `on` every time, so it is given what holds now, never what this phone last saw.
            if who == nil {
                let now = try JSONDecoder().decode(Answer.self, from: try await Server.call("api/daily", query: ["today": "\(Day.today)"]))
                guard let given = now.sharing else { throw DailyProblem(Self.needsNewest) }
                on = given.on
            }
            guard mine == session else { return }
        }
        struct Ask: Encodable { let on: Bool?; let `private`: [String]; let everyone: Right?; let people: [Shared]? }
        let ask = Ask(on: on && who == nil && !old ? nil : on, private: hidden, everyone: who?.everyone, people: who?.people)
        let json = String(decoding: try JSONEncoder().encode(ask), as: UTF8.self)
        let data = try await Server.call("api/daily", method: "POST", json: json)
        guard mine == session else { return }
        let answer = try JSONDecoder().decode(Answer.self, from: data)
        if let given = answer.sharing { sharing = given.read }
        // An older website answered after all, and may have opened it to everyone: closed again at once.
        if narrow, answer.sharing?.isOld != false {
            let off = String(decoding: try JSONEncoder().encode(Ask(on: false, private: hidden, everyone: nil, people: nil)), as: UTF8.self)
            do { _ = try await Server.call("api/daily", method: "POST", json: off) } catch {
                await refresh()
                throw DailyProblem("The website is older than this app and may have shared your Daily with everyone. Open Sharing and choose Only me.")
            }
            await refresh()
            throw DailyProblem(Self.needsNewest)
        }
        (others, people) = (answer.others ?? others, answer.people ?? people)
        // Another device may have added something meanwhile. Its version is taken only together with its book:
        // the time alone would let the next edit here write over what was added there.
        await refresh()
    }

    // MARK: Reading

    /// Calls that arrive together share one round trip.
    func refresh() async {
        if saving { return }
        if let loading { return await loading.value }
        let task = Task { await load() }
        loading = task
        await task.value
        if loading == task { loading = nil }
    }

    private func load() async {
        let mine = session
        do {
            var query = ["today": "\(Day.today)"]
            if let whose { query["of"] = whose.id }
            let data = try await Server.call("api/daily", query: query)
            guard mine == session, !saving, !Task.isCancelled else { return }
            try take(data)
            stale = false
            // take() has already counted everything; only the first load still needs to mark Daily as in use.
            if phase != .ready {
                phase = .ready
                if isOwn { UserDefaults.standard.set(!book.wallets.isEmpty, forKey: "usesDaily") }
            }
            Task { await getRates() }
            if isOwn, book.hasDueBills(.today) { try? await change(quiet: true) { $0.postBills(through: .today) } }
        } catch {
            guard mine == session, !Task.isCancelled else { return }
            // They stopped sharing, or left: back to one's own, saying why.
            if whose != nil, let failure = error as? Server.Failure, failure.status == 404 {
                await settle()
                guard mine == session else { return }
                await open(nil)
                notice = "This Daily is not shared with you any more."
                return
            }
            if phase == .ready { stale = true } else { phase = .failed(Self.words(error)) }
        }
    }

    private func take(_ data: Data) throws {
        let answer = try JSONDecoder().decode(Answer.self, from: data)
        // The same copy already on screen: nothing to count again.
        let same = phase == .ready && answer.updatedAt == updatedAt && answer.of?.id == whose?.id
        updatedAt = answer.updatedAt
        (others, people) = (answer.others ?? others, answer.people ?? people)
        if whose != nil { (whose, log) = (answer.of ?? whose, answer.log ?? []) } else {
            sharing = answer.sharing?.read ?? Sharing()
            knowsSharing = answer.sharing != nil
            me = answer.me ?? me
        }
        if !same { show(answer.book ?? .fresh()) }
        familyNote = answer.familyNote
        if answer.barakah == true { filled() }
    }

    /// "Keep Family up to date" changed the family's totals, so they are read again.
    private func filled() { Task { await LedgerStore.shared.refresh() } }

    /// Reading one's own Daily puts its totals into Family again, so old figures do not stay until its next change.
    func refillFamily() async {
        struct Filled: Decodable { let barakah: Bool? }
        guard let data = try? await Server.call("api/daily", query: ["today": "\(Day.today)"]),
              (try? JSONDecoder().decode(Filled.self, from: data))?.barakah == true else { return }
        await LedgerStore.shared.refresh()
    }

    private func show(_ next: DailyBook) {
        agreed = next.upgraded()
        book = shown()
        recount()
    }

    /// The agreed book with every change still being saved made on top of it.
    private func shown() -> DailyBook {
        var next = agreed
        for change in waiting {
            var trial = next
            if (try? change.edit(&trial)) != nil { next = trial }
        }
        return next
    }

    /// Counts again when the day has changed since the last count.
    func newDay() { if phase == .ready, sums.today != .today { recount() } }

    /// Also after midnight, and when the household's exchange rate changes.
    func recount() {
        let ledger = LedgerStore.shared
        let rate = (try? ledger.core.total(ledger.currentYear).rate) ?? 0
        var rates = Rates((["INR": rate > 0 ? rate : 85] as [String: Double]).merging(live) { _, today in today })
        rates.months = months
        rates.years = ledger.core.fixedRates(Day.today.year)
        sums = DailySums(book, rates: rates, today: .today, country: country)
        balances = sums.balances()
        guard isOwn else { return }
        if phase == .ready { UserDefaults.standard.set(!book.wallets.isEmpty, forKey: "usesDaily") }
        // Widgets and bill reminders follow a moment later, once for a burst of changes, so a save never waits on them.
        tidying?.cancel()
        let mine = session
        tidying = Task {
            try? await Task.sleep(for: .milliseconds(700))
            guard !Task.isCancelled, mine == session, isOwn else { return }
            LedgerStore.shared.updateWidgets()
            planBills()
        }
    }
    private var tidying: Task<Void, Never>?

    func choose(_ code: String?) {
        country = code
        UserDefaults.standard.set(code, forKey: Self.countryKey)
        recount()
    }

    /// Dollars alone need nothing. For any other money, rupees included, today's rates and each ended month's.
    private func getRates() async {
        let settings = book.settings, own: Set<Money> = [.usd]
        if settings.countries?.isEmpty ?? true, ([settings.currency] + book.wallets.map(\.currency)).allSatisfy(own.contains) { return }
        guard Date.now.timeIntervalSince(ratesAt) > 6 * 3600 else { return }
        ratesAt = .now
        let mine = session
        struct Answer: Decodable { let rates: [String: Double]; let months: [String: [String: Double]]? }
        guard let data = try? await Server.call("api/rates"), let answer = try? JSONDecoder().decode(Answer.self, from: data) else {
            ratesAt = .now.addingTimeInterval(60 - 6 * 3600)
            return
        }
        guard mine == session, phase == .ready else { return }
        live = answer.rates.filter { $0.value.isFinite && $0.value > 0 }
        months = answer.months ?? months
        recount()
    }

    // MARK: Saving

    /// Makes one change and saves it. If another phone saved first, the change is
    /// made again on that newer book. Changes wait for each other.
    /// - Parameter edit: may run more than once, so it must give the same result each time.
    /// - Parameter quiet: a change nobody tapped for, such as bills due today, gives no success buzz.
    func change(quiet: Bool = false, _ edit: @escaping (inout DailyBook) throws -> Void) async throws {
        let before = last, mine = session
        changing += 1
        // Counted for this Daily only: opening another starts again from none.
        defer { if mine == session { changing -= 1 } }
        let task = Task {
            _ = try? await before?.value
            guard mine == session else { throw CancellationError() }
            try await save(quiet: quiet, edit)
        }
        last = task
        try await task.value
    }

    /// Shows a change at once and saves it behind the screen, so a form never waits for the server.
    /// If the save fails the change is taken back and `unsaved` says why.
    /// - Parameter edit: as for `change`, it must give the same result each time.
    func changeNow(_ edit: @escaping (inout DailyBook) throws -> Void) throws {
        guard phase == .ready else { throw DailyProblem("Daily is not open yet. Try again in a moment.") }
        if let whose, !whose.canEdit { throw DailyProblem("You can look at \(whose.name)'s Daily, not change it.") }
        var trial = book
        try edit(&trial)
        guard trial != book else { return }
        let id = UUID(), mine = session
        waiting.append((id, edit))
        book = trial
        recount()
        Task {
            var problem: String?
            // A weak connection gets a few more tries before the change is given up: saving the same change twice adds nothing twice.
            for pause in [0, 2, 6, 15] {
                if pause > 0 { try? await Task.sleep(for: .seconds(pause)) }
                guard mine == session else { return }
                do {
                    try await change(edit)
                    problem = nil
                    break
                } catch is CancellationError {
                    return
                } catch let error as DailyProblem where error.offline {
                    problem = error.unsure
                        ? "The server did not answer, so your last change may not be saved. Look for it in the list before adding it again."
                        : "Could not reach the server, so your last change was not saved. Add it again when you are online."
                } catch {
                    problem = error.localizedDescription
                    break
                }
            }
            guard mine == session else { return }
            waiting.removeAll { $0.id == id }
            let now = shown()
            if now != book {
                book = now
                recount()
            }
            if let problem {
                unsaved = problem
                // If it did arrive after all, this shows it.
                await refresh()
            }
        }
    }

    private struct Body: Encodable {
        let book: DailyBook
        let expectedUpdatedAt: String?
        let of: String?
        func encode(to encoder: Encoder) throws {
            var box = encoder.container(keyedBy: Key.self)
            try box.encode(book, forKey: .book)
            // Sent even when there is none: it says this is the first save.
            try box.encode(expectedUpdatedAt, forKey: .expectedUpdatedAt)
            try box.encode("\(Day.today)", forKey: .today)
            try box.encodeIfPresent(of, forKey: .of)
        }
        enum Key: CodingKey { case book, expectedUpdatedAt, today, of }
    }

    private func save(quiet: Bool, _ edit: (inout DailyBook) throws -> Void) async throws {
        guard phase == .ready else { throw DailyProblem("Daily is not open yet. Try again in a moment.") }
        if let whose, !whose.canEdit { throw DailyProblem("You can look at \(whose.name)'s Daily, not change it.") }
        saving = true
        defer { saving = false }
        let mine = session
        for attempt in 0..<4 {
            var next = agreed
            try edit(&next)
            if next == agreed { return }
            do {
                let json = String(decoding: try JSONEncoder().encode(Body(book: next, expectedUpdatedAt: updatedAt, of: whose?.id)), as: UTF8.self)
                let data = try await Server.call("api/daily", method: "PUT", json: json)
                guard mine == session else { throw CancellationError() }
                struct Saved: Decodable { let updatedAt: String; let barakah: Bool?; let familyNote: String? }
                let saved = try JSONDecoder().decode(Saved.self, from: data)
                updatedAt = saved.updatedAt
                show(next)
                familyNote = saved.familyNote
                if saved.barakah == true { filled() }
                Task { await getRates() }
                stale = false
                if !quiet { saves += 1 }
                return
            } catch let failure as Server.Failure where failure.status == 409 && attempt < 3 {
                guard mine == session else { throw CancellationError() }
                try take(failure.body)
            } catch let error as URLError {
                guard mine == session else { throw CancellationError() }
                // If it did arrive, saving again changes nothing: the ids are the same.
                stale = true
                throw DailyProblem(error.code == .timedOut || error.code == .networkConnectionLost
                    ? "The server did not answer, so this may not be saved yet. Try again: it will not be added twice."
                    : "Could not reach the server. The change was not saved.", offline: true, unsure: error.code == .timedOut || error.code == .networkConnectionLost)
            }
        }
    }

    static func words(_ error: Error) -> String {
        if let failure = error as? Server.Failure, failure.status == 404 {
            return "Daily needs the newest version of the Barakah website. Publish it, then try again."
        }
        if error is URLError { return "Check your connection, then try again." }
        return error.localizedDescription
    }

    /// Nothing stays in memory, in widgets or in planned reminders after signing out.
    func forget() {
        session = UUID()
        loading?.cancel()
        (loading, last, updatedAt, asked, askedCategory, askedCountry) = (nil, nil, nil, nil, nil, nil)
        (month, stale, saving, familyNote) = (0, false, false, nil)
        (country, live, ratesAt) = (nil, [:], .distantPast)
        (whose, sharing, others, people, log, me, notice, ownWidget, ownQuick) = (nil, Sharing(), [], [], [], nil, nil, nil, nil)
        UserDefaults.standard.removeObject(forKey: Self.countryKey)
        (changing, knowsSharing) = (0, false)
        phase = .loading
        (book, agreed, waiting, unsaved) = (.fresh(), .fresh(), [], nil)
        tidying?.cancel()
        sums = DailySums(book, rate: 1, today: .today)
        balances = [:]
        PageLooks.shared.forget()
        Self.setBills([])
    }

    // MARK: Widgets and reminders

    /// Figures for the Daily widget, or nothing until the book has been read.
    var widget: Snapshot.Daily? {
        guard isOwn else { return ownWidget }
        guard phase == .ready, !isEmpty else { return nil }
        let month = Period.month(holding: sums.today, startDay: book.budget.startDay), now = sums.progress(month)
        let useful = now.income > 0
        // In the order the person keeps them, each in its own money.
        let shown = book.wallets.filter { !$0.archived && $0.inNetWorth && (sums.country == nil || $0.place == sums.country) }.prefix(4)
        return .init(
            title: !useful ? "Spent this month" : now.left < 0 ? "Overspent by" : "Left to spend", amount: sums.total(useful ? abs(now.left) : now.spent),
            detail: [useful ? "\(sums.total(now.perDay)) a day" : "", sums.country.map { Land.of($0).short } ?? ""].filter { !$0.isEmpty }.joined(separator: ", "), used: useful ? 1 - now.share : 0,
            worth: sums.total(sums.worth()),
            wallets: shown.map { .init(title: $0.name, value: $0.currency.text(balances[$0.id] ?? 0)) },
            until: month.over
        )
    }

    /// The four categories spent on most often in the last two months, for the assistant's widget.
    var quick: [Snapshot.Quick]? {
        guard isOwn else { return ownQuick }
        guard phase == .ready, !isEmpty else { return nil }
        return sums.book.frequent(since: sums.today.adding(days: -60)).map { .init(id: $0.id, name: $0.name, icon: $0.icon) }
    }

    nonisolated private static let billReminders = (0..<20).map { "bill-\($0)" }

    /// The evening before a bill is due. Never says which or how much.
    func planBills() {
        guard phase == .ready, Reminders.saved().bills == true else { return Self.setBills([]) }
        let days = Set(sums.upcoming(days: 90).filter { $0.bill != nil }.map(\.entry.date)).sorted().prefix(20)
        Self.setBills(days.enumerated().map { place, day in
            let eve = day.adding(days: -1)
            let content = UNMutableNotificationContent()
            content.title = "A bill is due tomorrow"
            content.body = "Open Daily to see what is coming up."
            content.sound = .default
            content.categoryIdentifier = "bill"
            content.threadIdentifier = "reminders"
            let when = DateComponents(year: eve.year, month: eve.month, day: eve.day, hour: 18)
            return .init(identifier: "bill-\(place)", content: content, trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false))
        })
    }

    /// iPhone's notification service can be slow to answer, and the app must open without it. One queue keeps the order.
    private static let reminding = DispatchQueue(label: "bill-reminders", qos: .utility)
    private static func setBills(_ requests: [UNNotificationRequest]) {
        reminding.async {
            let center = UNUserNotificationCenter.current()
            center.removePendingNotificationRequests(withIdentifiers: billReminders)
            requests.forEach { center.add($0) }
        }
    }
}
