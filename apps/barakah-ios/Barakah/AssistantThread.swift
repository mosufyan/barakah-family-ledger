import Foundation

/// What the conversation leans on: the change our last question was about, so "usa" can answer it, and what the last
/// answer was about, so "yes" and "and last month?" mean something. The server gives both with each answer, and gets
/// them back with the next words, whether those are typed, spoken once or said in a live talk, as on the website.
/// The voice service is sent neither. Nothing here needs the app, so scripts/test-daily.sh checks it on the Mac.
struct AssistantThread: Equatable {
    private(set) var pending = ""
    private(set) var about = ""

    /// To send with the next words.
    var sent: [String: String] { ["pendingWrite": pending, "before": about] }

    /// Each answer replaces both: one that names neither has ended the matter.
    mutating func take(_ answer: [String: Any]) {
        pending = answer["pendingWrite"] as? String ?? ""
        about = answer["about"] as? String ?? ""
    }
}
