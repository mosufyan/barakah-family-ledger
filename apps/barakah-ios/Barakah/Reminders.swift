import Foundation
import UserNotifications

/// Reminders this phone schedules itself. They need no server and no paid account.
struct Reminders: Codable, Equatable {
    var daily = false
    var dailyMinute = 20 * 60
    var monthly = false
    var monthlyDay = 1
    var zakat = false
    var zakatDate = Date()
    var zakatIslamicYear = true
    /// When someone else in the household saves a change.
    var changes = false
    /// Daily: the first morning of the week, and the evening before a bill. Missing in choices saved earlier.
    var weekly: Bool?
    var bills: Bool?

    private static let key = "reminders"
    private static let morning = 9

    static func saved() -> Reminders {
        UserDefaults.standard.data(forKey: key).flatMap { try? JSONDecoder().decode(Reminders.self, from: $0) } ?? Reminders()
    }

    var anyOn: Bool { daily || monthly || zakat || changes || weekly == true || bills == true }

    /// Keeps the choices even when notifications are refused, so they start once allowed.
    /// - Returns: false when something is chosen that iOS will not let through.
    func apply() async -> Bool {
        let center = UNUserNotificationCenter.current()
        UserDefaults.standard.set(try? JSONEncoder().encode(self), forKey: Self.key)
        if anyOn {
            guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else { return false }
        }
        center.removePendingNotificationRequests(withIdentifiers: ["daily", "monthly", "weekly"] + (0..<5).map { "zakat-\($0)" })
        for request in requests() { try? await center.add(request) }
        return true
    }

    func requests(now: Date = Date()) -> [UNNotificationRequest] {
        var all: [UNNotificationRequest] = []
        func add(_ id: String, _ title: String, _ body: String, _ when: DateComponents, repeats: Bool) {
            let content = UNMutableNotificationContent()
            content.title = title
            content.body = body
            content.sound = .default
            content.categoryIdentifier = String(id.prefix { $0 != "-" })
            content.threadIdentifier = "reminders"
            all.append(.init(identifier: id, content: content, trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: repeats)))
        }
        if daily {
            add("daily", "Add today's transactions", "It only takes a minute.",
                DateComponents(hour: dailyMinute / 60, minute: dailyMinute % 60), repeats: true)
        }
        if weekly == true {
            add("weekly", "Your week in Daily", "See what you spent last week, and where.",
                DateComponents(hour: Self.morning, weekday: Calendar.current.firstWeekday), repeats: true)
        }
        if monthly {
            add("monthly", "Monthly review", "See how the household did last month.",
                DateComponents(day: monthlyDay, hour: Self.morning), repeats: true)
        }
        if zakat {
            for (index, date) in zakatDates(after: now).enumerated() {
                let when = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day, .hour], from: date)
                add("zakat-\(index)", "Zakat is due", "Review your assets and work out this year's zakat.", when, repeats: false)
            }
        }
        return all
    }

    /// The date to show. The due day itself counts until midnight, not just until its reminder.
    var nextZakat: Date? { upcomingZakat.first }
    var upcomingZakat: [Date] { zakatDates(after: Calendar.current.startOfDay(for: Date())) }

    /// The next five yearly dates. An Islamic year is about 11 days shorter.
    func zakatDates(after now: Date) -> [Date] {
        let calendar = Calendar(identifier: zakatIslamicYear ? .islamicUmmAlQura : .gregorian)
        let chosen = calendar.dateComponents([.month, .day], from: zakatDate)
        let thisYear = calendar.component(.year, from: now)
        return (0...6).compactMap { offset -> Date? in
            var day = DateComponents(year: thisYear + offset, month: chosen.month, day: 1)
            guard let month = calendar.date(from: day),
                  let length = calendar.range(of: .day, in: .month, for: month)?.count else { return nil }
            // A month can be a day shorter next year.
            day.day = min(chosen.day ?? 1, length)
            day.hour = Self.morning
            return calendar.date(from: day)
        }
        .filter { $0 > now }
        .prefix(5)
        .map { $0 }
    }
}
