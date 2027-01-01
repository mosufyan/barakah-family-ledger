import AppIntents
import SwiftUI

/// What Siri, Shortcuts and Spotlight can do. Siri works on any unlocked phone,
/// which would get around the app's own lock, so anything about money stays off
/// until someone turns it on in the app. No ledger text is ever indexed.
@MainActor
enum SiriAccess {
    static let key = "siriAccess"

    static func ledger() async throws -> LedgerStore {
        guard UserDefaults.standard.bool(forKey: key) else {
            throw SiriProblem("Siri can't use Barakah yet. Open Barakah, tap your profile button at the top, and turn on Use with Siri.")
        }
        let store = LedgerStore.shared
        await store.refresh()
        switch store.phase {
        case .ready where !store.stale: return store
        case .ready, .offline, .locked: throw SiriProblem("Barakah could not reach the server. Try again in a moment.")
        case .signIn, .loading: throw SiriProblem("Open Barakah and sign in first.")
        case let .paused(reason): throw SiriProblem(reason)
        }
    }
}

struct SiriProblem: Error, CustomLocalizedStringResourceConvertible {
    let text: String
    init(_ text: String) { self.text = text }
    var localizedStringResource: LocalizedStringResource { "\(text)" }
}

// MARK: - Ask for a figure

enum Measure: String, AppEnum {
    case left, spent, earned, invested, saved

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Amount"
    static let caseDisplayRepresentations: [Measure: DisplayRepresentation] = [
        .left: .init(title: "left", synonyms: ["remaining", "net cash"]),
        .spent: .init(title: "spent", synonyms: ["paid", "used"]),
        .earned: .init(title: "earned", synonyms: ["made", "received"]),
        .invested: .init(title: "invested", synonyms: ["put into investments"]),
        .saved: .init(title: "saved", synonyms: ["kept", "put aside"]),
    ]

    func value(in data: LedgerCore.Dashboard, _ home: Country?) -> String? {
        let stats = home.map { one in data.homes.first { $0.id == one.id }?.stats ?? [] } ?? data.totals
        let kind = switch self {
        case .left: home == nil ? "net" : "savings"
        case .spent: "expenses"
        case .earned: "income"
        case .invested: "invest"
        case .saved: "savings"
        }
        return stats.first { $0.kind == kind }?.value
    }

    /// The part of the ring this is about, if it is one of them.
    var stream: String? {
        switch self {
        case .left: "net"
        case .spent: "expenses"
        case .invested: "invest"
        case .earned, .saved: nil
        }
    }

    func title(below: Bool, _ home: Country?, _ year: String) -> String {
        let what = switch self {
        case .left, .saved: below ? "Spent beyond income" : self == .left ? "Left" : "Saved"
        case .spent: "Spent"
        case .earned: "Earned"
        case .invested: "Invested"
        }
        return "\(what) in \(home.map { "\($0.place.inName), " } ?? "")\(year)"
    }

    func sentence(_ value: String, _ home: Country?, _ year: String) -> String {
        let place = home.map { " in \($0.place.inName)" } ?? ""
        let below = value.hasPrefix("-")
        let amount = below ? String(value.dropFirst()) : value
        return switch self {
        case .left, .saved:
            below ? "You have spent \(amount) more than you earned\(place) in \(year)."
                : "You have \(self == .left ? "\(amount) left" : "saved \(amount)")\(place) in \(year)."
        case .spent: "You have spent \(value)\(place) in \(year)."
        case .earned: "You have earned \(value)\(place) in \(year)."
        case .invested: "You have invested \(value)\(place) in \(year)."
        }
    }
}

struct CheckLedgerIntent: AppIntent {
    static let title: LocalizedStringResource = "Check this year's money"
    static let description = IntentDescription("Says what is left, spent, earned, invested or saved this year, for every country or one.")
    static let authenticationPolicy = IntentAuthenticationPolicy.requiresLocalDeviceAuthentication

