import AppIntents
import SwiftUI
import WidgetKit

@main
struct LedgerWidgets: WidgetBundle {
    var body: some Widget {
        AskWidget()
        TwoHomesWidget()
        ThisYearWidget()
        AddWidget()
        DailyWidget()
        WalletsWidget()
        ZakatWidget()
        TalkIsland()
        if #available(iOS 18, *) {
            AskControl()
            AddControl()
        }
    }
}

struct Moment: TimelineEntry {
    let date: Date
    let snapshot: Snapshot
}

/// One entry a minute keeps both clocks right without waking the app.
struct Minutes: TimelineProvider {
    var every = 60.0
    var count = 90

    func placeholder(in context: Context) -> Moment { Moment(date: .now, snapshot: .sample) }

    func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
        completion(Moment(date: .now, snapshot: context.isPreview ? .sample : .read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
        let snapshot = Snapshot.read()
        let start = Calendar.current.dateInterval(of: .minute, for: .now)?.start ?? .now
        let last = start.addingTimeInterval(Double(count) * every)
        // Daily's month can end while the app stays closed, so the widget is drawn again at that midnight.
        let over = snapshot.daily?.until.map { $0 > start ? [$0] : [] } ?? []
        let times = Set((0..<count).map { start.addingTimeInterval(Double($0) * every) } + over).sorted()
        completion(Timeline(entries: times.map { Moment(date: $0, snapshot: snapshot) }, policy: .after(last)))
    }
}

extension Snapshot {
    /// Made-up figures for the widget gallery.
    static let sample = Snapshot(
        signedIn: true, canEdit: true, year: "2026",
        money: .init(title: "Left in 2026", left: "$12,480.00", parts: [
            .init(id: "net", label: "Left", value: "$12,480.00", share: 0.25),
            .init(id: "expenses", label: "Spent", value: "$24,900.00", share: 0.5),
            .init(id: "invest", label: "Invested", value: "$12,450.00", share: 0.25),
        ], kept: [.init(title: "Kept in the USA", value: "$18,200.00"), .init(title: "Kept in India", value: "$6,730.00")]),
        daily: .init(title: "Left to spend", amount: "$1,240", detail: "$103 a day", used: 0.62, worth: "$48,300",
                     wallets: [.init(title: "Checking", value: "$6,420"), .init(title: "Savings", value: "$21,900"), .init(title: "Trip fund", value: "$2,840")]),
        quick: Snapshot.Quick.first,
        zakat: Calendar.current.date(byAdding: .day, value: 48, to: .now)
    )
}

extension Font {
    static func figure(_ size: CGFloat) -> Font { .system(size: size, weight: .medium, design: .serif) }
}

/// The logo. iOS's tinted and clear Home Screens would turn a picture into a flat block, so it keeps its own colours there.
struct Heart: View {
    let size: CGFloat
    var body: some View {
        picture.scaledToFit().frame(width: size, height: size).accessibilityHidden(true)
    }
    @ViewBuilder private var picture: some View {
        if #available(iOS 18, *) { Image("BarakahHeart").resizable().widgetAccentedRenderingMode(.fullColor) } else { Image("BarakahHeart").resizable() }
    }
}

extension WidgetRenderingMode {
    /// The widget's own colours. In the tinted, clear and Lock Screen styles iOS draws everything in one
    /// colour and keeps only how see-through it is, so nothing there may rely on a colour or a dark-on-light pair.
    var own: Bool { self == .fullColor }
}

// MARK: - Two homes

struct TwoHomesWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "homes", provider: Minutes()) { TwoHomesView(moment: $0) }
            .configurationDisplayName("Homes")
            .description("The time and sky in your first countries, right now.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline])
            .contentMarginsDisabled()
    }
}

private struct TwoHomesView: View {
    let moment: Moment
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode

