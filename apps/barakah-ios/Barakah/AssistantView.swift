import SwiftUI

struct AssistantView: View {
    @EnvironmentObject private var store: LedgerStore
    @ObservedObject private var assistant = Assistant.shared
    @Environment(\.scenePhase) private var scene
    @Environment(\.dynamicTypeSize) private var size
    @Environment(\.colorScheme) private var scheme
    @State private var typed = ""
    @State private var changing: Assistant.Draft?
    @State private var askingOwner = false
    @ObservedObject private var smart = SmartAnswers.shared
    @State private var ownerMessage = ""
    @FocusState private var typing: Bool

    private struct OpenChat: Identifiable { let id: String }
    @State private var openChat: OpenChat?
    private var canAskOwner: Bool {
        store.member?.isOwner == false && assistant.status?.caps.escalate == true && assistant.status?.flags.enableLiveReplyInbox == true
    }

    private var live: Bool { assistant.status?.flags.enableVoiceS2s == true }
    private var pushToTalk: Bool { assistant.status?.flags.enableVoicePtt == true }

    var body: some View {
        NavigationStack {
            Group {
                if let blocked = assistant.blocked {
                    EmptyState("The assistant is resting", systemImage: "moon.zzz.fill", description: Text(blocked))
                } else if assistant.messages.isEmpty, !assistant.thinking {
                    welcome
                } else {
                    conversation
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background { if assistant.highRiskWaiting { Color(light: "#FCEBEA", dark: "#2B0F0D").ignoresSafeArea() } else { AssistantGlow() } }
            .safeAreaInset(edge: .bottom, spacing: 0) { if assistant.blocked == nil { composer } }
            .navigationTitle("Assistant")
            .toolbarBackground(assistant.highRiskWaiting ? AnyShapeStyle(Color(hex: "#A8261C")) : AnyShapeStyle(Color(hex: Aurora.top)), for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar).toolbarColorScheme(.dark, for: .navigationBar)
            .navigationBarTitleDisplayMode(.inline)
            .animation(Motion.or(.easeInOut(duration: 0.25)), value: assistant.highRiskWaiting)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Close", systemImage: "xmark") { store.asking = false }
                }
                ToolbarItem(placement: .topBarTrailing) { languages }
                if canAskOwner {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Ask the household owner", systemImage: "person.crop.circle.badge.questionmark") {
                            if let id = assistant.ownerChat { openChat = OpenChat(id: id) } else { askingOwner = true }
                        }
                    }
                }
                if !assistant.messages.isEmpty {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("New conversation", systemImage: "square.and.pencil") { withAnimation(Motion.or(.snappy)) { assistant.startOver() } }
                    }
                }
            }
        }
        .task { await assistant.load() }
        .task { await smart.load() }
        .task(id: assistant.asked) { await start() }
        .onChange(of: scene) { _, now in if now == .background { assistant.leave() } }
        .onDisappear { assistant.stopSound() }
        .sensoryFeedback(.impact, trigger: assistant.recording)
        .sheet(item: $changing) { DraftForm(draft: $0) }
        .sheet(item: $openChat) { chat in
            NavigationStack {
                ChatView(sessionId: chat.id, title: "Household owner", asOwner: false)
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Done") { openChat = nil } } }
            }
        }
        .alert("Ask the household owner", isPresented: $askingOwner) {
            TextField("Your message", text: $ownerMessage)
            Button("Send") { Task { if let id = await assistant.askOwner(ownerMessage) { ownerMessage = ""; openChat = OpenChat(id: id) } } }
            Button("Cancel", role: .cancel) {}
        } message: { Text("Opens a chat with the person who owns this household.") }
        .fullScreenCover(isPresented: Binding(get: { assistant.call != nil && !assistant.callHidden }, set: { if !$0 { assistant.callHidden = true } })) {
            if let call = assistant.call { CallView(call: call) }
        }
    }

    private var languages: some View {
        Menu {
            Picker("Language", selection: Binding(get: { assistant.locale }, set: { assistant.language = $0; assistant.objectWillChange.send() })) {
                ForEach(assistant.status?.localeOptions ?? []) { Text($0.nativeLabel).tag($0.id) }
            }
        } label: { Image(systemName: "globe") }
        .accessibilityLabel("Language")
    }

    // MARK: - Before the first question

    private var welcome: some View {
        ScrollView {
            VStack(spacing: 16) {
                VStack(spacing: 10) {
                    Button { live && !assistant.recording ? assistant.startCall() : talk() } label: {
                        Orb(mood: assistant.recording ? .listening : .ready, level: assistant.recording ? assistant.level : 0.12).frame(width: 190, height: 190)
                            .contentShape(.circle)
                    }
                    .buttonStyle(Pressed()).disabled(!live && !pushToTalk).accessibilityHidden(true)
                    .padding(.vertical, -14)
                    Text(assistant.recording ? "Listening" : assistant.starting ? "Starting the microphone" : greeting)
                        .font(.system(.title, design: .serif).weight(.medium)).multilineTextAlignment(.center).lineLimit(2).minimumScaleFactor(0.7).contentTransition(.opacity)
                    Text("What would you like to know?").font(.body).opacity(0.92)
                    if live || pushToTalk {
                        Line(spacing: 12) {
                            if live, !assistant.recording { pill("Talk live", "waveform") { assistant.startCall() } }
                            if pushToTalk { pill(assistant.recording ? "Send" : "Ask aloud", assistant.recording ? "arrow.up" : "mic.fill", action: talk) }
                        }
                        .disabled(assistant.starting).padding(.top, 8)
                        Text(Self.voiceNote).font(.caption).multilineTextAlignment(.center).opacity(0.85)
                    }
                }
                .foregroundStyle(.white).frame(maxWidth: .infinity)
                .padding(.horizontal, 20).padding(.top, 0).padding(.bottom, 24)
                // It reaches up behind the bar and the clock, so the colour has no seam, also when the page is pulled down.
                .background {
                    Aurora().overlay(alignment: .top) { LinearGradient(colors: [Color(hex: Aurora.top), Color(hex: Aurora.top).opacity(0)], startPoint: .top, endPoint: .bottom).frame(height: 150) }
                        .background(alignment: .top) { Color(hex: Aurora.top).frame(height: 900).offset(y: -899) }.clipShape(HeroShape())
                }
                VStack(spacing: 16) {
                    if !assistant.suggestions.isEmpty {
                        tiles("Ask", assistant.suggestions.prefix(4).map { Idea(title: $0, icon: Self.icon($0).0, color: Self.icon($0).1) }) { assistant.ask($0.title) }
                    }
                    if store.member?.canEdit == true, assistant.status?.changes == true {
                        tiles("Do", Self.actions) { idea in typed = idea.start; typing = true }
                        Text("You always see what will change, and confirm it, before anything is saved.").font(.footnote).foregroundStyle(Color.soft)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }
                    if smart.offers(to: store.member?.id) {
                        UnderstandOffer {
                            smart.answered(store.member?.id)
                            store.asking = false
                            store.tryOut("page/understand")
                        } dismiss: {
                            withAnimation(Motion.or(.snappy)) { smart.answered(store.member?.id) }
                        }
                    }
                }
                .padding(.horizontal, 16).frame(maxWidth: 720)
            }
            .padding(.bottom, 20)
        }
        .scrollDismissesKeyboard(.interactively)
        .offersGuide("assistant", unless: typing || assistant.recording || assistant.starting || !assistant.messages.isEmpty)
    }

    /// Said where talking starts, so everyone in the household knows who speaks.
    static let voiceNote = "Spoken answers, with their amounts, are said by Grok's voice, made by xAI."

    private var greeting: String {
        let hour = Calendar.current.component(.hour, from: .now), name = (store.member?.name ?? "").split(separator: " ").first.map(String.init) ?? ""
        let words = hour < 5 || hour >= 17 ? "Good evening" : hour < 12 ? "Good morning" : "Good afternoon"
        return name.isEmpty ? words : "\(words), \(name)"
    }

    private struct Idea: Identifiable {
        let title, icon, color: String
        var start = ""
        var id: String { title }
    }

    /// Each one starts a sentence for the person to finish.
    private static let actions = [
        Idea(title: "Add an expense", icon: "cart.fill", color: "#E0664C", start: "Add an expense: "),
        Idea(title: "Add income", icon: "arrow.down.circle.fill", color: "#2FB79A", start: "Add income: "),
        Idea(title: "Change or delete a transaction", icon: "pencil", color: "#3D7A9A", start: "Change "),
    ]

    /// Neighbours never share a colour.
    private static let chips = ["#2FB79A", "#7A55C0", "#E0664C", "#3D7AE0", "#DDA033"]

    private static func icon(_ question: String) -> (String, String) {
        let text = question.lowercased()
        if text.contains("budget") { return ("target", "#A5620B") }
        if text.contains("daily") { return ("chart.bar.fill", "#2FB79A") }
        if text.contains("zakat") { return ("moon.stars.fill", "#5F9A46") }
        if text.contains("spend") || text.contains("expense") || text.contains("categor") { return ("chart.pie.fill", "#E0664C") }
        if text.contains("invest") { return ("chart.line.uptrend.xyaxis", "#DDA033") }
        if text.contains("income") || text.contains("earn") || text.contains("saving") { return ("banknote.fill", "#2FB79A") }
        if text.contains("compare") || text.contains("year") { return ("calendar", "#3D7A9A") }
        return ("sparkle.magnifyingglass", "#5B63A8")
    }

    /// Ideas as coloured tiles, two side by side; one below the other when the text is large.
    private func tiles(_ title: String, _ ideas: [Idea], _ action: @escaping (Idea) -> Void) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Text(title).font(.headline).accessibilityAddTraits(.isHeader)
            LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12, alignment: .top), count: size.isAccessibilitySize ? 1 : 2), spacing: 12) {
                ForEach(Array(ideas.enumerated()), id: \.element.id) { place, idea in
                    Button { action(idea) } label: {
                        QuestionTile(title: idea.title, icon: idea.icon, paint: QuestionTile.paints[place % QuestionTile.paints.count])
                    }
                    .buttonStyle(Pressed())
                }
            }
        }
    }

    private func pill(_ name: String, _ icon: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Label(name, systemImage: icon).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
                .frame(maxWidth: .infinity, minHeight: 50).background(.black.opacity(0.24), in: .capsule)
                .overlay(Capsule().strokeBorder(LinearGradient(colors: [.white.opacity(0.5), .white.opacity(0.12)], startPoint: .top, endPoint: .bottom)))
        }
        .buttonStyle(Pressed())
    }

    // MARK: - The conversation

    private var conversation: some View {
        ScrollViewReader { scroll in
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    ForEach(assistant.messages) { message in
                        MessageView(message: message) { changing = $0 }
                            .id(message.id)
                            .transition(.opacity.combined(with: .offset(y: 12)))
                    }
                    if assistant.thinking {
                        Thinking().transition(.opacity).id("thinking")
                    } else if !assistant.suggestions.isEmpty {
                        ScrollView(.horizontal, showsIndicators: false) {
                            HStack {
                                ForEach(Array(assistant.suggestions.enumerated()), id: \.element) { place, question in
                                    let icon = Self.icon(question).0, color = Self.chips[place % Self.chips.count]
                                    Button { assistant.ask(question) } label: {
                                        HStack(spacing: 7) {
                                            Badge(icon: icon, color: color, size: 22)
                                            Text(question).font(.footnote.weight(.medium))
                                        }
                                        .padding(.leading, 7).padding(.trailing, 13).frame(minHeight: 36)
                                        .background(Color(hex: Badge.colourful(color)).opacity(0.22), in: .capsule)
                                        .overlay(Capsule().strokeBorder(Color(hex: Badge.colourful(color)).opacity(0.35)))
                                        .frame(minHeight: 44).contentShape(.rect)
                                    }
                                    .buttonStyle(Pressed())
                                }
                            }
                        }
                        .scrollClipDisabled()
                        .id("suggestions")
                    }
                }
                .padding()
                .frame(maxWidth: 720)
                .frame(maxWidth: .infinity)
                .animation(Motion.or(.snappy), value: assistant.messages.count)
            }
            .scrollDismissesKeyboard(.interactively)
            .onChange(of: assistant.messages.count) { follow(scroll) }
            .onChange(of: assistant.thinking) { follow(scroll) }
        }
    }

    /// Shows the start of a new answer, not its end.
    private func follow(_ scroll: ScrollViewProxy) {
        withAnimation(Motion.or(.snappy)) {
            if assistant.thinking { scroll.scrollTo("thinking", anchor: .bottom) } else if let asked = assistant.messages.last(where: { if case .mine = $0.kind { return true } else { return false } }) {
                scroll.scrollTo(asked.id, anchor: UnitPoint(x: 0.5, y: 0.02))
            }
        }
    }

    // MARK: - Typing and talking

    private var composer: some View {
        HStack(alignment: .bottom, spacing: 6) {
            if assistant.recording {
                round("xmark", "Cancel", filled: false) { assistant.cancelRecording() }
                Wave(level: assistant.level, onDark: scheme == .dark).frame(height: 44).frame(maxWidth: .infinity).accessibilityLabel("Listening")
                round("arrow.up", "Send", filled: true) { assistant.sendRecording() }
            } else if assistant.starting {
                round("xmark", "Cancel", filled: false) { assistant.cancelRecording() }
                Text("Starting the microphone").foregroundStyle(Color.soft).frame(maxWidth: .infinity, minHeight: 44)
                ProgressView().frame(width: 44, height: 44)
            } else {
                if assistant.speaking { round("stop.fill", "Stop speaking", filled: true) { assistant.stopSound() } }
                TextField(store.member?.canEdit == true && assistant.status?.changes == true ? "Ask, or say what to add" : "Ask about your family's money", text: $typed, axis: .vertical)
                    .font(.callout)
                    .lineLimit(1...5)
                    .focused($typing)
                    .submitLabel(.send)
                    .onSubmit(send)
                    .onChange(of: typed) { _, text in
                        // Return sends, also in a field that can grow.
                        if text.last == "\n" { send() }
                    }
                    .padding(.leading, 14).padding(.vertical, 11)
                if typed.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    if pushToTalk { round("mic.fill", "Ask aloud", filled: false, action: talk) }
                    if live, !assistant.messages.isEmpty { round("waveform", "Talk live", filled: true) { assistant.startCall() } }
                } else {
                    round("arrow.up", "Send", filled: true, action: send)
                }
            }
        }
        .padding(5)
        .background(Color("CardFill"), in: .rect(cornerRadius: 27, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 27, style: .continuous).strokeBorder(LinearGradient(colors: ["#2FB79A", "#3D7AE0", "#9A5BE0", "#F0728A"].map { Color(hex: $0) }, startPoint: .leading, endPoint: .trailing), lineWidth: 2))
        .shadow(color: Color(hex: "#4B2A86").opacity(scheme == .dark ? 0 : 0.18), radius: 12, y: 5)
        .padding(.horizontal).padding(.vertical, 8)
        .frame(maxWidth: 720)
        .frame(maxWidth: .infinity)
        // What scrolls behind fades out instead of showing through the gap.
        .background {
            LinearGradient(colors: [Color("Page").opacity(0), Color("Page")], startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.45))
                .padding(.top, -18).ignoresSafeArea()
        }
        .disabled(assistant.thinking)
    }

    private func round(_ icon: String, _ label: String, filled: Bool, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon)
                .font(.body.weight(.semibold)).fixedShape()
                .foregroundStyle(filled ? .white : Color.brand)
                .frame(width: 44, height: 44)
                .background(filled ? AnyShapeStyle(Theme.assistant) : AnyShapeStyle(.clear), in: .circle)
                // Without this, only the drawn part of a clear button takes the touch.
                .contentShape(.circle)
        }
        .buttonStyle(Pressed())
        .accessibilityLabel(label)
        .contentShape(.accessibility, .circle)
    }

    @State private var sent = Date.distantPast

    /// Does what a widget asked for, once the app's own lock is open.
    private func start() async {
        guard let way = assistant.asked else { return }
        for _ in 0..<240 where AppLock.shared.locked || scene != .active || assistant.status == nil {
            do { try await Task.sleep(for: .milliseconds(250)) } catch { return }
        }
        assistant.asked = nil
        guard !AppLock.shared.locked, assistant.blocked == nil, assistant.call == nil else { return }
        switch way {
        case .call where live: assistant.startCall()
        case .hold where pushToTalk, .call where pushToTalk: assistant.record()
        default: typing = true
        }
    }

    private func talk() { assistant.recording ? assistant.sendRecording() : assistant.record() }

    private func send() {
        // Return reaches both onSubmit and onChange.
        guard Date.now.timeIntervalSince(sent) > 0.5 else { return }
        sent = .now
        assistant.ask(typed)
        typing = false
        // The field still holds the Return it was given until this turn is over.
        Task { typed = "" }
    }
}

