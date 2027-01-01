import SwiftUI

/// What a household lets the Barakah admin see or change, and what was asked for. The server checks it again at every
/// look and every change; these pages only show what it answers. The website does the same (src/console/access.js).
struct ConsoleAccess: Decodable {
    struct Grant: Decodable, Hashable {
        let what, can: String
        let person, until: String?
        var untilWords: String { until.map { "until \(consoleTime($0))" } ?? "until they turn it off" }
        var words: String { can == "edit" ? "View and edit" : can == "view" ? "View only" : "Yearly totals only" }
    }
    struct Ask: Decodable, Hashable {
        let what, can: String
        let person: String?
        let at: String
    }
    let grants: [Grant]
    let asks: [Ask]
}

/// Asking to be let in, and opening what is open.
struct ConsoleAccessSection: View {
    let home: ConsoleHousehold
    let people: [ConsoleHouseholdPage.Person]
    let access: ConsoleAccess
    let changed: () async -> Void
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var asking: Asking?

    private struct Asking { let what, can, name: String; let person: String? }

    var body: some View {
        Section {
            part("family", nil, "Family and Zakat", "The owner chooses.", "house.fill", "#2FB79A")
            ForEach(people) { part("daily", $0.id, "\($0.name)'s Daily", "They choose.", "calendar", "#8C6BB8") }
        } header: { Text("Access").foregroundStyle(Color.soft) } footer: { Quiet {
            Text("Only the household's owner can open Family and Zakat to you, and only each person their own Daily. You can ask; they choose. Every look and change is listed in their Activity.")
        } }
        .reports(run)
        .alert(asking.map { "Ask to \($0.can == "edit" ? "look at and change" : "look at") \($0.name)?" } ?? "", isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } }), presenting: asking) { one in
            Button("Ask") {
                run {
                    var body: [String: Any] = ["household": home.id, "what": one.what, "can": one.can]
                    if let person = one.person { body["person"] = person }
                    try await session.send("access", body)
                    await changed()
                    return "Asked."
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("\($0.what == "family" ? "The owner sees" : "They see") your request in Barakah and choose. Nothing opens until they do.") }
    }

    @ViewBuilder private func part(_ what: String, _ person: String?, _ name: String, _ about: String, _ icon: String, _ color: String) -> some View {
        let grant = access.grants.first { $0.what == what && $0.person == person }
        let ask = access.asks.first { $0.what == what && $0.person == person }
        let lines = grant.map { $0.can != "totals" } ?? false
        HStack(spacing: 12) {
            Badge(icon: icon, color: color, size: 34)
            VStack(alignment: .leading, spacing: 3) {
                Text(name).fontWeight(.semibold)
                if let grant {
                    ConsolePill(words: grant.words, tone: grant.can == "edit" ? .note : .good)
                    Text(grant.untilWords).font(.caption).foregroundStyle(Color.soft)
                } else {
                    Label("Locked. \(about)", systemImage: "lock.fill").labelStyle(.close).font(.caption).foregroundStyle(Color.soft)
                }
                if let ask {
                    Text("You asked to \(ask.can == "edit" ? "look and change" : "look") on \(consoleTime(ask.at)). No answer yet.").font(.caption).foregroundStyle(Color.soft)
                }
            }
            Spacer(minLength: 4)
            if ask == nil, grant?.can != "edit" {
                Menu {
                    if !lines { Button("Ask to look", systemImage: "eye.fill") { asking = Asking(what: what, can: "view", name: name, person: person) } }
                    Button("Ask to change", systemImage: "pencil") { asking = Asking(what: what, can: "edit", name: name, person: person) }
                } label: { Image(systemName: "hand.raised.fill").foregroundStyle(ConsoleLook.gold).frame(width: 44, height: 44).contentShape(.rect) }
                    .accessibilityLabel("Ask about \(name)")
            }
        }
        if lines {
            if what == "family" {
                NavigationLink("Open Family") { ConsoleFamilyPage(home: home, page: "family") }
                NavigationLink("Open Zakat") { ConsoleFamilyPage(home: home, page: "zakat") }
            } else if let person {
                NavigationLink("Open \(name)") { ConsoleDailyPage(home: home, person: person, name: name) }
            }
        }
    }
}

