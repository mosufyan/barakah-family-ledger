import SwiftUI
import UniformTypeIdentifiers

/// Asks for the password, and a code when the authenticator is on.
struct ProofForm: View {
    let title, hint, action: String
    var danger = false
    /// Asked first, for something that gets a name of its own: the name to start with. `work` gets it as "name".
    var name: String?
    let work: ([String: Any]) async throws -> Void
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var password = ""
    @State private var code = ""
    /// Kept here once changed. A binding from the page behind reaches the toolbar's button too late.
    @State private var newName: String?

    private var needsCode: Bool { store.member?.mfaEnabled == true }
    private var chosen: String { (newName ?? name ?? "").trimmingCharacters(in: .whitespaces) }

    var body: some View {
        NavigationStack {
            Form {
                if let name { Section("Name") { TextField("Name", text: Binding(get: { newName ?? name }, set: { newName = $0 })).autocorrectionDisabled() }.listRowBackground(Color("CardFill")) }
                Section {
                    SecurityView.AccountEmail()
                    SecureField("Your password", text: $password).textContentType(.password)
                    if needsCode {
                        HStack {
                            TextField("Authenticator or backup code", text: $code).textContentType(.oneTimeCode).textInputAutocapitalization(.never).autocorrectionDisabled().frame(minHeight: 44)
                            PasteCode(code: $code)
                        }
                    }
                } footer: { Quiet { Text(hint) } }
                    .listRowBackground(Color("CardFill"))
            }
            .page(title)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { password = ""; dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button(action, role: danger ? .destructive : nil) {
                        run {
                            try await work(["password": password, "code": code].merging(name == nil ? [:] : ["name": chosen]) { $1 })
                            return nil
                        }
                    }
                    .fontWeight(.semibold).disabled(password.isEmpty || (needsCode && code.isEmpty) || (name != nil && chosen.isEmpty))
                }
            }
            .reports(run)
        }
    }
}

/// Sign-in codes and the household's recovery key, inside Sign-in and security.
struct RecoverySections: View {
    private struct Status: Decodable { let ready: Bool; let createdAt: String?; let code: String? }
    private struct Codes: Decodable { let recoveryCodes: [String] }
    private enum Making: String, Identifiable { case codes, key; var id: String { rawValue } }
    private struct Once: Identifiable { let id = UUID(); let kind: Making; let title, hint: String; let lines: [String] }

    @EnvironmentObject private var store: LedgerStore
    @State private var key: Status?
    @State private var unreachable = false
    @State private var making: Making?
    @State private var made: Once?
    @State private var shown: Once?

    var body: some View {
        // Read here, so the row changes as soon as new codes are made.
        let left = store.member?.recoveryCodesLeft ?? 0
        if store.member?.mfaEnabled == true {
            Section {
                LabeledContent {
                    Text("\(left) left").foregroundStyle(left < 3 ? Color("Bad") : Color.soft)
                } label: { Label("Backup codes", systemImage: "number") }
                button("Make new backup codes", .codes)
            } header: { Text("If you lose access").foregroundStyle(Color.soft) } footer: { Quiet { Text("Each one works once in place of your authenticator, if you lose your phone. For a forgotten password, choose Forgot password when you sign in.") } }
        }
        if store.member?.isOwner == true {
            Section {
                LabeledContent {
                    if let key { Text(key.ready ? "Made \(day(key.createdAt))" : "Not made yet").foregroundStyle(key.ready ? Color.soft : Color("Bad")) } else if unreachable { Text("Not available") } else { ProgressView() }
                } label: { Label("Recovery key", systemImage: "key.fill") }
                if let key { button(key.ready ? "Make a new key" : "Make the key", .key) }
            } footer: { Quiet { Text("Opens your household's encrypted data if the server ever loses its own key. Without it, nobody could.") } }
                .task { await load() }
        }
    }

