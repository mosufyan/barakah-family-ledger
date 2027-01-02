import SwiftUI

/// What the server says about "Understand me better", for the signed-in person only. Nil until it is known, and for as
/// long as the website has no such setting: everything about it is then hidden.
@MainActor
final class SmartAnswers: ObservableObject {
    static let shared = SmartAnswers()
    @Published private(set) var choice: SmartChoice?
    /// Goes up when somebody signs out, so an answer still on its way is not shown to the next person.
    private var turn = 0

    /// - Returns: false when the server could not be reached.
    @discardableResult func load() async -> Bool {
        let now = turn
        do {
            let next = SmartChoice.read(try await Server.call("api/smart-answers"))
            if now == turn { choice = next }
            return true
        } catch let failure as Server.Failure {
            // An older website does not know the address.
            if now == turn, [404, 405].contains(failure.status) { choice = nil }
            return failure.status < 500
        } catch { return false }
    }

    func set(_ on: Bool) async throws {
        guard let asked = choice else { return }
        let now = turn, body = String(decoding: try SafeJSON.data(asked.asking(on)), as: UTF8.self)
        do {
            let next = SmartChoice.read(try await Server.call("api/smart-answers", method: "PUT", json: body))
            if now == turn { choice = next }
        } catch let failure as Server.Failure where [403, 409].contains(failure.status) {
            // The notice changed, or the household lost it: show how things are now, with the reason.
            await load()
            throw failure
        }
    }

    func forget() { turn += 1; choice = nil }

    // The offer in the assistant is answered once on this phone, for each version of the notice.
    private func key(_ member: String) -> String { "understandOffer-\(member)" }
    func offers(to member: String?) -> Bool {
        // One offer at a time: the page's own demo is offered first (GuidesView).
        guard let member, let choice, (UserDefaults.standard.stringArray(forKey: "guidesSeen-\(member)") ?? []).contains("assistant") else { return false }
        return choice.offered(answered: UserDefaults.standard.string(forKey: key(member)))
    }
    func answered(_ member: String?) {
        guard let member, let choice else { return }
        UserDefaults.standard.set(choice.notice.version, forKey: key(member))
        objectWillChange.send()
    }
}

/// The notice, then the switch. The words are the website's.
struct SmartAnswersView: View {
    @ObservedObject private var mine = SmartAnswers.shared
    @StateObject private var run = Runner()
    @State private var asked = false
    @State private var failed = false
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        Form {
            if let choice = mine.choice {
                Group {
                    if choice.askAgain, choice.available {
                        Section { row("arrow.triangle.2.circlepath", "#DDA033", "This notice has changed", "It changed since you turned this on, so it is off again. Read it, then choose.") }
                    }
                    // Where there is no switch, that is said first. Otherwise the notice comes before it.
                    if !choice.available {
                        Section {
                            row("lock.fill", "#A97418", "Your household does not have this", "The Barakah admin decides that. " + (choice.on ? "You turned it on before, so it works again if they bring it back." : "The assistant works without it."))
                            if choice.on { Button("Turn it off") { set(false) } }
                        }
                    }
                    Section {
                        Text(choice.notice.about)
                        ForEach(choice.notice.parts) { row(Demo.symbol($0.icon), $0.color, $0.title, choice.words(of: $0)) }
                    }
                    if choice.available {
                        Section {
                            Toggle(isOn: Binding(get: { choice.on }, set: { set($0) })) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(choice.notice.title).fontWeight(.semibold)
                                    Text(choice.state).font(.footnote).foregroundStyle(Color.soft)
                                }
                            }
                            .accessibilityLabel(choice.notice.title).accessibilityHint(choice.state)
                        }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .overlay {
            if mine.choice == nil {
                if failed { Unreachable { await load() } } else if asked {
                    EmptyState("Not available yet", systemImage: "sparkles", description: Text("Barakah's website does not have this yet. Try again later."))
                } else { ProgressView() }
            }
        }
        // The switch is the last row: clear of the Ask bar.
        .contentMargins(.bottom, 76, for: .scrollContent)
        .page(Page.understand.look.title)
        .reports(run)
        .refreshable { await load() }
        .task { await load() }
    }

    private func load() async {
        failed = await !mine.load()
        asked = true
    }

    private func set(_ on: Bool) {
        run {
            try await mine.set(on)
            // The switch and the words beside it say so already, and a note at the bottom would cover them.
            return nil
        }
    }

    private func row(_ icon: String, _ color: String, _ title: String, _ words: String) -> some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        return layout {
            Badge(icon: icon, color: color, size: 36)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).fontWeight(.semibold)
                Text(words).font(.subheadline).foregroundStyle(Color.soft)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
    }
}

/// The small offer inside the assistant. It only opens the notice, and never stands in the way of a question.
struct UnderstandOffer: View {
    let open: () -> Void
    let dismiss: () -> Void
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(alignment: .top, spacing: 12))
        layout {
            Badge(icon: Page.understand.look.icon, color: Page.understand.look.color, size: 36)
            VStack(alignment: .leading, spacing: 10) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(Page.understand.look.title).font(.headline).accessibilityAddTraits(.isHeader)
                    Text("Optional: let an outside AI service read your questions, so Barakah understands them better. It's off now.").font(.subheadline)
                }
                Line(spacing: 10) {
                    Button(action: open) { Text("Turn on").frame(minHeight: 30) }.buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
                        .accessibilityHint("Opens the notice. Nothing is turned on yet.")
                    Button(action: dismiss) { Text("Not now").frame(minHeight: 30) }.buttonStyle(.bordered).tint(Color(light: "#5E3AA8", dark: "#CDB8F5"))
                }
                .buttonBorderShape(.capsule)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(16)
        .background(Color(hex: Page.understand.look.color).opacity(0.14), in: .rect(cornerRadius: 20, style: .continuous))
        .background(Color("CardFill"), in: .rect(cornerRadius: 20, style: .continuous))
    }
}