/// Buttons give a little under the finger.
struct Pressed: ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.96 : 1)
            .opacity(!enabled ? 0.4 : configuration.isPressed ? 0.8 : 1)
            .animation(Motion.or(.snappy(duration: 0.2)), value: configuration.isPressed)
    }
}

/// Soft colour behind the conversation: teal, violet and a little gold. It stays still.
private struct AssistantGlow: View {
    @Environment(\.colorScheme) private var scheme
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.accessibilityReduceTransparency) private var solid

    var body: some View {
        ZStack {
            Color("Page")
            if contrast != .increased && !solid {
                let strong = scheme == .dark ? 0.34 : 0.20
                RadialGradient(colors: [Color(hex: "#2FB79A").opacity(strong), .clear], center: UnitPoint(x: 0, y: 0.12), startRadius: 0, endRadius: 380)
                RadialGradient(colors: [Color(hex: "#7A55C0").opacity(strong), .clear], center: UnitPoint(x: 1.05, y: 0.42), startRadius: 0, endRadius: 400)
                RadialGradient(colors: [Color(hex: "#DDA033").opacity(strong * 0.6), .clear], center: UnitPoint(x: 0.1, y: 0.95), startRadius: 0, endRadius: 340)
            }
        }
        .ignoresSafeArea()
        .accessibilityHidden(true)
    }
}

