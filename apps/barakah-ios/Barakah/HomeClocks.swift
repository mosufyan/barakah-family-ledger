import SwiftUI

/// The time in each country, and whether it is day there.
struct HomeClocks: View {
    let places: [HomePlace]

    var body: some View {
        TimelineView(.everyMinute) { time in
            ViewThatFits {
                HStack(spacing: 18) { clocks(time.date) }
                VStack(spacing: 4) { clocks(time.date) }
            }
        }
    }

    private func clocks(_ now: Date) -> some View {
        ForEach(places.filter { !$0.zone.isEmpty }) { clock($0.name, $0.sky(now)) }
    }

    private func clock(_ name: String, _ sky: Sky) -> some View {
        HStack(spacing: 5) {
            Image(systemName: sky.isDay ? "sun.max.fill" : "moon.fill").imageScale(.small)
                .foregroundStyle(Color(hex: sky.isDay ? "#DDA033" : "#5B63A8")).accessibilityLabel(sky.isDay ? "Day" : "Night")
            Text("\(name) \(sky.clock)").monospacedDigit().lineLimit(1)
        }
        .accessibilityElement(children: .combine)
    }
}
