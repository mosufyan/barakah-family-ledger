import SwiftUI

/// A glass ball with light moving inside it: the assistant's face. It breathes when it is quiet, swells with the
/// voice, and its colours say whether it listens or speaks. It stands still when motion is turned down.
struct Orb: View {
    enum Mood { case ready, listening, speaking, muted }
    var mood = Mood.ready
    var level = 0.1
    @Environment(\.accessibilityReduceMotion) private var calm
    @Environment(\.scenePhase) private var scene

    /// Body, then three lights that drift through it.
    private var colors: [Color] {
        switch mood {
        case .ready: ["#1B3F8F", "#35D6B4", "#9A6BFF", "#FF8FB4"].map { Color(hex: $0) }
        case .listening: ["#0B4F8A", "#3BE8C0", "#4FB4FF", "#A7F5DA"].map { Color(hex: $0) }
        case .speaking: ["#6A2E9E", "#FFC65C", "#FF7D62", "#C58BFF"].map { Color(hex: $0) }
        case .muted: ["#2A3566", "#5C6FB5", "#7A6BB5", "#4A7F9A"].map { Color(hex: $0) }
        }
    }

    var body: some View {
        TimelineView(.animation(minimumInterval: 1 / 30, paused: calm || scene != .active)) { time in
            Ball(level: mood == .muted ? 0 : level, colors: colors,
                 time: calm ? 1 : time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 3600))
                .animation(Motion.or(.smooth(duration: 0.2)), value: level)
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityHidden(true)
    }

    private struct Ball: View, Animatable {
        var level: Double
        let colors: [Color]
        let time: Double
        var animatableData: Double { get { level } set { level = newValue } }

        var body: some View {
            Canvas { context, size in
                let loud = min(1, max(0, level)), breath = (sin(time * 1.5) + 1) / 2
                let mid = CGPoint(x: size.width / 2, y: size.height / 2), full = min(size.width, size.height) / 2
                let radius = full * (0.66 + 0.02 * breath + 0.09 * loud)
                // The light it throws around itself.
                context.fill(Path(ellipseIn: CGRect(x: mid.x - full, y: mid.y - full, width: full * 2, height: full * 2)), with: .radialGradient(
                    Gradient(stops: [.init(color: colors[2].opacity(0.55 + 0.25 * loud), location: 0.5), .init(color: colors[1].opacity(0.22 + 0.2 * loud), location: 0.74), .init(color: .clear, location: 1)]),
                    center: mid, startRadius: 0, endRadius: full))
                let ball = Path(ellipseIn: CGRect(x: mid.x - radius, y: mid.y - radius, width: radius * 2, height: radius * 2))
                context.drawLayer { layer in
                    layer.clip(to: ball)
                    layer.fill(ball, with: .color(colors[0]))
                    layer.fill(ball, with: .radialGradient(Gradient(colors: [.clear, .black.opacity(0.45)]), center: mid, startRadius: 0, endRadius: radius))
                    layer.blendMode = .screen
                    for (turn, color) in colors.dropFirst().enumerated() {
                        let at = time * (0.5 + 0.17 * Double(turn)) + Double(turn) * 2.1
                        let spot = CGPoint(x: mid.x + cos(at) * radius * 0.5, y: mid.y + sin(at * 1.3) * radius * 0.46)
                        let wide = radius * (1.2 + 0.25 * loud)
                        layer.fill(ball, with: .radialGradient(Gradient(colors: [color, color.opacity(0.55), .clear]), center: spot, startRadius: 0, endRadius: wide))
                    }
                    // Ribbons of light that carry the voice.
                    for (turn, color) in [colors[1], colors[3], Color(hex: "#FFD27A")].enumerated() {
                        var line = Path()
                        let tall = radius * (0.3 + 0.08 * breath + 0.32 * loud) * (1 - 0.24 * Double(turn))
                        for step in 0...48 {
                            let part = Double(step) / 48
                            let humps = 1.5 + 0.6 * Double(turn), speed = turn == 1 ? -2.0 : 1.7
                            let rise: Double = sin(part * humps * 2 * .pi + time * speed) * tall * sin(part * .pi)
                            let point = CGPoint(x: mid.x - radius + part * radius * 2, y: mid.y + rise)
                            if step == 0 { line.move(to: point) } else { line.addLine(to: point) }
                        }
                        // A soft wide stroke under a fine bright one, so each ribbon glows.
                        layer.stroke(line, with: .color(color.opacity(0.35)), style: StrokeStyle(lineWidth: max(3, radius / 8), lineCap: .round))
                        layer.stroke(line, with: .color(color.opacity(0.95)), style: StrokeStyle(lineWidth: max(1.4, radius / 24), lineCap: .round))
                    }
                }
                // Glass: a shine at the top and a bright rim.
                let shine = CGRect(x: mid.x - radius * 0.58, y: mid.y - radius * 0.93, width: radius * 1.16, height: radius * 0.72)
                context.fill(Path(ellipseIn: shine), with: .linearGradient(Gradient(stops: [.init(color: .white.opacity(0.5), location: 0), .init(color: .white.opacity(0.1), location: 0.55), .init(color: .clear, location: 1)]), startPoint: CGPoint(x: mid.x, y: shine.minY), endPoint: CGPoint(x: mid.x, y: shine.maxY - shine.height * 0.12)))
                context.stroke(ball, with: .linearGradient(Gradient(colors: [.white.opacity(0.75), .white.opacity(0.08), colors[3].opacity(0.7)]), startPoint: CGPoint(x: mid.x - radius, y: mid.y - radius), endPoint: CGPoint(x: mid.x + radius, y: mid.y + radius)), lineWidth: max(1, radius / 50))
            }
        }
    }
}

