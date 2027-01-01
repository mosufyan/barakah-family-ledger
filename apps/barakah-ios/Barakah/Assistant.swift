import AVFoundation
import SwiftUI

/// The conversation with the household's assistant. The server does the thinking;
/// nothing is saved until someone taps the button on a card.
@MainActor
final class Assistant: ObservableObject {
    static let shared = Assistant()

    struct Status: Decodable {
        struct Caps: Decodable { let ask: Bool; let escalate: Bool; let ownerAdmin: Bool }
        struct Flags: Decodable { let enableVoicePtt: Bool; let enableVoiceS2s: Bool; let chatOfferLiveAgent: Bool; let enableLiveReplyInbox: Bool }
        struct Language: Decodable, Identifiable { let id: String; let label: String; let nativeLabel: String }
        struct Lockdown: Decodable { let active: Bool; let message: String }
        let caps: Caps
        let flags: Flags
        let lockdown: Lockdown
        let localeOptions: [Language]
        let defaultLocale: String
        let suggestions: [String]?
        /// Whether it prepares changes. A server that does not say so makes none.
        let changes: Bool?
    }

    /// A change the assistant prepared and someone has to approve.
    struct Draft: Identifiable {
        struct Row: Decodable, Hashable { let label: String; let value: String; let was: String? }
        struct Option: Decodable, Identifiable, Hashable { let id: String; let label: String }
        struct Field: Identifiable { let name, label, type: String; let value: String; let optional: Bool; let options: [Option]; var id: String { name } }
        let id: String
        let checksum: String
        let preview: String
        let title: String
        let rows: [Row]
        let form: [Field]
        let intent: [String: Any]
        var action: String { intent["action"] as? String ?? "" }

        init?(_ json: [String: Any]) {
            guard let id = json["id"] as? String, let checksum = json["checksum"] as? String,
                  let intent = json["intent"] as? [String: Any] else { return nil }
            self.id = id
            self.checksum = checksum
            self.intent = intent
            preview = json["preview"] as? String ?? ""
            let details = json["details"] as? [String: Any] ?? [:]
            title = details["title"] as? String ?? "Make this change?"
            rows = (details["rows"] as? [[String: Any]] ?? []).map {
                Row(label: "\($0["label"] ?? "")", value: "\($0["value"] ?? "")", was: $0["was"].map { "\($0)" })
            }
            form = (details["form"] as? [[String: Any]] ?? []).map { field in
                Field(
                    name: field["name"] as? String ?? "", label: field["label"] as? String ?? "", type: field["type"] as? String ?? "text",
                    value: field["value"].map { $0 is NSNull ? "" : "\($0)" } ?? "", optional: field["optional"] as? Bool ?? false,
                    options: (field["options"] as? [[String: Any]] ?? []).map { Option(id: "\($0["id"] ?? "")", label: "\($0["label"] ?? "")") }
                )
            }
        }

        @MainActor var risk: LedgerCore.Risk {
            (try? LedgerStore.shared.core.risk(action)) ?? .init(level: "medium", label: "Medium risk", hint: "Changes existing data or access. Check the values.")
        }
        /// The same words as the website, for changes that are hard to undo.
        var mustType: String? {
            ["reset_ledger": "RESET", "restore_backup": "RESTORE", "member_remove": "CONFIRM", "member_revoke_sessions": "CONFIRM"][action]
        }
        var removes: Bool { action.hasSuffix("_delete") || action.hasSuffix("_remove") || action.hasPrefix("reset") || action.hasPrefix("restore") || action == "member_revoke_sessions" }
        /// Same as the website's card: Change, then Confirm, whatever the change is.
        var verb: String { "Confirm" }
    }

    /// A high-risk change is waiting for a yes: the whole screen turns red until it is confirmed or cancelled.
    var highRiskWaiting: Bool {
        messages.contains { if case .draft(let draft) = $0.kind { return draft.risk.level == "high" } else { return false } }
    }

    struct Message: Identifiable {
        enum Kind { case mine(String), answer(String), draft(Draft), done(String), problem(String), file(URL) }
        let id = UUID()
        var kind: Kind
    }