private struct MessageView: View {
    let message: Assistant.Message
    let change: (Assistant.Draft) -> Void
    @EnvironmentObject private var store: LedgerStore

    var body: some View {
        switch message.kind {
        case let .mine(text):
            HStack(alignment: .bottom, spacing: 8) {
                Text(text)
                    .font(.subheadline)
                    .foregroundStyle(.white)
                    .padding(.horizontal, 14).padding(.vertical, 9)
                    .background(Theme.assistant, in: UnevenRoundedRectangle(topLeadingRadius: 18, bottomLeadingRadius: 18, bottomTrailingRadius: 6, topTrailingRadius: 18, style: .continuous))
                Face(photo: store.member?.avatarData, name: store.member?.shown ?? "").frame(width: 28, height: 28)
            }
            .frame(maxWidth: .infinity, alignment: .trailing)
            .padding(.leading, 40)
            .accessibilityElement(children: .ignore).accessibilityLabel("You said: \(text)")
        case let .answer(text):
            AnswerView(text: text)
        case let .draft(draft):
            DraftCard(draft: draft) { change(draft) }
        case let .done(text):
            Label(text, systemImage: text.hasPrefix("Cancelled") ? "xmark.circle" : "checkmark.circle.fill")
                .foregroundStyle(text.hasPrefix("Cancelled") ? Color.soft : Color("Good"))
        case let .problem(text):
            Label(text, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad"))
            if text.contains("microphone is off"), let url = URL(string: UIApplication.openSettingsURLString) {
                Button("Open Settings") { UIApplication.shared.open(url) }
                    .padding(.horizontal, 16).frame(minHeight: 44).background(Color("CardFill"), in: .capsule)
            }
        case let .file(url):
            ShareLink(item: url) {
                Label("Save or share \(url.lastPathComponent)", systemImage: "square.and.arrow.up")
                    .padding(.horizontal, 16).frame(minHeight: 48).background(Color("CardFill"), in: .capsule)
            }
        }
    }
}

/// While an answer is on its way: a bubble where it will appear, with three dots that take turns, as on the website.
private struct Thinking: View {
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        HStack(spacing: 9) {
            Orb(level: 0.35).frame(width: 34, height: 34)
            Text("Thinking").font(.subheadline).foregroundStyle(Color.soft)
            TimelineView(.animation(minimumInterval: 1 / 30, paused: calm)) { time in
                let now = time.date.timeIntervalSinceReferenceDate
                HStack(spacing: 5) {
                    ForEach(0..<3, id: \.self) { dot in
                        // Each dot rises once in a turn of 1.2 seconds, a little after the one before it.
                        let part = ((now - Double(dot) * 0.15) / 1.2).truncatingRemainder(dividingBy: 1)
                        let lift = calm || part > 0.6 ? 0 : sin(part / 0.6 * .pi)
                        Circle().fill(Color(hex: ["#2FB79A", "#DDA033", "#8C6BB8"][dot])).frame(width: 8, height: 8)
                            .opacity(calm ? 1 : 0.45 + 0.55 * lift).offset(y: -4 * lift)
                    }
                }
            }
        }
        .padding(.leading, 7).padding(.trailing, 14).frame(minHeight: 38)
        .background(Color("CardFill"), in: .capsule)
        .accessibilityElement(children: .ignore).accessibilityLabel("Working on an answer")
    }
}

