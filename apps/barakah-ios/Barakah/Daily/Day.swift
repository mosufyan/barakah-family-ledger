import Foundation

/// A calendar day with no clock or time zone, so an entry never moves to the
/// day before or after when the phone travels.
struct Day: Hashable, Comparable, Codable, CustomStringConvertible {
    let year: Int, month: Int, day: Int

    static let calendar: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "GMT")!
        return calendar
    }()

    init(_ year: Int, _ month: Int, _ day: Int) {
        self.year = year
        self.month = month
        self.day = day
    }

    /// The day it is for the person holding the phone.
    init(_ date: Date, in zone: TimeZone = .current) {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = zone
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        self.init(parts.year!, parts.month!, parts.day!)
    }

    init?(_ text: some StringProtocol) {
        let parts = text.split(separator: "-", omittingEmptySubsequences: false).map { Int($0) }
        guard parts.count == 3, let year = parts[0], let month = parts[1], let day = parts[2] else { return nil }
        self.init(valid: year, month, day)
    }

    /// Nothing, for a day such as February 30.
    init?(valid year: Int, _ month: Int, _ day: Int) {
        guard (1900...2200).contains(year), (1...12).contains(month), day >= 1, day <= Day.length(year, month) else { return nil }
        self.init(year, month, day)
    }

    static var today: Day { Day(Date()) }

    static func length(_ year: Int, _ month: Int) -> Int {
        switch month {
        case 2: return year % 4 == 0 && (year % 100 != 0 || year % 400 == 0) ? 29 : 28
        case 4, 6, 9, 11: return 30
        default: return 31
        }
    }

    /// Midnight GMT, for counting and for words. Always shown with `Day.calendar`.
    var date: Date { Day.calendar.date(from: DateComponents(year: year, month: month, day: day))! }
    /// Midnight on this phone, for its date picker and its reminders.
    var local: Date { Calendar(identifier: .gregorian).date(from: DateComponents(year: year, month: month, day: day))! }

    /// 1 is Sunday.
    var weekday: Int { Day.calendar.component(.weekday, from: date) }

    func adding(days: Int) -> Day { Day(Day.calendar.date(byAdding: .day, value: days, to: date)!, in: Day.calendar.timeZone) }

    /// The same day of a later month, or its last day when that month is shorter.
    /// - Parameter wanted: the day to aim for, so a bill on the 31st goes back to the 31st after February.
    func adding(months: Int, wanted: Int? = nil) -> Day {
        let count = year * 12 + month - 1 + months
        let (y, m) = (count / 12, count % 12 + 1)
        return Day(y, m, min(wanted ?? day, Day.length(y, m)))
    }

    func days(to other: Day) -> Int { Int((other.date.timeIntervalSince(date) / 86_400).rounded()) }

    var description: String { String(format: "%04d-%02d-%02d", year, month, day) }
    static func < (a: Day, b: Day) -> Bool { (a.year, a.month, a.day) < (b.year, b.month, b.day) }

    init(from decoder: Decoder) throws {
        let text = try decoder.singleValueContainer().decode(String.self)
        guard let day = Day(text) else { throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "Not a day")) }
        self = day
    }

    func encode(to encoder: Encoder) throws {
        var box = encoder.singleValueContainer()
        try box.encode(description)
    }

    /// The newest of these years that has begun. On 1 January the new one is often not there yet.
    func newest(of years: [String]) -> String? { years.compactMap(Int.init).filter { $0 <= year }.max().map(String.init) }
}

/// A run of days, both ends included.
struct Period: Hashable {
    let start: Day, end: Day

    var length: Int { start.days(to: end) + 1 }
    func contains(_ day: Day) -> Bool { day >= start && day <= end }
    /// Midnight on this phone after its last day.
    var over: Date { end.adding(days: 1).local }

    /// The budget month that holds a day, when months begin on `startDay`.
    static func month(holding day: Day, startDay: Int) -> Period {
        let first = Day(day.year, day.month, min(startDay, Day.length(day.year, day.month)))
        let start = day >= first ? first : first.adding(months: -1, wanted: startDay)
        return Period(start: start, end: start.adding(months: 1, wanted: startDay).adding(days: -1))
    }

    func moved(_ months: Int) -> Period {
        let first = start.adding(months: months)
        return Period(start: first, end: first.adding(months: 1).adding(days: -1))
    }

    /// The last whole week before a day.
    static func lastWeek(before day: Day, firstWeekday: Int) -> Period {
        let back = (day.weekday - firstWeekday + 7) % 7
        let start = day.adding(days: -back - 7)
        return Period(start: start, end: start.adding(days: 6))
    }
}

/// How often a bill or a salary comes round.
enum Repeats: String, Codable, CaseIterable, Identifiable {
    case day, workday, week, week2, week3, week4, month, month2, month3, month4, monthStart, monthEnd, halfYear, year

    var id: Self { self }
    var name: String {
        switch self {
        case .day: "Every day"
        case .workday: "Every work day"
        case .week: "Every week"
        case .week2: "Every second week"
        case .week3: "Every third week"
        case .week4: "Every fourth week"
        case .month: "Every month"
        case .month2: "Every second month"
        case .month3: "Every third month"
        case .month4: "Every fourth month"
        case .monthStart: "First day of the month"
        case .monthEnd: "Last day of the month"
        case .halfYear: "Every half year"
        case .year: "Every year"
        }
    }

    private var weeks: Int? { [.week: 1, .week2: 2, .week3: 3, .week4: 4][self] }
    private var months: Int? { [.month: 1, .month2: 2, .month3: 3, .month4: 4, .halfYear: 6, .year: 12][self] }

    /// The first time it happens, on or after the chosen day.
    func first(from day: Day) -> Day {
        switch self {
        case .workday: return (2...6).contains(day.weekday) ? day : next(after: day, start: day)
        case .monthStart: return day.day == 1 ? day : next(after: day, start: day)
        case .monthEnd: return Day(day.year, day.month, Day.length(day.year, day.month))
        default: return day
        }
    }

    /// - Parameter start: the first one, whose day of the month every later one keeps.
    func next(after day: Day, start: Day) -> Day {
        if let weeks { return day.adding(days: weeks * 7) }
        if let months { return day.adding(months: months, wanted: start.day) }
        switch self {
        case .workday:
            var next = day.adding(days: 1)
            while !(2...6).contains(next.weekday) { next = next.adding(days: 1) }
            return next
        case .monthStart: return Day(day.year, day.month, 1).adding(months: 1)
        case .monthEnd:
            let last = Day(day.year, day.month, Day.length(day.year, day.month))
            return day < last ? last : day.adding(months: 1, wanted: 31)
        default: return day.adding(days: 1)
        }
    }
}
