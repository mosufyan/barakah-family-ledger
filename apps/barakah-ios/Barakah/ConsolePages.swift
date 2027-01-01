import SwiftUI

// MARK: Overview: how the app is used. Counts only, never a household's money or words.

struct ConsoleOverviewPage: View {
    @EnvironmentObject private var session: ConsoleSession
    @State private var metrics: ConsoleMetrics?
    @State private var trouble: Error?

    var body: some View {
        List {
            if let m = metrics {
                Section {
                    ConsoleTiles(tiles: [
                        .init(m.people.activeLast7, "person active this week", "people active this week", "figure.walk", "#2F8F83"),
                        .init(m.signIns.last7, "sign-in this week", "sign-ins this week", "key.fill", "#4A7FB5"),
                        .init(m.assistant.last30, "assistant change this month", "assistant changes this month", "sparkles", "#8C6BB8"),
                        .init(m.signIns.failedLast7, "failed sign-in this week", "failed sign-ins this week", "exclamationmark.shield.fill", "#C2553C"),
                    ])
                }
                Group {
                    Section("People") {
                        PeopleBar(people: m.people)
                        ConsoleFact("New this month", m.people.newLast30.formatted())
                        ConsoleFact("Active this month", m.people.activeLast30.formatted())
                        ConsoleFact("With an authenticator", "\(m.people.withAuthenticator) (\(ConsoleRules.share(m.people.withAuthenticator, of: m.people.total)))")
                    }
                    Section("Sign-ins") {
                        ConsoleFact("Today", m.signIns.today.formatted())
                        ConsoleFact("This month", m.signIns.last30.formatted())
                        ConsoleFact("Failed today", m.signIns.failedToday.formatted(), bad: m.signIns.failedToday > 0)
                    }
                    Section {
                        ForEach(ConsoleRules.useFacts(m.assistant), id: \.0) { ConsoleFact($0.0, $0.1.formatted()) }
                    } header: { Text("Assistant").foregroundStyle(Color.soft) } footer: { Quiet { Text("Changes people confirmed, and what was asked in the last day.") } }
                    Section("Households and more") {
                        ConsoleFact("Households", m.households.total.formatted())
                        ConsoleFact("Paused", m.households.paused.formatted(), bad: m.households.paused > 0)
                        ConsoleFact("New this month", m.households.newLast30.formatted())
                        ConsoleFact("People using Daily", m.daily.people.formatted())
                        ConsoleFact("Daily this week", m.daily.activeLast7.formatted())
                        ConsoleFact("Receipts kept", m.daily.receipts.formatted())
                        ConsoleFact("Devices with alerts", m.other.alertDevices.formatted())
                        ConsoleFact("Open shared files", m.other.openShares.formatted())
                        ConsoleFact("Invites waiting", m.other.openInvites.formatted())
                        ConsoleFact("Requests waiting", m.other.pendingRequests.formatted())
                    }
                    Section {
                        ForEach(m.byHousehold) { home in
                            DisclosureGroup {
                                ConsoleFact("People", home.members.formatted())
                                ConsoleFact("Sign-ins this week", home.signInsLast7.formatted())
                                ConsoleFact("Using Daily", home.dailyPeople.formatted())
                                ConsoleFact("Assistant changes this month", home.assistantLast30.formatted())
                                ConsoleFact("Failed sign-ins this week", home.failedLast7.formatted(), bad: home.failedLast7 > 0)
                            } label: {
                                HStack {
                                    ConsoleRow(icon: "house.fill", color: home.paused ? AppOwnerLook.coral : "#2F8F83", title: home.name.isEmpty ? "Household" : home.name,
                                               about: "Last used: \(ConsoleRules.ago(serverDate(home.lastSeen)))")
                                    Spacer(minLength: 4)
                                    if home.paused { ConsolePill(words: "Paused", tone: .stop) }
                                }
                            }
                        }
                        if m.byHousehold.isEmpty { Text("No households yet.").foregroundStyle(Color.soft) }
                    } header: { Text("Each household").foregroundStyle(Color.soft) } footer: { Quiet {
                        Text("Counts only. No household's money, transactions or words are ever shown here.")
                    } }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .consolePage("Overview")
        .consoleLoading(ready: metrics != nil, trouble) { await load() }
        .refreshable { await load() }
        .task { await load() }
    }

    /// Owners, editors, contributors and viewers as parts of one bar, each named with its number.
    private struct PeopleBar: View {
        let people: ConsoleMetrics.People

        var body: some View {
            let parts = [("Owners", people.owners, "#2F8F83"), ("Editors", people.editors, "#4A7FB5"), ("Contributors", people.contributors ?? 0, "#7A5BB5"), ("Viewers", people.viewers, "#C27A2C")]
            VStack(alignment: .leading, spacing: 10) {
                if people.total > 0 {
                    GeometryReader { box in
                        let shown = parts.filter { $0.1 > 0 }
                        let room = box.size.width - CGFloat(max(0, shown.count - 1)) * 2
                        HStack(spacing: 2) {
                            ForEach(shown, id: \.0) { part in
                                Rectangle().fill(Color(hex: part.2)).frame(width: room * CGFloat(part.1) / CGFloat(shown.reduce(0) { $0 + $1.1 }))
                            }
                        }
                    }
                    .frame(height: 12).clipShape(.capsule).accessibilityHidden(true)
                }
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 14) { keys(parts) }
                    VStack(alignment: .leading, spacing: 6) { keys(parts) }
                }
            }
            .padding(.vertical, 4)
        }

        private func keys(_ parts: [(String, Int, String)]) -> some View {
            ForEach(parts, id: \.0) { part in
                HStack(spacing: 6) {
                    Circle().fill(Color(hex: part.2)).frame(width: 9, height: 9).accessibilityHidden(true)
                    Text("\(part.0) \(part.1)").font(.footnote).monospacedDigit()
                }
                .accessibilityElement(children: .combine)
            }
        }
    }

    private func load() async {
        struct Read: Decodable { let metrics: ConsoleMetrics }
        do {
            let read: Read = try await session.get("health")
            (metrics, trouble) = (read.metrics, nil)
        } catch is CancellationError {} catch { trouble = error }
    }
}

// MARK: Health: how the server is doing, for every household

struct ConsoleHealthPage: View {
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var health: ConsoleHealth?
    @State private var trouble: Error?
    @State private var asking = false
    /// What the test alert came to. It stays until the next one: it says where to look.
    @State private var said = ""