    @Published private(set) var status: Status?
    @Published private(set) var messages: [Message] = [] { didSet { noteWaiting() } }
    /// Set while a card has no answer yet, for the widget. The server forgets a card after a while.
    private(set) var waitingUntil: Date?
    @Published private(set) var suggestions: [String] = []
    /// The talk goes on while other pages are open.
    @Published var callHidden = false
    @Published private(set) var thinking = false
    /// The card being saved right now.
    @Published private(set) var confirming: String?
    @Published private(set) var recording = false
    @Published private(set) var level = 0.0
    @Published private(set) var call: LiveCall?
    @Published private(set) var blocked: String?
    /// A widget or the Action button asked for the assistant.
    @Published var asked: AskWay?
    /// This person's chat with the owner, while the app is open.
    private(set) var ownerChat: String?
    @AppStorage("assistantLanguage") var language = ""

    /// What "yes", "usa" and "break it down" lean on, typed or spoken.
    var thread = AssistantThread()
    /// The country chosen on the year's page, "" for all of them. The page says so itself.
    var yearCountry = ""
    private var recorder: AVAudioRecorder?
    /// Set while the microphone starts, and cleared to call it off.
    @Published private var attempt: UUID?
    var starting: Bool { attempt != nil }
    private var player: AVAudioPlayer?
    private let reader = AVSpeechSynthesizer()
    private var meter: Task<Void, Never>?
    private var work: Task<Void, Never>?

    var locale: String {
        let known = status?.localeOptions.contains { $0.id == language } == true
        return known ? language : status?.defaultLocale ?? "en-US"
    }

    func load() async {
        do {
            let next = try JSONDecoder().decode(Status.self, from: try await Server.call("api/assistant/status"))
            status = next
            blocked = next.lockdown.active ? next.lockdown.message : nil
            if messages.isEmpty { suggestions = next.suggestions ?? [] }
        } catch let failure as Server.Failure where failure.status == 403 {
            blocked = failure.message
        } catch {}
    }

    func startOver() {
        work?.cancel()
        call?.end()
        stopSound()
        for message in messages { if case let .draft(draft) = message.kind { discard(draft.id) } }
        messages = []
        thread = AssistantThread()
        thinking = false
        suggestions = status?.suggestions ?? []
    }

    /// Nothing of the conversation stays after signing out.
    func forget() {
        try? FileManager.default.removeItem(at: Self.recordingFile)
        work?.cancel()
        call?.end()
        stopSound()
        messages = []
        suggestions = []
        thread = AssistantThread()
        status = nil
        blocked = nil
        ownerChat = nil
        thinking = false
        confirming = nil
    }

    // MARK: - Asking

    /// What is on the screen: the page and its country ("" for all), so an answer is for what they look at,
    /// and what they asked lately, so no question is offered twice.
    var around: (place: String, country: String, recent: [String]) {
        let ledger = LedgerStore.shared
        let asked = messages.compactMap { if case .mine(let text) = $0.kind { return String(text.prefix(300)) } else { return nil } }.suffix(10)
        if ledger.more { return ("more", "", Array(asked)) }
        switch ledger.tab {
        case .daily, .budget, .wallets: return ("daily", DailyStore.shared.sums.country ?? "", Array(asked))
        case .year where ledger.yearPage == .transactions: return ("transactions", UserDefaults.standard.string(forKey: "country") ?? "US", Array(asked))
        case .year: return ("dashboard", yearCountry, Array(asked))
        case .zakat: return ("more", "", Array(asked))
        }
    }

    /// Chips from a live talk, for when it is over.
    func offer(_ next: [String]) { suggestions = next }

