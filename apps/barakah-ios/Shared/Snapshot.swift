import Foundation
import SwiftUI

/// One of the household's countries, as widgets and Siri know it.
struct HomePlace: Codable, Hashable, Identifiable {
    let id: String, name: String
    /// "the USA", as it reads in a sentence.
    let inName: String
    let currency: String
    /// Empty for a country with several times and none that most people share.
    let zone: String

    /// What a household has when it never chose.
    static let first = [
        HomePlace(id: "US", name: "USA", inName: "the USA", currency: "USD", zone: "America/Los_Angeles"),
        HomePlace(id: "IN", name: "India", inName: "India", currency: "INR", zone: "Asia/Kolkata"),
    ]
    func sky(_ date: Date) -> Sky { Sky(zone: zone, at: date) }
}

/// What the app hands to its widgets. Money is only in here when the owner of
/// this phone asked for it, never the ledger itself or the sign-in.
struct Snapshot: Codable, Equatable {
    struct Part: Codable, Equatable, Identifiable {
        let id: String
        let label: String
        let value: String
        let share: Double
    }

    struct Kept: Codable, Equatable, Identifiable {
        let title: String, value: String
        var id: String { title }
    }

    struct Money: Codable, Equatable {
        let title: String
        let left: String
        let parts: [Part]
        /// "Kept in the USA", for each country. Missing in a file from an earlier version.
        var kept: [Kept]?
    }

    /// What is left in the signed-in person's own Daily.
    struct Daily: Codable, Equatable {
        let title: String
        let amount: String
        let detail: String
        let used: Double
        /// Net worth and the first wallets that count toward it, in their own money. Missing in a file from an earlier version.
        var worth: String?
        var wallets: [Kept]?
        /// When the month these figures are for is over. Missing in a file from an earlier version.
        var until: Date?
        /// A finished month's figures are never shown as this month's.
        func isOver(_ date: Date) -> Bool { until.map { date >= $0 } ?? false }
    }

    /// A category of Daily this person uses a lot.
    struct Quick: Codable, Equatable, Identifiable {
        let id: String
        let name: String
        let icon: String

        /// Until there is something to count. Each new book has these.
        static let first = [
            Quick(id: "groceries", name: "Groceries", icon: "basket.fill"), Quick(id: "restaurant", name: "Restaurants", icon: "fork.knife"),
            Quick(id: "fuel", name: "Fuel", icon: "fuelpump.fill"), Quick(id: "coffee", name: "Coffee", icon: "cup.and.saucer.fill"),
        ]
    }

    var signedIn = false
    var canEdit = false
    var year = ""
    /// Nothing until the app has opened once.
    var homes: [HomePlace]?
    var places: [HomePlace] { homes.flatMap { $0.isEmpty ? nil : $0 } ?? HomePlace.first }
    var money: Money?
    var daily: Daily?
    var quick: [Quick]?
    /// A change in the assistant waits for a yes until then. Never says which.
    var waitingUntil: Date?
    var zakat: Date?
    /// The one after it, for a widget still on screen once the first has passed.
    var zakatAfter: Date?

    static let group = Bundle.main.object(forInfoDictionaryKey: "AppGroup") as? String ?? ""
    static let defaults = UserDefaults(suiteName: group) ?? .standard
    private static var file: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?.appendingPathComponent("widgets.json")
    }

    static func read() -> Snapshot {
        guard let file, let data = try? Data(contentsOf: file) else { return Snapshot() }
        return (try? JSONDecoder().decode(Snapshot.self, from: data)) ?? Snapshot()
    }

    /// Encrypted until the phone is first unlocked after a restart, so a widget can
    /// still refresh while it is locked. iOS hides what the widgets draw while the
    /// phone is locked, because of the data protection in Widgets.entitlements.
    /// - Returns: whether anything changed.
    func write() -> Bool {
        guard let file = Self.file, Self.read() != self, let data = try? JSONEncoder().encode(self) else { return false }
        return (try? data.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])) != nil
    }
}

extension Color {
    static let brand = Color("Brand")
    /// Words on a solid brand button: white on the deep teal, dark on the light dark-mode mint.
    static let onBrand = Color("OnBrand")

    init(hex: String) {
        let value = UInt32(hex.dropFirst(), radix: 16) ?? 0x145C5F
        self.init(red: Double(value >> 16 & 0xFF) / 255, green: Double(value >> 8 & 0xFF) / 255, blue: Double(value & 0xFF) / 255)
    }
}