    @Parameter(title: "Amount", default: .left) var measure: Measure
    @Parameter(title: "Country", description: "Leave empty for all of them together.") var home: Country?

    static var parameterSummary: some ParameterSummary { Summary("How much have we \(\.$measure)") { \.$home } }

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog & ShowsSnippetView {
        let store = try await SiriAccess.ledger()
        let year = store.currentYear
        let data = try store.core.dashboard(year, currency: store.currency)
        guard let value = measure.value(in: data, home) else {
            throw SiriProblem("Barakah has no figure for that.")
        }
        let sentence = measure.sentence(value, home, year)
        return .result(dialog: "\(sentence)", view: SiriCard(
            title: measure.title(below: value.hasPrefix("-"), home, year), figure: value,
            parts: (home.flatMap { one in data.homes.first { $0.id == one.id }?.flow } ?? data.flow).parts, focus: measure.stream))
    }
}

/// The ring beside the figure Siri was asked for. Siri may draw this as if
/// the phone were in light mode, so it brings its own colours.
private struct SiriCard: View {
    let title: String
    let figure: String
    let parts: [Snapshot.Part]
    let focus: String?

    var body: some View {
        HStack(spacing: 0) {
            if !parts.isEmpty {
                MoneyRing(parts: parts, labels: false, focus: parts.contains { $0.id == focus } ? focus : nil)
                    .frame(width: 84, height: 84).padding([.leading, .vertical], 16)
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(figure).font(.system(size: 34, weight: .medium, design: .serif)).minimumScaleFactor(0.6).lineLimit(1)
                Text(title).font(.subheadline).opacity(0.85)
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(16)
            .accessibilityElement(children: .combine)
        }
        .background(DeepTeal()).environment(\.colorScheme, .dark)
    }
}

// MARK: - Daily

enum DailyType: String, AppEnum {
    case expense, income

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Daily type"
    static let caseDisplayRepresentations: [DailyType: DisplayRepresentation] = [
        .expense: .init(title: "expense", synonyms: ["spending", "purchase"]), .income: .init(title: "income", synonyms: ["pay", "salary"]),
    ]
}

extension SiriAccess {
    static func daily() async throws -> DailyStore {
        _ = try await ledger()
        let daily = DailyStore.shared
        await daily.goHome()
        await daily.refresh()
        guard daily.phase == .ready, !daily.stale else { throw SiriProblem("Daily could not be opened. Try again in a moment.") }
        guard !daily.isEmpty else { throw SiriProblem("Open Daily in Barakah and add a wallet first.") }
        return daily
    }
}

struct LogDailyIntent: AppIntent {
    static let title: LocalizedStringResource = "Add to Daily"
    static let description = IntentDescription("Adds an expense or income dated today to your usual wallet, after reading it back and hearing yes. For a transfer, another date or a repeat, use the form.")
    static let authenticationPolicy = IntentAuthenticationPolicy.requiresLocalDeviceAuthentication

    @Parameter(title: "Type", requestValueDialog: "Is it an expense or income?") var type: DailyType
    @Parameter(title: "Amount", requestValueDialog: "How much was it?") var amount: Double
    @Parameter(title: "What it was for", requestValueDialog: "What was it for?") var label: String
    /// Empty means the country Daily is showing.
    @Parameter(title: "Country") var home: Country?

