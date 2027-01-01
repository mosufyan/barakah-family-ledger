import Foundation

/// The pages a person can colour, each with a top and the rest of the page.
enum PageKind: String, CaseIterable, Identifiable {
    case overview, budget, wallets, family, zakat
    var id: Self { self }
    var name: String { rawValue.capitalized }
}

/// The colours of pages: what is valid, what stays readable, and each colour's shades. The website has the same rules.
enum PageColour {
    static let green = "#145C5F"
    static func original(_ page: PageKind) -> String {
        switch page {
        case .overview, .family: green
        case .budget: "#8A5A12"
        case .wallets: "#2C5C78"
        case .zakat: "#232B58"
        }
    }

    /// "#RRGGBB" in capitals, or nothing when it is not a colour.
    static func valid(_ hex: String?) -> String? {
        guard let hex, hex.utf8.count == 7, hex.first == "#", hex.dropFirst().allSatisfy({ $0.isASCII && $0.isHexDigit }) else { return nil }
        return hex.uppercased()
    }

    // MARK: Readable

    static func channels(_ hex: String) -> [Double] {
        let value = Int((valid(hex) ?? green).dropFirst(), radix: 16) ?? 0
        return [16, 8, 0].map { Double(value >> $0 & 0xFF) }
    }
    static func hex(_ channels: [Double]) -> String {
        "#" + channels.map { String(format: "%02X", Int(min(255, max(0, $0.rounded())))) }.joined()
    }
    /// WCAG's relative luminance: 0 for black, 1 for white.
    static func luminance(_ hex: String) -> Double {
        zip(channels(hex), [0.2126, 0.7152, 0.0722]).reduce(0) { sum, one in
            let part = one.0 / 255
            return sum + one.1 * (part <= 0.04045 ? part / 12.92 : pow((part + 0.055) / 1.055, 2.4))
        }
    }
    static func contrast(_ one: String, _ other: String) -> Double {
        let (a, b) = (luminance(one), luminance(other))
        return (max(a, b) + 0.05) / (min(a, b) + 0.05)
    }
    /// Dark enough for white words on top, or to be read on another light colour (4.5:1).
    static func darkened(_ picked: String, beside: String = "#FFFFFF") -> String {
        var colour = valid(picked) ?? green
        while contrast(beside, colour) < 4.5 { colour = hex(channels(colour).map { ($0 * 0.94).rounded() }) }
        return colour
    }
    static func mixed(_ colour: String, _ share: Double, over base: String) -> String {
        hex(zip(channels(colour), channels(base)).map { $0 * share + $1 * (1 - share) })
    }

    // MARK: Shades

    struct Shades: Equatable {
        /// Behind everything, and the cards on it.
        let page, card: String
        /// Buttons, bars and coloured words, and the words on such a button.
        let accent, onAccent: String
        /// A solid fill that always carries white words.
        let fill: String
        /// The most of the accent behind a day's small green and red figures, 20% or less.
        let day: Double
    }

    static func light(_ picked: String) -> Shades {
        let colour = valid(picked) ?? green, fill = darkened(colour)
        // Words in the colour are read on a chip of it too, not only on a white card.
        let accent = darkened(fill, beside: mixed(colour, 0.2, over: "#FFFFFF"))
        return Shades(page: mixed(colour, 0.09, over: "#FFFFFF"), card: "#FFFFFF", accent: accent, onAccent: "#FFFFFF", fill: fill, day: day(accent, on: "#FFFFFF", minus: "#B3261E"))
    }

    /// The same hue at night: a very dark page, cards a little lighter, and a bright accent.
    static func dark(_ picked: String) -> Shades {
        // Barakah's own green keeps the shades it has always had.
        if (valid(picked) ?? green) == green { return Shades(page: "#071618", card: "#102E32", accent: "#6BD3C5", onAccent: "#0B2A2A", fill: green, day: day("#6BD3C5", on: "#102E32", minus: "#FF8F80")) }
        let found = hue(picked), plain = found.strength < 0.08
        // Black, white and grey have no hue of their own, so night is slate blue for them, never grey.
        let hue = plain ? 210 : found.hue, strength = plain ? 0.3 : max(0.42, min(0.7, found.strength))
        let page = made(hue, 0.45, 0.06), card = made(hue, 0.38, 0.125)
        var level = 0.7
        while contrast(made(hue, strength, level), card) < 6, level < 0.95 { level += 0.01 }
        var fill = darkened(picked), step = 0
        while contrast(fill, card) < 1.7, step < 60 {
            let lighter = mixed("#FFFFFF", 0.03, over: fill)
            if contrast("#FFFFFF", lighter) < 4.5 { break }
            (fill, step) = (lighter, step + 1)
        }
        let accent = made(hue, strength, level)
        return Shades(page: page, card: card, accent: accent, onAccent: page, fill: fill, day: day(accent, on: card, minus: "#FF8F80"))
    }

    private static func day(_ accent: String, on card: String, minus: String) -> Double {
        var share = 0.2
        while share > 0.02, contrast(mixed(accent, share, over: card), minus) < 4.5 { share -= 0.01 }
        return share
    }

