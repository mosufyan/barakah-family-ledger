import SwiftUI

/// The App owner, as the household sees it: a pause, a time-limited look at yearly totals,
/// and (for the App owner alone) the way into the console.
enum AppOwnerLook {
    static let gold = "#DDA033"
    static let night = "#0C3D42"
    static let coral = "#E0664C"
}

/// Shown in place of the app while the household, or this person, is paused.
struct PausedView: View {
    let reason: String
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        VStack(spacing: 14) {
                            Badge(icon: "pause.fill", color: AppOwnerLook.gold, size: 64)
                            Text(AppOwnerRules.pausedTitle(reason)).font(.title2.weight(.semibold)).multilineTextAlignment(.center)
                                .accessibilityAddTraits(.isHeader)
                            Text(reason).multilineTextAlignment(.center).foregroundStyle(Color.soft)
                            Text("Nothing has been deleted. Everything comes back as it was once it is resumed.")
                                .font(.footnote).multilineTextAlignment(.center).foregroundStyle(Color.soft)
                        }
                        .frame(maxWidth: .infinity).padding(.vertical, 12)
                    }
                    Section {
                        Button("Try again") { run { await store.refresh(); return nil } }
                        Button("Sign out", role: .destructive) { run { try await store.signOut(); return nil } }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Barakah")
            .reports(run)
            .onAppear { AccessibilityNotification.Announcement(AppOwnerRules.pausedTitle(reason)).post() }
        }
    }
}

/// Above every page while the App owner may see yearly totals, so everyone knows.
struct HelpBanner: View {
    let until: Date
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            Image(systemName: "hands.and.sparkles.fill").foregroundStyle(Theme.gold).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text("The App owner can see your yearly totals").font(.footnote.weight(.semibold))
                Text("Until \(until.formatted(date: .abbreviated, time: .shortened)). Never single transactions, notes or anyone's Daily.")
                    .font(.caption)
            }
            Spacer(minLength: 4)
            if store.member?.isOwner == true {
                Button { run { try await AppHelp.stop(); await store.refresh(); return "Stopped." } } label: {
                    // The pill stays small; the place to tap is a full 44 points.
                    Text("Stop").font(.footnote.weight(.semibold)).foregroundStyle(Color(hex: "#8E2F1B"))
                        .padding(.horizontal, 14).frame(minHeight: 32).background(.white, in: .capsule)
                        .frame(minWidth: 56, minHeight: 44).contentShape(.rect)
                }
                    .buttonStyle(.plain)
                    .accessibilityHint("Stops the App owner seeing your totals at once")
            }
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 16).padding(.vertical, 10)
        .background(Theme.noticeGold)
        .accessibilityElement(children: .contain)
        .reports(run)
    }
}

/// Calls for the household's side of the App owner.
enum AppHelp {
    struct Grant: Decodable { let until: String }
    private struct Read: Decodable { let grant: Grant? }
    struct Become: Decodable { let available: Bool; let console: Bool? }

    @MainActor static func grant() async throws -> Date? {
        let read = try JSONDecoder().decode(Read.self, from: try await Server.call("api/grant"))
        return read.grant.flatMap { LedgerStore.Household.when($0.until) }
    }

    @MainActor static func give(hours: Int) async throws {
        let _: Grant = try await Server.post("api/grant", ["hours": hours])
    }

    @MainActor static func stop() async throws {
        _ = try await Server.call("api/grant", method: "DELETE")
    }

    @MainActor static func become() async throws -> Become {
        try JSONDecoder().decode(Become.self, from: try await Server.call("api/console/become"))
    }
}

/// More → App owner, for the household's owner.
struct AppOwnerPage: View {
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var until: Date?
    @State private var loaded = false
    @State private var failed = false
    @State private var console = false
    @State private var asking: Int?
    @State private var consoleOpen = false

    var body: some View {
        Form {
            if loaded {
                Group {
                    Section {
                        if let until, until > .now {
                            Label("On until \(until.formatted(date: .abbreviated, time: .shortened))", systemImage: "clock.badge.checkmark")
                                .fontWeight(.semibold).foregroundStyle(Color(hex: AppOwnerLook.gold))
                            Button("Stop now", role: .destructive) {
                                run { try await AppHelp.stop(); await load(); await store.refresh(); return "Stopped. The App owner can no longer see your totals." }
                            }
                        } else {
                            ForEach(AppOwnerRules.grantHours, id: \.self) { hours in
                                Button(hours == 1 ? "For 1 hour" : hours == 24 ? "For 1 day" : "For 7 days") { asking = hours }
                            }
                        }
                    } header: {
                        Text("Help with money").foregroundStyle(Color.soft)
                    } footer: { Quiet {
                        Text("Lets the App owner see this household's yearly totals for a while, if you asked them for help. They never see single transactions, notes or anyone's Daily, and everyone here sees a banner until it ends.")
                    } }
                    if console {
                        Section {
                            Button { consoleOpen = true } label: {
                                Label { Text("App console").foregroundStyle(Color.primary) } icon: { Badge(icon: "building.columns.fill", color: "#3D7A9A", size: 34) }
                            }
                        } footer: { Quiet {
                            Text("You are the App owner. The console asks for its own password and a code, and signs you out after 15 minutes.")
                        } }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .overlay { if !loaded { if failed { Unreachable { await load() } } else { ProgressView() } } }
        .page("App owner")
        .refreshable { await load() }
        .task { await load() }
        // Stopped from the banner above, or run out: this page must not go on saying it is on.
        .onChange(of: store.household?.grantUntil) { Task { await load() } }
        .reports(run)
        // Its own space, apart from the household's tabs, banner and assistant.
        // However it closes (a link from a widget or a notification can take the app elsewhere), the console's sign-in ends.
        .fullScreenCover(isPresented: $consoleOpen, onDismiss: { ConsoleSession.leave() }) { ConsoleView() }
        .alert("Let the App owner see your yearly totals?", isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } })) {
            Button("Allow") {
                guard let hours = asking else { return }
                run { try await AppHelp.give(hours: hours); await load(); await store.refresh(); return "On. Everyone here sees a banner." }
            }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Totals only, for \(asking == 1 ? "1 hour" : asking == 24 ? "1 day" : "7 days"). You can stop it at any time.")
        }
    }

    private func load() async {
        do {
            async let grant = AppHelp.grant()
            async let become = try? AppHelp.become()
            until = try await grant
            console = await become?.console == true
            loaded = true
            failed = false
        } catch {
            failed = !loaded
        }
    }
}