    static var parameterSummary: some ParameterSummary { Summary("Add \(\.$type) of \(\.$amount) for \(\.$label) to Daily in \(\.$home)") }

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
        let daily = try await SiriAccess.daily()
        let name = String(label.trimmingCharacters(in: .whitespacesAndNewlines).prefix(200))
        guard !name.isEmpty else { throw $label.needsValueError("What was it for?") }
        let cents = (amount * 100).rounded()
        guard amount.isFinite, cents >= 1, cents < 1e14 else { throw $amount.needsValueError("How much was it? Say an amount above zero.") }
        let wallet: DailyBook.Wallet
        if let home {
            guard let there = daily.book.usualWallet(in: home.id) else { throw SiriProblem("You have no wallet in \(home.name) in Daily. Add one in Barakah first.") }
            wallet = there
        } else {
            guard let usual = daily.book.usualWallet(in: daily.sums.country) ?? daily.book.usualWallet else { throw SiriProblem("Open Daily in Barakah and add a wallet first.") }
            wallet = usual
        }
        let kind: DailyBook.EntryKind = type == .income ? .income : .expense
        let category = daily.book.guess(name, kind)
        let value = wallet.currency.coins(amount)
        guard value > 0 else { throw $amount.needsValueError("How much was it? Say an amount above zero.") }
        let money = wallet.currency.text(value)
        let question: IntentDialog = "Add \(money) of \(kind.rawValue) for \(name) to \(wallet.name), under \(daily.book.category(category)?.name ?? "Other")?"
        if #available(iOS 18, *) { try await requestConfirmation(actionName: .add, dialog: question) } else { try await requestConfirmation(result: .result(dialog: question)) }
        // Made once, so a second try after a lost answer does not add it twice.
        let entry = DailyBook.Entry(type: kind, amount: value, wallet: wallet.id, category: category, note: DailyBook.fit(note: name), date: .today)
        do { try await daily.change { $0.put(entry) } } catch { throw SiriProblem(DailyStore.words(error)) }
        return .result(dialog: "Saved. \(money) for \(name) is in Daily.")
    }
}

struct CheckDailyIntent: AppIntent {
    static let title: LocalizedStringResource = "What is left to spend"
    static let description = IntentDescription("Says what is left to spend this month in your own Daily, and how much that is a day.")
    static let authenticationPolicy = IntentAuthenticationPolicy.requiresLocalDeviceAuthentication

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
        let daily = try await SiriAccess.daily(), sums = daily.sums
        let now = sums.progress(Period.month(holding: sums.today, startDay: daily.book.budget.startDay))
        let place = sums.country.map { " in \(Land.of($0).short)" } ?? ""
        if now.income <= 0 { return .result(dialog: "You have spent \(sums.total(now.spent))\(place) this month. Add your income to Daily to hear what is left.") }
        if now.left < 0 { return .result(dialog: "You have spent \(sums.total(-now.left)) more than you have\(place) this month.") }
        return .result(dialog: "You have \(sums.total(now.left)) left\(place) this month. That is \(sums.total(now.perDay)) a day.")
    }
}

/// Net worth from the person's own Daily, at today's rates.
struct CheckWorthIntent: AppIntent {
    static let title: LocalizedStringResource = "What is my net worth"
    static let description = IntentDescription("Says your net worth from the wallets in your own Daily that count towards it.")
    static let authenticationPolicy = IntentAuthenticationPolicy.requiresLocalDeviceAuthentication

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
        let daily = try await SiriAccess.daily(), sums = daily.sums
        let place = sums.country.map { " in \(Land.of($0).short)" } ?? ""
        // Every kind of wallet that counts, so the parts add up to the total.
        let owed = sums.worth(of: .debt)
        let named: [(Double, String)] = [
            (sums.worth(of: .spending) + sums.worth(of: .cash), "to spend"), (sums.worth(of: .savings), "in savings"), (sums.worth(of: .investing), "in investments"),
            (sums.worth(of: .retirement), "for retirement"), (sums.worth(of: .children), "for the children"), (sums.worth(of: .other), "in other wallets"),
        ]
        let parts = named.filter { $0.0 != 0 }.map { "\(sums.total($0.0)) \($0.1)" } + (owed != 0 ? ["\(sums.total(abs(owed))) owed"] : [])
        return .result(dialog: "Your net worth\(place) is \(sums.total(sums.worth()))\(parts.isEmpty ? "" : ", with \(parts.formatted(.list(type: .and)))").")
    }
}

