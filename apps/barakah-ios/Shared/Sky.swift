import SwiftUI

/// The skies of up to three countries side by side, as they are right now.
struct Skies: View {
    let places: [HomePlace]
    let date: Date

    var body: some View {
        ZStack {
            ForEach(Array(places.enumerated()), id: \.element.id) { at, place in
                let edge = Double(at) / Double(places.count)
                SkyView(sky: place.sky(date))
                    .mask(LinearGradient(stops: at == 0 ? [.init(color: .black, location: 0)] : [.init(color: .clear, location: edge - 0.1), .init(color: .black, location: edge + 0.1)],
                                         startPoint: .leading, endPoint: .trailing))
            }
            HStack(spacing: 0) {
                ForEach(Array(places.enumerated()), id: \.element.id) { at, place in
                    Lights(sky: place.sky(date), words: at == places.count - 1 && at > 0 ? .trailing : .leading)
                }
            }
        }
    }
}

extension [HomePlace] {
    /// Those with one time of day. The phone's own when there is none.
    var clocks: [HomePlace] {
        let known = filter { !$0.zone.isEmpty }
        return known.isEmpty ? [HomePlace(id: "", name: "Here", inName: "", currency: "", zone: TimeZone.current.identifier)] : known
    }
}

/// The time of day somewhere, as colours.
struct Sky: Equatable {
    let hour: Double
    let clock: String

    init(zone: String, at date: Date) {
        let zone = TimeZone(identifier: zone) ?? .current
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let parts = calendar.dateComponents([.hour, .minute], from: date)
        hour = Double(parts.hour ?? 0) + Double(parts.minute ?? 0) / 60
        var style = Date.FormatStyle(date: .omitted, time: .shortened)
        style.timeZone = zone
        clock = date.formatted(style)
    }

    var isDay: Bool { hour >= 6 && hour < 18.5 }
    /// 0 at rising, 1 at setting, for whichever of sun and moon is up.
    var arc: Double { isDay ? (hour - 6) / 12.5 : (hour < 6 ? hour + 5.5 : hour - 18.5) / 11.5 }

    /// Top and horizon. Dark enough at the top for white words in every hour.
    private static let hours: [(Double, UInt32, UInt32)] = [
        (0, 0x061A2B, 0x123B4A), (5, 0x0B2238, 0x3A4A66), (6.5, 0x2C4A73, 0xF0A07A),
        (9, 0x1F6E94, 0x9FD3D2), (13, 0x1A6A97, 0x8CCBD6), (16.5, 0x2A6688, 0xEBC48A),
        (18.5, 0x3A3F70, 0xE9805C), (20, 0x14233F, 0x47436B), (24, 0x061A2B, 0x123B4A),
    ]

    var colors: [Color] {
        let next = Self.hours.firstIndex { $0.0 > hour } ?? Self.hours.count - 1
        let (a, b) = (Self.hours[next - 1], Self.hours[next])
        let part = (hour - a.0) / (b.0 - a.0)
        func mix(_ x: UInt32, _ y: UInt32) -> Color {
            func channel(_ shift: UInt32) -> Double {
                let (from, to) = (Double(x >> shift & 0xFF), Double(y >> shift & 0xFF))
                return (from + (to - from) * part) / 255
            }
            return Color(red: channel(16), green: channel(8), blue: channel(0))
        }
        return [mix(a.1, b.1), mix(a.2, b.2)]
    }
}

struct SkyView: View {
    let sky: Sky
    var body: some View {
        LinearGradient(colors: sky.colors, startPoint: .top, endPoint: UnitPoint(x: 0.5, y: 0.85))
    }
}

/// Sun, or moon and stars, over one home.
private struct Lights: View {
    let sky: Sky
    /// Which top corner holds the name and clock; stars stay out of it.
    let words: HorizontalAlignment

    var body: some View {
        Canvas { context, size in
            // Crosses its own half, under the words, or beside them in a low banner.
            // The two never meet in the middle, where they would look like eyes.
            let banner = size.width > size.height * 1.3
            let (start, travel) = banner ? (0.62, 0.18) : (0.24, 0.44)
            let across = (words == .leading ? start : 1 - start - travel) + travel * sky.arc
            let up = banner ? 0.5 - 0.2 * sin(.pi * sky.arc) : 0.6 - 0.14 * sin(.pi * sky.arc)
            let center = CGPoint(x: size.width * across, y: size.height * up)
            let scale = min(1, size.height / 250)
            func disc(_ at: CGPoint, _ radius: Double) -> Path {
                Path(ellipseIn: CGRect(x: at.x - radius, y: at.y - radius, width: radius * 2, height: radius * 2))
            }
            if sky.isDay {
                for (radius, opacity) in [(44.0, 0.10), (30, 0.18)] {
                    context.fill(disc(center, radius * scale), with: .color(.white.opacity(opacity)))
                }
                context.fill(disc(center, 17 * scale), with: .color(Color(red: 1, green: 0.93, blue: 0.74)))
            } else {
                for i in 0..<26 {
                    // Scattered, but the same every time.
                    let x = (Double(i) * 0.618034).truncatingRemainder(dividingBy: 1)
                    let y = (Double(i) * 0.414214 + 0.13).truncatingRemainder(dividingBy: 1) * 0.6
                    if y < 0.3, words == .leading ? x < 0.5 : x > 0.5 { continue }
                    context.fill(disc(CGPoint(x: x * size.width, y: y * size.height), i % 5 == 0 ? 1.5 : 0.8),
                                 with: .color(.white.opacity(i % 3 == 0 ? 0.9 : 0.5)))
                }
                let crescent = disc(center, 15 * scale)
                    .subtracting(disc(CGPoint(x: center.x + 8 * scale, y: center.y - 5 * scale), 13 * scale))
                context.fill(crescent, with: .color(Color(red: 1, green: 0.96, blue: 0.85)))
            }
        }
        .accessibilityHidden(true)
    }
}
