import AuthenticationServices
import UIKit

/// Passkeys, through iPhone's own sheet. The key stays in Passwords and never reaches the app:
/// the app only carries the server's question to iOS and the signed answer back.
///
/// Apple lets an app ask for a website's passkeys only with a right that needs a paid developer account.
/// Without it the same sheet opens from the website's own page, inside the app (PasskeyPage).
@MainActor
enum Passkeys {
    /// Whether this copy of the app has Apple's right to ask by itself (Config.xcconfig).
    static let direct = Bundle.main.object(forInfoDictionaryKey: "Passkeys") as? String == "YES"

    struct Passkey: Decodable, Identifiable, Equatable {
        let id, name, createdAt: String
        let lastUsedAt: String?
        /// One that can no longer be read. It can only be removed.
        var broken: Bool?
    }
    struct Kept: Decodable { let passkeys: [Passkey]; let most: Int }

    struct Problem: LocalizedError {
        let words: String
        var errorDescription: String? { words }
    }

    // MARK: Looking after them

    static func all() async throws -> Kept {
        let kept = try JSONDecoder().decode(Kept.self, from: try await Server.call("api/auth/passkeys"))
        used = !kept.passkeys.isEmpty
        return kept
    }

    /// The person on this phone has a passkey, so the sign-in page keeps its button in view.
    static var used: Bool {
        get { UserDefaults.standard.bool(forKey: "hasPasskey") }
        set { UserDefaults.standard.set(newValue, forKey: "hasPasskey") }
    }

    static func rename(_ id: String, _ name: String) async throws {
        _ = try await Server.call("api/auth/passkeys", method: "PUT", json: text(["id": id, "name": name]))
    }

    /// `proof` is the password, and a code where the account has one.
    static func remove(_ id: String, proof: [String: Any]) async throws {
        _ = try await Server.call("api/auth/passkeys", method: "DELETE", json: text(proof.merging(["id": id, "theme": theme]) { $1 }))
    }

    /// Adding, first part: proves who it is and gets the server's question.
    static func question(_ proof: [String: Any]) async throws -> PasskeyQuestion {
        try await Server.post("api/auth/passkeys/add", proof.merging(["app": !direct]) { $1 })
    }

