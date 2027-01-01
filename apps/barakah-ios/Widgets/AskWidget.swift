import AppIntents
import SwiftUI
import WidgetKit

/// The assistant on the Home Screen. It starts things; the app shows them and Face ID confirms them.
struct AskWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ask", provider: AskTimes()) { AskView(moment: $0) }
            .configurationDisplayName("Ask Barakah")
            .description("Talk, ask aloud or type, and add a transaction in one tap.")
            .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular])
    }
}

/// Drawn again when a waiting change runs out, and when the month of Daily's figures is over.
private struct AskTimes: TimelineProvider {
    func placeholder(in context: Context) -> Moment { Moment(date: .now, snapshot: .sample) }
    func getSnapshot(in context: Context, completion: @escaping (Moment) -> Void) {
        completion(Moment(date: .now, snapshot: context.isPreview ? .sample : .read()))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Moment>) -> Void) {
        let snapshot = Snapshot.read()
        let ends = [snapshot.waitingUntil, snapshot.daily?.until].compactMap { $0 }.filter { $0 > .now }.sorted().map { Moment(date: $0, snapshot: snapshot) }
        completion(Timeline(entries: [Moment(date: .now, snapshot: snapshot)] + ends, policy: .never))
    }
}

private struct AskView: View {
    let moment: Moment
    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var mode
    private var snapshot: Snapshot { moment.snapshot }
    private var waiting: Bool { snapshot.waitingUntil.map { $0 > moment.date } ?? false }

    var body: some View {
        switch family {
        case .accessoryCircular:
            Button(intent: AskBarakahIntent(.call)) {
                ZStack {
                    AccessoryWidgetBackground()
                    Image(systemName: "waveform").font(.title2.weight(.semibold)).widgetAccentable()
                }
            }
            .buttonStyle(.plain).accessibilityLabel("Talk to Barakah")
            .containerBackground(.clear, for: .widget)
        case .systemSmall: small.colored()
        case .systemLarge: large.colored()
        default: medium.colored()
        }
    }

    private var small: some View {
        Button(intent: AskBarakahIntent(.call)) {
            VStack(alignment: .leading, spacing: 2) {
                heart(38)
                Spacer(minLength: 0)
                Text(waiting ? "Waiting for your OK" : "Talk to Barakah").font(.figure(20)).minimumScaleFactor(0.8).widgetAccentable()
                Text(waiting ? "Tap to look at it" : "Tap and speak").font(.caption).opacity(0.85)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            .overlay(alignment: .topTrailing) { Image(systemName: "waveform").font(.title3.weight(.semibold)).accessibilityHidden(true) }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
    }

    private var medium: some View {
        VStack(spacing: 10) {
            header
            HStack(spacing: 8) { ways }
            HStack(spacing: 8) { adding }
        }
    }

    private var large: some View {
        VStack(alignment: .leading, spacing: 12) {
            header
            HStack(spacing: 8) { ways }.frame(minHeight: 62, maxHeight: 96)
            if let daily = snapshot.daily {
                Link(destination: URL(string: "familyledger://daily")!) {
                    VStack(alignment: .leading, spacing: 4) {
                        let over = daily.isOver(moment.date)
                        HStack(alignment: .firstTextBaseline) {
                            Text(over ? "A new month in Daily" : daily.title).font(.subheadline)
                            Spacer(minLength: 6)
                            if over { Text("Open Barakah to update").font(.subheadline.weight(.semibold)).widgetAccentable() } else {
                                Text(daily.amount).font(.figure(26)).minimumScaleFactor(0.6).lineLimit(1).privacySensitive().widgetAccentable()
                            }
                        }
                        if !over, daily.used > 0 { ProgressView(value: daily.used).tint(.white).accessibilityHidden(true) }
                    }
                }
                .accessibilityElement(children: .combine)
            }
            Text("Add in Daily").font(.subheadline.weight(.semibold))
            let quick = snapshot.quick ?? []
            if snapshot.signedIn {
                let columns = Array(repeating: GridItem(.flexible(), spacing: 8), count: 2)
                LazyVGrid(columns: columns, spacing: 8) {
                    ForEach(quick.isEmpty ? Snapshot.Quick.first : quick) { item in
                        Link(destination: URL(string: "familyledger://daily/add/expense")!.appending(queryItems: [.init(name: "category", value: item.id)])) {
                            Label(item.name, systemImage: item.icon).font(.footnote.weight(.semibold)).lineLimit(1)
                                .frame(maxWidth: .infinity, minHeight: 44).background(.white.opacity(0.18), in: .capsule).privacySensitive()
                        }
                        .accessibilityLabel("Add \(item.name)")
                    }
                }
            }
            HStack(spacing: 8) { adding }.frame(height: 44)
        }
        .frame(maxHeight: .infinity, alignment: .top)
    }

    private var header: some View {
        HStack(spacing: 10) {
            heart(30)
            if waiting {
                Link(destination: URL(string: "familyledger://assistant")!) {
                    Label("A change waits for your OK", systemImage: Biometry.now.symbol).font(.subheadline.weight(.semibold)).foregroundStyle(Color(hex: "#FCD34D"))
                }
            } else {
                Text(snapshot.signedIn ? "Ask Barakah" : "Sign in to start").font(.figure(20)).widgetAccentable()
            }
            Spacer(minLength: 0)
        }
    }

    private var ways: some View {
        ForEach([AskWay.call, .hold, .type], id: \.self) { way in
            Button(intent: AskBarakahIntent(way)) {
                VStack(spacing: 3) {
                    Image(systemName: way.icon).font(.body.weight(.semibold))
                    Text(way.name).font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
                }
                // Dark on white in the widget's own colours. Where iOS draws one colour that pair would be a blank
                // block, so the first way is a stronger plate with the same clear words as the others.
                .foregroundStyle(way == .call && mode.own ? Color(hex: "#0C3D42") : .white)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(way == .call ? AnyShapeStyle(.white.opacity(mode.own ? 1 : 0.34)) : AnyShapeStyle(.white.opacity(0.18)), in: .rect(cornerRadius: 16, style: .continuous))
            }
            .buttonStyle(.plain)
        }
    }

    private var adding: some View {
        ForEach([("Expense", "minus"), ("Income", "plus")], id: \.0) { name, icon in
            Link(destination: URL(string: "familyledger://daily/add/\(name.lowercased())")!) {
                Label(name, systemImage: icon).font(.footnote.weight(.semibold))
                    .frame(maxWidth: .infinity, maxHeight: .infinity).background(.white.opacity(0.18), in: .capsule)
            }
            .accessibilityLabel("Add \(name.lowercased()) in Daily")
        }
    }

    private func heart(_ size: CGFloat) -> some View { Heart(size: size) }
}

private extension View {
    func colored() -> some View {
        foregroundStyle(.white)
            .containerBackground(for: .widget) { LinearGradient(colors: [Color(hex: "#1B6E70"), Color(hex: "#0C3D42")], startPoint: .top, endPoint: .bottom) }
    }
}

/// For Control Center, the Lock Screen's corner and the Action button.
@available(iOS 18, *)
struct AskControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "ask-control") {
            ControlWidgetButton(action: AskBarakahIntent(.call)) { Label("Talk to Barakah", systemImage: "waveform") }
        }
        .displayName("Talk to Barakah")
        .description("Opens the assistant, already listening.")
    }
}
