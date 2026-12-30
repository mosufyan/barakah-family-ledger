import AppIntents

/// The three ways to use the assistant.
enum AskWay: String, AppEnum {
    case type, hold, call

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Way to ask"
    static let caseDisplayRepresentations: [AskWay: DisplayRepresentation] = [.call: "Talk live", .hold: "Ask aloud", .type: "Type"]

    var name: String {
        switch self {
        case .type: "Type"
        case .hold: "Ask aloud"
        case .call: "Talk live"
        }
    }
    var icon: String {
        switch self {
        case .type: "keyboard"
        case .hold: "mic.fill"
        case .call: "waveform"
        }
    }
}

/// Opens the assistant already typing or listening. Only a button of the app's own can run
/// this. There is no link for it, so no web page or other app can turn the microphone on.
struct AskBarakahIntent: AppIntent {
    static let title: LocalizedStringResource = "Open the assistant"
    static let description = IntentDescription("Opens Barakah ready to type, ask aloud or talk live.")
    static let openAppWhenRun = true

    @Parameter(title: "Way to ask", default: .call) var way: AskWay

    static var parameterSummary: some ParameterSummary { Summary("Open the assistant to \(\.$way)") }

    init() {}
    init(_ way: AskWay) { self.way = way }

    @MainActor func perform() async throws -> some IntentResult {
        Snapshot.defaults.set(way.rawValue, forKey: "askedToTalk")
        NotificationCenter.default.post(name: AddEntryIntent.asked, object: nil)
        return .result()
    }
}