    /// The hue in degrees and how strong it is, from 0 to 1.
    private static func hue(_ hex: String) -> (hue: Double, strength: Double) {
        let parts = channels(hex).map { $0 / 255 }, top = parts.max()!, low = parts.min()!, spread = top - low
        guard spread > 0 else { return (0, 0) }
        let (r, g, b) = (parts[0], parts[1], parts[2])
        let sixth = top == r ? (g - b) / spread : top == g ? 2 + (b - r) / spread : 4 + (r - g) / spread
        return ((sixth * 60 + 360).truncatingRemainder(dividingBy: 360), spread / (1 - abs(top + low - 1)))
    }
    private static func made(_ hue: Double, _ strength: Double, _ level: Double) -> String {
        let reach = strength * min(level, 1 - level)
        return hex([0.0, 8, 4].map { place in
            let at = (place + hue / 30).truncatingRemainder(dividingBy: 12)
            return 255 * (level - reach * max(-1, min(at - 3, 9 - at, 1)))
        })
    }
}

/// What someone picked. A colour that was never saved stays away, so the server keeps what it has.
extension DailyBook.Settings {
    /// The top as picked; one that is missing or not a colour is the page's own first one.
    func pickedTop(_ page: PageKind) -> String {
        let saved: String? = switch page {
        case .overview: overviewColor
        case .budget: budgetColor
        case .wallets: walletsColor
        case .family: familyColor
        case .zakat: zakatColor
        }
        return PageColour.valid(saved) ?? PageColour.original(page)
    }
    /// The rest as picked, or the top where it matches.
    func pickedRest(_ page: PageKind) -> String { PageColour.valid(self[keyPath: Self.body(page)]) ?? pickedTop(page) }
    func matchesTop(_ page: PageKind) -> Bool { PageColour.valid(self[keyPath: Self.body(page)]) == nil }
    /// The top as drawn, under white words.
    func top(_ page: PageKind) -> String { PageColour.darkened(pickedTop(page)) }

    mutating func setTop(_ page: PageKind, _ hex: String) {
        guard let hex = PageColour.valid(hex) else { return }
        switch page {
        case .overview: overviewColor = hex
        case .budget: budgetColor = hex
        case .wallets: walletsColor = hex
        case .family: familyColor = hex
        case .zakat: zakatColor = hex
        }
    }
    mutating func setRest(_ page: PageKind, _ hex: String) {
        guard let hex = PageColour.valid(hex) else { return }
        self[keyPath: Self.body(page)] = hex
    }
    /// Turned off, the page starts from the colour it already has.
    mutating func match(_ page: PageKind, _ on: Bool) { self[keyPath: Self.body(page)] = on ? "" : pickedRest(page) }

    /// Today's tops, over Barakah's green.
    mutating func resetColours() {
        for page in PageKind.allCases {
            setTop(page, PageColour.original(page))
            setRest(page, PageColour.green)
        }
    }

    private static func body(_ page: PageKind) -> WritableKeyPath<Self, String?> {
        switch page {
        case .overview: \.overviewBody
        case .budget: \.budgetBody
        case .wallets: \.walletsBody
        case .family: \.familyBody
        case .zakat: \.zakatBody
        }
    }
}

/// The colours on the screen now. Kept apart from Daily, so Family and Zakat are drawn again only when a colour changes.
@MainActor final class PageLooks: ObservableObject {
    static let shared = PageLooks()
    struct Look: Equatable { var top, rest: String }
    @Published private(set) var looks: [PageKind: Look]
    /// Kept on this phone until someone signs out, so the app opens in its own colours.
    private static let key = "pageColours"

    init() {
        let saved = UserDefaults.standard.dictionary(forKey: Self.key) as? [String: String] ?? [:]
        looks = Dictionary(uniqueKeysWithValues: PageKind.allCases.map { page in
            let top = PageColour.valid(saved[page.rawValue]) ?? PageColour.original(page)
            return (page, Look(top: top, rest: PageColour.valid(saved[page.rawValue + "Body"]) ?? top))
        })
    }

    subscript(_ page: PageKind) -> Look { looks[page] ?? Look(top: PageColour.original(page), rest: PageColour.original(page)) }

    /// Someone else's Daily wears their colours. Family and Zakat are always one's own.
    func take(_ settings: DailyBook.Settings, own: Bool) {
        var next = looks
        for page in PageKind.allCases where own || ![.family, .zakat].contains(page) {
            next[page] = Look(top: settings.top(page), rest: settings.pickedRest(page))
        }
        guard next != looks else { return }
        looks = next
        guard own else { return }
        UserDefaults.standard.set(next.reduce(into: [String: String]()) { $0[$1.key.rawValue] = $1.value.top; $0[$1.key.rawValue + "Body"] = $1.value.rest }, forKey: Self.key)
    }
    func forget() {
        take(.init(), own: true)
        UserDefaults.standard.removeObject(forKey: Self.key)
    }
}
