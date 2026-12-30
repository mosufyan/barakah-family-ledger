import SwiftUI
import UniformTypeIdentifiers

/// Shares a locked file with people by email address. Each one needs the link and a code sent to that address.
struct SecureShareView: View {
    let file: URL
    let title: String
    @Environment(\.dismiss) private var dismiss
    @State private var typed = ""
    @State private var people: [String] = []
    @State private var hours = 24
    @State private var opens = 3
    @State private var password = ""
    @State private var byEmail = true
    @State private var made: Made?
    @State private var busy = false
    @State private var problem: String?
    @State private var noEmail = false
    @FocusState private var naming: Bool

    private struct Made { let link: String; let until: Date?; let emailed: Int }
    private struct Answer: Decodable { let expiresAt: String; let emailed: Int; let origin: String }

    private static let lasts = [(1, "1 hour"), (24, "1 day"), (72, "3 days"), (168, "7 days"), (720, "30 days")]
    private static let largest = 3_000_000

    var body: some View {
        NavigationStack {
            Group { if let made { done(made) } else { form } }
                .page(made == nil ? "Share securely" : "Ready")
                .toolbar {
                    ToolbarItem(placement: made == nil ? .cancellationAction : .confirmationAction) { Button(made == nil ? "Cancel" : "Done") { dismiss() } }
                }
        }
        .interactiveDismissDisabled(busy)
        .sensoryFeedback(.success, trigger: made?.link)
    }

