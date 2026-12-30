import PhotosUI
import QuickLook
import SwiftUI
import UniformTypeIdentifiers

/// Receipts on one of your own saved expenses, such as a donation's tax receipt.
/// The server keeps them sealed and shows them only to you; a receipt opened here
/// lives in a temporary file that goes when the preview closes.
struct DailyReceipts: View {
    let entry: String
    /// The pickers, preview and question are shown by the form itself:
    /// presented from inside its list, they close with the menu or the sheet.
    @Bindable var asks: DailyReceiptAsks

    private struct Listed: Decodable { let receipts: [DailyReceipt] }
    private struct Added: Decodable { let receipt: DailyReceipt }
    private struct File: Decodable { let name: String; let kind: String; let data: String }
    private struct Said: Decodable { let ok: Bool? }

    static let limit = 1_400_000

    @State private var receipts: [DailyReceipt]?
    @State private var note: String?
    @State private var busy = false
    @State private var added = 0

    var body: some View {
        Section {
            if let receipts {
                ForEach(receipts) { receipt in
                    HStack(spacing: 12) {
                        Button { open(receipt) } label: {
                            Label {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(receipt.name).lineLimit(1).truncationMode(.middle)
                                    Text(Self.size(receipt.size)).font(.caption).foregroundStyle(Color.soft)
                                }
                            } icon: {
                                Image(systemName: receipt.kind == "application/pdf" ? "doc.text.fill" : "photo.fill").foregroundStyle(Color(red: 0.37, green: 0.6, blue: 0.27))
                            }
                        }
                        .buttonStyle(.borderless)
                        .foregroundStyle(.primary)
                        .accessibilityHint("Opens the receipt")
                        Spacer()
                        Button { asks.removing = receipt } label: { Image(systemName: "xmark.circle.fill").font(.title3).foregroundStyle(Color(hex: "#B84A33")).frame(minWidth: 44, minHeight: 44).contentShape(.rect) }
                            .buttonStyle(.borderless)
                            .accessibilityLabel("Delete \(receipt.name)")
                    }
                }
                if receipts.count < 5 {
                    Menu {
                        Button { asks.choosingPhoto = true } label: { Label("Choose a photo", systemImage: "photo") }
                        Button { asks.choosingFile = true } label: { Label("Choose a file", systemImage: "doc") }
                    } label: {
                        if busy { HStack { ProgressView(); Text("Adding…") } } else { Label("Add a receipt", systemImage: "plus.circle.fill") }
                    }
                    .disabled(busy)
                }
            } else {
                HStack { ProgressView(); Text("Loading receipts…").foregroundStyle(Color.soft) }
            }
        } header: {
            Text("Receipts").foregroundStyle(Color.soft)
        } footer: {
            Text(note ?? "A photo or PDF up to 1.4 MB. Only you can see it, and it is stored encrypted.")
        }
        .sensoryFeedback(.success, trigger: added)
        .task(id: entry) { await load() }
        .onChange(of: asks.photo) { _, item in if let item { addPhoto(item) } }
        .onChange(of: asks.file) { _, url in
            guard let url else { return }
            asks.file = nil
            addFile(url)
        }
        .onChange(of: asks.opened) { old, now in
            if now == nil, let old { try? FileManager.default.removeItem(at: old.deletingLastPathComponent()) }
        }
        .onChange(of: asks.confirmed) { _, receipt in
            guard let receipt else { return }
            asks.confirmed = nil
            remove(receipt)
        }
    }

    static func size(_ bytes: Int) -> String {
        bytes < 1024 * 1024 ? "\(max(1, bytes / 1024)) KB" : String(format: "%.1f MB", Double(bytes) / 1024 / 1024)
    }

    @MainActor private func listed() async throws -> [DailyReceipt] {
        let data = try await Server.call("api/receipts", query: ["entry": entry])
        return try JSONDecoder().decode(Listed.self, from: data).receipts
    }

    @MainActor private func load() async {
        do {
            receipts = try await listed()
        } catch {
            receipts = []
            note = "Could not load receipts."
        }
    }

    /// A photo goes as JPEG, made smaller until it fits.
    private func addPhoto(_ item: PhotosPickerItem) {
        asks.photo = nil
        Task { @MainActor in
            guard let data = try? await item.loadTransferable(type: Data.self), let picture = UIImage(data: data) else {
                note = "That photo could not be opened."
                return
            }
            guard let jpeg = Self.fit(picture) else {
                note = "That photo is too large. Try a smaller one."
                return
            }
            await add(name: "Receipt \(Date().formatted(.dateTime.year().month().day())).jpg", data: jpeg)
        }
    }

    private func addFile(_ url: URL) {
        Task { @MainActor in
            let reading = url.startAccessingSecurityScopedResource()
            defer { if reading { url.stopAccessingSecurityScopedResource() } }
            guard let data = try? Data(contentsOf: url) else {
                note = "That file could not be opened."
                return
            }
            guard data.count <= Self.limit else {
                note = "That file is over 1.4 MB. Try a smaller photo or PDF."
                return
            }
            await add(name: url.lastPathComponent, data: data)
        }
    }

    static func fit(_ picture: UIImage) -> Data? {
        var image = picture
        for _ in 0..<6 {
            for quality in [0.8, 0.6, 0.45] {
                if let data = image.jpegData(compressionQuality: quality), data.count <= limit { return data }
            }
            let size = CGSize(width: image.size.width * 0.7, height: image.size.height * 0.7)
            image = UIGraphicsImageRenderer(size: size).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }
        }
        return nil
    }

    @MainActor private func add(name: String, data: Data) async {
        busy = true
        defer { busy = false }
        let known = Set((receipts ?? []).map(\.id))
        do {
            let made: Added = try await Server.post("api/receipts", ["entry": entry, "name": name, "data": data.base64EncodedString()], timeout: 60)
            // The same file chosen again comes back as the receipt already there.
            receipts = (receipts ?? []).filter { $0.id != made.receipt.id } + [made.receipt]
            if known.contains(made.receipt.id) {
                note = "That receipt is already here."
            } else {
                note = "Receipt added."
                added += 1
            }
        } catch {
            note = (error as? LocalizedError)?.errorDescription ?? "Could not add the receipt."
            // The server may have kept it and failed only to say so: show what is really there.
            guard let now = try? await listed() else { return }
            receipts = now
            if now.contains(where: { !known.contains($0.id) && $0.size == data.count }) {
                note = "Receipt added."
                added += 1
            }
        }
    }

    private func open(_ receipt: DailyReceipt) {
        Task { @MainActor in
            do {
                let data = try await Server.call("api/receipts", query: ["id": receipt.id], timeout: 60)
                let file = try JSONDecoder().decode(File.self, from: data)
                guard let bytes = Data(base64Encoded: file.data) else { throw CocoaError(.fileReadCorruptFile) }
                let ending = ["application/pdf": "pdf", "image/png": "png", "image/webp": "webp"][file.kind] ?? "jpg"
                let base = (file.name as NSString).deletingPathExtension.replacingOccurrences(of: "/", with: "")
                // With the app's other opened files, so sign-out and the next launch clear it too.
                let url = try Files.write(bytes, "\(base.isEmpty ? "Receipt" : base).\(ending)")
                asks.opened = url
            } catch {
                note = "Could not open the receipt."
            }
        }
    }

    private func remove(_ receipt: DailyReceipt) {
        Task { @MainActor in
            do {
                let _: Said = try await Server.post("api/receipts", ["action": "remove", "id": receipt.id])
                receipts?.removeAll { $0.id == receipt.id }
                note = "Receipt removed."
            } catch {
                note = "Could not remove the receipt."
            }
        }
    }
}

