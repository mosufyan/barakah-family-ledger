import SwiftUI

/// Password, authenticator and the devices that are signed in.
struct SecurityView: View {
    private struct Setup: Decodable { let secret: String; let otpauthUrl: String; let qrDataUrl: String? }
    private struct Enabled: Decodable { let recoveryCodes: [String]; let passkeys: String? }
    /// `passkeys` is the server's words about passkeys that still work, or empty.
    private struct Changed: Decodable { let passkeys: String? }
    private enum Sheet: String, Identifiable { case setup, disable, password; var id: String { rawValue } }

    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var sheet: Sheet?
    @State private var everywhere = false
    @State private var kept = SavedSignIn.email != nil

    private var on: Bool { store.member?.mfaEnabled == true }

    var body: some View {
        Form {
            Group {
                Section {
                    LabeledContent {
                        Text(on ? "On" : "Off").foregroundStyle(on ? Color("Good") : Color.soft)
                    } label: { Label("Authenticator", systemImage: on ? "checkmark.shield.fill" : "shield") }
                    if !on { Button("Turn on authenticator") { sheet = .setup } }
                    if on, store.member?.isOwner == false { Button("Turn off authenticator", role: .destructive) { sheet = .disable } }
                } footer: { Quiet {
                    Text(on && store.member?.isOwner == true ? "The owner always signs in with a code as well as the password." : "Asks for a code from an app on your phone each time someone signs in with your password.")
                } }
                Section {
                    NavigationLink { PasskeysView().bar(Theme.more) } label: { Label { Text("Passkeys") } icon: { Badge(icon: PasskeysView.icon, color: PasskeysView.color, size: 30) } }
                } footer: { Quiet { Text("Sign in with your face, fingerprint or screen lock, with no password or code to type.") } }
                Section {
                    Button("Change password") { sheet = .password }
                } footer: { Quiet { Text("Changing it signs out your other devices.") } }
                RecoverySections()
                if kept {
                    Section {
                        Button("Forget my password on this phone", role: .destructive) {
                            SavedSignIn.forget()
                            kept = false
                            run.notice = "Password forgotten"
                        }
                    } footer: { Quiet { Text("Barakah keeps it on this phone only, and fills it in after \(AppLock.name). Without it you type your password or pick it from Passwords.") } }
                }
                Section { Button("Sign out of every device", role: .destructive) { everywhere = true } } footer: { Quiet { Text("Use this if a phone or computer is lost. Passkeys keep working, so remove the one on the lost device too.") } }
            }
            .listRowBackground(Color("CardFill"))
        }
        .page("Sign-in and security")
        .reports(run)
        .alert("Sign out of every device?", isPresented: $everywhere) {
            Button("Sign out", role: .destructive) {
                run {
                    let _: Server.Done = try await Server.post("api/auth/logout-all", [:])
                    SavedSignIn.forget()
                    try? await store.signOut()
                    await store.refresh()
                    return nil
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("This phone too. You will need your password\(on ? " and a code" : "") to come back.") }
        .sheet(item: $sheet) { which in
            switch which {
            case .setup: SetupForm { finished("Authenticator is on. \($0)") }
            case .disable: DisableForm { finished("Authenticator is off") }
            case .password: PasswordForm(codeNeeded: on) { finished("Password changed. \($0)") }
            }
        }
    }

    private func finished(_ message: String) {
        sheet = nil
        run.notice = message.trimmingCharacters(in: .whitespaces)
        Task { await store.refresh() }
    }

    private struct SetupForm: View {
        let done: (String) -> Void
        @Environment(\.dismiss) private var dismiss
        @Environment(\.openURL) private var openURL
        @StateObject private var run = Runner()
        @State private var password = ""
        @State private var setup: Setup?
        @State private var code = ""
        @State private var recovery: [String] = []
        @State private var passkeys = ""

        var body: some View {
            NavigationStack {
                Form {
                    Group {
                        if !recovery.isEmpty {
                            Section {
                                ForEach(recovery, id: \.self) { Text($0).monospaced().textSelection(.enabled) }
                                ShareLink("Save them somewhere safe", item: recovery.joined(separator: "\n"))
                            } header: { Text("Backup codes").foregroundStyle(Color.soft) } footer: { Quiet { Text("Each one works once if you lose your authenticator. They are shown only now.") } }
                        } else if let setup {
                            Section {
                                Button("Add to Passwords", systemImage: "key.fill") { Task { _ = await Passwords.addCodes(setup.otpauthUrl) } }
                                    .fontWeight(.semibold)
                            } footer: { Quiet { Text("Passwords asks which sign-in the code is for. Choose Barakah, or tap + and enter the email and password you use here. Then come back for the code.") } }
                            Section {
                                HStack {
                                    TextField("6-digit code", text: $code).keyboardType(.numberPad).textContentType(.oneTimeCode).frame(minHeight: 44)
                                    PasteCode(code: $code)
                                }
                            } footer: { Quiet { Text("The code your authenticator shows for Barakah.") } }
                            Section {
                                if let qr = setup.qrDataUrl.flatMap(Self.picture) {
                                    Image(uiImage: qr).interpolation(.none).resizable().scaledToFit().frame(maxWidth: 220).padding(12)
                                        .background(.white, in: .rect(cornerRadius: 16, style: .continuous)).frame(maxWidth: .infinity)
                                        .accessibilityLabel("QR code for an authenticator on another device")
                                }
                                LabeledContent("Or type this key") { Text(setup.secret).monospaced().font(.footnote).textSelection(.enabled) }
                                if let link = URL(string: setup.otpauthUrl) { Button("Use another app on this phone") { openURL(link) } }
                            } header: { Text("Another authenticator").foregroundStyle(Color.soft) }
                        } else {
                            Section {
                                AccountEmail()
                                SecureField("Your password", text: $password).textContentType(.password)
                            } footer: { Quiet { Text("To check that it's you.") } }
                        }
                    }
                    .listRowBackground(Color("CardFill"))
                }
                .page(recovery.isEmpty ? "Authenticator" : "Save your codes")
                .toolbar {
                    if recovery.isEmpty {
                        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                        ToolbarItem(placement: .confirmationAction) {
                            Button(setup == nil ? "Next" : "Turn on authenticator", action: next).fontWeight(.semibold).disabled(setup == nil ? password.isEmpty : code.count < 6)
                        }
                    } else {
                        ToolbarItem(placement: .confirmationAction) { Button("I saved them") { done(passkeys) }.fontWeight(.semibold) }
                    }
                }
                .reports(run)
            }
            .interactiveDismissDisabled()
        }

        private func next() {
            run {
                if let setup {
                    let enabled: Enabled = try await Server.post("api/auth/mfa/enable", ["secret": setup.secret, "code": code])
                    passkeys = enabled.passkeys ?? ""
                    recovery = enabled.recoveryCodes
                } else {
                    let made: Setup = try await Server.post("api/auth/mfa/setup", ["password": password])
                    setup = made
                    password = ""
                    _ = await Passwords.addCodes(made.otpauthUrl)
                }
                return nil
            }
        }

        private static func picture(_ text: String) -> UIImage? {
            text.firstIndex(of: ",").flatMap { Data(base64Encoded: String(text[text.index(after: $0)...])) }.flatMap(UIImage.init)
        }
    }

    /// Tells iOS whose password this is. Without it, Passwords takes the nearest
    /// text, such as a code, for the user name.
    struct AccountEmail: View {
        @EnvironmentObject private var store: LedgerStore
        var body: some View {
            TextField("Email", text: .constant(store.member?.email ?? "")).textContentType(.username).foregroundStyle(Color.soft)
                .allowsHitTesting(false)
        }
    }

    private struct DisableForm: View {
        let done: () -> Void
        @Environment(\.dismiss) private var dismiss
        @StateObject private var run = Runner()
        @State private var password = ""
        @State private var code = ""

        var body: some View {
            NavigationStack {
                Form {
                    Group {
                        AccountEmail()
                        SecureField("Your password", text: $password).textContentType(.password)
                        HStack {
                            TextField("Code or backup code", text: $code).textContentType(.oneTimeCode).textInputAutocapitalization(.never).autocorrectionDisabled().frame(minHeight: 44)
                            PasteCode(code: $code)
                        }
                    }
                    .listRowBackground(Color("CardFill"))
                }
                .page("Authenticator")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) { Button("Cancel") { password = ""; dismiss() } }
                    ToolbarItem(placement: .destructiveAction) {
                        Button("Turn off authenticator", role: .destructive) {
                            run {
                                let _: Server.Done = try await Server.post("api/auth/mfa/disable", ["password": password, "code": code])
                                done()
                                return nil
                            }
                        }
                        .disabled(password.isEmpty || code.isEmpty)
                    }
                }
                .reports(run)
            }
            .presentationDetents([.medium])
        }
    }

