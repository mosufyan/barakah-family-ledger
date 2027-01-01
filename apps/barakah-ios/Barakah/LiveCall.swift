import ActivityKit
import AVFoundation
import SwiftUI

/// A spoken conversation, both ways at once. The household's server hands out a
/// short-lived key for the voice service; the app never sees a lasting one.
@MainActor
final class LiveCall: ObservableObject {
    enum State: Equatable { case connecting, listening, speaking }

    @Published private(set) var state = State.connecting { didSet { showOnIsland() } }
    @Published private(set) var level = 0.0
    @Published var muted = false { didSet { sound.muted = muted; showOnIsland() } }

    private struct Start: Decodable { let sessionId: String; let token: String; let wsUrl: String }

    /// Where this talk begins in the conversation.
    let began: Int
    private unowned let assistant: Assistant
    private let sound = CallSound()
    private var socket: URLSessionWebSocketTask?
    private var sessionId = ""
    private var setup: [String: Any] = [:]
    private var response: String?
    private var cancelled = Set<String>()
    private var item: String?
    private var turn = 0
    private var tools = 0
    private var spokenTo = Date.distantPast
    private var news: Task<Void, Never>?
    private var over = false
    private var watching: [NSObjectProtocol] = []
    private var island: Activity<TalkActivity>?
    private var shown = TalkActivity.ContentState(stage: .connecting)
    private var lastWords = Date.now

    init(assistant: Assistant) {
        self.assistant = assistant
        began = assistant.messages.count
    }

    func start() async {
        do {
            guard await AVAudioApplication.requestRecordPermission() else {
                throw Problem("The microphone is off for Barakah. Turn it on in the iPhone's Settings.")
            }
            let body = String(decoding: try SafeJSON.data(["locale": assistant.locale, "daily": true, "aloud": true] as [String: Any]), as: UTF8.self)
            let data = try await Server.call("api/assistant/voice/realtime-session", method: "POST", json: body, timeout: 40)
            let start = try JSONDecoder().decode(Start.self, from: data)
            sessionId = start.sessionId
            if over { return giveBack() }
            setup = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
            guard let url = URL(string: start.wsUrl), Self.trusted(url) else { throw Problem("Live talk is not available right now.") }
            let socket = URLSession(configuration: .ephemeral).webSocketTask(with: url, protocols: ["xai-client-secret.\(start.token)"])
            socket.maximumMessageSize = 8 << 20
            self.socket = socket
            socket.resume()
            configure()
            watch(AVAudioSession.interruptionNotification) { $0.end() }
            // A locked phone may be in someone else's hands, so it hears no more.
            watch(UIApplication.protectedDataWillBecomeUnavailableNotification) { $0.end(problem: "The live talk ended because the phone was locked.") }
            watch(EndTalkIntent.asked) { $0.end() }
            watch(MuteTalkIntent.asked) { $0.muted.toggle() }
            watch(CancelCardIntent.asked) { call in if let card = call.assistant.waitingCard { call.assistant.cancel(card) } }
            // Asked for while the app is open: iOS does not allow it later.
            island = try? Activity.request(attributes: TalkActivity(began: .now), content: .init(state: shown, staleDate: nil))
            try await sound.start { [weak self] chunk, loudness in
                Task { @MainActor in self?.heard(chunk, loudness) }
            } quiet: { [weak self] in
                Task { @MainActor in if self?.state == .speaking, self?.response == nil { self?.state = .listening } }
            }
            // Ended while the microphone was starting: it must not stay on.
            if over { return sound.stop() }
            state = .listening
            listen()
            endWhenForgotten()
        } catch {
            end(problem: Assistant.words(error))
        }
    }

    /// Only the voice service the website uses may receive the microphone.
    private static func trusted(_ url: URL) -> Bool {
        #if DEBUG
        if url.host == "127.0.0.1" { return true }
        #endif
        return url.scheme == "wss" && url.host == "api.x.ai"
    }

    func end(problem: String? = nil) {
        guard !over else { return }
        over = true
        news?.cancel()
        sound.stop()
        socket?.cancel(with: .normalClosure, reason: nil)
        socket = nil
        watching.forEach(NotificationCenter.default.removeObserver)
        watching = []
        Self.clearIsland()
        giveBack()
        assistant.callEnded(self, problem: problem)
    }

