import SwiftUI
import WebKit

/// Exports and backups. They are unreadable while the phone is locked, and
/// deleted at sign-out and whenever the app starts.
enum Files {
    private static let folder = FileManager.default.temporaryDirectory.appendingPathComponent("Exports", isDirectory: true)

    static func write(_ data: Data, _ name: String) throws -> URL {
        let place = folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
        let file = place.appendingPathComponent(name.replacingOccurrences(of: "/", with: "-"))
        try data.write(to: file, options: .completeFileProtection)
        return file
    }

    static func clear() { try? FileManager.default.removeItem(at: folder) }

    @MainActor
    static func workbook(_ year: String) throws -> URL {
        guard let rows = LedgerStore.shared.core.export("excel", year) else { throw Problem("The file could not be made.") }
        return try write(Workbook.make(try JSONDecoder().decode([Workbook.Sheet].self, from: Data(rows.utf8))), "Barakah \(year).xlsx")
    }

    /// The website's printable report as a PDF, behind a cover drawn here.
    /// - Parameter options: the same choices as the website's export.
    @MainActor
    static func report(_ options: [String: Any], name: String) async throws -> URL {
        let core = LedgerStore.shared.core
        var options = options
        var sections = options["sections"] as? [String: Bool] ?? ["cover": true, "snapshot": true, "rates": true, "countries": true, "charts": true, "ledger": true, "comparison": true]
        let wantsCover = sections["cover"] == true
        sections["cover"] = false
        options["sections"] = sections
        let paper = CGRect(x: 0, y: 0, width: 595, height: 842)
        var pages: UIPrintPageRenderer?
        // Held until the pages are drawn.
        var view: WKWebView?
        if sections.values.contains(true) {
            let choice = String(decoding: try SafeJSON.data(options), as: UTF8.self)
            guard let html = core.export("pdf", choice) else { throw Problem("The report could not be made.") }
            // A little smaller, so a year's overview stays on one page.
            (pages, view) = try await printed(html.replacingOccurrences(of: "</head>", with: "<style>body{zoom:.84}.page:first-child{break-before:auto;page-break-before:auto}</style></head>"), paper, edge: 28)
        }
        let year = options["yearId"] as? String ?? LedgerStore.shared.year
        let currency = options["currency"] as? String ?? "USD"
        let cover = wantsCover ? ImageRenderer(content: ReportCover(title: name, data: try core.dashboard(year, currency: currency), year: year).frame(width: paper.width, height: paper.height)) : nil
        let dark = options["theme"] as? String == "dark"
        let data = UIGraphicsPDFRenderer(bounds: paper).pdfData { context in
            if let cover {
                context.beginPage()
                let canvas = context.cgContext
                canvas.saveGState()
                // SwiftUI draws from the bottom up.
                canvas.translateBy(x: 0, y: paper.height)
                canvas.scaleBy(x: 1, y: -1)
                cover.render { _, draw in draw(canvas) }
                canvas.restoreGState()
            }
            for page in 0..<(pages?.numberOfPages ?? 0) {
                context.beginPage()
                if dark { UIColor(red: 7 / 255, green: 22 / 255, blue: 24 / 255, alpha: 1).setFill(); context.fill(paper) }
                pages?.drawPage(at: page, in: paper)
            }
        }
        _ = view
        return try write(data, "Barakah \(name).pdf")
    }

    /// A page laid out on paper. Keep the view until it is drawn.
    @MainActor
    private static func printed(_ html: String, _ paper: CGRect, edge: CGFloat) async throws -> (UIPrintPageRenderer, WKWebView) {
        let view = try await loaded(html, paper)
        let renderer = UIPrintPageRenderer()
        renderer.addPrintFormatter(view.viewPrintFormatter(), startingAtPageAt: 0)
        renderer.setValue(paper, forKey: "paperRect")
        renderer.setValue(paper.insetBy(dx: edge, dy: edge), forKey: "printableRect")
        renderer.prepare(forDrawingPages: NSRange(location: 0, length: renderer.numberOfPages))
        return (renderer, view)
    }

    /// Daily's report as a PDF.
    @MainActor
    static func dailyReport(_ html: String, name: String) async throws -> URL {
        let paper = CGRect(x: 0, y: 0, width: 595, height: 842)
        let (pages, view) = try await printed(html, paper, edge: 28)
        let data = UIGraphicsPDFRenderer(bounds: paper).pdfData { context in
            for page in 0..<pages.numberOfPages {
                context.beginPage()
                pages.drawPage(at: page, in: paper)
            }
        }
        _ = view
        return try write(data, name)
    }

