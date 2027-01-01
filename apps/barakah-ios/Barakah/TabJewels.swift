import CoreGraphics
import Foundation

/// The five icons in the bar, drawn on a 32 by 32 grid. At rest they are the pictures in Assets (Tabs);
/// these are the same shapes at each moment of their one short movement. The website has them in src/tabJewels.js.
enum TabJewel: String, CaseIterable {
    case daily = "Daily", budget = "Budget", wallets = "Wallets", family = "Family", zakat = "Zakat"

    /// Seconds until every part is still again.
    static let length = 0.9

    private var ink: (light: UInt32, deep: UInt32) {
        switch self {
        case .daily: (0xFFB25E, 0xF0683C)
        case .budget: (0x63DDB6, 0x14A085)
        case .wallets: (0x74C2FF, 0x2F7FE0)
        case .family: (0xFF97BE, 0xD9468B)
        case .zakat: (0xA79BFF, 0x6250D6)
        }
    }

    /// Draws into a 32 by 32 space that starts at the top left.
    func draw(in space: CGContext, at time: Double) {
        let (light, deep) = (Self.color(ink.light), Self.color(ink.deep))
        switch self {
        case .daily:
            for (index, bar) in [CGRect(x: 3.5, y: 15, width: 6.6, height: 13), CGRect(x: 12.7, y: 4, width: 6.6, height: 24), CGRect(x: 21.9, y: 10, width: 6.6, height: 18)].enumerated() {
                let grown = Self.part(time, from: Double(index) * 0.1, lasting: 0.6, .spring)
                Self.moved(space, about: CGPoint(x: bar.midX, y: bar.maxY), height: 0.15 + 0.85 * grown) {
                    Self.fill(space, Self.round(bar, 2.8), light, deep)
                }
            }
        case .budget:
            let full = CGRect(x: 5, y: 5, width: 22, height: 22)
            space.setLineWidth(5.5)
            space.setStrokeColor(Self.color(ink.deep, 0.22))
            space.strokeEllipse(in: full)
            let share = 0.68 * Self.part(time, lasting: 0.8, .easeOut)
            guard share > 0 else { return }
            Self.moved(space, about: CGPoint(x: 16, y: 16), turn: -90) {
                let arc = CGMutablePath()
                arc.addArc(center: CGPoint(x: 16, y: 16), radius: 11, startAngle: 0, endAngle: share * 2 * .pi, clockwise: false)
                Self.fill(space, arc.copy(strokingWithWidth: 5.5, lineCap: .round, lineJoin: .round, miterLimit: 10), light, deep, over: full)
            }
        case .wallets:
            let out = Self.part(time, lasting: 0.7, .spring)
            space.setFillColor(light)
            space.addPath(Self.round(CGRect(x: 7, y: 4 + 6 * (1 - out), width: 18, height: 13), 3))
            space.fillPath()
            Self.fill(space, Self.round(CGRect(x: 3, y: 9.5, width: 26, height: 18.5), 5), light, deep)
            space.setFillColor(Self.color(0xFFFFFF))
            space.addPath(Self.round(CGRect(x: 19.5, y: 15.3, width: 9.5, height: 7), 3.5))
            space.fillPath()
            space.setFillColor(deep)
            space.fillEllipse(in: CGRect(x: 21.9, y: 17.4, width: 2.8, height: 2.8))
        case .family:
            Self.fill(space, Self.house, light, deep)
            let beat = (time / 0.45).truncatingRemainder(dividingBy: 1)
            let size = time >= Self.length ? 1 : Self.along(beat, [(0, 1), (0.5, 1.28), (1, 1)])
            Self.moved(space, about: Self.middle(Self.heart), width: size, height: size) {
                space.setFillColor(Self.color(0xFFFFFF))
                space.addPath(Self.heart)
                space.fillPath()
            }
        case .zakat:
            let at = min(time / Self.length, 1)
            Self.moved(space, about: Self.middle(Self.moon), turn: Self.along(at, [(0, 0), (0.3, -16), (0.65, 9), (1, 0)])) {
                Self.fill(space, Self.moon, light, deep)
            }
            let size = Self.along(at, [(0, 0), (0.6, 1.35), (1, 1)])
            guard size > 0.01 else { return }
            Self.moved(space, about: Self.middle(Self.star), turn: Self.along(at, [(0, -120), (0.6, 0), (1, 0)]), width: size, height: size) {
                space.setFillColor(Self.color(0xF7B82E))
                space.addPath(Self.star)
                space.fillPath()
            }
        }
    }

    // MARK: Shapes