    /// Second part: iPhone's sheet makes the passkey. Closing it throws `CancellationError`, and the question can be asked again.
    static func make(_ question: PasskeyQuestion) async throws -> [String: Any] {
        if !direct {
            guard let answer = try await askOnPage(question, adding: true) else { throw Problem(words: couldNotMake) }
            return answer
        }
        guard question.site == Server.base.host, let challenge = question.challenge, let person = question.person, let user = question.options.user else { throw Problem(words: couldNotMake) }
        let request = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: question.site)
            .createCredentialRegistrationRequest(challenge: challenge, name: user.name, userID: person)
        request.userVerificationPreference = .required
        if #available(iOS 17.4, *) { request.excludedCredentials = question.known.map { .init(credentialID: $0) } }
        let made: ASAuthorizationCredential
        do { made = try await ask(request) } catch { throw words(error, couldNotMake) }
        guard let made = made as? ASAuthorizationPlatformPublicKeyCredentialRegistration, let attestation = made.rawAttestationObject else { throw Problem(words: couldNotMake) }
        return PasskeyAnswer.added(id: made.credentialID, clientData: made.rawClientDataJSON, attestation: attestation)
    }

    /// Last part: the server checks the answer and keeps the passkey.
    static func save(_ question: PasskeyQuestion, _ response: [String: Any], name: String) async throws {
        let _: Server.Done = try await Server.post("api/auth/passkeys/save", ["token": question.token, "response": response, "name": name, "theme": theme])
    }

    // MARK: Signing in

    /// Shows iPhone's sheet. Closing it throws `CancellationError`, which says nothing on screen.
    static func signIn<T: Decodable>() async throws -> T {
        waiting?.stop()
        return try await signIn(aboveKeyboard: false)
    }

    /// Offers the passkey above the keyboard, for as long as the sign-in page is open.
    /// Nothing comes back when the page closes or the phone has nothing to offer. A refusal by the server is thrown, to be shown.
    static func offered<T: Decodable>() async throws -> T? {
        while !Task.isCancelled {
            let began = Date()
            // The server's question lasts five minutes, so a new one is asked before that.
            let fresh = Task { try await Task.sleep(for: .seconds(270)); waiting?.stop() }
            defer { fresh.cancel() }
            do { return try await signIn(aboveKeyboard: true) } catch is CancellationError {
                // The button took over: wait for its sheet to close. Anything else that ends at once is not asked again.
                if !sheetOpen, Date().timeIntervalSince(began) < 5 { return nil }
                while sheetOpen, !Task.isCancelled { try? await Task.sleep(for: .milliseconds(500)) }
            } catch let refused as Server.Failure where refused.status == 401 { throw refused } catch { return nil }
        }
        return nil
    }

    private static func signIn<T: Decodable>(aboveKeyboard: Bool) async throws -> T {
        if !aboveKeyboard { sheetOpen = true }
        defer { if !aboveKeyboard { sheetOpen = false } }
        // Through the page, the server asks only on a phone that has signed in before, and says so if not.
        let question: PasskeyQuestion = try await Server.post("api/auth/passkeys/sign-in-options", ["app": !direct])
        return try await Server.post("api/auth/passkeys/sign-in", ["token": question.token, "response": try await answer(question, aboveKeyboard: aboveKeyboard)])
    }

    /// Shows that it is them, for something that needs it fresh: the same sheet, without signing in again. Closing it throws `CancellationError`.
    static func proof() async throws -> [String: Any] {
        sheetOpen = true
        defer { sheetOpen = false }
        let question: PasskeyQuestion = try await Server.post("api/grant", ["question": true, "app": !direct])
        do { return ["token": question.token, "response": try await answer(question, aboveKeyboard: false)] } catch is Problem {
            throw Problem(words: "This phone could not use a passkey. Use your authenticator instead.")
        }
    }

    private static func answer(_ question: PasskeyQuestion, aboveKeyboard: Bool) async throws -> [String: Any] {
        if !direct {
            guard let answer = try await askOnPage(question, adding: false) else { throw Problem(words: useThePassword) }
            return answer
        }
        guard question.site == Server.base.host, let challenge = question.challenge else { throw Problem(words: useThePassword) }
        let request = ASAuthorizationPlatformPublicKeyCredentialProvider(relyingPartyIdentifier: question.site).createCredentialAssertionRequest(challenge: challenge)
        request.userVerificationPreference = .required
        let used: ASAuthorizationCredential
        do { used = try await ask(request, aboveKeyboard: aboveKeyboard) } catch { throw words(error, useThePassword) }
        guard let used = used as? ASAuthorizationPlatformPublicKeyCredentialAssertion else { throw Problem(words: useThePassword) }
        return PasskeyAnswer.signed(id: used.credentialID, clientData: used.rawClientDataJSON, authenticator: used.rawAuthenticatorData, signature: used.signature, person: used.userID)
    }

    // MARK: Our page, inside the app

    private static weak var opened: Page?

    /// The app went to the background. The page must not be left open under the lock, where nobody could close it.
    static func leftApp() { opened?.stop() }

    /// Opens the page and waits for its answer. Closing it throws `CancellationError`.
    private static func askOnPage(_ question: PasskeyQuestion, adding: Bool) async throws -> [String: Any]? {
        guard let address = PasskeyPage.address(Server.base, question, adding: adding) else { return nil }
        // The app was left while the server was answering: a page opened now would sit under the lock.
        guard UIApplication.shared.applicationState != .background, !AppLock.shared.locked else { throw CancellationError() }
        let page = Page()
        opened = page
        return try await withTaskCancellationHandler {
            try await AppLock.shared.during { PasskeyPage.answer(try await page.open(address)) }
        } onCancel: { Task { @MainActor in page.stop() } }
    }

    /// iOS gives the answer straight to this session, even if another app claims the same kind of link.
    /// The page keeps nothing: it shares no cookies with Safari and leaves none behind.
    private final class Page: NSObject, ASWebAuthenticationPresentationContextProviding {
        private var session: ASWebAuthenticationSession?
        private var stopped = false
        private var answer: CheckedContinuation<URL, Error>?

        private func finish(_ result: Result<URL, Error>) {
            answer?.resume(with: result)
            answer = nil
        }

        func open(_ address: URL) async throws -> URL {
            try await withCheckedThrowingContinuation {
                if stopped { return $0.resume(throwing: CancellationError()) }
                answer = $0
                let session = ASWebAuthenticationSession(url: address, callbackURLScheme: PasskeyPage.scheme) { [weak self] url, error in
                    let closed = (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin
                    Task { @MainActor in self?.finish(url.map { .success($0) } ?? .failure(closed ? CancellationError() : Problem(words: couldNotOpen))) }
                }
                session.prefersEphemeralWebBrowserSession = true
                session.presentationContextProvider = self
                self.session = session
                // When it cannot start, iOS still calls the answer above with the reason.
                session.start()
            }
        }

        func stop() {
            stopped = true
            session?.cancel()
            finish(.failure(CancellationError()))
        }

        func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor { front }
    }

    // MARK: iPhone's sheet

    private static let useThePassword = "This phone could not use a passkey. Sign in with your password."
    nonisolated private static let couldNotOpen = "Could not open the passkey page. Try again."
    private static let couldNotMake = "This phone could not make a passkey. Try again."
    private static var waiting: Ceremony?
    private static var sheetOpen = false

    private static func ask(_ request: ASAuthorizationRequest, aboveKeyboard: Bool = false) async throws -> ASAuthorizationCredential {
        try Task.checkCancellation()
        // The button was pressed while the offer above the keyboard was still being asked for.
        if aboveKeyboard, sheetOpen { throw CancellationError() }
        let ceremony = Ceremony(request)
        if aboveKeyboard { waiting = ceremony }
        defer { if aboveKeyboard, waiting === ceremony { waiting = nil } }
        return try await withTaskCancellationHandler {
            // iPhone's own sheet makes the app inactive, as Face ID does. That is not leaving the app.
            if aboveKeyboard { return try await ceremony.start(aboveKeyboard: true) }
            return try await AppLock.shared.during { try await ceremony.start(aboveKeyboard: false) }
        } onCancel: { Task { @MainActor in ceremony.stop() } }
    }

    private static func words(_ error: Error, _ otherwise: String) -> Error {
        if error is CancellationError { return error }
        guard let code = (error as? ASAuthorizationError)?.code else { return Problem(words: otherwise) }
        if code == .canceled { return CancellationError() }
        if #available(iOS 18.0, *), code == .matchedExcludedCredential { return Problem(words: "You already have a passkey for Barakah in Passwords. It works on this phone.") }
        return Problem(words: otherwise)
    }

    private static var theme: String { UITraitCollection.current.userInterfaceStyle == .dark ? "dark" : "light" }
    private static func text(_ body: [String: Any]) throws -> String { String(decoding: try SafeJSON.data(body), as: UTF8.self) }

    /// One question to iOS, answered once: with a passkey, a problem, or a stop.
    private final class Ceremony: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
        private let controller: ASAuthorizationController
        private var answer: CheckedContinuation<ASAuthorizationCredential, Error>?
        private var stopped = false

        init(_ request: ASAuthorizationRequest) {
            controller = ASAuthorizationController(authorizationRequests: [request])
            super.init()
            controller.delegate = self
            controller.presentationContextProvider = self
        }

        func start(aboveKeyboard: Bool) async throws -> ASAuthorizationCredential {
            try await withCheckedThrowingContinuation {
                if stopped { return $0.resume(throwing: CancellationError()) }
                answer = $0
                if aboveKeyboard { controller.performAutoFillAssistedRequests() } else { controller.performRequests() }
            }
        }

        func stop() {
            stopped = true
            controller.cancel()
            finish(.failure(CancellationError()))
        }

        private func finish(_ result: Result<ASAuthorizationCredential, Error>) {
            answer?.resume(with: result)
            answer = nil
        }

        func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) { finish(.success(authorization.credential)) }
        func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) { finish(.failure(error)) }

        func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor { front }
    }

    /// The window the sheet opens over.
    private static var front: ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.filter { $0.session.role == .windowApplication }
        let windows = scenes.flatMap(\.windows)
        return windows.first(where: \.isKeyWindow) ?? windows.first ?? ASPresentationAnchor()
    }
}
