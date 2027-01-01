import Foundation

/// The Barakah admin's rules that need no screen, so they are checked on the Mac: scripts/test-daily.sh
enum AppOwnerRules {
    /// The console's own sign-in. It lasts 15 minutes and is never stored on the phone.
    static let cookieName = "fl_app"
    /// How long the Barakah admin may be let in, the usual choice first. 0 is "Until I turn it off", and only for looking.
    /// The website offers the same (src/appHelp/access.js), and the server refuses anything else.
    static func lengths(edit: Bool) -> [(hours: Int, name: String)] {
        edit ? [(1, "1 hour"), (24, "24 hours"), (168, "7 days")]
            : [(24, "24 hours"), (1, "1 hour"), (168, "7 days"), (720, "30 days"), (0, "Until I turn it off")]
    }
    /// "can look at Family and Zakat", for a banner or a page.
    static func canWords(daily: Bool, can: String) -> String {
        if can == "totals" { return "can see your yearly totals" }
        return "can \(can == "edit" ? "look at and change" : "look at") \(daily ? "your Daily" : "Family and Zakat")"
    }
    static func endWords(_ until: Date?) -> String { until.map { "Until \(fullTime($0))." } ?? "Until you turn it off." }
    static func fullTime(_ date: Date) -> String { date.formatted(date: .complete, time: .shortened) }

    /// On the live site cookie names carry the __Host- prefix (HTTPS only, this exact site only).
    static func isConsole(_ cookie: HTTPCookie) -> Bool { cookie.name == cookieName || cookie.name == "__Host-" + cookieName }

    /// The server's mark for a phone that has signed in fully before. It holds no sign-in: with it,
    /// this phone is not locked out when a stranger types wrong passwords for the same email.
    static let deviceCookieName = "fl_device"
    static func isDevice(_ cookie: HTTPCookie) -> Bool { cookie.name == deviceCookieName || cookie.name == "__Host-" + deviceCookieName }
    /// The console's own mark of the same kind. It is stored on the phone, unlike the console's sign-in,
    /// so it is still there after the console is signed out or the app is opened again.
    static let consoleDeviceCookieName = "fl_app_device"
    static func isConsoleDevice(_ cookie: HTTPCookie) -> Bool { cookie.name == consoleDeviceCookieName || cookie.name == "__Host-" + consoleDeviceCookieName }
    /// What signing out leaves on the phone: those two marks alone, never a sign-in.
    static func keptAtSignOut(_ all: [HTTPCookie]) -> [HTTPCookie] { all.filter { isDevice($0) || isConsoleDevice($0) } }

    /// A code from the authenticator is six digits; a recovery code is ten letters and digits with a dash.
    static func consoleCode(_ typed: String) -> String {
        String(typed.lowercased().filter { $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }.prefix(40))
    }
    static func consoleCodeReady(_ typed: String) -> Bool {
        let code = consoleCode(typed), bare = code.filter { $0 != "-" }
        // A recovery code can happen to be all digits.
        return (code.count == 6 && code.allSatisfy(\.isNumber)) || bare.count >= 10
    }

    /// The console's sign-in and its mark go only to the console, never to the household's own calls.
    static func cookies(_ all: [HTTPCookie], for path: String) -> [HTTPCookie] {
        path.hasPrefix("api/console/") ? all : all.filter { !isConsole($0) && !isConsoleDevice($0) }
    }

    /// The server answers 423 while the household, or this person, is paused.
    static func paused(status: Int, message: String?) -> String? {
        guard status == 423 else { return nil }
        let words = message?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return words.isEmpty ? "This household is paused. Ask the Barakah admin." : words
    }

    static func pausedTitle(_ reason: String) -> String {
        reason.range(of: "account", options: .caseInsensitive) != nil ? "Your account is paused" : "This household is paused"
    }

    /// Minutes and seconds, as the session ring shows them.
    static func left(until: Date, now: Date = .now) -> String {
        let seconds = max(0, Int(until.timeIntervalSince(now).rounded(.down)))
        return "\(seconds / 60):" + String(format: "%02d", seconds % 60)
    }

    static func bytes(_ count: Int) -> String {
        if count < 1024 { return "\(count) bytes" }
        if count < 1024 * 1024 { return String(format: "%.1f KB", Double(count) / 1024) }
        return String(format: "%.1f MB", Double(count) / 1024 / 1024)
    }
}
