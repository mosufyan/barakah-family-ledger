import ActivityKit
import SwiftUI
import WidgetKit

/// A live talk that goes on while another app is open.
struct TalkIsland: Widget {
    private static let deep = Color(hex: "#0B2B2F")
    private static let mint = Color(hex: "#6BD3C5")

    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TalkActivity.self) { context in
            HStack(spacing: 14) {
                heart.frame(width: 44, height: 44)
                VStack(alignment: .leading, spacing: 2) {
                    Text(context.state.stage.words).font(.headline)
                    clock(context.attributes.began).font(.subheadline).foregroundStyle(.white.opacity(0.75))
                }
                Spacer(minLength: 8)
                if context.state.stage == .waiting {
                    Button(intent: CancelCardIntent()) { round("xmark", .white.opacity(0.16), .white) }.buttonStyle(.plain).accessibilityLabel("Cancel the change")
                    Link(destination: Self.confirm) { round(Biometry.now.symbol, Self.tone(context.state.risk), Self.ink(context.state.risk)) }.accessibilityLabel("Open Barakah to confirm")
                } else {
                    mute(context.state.muted)
                    end
                }
            }
            .foregroundStyle(.white)
            .padding(16)
            .activityBackgroundTint(Self.deep)
            .activitySystemActionForegroundColor(.white)
            .widgetURL(Self.link)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { heart.frame(width: 44, height: 44).padding(.leading, 4) }
                DynamicIslandExpandedRegion(.center) {
                    VStack(spacing: 2) {
                        Text(context.state.stage.words).font(.headline).lineLimit(1).minimumScaleFactor(0.8)
                        clock(context.attributes.began).font(.subheadline).foregroundStyle(.secondary)
                    }
                }
                DynamicIslandExpandedRegion(.trailing) { mark(context.state.stage, context.state.risk).font(.title2).frame(width: 44, height: 44).padding(.trailing, 4) }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack(spacing: 12) {
                        if context.state.stage == .waiting {
                            Button(intent: CancelCardIntent()) {
                                Text("Cancel").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 36)
                            }
                            .tint(.white)
                            // Face ID can only be asked for by an open app, so this opens the card; Confirm there saves it.
                            Link(destination: Self.confirm) {
                                Label(context.state.verb.isEmpty ? "Confirm" : context.state.verb, systemImage: Biometry.now.symbol).fontWeight(.semibold)
                                    .foregroundStyle(Self.ink(context.state.risk)).frame(maxWidth: .infinity, minHeight: 50).background(Self.tone(context.state.risk), in: .capsule)
                            }
                            .accessibilityLabel("Open Barakah to confirm")
                        } else {
                            mute(context.state.muted, wide: true).tint(Self.mint)
                            Button(intent: EndTalkIntent()) {
                                Label("End", systemImage: "xmark").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 36)
                            }
                            .tint(Color(hex: "#FF8E75"))
                        }
                    }
                    .buttonStyle(.bordered).buttonBorderShape(.capsule).padding(.top, 6)
                }
            } compactLeading: {
                heart.frame(width: 24, height: 24)
            } compactTrailing: {
                mark(context.state.stage, context.state.risk).frame(width: 26)
            } minimal: {
                mark(context.state.stage, context.state.risk)
            }
            .widgetURL(Self.link)
            .keylineTint(context.state.stage == .waiting ? Self.tone(context.state.risk) : Self.mint)
        }
    }

    /// Green for a small change, amber for one to check, red for one that is hard to undo: as the card in the app.
    static func tone(_ risk: String) -> Color { risk == "low" ? Color(hex: "#6EE7B7") : risk == "high" ? Color(hex: "#FF9A93") : Color(hex: "#FCD34D") }
    static func ink(_ risk: String) -> Color { risk == "low" ? Color(hex: "#062B1D") : risk == "high" ? Color(hex: "#3A0A06") : Color(hex: "#2A1D00") }
    static func sign(_ risk: String) -> String { risk == "low" ? "checkmark.shield.fill" : risk == "high" ? "exclamationmark.octagon.fill" : "exclamationmark.triangle.fill" }
    private static let confirm = URL(string: "familyledger://confirm")!
    private static let link = URL(string: "familyledger://assistant")

    private var heart: some View { Image("BarakahHeart").resizable().scaledToFit().accessibilityLabel("Barakah") }

    private func clock(_ began: Date) -> some View {
        Text(began, style: .timer).monospacedDigit().multilineTextAlignment(.center).accessibilityLabel("Talking for")
    }

    private func mark(_ stage: TalkActivity.Stage, _ risk: String) -> some View {
        Image(systemName: stage == .waiting ? Self.sign(risk) : stage.icon)
            .symbolEffect(.variableColor.iterative, isActive: stage == .speaking || stage == .listening)
            .foregroundStyle(stage == .waiting ? Self.tone(risk) : stage == .muted ? .white.opacity(0.7) : Self.mint)
            .accessibilityLabel(stage == .waiting ? "\(stage.words), \(risk.isEmpty ? "medium" : risk) risk" : stage.words)
    }

    private func mute(_ muted: Bool, wide: Bool = false) -> some View {
        Button(intent: MuteTalkIntent()) {
            if wide {
                Label(muted ? "Unmute" : "Mute", systemImage: muted ? "mic.fill" : "mic.slash.fill").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 36)
            } else {
                round(muted ? "mic.fill" : "mic.slash.fill", .white.opacity(0.16), .white)
            }
        }
        .buttonStyle(.plain, unless: wide)
        .accessibilityLabel(muted ? "Unmute" : "Mute")
    }

    private var end: some View {
        Button(intent: EndTalkIntent()) { round("xmark", Color(hex: "#FF8E75"), Color(hex: "#2A0B05")) }
            .buttonStyle(.plain).accessibilityLabel("End the talk")
    }

    private func round(_ icon: String, _ fill: Color, _ ink: Color) -> some View {
        Image(systemName: icon).fontWeight(.semibold).foregroundStyle(ink).frame(width: 44, height: 44).background(fill, in: .circle)
    }
}

private extension View {
    /// The wide buttons take the island's own style from around them.
    @ViewBuilder func buttonStyle(_ style: PlainButtonStyle, unless wide: Bool) -> some View {
        if wide { self } else { buttonStyle(style) }
    }
}
