import PhotosUI
import SwiftUI

/// Who can open the ledger, and what each person may do.
struct PeopleView: View {
    struct Person: Decodable, Identifiable {
        let id, email, name, role: String
        let mfaEnabled: Bool
        let avatarData: String?
        var shown: String { name.isEmpty ? email : name }
    }
    struct Invite: Decodable, Identifiable {
        let id, email, role, name, status: String
        let expiresAt: String?
        var shown: String { name.isEmpty ? email : name }
    }
    struct Request: Decodable, Identifiable {
        let id, firstName, lastName, email, reason, status: String
        var shown: String { "\(firstName) \(lastName)".trimmingCharacters(in: .whitespaces) }
    }
    private struct People: Decodable { let members: [Person] }
    private struct Invites: Decodable { let invites: [Invite] }
    private struct Requests: Decodable { let requests: [Request] }
    struct Said: Decodable {
        struct Invite: Decodable { let email, link, role: String? }
        struct Member: Decodable { let role: String? }
        let member: Member?
        let message: String?
        let warning: String?
        let invite: Invite?
        /// Only there when the email did not go out.
        var link: JoinLink? {
            guard warning != nil, let link = invite?.link, let url = URL(string: link) else { return nil }
            return JoinLink(url: url, email: invite?.email ?? "")
        }
        /// Said when the website gave another role than the one chosen.
        func otherRole(than asked: String) -> String? {
            guard let got = member?.role ?? invite?.role, got != asked else { return nil }
            return "The website made this person a \(got.capitalized), not a \(asked.capitalized). It may need its newest version. You can change their role in People."
        }
    }
    struct JoinLink: Identifiable { let url: URL; let email: String; var id: URL { url } }

    private enum Question: Identifiable {
        case role(Person, String), devices(Person), remove(Person), revoke(Invite), deny(Request)
        var id: String {
            switch self {
            case let .role(p, role): return "role\(p.id)\(role)"
            case let .devices(p): return "devices\(p.id)"
            case let .remove(p): return "remove\(p.id)"
            case let .revoke(i): return "revoke\(i.id)"
            case let .deny(r): return "deny\(r.id)"
            }
        }
    }

    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var people: [Person] = []
    @State private var invites: [Invite] = []
    @State private var requests: [Request] = []
    @State private var loaded = false
    @State private var unreachable = false
    @State private var asking: Question?
    @State private var inviting = false
    @State private var joinLink: JoinLink?
    @State private var photo: PhotosPickerItem?
    @State private var choosingPhoto = false
    @State private var takingPhoto = false
    @State private var taken: UIImage?
    @State private var editing: PhotoEditor.Picture?
    @State private var resetting: Person?

    private var owner: Bool { store.member?.isOwner == true }

