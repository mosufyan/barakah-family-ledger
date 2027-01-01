import SwiftUI

/// The look every page shares: a coloured top with the main figure, pill switches,
/// round icons and white cards below.
enum Theme {
    static let dashboard = "#145C5F"
    static let transactions = "#2C5C78"
    static let zakat = "#232B58"
    static let more = "#2B3A4A"
    /// The assistant's teal, blue and violet, dark enough for white words all the way across (5:1 or more).
    static let assistant = LinearGradient(colors: [Color(hex: "#0F6F69"), Color(hex: "#2F5AA8"), Color(hex: "#6A43AE")], startPoint: .leading, endPoint: .trailing)

    /// Bright colours for figures drawn on a coloured top: they read on every page colour.
    static let mint = Color(hex: "#86E8CF"), coral = Color(hex: "#FFA08A"), gold = Color(hex: "#FFD27A")
    static let violet = Color(hex: "#CDB8FF"), sky = Color(hex: "#94D0FF"), red = Color(hex: "#FF7A66")

    /// Strips above every page. They reach under the clock, which iOS draws white over some pages and black over
    /// others, so each is a middle tone that both can be read on (4:1), with white words at 5:1.
    static let noticeGold = Color(hex: "#8A6716"), noticeCoral = Color(hex: "#B84A33")
}

/// Soft glows of colour over a page's own colour, so the top is never one flat block.
/// They stay still: a slow drift here once slid the shading's edges into view, and the page seemed to float.
struct HeroGlow: View {
    let color: String
    /// How far the colour reaches up out of sight above the page; the glow starts below that.
    var reach: CGFloat = 0
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.accessibilityReduceTransparency) private var solid

    var body: some View {
        ZStack {
            Color(hex: color)
            // Increase Contrast or Reduce Transparency: the plain colour, so white words stay crisp on it.
            if contrast != .increased && !solid {
            GeometryReader { box in
                let w = box.size.width, h = max(1, box.size.height)
                // The top reaches far above the screen, so the glow fades in where the page shows
                // rather than starting with a line under the switches.
                // A colour that white words only just read on gets less glow, which would make it lighter,
                // and a little shade, so the quieter white words on it read as well.
                let strength = min(1, max(0, (PageColour.contrast("#FFFFFF", color) - 4.5) / 1.2))
                let seam = min(0.98, reach / h), full = min(1, seam + 160 / h)
                ZStack {
                    glow("#F2A541", 0.5 * strength, w * 0.7, .bottomTrailing, x: w * 0.3, y: -120)
                    glow("#6B5CF0", 0.62 * strength, w * 0.85, .bottomLeading, x: -w * 0.35, y: 70)
                    glow("#E0577E", 0.55 * strength, w * 0.7, .bottomTrailing, x: w * 0.3, y: 130)
                    glow("#2FD3B0", 0.3 * strength, w * 0.6, .bottomLeading, x: -w * 0.3, y: -260)
                    LinearGradient(colors: [.black.opacity(0.14 * (1 - strength)), .black.opacity(0.16 + 0.04 * (1 - strength))], startPoint: .top, endPoint: .bottom)
                }
                .frame(width: w, height: h, alignment: .bottom)
                .mask(LinearGradient(stops: [.init(color: .clear, location: seam), .init(color: .black, location: full)], startPoint: .top, endPoint: .bottom))
            }
            }
        }
        .compositingGroup()
        .accessibilityHidden(true)
    }

    private func glow(_ hex: String, _ strength: Double, _ size: CGFloat, _ place: Alignment, x: CGFloat, y: CGFloat) -> some View {
        Circle().fill(RadialGradient(colors: [Color(hex: hex).opacity(strength), .clear], center: .center, startRadius: 0, endRadius: size / 2))
            .frame(width: size * 1.6, height: size * 1.6)
            .offset(x: x, y: y)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: place)
            .blendMode(.screen)
    }
}