/// What will change, and the only buttons that can make it happen.
struct DraftCard: View {
    let draft: Assistant.Draft
    let change: () -> Void
    @ObservedObject private var assistant = Assistant.shared
    @State private var typed = ""

    private var saving: Bool { assistant.confirming == draft.id }
    private var risk: LedgerCore.Risk { draft.risk }
    /// Green, amber or red, as on the website.
    private var tint: Color {
        risk.level == "low" ? Color(light: "#0F6B4B", dark: "#6EE7B7") : risk.level == "high" ? Color(light: "#A8261C", dark: "#FF9A93") : Color(light: "#7A5200", dark: "#FCD34D")
    }
    private var amount: Assistant.Draft.Row? { draft.rows.first { $0.label == "Amount" } }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            VStack(alignment: .leading, spacing: 8) {
                Label(risk.label, systemImage: risk.level == "low" ? "checkmark.shield.fill" : risk.level == "high" ? "exclamationmark.octagon.fill" : "exclamationmark.triangle.fill")
                    .font(.subheadline.weight(.semibold)).foregroundStyle(tint)
                    .padding(.horizontal, 12).padding(.vertical, 6)
                    .background(tint.opacity(0.16), in: .capsule)
                Text(risk.hint).font(.footnote).foregroundStyle(Color.soft)
            }
            .accessibilityElement(children: .combine)
            Text(draft.title).font(.headline)
            if let amount {
                Line(alignment: .firstTextBaseline, spacing: 10) {
                    Text(amount.value).font(.system(size: 38, weight: .medium, design: .serif)).amount()
                    if let was = amount.was { Text(was).strikethrough().foregroundStyle(Color.soft).accessibilityLabel("was \(was)") }
                }
            }
            if draft.rows.isEmpty { Text(draft.preview) }
            VStack(spacing: 8) {
                ForEach(draft.rows.filter { $0 != amount }, id: \.self) { row in
                    Line(alignment: .firstTextBaseline) {
                        Text(row.label).foregroundStyle(Color.soft)
                        Gap(least: 16)
                        VStack(alignment: .trailing, spacing: 1) {
                            Text(row.value).multilineTextAlignment(.trailing).lineLimit(row.value.count < 20 ? 1 : nil).minimumScaleFactor(0.5)
                            if let was = row.was { Text(was).strikethrough().font(.footnote).foregroundStyle(Color.soft).accessibilityLabel("was \(was)") }
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
            }
            if let word = draft.mustType {
                TextField("Type \(word) to confirm", text: $typed)
                    .textInputAutocapitalization(.characters).autocorrectionDisabled()
                    .padding(12).background(Color.primary.opacity(0.07), in: .rect(cornerRadius: 12, style: .continuous))
            }
            Line(spacing: 10) {
                button("Cancel", Color.primary.opacity(0.08), .primary) { assistant.cancel(draft) }
                if !draft.form.isEmpty { button("Change", Color.primary.opacity(0.08), .primary, action: change) }
                button(draft.verb, tint, Color(light: "#FFFFFF", dark: "#06201F"), icon: AppLock.symbol) { assistant.confirm(draft, typed: typed) }
                    .disabled(draft.mustType.map { $0 != typed } ?? false)
            }
            .disabled(saving)
        }
        .padding(18)
        .background(Color("CardFill"), in: .rect(cornerRadius: 24, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(tint.opacity(0.45)))
        .overlay { if saving { ProgressView().controlSize(.large) } }
        .opacity(saving ? 0.7 : 1)
    }

    private func button(_ title: String, _ fill: Color, _ ink: Color, icon: String? = nil, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if let icon { Image(systemName: icon).accessibilityHidden(true) }
                Text(title)
            }
            .fontWeight(.semibold).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(ink)
                .frame(maxWidth: .infinity, minHeight: 48).background(fill, in: .capsule)
        }
        .buttonStyle(Pressed())
    }
}

