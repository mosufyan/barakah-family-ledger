import ActivityKit
import AppIntents

/// A live talk, as the Dynamic Island and the Lock Screen show it. It carries no
/// amounts, names or words from the conversation.
struct TalkActivity: ActivityAttributes {
    enum Stage: String, Codable { case connecting, listening, speaking, muted, waiting }

    struct ContentState: Codable, Hashable {
        var stage: Stage
        var muted = false
        /// "Confirm": what waits, never of what or how much.
        var verb = ""
        /// "low", "medium" or "high", so the island wears the same colour as the card in the app.
        var risk = ""
    }

    let began: Date
}

extension TalkActivity.Stage {
    var words: String {
        switch self {
        case .connecting: "Connecting"
        case .listening: "Listening"
        case .speaking: "Speaking"
        case .muted: "Muted"
        case .waiting: "Waiting for your OK"
        }
    }
    var icon: String {
        switch self {
        case .connecting: "ellipsis"
        case .listening, .speaking: "waveform"
        case .muted: "mic.slash.fill"
        case .waiting: "checkmark.shield.fill"
        }
    }
}

/// The buttons on the island. They run inside the app, which holds the talk.
struct MuteTalkIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Mute or unmute the live talk"
    static let isDiscoverable = false
    static let asked = Notification.Name("MuteTalkAsked")

    @MainActor func perform() async throws -> some IntentResult {
        NotificationCenter.default.post(name: Self.asked, object: nil)
        return .result()
    }
}

/// Turns down the change that waits. Nothing is saved, so it needs no Face ID.
struct CancelCardIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "Cancel the change that waits"
    static let isDiscoverable = false
    static let asked = Notification.Name("CancelCardAsked")

    @MainActor func perform() async throws -> some IntentResult {
        NotificationCenter.default.post(name: Self.asked, object: nil)
        return .result()
    }
}

struct EndTalkIntent: LiveActivityIntent {
    static let title: LocalizedStringResource = "End the live talk"
    static let isDiscoverable = false
    static let asked = Notification.Name("EndTalkAsked")

    @MainActor func perform() async throws -> some IntentResult {
        NotificationCenter.default.post(name: Self.asked, object: nil)
        return .result()
    }
}
