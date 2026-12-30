import AVFoundation
import SwiftUI

/// The Guide's films: recordings of the real app with a made-up household (scripts/films.sh).
/// They ship inside the app, so nothing is fetched and nobody learns what you looked up.
enum GuideFilm {
    static func url(_ id: String, dark: Bool) -> URL? { (dark ? file("guide-\(id)-dark", "mp4") : nil) ?? file("guide-\(id)", "mp4") }

    private static func file(_ name: String, _ kind: String) -> URL? {
        Bundle.main.url(forResource: name, withExtension: kind) ?? Bundle.main.url(forResource: name, withExtension: kind, subdirectory: "Films")
    }

    /// Where each step after the first begins, as a part of the film's length, noted while it was recorded.
    private static let noted: [String: [Double]] = {
        guard let url = file("guide-steps", "json"), let data = try? Data(contentsOf: url) else { return [:] }
        return (try? JSONDecoder().decode([String: [Double]].self, from: data)) ?? [:]
    }()

    /// The moments every step begins, from 0 to 1. Without good notes, the steps share the film equally.
    static func starts(_ id: String, dark: Bool, steps: Int) -> [Double] {
        let marks = (dark ? noted["\(id)-dark"] : nil) ?? noted[id] ?? []
        let good = marks.count == steps - 1 && marks == marks.sorted() && marks.allSatisfy { (0..<1).contains($0) }
        return good ? [0] + marks : (0..<max(1, steps)).map { Double($0) / Double(max(1, steps)) }
    }

    static func step(at part: Double, _ starts: [Double]) -> Int { max(0, (starts.lastIndex { $0 <= part }) ?? 0) }
}

/// Plays one film over and over, without sound, and says which step is showing. Choosing a step jumps to it.
struct FilmStage: UIViewRepresentable {
    let url: URL
    let starts: [Double]
    let playing: Bool
    @Binding var step: Int

    func makeCoordinator() -> Keeper { Keeper() }

    func makeUIView(context: Context) -> Screen {
        let screen = Screen(), step = $step
        screen.isAccessibilityElement = false
        context.coordinator.begin(on: screen, told: step.wrappedValue) { if step.wrappedValue != $0 { step.wrappedValue = $0 } }
        return screen
    }

    func updateUIView(_ screen: Screen, context: Context) { context.coordinator.set(url, starts, playing, step) }

    static func dismantleUIView(_ screen: Screen, coordinator: Keeper) { coordinator.close() }

    final class Screen: UIView {
        override class var layerClass: AnyClass { AVPlayerLayer.self }
        var film: AVPlayerLayer { layer as! AVPlayerLayer }
    }

    @MainActor final class Keeper {
        private let player = AVPlayer()
        private var url: URL?
        private var starts = [0.0]
        private var told = 0
        private var tell: (Int) -> Void = { _ in }
        private var watch: Any?
        private var end: NSObjectProtocol?
        private var length: Double { let seconds = player.currentItem?.duration.seconds ?? 0; return seconds.isFinite ? seconds : 0 }

        func begin(on screen: Screen, told: Int, tell: @escaping (Int) -> Void) {
            (self.told, self.tell) = (told, tell)
            player.isMuted = true
            player.allowsExternalPlayback = false
            player.preventsDisplaySleepDuringVideoPlayback = false
            player.actionAtItemEnd = .none
            screen.film.player = player
            screen.film.videoGravity = .resizeAspect
            watch = player.addPeriodicTimeObserver(forInterval: CMTime(value: 1, timescale: 5), queue: .main) { [weak self] time in
                MainActor.assumeIsolated {
                    guard let self, self.player.rate > 0, self.length > 0 else { return }
                    self.say(GuideFilm.step(at: time.seconds / self.length, self.starts))
                }
            }
        }

        private func say(_ step: Int) {
            guard step != told else { return }
            told = step
            tell(step)
        }

        private func load(_ url: URL) {
            self.url = url
            if let end { NotificationCenter.default.removeObserver(end) }
            let item = AVPlayerItem(url: url)
            player.replaceCurrentItem(with: item)
            end = NotificationCenter.default.addObserver(forName: AVPlayerItem.didPlayToEndTimeNotification, object: item, queue: .main) { [weak self] _ in
                MainActor.assumeIsolated {
                    self?.player.seek(to: .zero)
                    self?.say(0)
                }
            }
        }

        func set(_ url: URL, _ starts: [Double], _ playing: Bool, _ step: Int) {
            self.starts = starts
            // Light and dark have their own recording.
            if url != self.url { load(url) }
            if step != told, starts.indices.contains(step) {
                told = step
                // A hair past the mark, so the watcher never answers with the step before.
                player.seek(to: CMTime(seconds: length * starts[step] + 0.05, preferredTimescale: 600), toleranceBefore: .zero, toleranceAfter: .zero)
            }
            if playing { if player.rate == 0 { player.play() } } else if player.rate != 0 { player.pause() }
        }

        func close() {
            player.pause()
            if let watch { player.removeTimeObserver(watch) }
            if let end { NotificationCenter.default.removeObserver(end) }
            (watch, end) = (nil, nil)
            player.replaceCurrentItem(with: nil)
        }
    }
}