    /// Each button brings its own forms, since either section may be missing.
    private func button(_ title: String, _ kind: Making) -> some View {
        Button(title) { making = kind }
            .sheet(item: Binding(get: { making == kind ? kind : nil }, set: { making = $0 }), onDismiss: { shown = made; made = nil }) { form($0) }
            .sheet(item: Binding(get: { shown?.kind == kind ? shown : nil }, set: { shown = $0 })) { once($0) }
    }

    private func load() async {
        do { key = try JSONDecoder().decode(Status.self, from: try await Server.call("api/owner/recovery")) } catch { unreachable = true }
    }

    private func day(_ text: String?) -> String {
        let read = ISO8601DateFormatter()
        read.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return text.flatMap(read.date)?.formatted(date: .abbreviated, time: .omitted) ?? ""
    }

    @ViewBuilder private func form(_ what: Making) -> some View {
        switch what {
        case .codes:
            ProofForm(title: "New backup codes", hint: "The codes you saved before stop working.", action: "Make") { proof in
                let answer: Codes = try await Server.post("api/auth/mfa/recovery-codes", proof)
                made = Once(kind: .codes, title: "Your backup codes", hint: "Each one works once. They are shown only now.", lines: answer.recoveryCodes)
                making = nil
                await store.refresh()
            }
        case .key:
            ProofForm(title: "Recovery key", hint: key?.ready == true ? "The key you saved before stops working." : "One key for the whole household. Keep it away from this phone, such as on paper or in a password manager.", action: "Make") { proof in
                let answer: Status = try await Server.post("api/owner/recovery", proof.merging(["action": "create"]) { $1 })
                key = answer
                made = Once(kind: .key, title: "Your recovery key", hint: "Anyone with this key and the stored data can read it. It is shown only now, and we cannot find it for you later.", lines: [answer.code ?? ""])
                making = nil
            }
        }
    }

    private func once(_ what: Once) -> some View {
        NavigationStack {
            Form {
                Section {
                    ForEach(what.lines, id: \.self) { Text($0).font(.body.monospaced()).textSelection(.enabled).privacySensitive() }
                } footer: { Quiet { Text(what.hint) } }
                    .listRowBackground(Color("CardFill"))
                Section { ShareLink("Save somewhere safe", item: what.lines.joined(separator: "\n")) }
                    .listRowBackground(Color("CardFill"))
            }
            .page(what.title)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("I saved \(what.lines.count > 1 ? "them" : "it")") { shown = nil }.fontWeight(.semibold) } }
        }
        .interactiveDismissDisabled()
    }
}

/// Shown in place of the app when the server cannot open the household's data.
struct LockedView: View {
    let owner: Bool
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var key = ""

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        VStack(spacing: 14) {
                            Badge(icon: "lock.shield.fill", color: "#11464A", size: 64)
                            Text("Your data is locked, and safe").font(.title2.weight(.semibold)).multilineTextAlignment(.center)
                            Text(owner ? "The server cannot find the key that opens it. Enter the recovery key you saved to unlock everything." : "The owner of your household can unlock it with their recovery key. Nothing has been deleted.")
                                .multilineTextAlignment(.center).foregroundStyle(Color.soft)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                    }
                    if owner {
                        Section {
                            HStack {
                                TextField("Recovery key", text: $key, axis: .vertical).font(.body.monospaced()).textInputAutocapitalization(.characters).autocorrectionDisabled().frame(minHeight: 44)
                                PasteButton(payloadType: String.self) { texts in
                                    let text = texts.first ?? ""
                                    Task { @MainActor in key = text.trimmingCharacters(in: .whitespacesAndNewlines) }
                                }
                                .buttonBorderShape(.capsule).labelStyle(.iconOnly)
                            }
                            Button("Unlock") {
                                run {
                                    let _: Server.Done = try await Server.post("api/owner/recovery", ["action": "unlock", "code": key])
                                    await store.refresh()
                                    return nil
                                }
                            }
                            .fontWeight(.semibold).disabled(key.isEmpty)
                        } footer: { Quiet { Text("No recovery key? Putting the server's earlier key back also unlocks it. Nothing has been deleted.") } }
                    }
                    Section {
                        Button("Try again") { run { await store.refresh(); return nil } }
                        Button("Sign out", role: .destructive) { run { try await store.signOut(); return nil } }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Barakah")
            .reports(run)
        }
    }
}