// MARK: - Ask anything

/// Hands the question to the household's own assistant, with its rules and limits.
struct AskLedgerIntent: AppIntent {
    static let title: LocalizedStringResource = "Ask Barakah"
    static let description = IntentDescription("Answers a question about the household's money. It never changes anything.")
    static let authenticationPolicy = IntentAuthenticationPolicy.requiresLocalDeviceAuthentication

    @Parameter(title: "Question", requestValueDialog: "What do you want to know?") var question: String

    static var parameterSummary: some ParameterSummary { Summary("Ask Barakah \(\.$question)") }

    private struct Reply: Decodable {
        struct Draft: Decodable {}
        let answer: String
        let drafts: [Draft]?
        let pendingWrite: String?
    }

    @MainActor func perform() async throws -> some IntentResult & ReturnsValue<String> & ProvidesDialog {
        _ = try await SiriAccess.ledger()
        let body = String(decoding: try JSONEncoder().encode(["message": question, "today": "\(Day.today)"]), as: UTF8.self)
        let reply: Reply
        do {
            reply = try JSONDecoder().decode(Reply.self, from: try await Server.call("api/assistant/ask", method: "POST", json: body))
        } catch let failure as Server.Failure {
            throw SiriProblem(failure.message)
        } catch {
            throw SiriProblem("The assistant did not answer. Try again in a moment.")
        }
        // A change needs its own confirmation card, which only the app shows.
        let answer = reply.drafts?.isEmpty == false || reply.pendingWrite != nil
            ? "Nothing was changed. To add something, say: log a transaction in Barakah. For other changes, open the assistant in the app."
            : Self.spoken(reply.answer)
        return .result(value: answer, dialog: "\(answer)")
    }

    /// The assistant writes for a screen. This leaves only what can be said aloud.
    static func spoken(_ text: String) -> String {
        var plain = text.replacingOccurrences(of: "```[\\s\\S]*?(```|$)", with: "", options: .regularExpression)
        for (find, put) in [("!?\\[([^\\]]*)\\]\\([^)]*\\)", "$1"), ("(?m)^\\s*([-*•]|#{1,6}|>)\\s+", ""), ("(?m)^\\s*\\|?[-:| ]{3,}\\|?\\s*$", ""), ("[*_`]{1,3}", ""), ("\\s*\\|\\s*", " "), ("\\n\\s*\\n+", "\n")] {
            plain = plain.replacingOccurrences(of: find, with: put, options: .regularExpression)
        }
        // Each line of a list becomes its own sentence, so Siri pauses between them.
        plain = plain.split(separator: "\n")
            .map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }
            .map { ".!?:;,।۔؟".contains($0.last!) ? $0 : $0 + "." }
            .joined(separator: " ")
        return plain.isEmpty ? "Open Barakah to see the answer." : plain
    }
}

// MARK: - Zakat and opening a screen

struct NextZakatIntent: AppIntent {
    static let title: LocalizedStringResource = "When zakat is due"
    static let description = IntentDescription("Says your next zakat date.")

    @MainActor func perform() async throws -> some IntentResult & ProvidesDialog {
        let reminders = Reminders.saved()
        guard reminders.zakat, let date = reminders.nextZakat else {
            return .result(dialog: "No zakat date is set. You can set it in Barakah: tap your profile button at the top.")
        }
        let days = Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: .now), to: Calendar.current.startOfDay(for: date)).day ?? 0
        let when = days == 0 ? "today" : days == 1 ? "tomorrow" : "in \(days) days, on \(date.formatted(date: .long, time: .omitted))"
        return .result(dialog: "Zakat is due \(when).")
    }
}