    var body: some View {
        List {
            if let h = health {
                let problems = h.recent5xx + h.recentDbDown
                Section {
                    ConsoleRow(icon: problems == 0 ? "checkmark.seal.fill" : "exclamationmark.triangle.fill", color: problems == 0 ? "#1F8F78" : "#C2553C",
                               title: problems == 0 ? "All well" : plural(problems, "problem") + " in 24 hours",
                               about: problems == 0 ? "No errors and no database problems in 24 hours." : "Look at the details below.")
                    ConsoleFact("Last time it was well", consoleTime(h.lastHealthOk))
                    ConsoleFact("Last problem", consoleTime(h.lastHealthFail))
                    ConsoleFact("Last outside check", consoleTime(h.lastUptimeProbe))
                    ConsoleFact("Errors in 24 hours", h.recent5xx.formatted(), bad: h.recent5xx > 0)
                    ConsoleFact("Database problems in 24 hours", h.recentDbDown.formatted(), bad: h.recentDbDown > 0)
                } header: { Text("Server").foregroundStyle(Color.soft) }
                .listRowBackground(Color("CardFill"))
                Section {
                    ConsoleFact("Error tracking", h.sentryConfigured ? "Set up" : "Not set up", bad: !h.sentryConfigured)
                    ConsoleFact("Slack", h.slackConfigured ? "Set up" : "Not set up")
                    ConsoleFact("Last test alert", consoleTime(h.lastAlertSmoke))
                    Button("Send a test alert") { asking = true }.fontWeight(.semibold)
                } header: { Text("Alerts").foregroundStyle(Color.soft) } footer: { Quiet { Text(said.isEmpty ? "Where problems are reported." : said) } }
                .listRowBackground(Color("CardFill"))
                Section {
                    ForEach(Array(h.securityEvents.enumerated()), id: \.offset) { _, event in
                        let bad = event.kind.hasSuffix("failed")
                        ConsoleRow(icon: bad ? "exclamationmark.shield.fill" : "checkmark.shield.fill", color: bad ? "#C2553C" : "#4A7FB5", title: ConsoleRules.event(event.kind),
                                   about: [event.householdName ?? "", consoleTime(event.createdAt)].filter { !$0.isEmpty }.joined(separator: ", "))
                    }
                    if h.securityEvents.isEmpty { Text("Nothing in the last 24 hours.").foregroundStyle(Color.soft) }
                } header: { Text("Security events").foregroundStyle(Color.soft) } footer: { Quiet { Text("Every household, last 24 hours.") } }
                .listRowBackground(Color("CardFill"))
            }
        }
        .consolePage("Health")
        .consoleLoading(ready: health != nil, trouble) { await load() }
        .refreshable { await load() }
        .task { await load() }
        .reports(run)
        .alert("Send a test alert?", isPresented: $asking) {
            Button("Send it") {
                run {
                    struct Said: Decodable { let message: String? }
                    let answer: Said = try session.read(try await session.send("health"))
                    said = answer.message ?? ""
                    await load()
                    return "Test alert sent."
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("It goes to error tracking and Slack, where they are set up.") }
    }

    private func load() async {
        struct Read: Decodable { let health: ConsoleHealth }
        do {
            let read: Read = try await session.get("health")
            (health, trouble) = (read.health, nil)
        } catch is CancellationError {} catch { trouble = error }
    }
}

// MARK: Log

struct ConsoleLogPage: View {
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var lines: [ConsoleLogLine]?
    @State private var more = false
    @State private var trouble: Error?
    private struct Read: Decodable { let log: [ConsoleLogLine] }

    var body: some View {
        List {
            if let lines {
                Section {
                    ForEach(lines) { line in
                        let look = Self.look(line.action)
                        ConsoleRow(icon: look.0, color: look.1, title: ConsoleRules.action(line.action),
                                   about: [line.householdName, consoleTime(line.at)].filter { !$0.isEmpty }.joined(separator: ", "))
                    }
                    if lines.isEmpty { Text("Nothing yet.").foregroundStyle(Color.soft) }
                    if more { Button("Older") { older() }.fontWeight(.semibold) }
                } header: { Text("Newest first").foregroundStyle(Color.soft) } footer: { Quiet { Text("Everything done from this console. It can be added to, never changed.") } }
                .listRowBackground(Color("CardFill"))
            }
        }
        .consolePage("Log")
        .consoleLoading(ready: lines != nil, trouble) { await load() }
        .refreshable { await load() }
        .task { await load() }
        .reports(run)
    }

    private static func look(_ action: String) -> (String, String) {
        if action.contains("failed") || action.contains("refused") { return ("exclamationmark.shield.fill", "#C2553C") }
        if action.hasPrefix("pause") { return ("pause.fill", "#C27A2C") }
        if action.hasPrefix("resume") { return ("play.fill", "#1F8F78") }
        if action.hasPrefix("handover") || action == "stop-handover" { return ("arrow.left.arrow.right", "#C0577E") }
        if action.hasPrefix("start") || action.hasPrefix("request") { return ("paperplane.fill", "#2F8F83") }
        if action == "money_viewed" { return ("eye.fill", "#A97418") }
        if action.contains("assistant") || action == "allowance" || action == "console_asked" || action == "features" || action == "household-defaults" { return ("sparkles", "#8C6BB8") }
        if action.contains("sign") || action.contains("authenticator") || action == "require-setup" { return ("key.fill", "#4A7FB5") }
        return ("building.columns.fill", "#3D7A9A")
    }

    private func older() {
        guard let last = lines?.last else { return }
        run {
            let read: Read = try await session.get("log", query: ["before": last.at])
            let had = Set((lines ?? []).map(\.id))
            lines = (lines ?? []) + read.log.filter { !had.contains($0.id) }
            more = read.log.count >= 100
            return nil
        }
    }

    private func load() async {
        do {
            let read: Read = try await session.get("log")
            (lines, more, trouble) = (read.log, read.log.count >= 100, nil)
        } catch is CancellationError {} catch { trouble = error }
    }
}

// MARK: Ask

struct ConsoleAskPage: View {
    @EnvironmentObject private var session: ConsoleSession
    @State private var question = ""
    @State private var answers: [(id: Int, question: String, answer: String)] = []
    @State private var thinking = false
    @State private var problem = ""
    @FocusState private var writing: Bool
    private static let ideas = ["Which households have no recovery key?", "Who has not signed in for a month?", "Were there failed sign-ins this week?"]

    var body: some View {
        Form {
            Group {
                Section {
                    TextField("Your question", text: $question, axis: .vertical).lineLimit(2...6).focused($writing)
                        .onChange(of: question) { _, now in if now.count > ConsoleRules.questionLength { question = String(now.prefix(ConsoleRules.questionLength)) } }
                    Button(action: ask) {
                        HStack(spacing: 8) {
                            if thinking { ProgressView() }
                            Text(thinking ? "Thinking" : "Ask").fontWeight(.semibold)
                        }
                        .frame(maxWidth: .infinity)
                    }
                    .disabled(thinking || words.isEmpty)
                } footer: { Quiet {
                    if problem.isEmpty { Text("It reads the same facts you see here, and the totals a household let you see. It cannot change anything.") }
                    else { Text(problem).foregroundStyle(ConsoleLook.coral) }
                } }
                if answers.isEmpty {
                    Section("For example") {
                        ForEach(Self.ideas, id: \.self) { idea in Button(idea) { question = idea; writing = false } }
                    }
                }
                ForEach(answers.reversed(), id: \.id) { said in
                    Section {
                        Label { Text(said.question).fontWeight(.semibold) } icon: { Image(systemName: "questionmark.bubble.fill").foregroundStyle(Color(hex: "#6B5CF0")) }
                        Text(said.answer).textSelection(.enabled)
                    }
                }
            }
            .listRowBackground(Color("CardFill"))
        }
        .scrollDismissesKeyboard(.interactively)
        .consolePage("Ask")
    }

    private var words: String { question.trimmingCharacters(in: .whitespacesAndNewlines) }

    private func ask() {
        let asked = words
        guard !asked.isEmpty, !thinking else { return }
        writing = false
        problem = ""
        thinking = true
        Task {
            defer { thinking = false }
            struct Read: Decodable { let answer: String }
            do {
                // A first service that is slow hands over to the backup, so this can take a while.
                let read: Read = try session.read(try await session.send("ask", ["question": asked], timeout: 60))
                answers.append((answers.count, asked, read.answer))
                question = ""
                AccessibilityNotification.Announcement(read.answer).post()
            } catch is CancellationError {} catch { problem = error.localizedDescription }
        }
    }
}
