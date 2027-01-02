import SwiftUI

/// One conversation between a member and the owner, from either side.
struct ChatView: View {
    struct Line: Decodable, Identifiable { let id: Int; let sender: String; let body: String; let createdAt: String }
    private struct Poll: Decodable {
        struct Session: Decodable { let status: String }
        let status: String?
        let session: Session?
        let messages: [Line]
    }

    let sessionId: String
    let title: String
    let asOwner: Bool
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var lines: [Line] = []
    @State private var open = true
    @State private var typed = ""
    @State private var deleting = false

    private var mine: String { asOwner ? "owner" : "member" }

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                ForEach(lines) { line in
                    let own = line.sender == mine
                    VStack(alignment: own ? .trailing : .leading, spacing: 3) {
                        Text(line.body).textSelection(.enabled)
                            .foregroundStyle(own ? Color("CardFill") : .primary)
                            .padding(.horizontal, 16).padding(.vertical, 11)
                            .background(own ? Color.brand : Color("CardFill"), in: .rect(cornerRadius: 22, style: .continuous))
                        if let at = serverDate(line.createdAt) { Text(at.formatted(date: .omitted, time: .shortened)).font(.caption).foregroundStyle(Color.soft).padding(.horizontal, 6) }
                    }
                    .frame(maxWidth: .infinity, alignment: own ? .trailing : .leading)
                    .padding(own ? .leading : .trailing, 52)
                    .accessibilityElement(children: .combine)
                }
                if !open { Text("This chat is closed.").font(.footnote).foregroundStyle(Color.soft).padding() }
            }
            .padding()
            .animation(Motion.or(.snappy), value: lines.count)
        }
        .defaultScrollAnchor(.bottom)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            if open {
                HStack(alignment: .bottom, spacing: 6) {
                    TextField("Message", text: $typed, axis: .vertical).lineLimit(1...5).padding(.leading, 14).padding(.vertical, 11)
                    Button(action: send) {
                        Image(systemName: "arrow.up").fontWeight(.semibold).fixedShape().foregroundStyle(Color("CardFill")).frame(width: 44, height: 44).background(Color.brand, in: .circle)
                    }
                    .buttonStyle(Pressed()).accessibilityLabel("Send")
                    .disabled(typed.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                .padding(5)
                .background(.regularMaterial, in: .rect(cornerRadius: 27, style: .continuous))
                .padding(.horizontal).padding(.bottom, 10)
            }
        }
        .page(title)
        .toolbar {
            if asOwner {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu("Options", systemImage: "ellipsis") {
                        if open { Button("Close chat", systemImage: "checkmark") { act("close") } }
                        Button("Delete chat", systemImage: "trash", role: .destructive) { deleting = true }
                    }
                }
            }
        }
        .reports(run)
        .alert("Delete this chat?", isPresented: $deleting) {
            Button("Delete", role: .destructive) { act("delete") }
            Button("Cancel", role: .cancel) {}
        } message: { Text("It is deleted for both of you and cannot come back.") }
        .task {
            while !Task.isCancelled {
                await poll()
                if !open { return }
                try? await Task.sleep(for: .seconds(4))
            }
        }
    }

    private func poll() async {
        let path = asOwner ? "api/owner/assistant/sessions" : "api/assistant/live/session"
        guard let data = try? await Server.call(path, query: ["sessionId": sessionId, "afterId": String(lines.last?.id ?? 0)]),
              let news = try? JSONDecoder().decode(Poll.self, from: data) else { return }
        let known = Set(lines.map(\.id))
        lines += news.messages.filter { !known.contains($0.id) }
        open = (news.status ?? news.session?.status) == "open"
    }

    private func send() {
        let words = typed.trimmingCharacters(in: .whitespacesAndNewlines)
        run {
            let _: Server.Done = try await Server.post(asOwner ? "api/owner/assistant/reply" : "api/assistant/live/session", ["sessionId": sessionId, "message": words])
            typed = ""
            await poll()
            return nil
        }
    }

    private func act(_ what: String) {
        run {
            let _: Server.Done = try await Server.post("api/owner/assistant/\(what)", ["sessionId": sessionId])
            if what == "delete" { dismiss() } else { open = false }
            return nil
        }
    }
}

/// Family members who asked for the owner.
struct ChatsView: View {
    private struct Chat: Decodable, Identifiable {
        let id, memberName, memberEmail, status, preview, lastSender, updatedAt: String
        var shown: String { memberName.isEmpty ? memberEmail : memberName }
    }
    private struct Chats: Decodable { let sessions: [Chat] }
    @State private var chats: [Chat]?
    @State private var failed = false