    var body: some View {
        List {
            if owner, !requests.isEmpty {
                Section("Waiting for your answer") { ForEach(requests, content: request) }
            }
            Section { ForEach(people, content: person) } footer: { Quiet {
                if loaded { Text(owner ? "Tap ••• beside someone to change their role." : "Only the household owner can invite people or change what they may do.") }
            } }
            Section {
                NavigationLink { GoodToKnowPage() } label: {
                    HStack(spacing: 14) {
                        Badge(icon: "person.text.rectangle.fill", color: "#7A5BB5", size: 38)
                        VStack(alignment: .leading, spacing: 1) {
                            Text("Roles and limits")
                            Text("What each person can do, and how much fits").font(.footnote).foregroundStyle(Color.soft)
                        }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            if owner, !invites.isEmpty {
                Section("Invites") { ForEach(invites, content: invite) }
            }
        }
        .overlay {
            if unreachable, people.isEmpty { Unreachable { await load() } } else if !loaded { ProgressView() }
        }
        .page("People")
        .toolbar {
            if owner { ToolbarItem(placement: .topBarTrailing) { Button("Invite someone", systemImage: "person.badge.plus") { inviting = true } } }
        }
        .task { await load() }
        .refreshable { await load() }
        .reports(run)
        .sheet(isPresented: $inviting) { InviteForm { said, email, other in
                joinLink = said.link
                if let other { run.problem = other } else if said.link == nil { run.notice = said.warning ?? "Invite sent to \(email)" }
                Task { await load() }
            }
        }
        .sheet(item: $joinLink) { JoinLinkView(link: $0) }
        // Opened from the screen: a picker inside a menu closes with the menu.
        .photosPicker(isPresented: $choosingPhoto, selection: $photo, matching: .images)
        .onChange(of: photo) { _, picked in if let picked { open(picked) } }
        .fullScreenCover(isPresented: $takingPhoto, onDismiss: {
            if let taken { editing = .init(image: taken) }
            taken = nil
        }) { Camera { taken = $0 }.ignoresSafeArea() }
        .sheet(item: $resetting) { person in
            ProofForm(title: "Reset authenticator", hint: "\(person.shown) is signed out everywhere and their passkeys are removed. They then sign in with only their password and set up a new authenticator. Do this only after you have spoken to them.", action: "Reset", danger: true) { proof in
                let said: Said = try await Server.post("api/members", proof.merging(["id": person.id, "action": "reset-mfa"]) { $1 })
                resetting = nil
                run.notice = said.message
                await load()
            }
        }
        .sheet(item: $editing) { PhotoEditor(picture: $0.image) { try await savePhoto($0) } }
        .alert(title, isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } }), presenting: asking) { question in
            switch question {
            case let .role(person, role):
                Button("Make \(GoodToKnow.role(role).name)") { act("api/members", ["id": person.id, "role": role]) }
            case let .devices(person):
                Button("Sign out", role: .destructive) { act("api/members", ["id": person.id, "action": "revoke-sessions"]) }
            case let .remove(person):
                Button("Remove", role: .destructive) { delete("api/members", ["id": person.id]) }
            case let .revoke(invite):
                Button("Withdraw invite", role: .destructive) { delete("api/invites", ["id": invite.id]) }
            case let .deny(request):
                Button("Say no", role: .destructive) { act("api/access-request/review", ["id": request.id, "action": "deny"]) }
            }
            Button("Back", role: .cancel) {}
        } message: { question in
            switch question {
            case let .role(person, role):
                Text([GoodToKnow.role(role).about, store.core.roleChangeNote(from: person.role, to: role, name: person.shown), "\(person.shown) will need to sign in again."].filter { !$0.isEmpty }.joined(separator: " "))
            case let .devices(person): Text("\(person.shown) will need to sign in again on every device.")
            case let .remove(person): Text("\(person.shown) will no longer be able to open Barakah. Their own Daily and its receipts are deleted for good. The totals it sent to Family stay.")
            case let .revoke(invite): Text("The link sent to \(invite.email) will stop working.")
            case let .deny(request): Text("\(request.shown) will not get access.")
            }
        }
    }

    private var title: String {
        switch asking {
        case let .role(person, role): return "Make \(person.shown) \(GoodToKnow.role(role).a)?"
        case let .devices(person): return "Sign \(person.shown) out everywhere?"
        case let .remove(person): return "Remove \(person.shown)?"
        case .revoke: return "Withdraw this invite?"
        case let .deny(request): return "Say no to \(request.shown)?"
        case nil: return ""
        }
    }

    private func person(_ person: Person) -> some View {
        let me = person.id == store.member?.id
        return HStack(spacing: 14) {
            if me {
                Menu { photoChoices(person) } label: {
                    Face(photo: person.avatarData, name: person.shown).frame(width: 52, height: 52)
                        .overlay(alignment: .bottomTrailing) {
                            Image(systemName: "camera.circle.fill").symbolRenderingMode(.palette)
                                .foregroundStyle(.white, Color("Brand")).font(.system(size: 20)).offset(x: 3, y: 3)
                        }
                }
                .accessibilityLabel("Your photo")
            } else {
                Face(photo: person.avatarData, name: person.shown).frame(width: 52, height: 52)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(me ? "\(person.shown) (you)" : person.shown).font(.headline)
                Text(person.email).font(.subheadline).foregroundStyle(Color.soft).lineLimit(1).truncationMode(.middle)
                HStack(spacing: 6) {
                    Image(systemName: GoodToKnow.role(person.role).symbol).foregroundStyle(Color(hex: GoodToKnow.role(person.role).color)).accessibilityHidden(true)
                    Text(GoodToKnow.role(person.role).name)
                    if person.mfaEnabled { Image(systemName: "checkmark.shield.fill").foregroundStyle(Color("Good")).accessibilityLabel("Uses an authenticator") }
                }
                .font(.footnote).foregroundStyle(Color.soft)
            }
            Spacer(minLength: 0)
            if owner, !me, person.role != "owner" {
                Menu {
                    ForEach(GoodToKnow.choices.filter { $0.id != person.role }) { next in
                        Button("Make \(next.name)", systemImage: next.symbol) { asking = .role(person, next.id) }
                    }
                    Button("Sign out their devices", systemImage: "iphone.slash") { asking = .devices(person) }
                    if person.mfaEnabled { Button("Reset their authenticator", systemImage: "key.slash") { resetting = person } }
                    Button("Remove from the household", systemImage: "person.badge.minus", role: .destructive) { asking = .remove(person) }
                } label: { more("Options for \(person.shown)") }
            }
        }
        .padding(.vertical, 4)
        .listRowBackground(Color("CardFill"))
    }

