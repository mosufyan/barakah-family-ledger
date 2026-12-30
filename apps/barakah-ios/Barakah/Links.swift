import Foundation

/// Where a familyledger:// link goes. Widgets, notifications, Siri, the icon's menu and the
/// guides all use these, so they are read in one place and checked on the Mac: scripts/test-daily.sh
enum AppLink: Equatable {
    enum Tab: String { case daily, budget, wallets }

    /// One of the bar's own Daily pages, with the form open over it when `add` is set.
    case daily(Tab, add: String? = nil, category: String? = nil, country: String? = nil)
    /// Daily's form from a widget, Control Center or a reminder: "/US/income".
    case add(String)
    case dashboard
    /// The family's transactions, at one kind when the link names it.
    case transactions(kind: String?)
    case assistant
    /// The card that waits in a live talk.
    case confirm
    /// A page under More, by its name: "zakat", "activity", "tools", "security".
    case page(String)
    case more
    /// An invite, reset or review link from an email, or nothing the app knows.
    case web(URL?)

    static let scheme = "familyledger"
    static let kinds = ["expense", "income", "invest", "fixed"]
    private static let adds = ["expense", "income", "transfer"]

    init(_ url: URL) {
        guard url.scheme == Self.scheme else { self = .web(url); return }
        let parts = url.pathComponents.filter { $0 != "/" }
        let asked = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems ?? []
        func value(_ name: String) -> String? { asked.first { $0.name == name }?.value }
        switch url.host {
        case "add": self = .add(url.path)
        case "page": self = .page(parts.first ?? "")
        case "more": self = .more
        case "dashboard", "year", "family": self = .dashboard
        case "transactions": self = .transactions(kind: parts.first.flatMap { Self.kinds.contains($0) ? $0 : nil })
        case "assistant", "ask": self = .assistant
        case "confirm": self = .confirm
        case "zakat", "activity", "tools": self = .page(url.host ?? "")
        // The bar's pages have short links of their own too.
        case "budget": self = .daily(.budget)
        case "wallets": self = .daily(.wallets)
        case "daily":
            // familyledger://daily/add/income?category=groceries
            if parts.first == "add" {
                let kind = parts.dropFirst().first.flatMap { Self.adds.contains($0) ? $0 : nil } ?? "expense"
                self = .daily(.daily, add: kind, category: value("category"), country: value("country"))
            } else if parts.first == "tools" {
                self = .page("tools")
            } else {
                self = .daily(parts.first.flatMap(Tab.init) ?? .daily)
            }
        default: self = .web(value("url").flatMap(URL.init(string:)))
        }
    }
}