/// The bar's own pages first, then the others Siri can open.
enum Place: String, AppEnum {
    case daily, budget, wallets, year, transactions, assistant, zakat, activity

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Screen"
    static let caseDisplayRepresentations: [Place: DisplayRepresentation] = [
        .daily: "Daily", .budget: "Budget", .wallets: "Wallets", .year: "Family", .transactions: "Transactions",
        .assistant: "assistant", .zakat: "Zakat", .activity: "Activity",
    ]
    /// Where each opens in the app.
    var link: String {
        switch self {
        case .budget, .wallets: "daily/\(rawValue)"
        case .year: "dashboard"
        default: rawValue
        }
    }
}

/// The app's own lock still comes first.
struct OpenPlaceIntent: AppIntent {
    static let title: LocalizedStringResource = "Open a screen"
    static let description = IntentDescription("Opens Daily, Budget, Wallets, Family, Transactions, the assistant, Zakat or Activity.")
    static let openAppWhenRun = true

    @Parameter(title: "Screen", default: .daily) var place: Place

    @MainActor func perform() async throws -> some IntentResult {
        LedgerStore.shared.open(URL(string: "familyledger://\(place.link)")!)
        return .result()
    }
}

struct LedgerShortcuts: AppShortcutsProvider {
    static let shortcutTileColor = ShortcutTileColor.teal

    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: CheckLedgerIntent(), phrases: [
            "How much have we \(\.$measure) in \(.applicationName)",
            "How much have I \(\.$measure) in \(.applicationName)",
            "How much is \(\.$measure) in \(.applicationName)",
            "Check \(.applicationName)",
        ], shortTitle: "Family this year", systemImageName: "calendar")
        AppShortcut(intent: LogDailyIntent(), phrases: [
            "Add to Daily in \(.applicationName)",
            "Add a daily \(\.$type) in \(.applicationName)",
            "Add daily \(\.$type) in \(.applicationName)",
            "Log a transaction in \(.applicationName)",
            "Log an \(\.$type) in \(.applicationName)",
            "Log a \(\.$type) in \(.applicationName)",
            "Log \(\.$type) in \(.applicationName)",
            "Save \(\.$type) to \(.applicationName)",
        ], shortTitle: "Add to Daily", systemImageName: "wallet.pass")
        AppShortcut(intent: CheckDailyIntent(), phrases: [
            "How much can I spend in \(.applicationName)",
            "What is left to spend in \(.applicationName)",
            "Check Daily in \(.applicationName)",
        ], shortTitle: "Left to spend", systemImageName: "gauge.with.needle")
        AppShortcut(intent: CheckWorthIntent(), phrases: [
            "What is my net worth in \(.applicationName)",
            "Check my wallets in \(.applicationName)",
        ], shortTitle: "Net worth", systemImageName: "creditcard")
        AppShortcut(intent: AskLedgerIntent(), phrases: [
            "Ask \(.applicationName)",
            "Ask \(.applicationName) a question",
        ], shortTitle: "Ask", systemImageName: "bubble.left.and.text.bubble.right")
        AppShortcut(intent: AddEntryIntent(), phrases: [
            "Add a transaction in \(.applicationName)",
            "Add an \(\.$type) in \(.applicationName)",
            "Add a \(\.$type) in \(.applicationName)",
            "Add \(\.$type) in \(.applicationName)",
        ], shortTitle: "Daily form", systemImageName: "plus")
        AppShortcut(intent: AskBarakahIntent(), phrases: [
            "Talk to \(.applicationName)", "Open the \(.applicationName) assistant",
        ], shortTitle: "Talk live", systemImageName: "waveform")
        AppShortcut(intent: NextZakatIntent(), phrases: [
            "When is zakat in \(.applicationName)",
            "When is zakat due in \(.applicationName)",
        ], shortTitle: "Zakat date", systemImageName: "moon.stars")
        AppShortcut(intent: OpenPlaceIntent(), phrases: [
            "Open \(\.$place) in \(.applicationName)",
            "Show \(\.$place) in \(.applicationName)",
        ], shortTitle: "Open", systemImageName: "arrow.up.forward.app")
    }
}