    private struct PasswordForm: View {
        let codeNeeded: Bool
        let done: (String) -> Void
        @EnvironmentObject private var store: LedgerStore
        @Environment(\.dismiss) private var dismiss
        @StateObject private var run = Runner()
        @State private var current = ""
        @State private var next = ""
        @State private var again = ""
        @State private var code = ""

        @State private var choosing = false

        // Two steps: with every field on one screen, iOS offers a new strong
        // password while you are still typing the old one.
        var body: some View {
            NavigationStack {
                Form {
                    Group {
                        if choosing {
                            Section {
                                AccountEmail()
                                SecureField("New password", text: $next).textContentType(.newPassword)
                                SecureField("New password again", text: $again).textContentType(.newPassword)
                            } footer: { Quiet {
                                if !again.isEmpty, again != next {
                                    Text("The two new passwords are different.").foregroundStyle(Color("Bad"))
                                } else {
                                    Text("If this phone saved your old password, it offers to update it the next time you sign in.")
                                }
                            } }
                            // Last, because a code is good for a minute at most.
                            if codeNeeded {
                                Section {
                                    HStack {
                                        TextField("Code or backup code", text: $code).textContentType(.oneTimeCode).textInputAutocapitalization(.never).autocorrectionDisabled().frame(minHeight: 44)
                                        PasteCode(code: $code)
                                    }
                                } footer: { Quiet { Text("From your authenticator.") } }
                            }
                        } else {
                            Section {
                                SecureField("Current password", text: $current).textContentType(.password)
                            } footer: { Quiet { Text("To check that it's you.") } }
                        }
                    }
                    .listRowBackground(Color("CardFill"))
                }
                .page("Change password")
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        if choosing {
                            Button("Back") { next = ""; again = ""; code = ""; choosing = false }
                        } else {
                            Button("Cancel") { current = ""; dismiss() }
                        }
                    }
                    ToolbarItem(placement: .confirmationAction) {
                        if choosing {
                            Button("Change", action: change).fontWeight(.semibold).disabled(next.isEmpty || next != again || (codeNeeded && code.isEmpty))
                        } else {
                            Button("Next") { choosing = true }.fontWeight(.semibold).disabled(current.isEmpty)
                        }
                    }
                }
                .reports(run)
            }
        }

        private func change() {
            run {
                let changed: Changed = try await Server.post("api/auth/change-password", ["currentPassword": current, "newPassword": next, "code": code])
                if let kept = SavedSignIn.email {
                    if kept.lowercased() == store.member?.email.lowercased() { SavedSignIn.keep(email: kept, password: next) } else { SavedSignIn.forget() }
                }
                done(changed.passkeys ?? "")
                return nil
            }
        }
    }
}
