import Foundation

/// The Admin console's words, answers and checks that need no screen, so they are tested on the Mac:
/// scripts/test-daily.sh. The words match the website's; scripts/check-console.mjs compares the two.
enum ConsoleRules {
    /// What each logged action means, in words.
    static let actionWords: [String: String] = [
        "authenticator_started": "Started setting up the console's authenticator", "authenticator_set": "Gave the console its own authenticator",
        "authenticator_refused": "A change to the console's authenticator was refused",
        "became_app_owner": "Became the Barakah admin", "alert-test": "Sent a test alert", "signed_in": "Signed in", "signed_out": "Signed out", "sign_in_failed": "A console sign-in failed",
        "start_made": "Made a start link", "start_used": "A start link started a household", "start_withdrawn": "Withdrew a start link",
        "request_dismissed": "Dismissed a request", "request_started": "Sent a start link for a request",
        "pause": "Paused the household", "resume": "Resumed the household", "pause-member": "Paused a person", "resume-member": "Resumed a person",
        "sign-out": "Signed people out", "require-setup": "Asked for a new authenticator", "features": "Changed what the household can use",
        "assistant-limits": "Changed the assistant's daily limit", "handover": "Arranged a handover", "stop-handover": "Stopped a handover",
        "handover_done": "The handover took place", "handover_stopped_by_owner": "The owner stopped the handover",
        "handover_stopped_member_left": "The handover stopped: the new owner left", "money_viewed": "Looked at the yearly totals",
        "family_viewed": "Looked at Family", "zakat_viewed": "Looked at Zakat", "daily_viewed": "Looked at a person's Daily",
        "family_added": "Added a line in Family", "family_changed": "Changed a line in Family", "family_removed": "Deleted a line in Family",
        "zakat_added": "Added a line in Zakat", "zakat_changed": "Changed a line in Zakat", "zakat_removed": "Deleted a line in Zakat",
        "daily_added": "Added a transaction in a person's Daily", "daily_changed": "Changed a transaction in a person's Daily", "daily_removed": "Deleted a transaction in a person's Daily",
        "family_asked": "Asked to see Family and Zakat", "daily_asked": "Asked to see a person's Daily",
        "console_asked": "Asked the assistant", "allowance": "Changed what the household's assistant may do",
        "app-assistant": "Changed the assistant for every household", "household-defaults": "Changed what every household has",
        "cloud-copy-started": "Started a copy to the new server", "cloud-copy": "Copied everything to the new server", "cloud-copy-failed": "A copy to the new server did not finish",
    ]

    /// What each security event means, in words.
    static let eventWords: [String: String] = [
        "login_failed": "Failed sign-in", "mfa_failed": "Wrong authenticator code", "passkey_failed": "Passkey that did not match", "password_failed": "Wrong password while signed in", "passkey_added": "Passkey added", "passkey_removed": "Passkey removed",
        "app_owner_action": "Barakah admin action", "grant_given": "Help given", "grant_stopped": "Help stopped",
        "family_view_given": "Family opened to look", "family_edit_given": "Family opened to change", "daily_view_given": "A Daily opened to look", "daily_edit_given": "A Daily opened to change",
        "family_access_stopped": "Access to Family stopped", "daily_access_stopped": "Access to a Daily stopped",
        "recovery_key_made": "Recovery key made", "recovery_key_used": "Recovery key used",
        "recovery_key_failed": "Recovery key failed", "mfa_reset_by_owner": "Authenticator reset by owner",
    ]

    static let useWords: [String: String] = [
        "draft_confirmed": "Confirmed changes", "question": "Questions asked", "voice": "Questions asked aloud", "llm": "Smart answers",
        "live": "Chats with the owner started", "s2s_session": "Live voice calls", "s2s_minutes": "Minutes on live voice calls",
    ]

    /// A kind with no words of its own is still shown as words, never as its code name.
    static func plain(_ kind: String) -> String {
        let words = kind.split(whereSeparator: { $0 == "_" || $0 == "-" }).joined(separator: " ")
        return words.isEmpty ? "Other" : words.prefix(1).uppercased() + words.dropFirst()
    }
    static func action(_ kind: String) -> String { actionWords[kind] ?? plain(kind) }
    static func event(_ kind: String) -> String { eventWords[kind] ?? plain(kind) }
    static func use(_ kind: String) -> String { useWords[kind] ?? plain(kind) }

