import SwiftUI
import WidgetKit

/// What became of the income: a ring with what is left, spent and invested, and their names beside it.
struct MoneyRing: View {
    let parts: [Snapshot.Part]
    /// Names and percentages beside the ring.
    var labels = true
    /// The part being talked about; the others step back.
    var focus: String?
    /// iOS's tinted and clear Home Screens draw a widget in one colour, so there the parts differ in strength, not hue.
    @Environment(\.widgetRenderingMode) private var mode
    private func fill(_ id: String) -> Color { mode == .fullColor ? Self.color(id) : .white.opacity(id == "net" ? 1 : id == "expenses" ? 0.55 : 0.28) }

    var body: some View {
        GeometryReader { space in
            // In a narrow place the names need the room more than the ring does.
            let tight = labels && space.size.width < 190
            let side = labels ? min(space.size.height, space.size.width * (tight ? 0.36 : 0.44)) : min(space.size.height, space.size.width)
            HStack(spacing: side * (tight ? 0.12 : 0.16)) {
                ring(side).frame(width: side, height: side)
                if labels {
                    VStack(alignment: .leading, spacing: side * 0.07) {
                        ForEach(parts) { part in
                            HStack(spacing: tight ? 5 : 8) {
                                Circle().fill(fill(part.id)).frame(width: tight ? 8 : 10, height: tight ? 8 : 10)
                                Text(part.label).lineLimit(1).minimumScaleFactor(0.6).layoutPriority(1)
                                Spacer(minLength: 2)
                                // Never broken over two lines, and never the first to give way.
                                Text(part.share, format: .percent.precision(.fractionLength(0))).fontWeight(.semibold).monospacedDigit().contentTransition(.numericText())
                                    .lineLimit(1).fixedSize().layoutPriority(2)
                            }
                            .opacity(focus == nil || focus == part.id ? 1 : 0.6)
                        }
                    }
                    .font(side > 180 ? .title3 : side > 90 ? .subheadline : .caption)
                }
            }
            .frame(width: space.size.width, height: space.size.height)
        }
        .dynamicTypeSize(...DynamicTypeSize.xxLarge)
        .accessibilityElement()
        .accessibilityLabel(parts.map { "\($0.label) \($0.share.formatted(.percent.precision(.fractionLength(0)))), \($0.value)" }.joined(separator: ". "))
    }

    private func ring(_ side: Double) -> some View {
        let total = max(parts.map(\.share).reduce(0, +), 0.0001), thick = side * 0.17
        // Round ends reach past an arc, so arcs stop short of each other by that much and a little more.
        let gap = parts.count > 1 ? 0.075 : 0
        let starts = parts.indices.map { parts[..<$0].map(\.share).reduce(0, +) / total }
        return ZStack {
            Circle().stroke(.primary.opacity(0.1), lineWidth: thick)
            ForEach(Array(zip(parts, starts)), id: \.0.id) { part, start in
                let end = start + max(part.share / total, gap + 0.004)
                Circle().trim(from: start + gap / 2, to: min(end - gap / 2, 1))
                    .stroke(fill(part.id), style: .init(lineWidth: thick, lineCap: .round))
                    .opacity(focus == nil || focus == part.id ? 1 : 0.35)
            }
        }
        .rotationEffect(.degrees(-90)).padding(thick / 2)
    }

    static func color(_ id: String) -> Color {
        switch id {
        case "net": Color(hex: "#5AD1B5")
        case "expenses": Color(hex: "#F0836A")
        default: Color(hex: "#EDBB55")
        }
    }
}

/// The deep teal behind the welcome screen, widgets and pictures.
struct DeepTeal: View {
    var body: some View {
        LinearGradient(colors: [Color(hex: "#0E3A40"), Color(hex: "#082127")], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}
