import Foundation

/// "Understand me better", as the website tells it: one person's own choice, and the notice it is about. The words come
/// with the version they say yes to, so what is on the screen is always what is agreed to. Nothing here needs the app,
/// so scripts/test-smart-answers.sh checks it on the Mac.
struct SmartChoice: Decodable, Equatable {
    struct Service: Decodable, Equatable { let id, name, by: String }
    struct Part: Decodable, Equatable, Identifiable { let id, icon, color, title, words: String }
    struct Notice: Decodable, Equatable { let version, title, about: String; let parts: [Part] }
    let on, askAgain, available: Bool
    let services: [Service]
    let notice: Notice

    /// Nil for anything else a server may say, such as the page an older website gives for an address it does not know.
    static func read(_ data: Data) -> SmartChoice? { try? JSONDecoder().decode(SmartChoice.self, from: data) }

    /// "Now: Grok, with Claude as the backup."
    var now: String {
        guard let first = services.first else { return "" }
        return "Now: \(first.name)" + (services.count > 1 ? ", with \(services[1].name) as the backup." : ".")
    }

    func words(of part: Part) -> String { part.id == "service" && !now.isEmpty ? "\(part.words) \(now)" : part.words }

    var state: String { on ? "On. Most of what you ask may be sent." : "Off. Nothing is sent by this." }

    /// Offered once for each version of the notice, and only where a yes would work.
    func offered(answered: String?) -> Bool { available && !on && answered != notice.version }

    /// What is sent to the server. It decides; this only asks.
    func asking(_ on: Bool) -> [String: Any] { ["on": on, "notice": notice.version] }
}