    struct Feature { let id, title, about, icon, color: String }
    /// What a household may have, in the order the console shows it.
    static let features = [
        Feature(id: "assistant", title: "Assistant", about: "Everything else here needs this.", icon: "bubble.left.and.text.bubble.right.fill", color: "#2F8F83"),
        Feature(id: "smart", title: "Smart answers", about: "Grok or Claude reads most of what people ask, so Barakah understands more ways of asking. Each person must also turn it on. Costs money each time it helps.", icon: "sparkles", color: "#8C6BB8"),
        Feature(id: "aloud", title: "Ask aloud", about: "Speak a question, hear the answer.", icon: "mic.fill", color: "#4A7FB5"),
        Feature(id: "live", title: "Live talk", about: "A spoken conversation. Costs the most.", icon: "waveform", color: "#C0577E"),
        Feature(id: "shares", title: "Sharing files", about: "Sending a year or a report to someone by link.", icon: "square.and.arrow.up.fill", color: "#C27A2C"),
    ]

    struct Limit { let id, title: String; let max: Int }
    /// Each daily limit for one person, and the highest the app allows.
    static let limits = [
        Limit(id: "questions", title: "Questions", max: 200), Limit(id: "smart", title: "Smart answers", max: 100),
        Limit(id: "chats", title: "Chats with the owner", max: 50), Limit(id: "aloud", title: "Questions aloud", max: 50),
        Limit(id: "liveTalks", title: "Live talks", max: 20), Limit(id: "liveMinutes", title: "Live talk minutes", max: 120),
    ]

    struct Language { let id, title: String }
    static let languages = [
        Language(id: "en-US", title: "English (US)"), Language(id: "en-GB", title: "English (UK)"), Language(id: "hi-IN", title: "Hindi"), Language(id: "te-IN", title: "Telugu"),
        Language(id: "kn-IN", title: "Kannada"), Language(id: "ta-IN", title: "Tamil"), Language(id: "ur-IN", title: "Urdu"), Language(id: "ar-SA", title: "Arabic"),
    ]

    /// Each AI service, and the name of the secret its key is kept under on the server.
    static let services = [("grok", "Grok", "GROK_API_KEY"), ("claude", "Claude", "ANTHROPIC_API_KEY")]
    static let modelLength = 64, messageLength = 300, questionLength = 1000

    /// How long the console may stay signed in while its owner fetches a code from another app.
    static let awaySeconds: TimeInterval = 3 * 60
    static func awayTooLong(since left: Date?, now: Date = .now) -> Bool {
        guard let left else { return false }
        let away = now.timeIntervalSince(left)
        // A clock set back while away must not keep it open.
        return away < 0 || away > awaySeconds
    }

    /// The key in groups of four, as authenticator apps show it.
    static func grouped(_ secret: String) -> String {
        stride(from: 0, to: secret.count, by: 4).map { String(secret.dropFirst($0).prefix(4)) }.joined(separator: " ")
    }

