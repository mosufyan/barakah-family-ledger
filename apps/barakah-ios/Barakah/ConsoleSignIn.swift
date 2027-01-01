import SwiftUI

/// The console's own authenticator and its recovery codes. The key and the codes are shown once and
/// live only on this page: never kept on the phone.
struct ConsoleSignInPage: View {
    private struct Status: Decodable { let own: Bool; let recoveryCodesLeft: Int }
    private struct Setup: Decodable { let secret, otpauthUrl: String; let qrDataUrl: String? }
    @EnvironmentObject private var session: ConsoleSession
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var status: Status?
    @State private var trouble: Error?
    @State private var password = ""
    @State private var code = ""
    @State private var setup: Setup?
    @State private var codes: [String] = []
    @State private var confirmed = false

    var body: some View {
        Form {
            Group {
                if !codes.isEmpty { recovery } else if let setup { key(setup) } else if let status { start(status) }
            }
            .listRowBackground(Color("CardFill"))
        }
        .scrollDismissesKeyboard(.interactively)
        .consolePage(!codes.isEmpty ? "Save your codes" : setup == nil ? "Sign-in" : "New authenticator")
        .consoleLoading(ready: status != nil, trouble) { await load() }
        .task { if status == nil { await load() } }
        .reports(run)
        // The codes are shown once, so leaving takes a tap on the button that says they are saved. Nor may the
        // page go while the server is making them: nobody would ever see them.
        .navigationBarBackButtonHidden(run.busy || !codes.isEmpty)
        // The code comes from another app. Only here may the console be left, for a moment.
        .onAppear { session.mayLeave = true }
        .onDisappear {
            session.mayLeave = false
            // Not before: the home page takes away the banner this page may have been opened from, and
            // the page, with codes that are never shown again, would close with it.
            if confirmed { session.ownAuthenticator = true }
        }
    }

    /// Too little of the 15 minutes left to fetch a code and save the recovery codes.
    private var short: Bool { (session.expiresAt?.timeIntervalSinceNow ?? 0) < 5 * 60 }

    @ViewBuilder private func start(_ status: Status) -> some View {
        Section {
            ConsoleRow(icon: status.own ? "checkmark.shield.fill" : "exclamationmark.shield.fill", color: status.own ? "#1F8F78" : AppOwnerLook.gold,
                       title: status.own ? "Its own authenticator" : "Shared with your household sign-in",
                       about: status.own ? "Only its codes open the console." : "The console still takes the codes of your household authenticator.")
            if status.own { ConsoleFact("Recovery codes left", "\(status.recoveryCodesLeft) of 8", bad: status.recoveryCodesLeft < 3) }
        } footer: { Quiet {
            Text(status.own
                ? "To move to a new phone, or to get new recovery codes, set it up again. The one in use keeps working until the new one is confirmed."
                : "Set up an authenticator for the console alone. After that, the codes of your household sign-in no longer open the console, and a lost household secret cannot open it.")
        } }
        Section {
            // Tells iOS whose password this is.
            TextField("Email", text: .constant(session.email)).textContentType(.username).foregroundStyle(Color.soft).allowsHitTesting(false)
            SecureField("Console password", text: $password).textContentType(.password)
            if status.own {
                TextField("New code, or a recovery code", text: $code).textContentType(.oneTimeCode).keyboardType(.asciiCapable)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().monospacedDigit()
            }
        } footer: { Quiet {
            if short { Text("This sign-in is about to end. Sign out and in again first, so there is time to finish.").foregroundStyle(ConsoleLook.coral) }
            else if status.own { Text("A code from the console's authenticator that you have not used yet.") }
        } }
        Section {
            Button(status.own ? "Set it up again" : "Set up the authenticator") {
                run {
                    let made: Setup = try session.read(try await session.send("authenticator", ["step": "start", "password": password, "code": status.own ? AppOwnerRules.consoleCode(code) : ""]))
                    (setup, password, code) = (made, "", "")
                    return nil
                }
            }
            .fontWeight(.semibold).frame(maxWidth: .infinity)
            .disabled(short || password.isEmpty || (status.own && !AppOwnerRules.consoleCodeReady(code)))
        }
    }