    var body: some View {
        List(chats ?? []) { chat in
            NavigationLink { ChatView(sessionId: chat.id, title: chat.shown, asOwner: true) } label: {
                HStack(spacing: 14) {
                    Face(photo: nil, name: chat.shown).frame(width: 46, height: 46)
                    VStack(alignment: .leading, spacing: 3) {
                        Line {
                            Text(chat.shown).font(.headline)
                            Gap()
                            if let at = serverDate(chat.updatedAt) { Text(at.formatted(.relative(presentation: .named))).font(.footnote).foregroundStyle(Color.soft) }
                        }
                        Text(chat.preview).lineLimit(2).foregroundStyle(Color.soft)
                        if chat.status != "open" { Text("Closed").font(.footnote).foregroundStyle(Color.soft) } else if chat.lastSender == "member" { Text("Waiting for you").font(.footnote.weight(.semibold)).foregroundStyle(Color.brand) }
                    }
                }
            }
            .listRowBackground(Color("CardFill"))
        }
        .overlay {
            if failed, chats == nil { Unreachable { await load() } } else if chats == nil { ProgressView() } else if chats?.isEmpty == true {
                EmptyState("No chats", systemImage: "bubble.left.and.bubble.right", description: Text("When someone asks the assistant for you, their chat appears here."))
            }
        }
        .page("Chats with you")
        .refreshable { await load() }
        .task {
            while !Task.isCancelled {
                await load()
                try? await Task.sleep(for: .seconds(10))
            }
        }
    }

    private func load() async {
        do { chats = try JSONDecoder().decode(Chats.self, from: try await Server.call("api/owner/assistant/sessions")).sessions; failed = false } catch { failed = true }
    }
}

/// Wrong passwords and authenticator codes on this household's accounts. How the whole app is doing is the Barakah admin's.
struct SignInsView: View {
    private struct Events: Decodable {
        struct Event: Decodable { let kind: String; let createdAt: String? }
        let events: [Event]
    }
    /// The same words as the website's list.
    private static let names = [
        "login_failed": "Failed sign-in", "mfa_failed": "Wrong authenticator code", "mfa_reset_by_owner": "Authenticator reset by the owner",
        "recovery_key_made": "Recovery key made", "recovery_key_used": "Recovery key used", "recovery_key_failed": "Wrong recovery key",
        "passkey_failed": "Passkey that did not match", "password_failed": "Wrong password while signed in", "passkey_added": "Passkey added", "passkey_removed": "Passkey removed",
        "grant_given": "Barakah admin given access", "grant_stopped": "Barakah admin access ended",
        "family_view_given": "Barakah admin may look at Family", "family_edit_given": "Barakah admin may change Family",
        "daily_view_given": "Barakah admin may look at a Daily", "daily_edit_given": "Barakah admin may change a Daily",
        "family_access_stopped": "Barakah admin access to Family ended", "daily_access_stopped": "Barakah admin access to a Daily ended",
    ]
    @State private var events: [Events.Event]?
    @State private var failed = false

    var body: some View {
        Form {
            if let events {
                Section {
                    ForEach(Array(events.enumerated()), id: \.offset) { _, event in
                        LabeledContent(Self.names[event.kind] ?? "Security event") {
                            Text(serverDate(event.createdAt)?.formatted(date: .abbreviated, time: .shortened) ?? "").foregroundStyle(Color.soft)
                        }
                    }
                    if events.isEmpty { Text("Nothing in the last 7 days").foregroundStyle(Color.soft) }
                } footer: { Quiet { Text("Your household's accounts, the last 7 days. Email addresses are not shown.") } }
                .listRowBackground(Color("CardFill"))
            }
        }
        .overlay { if events == nil { if failed { Unreachable { await load() } } else { ProgressView() } } }
        .page("Sign-in activity")
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        do { events = try JSONDecoder().decode(Events.self, from: try await Server.call("api/owner/sign-ins")).events; failed = false } catch { failed = true }
    }
}

/// What the assistant may do, for whom, and how much.
struct AssistantSettings: View {
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @ObservedObject private var assistant = Assistant.shared
    @State private var policy: [String: Any] = [:]
    /// Only what was changed is sent.
    @State private var changes: [String: Any] = [:]
    /// What the Barakah admin allows this household: which features, the most for each limit, and which languages.
    @State private var allowed = Allowed()
    @State private var members: [PeopleView.Person] = []
    @State private var failed = false
    @State private var leaving = false