    private func more(_ label: String) -> some View {
        Image(systemName: "ellipsis").frame(width: 44, height: 44).contentShape(.rect).accessibilityLabel(label)
    }

    private func request(_ request: Request) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(request.shown).font(.headline)
                Text(request.email).font(.subheadline).foregroundStyle(Color.soft)
                if !request.reason.isEmpty { Text(request.reason).padding(.top, 4) }
            }
            Line {
                Menu("Let them in") {
                    ForEach(GoodToKnow.choices) { one in
                        Button("As \(one.a). \(one.short)", systemImage: one.symbol) { act("api/access-request/review", ["id": request.id, "action": "approve", "role": one.id]) }
                    }
                }
                .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
                Button("Say no") { asking = .deny(request) }.buttonStyle(.bordered)
            }
            .buttonBorderShape(.capsule)
        }
        .padding(.vertical, 6)
        .listRowBackground(Color("CardFill"))
    }

    private func invite(_ invite: Invite) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(invite.shown)
                Text(status(invite)).font(.footnote).foregroundStyle(Color.soft)
            }
            Spacer()
            Menu {
                if invite.status == "pending" { Button("Withdraw invite", role: .destructive) { asking = .revoke(invite) } }
                if invite.status != "pending" { Button("Delete from this list", role: .destructive) { delete("api/invites", ["id": invite.id, "hard": "1"]) } }
            } label: { more("Options for the invite to \(invite.shown)") }
        }
        .listRowBackground(Color("CardFill"))
    }

    private func status(_ invite: Invite) -> String {
        switch invite.status {
        case "accepted": return "Joined as \(invite.role.capitalized)"
        case "revoked": return "Withdrawn"
        case "expired": return "Expired"
        default:
            let until = serverDate(invite.expiresAt)?.formatted(date: .abbreviated, time: .omitted)
            return "Invited as \(invite.role.capitalized)" + (until.map { ", open until \($0)" } ?? "")
        }
    }

    private func load() async {
        do {
            let all = try JSONDecoder().decode(People.self, from: try await Server.call("api/members")).members
            if owner {
                invites = try JSONDecoder().decode(Invites.self, from: try await Server.call("api/invites")).invites
                requests = try JSONDecoder().decode(Requests.self, from: try await Server.call("api/access-request")).requests.filter { $0.status == "pending" }
            }
            people = all
            unreachable = false
        } catch is CancellationError {} catch { unreachable = true }
        loaded = true
    }

    private func act(_ path: String, _ body: [String: Any]) {
        run {
            let said: Said = try await Server.post(path, body)
            await load()
            if let asked = body["role"] as? String, let other = said.otherRole(than: asked) { joinLink = said.link; throw Problem(other) }
            if let link = said.link { joinLink = link; return nil }
            if let warning = said.warning { throw Problem(warning) }
            return said.message ?? "Done"
        }
    }

    private func delete(_ path: String, _ query: [String: String]) {
        run {
            let data = try await Server.call(path, method: "DELETE", query: query)
            await load()
            await store.refresh()
            return (try? JSONDecoder().decode(Said.self, from: data))?.message ?? "Done"
        }
    }

    @ViewBuilder private func photoChoices(_ person: Person) -> some View {
        Button(person.avatarData == nil ? "Choose a photo" : "Replace photo", systemImage: "photo.on.rectangle") { choosingPhoto = true }
        if UIImagePickerController.isSourceTypeAvailable(.camera) {
            Button("Take a photo", systemImage: "camera") { takingPhoto = true }
        }
        if let picture = person.avatarData.flatMap(Face.picture) {
            Button("Edit photo", systemImage: "crop") { editing = .init(image: picture) }
            Button("Remove photo", systemImage: "trash", role: .destructive) { delete("api/auth/avatar", [:]) }
        }
    }

    private func open(_ item: PhotosPickerItem) {
        photo = nil
        Task {
            guard let data = try? await item.loadTransferable(type: Data.self), let picture = UIImage(data: data) else {
                return run.notice = "That photo could not be opened."
            }
            editing = .init(image: picture)
        }
    }

    private func savePhoto(_ picture: UIImage) async throws {
        let text = "data:image/jpeg;base64,\(Face.square(picture).base64EncodedString())"
        let _: Said = try await Server.post("api/auth/avatar", ["avatarData": text])
        await load()
        await store.refresh()
    }
}