    var body: some View {
        if !moment.snapshot.signedIn, moment.snapshot.homes == nil {
            // Nobody is signed in, so there are no homes to show: no country is assumed.
            signedOut
        } else {
            clocksBody
        }
    }

    @ViewBuilder private var signedOut: some View {
        switch family {
        case .accessoryInline: Text("Barakah: sign in to start").containerBackground(.clear, for: .widget)
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Text("Homes").font(.headline).widgetAccentable()
                Text("Sign in to see your homes")
            }
            .frame(maxWidth: .infinity, alignment: .leading).containerBackground(.clear, for: .widget)
        default:
            VStack(alignment: .leading, spacing: 4) {
                Heart(size: 40)
                Spacer(minLength: 0)
                Text("Your homes").font(.figure(20)).widgetAccentable()
                Text("Sign in to see the time in each.").font(.caption).opacity(0.85)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .padding(16)
            .foregroundStyle(.white)
            .widgetURL(URL(string: "familyledger://dashboard"))
            .containerBackground(for: .widget) { DeepTeal() }
        }
    }

    @ViewBuilder private var clocksBody: some View {
        let all = moment.snapshot.places.clocks
        let places = Array(all.prefix(family == .systemSmall || family == .accessoryInline ? 2 : 3))
        switch family {
        case .accessoryInline:
            Text(places.map { "\($0.name) \($0.sky(moment.date).clock)" }.joined(separator: ", ")).containerBackground(.clear, for: .widget)
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                ForEach(places) { line($0.name, $0.sky(moment.date)) }
            }
            .containerBackground(.clear, for: .widget)
        case .systemLarge:
            VStack(spacing: 0) {
                ZStack {
                    if mode.own { Skies(places: places, date: moment.date) }
                    clocks(places, padding: 18)
                }
                .frame(height: mode.own ? 104 : 76)
                details.padding(18).frame(maxHeight: .infinity)
            }
            .widgetURL(URL(string: "familyledger://dashboard"))
            .containerBackground(Color("Page"), for: .widget)
        default:
            let small = family == .systemSmall
            ZStack {
                clocks(places, padding: small ? 14 : 16)
                if !small, let money = moment.snapshot.money {
                    HStack(alignment: .firstTextBaseline) {
                        Text(money.title).font(.subheadline)
                        Spacer(minLength: 6)
                        Text(money.left).font(.figure(22)).minimumScaleFactor(0.6).lineLimit(1).privacySensitive().widgetAccentable()
                    }
                    .padding(.horizontal, 16).padding(.bottom, 12)
                    .frame(maxHeight: .infinity, alignment: .bottom)
                }
            }
            .foregroundStyle(.white)
            .widgetURL(URL(string: "familyledger://dashboard"))
            .containerBackground(for: .widget) {
                Skies(places: places, date: moment.date)
                    .overlay { if !small, moment.snapshot.money != nil { LinearGradient(colors: [.clear, .black.opacity(0.5)], startPoint: .center, endPoint: .bottom) } }
            }
        }
    }

    private func line(_ name: String, _ sky: Sky) -> some View {
        HStack {
            Image(systemName: sky.isDay ? "sun.max.fill" : "moon.stars.fill").frame(width: 20)
            Text(name).font(.headline).widgetAccentable()
            Spacer(minLength: 4)
            Text(sky.clock).monospacedDigit().contentTransition(.identity)
        }
        .accessibilityElement(children: .combine)
    }

    private func clocks(_ places: [HomePlace], padding: CGFloat) -> some View {
        HStack(alignment: .top) {
            ForEach(Array(places.enumerated()), id: \.element.id) { at, place in
                if at > 0 { Spacer(minLength: 4) }
                clock(place.name, place.sky(moment.date), at == 0 ? .leading : at == places.count - 1 ? .trailing : .center)
            }
            if places.count == 1 { Spacer(minLength: 0) }
        }
        .foregroundStyle(.white)
        .padding(padding)
        .frame(maxHeight: .infinity, alignment: .top)
    }

    private func clock(_ name: String, _ sky: Sky, _ side: HorizontalAlignment) -> some View {
        let small = family == .systemSmall
        return VStack(alignment: side, spacing: 0) {
            // Without the sky behind them, a small sun or moon still says day or night.
            if !mode.own { Image(systemName: sky.isDay ? "sun.max.fill" : "moon.stars.fill").font(.caption).padding(.bottom, 2).accessibilityHidden(true) }
            Text(name).font(.system(small ? .subheadline : .headline, design: .serif).weight(.semibold)).widgetAccentable()
            Text(sky.clock).font(small ? .caption2 : .subheadline).monospacedDigit().minimumScaleFactor(0.8).contentTransition(.identity)
        }
        .lineLimit(1)
        // A shadow would turn into a pale smudge where iOS draws everything in one colour.
        .shadow(color: .black.opacity(mode.own ? 0.4 : 0), radius: 3)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var details: some View {
        if let money = moment.snapshot.money {
            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 0) {
                    Text(money.title).font(.subheadline).foregroundStyle(.secondary)
                    Text(money.left).font(.figure(34)).minimumScaleFactor(0.6).lineLimit(1).privacySensitive().widgetAccentable()
                }
                MoneyRing(parts: money.parts).frame(maxHeight: .infinity).privacySensitive()
                HStack {
                    let list = Array((money.kept ?? []).prefix(3))
                    ForEach(list) { one in
                        if one.id != list.first?.id { Spacer() }
                        kept(one.title, one.value)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Hint(snapshot: moment.snapshot)
        }
    }

    private func kept(_ title: String, _ value: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline).monospacedDigit().privacySensitive()
        }
        .accessibilityElement(children: .combine)
    }
}