private struct DraftForm: View {
    let draft: Assistant.Draft
    @Environment(\.dismiss) private var dismiss
    @State private var values: [String: String] = [:]
    @State private var saving = false
    @State private var problem: String?

    var body: some View {
        NavigationStack {
            Form {
                ForEach(draft.form) { field in
                    let value = Binding(get: { values[field.name] ?? field.value }, set: { values[field.name] = field.type == "number" ? EntryForm.clean($0) : $0 })
                    if field.type == "select" {
                        Picker(field.label, selection: value) {
                            if !field.options.contains(where: { $0.id == field.value }) { Text("Keep as it is").tag(field.value) }
                            ForEach(field.options) { Text($0.label).tag($0.id) }
                        }
                    } else if field.type == "date" {
                        DatePicker(field.label, selection: Binding(get: { (Day(value.wrappedValue) ?? .today).local }, set: { value.wrappedValue = "\(Day($0))" }), displayedComponents: .date)
                    } else {
                        LabeledContent(field.label) {
                            TextField(field.optional ? "Optional" : field.label, text: value)
                                .multilineTextAlignment(.trailing)
                                .keyboardType(field.type == "number" ? .decimalPad : field.type == "email" ? .emailAddress : .default)
                                .textInputAutocapitalization(field.type == "email" ? .never : .sentences)
                        }
                    }
                }
                if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
            }
            .page("Change details")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Back") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if saving { ProgressView() } else { Button("Update", action: update).fontWeight(.semibold) }
                }
            }
            .interactiveDismissDisabled(saving)
        }
        .presentationDetents([.medium, .large])
    }

    private func update() {
        saving = true
        problem = nil
        Task {
            do { try await Assistant.shared.correct(draft, values: values); dismiss() } catch { problem = Assistant.words(error) }
            saving = false
        }
    }
}

