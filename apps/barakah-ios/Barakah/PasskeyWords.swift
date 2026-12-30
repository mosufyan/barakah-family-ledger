import Foundation

/// The server's question and the phone's answer, in the shape the website's passkeys use.
/// Nothing here needs the app, so scripts/test-passkeys.sh checks it on the Mac.
struct PasskeyQuestion: Decodable {
    struct Options: Decodable {
        struct Site: Decodable { let id: String }
        struct Person: Decodable { let id, name: String }
        struct Known: Decodable { let id: String }
        let challenge: String
        /// Set when adding.
        let rp: Site?, user: Person?, excludeCredentials: [Known]?
        /// Set when signing in.
        let rpId: String?
    }
    /// The same question as the server wrote it for our own page (PasskeyPage), when adding.
    struct Page: Decodable { let asked, mark: String }
    let token: String
    let options: Options
    let page: Page?

    var site: String { options.rp?.id ?? options.rpId ?? "" }
    var challenge: Data? { Data(base64URL: options.challenge) }
    var person: Data? { options.user.flatMap { Data(base64URL: $0.id) } }
    var known: [Data] { (options.excludeCredentials ?? []).compactMap { Data(base64URL: $0.id) } }
}

/// Our own page that asks iPhone for a passkey, for a copy of the app that Apple has not given the right to
/// ask by itself. The page is told only the question. The server's token stays in the app, and without it
/// the answer signs nobody in, so another app that catches it can do nothing with it. What stops another app
/// that opens the page itself is in the website's src/passkeys/appRequest.js.
enum PasskeyPage {
    static let scheme = "familyledger"

    static func address(_ base: URL, _ question: PasskeyQuestion, adding: Bool) -> URL? {
        var asked = ["do": "sign-in", "challenge": question.options.challenge]
        if adding {
            // Written and marked by the server, so the page knows it is not somebody else's.
            guard let page = question.page else { return nil }
            asked = ["do": "add", "asked": page.asked, "mark": page.mark]
        }
        guard let data = try? JSONSerialization.data(withJSONObject: asked), var parts = URLComponents(url: base.appendingPathComponent("passkey-app.html"), resolvingAgainstBaseURL: false) else { return nil }
        // After the #, which is never sent to a server.
        parts.fragment = data.base64URL
        return parts.url
    }

    /// The device's answer, for the server to check. Nil for anything that is not one.
    static func answer(_ url: URL) -> [String: Any]? {
        guard url.scheme == scheme, url.host == "passkey", let text = url.fragment, text.count < 60_000, let data = Data(base64URL: text),
              let answer = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              answer["id"] is String, answer["type"] as? String == "public-key", answer["response"] is [String: Any] else { return nil }
        return answer
    }
}

enum PasskeyAnswer {
    static func added(id: Data, clientData: Data, attestation: Data) -> [String: Any] {
        // Kept in Passwords, so it also works from another device that scans this phone's QR code.
        shape(id, ["clientDataJSON": clientData.base64URL, "attestationObject": attestation.base64URL, "transports": ["internal", "hybrid"]])
    }

    static func signed(id: Data, clientData: Data, authenticator: Data, signature: Data, person: Data) -> [String: Any] {
        shape(id, ["clientDataJSON": clientData.base64URL, "authenticatorData": authenticator.base64URL, "signature": signature.base64URL, "userHandle": person.base64URL])
    }

    private static func shape(_ id: Data, _ response: [String: Any]) -> [String: Any] {
        ["id": id.base64URL, "rawId": id.base64URL, "type": "public-key", "response": response, "clientExtensionResults": [String: Any]()]
    }
}

/// "iPhone", or "iPhone 2" when the person already has one of that name.
func passkeyName(for device: String, among names: [String]) -> String {
    let taken = Set(names.map { $0.lowercased() })
    if !taken.contains(device.lowercased()) { return device }
    return (2...).lazy.map { "\(device) \($0)" }.first { !taken.contains($0.lowercased()) }!
}

extension Data {
    var base64URL: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }

    init?(base64URL text: String) {
        guard !text.isEmpty, text.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-" || $0 == "_") }) else { return nil }
        let plain = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        self.init(base64Encoded: plain + String(repeating: "=", count: (4 - plain.count % 4) % 4))
    }
}