private struct Hint: View {
    let snapshot: Snapshot

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Heart(size: 44)
            Text(snapshot.signedIn ? "Amounts are hidden" : "Sign in to start").font(.headline).widgetAccentable()
            Text(snapshot.signedIn ? "In the app, tap your profile button to turn them on." : "Open Barakah.")
                .font(.caption).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
    }
}

// MARK: - This year

struct ThisYearWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "year", provider: Minutes(every: 3600, count: 1)) { moment in
            ThisYearView(snapshot: moment.snapshot)
                .widgetURL(URL(string: "familyledger://dashboard"))
        }
        .configurationDisplayName("Family this year")
        .description("What the family has left this year, and where the money went.")
        .supportedFamilies([.systemSmall, .systemMedium])
        .contentMarginsDisabled()
    }
}

private struct ThisYearView: View {
    let snapshot: Snapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        if let money = snapshot.money {
            let wide = family == .systemMedium
            let layout = wide ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(alignment: .leading, spacing: 6))
            layout {
                VStack(alignment: .leading, spacing: 2) {
                    Text(money.title).font(.subheadline).opacity(0.85)
                    Text(money.left).font(.figure(wide ? 32 : 26)).minimumScaleFactor(0.5).lineLimit(1).privacySensitive().widgetAccentable()
                }
                .padding(.leading, 16).padding(.trailing, wide ? 4 : 16).padding(.top, wide ? 0 : 14)
                // The ring and its names get the larger half.
                .frame(maxWidth: wide ? 150 : .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
                // Wide enough for the names: the ring never speaks by colour alone there.
                MoneyRing(parts: money.parts, labels: wide)
                    .padding(.vertical, wide ? 16 : 0).padding(.trailing, wide ? 14 : 0).padding(.leading, wide ? 4 : 0).padding(.bottom, wide ? 0 : 14)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .privacySensitive()
            }
            .foregroundStyle(.white)
            .containerBackground(for: .widget) { DeepTeal() }
        } else {
            Hint(snapshot: snapshot).padding(16).containerBackground(Color("Page"), for: .widget)
        }
    }
}