/// A soft circle that breathes with the voice: bigger as it gets louder, still when motion is turned down.
struct Wave: View {
    var level: Double
    /// On a light bar the waves are painted solid. Light added to light would not be seen.
    var onDark = true
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: calm)) { time in
            Breath(level: level, onDark: onDark, time: calm ? 0 : time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3600))
                .animation(Motion.or(.smooth(duration: 0.25)), value: level)
        }
        .accessibilityHidden(true)
    }

    private struct Breath: View, Animatable {
        var level: Double
        var onDark = true
        let time: Double
        var animatableData: Double { get { level } set { level = newValue } }

        /// Each ribbon: its two colours, how many humps, how fast it runs, how tall it is, and how thick.
        private static let ribbons: [(String, String, Double, Double, Double, Double)] = [
            ("#7BE3C6", "#4FA8F0", 1.6, 1.5, 1, 3), ("#FFDC86", "#FF8E75", 2.1, -1.9, 0.78, 2.4),
            ("#B49BFF", "#FF8FC4", 2.7, 2.4, 0.6, 2), ("#9AF0CF", "#FFDC86", 3.4, -2.9, 0.4, 1.5),
        ]

        var body: some View {
            Canvas { context, size in
                let loud = min(1, max(0, level))
                let breath = (sin(time * 1.8) + 1) / 2
                let mid = size.height / 2
                // Waves run from side to side, breathe when it is quiet and swell with the voice.
                let reach = size.height * (0.16 + 0.05 * breath + 0.27 * loud)
                context.drawLayer { layer in
                    if onDark { layer.blendMode = .plusLighter }
                    for (from, to, humps, speed, tall, thick) in Self.ribbons {
                        var line = Path()
                        for step in 0...80 {
                            let at = Double(step) / 80
                            // Still at both ends, tallest in the middle.
                            let y = mid + sin(at * humps * 2 * .pi + time * speed) * reach * tall * pow(sin(at * .pi), 1.5)
                            let point = CGPoint(x: at * size.width, y: y)
                            if step == 0 { line.move(to: point) } else { line.addLine(to: point) }
                        }
                        let paint = GraphicsContext.Shading.linearGradient(
                            Gradient(colors: [Color(hex: from).opacity(0), Color(hex: from), Color(hex: to), Color(hex: to).opacity(0)]),
                            startPoint: CGPoint(x: 0, y: mid), endPoint: CGPoint(x: size.width, y: mid))
                        layer.stroke(line, with: paint, style: StrokeStyle(lineWidth: thick * min(3, max(1, size.height / 50)), lineCap: .round))
                        layer.opacity = 0.9
                    }
                }
            }
        }
    }
}