extension View {
    /// The coloured bar at the very top of a page.
    func bar(_ color: String) -> some View {
        toolbarBackground(Color(hex: color), for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .toolbarColorScheme(.dark, for: .navigationBar)
            .navigationBarTitleDisplayMode(.inline)
    }

    /// The part under the bar that scrolls away, rounded where the page begins.
    func hero(_ color: String) -> some View {
        foregroundStyle(.white).frame(maxWidth: .infinity)
            .padding(.horizontal, 20).padding(.bottom, 26).padding(.top, 6)
            // Reaches far up, so pulling the page down shows more colour, not a gap.
            .background(HeroGlow(color: color, reach: 1200).clipShape(.rect(bottomLeadingRadius: 28, bottomTrailingRadius: 28, style: .continuous)).padding(.top, -1200))
    }
}

/// A few choices side by side, on the coloured top.
struct Segments<Choice: Hashable>: View {
    let choices: [(Choice, String)]
    @Binding var choice: Choice
    @Namespace private var space
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        HStack(spacing: 0) {
            ForEach(choices, id: \.0) { value, name in
                Button { withAnimation(calm ? nil : .snappy(duration: 0.25)) { choice = value } } label: {
                    Text(name).font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.5).padding(.horizontal, 9)
                        .foregroundStyle(choice == value ? Color.black.opacity(0.85) : .white)
                        .frame(maxWidth: .infinity, minHeight: 44)
                        .background { if choice == value { Capsule().fill(.white).padding(3).matchedGeometryEffect(id: "choice", in: space) } }
                        .contentShape(.capsule)
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(choice == value ? .isSelected : [])
            }
        }
        // Four or more short slots: a lower cap keeps every word the same size instead of some shrunk.
        .fixedShape(choices.count > 3 ? .xxLarge : .accessibility1)
        .background(.black.opacity(0.22), in: .capsule)
        .sensoryFeedback(.selection, trigger: choice)
    }
}

/// White cards that hold one thing each.
struct Panel<Content: View>: View {
    var title: String?
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if let title { Text(title).font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader) }
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(18)
        .background(Color.card, in: .rect(cornerRadius: 24, style: .continuous))
    }
}

/// The small words under a part of a form. iPhone's own grey there is about 3:1 on the page, too faint to read.
struct Quiet<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View { content.foregroundStyle(Color.soft) }
}

/// iPhone's own grey for a list's headings is too faint on this page, so they wear the app's quiet colour.
struct SoftTitle: View {
    let words: String
    var body: some View { Text(words).foregroundStyle(Color.soft) }
}
extension Section where Parent == SoftTitle, Footer == EmptyView, Content: View {
    init(_ title: String, @ViewBuilder content: () -> Content) { self.init(content: content, header: { SoftTitle(words: title) }) }
}

struct Badge: View {
    let icon: String
    let color: String
    var size: CGFloat = 40

    var body: some View {
        Image(systemName: icon).font(.system(size: size * 0.42, weight: .semibold)).foregroundStyle(.white)
            .frame(width: size, height: size).background(Color(hex: Self.colourful(color)).gradient, in: .circle)
            .accessibilityHidden(true)
    }

    /// Greys saved before every badge had a colour are drawn in slate blue instead.
    /// Never grey, and dark enough for a white symbol on top (3:1 or more): gold and mint are darkened.
    static func colourful(_ hex: String) -> String {
        let value = hex.uppercased()
        if ["#7A868C", "#5B6B6C", "#8A959B", "#8A949A", "#808080", "#9AAFB4", "#5D7078", "#7A9096", "#8A9AA1"].contains(value) { return "#6B7FA8" }
        return ["#DDA033": "#A97418", "#2FB79A": "#1F8F78"][value] ?? shade(value) { $0 <= 0.3 }
    }

    /// A colour for a bar on a card. In dark mode a deep one is lightened until it stands out (3:1).
    static func bar(_ hex: String) -> Color { Color(light: hex, dark: shade(hex) { $0 >= 0.18 }) }

    /// The same hue, darker or lighter in small steps until its brightness (0 black, 1 white) is right.
    private static func shade(_ hex: String, until right: (Double) -> Bool) -> String {
        guard var value = Int(hex.dropFirst(), radix: 16) else { return hex }
        func light(_ value: Int) -> Double {
            zip([16, 8, 0], [0.2126, 0.7152, 0.0722]).reduce(0) { sum, one in
                let part = Double(value >> one.0 & 0xFF) / 255
                return sum + one.1 * (part <= 0.04045 ? part / 12.92 : pow((part + 0.055) / 1.055, 2.4))
            }
        }
        let darker = light(value) > 0.25
        for _ in 0..<40 where !right(light(value)) {
            value = [16, 8, 0].reduce(0) { sum, at in
                let part = Double(value >> at & 0xFF)
                return sum | Int(darker ? part * 0.95 : part + (255 - part) * 0.05) << at
            }
        }
        return String(format: "#%06X", value)
    }
}

extension Color {
    /// Quieter words. iPhone's own secondary grey is only 3.4:1 on white; this is 5.5:1 or more on every card and page.
    static let soft = Color(light: "#4F6264", dark: "#A9BCBE")

    /// One colour for light mode and another for dark.
    init(light: String, dark: String) {
        self.init(uiColor: UIColor { UIColor(Color(hex: $0.userInterfaceStyle == .dark ? dark : light)) })
    }
}

/// A page whose switches sit above what scrolls. Scrolling down slides them away so the page
/// gets the room; scrolling up even a little brings them straight back, wherever you are.
struct ScrollAway<Top: View, Content: View>: View {
    let color: String
    @ViewBuilder let top: Top
    @ViewBuilder let content: Content

