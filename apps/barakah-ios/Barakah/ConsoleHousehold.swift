import SwiftUI

/// One household: its facts, its people, and what the Barakah admin may do. Never its money, unless its
/// owner, or a person for their own Daily, allows it.
struct ConsoleHouseholdPage: View {
    struct Person: Decodable, Identifiable { let id, name, role, status: String; let authenticator: Bool }
    struct Year: Decodable, Identifiable { let year: String; let income, expenses, investments, left: Double; var id: String { year } }
    struct Money: Decodable { let until: String?; let years: [Year] }

    /// Something that changes the household, said in full before it happens.
    private struct Ask {
        let title, message, button, action, done: String
        var member: String?
        var serious = false
    }

    let changed: () async -> Void
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var home: ConsoleHousehold
    @State private var people: [Person]?
    @State private var money: Money?
    @State private var access: ConsoleAccess?
    @State private var apart = false
    @State private var trouble: Error?
    @State private var asking: Ask?
    @State private var handing = false

    init(home: ConsoleHousehold, changed: @escaping () async -> Void) {
        self.changed = changed
        _home = State(initialValue: home)
    }

    var body: some View {
        Form {
            if let people {
                Group {
                    facts
                    totals
                    if let access { ConsoleAccessSection(home: home, people: people, access: access) { await load() } }
                    Section("People") { ForEach(people) { row($0) } }
                    Section {
                        NavigationLink { ConsoleAllowancePage(home: home) } label: {
                            ConsoleRow(icon: "slider.horizontal.3", color: "#8C6BB8", title: "Features and limits", about: apart ? "Set apart from the defaults" : "Follows the defaults for every household")
                        }
                    } header: { Text("What this household has").foregroundStyle(Color.soft) }
                    controls(people)
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .consolePage(home.name)
        .consoleLoading(ready: people != nil, trouble) { await load() }
        .refreshable { await load() }
        // Again on the way back from its features page.
        .onAppear { Task { await load() } }
        .reports(run)
        .alert(asking?.title ?? "", isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } }), presenting: asking) { ask in
            Button(ask.button, role: ask.serious ? .destructive : nil) { act(ask.action, ask.member, done: ask.done) }
            Button("Cancel", role: .cancel) {}
        } message: { Text($0.message) }
        .sheet(isPresented: $handing) {
            NavigationStack {
                HandoverForm(home: home, people: (people ?? []).filter { $0.role != "owner" }) {
                    handing = false
                    run.notice = "Arranged. Everyone in the household is told."
                    Task { await load(); await changed() }
                }
            }
            .environmentObject(session)
        }
    }

    private var facts: some View {
        Section {
            ConsoleFact("Status", home.paused ? "Paused" : "Active", bad: home.paused)
            ConsoleFact("Owner", home.owner.name.isEmpty ? "None" : home.owner.name, bad: home.owner.name.isEmpty)
            ConsoleFact("Started", serverDate(home.createdAt)?.formatted(date: .abbreviated, time: .omitted) ?? "")
            ConsoleFact("Last used", ConsoleRules.ago(serverDate(home.lastUsedAt)))
            ConsoleFact("Sign-ins this week", "\(home.signInsLast7)")
            ConsoleFact("Failed sign-ins, 14 days", "\(home.failedSignInsLast14)", bad: home.failedSignInsLast14 > 0)
            ConsoleFact("Recovery key", home.recoveryKey ? "Made" : "Not made", bad: !home.recoveryKey)
            ConsoleFact("Stored", AppOwnerRules.bytes(home.storageBytes))
            if let due = home.handover?.due { ConsoleFact("Handover", consoleTime(due), bad: true) }
        }
    }