/// Someone's photo, or their initials.
struct Face: View {
    let photo: String?
    let name: String

    var body: some View {
        if let picture = photo.flatMap(Self.picture) {
            Image(uiImage: picture).resizable().scaledToFill().clipShape(.circle).accessibilityHidden(true)
        } else {
            GeometryReader { space in
                Text(name.split(separator: " ").prefix(2).compactMap(\.first).map(String.init).joined().uppercased())
                    .font(.system(size: space.size.width * 0.38, weight: .semibold, design: .serif))
                    .foregroundStyle(Color(hex: "#FFDC86"))
                    .frame(width: space.size.width, height: space.size.height)
                    .background(Color(hex: "#0E3A40"), in: .circle)
            }
            .accessibilityHidden(true)
        }
    }

    /// Read once each: the button in the corner of every page draws again with each change on it. In memory only.
    private static let read = NSCache<NSString, UIImage>()
    static func picture(_ text: String) -> UIImage? {
        if let known = read.object(forKey: text as NSString) { return known }
        guard text.hasPrefix("data:image/"), let comma = text.firstIndex(of: ","),
              let picture = Data(base64Encoded: String(text[text.index(after: comma)...])).flatMap(UIImage.init) else { return nil }
        read.setObject(picture, forKey: text as NSString)
        return picture
    }

    /// Small, square and without the camera's details such as where it was taken.
    static func square(_ picture: UIImage) -> Data {
        let side = 256.0, scale = side / min(picture.size.width, picture.size.height)
        let size = CGSize(width: picture.size.width * scale, height: picture.size.height * scale)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        return UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).jpegData(withCompressionQuality: 0.8) { _ in
            picture.draw(in: CGRect(x: (side - size.width) / 2, y: (side - size.height) / 2, width: size.width, height: size.height))
        }
    }
}

private struct InviteForm: View {
    let done: (PeopleView.Said, String, String?) -> Void
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var email = ""
    @State private var name = ""
    @State private var role = GoodToKnow.choices.first?.id ?? "viewer"

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        TextField("Email", text: $email).keyboardType(.emailAddress).textContentType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
                        TextField("Name, if you like", text: $name).textContentType(.name)
                    }
                    Section {
                        RolePicker(role: $role).listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
                    } header: { Text("Their role").foregroundStyle(Color.soft) } footer: { Quiet { Text("They get an email with a link to join and a picture of what their role can do. Nobody can join without it.") } }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Invite someone")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Send", action: send).fontWeight(.semibold).disabled(!email.contains("@") || run.busy) }
            }
            .reports(run)
            .interactiveDismissDisabled(run.busy)
        }
        .presentationDetents([.medium, .large])
    }

    private func send() {
        run {
            let address = email.trimmingCharacters(in: .whitespaces)
            let said: PeopleView.Said = try await Server.post("api/invites", ["email": address, "name": name.trimmingCharacters(in: .whitespaces), "role": role])
            dismiss()
            done(said, address, said.otherRole(than: role))
            return nil
        }
    }
}

/// The email did not go out, so the owner sends the link.
private struct JoinLinkView: View {
    let link: PeopleView.JoinLink
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        VStack(spacing: 18) {
            Image(systemName: "link.circle.fill").font(.system(size: 52)).foregroundStyle(Color.brand).accessibilityHidden(true)
            Text("Send the link yourself").font(.system(.title2, design: .serif).weight(.semibold))
            Text("The invite for \(link.email) is ready, but the email could not be sent. Share this link with that person only: it lets one person join.")
                .multilineTextAlignment(.center).foregroundStyle(Color.soft)
            ShareLink(item: link.url) {
                Label("Share the link", systemImage: "square.and.arrow.up").fontWeight(.semibold)
                    .foregroundStyle(Color("CardFill")).frame(maxWidth: .infinity, minHeight: 52).background(Color.brand, in: .capsule)
            }
            Button { dismiss() } label: { Text("Done").frame(minWidth: 44, minHeight: 44).contentShape(Rectangle()) }
        }
        .padding(28)
        .presentationDetents([.medium, .large])
        .presentationBackground(Color("Page"))
    }
}
