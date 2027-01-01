import SwiftUI

// MARK: What a household may have: features, daily limits and languages

/// For one household, or with none given, the defaults every household follows.
struct ConsoleAllowancePage: View {
    var home: ConsoleHousehold?
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var draft: AllowanceDraft?
    @State private var saved: AllowanceDraft?
    @State private var apart = false
    @State private var trouble: Error?
    @State private var resetting = false
    @FocusState private var typing: Bool

    var body: some View {
        Form {
            if draft != nil {
                Group {
                    if home != nil {
                        Section {
                            if apart {
                                Label { Text("Set apart from the defaults for every household.") } icon: { Image(systemName: "arrow.triangle.branch").foregroundStyle(ConsoleLook.gold) }
                                Button("Use the defaults again") { resetting = true }
                            } else {
                                Label { Text("Follows the defaults for every household.") } icon: { Image(systemName: "checkmark.circle.fill").foregroundStyle(ConsoleLook.good) }
                            }
                        } footer: { Quiet { if !apart { Text("Change anything here to set this household apart.") } } }
                    }
                    Section("Features") {
                        ForEach(ConsoleRules.features, id: \.id) { feature in
                            Toggle(isOn: Binding(get: { draft?.on[feature.id] ?? true }, set: { draft?.on[feature.id] = $0 })) {
                                ConsoleRow(icon: feature.icon, color: feature.color, title: feature.title, about: feature.about)
                            }
                        }
                    }
                    Section {
                        ForEach(ConsoleRules.limits, id: \.id) { limit in
                            LabeledContent(limit.title) {
                                TextField("Usual", text: Binding(get: { draft?.limits[limit.id] ?? "" }, set: { draft?.limits[limit.id] = $0 }))
                                    .keyboardType(.numberPad).multilineTextAlignment(.trailing).monospacedDigit().focused($typing).frame(minWidth: 80, maxWidth: 120, minHeight: 32)
                                    .accessibilityLabel("up to \(limit.max)") // VoiceOver reads the row's name before it.
                            }
                        }
                    } header: { Text("How much each person can use in a day").foregroundStyle(Color.soft) } footer: { Quiet {
                        if let problem = draft?.problem { Text(problem).foregroundStyle(ConsoleLook.coral) }
                        else { Text("Leave a box empty for the app's usual number. Only you set these; a household's owner chooses only who in the family uses the assistant.") }
                    } }
                    Section {
                        ForEach(ConsoleRules.languages, id: \.id) { language in
                            Toggle(language.title, isOn: Binding(get: { draft?.languages.contains(language.id) ?? true }, set: { on in
                                if on { draft?.languages.insert(language.id) } else { draft?.languages.remove(language.id) }
                            }))
                        }
                    } header: { Text("Languages the assistant speaks").foregroundStyle(Color.soft) } footer: { Quiet { if draft?.languages.isEmpty == true { Text("With none chosen, nothing is spoken: voice turns off.") } } }
                    Section {
                        Button(home == nil ? "Save the defaults" : "Save", action: save).fontWeight(.semibold).frame(maxWidth: .infinity)
                            .disabled(draft == saved || draft?.problem != nil)
                    }
                }
                .listRowBackground(Color("CardFill"))
                .tint(Color.brand)
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .consolePage(home == nil ? "Every household" : "Features and limits")
        .toolbar { ToolbarItemGroup(placement: .keyboard) { if typing { Spacer(); Button("Done") { typing = false } } } }
        .consoleLoading(ready: draft != nil, trouble) { await load() }
        .task { if draft == nil { await load() } }
        .reports(run)
        .alert("Use the defaults for \(home?.name ?? "")?", isPresented: $resetting) {
            Button("Use the defaults") {
                run {
                    try await session.send("household", ["id": home?.id ?? "", "action": "allowance", "allowance": ["reset": true]])
                    await load()
                    return "It follows the defaults again."
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("What you set apart for this household is cleared. It follows the defaults for every household again.") }
    }

    private func save() {
        typing = false
        run {
            guard let body = draft?.body, let was = saved?.body else { return nil }
            // What was shown goes along, so the server changes only what was changed here, not what someone changed since.
            if let home {
                try await session.send("household", ["id": home.id, "action": "allowance", "replace": true, "was": was, "allowance": body])
            } else {
                try await session.send("assistant", method: "PUT", ["defaults": body, "was": was])
            }
            // What is shown afterwards is what the server kept.
            await load()
            return home == nil ? "Saved for every household." : "Saved."
        }
    }

    private func load() async {
        struct One: Decodable { let allowance: ConsoleAllowance; let own: ConsoleOwn }
        do {
            let read: ConsoleAllowance
            if let home {
                let one: One = try await session.get("household", query: ["id": home.id])
                (read, apart) = (one.allowance, !one.own.isEmpty)
            } else {
                let all: ConsoleAssistant = try await session.get("assistant")
                read = all.defaults
            }
            let fresh = AllowanceDraft(read)
            (draft, saved, trouble) = (fresh, fresh, nil)
        } catch is CancellationError {} catch { trouble = error }
    }
}

// MARK: The assistant for the whole app

struct ConsoleAssistantPage: View {
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var view: ConsoleAssistant?
    @State private var draft: AppAssistant?
    @State private var tests: [String: ConsoleAssistant.Test] = [:]
    @State private var testing = false
    @State private var pausing = false
    @State private var trouble: Error?

    var body: some View {
        Form {
            if let view, let now = draft {
                Group {
                    Section {
                        NavigationLink { ConsoleAllowancePage() } label: {
                            ConsoleRow(icon: "slider.horizontal.3", color: "#2F8F83", title: "What every household has", about: "Features, daily limits and languages, unless you set one apart")
                        }
                    }
                    answers(view, now)
                    connections(view)
                    Section {
                        field("Listening model", \.voiceSttModel)
                        field("Voice", \.voiceTtsVoiceId)
                        field("Live talk model", \.voiceRealtimeModel)
                    } header: { Text("Voice").foregroundStyle(Color.soft) } footer: { Quiet {
                        Text("Listening, speaking and live talk use Grok only. Claude has no voice service, so it cannot back these up. Leave a box empty for the usual one.")
                    } }
                    pause("Pause for a problem", "Use when something is wrong. The assistant stops until you switch this off.", "exclamationmark.triangle.fill", \.incidentMode, \.incidentMessage, header: "Pause the assistant for every household")
                    pause("Pause for maintenance", "Use while you work on the app.", "wrench.and.screwdriver.fill", \.maintenanceMode, \.maintenanceMessage)
                    Section {
                        Button("Save for every household") { if now.pauses(comparedWith: view.assistant) { pausing = true } else { save() } }
                            .fontWeight(.semibold).frame(maxWidth: .infinity).disabled(now == view.assistant)
                    } footer: { Quiet { Text("Only you can change these. Households never see the services, models, voices or keys.") } }
                }
                .listRowBackground(Color("CardFill"))
                .tint(Color.brand)
            }
        }
        .scrollDismissesKeyboard(.interactively)
        .consolePage("Assistant")
        .consoleLoading(ready: view != nil, trouble) { await load() }
        .task { if view == nil { await load() } }
        .reports(run)
        .alert("Pause the assistant for every household?", isPresented: $pausing) {
            Button("Pause it", role: .destructive, action: save)
            Button("Cancel", role: .cancel) {}
        } message: { Text("Everyone who is signed in sees your message, and the assistant stops until you switch the pause off.") }
    }

    private func answers(_ view: ConsoleAssistant, _ now: AppAssistant) -> some View {
        Section {
            Picker("Ask first", selection: bind(\.chatProvider, "grok")) { ForEach(ConsoleRules.services, id: \.0) { Text($0.1).tag($0.0) } }
            models("Grok model", view.models["grok"] ?? [], \.chatLlmModel, view.assistant.chatLlmModel)
            models("Claude model", view.models["claude"] ?? [], \.chatClaudeModel, view.assistant.chatClaudeModel)
            Toggle("Use the other one as backup", isOn: bind(\.chatFallbackEnabled, false))
        } header: { Text("Who helps to understand questions").foregroundStyle(Color.soft) } footer: { Quiet {
            Text("If the first cannot answer, is too slow or runs out of credit, \(now.chatProvider == "claude" ? "Grok" : "Claude") is asked instead.")
        } }
    }

    private func models(_ title: String, _ offered: [[String]], _ path: WritableKeyPath<AppAssistant, String>, _ saved: String) -> some View {
        let list = ConsoleRules.models(offered, saved: saved)
        return Picker(selection: bind(path, "")) {
            // Nothing chosen yet follows the app, as on the website.
            if saved.isEmpty { Text("The usual one").tag("") }
            ForEach(list, id: \.id) { Text($0.name).tag($0.id) }
        } label: { Text(title) }
            .pickerStyle(.navigationLink)
    }

    private func connections(_ view: ConsoleAssistant) -> some View {
        Section {
            ForEach(ConsoleRules.services, id: \.0) { id, name, secret in
                let test = tests[id], key = view.services[id] == true
                let good = test?.ok ?? key
                ConsoleRow(icon: good ? "checkmark" : test == nil ? "key.slash.fill" : "xmark", color: good ? "#1F8F78" : test == nil ? "#C27A2C" : "#C2553C",
                           title: name, about: test?.message ?? (key ? "Key is on the server." : "No key yet. Add \(secret) to the app's hosting secrets."))
            }
            Button(action: test) {
                HStack(spacing: 8) {
                    if testing { ProgressView() }
                    Text(testing ? "Testing" : "Test connections")
                }
            }
            .disabled(testing)
        } header: { Text("Connections").foregroundStyle(Color.soft) } footer: { Quiet {
            Text((view.assistant.chatFallbackEnabled && !(view.services["grok"] == true && view.services["claude"] == true) ? "The backup works once both have a key. " : "")
                + "Keys stay on the server and are never shown here. A test sends one short sentence with none of anyone's data, using the saved models.")
        } }
    }

    private func field(_ title: String, _ path: WritableKeyPath<AppAssistant, String>) -> some View {
        LabeledContent(title) {
            TextField("The usual one", text: bind(path, "")).multilineTextAlignment(.trailing).textInputAutocapitalization(.never).autocorrectionDisabled().accessibilityLabel(title)
        }
    }

    private func pause(_ title: String, _ about: String, _ icon: String, _ on: WritableKeyPath<AppAssistant, Bool>, _ message: WritableKeyPath<AppAssistant, String>, header: String = "") -> some View {
        Section {
            Toggle(isOn: bind(on, false)) { ConsoleRow(icon: icon, color: "#C2553C", title: title, about: about) }
            TextField("Message everyone sees", text: bind(message, ""), axis: .vertical).lineLimit(1...4).accessibilityLabel("Message everyone sees")
        } header: { if !header.isEmpty { Text(header).foregroundStyle(Color.soft) } }
    }

    private func bind<T>(_ path: WritableKeyPath<AppAssistant, T>, _ none: T) -> Binding<T> {
        Binding(get: { draft?[keyPath: path] ?? none }, set: { draft?[keyPath: path] = $0 })
    }

    private func test() {
        testing = true
        Task {
            defer { testing = false }
            struct Read: Decodable { let results: [String: ConsoleAssistant.Test] }
            do {
                let read: Read = try session.read(try await session.send("assistant", timeout: 60))
                tests = read.results
                AccessibilityNotification.Announcement(ConsoleRules.services.compactMap { s in read.results[s.0].map { "\(s.1): \($0.message)" } }.joined(separator: " ")).post()
            } catch is CancellationError {} catch { run.problem = error.localizedDescription }
        }
    }

    private func save() {
        run {
            guard let body = draft?.body, let was = view?.assistant.body else { return nil }
            let kept: ConsoleAssistant = try session.read(try await session.send("assistant", method: "PUT", ["assistant": body, "was": was]))
            // What is shown afterwards is what the server kept.
            (view, draft, tests) = (kept, kept.assistant, [:])
            return "Saved for every household."
        }
    }

    private func load() async {
        do {
            let read: ConsoleAssistant = try await session.get("assistant")
            (view, draft, trouble) = (read, read.assistant, nil)
        } catch is CancellationError {} catch { trouble = error }
    }
}