// MARK: - Daily

struct DailyWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "daily", provider: Minutes(every: 3600, count: 1)) { DailyWidgetView(snapshot: $0.snapshot, date: $0.date) }
            .configurationDisplayName("Daily")
            .description("What is left to spend, and buttons to add a transaction.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

private struct DailyWidgetView: View {
    let snapshot: Snapshot
    let date: Date
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let small = family == .systemSmall
        HStack(spacing: 16) {
            VStack(alignment: .leading, spacing: 4) {
                Label("Daily", systemImage: "wallet.pass.fill").font(.subheadline.weight(.semibold))
                Spacer(minLength: 0)
                if let daily = snapshot.daily, daily.isOver(date) {
                    Text("A new month").font(.caption).opacity(0.85)
                    Text("Open Barakah to update").font(.figure(20)).minimumScaleFactor(0.8).widgetAccentable()
                } else if let daily = snapshot.daily {
                    Text(daily.title).font(.caption).opacity(0.85)
                    Text(daily.amount).font(.figure(small ? 26 : 32)).minimumScaleFactor(0.5).lineLimit(1).privacySensitive().widgetAccentable()
                    if daily.used > 0 { ProgressView(value: daily.used).tint(.white).accessibilityHidden(true) }
                    Text(daily.detail).font(.caption).opacity(0.85).privacySensitive()
                } else {
                    Text(snapshot.signedIn ? "Add what you spend" : "Sign in to start").font(.figure(20)).widgetAccentable()
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if !small {
                VStack(spacing: 8) { add("Expense", "minus"); add("Income", "plus"); add("Transfer", "arrow.left.arrow.right") }.frame(width: 126)
            }
        }
        .foregroundStyle(.white)
        // A small widget is one button.
        .widgetURL(URL(string: small ? "familyledger://daily/add/expense" : "familyledger://daily"))
        .containerBackground(for: .widget) { LinearGradient(colors: [Color(hex: "#1B6E70"), Color(hex: "#0C3D42")], startPoint: .top, endPoint: .bottom) }
    }

    private func add(_ name: String, _ icon: String) -> some View {
        Link(destination: URL(string: "familyledger://daily/add/\(name.lowercased())")!) {
            Label(name, systemImage: icon).font(.footnote.weight(.semibold)).frame(maxWidth: .infinity, maxHeight: .infinity).background(.white.opacity(0.18), in: .capsule)
        }
        .accessibilityLabel("Add \(name.lowercased()) in Daily")
    }
}

// MARK: - Wallets

/// Net worth from Daily, and the first wallets that count toward it. Only when the person chose to show amounts.
struct WalletsWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "wallets", provider: Minutes(every: 3600, count: 1)) { WalletsWidgetView(snapshot: $0.snapshot) }
            .configurationDisplayName("Wallets")
            .description("Your net worth, and what is in your first wallets.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

private struct WalletsWidgetView: View {
    let snapshot: Snapshot
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let daily = snapshot.daily
        SwiftUI.Group {
            do {
                HStack(alignment: .top, spacing: 16) {
                    VStack(alignment: .leading, spacing: 4) {
                        Label("Wallets", systemImage: "creditcard.fill").font(.subheadline.weight(.semibold))
                        Spacer(minLength: 0)
                        if let worth = daily?.worth {
                            Text("Net worth").font(.caption).opacity(0.85)
                            Text(worth).font(.figure(family == .systemSmall ? 26 : 30)).minimumScaleFactor(0.5).lineLimit(1).privacySensitive().widgetAccentable()
                        } else {
                            Text(snapshot.signedIn ? "Turn on amounts in Barakah to see them here" : "Sign in to start").font(.footnote)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    if family == .systemMedium, let wallets = daily?.wallets, !wallets.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            ForEach(wallets) { one in
                                VStack(alignment: .leading, spacing: 0) {
                                    Text(one.title).font(.caption).opacity(0.85).lineLimit(1).privacySensitive()
                                    Text(one.value).font(.subheadline.weight(.semibold)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.6).privacySensitive()
                                }
                            }
                        }
                        .frame(width: 130, alignment: .leading)
                    }
                }
                .foregroundStyle(.white)
            }
        }
        .widgetURL(URL(string: "familyledger://daily/wallets"))
        .containerBackground(for: .widget) { LinearGradient(colors: [Color(hex: "#2C5E86"), Color(hex: "#123049")], startPoint: .top, endPoint: .bottom) }
    }
}

// MARK: - Add

/// Adds to Daily. The medium size has expense, income and transfer for each country. The small
/// ones hold one type, chosen by holding the widget and tapping Edit Widget.
struct AddChoice: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Add to Daily"
    @Parameter(title: "Type", default: .expense) var type: EntryType
    @Parameter(title: "Country") var country: Country?

    /// Only the Lock Screen button is for one country; the others have up to three.
    static var parameterSummary: some ParameterSummary {
        When(widgetFamily: .equalTo, .accessoryCircular) {
            Summary("Add \(\.$type) for \(\.$country)")
        } otherwise: {
            Summary("Add \(\.$type)")
        }
    }
}