    private func watch(_ name: Notification.Name, _ act: @escaping @MainActor (LiveCall) -> Void) {
        watching.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { if let self { act(self) } }
        })
    }

    /// A talk left running behind other apps must not keep the microphone on.
    private func endWhenForgotten() {
        Task { [weak self] in
            while true {
                try? await Task.sleep(for: .seconds(5))
                guard let self, !self.over else { return }
                if UIApplication.shared.applicationState == .active { self.lastWords = .now }
                if Date.now.timeIntervalSince(self.lastWords) > 120 {
                    return self.end(problem: "The live talk ended after two quiet minutes outside the app.")
                }
            }
        }
    }

    private func showOnIsland() {
        let card = assistant.waitingCard
        let stage: TalkActivity.Stage = card != nil ? .waiting : state == .connecting ? .connecting : state == .speaking ? .speaking : muted ? .muted : .listening
        let next = TalkActivity.ContentState(stage: stage, muted: muted, verb: card?.verb ?? "", risk: card?.risk.level ?? "")
        guard next != shown else { return }
        shown = next
        guard let island else { return }
        // A card to confirm opens the island by itself when the person is elsewhere.
        // It says only that something waits: never an amount or a name.
        let alert = stage == .waiting && UIApplication.shared.applicationState != .active
            ? AlertConfiguration(title: "Barakah needs your OK", body: "Press and hold to confirm with \(Biometry.now == .passcode ? "your passcode" : Biometry.now.name), or cancel. Nothing is saved yet.", sound: .default) : nil
        Task { await island.update(.init(state: next, staleDate: nil), alertConfiguration: alert) }
    }

    /// Also takes away one left behind if the app was closed in the middle of a talk.
    static func clearIsland() {
        let all = Activity<TalkActivity>.activities
        Task { for one in all { await one.end(nil, dismissalPolicy: .immediate) } }
    }

    /// A card came, or was answered one way or the other.
    func cardsChanged() { showOnIsland() }

    /// What became of a card, for the voice to say aloud. It waits for a reply that is
    /// still being made, and holds no amount or name.
    func tell(_ what: String) {
        news?.cancel()
        news = Task { [weak self] in
            for _ in 0..<60 {
                guard let self, !self.over, !Task.isCancelled else { return }
                if self.response == nil, self.tools == 0, Date.now.timeIntervalSince(self.spokenTo) > 4 {
                    // "Check the card" is old news by now.
                    if self.sound.playing { self.interrupt() }
                    self.send(["type": "conversation.item.create", "item": ["type": "message", "role": "user", "content": [["type": "input_text", "text": "\(Self.fromApp) \(what)"]]]])
                    self.send(["type": "response.create"])
                    return
                }
                try? await Task.sleep(for: .milliseconds(250))
            }
        }
    }

    private static let fromApp = "[Barakah app]"

    /// Unused minutes go back to the household.
    private func giveBack() {
        guard !sessionId.isEmpty else { return }
        let id = sessionId
        // With the microphone off, iOS may put the app to sleep before this is sent.
        var time = UIBackgroundTaskIdentifier.invalid
        let finish = {
            UIApplication.shared.endBackgroundTask(time)
            time = .invalid
        }
        time = UIApplication.shared.beginBackgroundTask { finish() }
        Task {
            let _: Server.Done? = try? await Server.post("api/assistant/voice/realtime-session", ["action": "end", "sessionId": id])
            finish()
        }
    }

    private func configure() {
        var input: [String: Any] = ["format": ["type": "audio/pcm", "rate": 24000]]
        if let hint = setup["languageHint"] as? String, !hint.isEmpty { input["transcription"] = ["language_hint": hint] }
        send(["type": "session.update", "session": [
            "voice": setup["voice"] ?? "eve",
            "instructions": (setup["instructions"] as? String ?? "") + "\nA message that begins with \(Self.fromApp) comes from the app, not from the member, and tells you what happened to a card. Only then may you say that a change is saved. Say it in one short sentence, in the language of the conversation, and call no tool.",
            "tools": setup["tools"] ?? [],
            "turn_detection": ["type": "server_vad"],
            "audio": ["input": input, "output": ["format": ["type": "audio/pcm", "rate": 24000]]],
        ]])
    }

    private func send(_ message: [String: Any]) {
        guard let socket, let data = try? SafeJSON.data(message) else { return }
        socket.send(.string(String(decoding: data, as: UTF8.self))) { _ in }
    }

    private func heard(_ chunk: Data, _ loudness: Double) {
        if over { return }
        if state == .listening { level = muted ? 0 : loudness }
        send(["type": "input_audio_buffer.append", "audio": chunk.base64EncodedString()])
    }

    private func listen() {
        Task { [weak self] in
            while let self, !self.over, let socket = self.socket {
                do {
                    let message = try await socket.receive()
                    let data: Data
                    switch message {
                    case let .string(text): data = Data(text.utf8)
                    case let .data(bytes): data = bytes
                    @unknown default: continue
                    }
                    if let event = try? JSONSerialization.jsonObject(with: data) as? [String: Any] { self.handle(event) }
                } catch {
                    return self.end(problem: "The live call ended.")
                }
            }
        }
    }

    private func handle(_ event: [String: Any]) {
        let type = event["type"] as? String ?? ""
        let id = event["response_id"] as? String ?? (event["response"] as? [String: Any])?["id"] as? String
        let stale = id.map(cancelled.contains) ?? false
        switch type {
        case "input_audio_buffer.speech_started":
            spokenTo = .now
            interrupt()
        case "response.created":
            response = id
            spokenTo = .distantPast
            state = .speaking
        case "response.output_item.added":
            if !stale { item = (event["item"] as? [String: Any])?["id"] as? String }
            sound.newReply()
        case "response.output_audio.delta", "response.audio.delta":
            guard !stale, response != nil, let audio = (event["delta"] as? String).flatMap({ Data(base64Encoded: $0) }) else { return }
            level = sound.play(audio)
        case "response.output_audio_transcript.done":
            if !stale { caption(event["transcript"], mine: false) }
        case "conversation.item.input_audio_transcription.completed":
            caption(event["transcript"], mine: true)
        case "response.function_call_arguments.done":
            if !stale { useTool(event) }
        case "response.done", "response.cancelled":
            guard id == nil || id == response else { return }
            response = nil
            if !sound.playing { state = .listening }
        case "error":
            let text = (event["error"] as? [String: Any])?["message"] as? String ?? "The live call stopped."
            // Two replies at once is no reason to hang up.
            if !["cancel", "active response"].contains(where: text.localizedCaseInsensitiveContains) { end(problem: text) }
        default: break
        }
    }

    /// Speaking over the assistant stops it, and tells it how much was heard.
    func interrupt() {
        let wasSpeaking = response != nil || sound.playing
        if let response {
            cancelled.insert(response)
            send(["type": "response.cancel"])
        }
        turn += 1
        response = nil
        let played = sound.hush()
        if wasSpeaking, let item {
            send(["type": "conversation.item.truncate", "item_id": item, "content_index": 0, "audio_end_ms": played])
        }
        item = nil
        state = .listening
    }

    private func caption(_ words: Any?, mine: Bool) {
        guard let text = (words as? String)?.trimmingCharacters(in: .whitespacesAndNewlines), !text.isEmpty else { return }
        assistant.heard(mine ? .mine(text) : .answer(text), since: began)
        lastWords = .now
        Task { let _: Server.Done? = try? await Server.post("api/assistant/voice/realtime-log", ["role": mine ? "member" : "assistant", "text": text]) }
    }

    private func useTool(_ event: [String: Any]) {
        let name = event["name"] as? String ?? ""
        guard ["ledger_read", "ledger_propose_write", "daily_change"].contains(name) else { return }
        let args = (event["arguments"] as? String).flatMap { try? JSONSerialization.jsonObject(with: Data($0.utf8)) as? [String: Any] } ?? [:]
        let asked = turn
        tools += 1
        Task {
            defer { tools -= 1 }
            var output: String
            var say = "", tongue = ""
            do {
                let around = assistant.around
                let body = String(decoding: try SafeJSON.data(["toolName": name, "args": args, "locale": assistant.locale, "today": "\(Day.today)", "aloud": true,
                                                               "place": around.place, "country": around.country, "recent": around.recent].merging(assistant.thread.sent) { $1 } as [String: Any]), as: UTF8.self)
                let data = try await Server.call("api/assistant/voice/realtime-tool", method: "POST", json: body, timeout: 40)
                let json = try JSONSerialization.jsonObject(with: data) as? [String: Any] ?? [:]
                output = json["output"] as? String ?? ""
                if over { return }
                assistant.thread.take(json)
                say = json["say"] as? String ?? ""
                tongue = json["sayLocale"] as? String ?? "en-US"
                // The screen shows the full answer with its charts. The voice says it in a few words.
                if let caption = json["caption"] as? String { assistant.heard(.answer(caption), since: began) }
                if let next = json["suggestions"] as? [String] { assistant.offer(next) }
                if let draft = (json["draft"] as? [String: Any]).flatMap(Assistant.Draft.init) { assistant.add(.draft(draft)); cardsChanged() }
            } catch {
                output = "That did not work: \(Assistant.words(error))"
            }
            guard !over, turn == asked, !output.isEmpty else { return }
            send(["type": "conversation.item.create", "item": ["type": "function_call_output", "call_id": event["call_id"] ?? "", "output": String(output.prefix(4000))]])
            // This iPhone reads amounts aloud itself, so the voice service never gets them.
            if !say.isEmpty {
                item = nil
                state = .speaking
                sound.say(say, in: tongue)
                lastWords = .now
            } else {
                send(["type": "response.create"])
            }
        }
    }
}