/// Above the other pages while a talk goes on.
struct CallBar: View {
    @ObservedObject var call: LiveCall
    @EnvironmentObject private var store: LedgerStore
    @ObservedObject private var assistant = Assistant.shared

    var body: some View {
        let waits = assistant.waitingCard != nil
        HStack(spacing: 10) {
            Button { store.asking = true; assistant.callHidden = false } label: {
                HStack(spacing: 10) {
                    Image(systemName: waits ? "checkmark.shield.fill" : call.muted ? "mic.slash.fill" : "waveform")
                        .symbolEffect(.variableColor.iterative, isActive: !waits && !call.muted).foregroundStyle(waits ? Color(hex: "#FCD34D") : Color(hex: "#6BD3C5"))
                    Text(waits ? "A change waits for your OK" : call.muted ? "Live talk, muted" : "Live talk").fontWeight(.semibold).lineLimit(1).minimumScaleFactor(0.7)
                    Spacer(minLength: 4)
                    Text("Open").font(.subheadline).opacity(0.85)
                }
                .frame(minHeight: 48).contentShape(.rect)
            }
            Button("End the talk", systemImage: "xmark") { call.end() }.labelStyle(.iconOnly).fontWeight(.semibold).frame(width: 44, height: 44)
        }
        .buttonStyle(Pressed()).foregroundStyle(.white).padding(.leading, 18).padding(.trailing, 6)
        .background(Color(hex: "#082127"))
    }
}

/// The live call fills the screen: the wave, what was said, and one way out.
private struct CallView: View {
    @ObservedObject var call: LiveCall
    @ObservedObject private var assistant = Assistant.shared
    @State private var changing: Assistant.Draft?

    private var said: ArraySlice<Assistant.Message> { assistant.messages.dropFirst(call.began) }
    private var hasCard: Bool { said.contains { if case .draft = $0.kind { return true } else { return false } } }
    /// The waves have the screen to themselves until there is something to read. Then the answer does.
    private var reading: Bool {
        said.contains { if case .mine = $0.kind { return false } else { return true } }
    }
    private var saved: Int { said.filter { if case let .done(text) = $0.kind { return !text.hasPrefix("Cancelled") } else { return false } }.count }
    /// Changes whenever something is added, moved or answered.
    private var latest: [String] {
        said.map { if case let .draft(draft) = $0.kind { return draft.id } else { return $0.id.uuidString } }
    }