// MARK: Backups

/// A backup someone picked, open or still locked.
struct BackupChoice: Identifiable {
    let id = UUID()
    var locked: BackupLock?
    var ledger: [String: Any] = [:]
    var daily: DailyBook?

    init(_ file: Data) throws {
        if let lock = BackupLock(file: file) { locked = lock } else { try read(["ledger": try JSONSerialization.jsonObject(with: file)]) }
    }

    mutating func open(_ content: Data) throws {
        try read(try JSONSerialization.jsonObject(with: content) as? [String: Any] ?? [:])
        locked = nil
    }

    private mutating func read(_ content: [String: Any]) throws {
        guard let ledger = content["ledger"] as? [String: Any], let years = ledger["years"] as? [String: Any], !years.isEmpty else { throw Problem("That file is not a Barakah backup.") }
        self.ledger = ledger
        if let part = content["daily"] as? [String: Any] { daily = try JSONDecoder().decode(DailyBook.self, from: try SafeJSON.data(part)) }
    }
}

/// Opens a backup and asks which parts should replace what is there now.
struct RestoreForm: View {
    @State var choice: BackupChoice
    let done: () -> Void
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var password = ""
    @State private var household = false
    @State private var mine = false
    @State private var sure = false

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    if choice.locked != nil {
                        Section { SecureField("Password for this file", text: $password).textContentType(.password).onSubmit(open) } footer: { Quiet { Text("The one you chose when you saved it.") } }
                    } else {
                        Section {
                            Toggle(isOn: $household) { part("Family", "\((choice.ledger["years"] as? [String: Any] ?? [:]).keys.sorted().formatted(.list(type: .and))). For everyone.") }
                            if let daily = choice.daily { Toggle(isOn: $mine) { part("My Daily", "\(plural(daily.entries.count, "transaction")). Only yours.") } }
                        } header: { Text("What should it replace?").foregroundStyle(Color.soft) } footer: { Quiet { Text("What is there now is lost.") } }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Restore a backup")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if choice.locked != nil { Button("Open", action: open).fontWeight(.semibold).disabled(password.isEmpty) } else {
                        Button("Replace", role: .destructive) { sure = true }.disabled(!household && !mine)
                    }
                }
            }
            .reports(run)
            .alert(household && mine ? "Replace Family and your Daily?" : household ? "Replace everything in Family?" : "Replace your Daily?", isPresented: $sure) {
                Button("Replace", role: .destructive, action: replace)
                Button("Cancel", role: .cancel) {}
            } message: { Text(household ? "Everything in Family now is replaced for the whole household." : "Everything in your Daily now is replaced.") }
        }
    }

    private func part(_ title: String, _ hint: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title)
            Text(hint).font(.footnote).foregroundStyle(Color.soft)
        }
    }

    private func open() {
        guard let lock = choice.locked else { return }
        let secret = password
        run {
            guard let content = try? await Task.detached(operation: { try lock.open(password: secret) }).value else { throw Problem("That password does not open this backup, or the file is damaged.") }
            try choice.open(content)
            password = ""
            return nil
        }
    }

    private func replace() {
        run {
            if mine, let daily = choice.daily {
                await DailyStore.shared.goHome()
                await DailyStore.shared.refresh()
                try await DailyStore.shared.change { $0 = daily }
            }
            if household { try await store.save(.ledger("restore", ["ledger": choice.ledger])) }
            done()
            return nil
        }
    }
}
