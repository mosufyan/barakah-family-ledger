import LocalAuthentication
import Security
import SwiftUI

/// The email and password, kept on this phone only and read only after Face ID or
/// Touch ID. iOS can't suggest a saved password by itself for an app installed with
/// a free Apple ID, so the app remembers the person's own sign-in when they ask it to.
/// Codes are never kept: the second step stays with the authenticator.
@MainActor
enum SavedSignIn {
    private struct Entry: Codable { let email, password: String }
    private static let key = "savedSignInEmail"
    private static var item: [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "sign-in", kSecAttrAccount: Server.origin, kSecUseDataProtectionKeychain: true]
    }

    /// Whose sign-in is kept. Deleting the app also clears this, but not the Keychain,
    /// so without it whatever an earlier install left behind is never used.
    static var email: String? { UserDefaults.standard.string(forKey: key) }

    /// A passcode alone can't open it, so it is offered only with a face or finger set up.
    static var available: Bool {
        Biometry.now != .passcode
    }

    @discardableResult static func keep(email: String, password: String) -> Bool {
        forget()
        // Adding another face or finger to the phone makes this unreadable.
        guard available,
              let rule = SecAccessControlCreateWithFlags(nil, kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly, .biometryCurrentSet, nil),
              let data = try? JSONEncoder().encode(Entry(email: email, password: password)) else { return false }
        var new = item
        new[kSecAttrAccessControl] = rule
        new[kSecValueData] = data
        guard SecItemAdd(new as CFDictionary, nil) == errSecSuccess else { return false }
        UserDefaults.standard.set(email, forKey: key)
        return true
    }

    /// Asks for the face or finger. Nothing comes back if the person says no.
    static func read() async -> (email: String, password: String)? {
        guard email != nil else { return nil }
        let context = LAContext()
        context.localizedFallbackTitle = ""
        guard await AppLock.shared.ask("Sign in to Barakah", context, .deviceOwnerAuthenticationWithBiometrics) else { return nil }
        var query = item
        query[kSecReturnData] = true
        query[kSecUseAuthenticationContext] = context
        var found: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &found)
        guard status == errSecSuccess, let data = found as? Data, let entry = try? JSONDecoder().decode(Entry.self, from: data) else {
            // Faces or fingers changed since it was kept, so it can't be opened again.
            if status == errSecItemNotFound || status == errSecAuthFailed { forget() }
            return nil
        }
        return (entry.email, entry.password)
    }

    static func forget() {
        SecItemDelete(item as CFDictionary)
        UserDefaults.standard.removeObject(forKey: key)
    }
}

/// Pastes a code copied from Passwords or another authenticator. This is iOS's own
/// button, so the app sees the clipboard only when it is tapped.
struct PasteCode: View {
    @Binding var code: String

    var body: some View {
        PasteButton(payloadType: String.self) { texts in
            let text = (texts.first ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            // Authenticators often copy a code as "123 456".
            let digits = text.filter { !$0.isWhitespace }
            let plain = digits.count == 6 && digits.allSatisfy(\.isNumber)
            Task { @MainActor in code = String((plain ? digits : text).prefix(64)) }
        }
        .buttonBorderShape(.capsule)
    }
}
