import SwiftUI

/// A tab's name and icon for Apple's own bar. While its movement plays the icon is the next drawn frame;
/// otherwise it is the picture in Assets, which stays sharp at every size.
struct TabJewelLabel: View {
    let jewel: TabJewel
    @ObservedObject private var player: TabJewelPlayer

    init(_ jewel: TabJewel) {
        self.jewel = jewel
        player = .of(jewel)
    }

    var body: some View {
        Label { Text(jewel.rawValue) } icon: {
            if let frame = player.frame { Image(uiImage: frame) } else { Image("Tab" + jewel.rawValue) }
        }
    }
}

/// Plays one icon's movement once. Each icon has its own, so a frame redraws that label and no page.
@MainActor final class TabJewelPlayer: ObservableObject {
    @Published private(set) var frame: UIImage?
    private let jewel: TabJewel
    private var link: CADisplayLink?
    private var last: CFTimeInterval?
    private var time = 0.0

    private static let all = Dictionary(uniqueKeysWithValues: TabJewel.allCases.map { ($0, TabJewelPlayer($0)) })
    static func of(_ jewel: TabJewel) -> TabJewelPlayer { all[jewel]! }
    private init(_ jewel: TabJewel) { self.jewel = jewel }

    static func play(_ tab: AppTab) {
        let chosen: TabJewel = switch tab {
        case .daily: .daily
        case .budget: .budget
        case .wallets: .wallets
        case .year: .family
        case .zakat: .zakat
        }
        for player in all.values { player.stop() }
        if !UIAccessibility.isReduceMotionEnabled { of(chosen).start() }
    }

    private func start() {
        (last, time) = (nil, 0)
        let link = CADisplayLink(target: self, selector: #selector(step))
        link.preferredFrameRateRange = .init(minimum: 30, maximum: 60, preferred: 60)
        link.add(to: .main, forMode: .common)
        self.link = link
    }

    private func stop() {
        link?.invalidate()
        link = nil
        if frame != nil { frame = nil }
    }

    @objc private func step(_ link: CADisplayLink) {
        // A page opening for the first time can hold the screen for a moment: the movement waits instead of skipping ahead.
        if let last { time += min(link.targetTimestamp - last, 1 / 30) }
        last = link.targetTimestamp
        if time >= TabJewel.length { stop() } else { frame = picture(at: time) }
    }

    /// As large as the pictures in Assets.
    private func picture(at time: Double) -> UIImage {
        let side = 30.0
        return UIGraphicsImageRenderer(size: CGSize(width: side, height: side)).image { page in
            page.cgContext.scaleBy(x: side / 32, y: side / 32)
            jewel.draw(in: page.cgContext, at: time)
        }.withRenderingMode(.alwaysOriginal)
    }
}
