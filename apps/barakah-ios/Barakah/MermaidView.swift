import SwiftUI
import WebKit

/// A Mermaid diagram the app does not draw itself (a timeline, mind map, Gantt chart and so on),
/// drawn by the same Mermaid as the website, from inside the app.
/// Nothing is loaded from the internet, links do nothing, and Mermaid runs in its strict mode.
struct MermaidView: View {
    let source: String
    @State private var height: CGFloat = 160
    @State private var failed = false
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        if failed {
            Text("This diagram could not be drawn here. It shows on the website.").font(.footnote).foregroundStyle(Color.soft)
        } else {
            MermaidWeb(source: Self.withoutLinks(source), dark: scheme == .dark, height: $height, failed: $failed)
                .frame(height: height)
                .padding(12)
                .background(Color("CardFill"), in: .rect(cornerRadius: 24, style: .continuous))
                .accessibilityElement()
                .accessibilityLabel("Diagram")
                .accessibilityValue(Self.spoken(source))
        }
    }

    /// A diagram from the assistant may not link anywhere, as on the website.
    static func withoutLinks(_ source: String) -> String {
        source.split(separator: "\n", omittingEmptySubsequences: false)
            .filter { $0.wholeMatch(of: /(?i)\s*(click|href|callback)\s.*/) == nil }
            .joined(separator: "\n")
    }

    /// What VoiceOver reads: the diagram's own words, without Mermaid's syntax.
    static func spoken(_ source: String) -> String {
        source.split(separator: "\n").dropFirst().map { $0.trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty && !$0.hasPrefix("%%") }
            .map { $0.replacing(/[\[\]{}()"<>|:;-]+/, with: " ").trimmingCharacters(in: .whitespaces) }
            .filter { !$0.isEmpty }.prefix(20).joined(separator: ", ")
    }
}

private struct MermaidWeb: UIViewRepresentable {
    let source: String
    let dark: Bool
    @Binding var height: CGFloat
    @Binding var failed: Bool

    /// The page may run no script and load nothing. Mermaid and the draw step come in as the app's own
    /// scripts, which WebKit runs whatever the page allows.
    private static let page = """
    <!doctype html><html><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">
    <style>html,body{margin:0;background:transparent;font:15px -apple-system,system-ui,sans-serif;-webkit-text-size-adjust:100%}#chart svg{max-width:100%;height:auto;display:block;margin:0 auto}</style>
    </head><body><div id="chart"></div></body></html>
    """

    private static let draw = """
    window.draw = async function (text, dark) {
      mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: dark ? "dark" : "default", fontFamily: "-apple-system, system-ui, sans-serif" });
      const { svg } = await mermaid.render("d" + Date.now(), text);
      const box = document.getElementById("chart");
      box.innerHTML = svg;
      return Math.ceil(box.getBoundingClientRect().height);
    };
    """

    /// Read once: the same Mermaid as the website, shipped inside the app.
    private static let mermaid: String? = Bundle.main.url(forResource: "mermaid.min", withExtension: "js").flatMap { try? String(contentsOf: $0, encoding: .utf8) }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let setup = WKWebViewConfiguration()
        setup.websiteDataStore = .nonPersistent()
        setup.defaultWebpagePreferences.allowsContentJavaScript = true
        if let mermaid = Self.mermaid {
            setup.userContentController.addUserScript(WKUserScript(source: mermaid + "\n" + Self.draw, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        }
        let view = WKWebView(frame: .zero, configuration: setup)
        view.isOpaque = false
        view.backgroundColor = .clear
        view.scrollView.isScrollEnabled = false
        view.navigationDelegate = context.coordinator
        if Self.mermaid == nil { DispatchQueue.main.async { failed = true } }
        view.loadHTMLString(Self.page, baseURL: nil)
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {
        context.coordinator.parent = self
        context.coordinator.draw(in: view)
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        var parent: MermaidWeb
        private var ready = false
        private var drawn: (String, Bool)?

        init(_ parent: MermaidWeb) { self.parent = parent }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            ready = true
            draw(in: webView)
        }

        /// The page itself loads once. Anything else, such as a link in a diagram, is refused.
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
            !ready && action.navigationType == .other ? .allow : .cancel
        }

        func draw(in view: WKWebView) {
            guard ready, drawn.map({ $0 != (parent.source, parent.dark) }) ?? true else { return }
            drawn = (parent.source, parent.dark)
            let parent = parent
            // The words go in as an argument, never pasted into the script.
            view.callAsyncJavaScript("return await draw(text, dark)", arguments: ["text": parent.source, "dark": parent.dark], in: nil, in: .page) { result in
                switch result {
                case .success(let value):
                    if let tall = value as? Double, tall > 0 { parent.height = min(max(tall, 60), 900) } else { parent.failed = true }
                case .failure:
                    parent.failed = true
                }
            }
        }
    }
}