    private var totals: some View {
        Section {
            if let money {
                ForEach(money.years) { year in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(year.year).fontWeight(.semibold)
                        Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 4) {
                            // Two equal halves, so every year's columns line up with the next year's.
                            GridRow { amount("Income", year.income); amount("Expenses", year.expenses) }
                            GridRow { amount("Investments", year.investments); amount("Left", year.left) }
                        }
                    }
                }
                if money.years.isEmpty { Text("No years yet.").foregroundStyle(Color.soft) }
            } else {
                Label { Text("Locked").foregroundStyle(Color.soft) } icon: { Image(systemName: "lock.fill").foregroundStyle(ConsoleLook.gold) }
            }
        } header: { Text("Money").foregroundStyle(Color.soft) } footer: { Quiet {
            Text(money.map { "The owner allowed this until \($0.until.map(consoleTime) ?? "they turn it off"). Yearly totals. Every look is logged and shown to the household." }
                ?? "Only the household's owner can let you see it. You can ask under Access.")
        } }
    }

    private func controls(_ people: [Person]) -> some View {
        Section {
            if home.paused {
                Button("Resume the household") { act("resume", done: "Resumed.") }
            } else {
                Button("Pause the household") {
                    asking = Ask(title: "Pause \(home.name)?", message: "Nobody in it can use Barakah until you resume it. Nothing is deleted.", button: "Pause", action: "pause", done: "Paused.", serious: true)
                }
                .foregroundStyle(ConsoleLook.coral)
            }
            Button("Sign everyone out") {
                asking = Ask(title: "Sign everyone in \(home.name) out?", message: "They can sign in again straight away.", button: "Sign out", action: "sign-out", done: "Signed out.")
            }
            if home.handover != nil {
                Button("Stop the handover") { act("stop-handover", done: "Handover stopped.") }
            } else if people.contains(where: { $0.role != "owner" }) {
                Button("Hand the household over") { handing = true }
            }
        } header: { Text("Controls").foregroundStyle(Color.soft) } footer: { Quiet { Text("Everything you do here is logged, and the household sees it in Activity.") } }
    }

    private func row(_ person: Person) -> some View {
        let paused = person.status == "paused"
        return HStack(spacing: 12) {
            Badge(icon: GoodToKnow.role(person.role).symbol,
                  color: GoodToKnow.role(person.role).color, size: 34)
            VStack(alignment: .leading, spacing: 3) {
                Text(person.name).fontWeight(.semibold)
                Text("\(person.role.capitalized), \(person.authenticator ? "authenticator on" : "no authenticator")").font(.caption).foregroundStyle(Color.soft)
                if paused { ConsolePill(words: "Paused", tone: .stop) }
            }
            Spacer()
            Menu {
                if paused {
                    Button("Resume", systemImage: "play.fill") { act("resume-member", person.id, done: "Resumed.") }
                } else {
                    Button("Pause", systemImage: "pause.fill") {
                        asking = Ask(title: "Pause \(person.name)?", message: "They are signed out and cannot sign in until you resume them.", button: "Pause", action: "pause-member", done: "Paused.", member: person.id, serious: true)
                    }
                }
                Button("Sign out everywhere", systemImage: "rectangle.portrait.and.arrow.right") {
                    asking = Ask(title: "Sign \(person.name) out?", message: "They can sign in again straight away.", button: "Sign out", action: "sign-out", done: "Signed out.", member: person.id)
                }
                Button("Ask for a new authenticator", systemImage: "key.fill") {
                    asking = Ask(title: "Ask \(person.name) for a new authenticator?",
                                 message: "Their authenticator and passkeys stop working and they are signed out. They set up a new one when they next sign in.", button: "Ask for it", action: "require-setup", done: "Asked for.", member: person.id, serious: true)
                }
            } label: { Image(systemName: "ellipsis.circle").imageScale(.large).frame(width: 44, height: 44).contentShape(.rect) }
                .accessibilityLabel("Actions for \(person.name)")
        }
    }

    private func amount(_ label: String, _ value: Double) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(label).font(.caption).foregroundStyle(Color.soft)
            Text(value, format: .currency(code: "USD")).font(.subheadline.weight(.medium)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.7)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }

    private func act(_ action: String, _ member: String? = nil, done: String) {
        run {
            var body: [String: Any] = ["action": action, "id": home.id]
            if let member { body["memberId"] = member }
            try await session.send("household", body)
            await load()
            await changed()
            return done
        }
    }

    private func load() async {
        struct Read: Decodable { let people: [Person]; let own: ConsoleOwn }
        do {
            async let all: ConsoleHousehold.All = session.get("households")
            async let one: Read = session.get("household", query: ["id": home.id])
            async let open: ConsoleAccess = session.get("access", query: ["household": home.id])
            let (list, read) = try await (all, one)
            // A website older than this app has no access page; the rest of this one still opens.
            access = try? await open
            if let fresh = list.households.first(where: { $0.id == home.id }) { home = fresh }
            // Asked for only while it is allowed: every look is logged. The server checks again each time.
            money = home.grant == nil ? nil : try? await session.get("money", query: ["household": home.id])
            (people, apart, trouble) = (read.people, !read.own.isEmpty, nil)
        } catch is CancellationError {} catch { trouble = error }
    }
}

// MARK: Handing the household to someone else in it

private struct HandoverForm: View {
    let home: ConsoleHousehold
    let people: [ConsoleHouseholdPage.Person]
    let done: () -> Void
    @EnvironmentObject private var session: ConsoleSession
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var to = ""
    @State private var typed = ""

    var body: some View {
        Form {
            Group {
                Section {
                    Picker("New owner", selection: $to) {
                        Text("Choose").tag("")
                        ForEach(people) { Text("\($0.name) (\($0.role))").tag($0.id) }
                    }
                } footer: { Quiet {
                    Text("\(name.isEmpty ? "They become" : "\(name) becomes") the owner in 7 days. The owner and everyone in the household are told, and the owner can stop it.")
                } }
                Section {
                    TextField("Household name", text: $typed).autocorrectionDisabled().textInputAutocapitalization(.never)
                } header: { Text("Type \(home.name) to confirm").textCase(nil).foregroundStyle(Color.soft) }
                Section {
                    Button("Arrange the handover") {
                        run {
                            try await session.send("household", ["id": home.id, "action": "handover", "toMemberId": to, "confirm": true])
                            done()
                            return nil
                        }
                    }
                    .fontWeight(.semibold).disabled(name.isEmpty || !ConsoleRules.typed(typed, matches: home.name))
                }
            }
            .listRowBackground(Color("CardFill"))
        }
        .page("Hand over")
        .bar(AppOwnerLook.night)
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        .reports(run)
    }

    private var name: String { people.first { $0.id == to }?.name ?? "" }
}