struct AddMoment: TimelineEntry {
    let date: Date
    var type = EntryType.expense
    var country: HomePlace?
    var places = HomePlace.first
    /// Nobody is signed in, so no country is named: the widget only opens the app.
    var signedOut = false
}

struct AddTimes: AppIntentTimelineProvider {
    private func moment(_ choice: AddChoice, _ date: Date) -> AddMoment {
        let snapshot = Snapshot.read()
        let signedOut = !snapshot.signedIn && snapshot.homes == nil
        return AddMoment(date: date, type: choice.type, country: signedOut ? nil : choice.country?.place, places: snapshot.places, signedOut: signedOut)
    }
    func placeholder(in context: Context) -> AddMoment { AddMoment(date: .now) }
    func snapshot(for choice: AddChoice, in context: Context) async -> AddMoment { moment(choice, .now) }
    func timeline(for choice: AddChoice, in context: Context) async -> Timeline<AddMoment> {
        Timeline(entries: (0..<48).map { moment(choice, .now.addingTimeInterval(Double($0) * 900)) }, policy: .atEnd)
    }
}

struct AddWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "add", intent: AddChoice.self, provider: AddTimes()) { AddView(moment: $0) }
            .configurationDisplayName("Add to Daily")
            .description("Add an expense, income or transfer to Daily, for your first countries.")
            .supportedFamilies([.systemSmall, .systemMedium, .accessoryCircular])
            .contentMarginsDisabled()
    }
}

private struct AddView: View {
    let moment: AddMoment
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode

    var body: some View {
        let one = moment.country ?? moment.places[0]
        if moment.signedOut {
            signedOut
        } else if family == .accessoryCircular {
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 1) {
                    Image(systemName: moment.type.icon).font(.title3.weight(.semibold)).frame(height: 20).widgetAccentable()
                    Text(one.name).font(.caption2.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
                }
                .padding(.horizontal, 6)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Add \(moment.type.one) to Daily, \(one.name)")
            .widgetURL(URL(string: "familyledger://add/\(one.id)/\(moment.type.rawValue)"))
            .containerBackground(.clear, for: .widget)
        } else {
            VStack(spacing: 0) {
                ForEach(moment.places.prefix(3)) { home(Country(place: $0), $0.sky(moment.date)) }
            }
            .foregroundStyle(.white)
            .containerBackground(Color("LaunchBackground"), for: .widget)
        }
    }