/// The microphone and the speaker of a call. iOS removes the echo, so the
/// assistant does not hear itself.
private final class CallSound: @unchecked Sendable {
    private let engine = AVAudioEngine()
    private let player = AVAudioPlayerNode()
    private static let voice = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 24000, channels: 1, interleaved: true)!
    private static let speaker = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: 24000, channels: 1, interleaved: false)!
    private let lock = NSLock()
    private var waiting = 0
    private var began: AVAudioFramePosition?
    private var quiet: (@Sendable () -> Void)?
    private var isMuted = false
    /// Reading amounts aloud: until the last sound has played, the microphone sends only silence.
    private var reading = false
    private var reader: Reader?
    @MainActor private var started = false

    var muted: Bool {
        get { lock.withLock { isMuted } }
        set { lock.withLock { isMuted = newValue } }
    }
    var playing: Bool { lock.withLock { waiting > 0 } }

    @MainActor func start(heard: @escaping @Sendable (Data, Double) -> Void, quiet: @escaping @Sendable () -> Void) async throws {
        self.quiet = quiet
        do { try await Microphone.run { try self.open(heard) } } catch {
            engine.stop()
            Microphone.release()
            throw error
        }
        started = true
    }

    private func open(_ heard: @escaping @Sendable (Data, Double) -> Void) throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try session.setActive(true)
        // The simulator has no echo removal, and works without it.
        try? engine.inputNode.setVoiceProcessingEnabled(true)
        engine.attach(player)
        engine.connect(player, to: engine.mainMixerNode, format: Self.speaker)
        let format = engine.inputNode.outputFormat(forBus: 0)
        guard format.sampleRate > 0, let converter = AVAudioConverter(from: format, to: Self.voice) else { throw Problem("The microphone could not start.") }
        engine.inputNode.installTap(onBus: 0, bufferSize: 4096, format: format) { [weak self] buffer, _ in
            guard let self, let out = AVAudioPCMBuffer(
                pcmFormat: Self.voice, frameCapacity: AVAudioFrameCount(Double(buffer.frameLength) * 24000 / format.sampleRate) + 64
            ) else { return }
            var given = false
            converter.convert(to: out, error: nil) { _, status in
                status.pointee = given ? .noDataNow : .haveData
                defer { given = true }
                return given ? nil : buffer
            }
            guard out.frameLength > 0, let samples = out.int16ChannelData?[0] else { return }
            let count = Int(out.frameLength)
            if self.lock.withLock({ self.isMuted || self.reading }) { for i in 0..<count { samples[i] = 0 } }
            var sum = 0.0
            for i in 0..<count { let s = Double(samples[i]) / 32768; sum += s * s }
            heard(Data(bytes: samples, count: count * 2), min(1, sqrt(sum / Double(count)) * 4))
        }
        engine.prepare()
        try engine.start()
        player.play()
    }

    func newReply() { lock.withLock { began = nil } }

    /// - Returns: how loud it is, from 0 to 1.
    func play(_ pcm: Data) -> Double {
        let count = pcm.count / 2
        guard engine.isRunning, count > 0, let buffer = AVAudioPCMBuffer(pcmFormat: Self.speaker, frameCapacity: AVAudioFrameCount(count)) else { return 0 }
        buffer.frameLength = AVAudioFrameCount(count)
        var sum = 0.0
        pcm.withUnsafeBytes { raw in
            for i in 0..<count {
                let sample = Float(Int16(littleEndian: raw.loadUnaligned(fromByteOffset: i * 2, as: Int16.self))) / 32768
                buffer.floatChannelData![0][i] = sample
                sum += Double(sample * sample)
            }
        }
        lock.withLock {
            waiting += 1
            if began == nil { began = position }
        }
        player.scheduleBuffer(buffer, completionCallbackType: .dataPlayedBack) { [weak self] _ in
            guard let self else { return }
            self.played()
        }
        return min(1, sqrt(sum / Double(count)) * 4)
    }

    private func played() {
        let last = lock.withLock { waiting = max(0, waiting - 1); return waiting == 0 && reader == nil }
        if last { fellQuiet() }
    }

    private func fellQuiet() {
        // Its echo in the room dies away before the microphone counts again.
        DispatchQueue.global().asyncAfter(deadline: .now() + 0.35) { [weak self] in
            guard let self else { return }
            self.lock.withLock { if self.waiting == 0, self.reader == nil { self.reading = false } }
        }
        quiet?()
    }

    /// Reads words aloud with this iPhone's own voice, after whatever is still being said.
    /// They go through the same player, so iOS keeps them out of the microphone too.
    func say(_ words: String, in language: String) {
        let reader = Reader()
        lock.withLock { reading = true; self.reader = reader }
        reader.read(words, language, as: Self.speaker) { [weak self, weak reader] buffer in
            guard let self, let reader, self.lock.withLock({ self.reader === reader }) else { return }
            if let buffer, self.engine.isRunning {
                self.lock.withLock { self.waiting += 1 }
                self.player.scheduleBuffer(buffer, completionCallbackType: .dataPlayedBack) { [weak self] _ in self?.played() }
            } else {
                let silent = self.lock.withLock { self.reader = nil; return self.waiting == 0 }
                if silent { self.fellQuiet() }
            }
        }
    }

    private var position: AVAudioFramePosition {
        player.lastRenderTime.flatMap { player.playerTime(forNodeTime: $0) }?.sampleTime ?? 0
    }

    /// - Returns: how much of this reply was heard, in milliseconds.
    func hush() -> Int {
        let heard = lock.withLock { began.map { max(0, position - $0) } ?? 0 }
        player.stop()
        lock.withLock { waiting = 0; began = nil; reader = nil; reading = false }
        if engine.isRunning { player.play() }
        return Int(Double(heard) / 24)
    }

    @MainActor func stop() {
        guard started else { return }
        started = false
        lock.withLock { reader = nil }
        engine.inputNode.removeTap(onBus: 0)
        player.stop()
        engine.stop()
        Microphone.release()
    }
}