    @State private var height: CGFloat = 0
    @State private var hidden: CGFloat = 0
    @State private var last: CGFloat = 0
    @State private var length: CGFloat = 0
    @State private var room: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.accessibilityVoiceOverEnabled) private var reading

    var body: some View {
        ZStack(alignment: .top) {
            ScrollView {
                VStack(spacing: 0) {
                    Color.clear.frame(height: height)
                        .onGeometryChange(for: CGFloat.self) { $0.frame(in: .named("away")).minY } action: { moved($0) }
                    content
                }
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { length = $0 }
            }
            .coordinateSpace(.named("away"))
            .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { room = $0 }
            top
                .frame(maxWidth: .infinity)
                .background(Color(hex: color))
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { height = $0 }
                .offset(y: -hidden)
                .opacity(height > 0 ? 1 - Double(hidden / height) * 0.6 : 1)
                // Hidden switches can't be reached by a screen reader, so they stay put for it.
                .accessibilityHidden(hidden >= height && height > 0)
        }
    }

    /// Scrolling down hides the whole top and scrolling up shows it, never half of it. Near the start it
    /// moves with the page, so no gap shows above the first card.
    private func moved(_ place: CGFloat) {
        let offset = -place, change = offset - last
        last = offset
        guard !reading, offset > 0 else { hidden = 0; return }
        let soft: Animation? = calm ? nil : .snappy(duration: 0.28)
        // At its end the page springs back by itself, and the tab bar changes its size. Neither is someone scrolling up.
        if change < -6, hidden > 0, offset < length - room - 80 {
            withAnimation(soft) { hidden = 0 }
        } else if change > 0 {
            let next = min(height, offset)
            guard next > hidden else { return }
            if next - hidden > change + 1 { withAnimation(soft) { hidden = next } } else { hidden = next }
        }
    }
}

/// Gentle motion for figures: a chart draws in from the left, a bar grows up from its base.
/// Each plays when the figure first shows and again when what it shows changes (a month, a
/// country). With Reduce Motion on, figures just appear.
private struct Reveal: ViewModifier {
    let key: AnyHashable
    var grow = false
    var delay = 0.0
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var calm

    func body(content: Content) -> some View {
        Group {
            if grow {
                content.scaleEffect(x: 1, y: shown || calm ? 1 : 0.02, anchor: .bottom).opacity(shown || calm ? 1 : 0)
            } else {
                content.mask(alignment: .leading) {
                    GeometryReader { box in Rectangle().frame(width: shown || calm ? box.size.width + 40 : 0) }
                }
            }
        }
        .onAppear { play() }
        .onChange(of: key) { shown = false; play() }
    }

    private func play() {
        guard !calm else { shown = true; return }
        withAnimation(grow ? .spring(response: 0.6, dampingFraction: 0.78).delay(delay) : .easeOut(duration: 0.9).delay(delay)) { shown = true }
    }
}

extension View {
    /// Draws in from the left when it shows, and again when `key` changes.
    func drawsIn(_ key: some Hashable, delay: Double = 0) -> some View { modifier(Reveal(key: AnyHashable(key), delay: delay)) }
    /// Grows up from its base when it shows, and again when `key` changes.
    func growsUp(_ key: some Hashable, delay: Double = 0) -> some View { modifier(Reveal(key: AnyHashable(key), grow: true, delay: delay)) }
}

/// An empty screen, with its picture in the app's colour rather than grey.
struct EmptyState<Words: View>: View {
    let title: String
    let systemImage: String
    let description: Words

    init(_ title: String, systemImage: String, description: Words) {
        self.title = title; self.systemImage = systemImage; self.description = description
    }

    var body: some View {
        ContentUnavailableView {
            Label { Text(title) } icon: { Image(systemName: systemImage).foregroundStyle(Color.brand.gradient) }
        } description: { description }
    }
}

extension EmptyState where Words == EmptyView {
    init(_ title: String, systemImage: String) { self.init(title, systemImage: systemImage, description: EmptyView()) }
}

/// Animations that respect Reduce Motion: with it on, changes happen at once instead of sliding or springing.
enum Motion {
    static func or(_ animation: Animation) -> Animation? {
        UIAccessibility.isReduceMotionEnabled ? nil : animation
    }
}

/// "1 transaction", "3 transactions": a count with the right word for one and for more.
func plural(_ count: Int, _ one: String, _ many: String? = nil) -> String {
    "\(count) \(count == 1 ? one : many ?? one + "s")"
}

/// A small sign right beside its words. In a list, a plain label puts them far apart.
struct CloseLabel: LabelStyle {
    func makeBody(configuration: Configuration) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 6) { configuration.icon; configuration.title }
    }
}
extension LabelStyle where Self == CloseLabel { static var close: CloseLabel { CloseLabel() } }