struct DailyReceipt: Decodable, Identifiable, Equatable {
    let id: String
    let name: String
    let kind: String
    let size: Int
}

/// What the receipts section asks the form to show.
@Observable final class DailyReceiptAsks {
    var opened: URL?
    var removing: DailyReceipt?
    var confirmed: DailyReceipt?
    var choosingPhoto = false
    var photo: PhotosPickerItem?
    var choosingFile = false
    var file: URL?
}

extension View {
    /// Shows the receipts section's pickers, preview and question from the form.
    func receiptAsks(_ asks: DailyReceiptAsks) -> some View {
        @Bindable var asks = asks
        return self
            .quickLookPreview($asks.opened)
            .photosPicker(isPresented: $asks.choosingPhoto, selection: $asks.photo, matching: .images)
            .fileImporter(isPresented: $asks.choosingFile, allowedContentTypes: [.pdf, .jpeg, .png, .webP]) { result in
                if case .success(let url) = result { asks.file = url }
            }
            .confirmationDialog("Delete this receipt?", isPresented: Binding(get: { asks.removing != nil }, set: { if !$0 { asks.removing = nil } }), titleVisibility: .visible, presenting: asks.removing) { which in
                Button("Delete", role: .destructive) { asks.confirmed = which }
            } message: { _ in Text("It is deleted for good. The transaction stays.") }
    }
}