    private static let features = [
        ("enableAssistant", "Assistant", "Everything below needs this."), ("enableChatLlm", "Smart answers", "Grok or Claude reads most of what people ask, so Barakah understands more ways of asking. Each person must also turn it on. Amounts and the names of your household are hidden first."),
        ("enableVoicePtt", "Ask aloud", "Speak a question, hear the answer."), ("enableVoiceS2s", "Live talk", "A spoken conversation. Costs the most."),
        ("enableLiveReplyInbox", "Chats with you", "Family members can reach you, and you can reply."), ("chatShowSuggestions", "Suggested questions", ""),
        ("chatOfferLiveAgent", "Offer you when unsure", "The assistant suggests a chat with you."),
    ]
    private static let limits = [
        ("chatMaxQuestionsPerMember", "Questions", 1, 200), ("chatMaxLlmPerMember", "Smart answers", 0, 100), ("chatMaxLiveSessionsPerMember", "Chats with you", 0, 50),
        ("chatMaxVoiceTurnsPerMember", "Questions aloud", 0, 50), ("chatMaxVoiceRealtimeSessionsPerMember", "Live talks", 0, 20),
        ("chatMaxVoiceRealtimeMinutesPerMember", "Live talk minutes", 0, 120), ("chatRateWindowHours", "Starts again after, in hours", 1, 168),
    ]
    private struct Allowed {
        var features: [String: Bool] = [:]
        var caps: [String: Int] = [:]
        var languages: [String]? = nil
        var resetHours: Int? = nil
        func offers(_ key: String) -> Bool { features[key] ?? true }
    }
    /// What a household's owner still switches; the main features, limits and languages are the Barakah admin's.
    private static let householdOwn: Set<String> = ["enableLiveReplyInbox", "chatShowSuggestions", "chatOfferLiveAgent"]
    private static let notOffered = "Not available for your household. The Barakah admin decides this."
    private static let alerts = [("alertEmailEnabled", "Email me"), ("alertEmailLiveAgent", "Someone asks for me"), ("alertEmailQuotaHit", "Someone reaches a limit"), ("alertEmailFailedWrite", "A change could not be saved")]
    static let abilities = [
        ("ask", "Ask questions"), ("add", "Add transactions"), ("edit", "Change transactions"), ("delete", "Delete transactions"), ("categories", "Change categories"),
        ("escalate", "Ask the household owner"), ("ledgerOps", "Years, rate and zakat"), ("ownerAdmin", "Invites, backup and reset"),
    ]
    /// While the assistant changes nothing, there is nothing to choose about changes. What was chosen before is kept.
    private var shownAbilities: [(String, String)] { Self.abilities.filter { assistant.status?.changes == true || ["ask", "escalate"].contains($0.0) } }

