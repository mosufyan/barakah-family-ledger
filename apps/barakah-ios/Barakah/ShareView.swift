import MessageUI
import QuickLook
import QuickLookThumbnailing
import SwiftUI
import UniformTypeIdentifiers

/// A file made from the ledger, ready to look at or send.
struct Finished: Identifiable {
    let file: URL
    var image: UIImage?
    var id: URL { file }
    var name: String { file.deletingPathExtension().lastPathComponent }
}

/// What every export ends with. Messages and Mail take the file straight away.
/// Every other app is reached through the iPhone's own share sheet, which lists all
/// the installed ones that take this kind of file. The person sends it from there.
struct ShareView: View {
    let finished: Finished

    private enum Letter: String, Identifiable { case message, mail; var id: Self { self } }

    @Environment(\.dismiss) private var dismiss
    @Environment(\.displayScale) private var displayScale
    @State private var securing = false
    @State private var preview: UIImage?
    @State private var opened: URL?
    @State private var letter: Letter?
    @State private var notice: String?

    private var canMessage: Bool {
        MFMessageComposeViewController.canSendText() && MFMessageComposeViewController.canSendAttachments()
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    Button { opened = finished.file } label: { look }
                        .buttonStyle(Pressed())
                        .accessibilityLabel("Open \(finished.file.lastPathComponent)")
                    Text("This holds your family's figures. Check who you are sending it to.")
                        .font(.footnote).foregroundStyle(Color.soft).multilineTextAlignment(.center)
                    if let notice { Label(notice, systemImage: notice.contains("could not") ? "exclamationmark.triangle.fill" : "checkmark.circle.fill").font(.subheadline.weight(.medium)) }
                }
                .frame(maxWidth: 480).padding(20).frame(maxWidth: .infinity)
            }
            .page(finished.name)
            .safeAreaInset(edge: .bottom) { ways }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .presentationBackground(Color("Page"))
        .quickLookPreview($opened)
        .sheet(isPresented: $securing) { SecureShareView(file: finished.file, title: finished.name) }
        .sheet(item: $letter) { kind in
            Group {
                if kind == .message { MessageSheet(file: finished.file, done: ended) } else { MailSheet(file: finished.file, title: finished.name, done: ended) }
            }
            .ignoresSafeArea()
        }
        .task {
            if let image = finished.image { preview = image; return }
            let request = QLThumbnailGenerator.Request(fileAt: finished.file, size: CGSize(width: 320, height: 420), scale: displayScale, representationTypes: .thumbnail)
            preview = try? await QLThumbnailGenerator.shared.generateBestRepresentation(for: request).uiImage
        }
    }

    @ViewBuilder private var look: some View {
        if let preview {
            Image(uiImage: preview).resizable().scaledToFit()
                .clipShape(.rect(cornerRadius: finished.image == nil ? 10 : 28, style: .continuous))
                .shadow(color: .black.opacity(0.2), radius: 18, y: 8)
                .frame(maxHeight: finished.image == nil ? 420 : nil)
        } else {
            VStack(spacing: 12) {
                Image(systemName: finished.file.pathExtension == "pdf" ? "doc.richtext" : "tablecells").font(.system(size: 54)).foregroundStyle(Color.brand)
                Text(finished.file.lastPathComponent).font(.headline).foregroundStyle(Color.primary)
                Text("Tap to look inside").font(.subheadline).foregroundStyle(Color.soft)
            }
            .padding(28).frame(maxWidth: .infinity, minHeight: 220)
            .background(Color("CardFill"), in: .rect(cornerRadius: 28, style: .continuous))
        }
    }

    private var ways: some View {
        VStack(spacing: 10) {
            if LedgerStore.shared.member?.isOwner == true {
                Button { securing = true } label: {
                    VStack(spacing: 2) {
                        Label("Share securely", systemImage: "lock.doc.fill").fontWeight(.semibold)
                        Text("Locked, by email address, with a code to open it").font(.caption)
                    }
                    .foregroundStyle(Color.brand).padding(.vertical, 8)
                    .frame(maxWidth: .infinity, minHeight: 56).background(Color("CardFill"), in: .capsule)
                }
                .buttonStyle(Pressed())
            }
            ShareLink(item: finished.file, preview: SharePreview(finished.name, image: Image(uiImage: preview ?? UIImage(named: "BarakahHeart") ?? UIImage()))) {
                VStack(spacing: 2) {
                    Label("Share", systemImage: "square.and.arrow.up").fontWeight(.semibold)
                    Text("WhatsApp, Messenger or any app that takes files").font(.caption)
                }
                .foregroundStyle(Color("CardFill")).padding(.vertical, 8)
                .frame(maxWidth: .infinity, minHeight: 56).background(Color.brand, in: .capsule)
            }
            .buttonStyle(Pressed())
            if canMessage || MFMailComposeViewController.canSendMail() {
                HStack(spacing: 10) {
                    if canMessage { direct("Messages", "message.fill", .message) }
                    if MFMailComposeViewController.canSendMail() { direct("Mail", "envelope.fill", .mail) }
                }
            }
        }
        .frame(maxWidth: 480).padding(.horizontal).padding(.vertical, 10)
        .frame(maxWidth: .infinity).background(Color("Page"))
    }

    private func direct(_ title: String, _ icon: String, _ kind: Letter) -> some View {
        Button { letter = kind } label: {
            Label(title, systemImage: icon).fontWeight(.medium).foregroundStyle(Color.brand)
                .frame(maxWidth: .infinity, minHeight: 50).background(Color("CardFill"), in: .capsule)
        }
        .buttonStyle(Pressed())
    }

    private func ended(_ text: String?) {
        letter = nil
        notice = text
        if let text { AccessibilityNotification.Announcement(text).post() }
    }
}

