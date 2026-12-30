import SwiftUI
import WebKit

/// Signing in, invites and password links happen on the website's own pages, so
/// its bot check and authenticator setup work the same here. This view also holds
/// the sign-in the rest of the app uses.
@MainActor
final class LedgerWeb: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    @Published private(set) var failed = false
    @Published private(set) var loading = false
    var onHouseholdChange: () -> Void = {}
    /// A website page ended at its own sign-in form, with what it had to say.
    var onSignInForm: (String) -> Void = { _ in }

    private(set) var webView: WKWebView!
    private var started = false
    /// Only the website's bot check shows, inside the app's own sign-in form.
    private var onlyCheck = false

    override init() {
        super.init()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        let controller = config.userContentController
        controller.add(WeakHandler(self), name: "familyLedgerChanged")
        controller.add(WeakHandler(self), name: "familyLedgerSignIn")
        controller.addUserScript(WKUserScript(source: WebScripts.app, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        #if DEBUG
        webView.isInspectable = true
        #endif
    }

    // MARK: - What is showing

    func showSignIn(reload: Bool) {
        if reload || !started { load(Server.base) }
    }

    /// Starts the website's sign-in page again, whole or only its bot check.
    func showOnlyCheck(_ only: Bool) {
        onlyCheck = only
        load(Server.base)
    }

    /// The answer the person got from the bot check, or nothing yet.
    func checkToken() async -> String {
        let script = "document.querySelector('[data-turnstile-slot=\"login\"] input[name=\"cf-turnstile-response\"]')?.value || ''"
        return (try? await webView.evaluateJavaScript(script)) as? String ?? ""
    }

    /// "forgot" or "request", from the website's sign-in page.
    func openPage(_ name: String) {
        onlyCheck = false
        webView.evaluateJavaScript("document.documentElement.classList.remove('fl-check'); document.querySelector('[data-lp=\"\(name)\"]')?.click(); 0")
    }

    func open(_ url: URL) {
        onlyCheck = false
        // A link that only differs after the # would not load again by itself, and
        // reloading right after any other link would bring back the old page.
        let page = { (url: URL?) in url?.absoluteString.prefix { $0 != "#" } }
        let samePage = page(webView.url) == page(url)
        load(url, again: samePage)
    }

    func retry() { load(webView.url ?? Server.base) }

    private var opening: Task<Void, Never>?
    private func load(_ url: URL, again: Bool = false) {
        started = true
        failed = false
        loading = true
        opening?.cancel()
        opening = Task {
            await Server.Cookies.stored()
            guard !Task.isCancelled else { return }
            webView.load(URLRequest(url: url))
            if again { webView.reload() }
        }
    }

    /// Ends this phone's sign-in even if the server could not be told twice.
    func forgetSignIn() { Server.Cookies.forget() }

    // MARK: - Navigation

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        // These pages have nothing to download.
        if action.shouldPerformDownload { return decisionHandler(.cancel) }
        if Server.isOurs(url) || ["blob", "about"].contains(url.scheme) || isBotCheck(url) {
            return decisionHandler(.allow)
        }
        if action.navigationType == .linkActivated, ["http", "https", "mailto"].contains(url.scheme) {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .cancel)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loading = false
        failed = false
        Server.Cookies.changed()
        if onlyCheck { webView.evaluateJavaScript("document.documentElement.classList.add('fl-check'); 0") }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { stopped(error) }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { stopped(error) }

    /// iOS ends background web pages when memory is short.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load(Server.base) }

    private func stopped(_ error: Error) {
        if (error as? URLError)?.code == .cancelled { return }
        loading = false
        failed = true
    }

    private func isBotCheck(_ url: URL) -> Bool {
        url.scheme == "https" && url.host?.lowercased() == "challenges.cloudflare.com"
    }

    // MARK: - Permissions, dialogs, new windows

    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        // Voice and photos have their own screens in the app.
        decisionHandler(.deny)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if Server.isOurs(url) {
                webView.load(URLRequest(url: url))
            } else if url.scheme == "http" || url.scheme == "https" {
                UIApplication.shared.open(url)
            }
        }
        return nil
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: "Barakah", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        present(alert)
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "Barakah", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        present(alert)
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = UIAlertController(title: "Barakah", message: prompt, preferredStyle: .alert)
        alert.addTextField { $0.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in
            completionHandler(alert.textFields?.first?.text)
        })
        present(alert)
    }

    private func present(_ controller: UIViewController) {
        var top = UIApplication.shared.connectedScenes
            .compactMap { ($0 as? UIWindowScene)?.windows.first { $0.windowLevel == .normal } }
            .first?.rootViewController
        while let next = top?.presentedViewController { top = next }
        top?.present(controller, animated: true)
    }

    // MARK: - Messages from the page

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let from = message.frameInfo.securityOrigin
        guard message.frameInfo.isMainFrame, from.host == Server.base.host, from.protocol == Server.base.scheme, from.port == (Server.base.port ?? 0) else { return }
        guard message.name == "familyLedgerSignIn" else {
            Server.Cookies.changed()
            return onHouseholdChange()
        }
        let body = message.body as? [String: String]
        if let codes = body?["codes"] { Task { _ = await Passwords.addCodes(codes) } }
        if let words = body?["form"], !onlyCheck { onSignInForm(words) }
    }
}

/// The web view keeps its message handlers alive; this breaks the circle.
private final class WeakHandler: NSObject, WKScriptMessageHandler {
    weak var target: LedgerWeb?
    init(_ target: LedgerWeb) { self.target = target }
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(controller, didReceive: message)
    }
}

/// The website's own sign-in, invite, reset and setup pages.
struct WebPage: UIViewRepresentable {
    let web: LedgerWeb

    func makeUIView(context: Context) -> Holder { Holder(web: web) }
    func updateUIView(_ view: Holder, context: Context) {}

    final class Holder: UIView {
        private let web: LedgerWeb

        init(web: LedgerWeb) {
            self.web = web
            super.init(frame: .zero)
        }

        required init?(coder: NSCoder) { fatalError("not used") }

        /// Runs each time its tab or screen comes forward.
        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil else { return }
            web.webView.removeFromSuperview()
            web.webView.frame = bounds
            web.webView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            addSubview(web.webView)
        }
    }
}