    private var form: some View {
        Form {
            Group {
                if noEmail { Label("Email is not set up on the server yet, so nobody could get their code. Set it up before you share.", systemImage: "envelope.badge.shield.half.filled").foregroundStyle(Color("Bad")) }
                if let problem { Label(problem, systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) }
                Section {
                    ForEach(people, id: \.self) { person in
                        HStack {
                            Text(person).lineLimit(1).truncationMode(.middle)
                            Spacer()
                            Button("Remove \(person)", systemImage: "minus.circle.fill") { people.removeAll { $0 == person } }.labelStyle(.iconOnly).foregroundStyle(Color("Bad")).buttonStyle(.plain)
                        }
                    }
                    TextField("name@example.com", text: $typed)
                        .keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .focused($naming).submitLabel(.next).onSubmit { if add() { naming = true } }
                        .accessibilityLabel("Email address")
                } header: { Text("Who is it for?").foregroundStyle(Color.soft) } footer: { Quiet { Text("Each person must enter a code we send to that address.") } }
                Section {
                    Picker("Link works for", selection: $hours) { ForEach(Self.lasts, id: \.0) { Text($0.1).tag($0.0) } }
                    Picker("Each person can open it", selection: $opens) { Text("Once").tag(1); Text("3 times").tag(3); Text("10 times").tag(10) }
                }
                Section {
                    SecureField("Extra password (optional)", text: $password).textContentType(.newPassword)
                } footer: { Quiet { Text("Tell them this yourself, by phone or message. We never see it and cannot recover it.") } }
                Section {
                    Picker("How they get the link", selection: $byEmail) {
                        Text("Email it for me").tag(true)
                        Text("I'll send the link myself").tag(false)
                    }
                    .pickerStyle(.inline).labelsHidden()
                } header: { Text("How should they get the link?").foregroundStyle(Color.soft) } footer: { Quiet {
                    Text(byEmail
                        ? "The key to the file is part of the link, so it passes through our server and their email. Add a password if you want neither to be enough."
                        : "Most private. The key never leaves this phone until you send the link.")
                } }
            }
            .listRowBackground(Color("CardFill"))
        }
        .disabled(busy)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom) {
            Button(action: send) {
                Group { if busy { ProgressView().tint(Color("CardFill")) } else { Label(byEmail ? "Send link by email" : "Make the link", systemImage: AppLock.symbol ?? "lock.fill").fontWeight(.semibold) } }
                    .foregroundStyle(Color("CardFill")).frame(maxWidth: .infinity, minHeight: 52).background(Color.brand, in: .capsule)
            }
            .buttonStyle(Pressed()).disabled(busy || (people.isEmpty && typed.isEmpty))
            .frame(maxWidth: 480).padding(.horizontal).padding(.vertical, 10)
            // Until there is an address the button is faint, and the words under it showed through.
            .frame(maxWidth: .infinity).background(Color("Page"))
        }
        .onAppear { naming = true }
        .task {
            struct Answer: Decodable { let canEmail: Bool }
            guard let data = try? await Server.call("api/shares"), let answer = try? JSONDecoder().decode(Answer.self, from: data) else { return }
            noEmail = !answer.canEmail
        }
    }

    private func done(_ made: Made) -> some View {
        let sent = byEmail && made.emailed == people.count
        return ScrollView {
            VStack(spacing: 18) {
                Badge(icon: sent ? "paperplane.fill" : "link", color: Theme.dashboard, size: 84).padding(.top, 24)
                Text(sent ? "Sent" : byEmail && made.emailed == 0 ? "The email did not go out. Send the link yourself." : byEmail ? "The email reached \(made.emailed) of \(people.count)" : "Your link is ready").font(.system(.title, design: .serif).weight(.medium)).multilineTextAlignment(.center)
                Text("\(people.formatted(.list(type: .and))) can open it\(made.until.map { " until \($0.formatted(date: .abbreviated, time: .shortened))" } ?? "").")
                    .multilineTextAlignment(.center)
                if let link = URL(string: made.link) {
                    ShareLink(item: link) { Label("Send the link", systemImage: "square.and.arrow.up").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 50).background(Color("CardFill"), in: .capsule) }
                        .buttonStyle(Pressed())
                }
                Text("This is the only time the link is shown.\(password.isEmpty ? "" : " Remember to tell them the password.") You can stop sharing at any time in More, under Shared files.")
                    .font(.footnote).foregroundStyle(Color.soft).multilineTextAlignment(.center)
            }
            .frame(maxWidth: 480).padding(20).frame(maxWidth: .infinity)
        }
    }

    @discardableResult private func add() -> Bool {
        for part in typed.lowercased().split(whereSeparator: { ", ;\n".contains($0) }).map(String.init) {
            guard part.wholeMatch(of: /[^@\s]+@[^@\s]+\.[^@\s]+/) != nil else { problem = "“\(part)” is not an email address."; return false }
            if !people.contains(part) { people.append(part) }
        }
        (typed, problem) = ("", nil)
        return true
    }

    private func send() {
        guard add(), !people.isEmpty, !busy else { return }
        busy = true
        problem = nil
        Task {
            defer { busy = false }
            do {
                guard await AppLock.shared.approve("Share \(title) with \(people.formatted(.list(type: .and)))") else { throw Problem("Nothing was shared. \(Biometry.now.orPasscode) is needed.") }
                let (name, type, data) = try contents()
                let words = password
                let locked = try await Task.detached(priority: .userInitiated) { try ShareLock(name: name, type: type, data: data, password: words) }.value
                var body: [String: Any] = [
                    "id": locked.id, "token": locked.token, "salt": locked.salt, "body": locked.body, "hasPassword": !password.isEmpty,
                    "title": title, "emails": people, "hours": hours, "maxOpens": opens,
                ]
                if byEmail { body["emailKey"] = locked.key }
                let answer: Answer = try await Server.post("api/shares", body, timeout: 60)
                made = Made(link: locked.link(answer.origin), until: SharedFile.date(answer.expiresAt), emailed: answer.emailed)
            } catch { problem = error.localizedDescription }
        }
    }

    /// A picture that is too large goes as a slightly more compressed one.
    private func contents() throws -> (String, String, Data) {
        let data = try Data(contentsOf: file)
        let type = UTType(filenameExtension: file.pathExtension)
        if data.count <= Self.largest { return (file.lastPathComponent, type?.preferredMIMEType ?? "application/octet-stream", data) }
        if type?.conforms(to: .image) == true, let small = UIImage(data: data)?.jpegData(compressionQuality: 0.9), small.count <= Self.largest {
            return (file.deletingPathExtension().lastPathComponent + ".jpg", "image/jpeg", small)
        }
        throw Problem("The file is too large to share this way. The limit is 3 MB.")
    }
}

