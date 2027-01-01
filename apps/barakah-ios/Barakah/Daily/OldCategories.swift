import Foundation

extension DailyBook {
    /// A category Family once had of its own, as the shared core places it in this Daily. Family keeps its copy.
    /// Checked on the Mac: scripts/test-daily.sh
    struct OldCategory: Decodable, Equatable {
        let id, name, group, icon: String
        /// How many of Family's lines have it.
        let used: Int

        /// Hidden on this device, by one person.
        static func hidden(_ member: String) -> String { "barakah-old-categories-hidden:\(member)" }
    }

    /// Adds them to this book. Running it again, or on a book another device already added them to, adds nothing twice.
    mutating func bring(_ list: [OldCategory]) throws {
        func plain(_ name: String) -> String { name.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() }
        let fresh = list.filter { one in
            !categories.contains { $0.id == one.id || plain($0.name) == plain(one.name) } && groups.contains { $0.id == one.group }
        }
        guard categories.count + fresh.count <= 500 else { throw DailyProblem("Daily can keep 500 categories.") }
        for one in fresh { put(Category(id: one.id, name: one.name, group: one.group, icon: one.icon)) }
    }
}