    func ask(_ text: String) {
        let message = String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(4000))
        guard !message.isEmpty, !thinking, confirming == nil else { return }
        stopSound()
        if reply(message) { return }
        let around = self.around
        add(.mine(message))
        answer {
            let body = try SafeJSON.data(["message": message, "locale": self.locale, "today": "\(Day.today)",
                                          "place": around.place, "country": around.country, "recent": around.recent].merging(self.thread.sent) { $1 } as [String: Any])
            return try await Server.call("api/assistant/ask", method: "POST", json: String(decoding: body, as: UTF8.self), timeout: 60)
        }
    }

    /// A typed "yes" or "no" answers the card, but only one that is the last thing on
    /// screen. Changes that are hard to undo still need their own word typed on the card.
    private func reply(_ message: String) -> Bool {
        guard case .draft(let draft)? = messages.last?.kind else { return false }
        if messages.count > 1, case .draft = messages[messages.count - 2].kind { return false }
        let word = message.lowercased().trimmingCharacters(in: .punctuationCharacters.union(.whitespaces))
        if ["no", "cancel"].contains(word) { cancel(draft); return true }
        guard ["yes", "confirm", "save", "add"].contains(word), draft.mustType == nil else { return false }
        confirm(draft, typed: "")
        return true
    }

    private func answer(_ send: @escaping @MainActor () async throws -> Data) {
        thinking = true
        work = Task {
            do {
                let data = try await send()
                if Task.isCancelled { return }
                take(data)
            } catch {
                if Task.isCancelled { return }
                add(.problem(Self.words(error)))
            }
            thinking = false
        }
    }

    private func take(_ data: Data) {
        guard let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return add(.problem("The answer could not be read. Try again.")) }
        if let heard = json["transcript"] as? String { add(.mine(heard)) }
        let drafts = (json["drafts"] as? [[String: Any]] ?? []).compactMap(Draft.init)
        thread.take(json)
        // A card says everything the sentence above it would.
        if drafts.isEmpty, let answer = json["answer"] as? String { add(.answer(answer)) }
        drafts.forEach { add(.draft($0)) }
        suggestions = json["suggestions"] as? [String] ?? []
        if let sound = (json["audioBase64"] as? String).flatMap({ Data(base64Encoded: $0) }) { play(sound) }
        // Amounts are read by this iPhone itself, so no voice service gets them.
        if let words = json["say"] as? String, !words.isEmpty { read(words, json["sayLocale"] as? String ?? "en-US") }
    }

    /// What is said in a live talk goes above a card that still waits, so the card
    /// and its buttons stay the last thing on screen.
    func heard(_ kind: Message.Kind, since began: Int) {
        let card = messages.indices.first { if $0 >= began, case .draft = messages[$0].kind { return true } else { return false } }
        add(kind, at: card)
    }

    func add(_ kind: Message.Kind, at index: Int? = nil) {
        messages.insert(Message(kind: kind), at: index ?? messages.count)
    }

    static func words(_ error: Error) -> String {
        error is URLError ? "Could not reach the assistant. Check your connection and try again." : error.localizedDescription
    }

    func askOwner(_ message: String) async -> String? {
        struct Opened: Decodable { let sessionId: String }
        let words = message.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !words.isEmpty else { return nil }
        do {
            let opened: Opened = try await Server.post("api/assistant/live/escalate", ["message": words, "locale": locale])
            ownerChat = opened.sessionId
            return opened.sessionId
        } catch {
            add(.problem(Self.words(error)))
            return nil
        }
    }

    // MARK: - Cards

    func confirm(_ draft: Draft, typed: String) {
        guard confirming == nil else { return }
        confirming = draft.id
        Task {
            defer { confirming = nil }
            // A tap, or a typed yes, is not enough: the phone's owner has to agree.
            guard await AppLock.shared.approve(draft.preview.isEmpty ? draft.title : draft.preview) else {
                call?.tell("The member did not approve the card. Nothing is saved, and the card still waits.")
                return add(.problem("Not saved. \(Biometry.now.orPasscode) is needed to confirm."))
            }
            do {
                var body: [String: Any] = ["id": draft.id, "checksum": draft.checksum, "expectedUpdatedAt": LedgerStore.shared.updatedAt,
                                           "country": around.country, "recent": around.recent, "today": "\(Day.today)"]
                if draft.mustType != nil { body["typedConfirm"] = typed }
                let text = String(decoding: try SafeJSON.data(body), as: UTF8.self)
                let data = try await Server.call("api/assistant/draft/confirm", method: "POST", json: text, timeout: 40)
                let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
                replace(draft.id, with: .done(LedgerStore.shared.core.plain(json["summary"] as? String ?? "Saved.")))
                call?.tell("The member confirmed the card. It is done and saved.")
                if let warning = json["warning"] as? String { add(.problem(warning)) }
                if let file = json["download"] as? [String: Any] { keep(file, draft.intent["payload"] as? [String: Any] ?? [:]) }
                suggestions = json["suggestions"] as? [String] ?? []
                if json["daily"] as? Bool == true { await DailyStore.shared.refresh() }
                await LedgerStore.shared.changedElsewhere()
            } catch let failure as Server.Failure where failure.status == 409 {
                call?.tell("The change was not saved, because someone else just saved a change. The card still waits.")
                await LedgerStore.shared.refresh()
                add(.problem("Someone else just saved a change. Nothing was saved. Check the card, then confirm again."))
            } catch {
                call?.tell("The change was not saved. The reason is on the screen.")
                add(.problem("Not saved. \(Self.words(error))"))
            }
        }
    }

    func cancel(_ draft: Draft) {
        guard confirming == nil else { return }
        replace(draft.id, with: .done("Cancelled. Nothing was saved."))
        call?.tell("The member cancelled the card. Nothing is saved.")
        // They were about the card that just went.
        suggestions = []
        discard(draft.id, thenOffer: true)
    }

    /// Swaps the card for one with the corrected details. Still nothing saved.
    func correct(_ draft: Draft, values: [String: String]) async throws {
        var intent = draft.intent
        var payload = intent["payload"] as? [String: Any] ?? [:]
        for field in draft.form {
            guard let value = values[field.name], value != field.value else { continue }
            let next: Any = field.type == "number" ? EntryForm.amount(value) ?? 0 : value.trimmingCharacters(in: .whitespaces)
            // Which list an entry belongs to sits beside its details.
            if field.name == "kind" { intent["kind"] = next } else { payload[field.name] = next }
        }
        intent["payload"] = payload
        let text = String(decoding: try SafeJSON.data(["intent": intent]), as: UTF8.self)
        let data = try await Server.call("api/assistant/draft", method: "POST", json: text)
        let json = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        guard let next = (json?["draft"] as? [String: Any]).flatMap(Draft.init) else { throw Problem("That could not be changed. Try again.") }
        replace(draft.id, with: .draft(next))
        discard(draft.id)
    }

    private func replace(_ id: String, with kind: Message.Kind) {
        defer { call?.cardsChanged() }
        guard let index = messages.firstIndex(where: { if case let .draft(draft) = $0.kind { return draft.id == id } else { return false } }) else { return }
        messages[index].kind = kind
        // In a live talk the outcome is the newest thing, unless another card waits.
        if case .done = kind, let call, index >= call.began {
            let done = messages.remove(at: index)
            let next = messages.indices.first { if $0 >= call.began, case .draft = messages[$0].kind { return true } else { return false } }
            messages.insert(done, at: next ?? messages.count)
        }
    }

    private func discard(_ id: String, thenOffer: Bool = false) {
        struct Cancelled: Decodable { let suggestions: [String]? }
        let around = self.around, count = messages.count
        Task {
            let done: Cancelled? = try? await Server.post("api/assistant/draft/cancel", ["id": id, "country": around.country, "recent": around.recent, "today": "\(Day.today)"])
            // Not over something newer: another question may have been asked meanwhile.
            if thenOffer, !thinking, messages.count == count { suggestions = done?.suggestions ?? [] }
        }
    }

    /// A backup or export, ready to share. Deleted at sign-out.
    private func keep(_ file: [String: Any], _ choices: [String: Any]) {
        guard let content = file["content"] as? String, let name = file["filename"] as? String else { return }
        Task {
            do {
                // The server sends a web page for a PDF and an old format for Excel; the app makes both itself.
                let kind = file["mimeType"] as? String ?? ""
                let year = choices["yearId"].map { "\($0)" } ?? LedgerStore.shared.year
                if kind.contains("excel") {
                    add(.file(try Files.workbook(year)))
                } else if kind.contains("html") {
                    add(.file(try await Files.report(choices.merging(["yearId": year]) { $1 }, name: year)))
                } else {
                    add(.file(try Files.write(Data(content.utf8), name)))
                }
            } catch { add(.problem("The file could not be made. \(error.localizedDescription)")) }
        }
    }

    // MARK: - Push to talk

    private nonisolated static let recordingFile = FileManager.default.temporaryDirectory.appendingPathComponent("question.m4a")

    func record() {
        guard !recording, !starting, !thinking, call == nil else { return }
        stopSound()
        let attempt = UUID()
        self.attempt = attempt
        Task {
            defer { if self.attempt == attempt { self.attempt = nil } }
            guard await AVAudioApplication.requestRecordPermission() else {
                return add(.problem("The microphone is off for Barakah. Turn it on in the iPhone's Settings."))
            }
            do {
                guard self.attempt == attempt else { return }
                let recorder = try await Self.startRecorder()
                // Called off while the microphone was starting: it must not stay on.
                guard self.attempt == attempt else {
                    recorder.stop()
                    try? FileManager.default.removeItem(at: Self.recordingFile)
                    return Microphone.release()
                }
                self.recorder = recorder
                recording = true
                meter = Task {
                    while !Task.isCancelled, let recorder = self.recorder {
                        recorder.updateMeters()
                        self.level = pow(10, Double(recorder.averagePower(forChannel: 0)) / 20) * 3
                        // A minute is the most one question can be.
                        if !recorder.isRecording { return self.sendRecording() }
                        try? await Task.sleep(for: .milliseconds(50))
                    }
                }
            } catch { add(.problem(error.localizedDescription)) }
        }
    }

    private nonisolated static func startRecorder() async throws -> AVAudioRecorder {
        try await Microphone.run {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetoothHFP])
            try session.setActive(true)
            let recorder = try AVAudioRecorder(url: recordingFile, settings: [
                AVFormatIDKey: kAudioFormatMPEG4AAC, AVSampleRateKey: 24000, AVNumberOfChannelsKey: 1,
            ])
            recorder.isMeteringEnabled = true
            guard recorder.record(forDuration: 60) else { throw Problem("The microphone could not start.") }
            return recorder
        }
    }

    func sendRecording() {
        guard recording, let recorder else { return }
        let seconds = recorder.currentTime
        let ended = !recorder.isRecording
        finishRecording()
        defer { try? FileManager.default.removeItem(at: Self.recordingFile) }
        guard ended || seconds > 0.4, let audio = try? Data(contentsOf: Self.recordingFile) else { return }
        let edge = "barakah-\(UUID().uuidString)"
        var body = Data()
        let around = self.around
        let recent = (try? SafeJSON.data(around.recent)).map { String(decoding: $0, as: UTF8.self) } ?? ""
        for (name, value) in ["locale": locale, "today": "\(Day.today)", "place": around.place, "country": around.country, "recent": recent, "aloud": "1"].merging(thread.sent, uniquingKeysWith: { $1 }) where !value.isEmpty {
            body.append(Data("--\(edge)\r\nContent-Disposition: form-data; name=\"\(name)\"\r\n\r\n\(value)\r\n".utf8))
        }
        body.append(Data("--\(edge)\r\nContent-Disposition: form-data; name=\"audio\"; filename=\"utterance.mp4\"\r\nContent-Type: audio/mp4\r\n\r\n".utf8))
        body.append(audio)
        body.append(Data("\r\n--\(edge)--\r\n".utf8))
        answer { try await Server.call("api/assistant/voice/turn", method: "POST", upload: (body, "multipart/form-data; boundary=\(edge)"), timeout: 60) }
    }

    func cancelRecording() {
        attempt = nil
        guard recording else { return }
        finishRecording()
        try? FileManager.default.removeItem(at: Self.recordingFile)
    }

    private func finishRecording() {
        meter?.cancel()
        recorder?.stop()
        recorder = nil
        recording = false
        level = 0
        Microphone.release()
    }

    private func read(_ words: String, _ language: String) {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        let speech = AVSpeechUtterance(string: words)
        speech.voice = Reader.best(language)
        reader.speak(speech)
    }

    private func play(_ sound: Data) {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        player = try? AVAudioPlayer(data: sound)
        player?.play()
    }

    func stopSound() {
        cancelRecording()
        player?.stop()
        player = nil
        reader.stopSpeaking(at: .immediate)
    }

    // MARK: - Live talk

    private func noteWaiting() {
        let open = messages.contains { if case .draft = $0.kind { return true } else { return false } }
        guard open != (waitingUntil != nil) else { return }
        waitingUntil = open ? Date().addingTimeInterval(10 * 60) : nil
        LedgerStore.shared.updateWidgets()
    }

    /// The change this talk is waiting to have confirmed.
    var waitingCard: Draft? {
        guard let call else { return nil }
        return messages.dropFirst(call.began).lazy.compactMap { if case let .draft(draft) = $0.kind { return draft } else { return nil } }.last
    }

    /// Confirm was pressed on the island. Any app or page can open that link, so it only
    /// brings the card forward: the change is saved by the Confirm button here, after Face ID.
    func showPending() { callHidden = false }

    func startCall() {
        guard call == nil, !thinking else { return }
        stopSound()
        let call = LiveCall(assistant: self)
        self.call = call
        callHidden = false
        Task {
            await call.start()
        }
    }

    func callEnded(_ ended: LiveCall, problem: String?) {
        guard call === ended else { return }
        call = nil
        if let problem { add(.problem(problem)) }
    }

    /// Leaving the app stops a recording. A live talk goes on, as a phone call does, and shows in
    /// the Dynamic Island, until the phone is locked (LiveCall) or two quiet minutes pass.
    func leave() {
        stopSound()
    }
}
