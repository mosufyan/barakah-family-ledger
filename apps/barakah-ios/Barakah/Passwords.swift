import UIKit

/// Hands a new authenticator to the phone's own Passwords app. iOS does the same
/// for passwords by itself, from the sign-in and change password forms.
@MainActor
enum Passwords {
    /// Opens Passwords, which asks which sign-in the codes belong to.
    static func addCodes(_ link: String) async -> Bool {
        guard link.hasPrefix("otpauth://"), let url = URL(string: "apple-\(link)") else { return false }
        return await UIApplication.shared.open(url)
    }
}