/// Northern lights behind the assistant: teal into blue into violet, with soft blooms. White words read on all of it.
struct Aurora: View {
    /// Where it meets the title bar.
    static let top = "#0E5A60"
    @Environment(\.colorSchemeContrast) private var contrast
    @Environment(\.accessibilityReduceTransparency) private var solid

    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(hex: "#0A4A4D"), Color(hex: "#123A6B"), Color(hex: "#4B2A86")], startPoint: .topLeading, endPoint: .bottomTrailing)
            if contrast != .increased && !solid {
                GeometryReader { box in
                    let wide = max(box.size.width, 1)
                    bloom("#2FB79A", 0.42, UnitPoint(x: 0.02, y: 0.30), wide * 0.75)
                    bloom("#8A5BE0", 0.50, UnitPoint(x: 1, y: 0.38), wide * 0.8)
                    bloom("#E0577E", 0.40, UnitPoint(x: 0.9, y: 1), wide * 0.7)
                    bloom("#DDA033", 0.24, UnitPoint(x: 0.05, y: 1), wide * 0.6)
                }
            }
        }
        .accessibilityHidden(true)
    }

    private func bloom(_ hex: String, _ strength: Double, _ place: UnitPoint, _ reach: CGFloat) -> some View {
        RadialGradient(colors: [Color(hex: hex).opacity(strength), .clear], center: place, startRadius: 0, endRadius: reach)
    }
}

/// Round at the bottom, and open far above, so pulling the page down shows more colour and never a gap.
struct HeroShape: Shape {
    func path(in rect: CGRect) -> Path {
        UnevenRoundedRectangle(bottomLeadingRadius: 34, bottomTrailingRadius: 34, style: .continuous)
            .path(in: CGRect(x: rect.minX, y: rect.minY - 900, width: rect.width, height: rect.height + 900))
    }
}

/// A question to tap: a jewel-coloured tile with white words.
struct QuestionTile: View {
    let title, icon: String
    /// Its two colours. White reads on both at 4.5 to 1 or better.
    let paint: (String, String)

    static let paints = [("#C2452D", "#8E2A4E"), ("#1F6FB2", "#2A3F96"), ("#0E7C66", "#0B5566"), ("#7B4BC4", "#4E2C93"), ("#A5620B", "#8A3A1C"), ("#B23A78", "#6E2A82")]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Image(systemName: icon).font(.title3.weight(.semibold)).fixedShape().frame(width: 42, height: 42)
                .background(.white.opacity(0.2), in: .circle).accessibilityHidden(true)
            Text(title).font(.subheadline.weight(.semibold)).multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
        .padding(14).frame(maxWidth: .infinity, minHeight: 122, alignment: .topLeading)
        .background(alignment: .bottomTrailing) {
            // The same picture, large and faint, in the corner.
            Image(systemName: icon).font(.system(size: 76)).foregroundStyle(.white.opacity(0.1)).offset(x: 16, y: 14).accessibilityHidden(true)
        }
        .background(LinearGradient(colors: [Color(hex: paint.0), Color(hex: paint.1)], startPoint: .topLeading, endPoint: .bottomTrailing))
        .clipShape(.rect(cornerRadius: 22, style: .continuous))
        .shadow(color: Color(hex: paint.1).opacity(0.32), radius: 9, y: 5)
        .contentShape(.rect)
    }
}
