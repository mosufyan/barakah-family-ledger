import Foundation
import LocalAuthentication

/// What this phone checks its owner with: Face ID, Touch ID, Optic ID, or only the passcode.
/// Every word and picture about it comes from here, so a Touch ID phone never says "Face ID".
enum Biometry: String, Equatable {
    case face, touch, optic, passcode

    /// Asking iOS means a round trip to another process, so the answer is kept and asked for
    /// again only when the app comes forward: a face, finger or passcode may have been set up meanwhile.
    private static let lock = NSLock()
    private static var known: (kind: Biometry, secured: Bool)?

    static var now: Biometry { answer.kind }
    /// The phone has a passcode, so there is something to ask for.
    static var secured: Bool { answer.secured }

    private static var answer: (kind: Biometry, secured: Bool) {
        lock.withLock {
            if let known { return known }
            let found = read()
            known = found
            return found
        }
    }

    static func refresh() {
        let found = read()
        lock.withLock { known = found }
    }

    private static func read() -> (kind: Biometry, secured: Bool) {
        let context = LAContext()
        let secured = context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        // A phone with the sensor but no face or finger set up asks for the passcode.
        guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: nil) else { return (.passcode, secured) }
        switch context.biometryType {
        case .faceID: return (.face, secured)
        case .touchID: return (.touch, secured)
        case .opticID: return (.optic, secured)
        default: return (.passcode, secured)
        }
    }

    /// As it reads after "with": "Unlock with Touch ID", "Lock with passcode".
    var name: String {
        switch self {
        case .face: "Face ID"
        case .touch: "Touch ID"
        case .optic: "Optic ID"
        case .passcode: "passcode"
        }
    }

    var symbol: String {
        switch self {
        case .face: "faceid"
        case .touch: "touchid"
        case .optic: "opticid"
        case .passcode: "lock.fill"
        }
    }

    /// "Touch ID or your passcode", for a sentence about what is needed.
    var orPasscode: String { self == .passcode ? "Your passcode" : "\(name) or your passcode" }

    /// The guides are written once, for a Face ID phone. This says them for this phone.
    func reword(_ text: String) -> String {
        guard self != .face, text.contains("Face ID") else { return text }
        guard self == .passcode else { return text.replacingOccurrences(of: "Face ID", with: name) }
        var words = text
        for (old, new) in [
            ("Face ID or your passcode", "your passcode"), ("Face ID or the phone's passcode", "the phone's passcode"),
            ("with Face ID", "with passcode"), (". Face ID", ". Your passcode"),
        ] { words = words.replacingOccurrences(of: old, with: new) }
        if words.hasPrefix("Face ID") { words = "Your passcode" + words.dropFirst(7) }
        return words.replacingOccurrences(of: "Face ID", with: "your passcode")
    }
}
