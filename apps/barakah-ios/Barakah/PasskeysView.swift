import SwiftUI

/// The person's own passkeys, inside Sign-in and security. The words are the website's.
struct PasskeysView: View {
    static let icon = "person.badge.key.fill", color = "#8C6BB8"

    @StateObject private var run = Runner()
    @State private var kept: Passkeys.Kept?
    @State private var failed = false
    private struct New: Identifiable { let id = UUID(); let name: String }
    @State private var adding: New?
    @State private var removing: Passkeys.Passkey?
    @State private var renaming: Passkeys.Passkey?
    @State private var name = ""
    /// The server's question while a passkey is being added. It is kept when iPhone's sheet is closed,
    /// because the authenticator code that got it works only once.
    @State private var question: (asked: Date, is: PasskeyQuestion)?

    private var full: Bool { kept.map { $0.passkeys.count >= $0.most } ?? false }

    var body: some View {
        Form {
            if let kept {
                Group {
                    Section {
                        if kept.passkeys.isEmpty { Text("No passkeys yet").foregroundStyle(Color.soft) }
                        ForEach(kept.passkeys) { row($0) }
                        Button(action: add) {
                            Label("Add a passkey", systemImage: "plus.circle.fill").fontWeight(.semibold)
                        }
                        .disabled(full)
                    } footer: { Quiet {
                        VStack(alignment: .leading, spacing: 8) {
                            if full { Text("You can have up to \(kept.most) passkeys. Remove one first.") }
                            Text("Sign in with your face, fingerprint or screen lock, with no password or code to type. A passkey works only on Barakah's own site and app.")
                        }
                    } }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .overlay { if kept == nil { if failed { Unreachable { await load() } } else { ProgressView() } } }
        .page("Passkeys")
        .reports(run)
        .refreshable { await load() }
        .task { await load() }
        .sheet(item: $adding, onDismiss: { question = nil }) { new in
            ProofForm(title: "Add a passkey", hint: "To check that it's you. Then iPhone asks to save the passkey.", action: "Next", name: new.name) { proof in
                // The server's question lasts five minutes, and the sheet needs some of that.
                if question.map({ Date().timeIntervalSince($0.asked) > 200 }) ?? true { question = (Date(), try await Passkeys.question(proof.filter { $0.key != "name" })) }
                guard let now = question?.is else { return }
                let made = try await Passkeys.make(now)
                question = nil
                try await Passkeys.save(now, made, name: proof["name"] as? String ?? new.name)
                adding = nil
                run.notice = "Passkey added"
                await load()
            }
        }
        .sheet(item: $removing) { passkey in
            ProofForm(title: "Remove passkey", hint: "\(passkey.name) can no longer sign in. Delete it from Passwords too.", action: "Remove", danger: true) { proof in
                try await Passkeys.remove(passkey.id, proof: proof)
                removing = nil
                run.notice = "Passkey removed"
                await load()
            }
        }
        .alert("Rename passkey", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } }), presenting: renaming) { passkey in
            TextField("Name", text: $name)
            Button("Save") {
                let new = name
                run {
                    try await Passkeys.rename(passkey.id, new)
                    await load()
                    return "Passkey renamed"
                }
            }
            .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
            Button("Cancel", role: .cancel) {}
        }
    }

    private func add() {
        adding = New(name: passkeyName(for: UIDevice.current.model, among: kept?.passkeys.map(\.name) ?? []))
    }

    private func row(_ passkey: Passkeys.Passkey) -> some View {
        HStack(spacing: 12) {
            Badge(icon: Self.icon, color: Self.color, size: 38)
            VStack(alignment: .leading, spacing: 2) {
                Text(passkey.name)
                Text(words(passkey)).font(.footnote).foregroundStyle(Color.soft)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .accessibilityElement(children: .combine)
            Menu {
                if passkey.broken != true { Button("Rename", systemImage: "pencil") { name = passkey.name; renaming = passkey } }
                Button("Remove", systemImage: "trash", role: .destructive) { removing = passkey }
            } label: {
                Image(systemName: "ellipsis.circle.fill").font(.title2).symbolRenderingMode(.hierarchical).frame(minWidth: 44, minHeight: 44).contentShape(.rect)
            }
            .accessibilityLabel("Change \(passkey.name)")
        }
    }

    private func words(_ passkey: Passkeys.Passkey) -> String {
        func day(_ text: String?) -> String? { serverDate(text)?.formatted(date: .abbreviated, time: .omitted) }
        return "Added \(day(passkey.createdAt) ?? ""). " + (day(passkey.lastUsedAt).map { "Last used \($0)." } ?? "Not used yet.")
    }

    private func load() async {
        do { kept = try await Passkeys.all(); failed = false } catch { if !Task.isCancelled { failed = kept == nil } }
    }
}