    /// The same for every size: it says what the widget is for and opens the app, with no country in it.
    @ViewBuilder private var signedOut: some View {
        if family == .accessoryCircular {
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 1) {
                    Image(systemName: "plus").font(.title3.weight(.semibold)).frame(height: 20).widgetAccentable()
                    Text("Daily").font(.caption2.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.7)
                }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel("Add to Daily. Sign in to Barakah first.")
            .widgetURL(URL(string: "familyledger://daily"))
            .containerBackground(.clear, for: .widget)
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Heart(size: 40)
                Spacer(minLength: 0)
                Text("Add to Daily").font(.figure(20)).widgetAccentable()
                Text("Sign in to Barakah to start.").font(.caption).opacity(0.85)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .padding(16)
            .foregroundStyle(.white)
            .widgetURL(URL(string: "familyledger://daily"))
            .containerBackground(Color("LaunchBackground"), for: .widget)
        }
    }

    private func home(_ country: Country, _ sky: Sky) -> some View {
        ZStack {
            if mode.own {
                SkyView(sky: sky)
                // Keeps the words readable over a bright horizon.
                Color.black.opacity(0.22)
            }
            if family == .systemSmall {
                Button(intent: AddEntryIntent(country, moment.type)) {
                    HStack {
                        VStack(alignment: .leading, spacing: 0) {
                            Text(country.name).font(.system(.headline, design: .serif)).widgetAccentable()
                            Text("Daily \(moment.type.name.lowercased())").font(.subheadline)
                        }
                        Spacer(minLength: 4)
                        symbol("plus")
                    }
                    .padding(.horizontal, 16)
                    .frame(maxHeight: .infinity)
                    .contentShape(.rect)
                }
                .accessibilityLabel("Add \(moment.type.one) to Daily, \(country.name)")
            } else {
                HStack(spacing: 0) {
                    Text(country.name).font(.system(.headline, design: .serif)).lineLimit(2).minimumScaleFactor(0.7).frame(width: 56, alignment: .leading).widgetAccentable()
                    ForEach([EntryType.expense, .income, .transfer], id: \.self) { type in
                        Button(intent: AddEntryIntent(country, type)) {
                            VStack(spacing: 4) {
                                symbol(type.icon)
                                Text(type.name).font(.caption2.weight(.medium)).lineLimit(1).minimumScaleFactor(0.8)
                            }
                            .frame(maxWidth: .infinity, maxHeight: .infinity)
                            .contentShape(.rect)
                        }
                        .accessibilityLabel("Add \(type.one) to Daily, \(country.name)")
                    }
                }
                .padding(.leading, 16).padding(.trailing, 8)
            }
        }
        .buttonStyle(.plain)
    }

    private func symbol(_ name: String) -> some View {
        // Dark on cream in the widget's own colours; where iOS draws one colour, a clear sign on a faint disc.
        Image(systemName: name).font(.subheadline.weight(.semibold))
            .foregroundStyle(mode.own ? Color("LaunchBackground") : .white)
            .frame(width: 36, height: 36)
            .background(mode.own ? Color(red: 0.98, green: 0.90, blue: 0.75) : .white.opacity(0.2), in: .circle)
    }
}

@available(iOS 18, *)
struct ControlChoice: ControlConfigurationIntent {
    static let title: LocalizedStringResource = "Add to Daily"
    @Parameter(title: "Type", default: .expense) var type: EntryType
    @Parameter(title: "Country") var country: Country?
}

@available(iOS 18, *)
struct AddControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        AppIntentControlConfiguration(kind: "add-control", intent: ControlChoice.self) { choice in
            ControlWidgetButton(action: AddEntryIntent(choice.country, choice.type)) {
                Label("Daily \(choice.type.name.lowercased())\(choice.country.map { ", \($0.name)" } ?? "")", systemImage: choice.type.icon)
            }
        }
        .displayName("Add to Daily")
        .description("Opens Daily's form in Barakah.")
    }
}

// MARK: - Zakat