    @ViewBuilder private func key(_ setup: Setup) -> some View {
        Section {
            Button("Add to Passwords", systemImage: "key.fill") { Task { _ = await Passwords.addCodes(setup.otpauthUrl) } }.fontWeight(.semibold)
        } footer: { Quiet { Text("Then come back here for the code. The console waits 3 minutes.") } }
        Section {
            if let qr = setup.qrDataUrl.flatMap(Self.picture) {
                Image(uiImage: qr).interpolation(.none).resizable().scaledToFit().frame(maxWidth: 200).padding(12)
                    .background(.white, in: .rect(cornerRadius: 16, style: .continuous)).frame(maxWidth: .infinity)
                    .accessibilityLabel("QR code for the console's authenticator")
            }
            VStack(alignment: .leading, spacing: 6) {
                Text("Key").font(.footnote).foregroundStyle(Color.soft)
                Text(ConsoleRules.grouped(setup.secret)).font(.callout.monospaced())
            }
            Button("Copy the key", systemImage: "doc.on.doc") { run.notice = ConsoleClipboard.copy(setup.secret) }
        } header: { Text("Another authenticator").foregroundStyle(Color.soft) } footer: { Quiet { Text("Scan the square with another device, or type the key. The key is shown only this once.") } }
        Section {
            HStack {
                TextField("6-digit code", text: $code).keyboardType(.numberPad).textContentType(.oneTimeCode).monospacedDigit().frame(minHeight: 44)
                PasteCode(code: $code)
            }
        } footer: { Quiet { Text("The code the new authenticator shows for Barakah Admin console.") } }
        Section {
            Button("Confirm") {
                run {
                    struct Made: Decodable { let recoveryCodes: [String] }
                    let made: Made = try session.read(try await session.send("authenticator", ["step": "confirm", "code": AppOwnerRules.consoleCode(code)]))
                    (codes, confirmed, self.setup, code) = (made.recoveryCodes, true, nil, "")
                    return nil
                }
            }
            .fontWeight(.semibold).frame(maxWidth: .infinity).disabled(AppOwnerRules.consoleCode(code).count != 6)
            Button("Cancel", role: .cancel) { (self.setup, code) = (nil, "") }.frame(maxWidth: .infinity)
        }
    }

    @ViewBuilder private var recovery: some View {
        Section {
            ConsoleRow(icon: "checkmark.shield.fill", color: "#1F8F78", title: "The console has its own authenticator", about: "From now on only its codes open the console.")
        }
        Section {
            // Not selectable: iOS's own Copy would share them with other devices and never clear them.
            ForEach(codes, id: \.self) { Text($0).monospaced() }
            ShareLink(item: codes.joined(separator: "\n")) { Label("Save them somewhere safe", systemImage: "square.and.arrow.up") }
            Button("Copy the codes", systemImage: "doc.on.doc") { run.notice = ConsoleClipboard.copy(codes.joined(separator: "\n")) }
        } header: { Text("Recovery codes").foregroundStyle(Color.soft) } footer: { Quiet { Text("Each one opens the console once if you lose the authenticator. They are shown only this once.") } }
        Section {
            Button("I have saved them") { codes = []; dismiss() }.fontWeight(.semibold).frame(maxWidth: .infinity)
        }
    }

    private static func picture(_ text: String) -> UIImage? {
        text.firstIndex(of: ",").flatMap { Data(base64Encoded: String(text[text.index(after: $0)...])) }.flatMap(UIImage.init)
    }

    private func load() async {
        do { (status, trouble) = (try await session.get("authenticator"), nil) } catch is CancellationError {} catch { trouble = error }
    }
}