    var body: some View {
        Form {
            if !policy.isEmpty {
                Group {
                    Section {} footer: { Quiet { Text("The Barakah admin decides which assistant features your household has, how much each person can use, and its languages.") } }
                    Section("What each role can do") {
                        ForEach(["owner", "editor", "contributor", "viewer"], id: \.self) { role in
                            let its = GoodToKnow.role(role), title = role == "owner" ? its.name : its.name + "s"
                            NavigationLink { Abilities(title: title, list: shownAbilities.filter { $0.0 != "ownerAdmin" || role == "owner" }, value: ability(role: role)) } label: {
                                Label { Text(title) } icon: { Badge(icon: its.symbol, color: its.color, size: 34) }
                            }
                        }
                    }
                    if !others.isEmpty {
                        Section("Exceptions for one person") {
                            ForEach(others) { person in
                                NavigationLink(person.shown) { Abilities(title: person.shown, list: shownAbilities.filter { $0.0 != "ownerAdmin" }, value: ability(person: person)) }
                            }
                        }
                    }
                    Section("Options") { ForEach(Self.features.filter { Self.householdOwn.contains($0.0) }, id: \.0) { toggle($0.0, $0.1, $0.2) } }
                    Section("Emails to you") { ForEach(Self.alerts, id: \.0) { toggle($0.0, $0.1, "") } }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .overlay { if policy.isEmpty { if failed { Unreachable { await load() } } else { ProgressView() } } }
        .page("Assistant access")
        .navigationBarBackButtonHidden(!changes.isEmpty)
        .toolbar {
            if !changes.isEmpty {
                ToolbarItem(placement: .topBarLeading) { Button("Cancel") { leaving = true } }
                ToolbarItem(placement: .topBarTrailing) { Button("Save", action: save).fontWeight(.semibold) }
            }
        }
        .alert("Leave without saving?", isPresented: $leaving) {
            Button("Leave", role: .destructive) { dismiss() }
            Button("Stay", role: .cancel) {}
        }
        .reports(run)
        .task { if policy.isEmpty { await load() } }
    }

    private var others: [PeopleView.Person] { members.filter { $0.role != "owner" } }

    private func flag(_ key: String) -> Bool { policy[key] as? Bool ?? false }
    private func set(_ key: String, _ value: Any) { policy[key] = value; changes[key] = value }

    /// A feature the Barakah admin has not allowed shows off, says why, and cannot be switched on.
    private func toggle(_ key: String, _ title: String, _ hint: String) -> some View {
        let offered = allowed.offers(key)
        return Toggle(isOn: Binding(get: { offered && flag(key) }, set: { set(key, $0) })) {
            Text(title)
            if !offered { Text(Self.notOffered) } else if !hint.isEmpty { Text(hint) }
        }
        .disabled(!offered)
    }

    /// Each limit stops at the Barakah admin's number for this household.
    @ViewBuilder private func limit(_ key: String, _ title: String, _ range: ClosedRange<Int>) -> some View {
        if key == "chatRateWindowHours", let hours = allowed.resetHours {
            LabeledContent(title) { Text("\(hours)").monospacedDigit().foregroundStyle(Color.soft) }
                .accessibilityHint("Set by the Barakah admin")
        } else {
            let most = max(range.lowerBound, min(range.upperBound, allowed.caps[key] ?? range.upperBound))
            let value = Binding(get: { min(most, (policy[key] as? NSNumber)?.intValue ?? range.lowerBound) }, set: { set(key, $0) })
            Stepper(value: value, in: range.lowerBound...most) {
                LabeledContent(title) { Text(most < range.upperBound ? "\(value.wrappedValue) of \(most)" : "\(value.wrappedValue)").monospacedDigit().foregroundStyle(Color.soft) }
            }
        }
    }

    @ViewBuilder private var languages: some View {
        let on = policy["chatVoiceLocalesEnabled"] as? [String] ?? []
        let all = ((try? store.core.languages()) ?? []).filter { allowed.languages?.contains($0.id) ?? true }
        ForEach(all) { language in
            Toggle(language.label, isOn: Binding(get: { on.contains(language.id) }, set: { yes in
                let next = all.map(\.id).filter { $0 == language.id ? yes : on.contains($0) }
                guard !next.isEmpty else { return }
                set("chatVoiceLocalesEnabled", next)
                if !next.contains(policy["chatVoiceLocaleDefault"] as? String ?? "") { set("chatVoiceLocaleDefault", next[0]) }
            }))
        }
        Picker("Usual language", selection: Binding(get: { policy["chatVoiceLocaleDefault"] as? String ?? "" }, set: { set("chatVoiceLocaleDefault", $0) })) {
            ForEach(all.filter { on.contains($0.id) }) { Text($0.label).tag($0.id) }
        }
    }

    private func ability(role: String) -> (String) -> Binding<Bool> {
        { key in
            Binding(get: { (policy["roleDefaults"] as? [String: [String: Any]])?[role]?[key] as? Bool ?? false }, set: { on in
                var roles = policy["roleDefaults"] as? [String: [String: Any]] ?? [:]
                roles[role, default: [:]][key] = on
                set("roleDefaults", roles)
            })
        }
    }

    private func ability(person: PeopleView.Person) -> (String) -> Binding<Bool> {
        { key in
            Binding(get: {
                (policy["memberOverrides"] as? [String: [String: Any]])?[person.id]?[key] as? Bool ?? ability(role: person.role)(key).wrappedValue
            }, set: { on in
                var all = policy["memberOverrides"] as? [String: [String: Any]] ?? [:]
                all[person.id, default: [:]][key] = on
                set("memberOverrides", all)
            })
        }
    }

    private func load() async {
        do {
            struct People: Decodable { let members: [PeopleView.Person] }
            let data = try await Server.call("api/owner/assistant/policy")
            members = try JSONDecoder().decode(People.self, from: try await Server.call("api/members")).members
            let got = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            policy = got?["policy"] as? [String: Any] ?? [:]
            allowed = Self.allowed(from: got?["allowed"])
            failed = policy.isEmpty
        } catch { failed = true }
    }

    private func save() {
        run {
            let body = String(decoding: try SafeJSON.data(changes), as: UTF8.self)
            let data = try await Server.call("api/owner/assistant/policy", method: "PUT", json: body)
            let got = try JSONSerialization.jsonObject(with: data) as? [String: Any]
            policy = got?["policy"] as? [String: Any] ?? policy
            if got?["allowed"] != nil { allowed = Self.allowed(from: got?["allowed"]) }
            changes = [:]
            await Assistant.shared.load()
            return "Saved"
        }
    }

    private static func allowed(from value: Any?) -> Allowed {
        let raw = value as? [String: Any] ?? [:]
        return Allowed(
            features: raw["features"] as? [String: Bool] ?? [:],
            caps: (raw["caps"] as? [String: NSNumber] ?? [:]).mapValues(\.intValue),
            languages: raw["languages"] as? [String],
            resetHours: (raw["resetHours"] as? NSNumber)?.intValue
        )
    }

    private struct Abilities: View {
        let title: String
        let list: [(String, String)]
        let value: (String) -> Binding<Bool>
        var body: some View {
            Form { ForEach(list, id: \.0) { Toggle($0.1, isOn: value($0.0)) }.listRowBackground(Color("CardFill")) }.page(title)
        }
    }
}