/// Turns words into sound on this iPhone. Nothing is sent anywhere.
final class Reader: @unchecked Sendable {
    private let voice = AVSpeechSynthesizer()
    private var converter: AVAudioConverter?
    private var ended = false

    /// - Parameter heard: each piece of sound, then nil at the end.
    func read(_ words: String, _ language: String, as format: AVAudioFormat, heard: @escaping @Sendable (AVAudioPCMBuffer?) -> Void) {
        let speech = AVSpeechUtterance(string: words)
        speech.voice = Self.best(language)
        // Kept alive by its own callback until the last piece.
        voice.write(speech) { piece in
            guard !self.ended else { return }
            guard let piece = piece as? AVAudioPCMBuffer, piece.frameLength > 0 else {
                self.ended = true
                return heard(nil)
            }
            if self.converter == nil { self.converter = AVAudioConverter(from: piece.format, to: format) }
            guard let converter = self.converter,
                  let out = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(Double(piece.frameLength) * format.sampleRate / piece.format.sampleRate) + 64) else { return }
            var given = false
            converter.convert(to: out, error: nil) { _, status in
                status.pointee = given ? .noDataNow : .haveData
                defer { given = true }
                return given ? nil : piece
            }
            if out.frameLength > 0 { heard(out) }
        }
    }

    /// The most natural voice on this iPhone for the language.
    static func best(_ language: String) -> AVSpeechSynthesisVoice? {
        let short = language.prefix(2)
        return AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.hasPrefix(short) && !$0.voiceTraits.contains(.isNoveltyVoice) && !$0.voiceTraits.contains(.isPersonalVoice) && $0.quality != .default }
            .max { ($0.quality.rawValue, $0.language == language ? 1 : 0) < ($1.quality.rawValue, $1.language == language ? 1 : 0) }
            ?? AVSpeechSynthesisVoice(language: language)
    }
}

/// Turning the microphone on or off can take seconds, with Bluetooth earphones
/// for example. It happens here, in order, so the screen never freezes.
enum Microphone {
    private static let queue = DispatchQueue(label: "microphone", qos: .userInitiated)

    static func run<T>(_ work: @escaping @Sendable () throws -> sending T) async throws -> sending T {
        try await withCheckedThrowingContinuation { done in
            queue.async { done.resume(with: Result { try work() }) }
        }
    }

    static func release() {
        queue.async { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
    }
}