private struct MessageSheet: UIViewControllerRepresentable {
    let file: URL
    let done: (String?) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(done: done) }
    func makeUIViewController(context: Context) -> MFMessageComposeViewController {
        let sheet = MFMessageComposeViewController()
        sheet.messageComposeDelegate = context.coordinator
        sheet.addAttachmentURL(file, withAlternateFilename: file.lastPathComponent)
        return sheet
    }
    func updateUIViewController(_ sheet: MFMessageComposeViewController, context: Context) {}

    final class Coordinator: NSObject, MFMessageComposeViewControllerDelegate {
        let done: (String?) -> Void
        init(done: @escaping (String?) -> Void) { self.done = done }
        func messageComposeViewController(_ controller: MFMessageComposeViewController, didFinishWith result: MessageComposeResult) {
            done(result == .sent ? "Handed to Messages" : result == .failed ? "Messages could not send it" : nil)
        }
    }
}

private struct MailSheet: UIViewControllerRepresentable {
    let file: URL
    let title: String
    let done: (String?) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(done: done) }
    func makeUIViewController(context: Context) -> MFMailComposeViewController {
        let sheet = MFMailComposeViewController()
        sheet.mailComposeDelegate = context.coordinator
        sheet.setSubject(title)
        if let data = try? Data(contentsOf: file) {
            let type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
            sheet.addAttachmentData(data, mimeType: type, fileName: file.lastPathComponent)
        }
        return sheet
    }
    func updateUIViewController(_ sheet: MFMailComposeViewController, context: Context) {}

    final class Coordinator: NSObject, MFMailComposeViewControllerDelegate {
        let done: (String?) -> Void
        init(done: @escaping (String?) -> Void) { self.done = done }
        func mailComposeController(_ controller: MFMailComposeViewController, didFinishWith result: MFMailComposeResult, error: Error?) {
            done(result == .sent ? "Handed to Mail" : result == .saved ? "Saved as a draft in Mail" : result == .failed ? "Mail could not send it" : nil)
        }
    }
}