    var body: some View {
        VStack(spacing: reading ? 6 : 16) {
            Text(call.state == .connecting ? "Connecting" : call.state == .speaking ? "Speaking" : call.muted ? "Muted" : "Listening")
                .font(reading ? .headline : .system(.title, design: .serif).weight(.medium))
                .contentTransition(.opacity)
                .animation(Motion.or(.smooth), value: call.state)
                .frame(minHeight: 44)
                .padding(.top, reading ? 6 : 24)
            if !reading {
                orb.frame(maxWidth: 300, maxHeight: 300)
                Text(call.state == .speaking ? "Tap to stop" : AssistantView.voiceNote).font(.footnote).multilineTextAlignment(.center).opacity(0.85).padding(.horizontal, 32).frame(minHeight: 40, alignment: .top)
            }
            ScrollViewReader { scroll in
                ScrollView {
                    VStack(alignment: .leading, spacing: 14) {
                        ForEach(said) { message in
                            // The full answer, charts and all: this screen is looked at. The phone says it in a few words.
                            MessageView(message: message) { changing = $0 }
                                .id(message.id).transition(.opacity.combined(with: .offset(y: 12)))
                        }
                        Color.clear.frame(height: 1).id("end").accessibilityHidden(true)
                    }
                    .padding(.horizontal)
                    .animation(Motion.or(.snappy), value: latest)
                }
                .onChange(of: latest) { toEnd(scroll) }
                .onChange(of: reading) { toEnd(scroll) }
            }
            HStack(spacing: reading ? 12 : 28) {
                control(call.muted ? "mic.slash.fill" : "mic.fill", call.muted ? "Unmute" : "Mute", call.muted ? .white : .white.opacity(0.14), call.muted ? .black : .white) { call.muted.toggle() }
                if reading {
                    HStack(spacing: 8) {
                        orb.frame(width: 84, height: 84).padding(.vertical, -14)
                        if call.state == .speaking { Text("Tap to stop").font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7).onTapGesture { call.interrupt() }.accessibilityHidden(true) }
                    }
                    .frame(maxWidth: .infinity)
                }
                control("xmark", "End", Color(hex: "#FF8E75"), Color(hex: "#2A0B05")) { call.end() }
            }
            .padding(.horizontal, reading ? 16 : 0).padding(.bottom, reading ? 4 : 20)
        }
        .animation(Motion.or(.smooth), value: reading)
        .frame(maxWidth: 720)
        .frame(maxWidth: .infinity)
        .overlay(alignment: .topLeading) {
            Button { assistant.callHidden = true } label: {
                Image(systemName: "chevron.down").font(.headline).frame(width: 44, height: 44).background(.white.opacity(0.14), in: .circle)
            }
            .buttonStyle(Pressed()).padding(.leading, 16).padding(.top, reading ? 6 : 12).accessibilityLabel("Keep talking and use the app")
        }
        .background { Aurora().overlay(.black.opacity(0.30)).ignoresSafeArea() }
        .environment(\.colorScheme, .dark)
        .onAppear { UIApplication.shared.isIdleTimerDisabled = true }
        .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
        .sensoryFeedback(.impact(weight: .light), trigger: call.state)
        .sensoryFeedback(.success, trigger: saved) { $1 > $0 }
        .sheet(item: $changing) { DraftForm(draft: $0) }
    }

    /// Its colours tell who is talking. A tap while it speaks stops it, and it listens again.
    private var orb: some View {
        let speaks = call.state == .speaking
        return Button { if speaks { call.interrupt() } } label: {
            Orb(mood: speaks ? .speaking : call.muted ? .muted : call.state == .connecting ? .ready : .listening, level: call.level).contentShape(.circle)
        }
        .buttonStyle(Pressed()).allowsHitTesting(speaks)
        .accessibilityLabel("Stop speaking").accessibilityHidden(!speaks)
    }

    /// The newest is always in view: an answer from its first line, a card down to its buttons. Again once the waves have made room.
    private func toEnd(_ scroll: ScrollViewProxy) {
        func go() {
            withAnimation(Motion.or(.snappy)) {
                if !hasCard, let last = said.last, case .answer = last.kind { scroll.scrollTo(last.id, anchor: .top) } else { scroll.scrollTo("end", anchor: .bottom) }
            }
        }
        go()
        Task {
            try? await Task.sleep(for: .milliseconds(450))
            go()
        }
    }

    private func control(_ icon: String, _ label: String, _ fill: Color, _ ink: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            VStack(spacing: 8) {
                Image(systemName: icon).font(reading ? .body.weight(.bold) : .title2.weight(.semibold)).foregroundStyle(ink)
                    .frame(width: reading ? 48 : 72, height: reading ? 48 : 72).background(fill, in: .circle)
                if !reading { Text(label).font(.subheadline) }
            }
        }
        .buttonStyle(Pressed()).accessibilityLabel(label)
    }
}