struct ZakatWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "zakat", provider: Minutes(every: 3600, count: 48)) { moment in
            ZakatView(moment: moment).widgetURL(URL(string: "familyledger://zakat"))
        }
        .configurationDisplayName("Zakat")
        .description("Days until your zakat date.")
        .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

private struct ZakatView: View {
    let moment: Moment
    @Environment(\.widgetFamily) private var family

    private var due: Date? {
        let today = Calendar.current.startOfDay(for: moment.date)
        return [moment.snapshot.zakat, moment.snapshot.zakatAfter].compactMap { $0 }.first { $0 >= today }
    }

    private var days: Int? {
        guard let date = due else { return nil }
        let calendar = Calendar.current
        return calendar.dateComponents([.day], from: calendar.startOfDay(for: moment.date), to: calendar.startOfDay(for: date)).day.map { max(0, $0) }
    }

    /// How far through the year, so the moon fills as the day comes closer.
    private var part: Double { 1 - min(1, Double(days ?? 355) / 355) }
    private func words(_ days: Int) -> String { days == 0 ? "Today" : days == 1 ? "1 day" : "\(days) days" }

    var body: some View {
        switch family {
        case .accessoryInline:
            Label(days.map { "Zakat: \(words($0))" } ?? "Set your zakat date", systemImage: "moon.stars")
                .containerBackground(.clear, for: .widget)
        case .accessoryCircular:
            Gauge(value: part) { Image(systemName: "moon.stars.fill") } currentValueLabel: { Text(days.map(String.init) ?? "–") }
                .gaugeStyle(.accessoryCircular)
                .accessibilityLabel(days.map { "Zakat in \(words($0))" } ?? "Zakat date not set")
                .containerBackground(.clear, for: .widget)
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                Label("Zakat", systemImage: "moon.stars.fill").font(.headline).widgetAccentable()
                if let days, let date = due {
                    Text(words(days))
                    Text(date, format: .dateTime.month().day()).foregroundStyle(.secondary)
                } else {
                    Text("Set the date in the app").foregroundStyle(.secondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .containerBackground(.clear, for: .widget)
        default:
            VStack(alignment: .leading, spacing: 2) {
                Moon(part: part).frame(width: 46, height: 46).accessibilityHidden(true)
                Spacer(minLength: 0)
                Text("Zakat").font(.subheadline).opacity(0.85)
                if let days, let date = due {
                    Text(words(days)).font(.figure(30)).minimumScaleFactor(0.6).lineLimit(1).widgetAccentable()
                    Text(date, format: .dateTime.month(.wide).day()).font(.caption).opacity(0.85)
                } else {
                    Text("Set your date").font(.figure(20)).widgetAccentable()
                    Text("In the app, tap your profile button.").font(.caption).opacity(0.85)
                }
            }
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity, alignment: .leading)
            .containerBackground(for: .widget) {
                LinearGradient(colors: [Color(hex: "#061A2B"), Color(hex: "#3B3A68")], startPoint: .top, endPoint: .bottom)
            }
        }
    }
}

/// A moon lit from the right, fuller as the date comes closer.
private struct Moon: View {
    let part: Double

    var body: some View {
        Canvas { context, size in
            let radius = size.width / 2
            let full = Path(ellipseIn: CGRect(origin: .zero, size: size))
            context.fill(full, with: .color(.white.opacity(0.14)))
            let phase = max(0.08, part)
            let edge = radius * (1 - 2 * phase)
            let lit = Path { p in
                p.addArc(center: CGPoint(x: radius, y: radius), radius: radius, startAngle: .degrees(-90), endAngle: .degrees(90), clockwise: false)
                for step in stride(from: 90.0, through: -90, by: -5) {
                    let angle = step * .pi / 180
                    p.addLine(to: CGPoint(x: radius + edge * cos(angle), y: radius + radius * sin(angle)))
                }
                p.closeSubpath()
            }
            context.fill(lit, with: .color(Color(red: 1, green: 0.94, blue: 0.80)))
        }
    }
}