// MARK: One line

/// One line as these pages show and change it, whichever book it is from.
private struct ConsoleLine: Identifiable {
    var id = "", title = "", small = ""
    /// The name as it is kept, which can be empty: `title` then says the category.
    var name = ""
    var amount = 0.0
    var currency = "USD"
    var category = "", wallet = "", note = ""
    var date = Date()
    var income = false
    /// Lines that come from somewhere else, which are changed there.
    var fixed = false
}

private struct ConsoleChoice: Identifiable, Hashable { let id, name: String }

private struct ConsoleLineRow: View {
    let line: ConsoleLine
    let edits: Bool
    let change: () -> Void
    let remove: () -> Void

    var body: some View {
        HStack(spacing: 10) {
            VStack(alignment: .leading, spacing: 2) {
                Text(line.title).fontWeight(.medium)
                Text(line.small).font(.caption).foregroundStyle(Color.soft)
            }
            Spacer(minLength: 4)
            Text(line.amount, format: .currency(code: line.currency)).monospacedDigit().foregroundStyle(line.income ? Color("Good") : Color.primary)
            if edits, !line.fixed {
                Menu {
                    Button("Change", systemImage: "pencil", action: change)
                    Button("Delete", systemImage: "trash", role: .destructive, action: remove)
                } label: { Image(systemName: "ellipsis.circle").imageScale(.large).frame(width: 44, height: 44).contentShape(.rect) }
                    .accessibilityLabel("Actions for \(line.title)")
            }
        }
    }
}

/// Adding or changing one line. The server checks everything again.
private struct ConsoleLineForm: View {
    struct Setup: Identifiable {
        let id = UUID()
        var line: ConsoleLine
        /// Which list it belongs to: usa, a Family list's name, "zakat" or "daily".
        let kind: String
        let categories: [ConsoleChoice]
        var wallets: [ConsoleChoice] = []
        var currencies: [String] = []
        var isNew: Bool { line.id.isEmpty }
    }

    let setup: Setup
    let save: (ConsoleLine) async throws -> Void
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var line: ConsoleLine
    @State private var typed: String
    /// The amount as it was first shown. Left as it is, the kept amount goes back unchanged.
    private let first: String

    init(setup: Setup, save: @escaping (ConsoleLine) async throws -> Void) {
        self.setup = setup
        self.save = save
        var line = setup.line
        if line.category.isEmpty { line.category = setup.categories.first?.id ?? "" }
        if line.wallet.isEmpty { line.wallet = setup.wallets.first?.id ?? "" }
        _line = State(initialValue: line)
        first = setup.isNew ? "" : ConsoleRules.shown(line.amount, line.currency)
        _typed = State(initialValue: first)
    }

    private var daily: Bool { setup.kind == "daily" }
    private var amount: Double? { ConsoleRules.amount(typed, first: first, kept: setup.line.amount) }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if !daily { TextField("Name", text: $line.name) }
                    TextField("Amount", text: $typed).keyboardType(.decimalPad)
                    Picker("Category", selection: $line.category) {
                        // One that is no longer offered stays, rather than becoming another without a word.
                        if !setup.categories.contains(where: { $0.id == line.category }) { Text("Keep as it is").tag(line.category) }
                        ForEach(setup.categories) { Text($0.name).tag($0.id) }
                    }
                    if daily {
                        Picker("Wallet", selection: $line.wallet) { ForEach(setup.wallets) { Text($0.name).tag($0.id) } }
                        DatePicker("Day", selection: $line.date, displayedComponents: .date)
                    }
                    if !setup.currencies.isEmpty { Picker("Currency", selection: $line.currency) { ForEach(setup.currencies, id: \.self) { Text($0).tag($0) } } }
                    if daily || setup.kind == "zakat" { TextField(daily ? "Note" : "Notes", text: $line.note) }
                } footer: { Quiet { Text("The household sees in Activity that you \(setup.isNew ? "added" : "changed") this, without the amount.") } }
                    .listRowBackground(Color("CardFill"))
            }
            .page(setup.isNew ? (daily ? (line.income ? "Add income" : "Add spending") : "Add a line") : "Change this line")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        guard let amount else { return }
                        line.amount = amount
                        run { try await save(line); dismiss(); return nil }
                    }
                    .fontWeight(.semibold).disabled(amount == nil)
                }
            }
            .reports(run)
        }
        .interactiveDismissDisabled(run.busy)
    }
}

