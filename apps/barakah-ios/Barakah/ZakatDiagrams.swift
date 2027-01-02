import SwiftUI

/// How the total is made: each thing adds on to the one before, and what comes off goes back.
struct ZakatBars: View {
    let bars: [LedgerCore.Zakat.Savings.About.Bar]

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ForEach(Array(bars.enumerated()), id: \.element.id) { index, bar in
                VStack(alignment: .leading, spacing: 6) {
                    Line { Text(bar.name).fixedSize(horizontal: false, vertical: true); Gap(); Text(bar.text).monospacedDigit().amount().fontWeight(.semibold) }
                        .font(.subheadline).fontWeight(bar.id == "total" ? .semibold : .regular)
                    GeometryReader { box in
                        let width = box.size.width, from = min(1, max(0, bar.from ?? 0)), size = min(1 - from, max(0, bar.size))
                        ZStack(alignment: .leading) {
                            Capsule().fill(Badge.bar(bar.color).opacity(0.14))
                            Capsule().fill(Badge.bar(bar.color).gradient)
                                .overlay { if bar.less == true { Stripes().stroke(.white.opacity(0.45), lineWidth: 2).clipShape(.capsule) } }
                                .frame(width: size > 0 ? max(6, width * size) : 0)
                                .drawsIn(bar.text, delay: 0.08 * Double(index)).offset(x: min(width * from, width - 6))
                        }
                    }
                    .frame(height: 14).accessibilityHidden(true)
                }
                .accessibilityElement(children: .combine)
                .accessibilityLabel("\(bar.name), \(bar.text)\(bar.less == true ? ", taken off" : "")")
            }
        }
        .accessibilityElement(children: .contain).accessibilityLabel("Picture of how the total is made")
    }

    /// What comes off is striped as well as coloured, so it can be told without seeing colour.
    private struct Stripes: Shape {
        func path(in rect: CGRect) -> Path {
            Path { path in
                for x in stride(from: rect.minX - rect.height, to: rect.maxX, by: 8) {
                    path.move(to: CGPoint(x: x, y: rect.maxY)); path.addLine(to: CGPoint(x: x + rect.height, y: rect.minY))
                }
            }
        }
    }
}

/// Money that came in on the left, flowing to where it went on the right.
struct ZakatFlow: View {
    let bars: [LedgerCore.Zakat.Savings.About.Bar]

    private var came: LedgerCore.Zakat.Savings.About.Bar? { bars.first { $0.id == "in" } }
    private var went: [LedgerCore.Zakat.Savings.About.Bar] { bars.filter { $0.id != "in" } }

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            if bars.contains(where: { $0.size > 0 }) {
                Canvas { context, size in draw(context, size) }
                    .frame(height: 170).drawsIn(bars.map(\.text).joined()).accessibilityHidden(true)
            }
            ForEach(bars) { bar in
                Line(spacing: 10) {
                    HStack(spacing: 10) {
                        RoundedRectangle(cornerRadius: 4, style: .continuous).fill(Badge.bar(bar.color).gradient).frame(width: 16, height: 16).accessibilityHidden(true)
                        Text(bar.name).fixedSize(horizontal: false, vertical: true)
                    }
                    Gap()
                    Text(bar.text).monospacedDigit().amount().fontWeight(.semibold)
                }
                .font(.subheadline).accessibilityElement(children: .combine)
            }
        }
        .accessibilityElement(children: .contain).accessibilityLabel("Picture of where the money that came in went")
    }

    private func draw(_ context: GraphicsContext, _ size: CGSize) {
        guard let came else { return }
        let post: CGFloat = 16, gap: CGFloat = 8
        let parts = went.filter { $0.size > 0 }, room = size.height - gap * CGFloat(max(0, parts.count - 1))
        let total = max(came.size, parts.reduce(0) { $0 + $1.size })
        guard total > 0 else { return }
        func tall(_ share: Double) -> CGFloat { room * share / total }
        let left = CGRect(x: 0, y: (size.height - tall(came.size)) / 2, width: post, height: tall(came.size))
        context.fill(Path(roundedRect: left, cornerRadius: 6), with: .color(Badge.bar(came.color)))
        // More can go out than came in. Then each ribbon starts as wide as its share of what there was.
        let all = parts.reduce(0) { $0 + $1.size }, squeeze = all > came.size ? came.size / all : 1
        var from = left.minY, to: CGFloat = 0
        for part in parts {
            let start = tall(part.size * squeeze), end = max(3, tall(part.size)), x = size.width - post, mid = size.width / 2
            if start > 0 {
                let ribbon = Path { path in
                    path.move(to: CGPoint(x: post, y: from))
                    path.addCurve(to: CGPoint(x: x, y: to), control1: CGPoint(x: mid, y: from), control2: CGPoint(x: mid, y: to))
                    path.addLine(to: CGPoint(x: x, y: to + end))
                    path.addCurve(to: CGPoint(x: post, y: from + start), control1: CGPoint(x: mid, y: to + end), control2: CGPoint(x: mid, y: from + start))
                    path.closeSubpath()
                }
                context.fill(ribbon, with: .linearGradient(Gradient(colors: [Badge.bar(came.color).opacity(0.45), Badge.bar(part.color).opacity(0.6)]), startPoint: CGPoint(x: post, y: 0), endPoint: CGPoint(x: x, y: 0)))
            }
            context.fill(Path(roundedRect: CGRect(x: x, y: to, width: post, height: end), cornerRadius: min(6, end / 2)), with: .color(Badge.bar(part.color)))
            from += start
            to += end + gap
        }
    }
}

