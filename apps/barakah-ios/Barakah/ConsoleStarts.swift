import SwiftUI

/// A start link that has just been made. The server never shows it again.
private struct MadeLink: View {
    let link: String
    let email: String
    let run: Runner

    var body: some View {
        Section {
            // One line: wrapped, iOS adds a hyphen that is not part of the link.
            Text(link).font(.footnote.monospaced()).lineLimit(1).truncationMode(.middle)
            ShareLink(item: link) { Label("Send the link", systemImage: "square.and.arrow.up") }
            Button("Copy", systemImage: "doc.on.doc") { run.notice = ConsoleClipboard.copy(link) }
        } header: { Text("Here is the link").foregroundStyle(Color.soft) } footer: { Quiet {
            Text("It is not shown again. It works once, for 7 days, and only for \(email).")
        } }
    }
}

struct ConsoleStartsPage: View {
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var starts: [ConsoleStart]?
    @State private var trouble: Error?
    @State private var making = false
    @State private var withdrawing: ConsoleStart?

    var body: some View {
        List {
            if let starts {
                Group {
                    Section {
                        Button { making = true } label: { ConsoleRow(icon: "plus", color: "#2F8F83", title: "Start a new household", about: "Make a link for one person") }
                    }
                    Section {
                        ForEach(starts) { start in
                            HStack {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(start.householdName).fontWeight(.semibold)
                                    Text(start.email).font(.footnote).foregroundStyle(Color.soft)
                                    Text("Made \(consoleTime(start.createdAt))").font(.caption).foregroundStyle(Color.soft)
                                }
                                Spacer(minLength: 8)
                                VStack(alignment: .trailing, spacing: 6) {
                                    ConsolePill(words: ConsoleRules.startStatus(start.status), tone: start.status == "used" ? .good : start.status == "waiting" ? .note : .stop)
                                    if start.status == "waiting" {
                                        Button("Withdraw") { withdrawing = start }.font(.footnote.weight(.semibold)).foregroundStyle(ConsoleLook.coral)
                                            .buttonStyle(.borderless).frame(minWidth: 44, minHeight: 44).contentShape(.rect).accessibilityLabel("Withdraw the link for \(start.householdName)")
                                    }
                                }
                            }
                            .swipeActions { if start.status == "waiting" { Button("Withdraw", systemImage: "xmark") { withdrawing = start }.tint(Color(hex: "#C2553C")) } }
                        }
                        if starts.isEmpty { Text("No start links yet.").foregroundStyle(Color.soft) }
                    } header: { Text("Start links").foregroundStyle(Color.soft) } footer: { Quiet { Text("Each works once, for 7 days, and only for its own email.") } }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .consolePage("Start links")
        .consoleLoading(ready: starts != nil, trouble) { await load() }
        .refreshable { await load() }
        .task { await load() }
        .reports(run)
        .sheet(isPresented: $making, onDismiss: { Task { await load() } }) { NavigationStack { StartLinkForm() }.environmentObject(session) }
        .alert("Withdraw this link?", isPresented: Binding(get: { withdrawing != nil }, set: { if !$0 { withdrawing = nil } }), presenting: withdrawing) { start in
            Button("Withdraw", role: .destructive) {
                run {
                    try await session.send("starts", method: "DELETE", query: ["id": start.id], nil)
                    await load()
                    return "Withdrawn."
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("The link for \($0.householdName) stops working at once.") }
    }

    private func load() async {
        struct Read: Decodable { let starts: [ConsoleStart] }
        do {
            let read: Read = try await session.get("starts")
            (starts, trouble) = (read.starts, nil)
        } catch is CancellationError {} catch { trouble = error }
    }
}

private struct StartLinkForm: View {
    @EnvironmentObject private var session: ConsoleSession
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var email = ""
    @State private var name = ""
    @State private var link: String?

    var body: some View {
        Form {
            Group {
                if let link {
                    MadeLink(link: link, email: email, run: run)
                } else {
                    Section {
                        TextField("Their email", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                        TextField("Household name", text: $name).textInputAutocapitalization(.words)
                    } footer: { Quiet { Text("The link works once, for 7 days, and only for this email. Send it yourself.") } }
                    Section {
                        Button("Make the link") {
                            run {
                                struct Made: Decodable { let link: String }
                                email = email.trimmingCharacters(in: .whitespacesAndNewlines)
                                let made: Made = try session.read(try await session.send("starts", ["email": email, "householdName": name.trimmingCharacters(in: .whitespacesAndNewlines)]))
                                link = made.link
                                return nil
                            }
                        }
                        .fontWeight(.semibold).disabled(blank(email) || blank(name))
                    }
                }
            }
            .listRowBackground(Color("CardFill"))
        }
        .page("Start a household")
        .bar(AppOwnerLook.night)
        // Nor while it is being made.
        .toolbar { ToolbarItem(placement: link == nil ? .cancellationAction : .confirmationAction) { Button(link == nil ? "Cancel" : "Done") { dismiss() }.disabled(run.busy) } }
        // The link is shown only now, so a stray swipe must not take it away.
        .interactiveDismissDisabled(run.busy || link != nil)
        .reports(run)
    }

    private func blank(_ text: String) -> Bool { text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty }
}

// MARK: Requests: people who asked to start a household from the public page

struct ConsoleRequestsPage: View {
    let count: (Int) -> Void
    @EnvironmentObject private var session: ConsoleSession
    @StateObject private var run = Runner()
    @State private var requests: [ConsoleRequest]?
    @State private var trouble: Error?
    /// Every link made here, newest first: each is shown only now, so one must not take another's place.
    @State private var made: [(email: String, link: String)] = []
    @State private var dismissing: ConsoleRequest?

    var body: some View {
        ScrollViewReader { scroll in
        List {
            if let requests {
                Group {
                    ForEach(made, id: \.link) { MadeLink(link: $0.link, email: $0.email, run: run) }
                    ForEach(requests) { request in
                        Section {
                            VStack(alignment: .leading, spacing: 4) {
                                Text(request.name.isEmpty ? "Someone" : request.name).fontWeight(.semibold)
                                Text(request.email).font(.subheadline).foregroundStyle(Color.soft).textSelection(.enabled)
                                Text(consoleTime(request.createdAt)).font(.caption).foregroundStyle(Color.soft)
                                // Words from a stranger: shown as they are, never as a link.
                                if let reason = request.reason, !reason.isEmpty { Text(verbatim: "“\(reason)”").font(.subheadline).padding(.top, 4) }
                            }
                            Button("Make a start link") { start(request) }.fontWeight(.semibold)
                            Button("Dismiss") { dismissing = request }.foregroundStyle(ConsoleLook.coral)
                        }
                    }
                    if requests.isEmpty { Section { ConsoleRow(icon: "checkmark", color: "#1F8F78", title: "No requests waiting", about: "People who ask to start a household from the public page appear here.") } }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        // The new link is at the top, wherever its request was.
        .onChange(of: made.first?.link) { _, link in withAnimation(Motion.or(.snappy)) { scroll.scrollTo(link, anchor: .top) } }
        }
        .navigationBarBackButtonHidden(run.busy)
        .consolePage("Requests")
        .consoleLoading(ready: requests != nil, trouble) { await load() }
        .refreshable { await load() }
        .task { await load() }
        .reports(run)
        .alert("Dismiss this request?", isPresented: Binding(get: { dismissing != nil }, set: { if !$0 { dismissing = nil } }), presenting: dismissing) { request in
            Button("Dismiss", role: .destructive) {
                run {
                    try await session.send("requests", ["id": request.id, "action": "dismiss"])
                    await load()
                    return "Dismissed."
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { _ in Text("They are not told. They can ask again.") }
    }

    private func start(_ request: ConsoleRequest) {
        run {
            struct Made: Decodable { let link: String }
            let answer: Made = try session.read(try await session.send("requests", ["id": request.id, "action": "start"]))
            withAnimation(Motion.or(.snappy)) { made.insert((request.email, answer.link), at: 0) }
            await load()
            return "Link made. Send it to them yourself."
        }
    }

    private func load() async {
        struct Read: Decodable { let requests: [ConsoleRequest] }
        do {
            let read: Read = try await session.get("requests")
            (requests, trouble) = (read.requests, nil)
            count(read.requests.count)
        } catch is CancellationError {} catch { trouble = error }
    }
}