    /// Whether the name typed to confirm is the household's. The iPhone's keyboard types curly quotes by itself.
    static func typed(_ text: String, matches name: String) -> Bool {
        func plain(_ s: String) -> String {
            s.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "\u{2019}", with: "'").replacingOccurrences(of: "\u{2018}", with: "'")
                .replacingOccurrences(of: "\u{201C}", with: "\"").replacingOccurrences(of: "\u{201D}", with: "\"")
        }
        return !plain(name).isEmpty && plain(text) == plain(name)
    }

    static func ago(_ when: Date?, now: Date = .now) -> String {
        guard let when else { return "Never" }
        let days = Int((now.timeIntervalSince(when) / 86_400).rounded(.down))
        return days <= 0 ? "Today" : days == 1 ? "Yesterday" : "\(days) days ago"
    }

    static func share(_ part: Int, of whole: Int) -> String { whole > 0 ? "\(Int((Double(part) * 100 / Double(whole)).rounded()))%" : "None" }

    /// The lines of the Assistant card. The log keeps confirmed changes for a month; questions are only
    /// counted against the day's allowance, so those are for the last day.
    static func useFacts(_ a: ConsoleMetrics.Assistant) -> [(String, Int)] {
        [("Confirmed changes today", a.today), ("Confirmed changes this month", a.last30)]
            + a.byKind.filter { $0.kind != "draft_confirmed" }.prefix(4).map { ("\(use($0.kind)) this month", $0.count) }
            + [("Chats with the owner this month", a.liveTalksLast30)]
            + a.usedToday.filter { $0.kind != "live" }.prefix(6).map { ("\(use($0.kind)) today", $0.count) }
    }

    static func startStatus(_ status: String) -> String {
        ["waiting": "Waiting", "used": "Used", "withdrawn": "Withdrawn", "expired": "Run out"][status] ?? plain(status)
    }

    /// The models on offer, with the saved one kept even when the service no longer lists it.
    static func models(_ offered: [[String]], saved: String) -> [(id: String, name: String)] {
        let all = offered.compactMap { pair in pair.first.map { (id: $0, name: pair.count > 1 ? pair[1] : $0) } }
        return saved.isEmpty || all.contains { $0.id == saved } ? all : all + [(id: saved, name: "\(saved) (saved)")]
    }

    /// An amount to change, with every digit its currency has: three for Kuwait, none for Japan.
    static func shown(_ amount: Double, _ currency: String, _ place: Locale = .current) -> String {
        amount.formatted(.number.grouping(.never).precision(.fractionLength(0...(Money(rawValue: currency)?.digits ?? 2))).locale(place))
    }
    /// What was typed, in the phone's own way of writing numbers or with a plain point. Left as it was first shown, the kept amount goes back unchanged.
    static func amount(_ typed: String, first: String, kept: Double, _ place: Locale = .current) -> Double? {
        if !first.isEmpty, typed == first { return kept }
        let text = typed.trimmingCharacters(in: .whitespaces)
        return (Double(text) ?? (try? Double(text, format: .number.locale(place)))).flatMap { $0.isFinite && $0 >= 0 ? $0 : nil }
    }
}

// MARK: What the server answers

struct ConsoleMetrics: Decodable {
    struct Households: Decodable { let total, paused, newLast30: Int }
    struct People: Decodable {
        /// Missing from a server that does not have the role yet.
        let contributors: Int?
        let total, owners, editors, viewers, newLast30, withAuthenticator, activeLast7, activeLast30: Int }
    struct SignIns: Decodable { let today, last7, last30, failedToday, failedLast7: Int }
    struct Kind: Decodable { let kind: String; let count: Int }
    struct Assistant: Decodable { let today, last30, liveTalksLast30: Int; let byKind, usedToday: [Kind] }
    struct Daily: Decodable { let people, activeLast7, receipts: Int }
    struct Other: Decodable { let alertDevices, openShares, openInvites, pendingRequests: Int }
    struct Home: Decodable, Identifiable {
        let id, name: String
        let paused: Bool
        let members, signInsLast7, assistantLast30, dailyPeople, failedLast7: Int
        let lastSeen: String?
    }
    let households: Households
    let people: People
    let signIns: SignIns
    let assistant: Assistant
    let daily: Daily
    let other: Other
    let byHousehold: [Home]
}

struct ConsoleHealth: Decodable {
    struct Event: Decodable { let kind: String; let householdName, createdAt: String? }
    let sentryConfigured, slackConfigured: Bool
    let lastUptimeProbe, lastHealthOk, lastHealthFail, lastAlertSmoke: String?
    let recent5xx, recentDbDown: Int
    let securityEvents: [Event]
}

/// What a household may have, as the server keeps it. No languages listed means all of them.
struct ConsoleAllowance: Decodable, Equatable {
    var on: [String: Bool]
    var limits: [String: Int]
    var languages: [String]?

    private struct Key: CodingKey {
        let stringValue: String
        var intValue: Int? { nil }
        init(_ name: String) { stringValue = name }
        init?(stringValue: String) { self.init(stringValue) }
        init?(intValue: Int) { nil }
    }

    init(from decoder: Decoder) throws {
        let box = try decoder.container(keyedBy: Key.self)
        on = [:]
        for feature in ConsoleRules.features { on[feature.id] = try box.decodeIfPresent(Bool.self, forKey: Key(feature.id)) ?? true }
        limits = try box.decodeIfPresent([String: Int].self, forKey: Key("limits")) ?? [:]
        languages = try box.decodeIfPresent([String].self, forKey: Key("languages"))
    }
}