// MARK: Family and Zakat

struct ConsoleFamilyPage: View {
    private struct Line: Decodable { let id, label: String; let amount: Double; let category, categoryName: String; let currency, notes: String?; let fromDaily: Bool? }
    private struct Category: Decodable { let id: String; let label, name: String? }
    private struct Lines: Decodable { let kind, type, place, currency: String; let categories: [Category]; let lines: [Line] }
    private struct Read: Decodable {
        struct Now: Decodable { let can: String; let until: String? }
        let access: Now
        let years: [String]
        let year: String
        let updatedAt: String?
        let lists: [Lines]?
        let categories: [Category]?
        let currencies: [String]?
        let lines: [Line]?
    }
    private static let types = ["expense": "expenses", "income": "income", "invest": "investments"]

    let home: ConsoleHousehold
    /// "family" or "zakat"
    let page: String
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var read: Read?
    @State private var year = ""
    @State private var trouble: Error?
    @State private var form: ConsoleLineForm.Setup?
    @State private var removing: (line: ConsoleLine, kind: String)?

    var body: some View {
        Form {
            if let read {
                ConsoleLookNote(can: read.access.can, until: read.access.until)
                Group {
                    if !read.years.isEmpty {
                        Picker("Year", selection: Binding(get: { read.year }, set: { year = $0; Task { await load() } })) { ForEach(read.years, id: \.self) { Text($0).tag($0) } }
                    }
                    let edits = read.access.can == "edit"
                    if page == "zakat" {
                        list("Zakat", "zakat", "USD", read.lines ?? [], read.categories ?? [], read.currencies ?? [], edits)
                    } else {
                        // Only the kinds Family shows: an older website still sends its old fixed costs.
                        ForEach((read.lists ?? []).filter { Self.types[$0.type] != nil }, id: \.kind) { one in
                            if edits || !one.lines.isEmpty { list("\(one.place) \(Self.types[one.type, default: ""])", one.kind, one.currency, one.lines, one.categories, [], edits) }
                        }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .consolePage(page == "zakat" ? "Zakat" : "Family")
        .consoleLoading(ready: read != nil, trouble) { await load() }
        .refreshable { await load() }
        .task { await load() }
        .reports(run)
        .sheet(item: $form) { setup in ConsoleLineForm(setup: setup) { try await send(setup.isNew ? "add" : "change", $0, setup.kind) } }
        .consoleDelete(Binding(get: { removing != nil }, set: { if !$0 { removing = nil } })) {
            guard let removing else { return }
            run { try await send("remove", removing.line, removing.kind); return "Deleted." }
        }
    }

    private func list(_ title: String, _ kind: String, _ currency: String, _ lines: [Line], _ categories: [Category], _ currencies: [String], _ edits: Bool) -> some View {
        let choices = categories.map { ConsoleChoice(id: $0.id, name: $0.label ?? $0.name ?? $0.id) }
        return Section(title) {
            // First, as a year can hold hundreds of lines.
            if edits { Button("Add", systemImage: "plus.circle.fill") { form = .init(line: ConsoleLine(currency: currency), kind: kind, categories: choices, currencies: currencies) } }
            // Those that can be changed here come before the many that Daily fills in.
            ForEach(lines.filter { $0.fromDaily != true } + lines.filter { $0.fromDaily == true }, id: \.id) { one in
                let line = ConsoleLine(id: one.id, title: one.label.isEmpty ? one.categoryName : one.label,
                                       small: [one.categoryName, one.notes ?? "", one.fromDaily == true ? "from Daily" : ""].filter { !$0.isEmpty }.joined(separator: ", "),
                                       name: one.label, amount: one.amount, currency: one.currency ?? currency, category: one.category, note: one.notes ?? "", fixed: one.fromDaily == true)
                ConsoleLineRow(line: line, edits: edits) { form = .init(line: line, kind: kind, categories: choices, currencies: currencies) } remove: { removing = (line, kind) }
            }
            if lines.isEmpty { Text("Nothing here.").foregroundStyle(Color.soft) }
        }
    }

    private func send(_ action: String, _ line: ConsoleLine, _ kind: String) async throws {
        var given: [String: Any] = action == "add" ? [:] : ["id": line.id]
        if action != "remove" {
            given.merge(["label": line.name, "amount": line.amount, "category": line.category]) { $1 }
            if page == "zakat" { given["currency"] = line.currency; given["notes"] = line.note }
        }
        var body: [String: Any] = ["household": home.id, "page": page, "action": action, "year": read?.year ?? "", "line": given]
        if page == "family" { body["kind"] = kind }
        if let at = read?.updatedAt { body["updatedAt"] = at }
        try await session.send("family", body)
        await load()
    }

    private func load() async {
        do {
            read = try await session.get("family", query: ["household": home.id, "page": page, "year": year])
            trouble = nil
        } catch is CancellationError {} catch {
            // Stopped or ended: what was on the screen goes at once.
            if (error as? ConsoleSession.Problem)?.offline != true { read = nil }
            trouble = error
        }
    }
}

// MARK: One person's Daily

struct ConsoleDailyPage: View {
    private struct Read: Decodable {
        struct Now: Decodable { let can: String; let until: String? }
        struct Sum: Decodable { let currency: String; let income, expenses: Double }
        struct Wallet: Decodable { let id, name, currency: String; let balance: Double; let archived: Bool? }
        struct Category: Decodable { let id, name, type: String }
        struct Entry: Decodable { let id, type, title: String; let note: String?; let amount: Double; let currency: String; let wallet, walletName, category: String?; let date: String }
        let access: Now
        let updatedAt: String?
        let months: [String]
        let month: String
        let sums: [Sum]
        let wallets: [Wallet]
        let categories: [Category]
        let entries: [Entry]
    }

    let home: ConsoleHousehold
    let person, name: String
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var read: Read?
    @State private var month = ""
    @State private var trouble: Error?
    @State private var form: ConsoleLineForm.Setup?
    @State private var removing: ConsoleLine?

    /// The server's days, "2026-12-30", read and written in the phone's own calendar day.
    private static let days: DateFormatter = {
        let days = DateFormatter()
        days.calendar = Calendar(identifier: .gregorian)
        days.locale = Locale(identifier: "en_US_POSIX")
        days.dateFormat = "yyyy-MM-dd"
        return days
    }()

    private static func name(_ month: String) -> String { days.date(from: "\(month)-15")?.formatted(.dateTime.month(.wide).year()) ?? month }

    var body: some View {
        Form {
            if let read {
                ConsoleLookNote(can: read.access.can, until: read.access.until)
                Group {
                    if !read.months.isEmpty {
                        Picker("Month", selection: Binding(get: { read.month }, set: { month = $0; Task { await load() } })) {
                            ForEach(read.months, id: \.self) { one in Text(Self.name(one)).tag(one) }
                        }
                    }
                    Section("Wallets") {
                        ForEach(read.wallets.filter { $0.archived != true }, id: \.id) { ConsoleFact($0.name, $0.balance.formatted(.currency(code: $0.currency))) }
                    }
                    Section(Self.name(read.month)) {
                        ForEach(read.sums, id: \.currency) { sum in
                            ConsoleFact("Income", sum.income.formatted(.currency(code: sum.currency)))
                            ConsoleFact("Spending", sum.expenses.formatted(.currency(code: sum.currency)))
                        }
                        if read.sums.isEmpty { Text("Nothing here.").foregroundStyle(Color.soft) }
                    }
                    Section("Transactions") {
                        let edits = read.access.can == "edit"
                        if edits {
                            Button("Add spending", systemImage: "minus.circle.fill") { form = setup(ConsoleLine(), read) }
                            Button("Add income", systemImage: "plus.circle.fill") { form = setup(ConsoleLine(income: true), read) }
                        }
                        ForEach(read.entries, id: \.id) { one in
                            let line = line(one)
                            ConsoleLineRow(line: line, edits: edits) { form = setup(line, read) } remove: { removing = line }
                        }
                        if read.entries.isEmpty { Text("Nothing here.").foregroundStyle(Color.soft) }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .consolePage(name)
        .consoleLoading(ready: read != nil, trouble) { await load() }
        .refreshable { await load() }
        .task { await load() }
        .reports(run)
        .sheet(item: $form) { setup in ConsoleLineForm(setup: setup) { try await send(setup.isNew ? "add" : "change", $0) } }
        .consoleDelete(Binding(get: { removing != nil }, set: { if !$0 { removing = nil } })) {
            guard let removing else { return }
            run { try await send("remove", removing); return "Deleted." }
        }
    }

    private func line(_ one: Read.Entry) -> ConsoleLine {
        let day = Self.days.date(from: one.date) ?? .now, note = one.note ?? ""
        return ConsoleLine(id: one.id, title: one.title,
                           small: [day.formatted(date: .abbreviated, time: .omitted), one.walletName ?? "", note == one.title ? "" : note].filter { !$0.isEmpty }.joined(separator: ", "),
                           amount: one.amount, currency: one.currency, category: one.category ?? "", wallet: one.wallet ?? "", note: note, date: day,
                           income: one.type == "income", fixed: one.type != "income" && one.type != "expense")
    }

    private func setup(_ line: ConsoleLine, _ read: Read) -> ConsoleLineForm.Setup {
        .init(line: line, kind: "daily",
              categories: read.categories.filter { $0.type == (line.income ? "income" : "expense") }.map { ConsoleChoice(id: $0.id, name: $0.name) },
              wallets: read.wallets.filter { $0.archived != true || $0.id == line.wallet }.map { ConsoleChoice(id: $0.id, name: "\($0.name) (\($0.currency))") })
    }

    private func send(_ action: String, _ line: ConsoleLine) async throws {
        var given: [String: Any] = action == "add" ? [:] : ["id": line.id]
        if action != "remove" {
            given.merge(["type": line.income ? "income" : "expense", "amount": line.amount, "wallet": line.wallet, "category": line.category, "note": line.note, "date": Self.days.string(from: line.date)]) { $1 }
        }
        var body: [String: Any] = ["household": home.id, "person": person, "action": action, "line": given, "today": Self.days.string(from: .now)]
        if let at = read?.updatedAt { body["updatedAt"] = at }
        try await session.send("daily", body)
        await load()
    }

    private func load() async {
        do {
            read = try await session.get("daily", query: ["household": home.id, "person": person, "month": month, "today": Self.days.string(from: .now)])
            trouble = nil
        } catch is CancellationError {} catch {
            if (error as? ConsoleSession.Problem)?.offline != true { read = nil }
            trouble = error
        }
    }
}

// MARK: Small shared parts

/// What was allowed, and until when, at the top of every page that is open for a while.
private struct ConsoleLookNote: View {
    let can: String
    let until: String?

    var body: some View {
        Section {
            Label {
                Text("\(can == "edit" ? "View and edit" : "View only"), \(until.map { "until \(consoleTime($0))" } ?? "until they turn it off"). \(can == "edit" ? "Every change is marked as yours." : "You cannot change anything.")").font(.footnote)
            } icon: { Image(systemName: can == "edit" ? "pencil" : "eye.fill").foregroundStyle(ConsoleLook.gold) }
        }
        .listRowBackground(ConsoleLook.gold.opacity(0.14))
    }
}

private extension View {
    func consoleDelete(_ shown: Binding<Bool>, _ yes: @escaping () -> Void) -> some View {
        alert("Delete this line?", isPresented: shown) {
            Button("Delete", role: .destructive, action: yes)
            Button("Cancel", role: .cancel) {}
        } message: { Text("It goes from the household's books. They see in Activity that you deleted a line.") }
    }
}