    /// A drawing from the shared code as a picture, sharp at three times its size.
    @MainActor
    static func picture(_ svg: String, _ size: CGSize) async throws -> UIImage {
        let paper = CGRect(x: 0, y: 0, width: 420, height: (420 * size.height / size.width).rounded(.up))
        let (pages, view) = try await printed("<!doctype html><style>@page{margin:0}body{margin:0}svg{display:block;width:100%;height:auto}</style>\(svg)", paper, edge: 0)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 3
        format.opaque = true
        let image = UIGraphicsImageRenderer(bounds: paper, format: format).image { context in
            UIColor(red: 236 / 255, green: 242 / 255, blue: 241 / 255, alpha: 1).setFill()
            context.fill(paper)
            pages.drawPage(at: 0, in: paper)
        }
        _ = view
        return image
    }

    /// The report's page runs no scripts and keeps nothing.
    @MainActor
    private static func loaded(_ html: String, _ size: CGRect) async throws -> WKWebView {
        let config = WKWebViewConfiguration()
        config.defaultWebpagePreferences.allowsContentJavaScript = false
        config.websiteDataStore = .nonPersistent()
        let view = WKWebView(frame: size, configuration: config)
        let loading = Loading()
        view.navigationDelegate = loading
        view.loadHTMLString(html, baseURL: nil)
        try await loading.finished()
        return view
    }

    private final class Loading: NSObject, WKNavigationDelegate {
        private var waiting: CheckedContinuation<Void, Error>?

        @MainActor func finished() async throws {
            try await withCheckedThrowingContinuation { waiting = $0 }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { waiting?.resume(); waiting = nil }
        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { waiting?.resume(throwing: error); waiting = nil }
        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { waiting?.resume(throwing: error); waiting = nil }
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { waiting?.resume(throwing: Problem("The report could not be drawn.")); waiting = nil }
    }
}

/// Runs one action at a time for a screen, and says how it went.
@MainActor
final class Runner: ObservableObject {
    @Published private(set) var busy = false
    @Published var problem: String?
    @Published var notice: String?

    /// - Parameter work: returns what to tell the person, if anything.
    func callAsFunction(_ work: @escaping @MainActor () async throws -> String?) {
        guard !busy else { return }
        busy = true
        Task {
            do { notice = try await work() } catch is CancellationError {} catch { problem = Assistant.words(error) }
            busy = false
        }
    }
}

private struct Reports: ViewModifier {
    @ObservedObject var run: Runner

    func body(content: Content) -> some View {
        content
            .disabled(run.busy)
            .overlay { if run.busy { ProgressView().controlSize(.large).padding(24).background(.regularMaterial, in: .rect(cornerRadius: 20, style: .continuous)) } }
            .overlay(alignment: .bottom) {
                if let notice = run.notice {
                    Label(notice, systemImage: "checkmark.circle.fill")
                        .font(.subheadline.weight(.medium))
                        .padding(.horizontal, 18).padding(.vertical, 12)
                        .background(.regularMaterial, in: .rect(cornerRadius: 24, style: .continuous))
                        .padding()
                        .transition(.move(edge: .bottom).combined(with: .opacity))
                        .task(id: notice) {
                            AccessibilityNotification.Announcement(notice).post()
                            try? await Task.sleep(for: .seconds(4))
                            if !Task.isCancelled { run.notice = nil }
                        }
                }
            }
            .animation(Motion.or(.snappy), value: run.notice)
            .sensoryFeedback(.success, trigger: run.notice) { $1 != nil }
            .sensoryFeedback(.error, trigger: run.problem) { $1 != nil }
            .alert("That did not work", isPresented: Binding(get: { run.problem != nil }, set: { if !$0 { run.problem = nil } })) {
                Button("OK") {}
            } message: { Text(run.problem ?? "") }
    }
}

extension View {
    func reports(_ run: Runner) -> some View { modifier(Reports(run: run)) }

    /// The look every settings screen shares.
    func page(_ title: String) -> some View {
        scrollContentBackground(.hidden)
            .background(Color("Page"))
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
    }
}

/// Reads the server's dates, with or without fractions of a second.
func serverDate(_ text: String?) -> Date? {
    guard let text else { return nil }
    return (try? Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true))) ?? (try? Date(text, strategy: .iso8601))
}