    private static let house = path("M 14 4.3 C 15.169 3.364 16.831 3.364 18 4.3 L 27.4 12 C 28.163 12.648 28.602 13.599 28.6 14.6 L 28.6 24 C 28.6 26.209 26.809 28 24.6 28 L 7.4 28 C 5.191 28 3.4 26.209 3.4 24 L 3.4 14.6 C 3.398 13.599 3.837 12.648 4.6 12 Z")
    private static let heart = path("M 16 24.4 C 12 21.6 10.4 19.7 10.4 17.5 C 10.325 16.077 11.295 14.811 12.688 14.512 C 14.081 14.214 15.485 14.972 16 16.3 C 16.515 14.972 17.919 14.214 19.312 14.512 C 20.705 14.811 21.675 16.077 21.6 17.5 C 21.6 19.7 20 21.6 16 24.4 Z")
    private static let moon = path("M 18.2 3.8 C 11.739 2.959 5.729 7.261 4.443 13.648 C 3.156 20.035 7.032 26.328 13.315 28.053 C 19.597 29.779 26.144 26.348 28.3 20.2 C 25.503 23.833 20.641 25.179 16.373 23.503 C 12.105 21.826 9.46 17.53 9.883 12.965 C 10.307 8.399 13.697 4.663 18.2 3.8 Z")
    private static let star = path("M 22.8 7.7 L 24.1 10.7 L 27.3 11 L 24.9 13.1 L 25.6 16.3 L 22.8 14.6 L 20 16.3 L 20.7 13.1 L 18.3 11 L 21.5 10.7 Z")

    /// Reads only what the four shapes above use: M, L, C and Z, with a space between everything.
    private static func path(_ words: String) -> CGPath {
        let path = CGMutablePath()
        var points: [CGPoint] = [], half: Double?, command: Substring = ""
        for word in words.split(separator: " ") {
            if word == "Z" { path.closeSubpath(); continue }
            guard let number = Double(word) else { points = []; command = word; continue }
            guard let x = half else { half = number; continue }
            points.append(CGPoint(x: x, y: number)); half = nil
            switch (command, points.count) {
            case ("M", 1): path.move(to: points[0])
            case ("L", 1): path.addLine(to: points[0])
            case ("C", 3): path.addCurve(to: points[2], control1: points[0], control2: points[1])
            default: continue
            }
        }
        return path
    }

    private static func round(_ box: CGRect, _ corner: CGFloat) -> CGPath { CGPath(roundedRect: box, cornerWidth: corner, cornerHeight: corner, transform: nil) }
    private static func middle(_ path: CGPath) -> CGPoint { let box = path.boundingBoxOfPath; return CGPoint(x: box.midX, y: box.midY) }

    private static func color(_ hex: UInt32, _ alpha: CGFloat = 1) -> CGColor {
        CGColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: alpha)
    }

    /// From light at the top left to deep at the bottom, across the shape's own box.
    private static func fill(_ space: CGContext, _ path: CGPath, _ light: CGColor, _ deep: CGColor, over box: CGRect? = nil) {
        guard let blend = CGGradient(colorsSpace: CGColorSpace(name: CGColorSpace.sRGB), colors: [light, deep] as CFArray, locations: nil) else { return }
        let box = box ?? path.boundingBoxOfPath
        space.saveGState()
        space.addPath(path)
        space.clip()
        space.concatenate(CGAffineTransform(a: box.width, b: 0, c: 0, d: box.height, tx: box.minX, ty: box.minY))
        space.drawLinearGradient(blend, start: .zero, end: CGPoint(x: 0.7, y: 1), options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
        space.restoreGState()
    }

    private static func moved(_ space: CGContext, about point: CGPoint, turn: Double = 0, width: Double = 1, height: Double = 1, _ draw: () -> Void) {
        space.saveGState()
        space.translateBy(x: point.x, y: point.y)
        space.rotate(by: turn * .pi / 180)
        space.scaleBy(x: width, y: height)
        space.translateBy(x: -point.x, y: -point.y)
        draw()
        space.restoreGState()
    }

    // MARK: Time

    /// The website's cubic-bezier curves.
    private struct Curve {
        let x1, y1, x2, y2: Double
        static let spring = Curve(x1: 0.3, y1: 1.6, x2: 0.5, y2: 1), easeOut = Curve(x1: 0, y1: 0, x2: 0.58, y2: 1), easeInOut = Curve(x1: 0.42, y1: 0, x2: 0.58, y2: 1)

        func at(_ x: Double) -> Double {
            if x <= 0 { return 0 }
            if x >= 1 { return 1 }
            func bezier(_ a: Double, _ b: Double, _ t: Double) -> Double { 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t }
            var (low, high) = (0.0, 1.0)
            for _ in 0..<24 {
                let t = (low + high) / 2
                if bezier(x1, x2, t) < x { low = t } else { high = t }
            }
            return bezier(y1, y2, low)
        }
    }

    private static func part(_ time: Double, from start: Double = 0, lasting: Double, _ curve: Curve) -> Double { curve.at((time - start) / lasting) }

    /// Between keyframes, each stretch easing in and out.
    private static func along(_ at: Double, _ keys: [(Double, Double)]) -> Double {
        guard let next = keys.firstIndex(where: { $0.0 > at }), next > 0 else { return keys.last?.1 ?? 0 }
        let (from, to) = (keys[next - 1], keys[next])
        return from.1 + (to.1 - from.1) * Curve.easeInOut.at((at - from.0) / (to.0 - from.0))
    }
}