/// The Zakat year as a path of moons: money from before it, money of this year, and the day itself.
struct ZakatMoons: View {
    let times: [LedgerCore.Zakat.Savings.About.Time]
    @ScaledMetric(relativeTo: .body) private var size: CGFloat = 46

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ForEach(Array(times.enumerated()), id: \.element.id) { index, time in
                HStack(alignment: .top, spacing: 14) {
                    VStack(spacing: 0) {
                        Phase(lit: time.id == "before" ? 1 : time.id == "during" ? 0.5 : 0.16, color: time.color).frame(width: min(64, size), height: min(64, size))
                        if index < times.count - 1 {
                            Capsule().fill(LinearGradient(colors: [Badge.bar(time.color), Badge.bar(times[index + 1].color)], startPoint: .top, endPoint: .bottom))
                                .frame(width: 5).frame(minHeight: 22, maxHeight: .infinity).padding(.vertical, 4)
                        }
                    }
                    .accessibilityHidden(true)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(time.name).fontWeight(.semibold)
                        Text(time.text).font(.subheadline).foregroundStyle(Color.soft)
                    }
                    .fixedSize(horizontal: false, vertical: true).padding(.top, 2).padding(.bottom, index < times.count - 1 ? 18 : 0)
                    Spacer(minLength: 0)
                }
                .fixedSize(horizontal: false, vertical: true)
                .drawsIn(time.name, delay: 0.15 * Double(index))
                .accessibilityElement(children: .combine)
            }
        }
        .accessibilityElement(children: .contain).accessibilityLabel("The Zakat year")
    }

    /// A moon on a night sky, lit from the right.
    private struct Phase: View {
        let lit: Double
        let color: String

        var body: some View {
            Canvas { context, size in
                let r = size.width / 2, c = CGPoint(x: r, y: r), inner = r * 0.72
                context.fill(Path(ellipseIn: CGRect(origin: .zero, size: size)), with: .color(Color(hex: Badge.colourful(color))))
                context.fill(Path(ellipseIn: CGRect(x: c.x - inner, y: c.y - inner, width: 2 * inner, height: 2 * inner)), with: .color(Color(hex: "#1B2550")))
                let bright = Path { path in
                    path.addArc(center: c, radius: inner, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
                    for degrees in stride(from: 90.0, through: -90, by: -3) {
                        let a = degrees * .pi / 180
                        path.addLine(to: CGPoint(x: c.x + inner * (1 - 2 * lit) * cos(a), y: c.y + inner * sin(a)))
                    }
                    path.closeSubpath()
                }
                context.fill(bright, with: .linearGradient(Gradient(colors: [Color(hex: "#FFF6DA"), Color(hex: "#FFDC86")]), startPoint: CGPoint(x: c.x, y: 0), endPoint: CGPoint(x: c.x, y: size.height)))
            }
        }
    }
}

/// "How this is worked out": closed at first, with the same notes the website has.
struct ZakatNotes: View {
    let notes: [String]
    var more: String?
    @State private var open = false

    var body: some View {
        Panel {
            Button { withAnimation(Motion.or(.snappy)) { open.toggle() } } label: {
                HStack(spacing: 12) {
                    Badge(icon: "lightbulb.fill", color: "#C27A2C")
                    Text("How this is worked out").fontWeight(.semibold).multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    Chevron(open: open)
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain).accessibilityValue(open ? "Open" : "Closed")
            if open {
                ForEach(Array((notes + (more.map { [$0] } ?? [])).enumerated()), id: \.offset) { _, note in
                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                        Circle().fill(Color.brand).frame(width: 6, height: 6).offset(y: -3).accessibilityHidden(true)
                        Text(note).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                    }
                }
            }
        }
    }
}

/// Points right when closed and down when open.
struct Chevron: View {
    var open = false
    var body: some View {
        Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color.brand).fixedShape()
            .rotationEffect(.degrees(open ? 90 : 0)).accessibilityHidden(true)
    }
}
