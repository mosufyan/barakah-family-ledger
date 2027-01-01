import SwiftUI

/// The colour the rest of this page wears, or nothing for Barakah's own green. It goes down through every view,
/// sheet and system control, and the colours below follow it by themselves.
private struct PageRest: UITraitDefinition {
    static let defaultValue: String? = nil
    static let affectsColorAppearance = true
}
private struct PageRestKey: EnvironmentKey, UITraitBridgedEnvironmentKey {
    static let defaultValue: String? = nil
    static func read(from traits: UITraitCollection) -> String? { traits[PageRest.self] }
    static func write(to traits: inout UIMutableTraits, value: String?) { traits[PageRest.self] = value }
}
private struct PageTopKey: EnvironmentKey { static let defaultValue = Theme.dashboard }

extension EnvironmentValues {
    var pageRest: String? { get { self[PageRestKey.self] } set { self[PageRestKey.self] = newValue } }
    /// The colour of this page's top.
    var pageTop: String { get { self[PageTopKey.self] } set { self[PageTopKey.self] = newValue } }
}

private struct Wears: ViewModifier {
    let page: PageKind?
    @ObservedObject private var looks = PageLooks.shared

    func body(content: Content) -> some View {
        content
            .environment(\.pageRest, page.map { looks[$0].rest })
            .environment(\.pageTop, page.map { looks[$0].top } ?? Theme.dashboard)
            .tint(.brand)
    }
}

extension View {
    /// This page, its sheets and its controls in the colours picked for it.
    func wears(_ page: PageKind?) -> some View { modifier(Wears(page: page)) }
}

extension Color {
    /// Buttons, bars and coloured words.
    static let brand = paged("Brand", \.accent)
    /// Words on a solid brand button: white by day, dark on the bright night colour.
    static let onBrand = paged("OnBrand", \.onAccent)
    static let page = paged("Page", \.page)
    static let card = paged("CardFill", \.card)
    /// A solid fill under white words, by day and by night.
    static let fill = Color(uiColor: UIColor { UIColor(Color(hex: Shade.of($0.pageRest ?? PageColour.green, dark: $0.userInterfaceStyle == .dark).fill)) })

    /// A day in the month's calendar that cost something, from a hint of the colour to as much as its figures can be read on.
    static func day(_ share: Double) -> Color {
        Color(uiColor: UIColor {
            let shades = Shade.of($0.pageRest ?? PageColour.green, dark: $0.userInterfaceStyle == .dark)
            return UIColor(Color(hex: shades.accent)).withAlphaComponent(shades.day * (0.4 + 0.6 * share))
        })
    }

    private static func paged(_ own: String, _ part: KeyPath<PageColour.Shades, String>) -> Color {
        Color(uiColor: UIColor { traits in
            guard let rest = traits.pageRest else { return UIColor(named: own, in: nil, compatibleWith: traits) ?? .systemTeal }
            return UIColor(Color(hex: Shade.of(rest, dark: traits.userInterfaceStyle == .dark)[keyPath: part]))
        })
    }
}

private extension UITraitCollection { var pageRest: String? { self[PageRest.self] } }

/// Each colour's shades are worked out once.
private final class Shade {
    let shades: PageColour.Shades
    private init(_ shades: PageColour.Shades) { self.shades = shades }
    private static let known: NSCache<NSString, Shade> = { let cache = NSCache<NSString, Shade>(); cache.countLimit = 200; return cache }()

    static func of(_ rest: String, dark: Bool) -> PageColour.Shades {
        let key = (rest + (dark ? " dark" : "")) as NSString
        if let found = known.object(forKey: key) { return found.shades }
        let made = dark ? PageColour.dark(rest) : PageColour.light(rest)
        known.setObject(Shade(made), forKey: key)
        return made
    }
}