/// One file the owner shared, and who opened it.
struct SharedFile: Decodable, Identifiable {
    struct Person: Decodable, Identifiable {
        let email: String
        let opens: Int
        let lastOpenedAt: String?
        let blocked: Bool
        var id: String { email }
    }
    let id, title, status, expiresAt, createdAt: String
    let hasPassword: Bool
    let people: [Person]

    static func date(_ text: String) -> Date? { try? Date(text, strategy: .iso8601.year().month().day().time(includingFractionalSeconds: true)) }
}

struct SharedFilesView: View {
    @StateObject private var run = Runner()
    @State private var files: [SharedFile]?
    @State private var problem: String?
    @State private var stopping: SharedFile?
    private struct Answer: Decodable { let shares: [SharedFile] }
    private struct Done: Decodable { let ok: Bool }

    var body: some View {
        Group {
            if let files, files.isEmpty {
                EmptyState("Nothing shared yet", systemImage: "lock.doc.fill", description: Text("Make a file under Reports and backup, then choose Share securely."))
            } else if let files {
                List(files) { file in
                    Section { row(file) }.listRowBackground(Color("CardFill"))
                }
                .scrollContentBackground(.hidden)
            } else if let problem {
                ContentUnavailableView { Label { Text("Could not load") } icon: { Image(systemName: "wifi.exclamationmark").foregroundStyle(Color(hex: "#E0664C").gradient) } } description: { Text(problem) } actions: { Button("Try again") { Task { await load() } } }
            } else { ProgressView().frame(maxWidth: .infinity, maxHeight: .infinity) }
        }
        .page("Shared files")
        .reports(run)
        .task { await load() }
        .refreshable { await load() }
        .alert("Stop sharing \(stopping?.title ?? "")?", isPresented: Binding(get: { stopping != nil }, set: { if !$0 { stopping = nil } }), presenting: stopping) { file in
            Button("Stop sharing", role: .destructive) {
                run {
                    let _: Done = try await Server.post("api/shares", ["action": "stop", "id": file.id])
                    await load()
                    return "The link no longer works"
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { _ in Text("The link stops at once, and the locked file is deleted. A copy someone already saved stays with them.") }
    }

    @ViewBuilder private func row(_ file: SharedFile) -> some View {
        let active = file.status == "active"
        HStack(spacing: 12) {
            Badge(icon: active ? "lock.doc.fill" : "lock.slash.fill", color: active ? "#2FA08A" : "#6B7FA8")
            VStack(alignment: .leading, spacing: 2) {
                Text(file.title).font(.headline)
                Text(active ? "Until \(day(file.expiresAt))" : "\(file.status == "stopped" ? "Stopped" : "Ended"), shared \(day(file.createdAt))").font(.footnote).foregroundStyle(Color.soft)
            }
        }
        .accessibilityElement(children: .combine)
        ForEach(file.people) { person in
            VStack(alignment: .leading, spacing: 2) {
                Text(person.email).lineLimit(1).truncationMode(.middle)
                Text(person.blocked ? "Blocked after too many wrong codes" : person.opens == 0 ? "Not opened yet" : "Opened \(person.opens == 1 ? "once" : "\(person.opens) times")\(person.lastOpenedAt.map { ", last \(day($0))" } ?? "")")
                    .font(.footnote).foregroundStyle(person.blocked ? Color("Bad") : Color.soft)
            }
            .accessibilityElement(children: .combine)
        }
        if active { Button("Stop sharing", role: .destructive) { stopping = file } }
    }

    private func day(_ text: String) -> String { SharedFile.date(text)?.formatted(date: .abbreviated, time: .shortened) ?? "" }

    private func load() async {
        do {
            let answer: Answer = try JSONDecoder().decode(Answer.self, from: try await Server.call("api/shares"))
            (files, problem) = (answer.shares, nil)
        } catch is CancellationError {} catch { problem = error.localizedDescription }
    }
}
