import SwiftUI

/// Signing in with iPhone's own fields, so iOS can fill the password in and ask to
/// save it. The server's rules are the website's: same limits, same codes, and the
/// website's own bot check, which the person completes here.
struct SignInView: View {
    private enum Step: Hashable { case code(String), website }
    private enum Field { case email, password }
    private struct Options: Decodable { let turnstileSiteKey: String? }
    private struct Answer: Decodable { let mfaRequired: Bool?; let mfaToken: String?; let mfaSetupRequired: Bool? }

    @EnvironmentObject private var store: LedgerStore
    @EnvironmentObject private var web: LedgerWeb
    @StateObject private var run = Runner()
    @State private var steps: [Step] = []
    @State private var email = ""
    @State private var password = ""
    @State private var botCheck = false
    @State private var remember = true
    /// The password came from this phone, not from typing.
    @State private var filled = false
    /// A passkey was picked, so the saved password must not sign in too.
    @State private var byPasskey = false
    @FocusState private var field: Field?

    var body: some View {
        NavigationStack(path: $steps) {
            Form {
                Section {
                    TextField("Email", text: $email)
                        .textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .focused($field, equals: .email).submitLabel(.next).onSubmit { field = .password }
                    SecureField("Password", text: $password)
                        .textContentType(.password)
                        .focused($field, equals: .password).submitLabel(.go).onSubmit { if ready { signIn() } }
                    if SavedSignIn.available, !filled {
                        if SavedSignIn.email == nil {
                            Toggle("Use \(AppLock.name) next time", isOn: $remember)
                        } else {
                            Button("Fill in with \(AppLock.name)", systemImage: AppLock.symbol ?? "key.fill") { Task { await fill() } }
                        }
                    }
                } header: {
                    Text("Sign in").font(.system(.largeTitle, design: .serif).weight(.medium)).foregroundStyle(Color(.label))
                        .textCase(nil).padding(.bottom, 8).accessibilityAddTraits(.isHeader)
                } footer: { Quiet {
                    if !filled, SavedSignIn.email == nil { Text("Saved in Passwords? Tap a field, then the key above the keyboard.") }
                } }
                .listRowBackground(Color("CardFill"))
                if let words = store.signInNote?.words, !words.isEmpty {
                    Section { Label(words, systemImage: "info.circle.fill") }.listRowBackground(Color("CardFill"))
                }
                if botCheck, steps.isEmpty {
                    Section {
                        // Shows until the website's check covers it.
                        ZStack { ProgressView(); WebScreen(clear: true) }.frame(height: 76)
                            .listRowBackground(Color.clear).listRowInsets(EdgeInsets())
                    } header: { Text("Human verification").foregroundStyle(Color.soft) }
                }
                Section {
                    Button(action: signIn) { Text("Sign in").font(.headline).frame(maxWidth: .infinity, minHeight: 44) }
                        .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand).buttonBorderShape(.capsule).disabled(!ready)
                }
                .listRowBackground(Color.clear).listRowInsets(EdgeInsets())
                Section {
                    Button(action: usePasskey) {
                        Label { Text("Sign in with a passkey") } icon: { Badge(icon: PasskeysView.icon, color: PasskeysView.color, size: 28) }
                            .font(.headline).frame(maxWidth: .infinity, minHeight: 44)
                    }
                    .buttonStyle(.bordered).buttonBorderShape(.capsule)
                } header: { Text("or").textCase(nil).frame(maxWidth: .infinity).foregroundStyle(Color.soft) }
                .listRowBackground(Color.clear).listRowInsets(EdgeInsets())
                Section {
                    Button("Forgot password?") { website("forgot") }
                    Button("Request access") { website("request") }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("")
            .toolbar { ToolbarItem(placement: .cancellationAction) { CloseButton { password = "" } } }
            .reports(run)
            .navigationDestination(for: Step.self) { step in
                switch step {
                case .code(let token): CodeForm(token: token) { try await finish($0) }
                case .website: WebScreen().ignoresSafeArea(.container, edges: .bottom).navigationBarTitleDisplayMode(.inline)
                }
            }
        }
        .task {
            // The keyboard comes at once: it never waits for the server's answer below.
            // With a passkey it stays away, so the button for it is in view.
            if SavedSignIn.email == nil, store.signInNote == nil, field == nil, !Passkeys.used { field = .email }
            let options = try? JSONDecoder().decode(Options.self, from: try await Server.call("api/auth/providers"))
            botCheck = options?.turnstileSiteKey?.isEmpty == false
            web.showOnlyCheck(true)
            if SavedSignIn.email != nil, store.signInNote == nil { await fill() } else if field == nil, !Passkeys.used { field = .email }
        }
        .task(id: steps.isEmpty) {
            // With Apple's right, a passkey is also offered above the keyboard, beside saved passwords.
            guard Passkeys.direct, steps.isEmpty else { return }
            do {
                guard let answer: Answer = try await Passkeys.offered() else { return }
                (field, byPasskey) = (nil, true)
                run { try await finish(answer); return nil }
            } catch { run { throw error } }
        }
        .onChange(of: store.signInNote) { _, note in if note != nil { steps = [] } }
        .onChange(of: steps) { _, now in
            // Coming back from the website's pages starts its form afresh.
            if now.isEmpty { web.showOnlyCheck(true) }
        }
    }

    private var ready: Bool { !email.isEmpty && !password.isEmpty }

    /// Fills both fields after Face ID, and signs in once any bot check has its answer.
    private func fill() async {
        field = nil
        guard let saved = await SavedSignIn.read() else {
            if email.isEmpty { email = SavedSignIn.email ?? "" }
            return field = .password
        }
        (email, password, filled) = (saved.email, saved.password, true)
        for _ in 0..<20 where botCheck {
            if await !web.checkToken().isEmpty { break }
            try? await Task.sleep(for: .milliseconds(500))
        }
        // Still waiting for the check, or something changed meanwhile: the button is there.
        guard !Task.isCancelled, !byPasskey, !run.busy, steps.isEmpty, store.signingIn, (email, password) == saved else { return }
        if botCheck, await web.checkToken().isEmpty { return }
        signIn()
    }

    private func signIn() {
        field = nil
        let mail = email.trimmingCharacters(in: .whitespaces)
        run {
            var token = ""
            if botCheck {
                token = await web.checkToken()
                guard !token.isEmpty else { throw Server.Failure(status: 403, message: "Complete the human verification, then try again.", body: Data()) }
            }
            do {
                try await finish(try await Server.post("api/auth/login", ["email": mail, "password": password, "turnstileToken": token]))
                // The password was right, whatever the second step says.
                if !filled, remember || SavedSignIn.email != nil { SavedSignIn.keep(email: mail, password: password) }
            } catch {
                // It was changed on another device, so the kept one is no use.
                if filled, (error as? Server.Failure)?.status == 401 { SavedSignIn.forget(); filled = false; password = "" }
                // Each check counts once.
                if botCheck { web.showOnlyCheck(true) }
                throw error
            }
            return nil
        }
    }

    /// The passkey checks the person as well as the phone, so no password, code or bot check is asked for.
    private func usePasskey() {
        field = nil
        run {
            try await finish(try await Passkeys.signIn())
            Passkeys.used = true
            return nil
        }
    }

    private func finish(_ answer: Answer) async throws {
        if answer.mfaRequired == true, let token = answer.mfaToken {
            steps = [.code(token)]
        } else if answer.mfaSetupRequired == true {
            // The owner's first sign-in sets up an authenticator on the website.
            web.showOnlyCheck(false)
            steps = [.website]
        } else {
            await store.refresh()
        }
    }

    private func website(_ page: String) {
        field = nil
        store.signInNote = nil
        web.openPage(page)
        steps = [.website]
    }

    private struct CodeForm: View {
        let token: String
        let finish: (Answer) async throws -> Void
        @StateObject private var run = Runner()
        @State private var code = ""
        @State private var sent = ""
        @FocusState private var typing: Bool

        var body: some View {
            Form {
                Section {
                    HStack {
                        TextField("Code", text: $code)
                            .textContentType(.oneTimeCode).keyboardType(.asciiCapable).textInputAutocapitalization(.never).autocorrectionDisabled()
                            .focused($typing).submitLabel(.go).onSubmit(send).frame(minHeight: 44)
                        PasteCode(code: $code)
                    }
                } header: {
                    Text("Enter your code").font(.system(.largeTitle, design: .serif).weight(.medium)).foregroundStyle(Color(.label))
                        .textCase(nil).padding(.bottom, 8).accessibilityAddTraits(.isHeader)
                } footer: { Quiet { Text("The 6-digit code from your authenticator, or a backup code. If Passwords has it, tap the field again, then AutoFill and Passwords.") } }
                .listRowBackground(Color("CardFill"))
                Section {
                    Button(action: send) { Text("Sign in").font(.headline).frame(maxWidth: .infinity, minHeight: 44) }
                        .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand).buttonBorderShape(.capsule).disabled(code.count < 6)
                }
                .listRowBackground(Color.clear).listRowInsets(EdgeInsets())
            }
            .page("")
            .reports(run)
            .onAppear { typing = true }
            .onChange(of: code) { _, now in
                // A whole code needs no button. Each one is sent by itself only once.
                if now.count == 6, now.allSatisfy(\.isNumber), now != sent { send() }
            }
        }

        private func send() {
            guard code.count >= 6 else { return }
            typing = false
            sent = code
            run {
                try await finish(try await Server.post("api/auth/mfa/verify", ["mfaToken": token, "code": code.trimmingCharacters(in: .whitespaces)]))
                return nil
            }
        }
    }
}

/// Invite and password links open on the website's own page.
struct LinkPage: View {
    var body: some View {
        NavigationStack {
            WebScreen().ignoresSafeArea(.container, edges: .bottom).navigationBarTitleDisplayMode(.inline)
                .toolbar { ToolbarItem(placement: .cancellationAction) { CloseButton {} } }
        }
    }
}

private struct CloseButton: View {
    let first: () -> Void
    @EnvironmentObject private var store: LedgerStore
    var body: some View { Button("Close", systemImage: "xmark") { first(); store.signingIn = false } }
}