/// Whether the Barakah admin set anything apart for one household.
struct ConsoleOwn: Decodable {
    let isEmpty: Bool
    private struct Key: CodingKey {
        let stringValue: String
        var intValue: Int? { nil }
        init?(stringValue: String) { self.stringValue = stringValue }
        init?(intValue: Int) { nil }
    }
    init(from decoder: Decoder) throws { isEmpty = try decoder.container(keyedBy: Key.self).allKeys.isEmpty }
}

/// The allowance while it is being changed: limits are what was typed, and an empty box is the usual number.
struct AllowanceDraft: Equatable {
    var on: [String: Bool]
    var limits: [String: String]
    var languages: Set<String>

    init(_ saved: ConsoleAllowance) {
        on = saved.on
        limits = saved.limits.mapValues(String.init)
        languages = Set(saved.languages ?? ConsoleRules.languages.map(\.id))
    }

    /// The number in a limit's box: none for an empty box, and `ok` is false for anything but a whole number.
    private func number(_ id: String) -> (ok: Bool, value: Int?) {
        let text = (limits[id] ?? "").trimmingCharacters(in: .whitespaces)
        if text.isEmpty { return (true, nil) }
        let digits = text.compactMap(\.wholeNumberValue).filter { $0 < 10 }
        guard digits.count == text.count, digits.count <= 4 else { return (false, nil) }
        return (true, digits.reduce(0) { $0 * 10 + $1 })
    }

    /// What is wrong with the numbers, or nothing when all of them can be saved.
    var problem: String? {
        for limit in ConsoleRules.limits {
            let given = number(limit.id)
            guard given.ok, given.value ?? 0 <= limit.max else {
                return "\(limit.title): choose a whole number from 0 to \(limit.max)."
            }
        }
        return nil
    }

    /// What is sent to the server, the same as the website sends.
    var body: [String: Any] {
        var out: [String: Any] = ["perDay": NSNull()]
        for feature in ConsoleRules.features { out[feature.id] = on[feature.id] ?? true }
        var numbers: [String: Int] = [:]
        for limit in ConsoleRules.limits { if let value = number(limit.id).value { numbers[limit.id] = value } }
        out["limits"] = numbers
        let chosen = ConsoleRules.languages.map(\.id).filter(languages.contains)
        out["languages"] = chosen.count == ConsoleRules.languages.count ? NSNull() : chosen
        return out
    }
}

/// The assistant's settings for the whole app.
struct AppAssistant: Codable, Equatable {
    var chatProvider: String
    var chatFallbackEnabled: Bool
    var chatLlmModel, chatClaudeModel: String
    var voiceSttModel, voiceTtsVoiceId, voiceRealtimeModel: String
    var incidentMode: Bool
    var incidentMessage: String
    var maintenanceMode: Bool
    var maintenanceMessage: String

    /// Switching a pause on stops the assistant for everyone, so it is asked about first.
    func pauses(comparedWith saved: AppAssistant) -> Bool {
        (incidentMode && !saved.incidentMode) || (maintenanceMode && !saved.maintenanceMode)
    }

    var body: [String: Any] {
        func cut(_ text: String, _ length: Int) -> String { String(text.trimmingCharacters(in: .whitespacesAndNewlines).prefix(length)) }
        return [
            "chatProvider": chatProvider, "chatFallbackEnabled": chatFallbackEnabled, "chatLlmModel": chatLlmModel, "chatClaudeModel": chatClaudeModel,
            "voiceSttModel": cut(voiceSttModel, ConsoleRules.modelLength), "voiceTtsVoiceId": cut(voiceTtsVoiceId, ConsoleRules.modelLength), "voiceRealtimeModel": cut(voiceRealtimeModel, ConsoleRules.modelLength),
            "incidentMode": incidentMode, "incidentMessage": cut(incidentMessage, ConsoleRules.messageLength),
            "maintenanceMode": maintenanceMode, "maintenanceMessage": cut(maintenanceMessage, ConsoleRules.messageLength),
        ]
    }
}

struct ConsoleAssistant: Decodable {
    struct Test: Decodable { let ok: Bool; let message: String }
    let assistant: AppAssistant
    let defaults: ConsoleAllowance
    let services: [String: Bool]
    let models: [String: [[String]]]
}

struct ConsoleStart: Decodable, Identifiable { let id, email, householdName, createdAt, status: String }
struct ConsoleRequest: Decodable, Identifiable { let id, name, email, createdAt: String; let reason: String? }
struct ConsoleLogLine: Decodable, Identifiable { let id, at, action, householdName: String }
