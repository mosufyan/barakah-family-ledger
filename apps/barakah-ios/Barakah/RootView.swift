import SwiftUI

struct RootView: View {
    @EnvironmentObject private var store: LedgerStore
    @ObservedObject private var assistant = Assistant.shared
    @Environment(\.scenePhase) private var scene
    @Environment(\.accessibilityReduceMotion) private var calm

    var body: some View {
        Group {
            switch store.phase {
            case .loading:
                Opening().transition(.opacity.combined(with: .scale(scale: 1.08)))
            case .offline:
                Unreachable { await store.refresh() }
            case let .locked(owner):
                LockedView(owner: owner)
            case let .paused(reason):
                PausedView(reason: reason)
            case .signIn:
                Welcome().transition(.opacity)
            case .ready:
                VStack(spacing: 0) {
                    if store.stale { Stale() }
                    if let help = store.household?.shownHelp { HelpBanners(help: help) }
                    if let call = assistant.call, assistant.callHidden { CallBar(call: call) }
                    ZStack {
                        tabs.modifier(AskBar()).modifier(DailyRequests())
                            .wears(page)
                            .sheet(isPresented: $store.asking) { AssistantView().wears(nil) }
                            .accessibilityHidden(store.more)
                        // Over the tabs, not a sheet of its own: the assistant and a form a link asks for still open above it.
                        if store.more {
                            // The tools' own pages need Daily as well.
                            MoreView().environmentObject(DailyStore.shared).wears(nil)
                                .accessibilityAction(.escape) { store.more = false }
                                .onAppear { UIAccessibility.post(notification: .screenChanged, argument: nil) }
                                .transition(calm ? .opacity : .move(edge: .bottom)).zIndex(1)
                        }
                    }
                    .animation(calm ? .default : .snappy(duration: 0.35), value: store.more)
                }
                .background(Color.page)
            }
        }
        .animation(calm ? nil : .easeOut(duration: 0.45), value: store.phase)
        .animation(calm ? nil : .snappy, value: store.stale)
        .task { await store.refresh() }
        // Brings in what others save, on the website or another phone, while this is open.
        .task(id: scene) {
            while scene == .active, !Task.isCancelled {
                try? await Task.sleep(for: .seconds(30))
                if !Task.isCancelled, store.phase == .ready, !store.stale { await store.refresh() }
            }
        }
        // Left open overnight, or opened again the next morning: "today" moves on.
        .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged).receive(on: RunLoop.main)) { _ in DailyStore.shared.newDay() }
        .onChange(of: scene) { _, now in if now == .active { DailyStore.shared.newDay() } }
        .onChange(of: store.phase) { _, phase in
            guard phase == .ready else { return }
            AppLock.shared.protectNewSignIn()
            // The widgets show Daily too, so it is ready before anyone opens it.
            Task { await DailyStore.shared.refresh() }
            // Zakat dates are planned five years ahead; this keeps them coming.
            let reminders = Reminders.saved()
            if reminders.anyOn { Task { _ = await reminders.apply() } }
        }
    }

    /// The bar and "Ask Barakah" wear the colours of the page above them.
    private var page: PageKind {
        switch store.tab {
        case .daily: .overview
        case .budget: .budget
        case .wallets: .wallets
        case .year: .family
        case .zakat: .zakat
        }
    }

    private var tabs: some View {
        TabView(selection: $store.tab) {
            DailyTab(title: "Daily") { DailyOverview() }.wears(.overview)
                .tabItem { TabJewelLabel(.daily) }.tag(AppTab.daily)
            DailyTab(title: "Budget") { DailyBudgetView() }.wears(.budget)
                .tabItem { TabJewelLabel(.budget) }.tag(AppTab.budget)
            DailyTab(title: "Wallets") { DailyWallets() }.wears(.wallets)
                .tabItem { TabJewelLabel(.wallets) }.tag(AppTab.wallets)
            SwiftUI.Group { if store.yearPage == .dashboard { DashboardView() } else { TransactionsView() } }.wears(.family)
                .tabItem { TabJewelLabel(.family) }.tag(AppTab.year)
            ZakatView().wears(.zakat)
                .tabItem { TabJewelLabel(.zakat) }.tag(AppTab.zakat)
        }
        .onChange(of: store.tab) { _, tab in TabJewelPlayer.play(tab) }
    }
}

/// "Ask Barakah" just above the bar. It draws in beside the bar while someone reads on.
private struct AskBar: ViewModifier {
    @EnvironmentObject private var store: LedgerStore
    @ObservedObject private var daily = DailyStore.shared
    /// Daily, Budget and Wallets add a transaction from the bar, so nothing floats over the page.
    private var adds: Bool { [.daily, .budget, .wallets].contains(store.tab) && daily.canChange && !daily.isEmpty && daily.phase == .ready }

    func body(content: Content) -> some View {
        if #available(iOS 26, *) {
            content.tabViewBottomAccessory { strip }.tabBarMinimizeBehavior(.onScrollDown)
        } else {
            // Older phones have no place for it by the bar, so it stands over the bar.
            content.overlay(alignment: .bottom) {
                strip.frame(height: 48).background(.regularMaterial, in: .capsule).padding(.horizontal, 12).padding(.bottom, 54)
            }
        }
    }

    private var strip: some View {
        HStack(spacing: 0) {
            Button { store.ask() } label: {
                HStack(spacing: 10) {
                    Image(systemName: "bubble.left.and.text.bubble.right.fill").foregroundStyle(Color.brand)
                    Text("Ask Barakah").fontWeight(.semibold).lineLimit(1).minimumScaleFactor(0.7)
                    Spacer(minLength: 0)
                }
                .padding(.leading, 16).frame(maxWidth: .infinity, minHeight: 44).contentShape(.rect)
            }
            .accessibilityHint("Opens the assistant")
            Button { store.ask(.hold) } label: {
                Image(systemName: "mic.fill").foregroundStyle(Color.brand).frame(width: 52).frame(minHeight: 44).contentShape(.rect)
            }
            .accessibilityLabel("Ask aloud")
            if adds {
                Button { daily.asked = .expense } label: {
                    Image(systemName: "plus").font(.body.weight(.bold)).foregroundStyle(Color.onBrand)
                        .frame(width: 36, height: 36).background(Color.brand, in: .circle)
                        .frame(width: 52).frame(minHeight: 44).contentShape(.rect)
                }
                .accessibilityLabel("Add a transaction")
                .sensoryFeedback(.impact(weight: .light), trigger: daily.asked) { _, now in now != nil }
                .transition(.scale.combined(with: .opacity))
            }
        }
        .animation(Motion.or(.snappy), value: adds)
        .buttonStyle(.plain).fixedShape(.xLarge)
    }
}

/// Opens More from the top right corner of each page in the bar, always the last one there.
struct ProfileButton: ToolbarContent {
    var body: some ToolbarContent {
        if #available(iOS 26, *) {
            ToolbarItem(placement: .topBarTrailing) { Mark() }.sharedBackgroundVisibility(.hidden)
        } else {
            ToolbarItem(placement: .topBarTrailing) { Mark() }
        }
    }

    private struct Mark: View {
        @EnvironmentObject private var store: LedgerStore

        var body: some View {
            Button { store.openMore() } label: {
                SwiftUI.Group {
                    if let photo = store.member?.avatarData.flatMap(Face.picture) {
                        Image(uiImage: photo).renderingMode(.original).resizable().scaledToFill().frame(width: 36, height: 36).clipShape(.circle)
                    } else {
                        SwiftUI.Group {
                            if let letter = store.member?.name.trimmingCharacters(in: .whitespaces).first { Text(String(letter).uppercased()) } else { Image(systemName: "person.fill") }
                        }
                        .font(.system(size: 17, weight: .bold, design: .rounded)).foregroundStyle(Color(hex: "#2E1D00"))
                        .frame(width: 36, height: 36)
                        .background(LinearGradient(colors: [Color(hex: "#FFDC86"), Color(hex: "#F2A65A")], startPoint: .topLeading, endPoint: .bottomTrailing), in: .circle)
                    }
                }
                .overlay { Circle().strokeBorder(.white.opacity(0.7), lineWidth: 1.5) }
                .frame(width: 44, height: 44).contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel("More").accessibilityHint("Your profile, tools and settings")
            .accessibilityShowsLargeContentViewer { Label("More", systemImage: "person.fill") }
        }
    }
}

/// The two halves of Year.
struct YearSwitch: View {
    @EnvironmentObject private var store: LedgerStore
    var body: some View {
        // The year arrows sit below the home switch, on each page.
        Segments(choices: [(.dashboard, "Dashboard"), (.transactions, "Transactions")], choice: $store.yearPage)
    }
}

/// ‹ 2026 ›, as Daily moves between months.
struct YearStepper: View {
    @EnvironmentObject private var store: LedgerStore

    var body: some View {
        // Oldest first whatever order the list comes in, so the right arrow always goes to a later year.
        let years = store.years.sorted()
        let at = years.firstIndex(of: store.year) ?? 0
        HStack {
            step(years, at - 1, "Year before", "chevron.left")
            Text(store.year).font(.headline).monospacedDigit().frame(maxWidth: .infinity)
                .contentTransition(.numericText()).accessibilityAddTraits(.updatesFrequently)
            step(years, at + 1, "Year after", "chevron.right")
        }
        .frame(maxWidth: 320).foregroundStyle(.white)
    }

    private func step(_ years: [String], _ index: Int, _ label: String, _ symbol: String) -> some View {
        let ok = years.indices.contains(index)
        return Button {
            withAnimation(Motion.or(.snappy)) { store.year = years[index] }
        } label: {
            Image(systemName: symbol).font(.body.weight(.semibold)).frame(width: 44, height: 44)
        }
        .disabled(!ok).opacity(ok ? 1 : 0.35)
        .accessibilityLabel(label)
        .sensoryFeedback(.selection, trigger: store.year)
    }
}

/// The same picture as the launch screen, so the app opens without a jump.
struct Opening: View {
    var body: some View {
        ZStack {
            Color("BarakahTeal")
            Image("BarakahHeart").resizable().scaledToFit().frame(width: 150, height: 150)
        }
        .ignoresSafeArea()
        .accessibilityElement()
        .accessibilityLabel("Opening Barakah")
    }
}

/// For someone who is signed out.
struct Welcome: View {
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var shown = false

    var body: some View {
        ZStack {
            DeepTeal().ignoresSafeArea()
            VStack(spacing: 0) {
                Orbits(open: shown, calm: calm).padding(.top, 8).accessibilityHidden(true)
                Text("Barakah").font(.system(size: 52, weight: .medium, design: .serif)).padding(.top, 12)
                    .accessibilityAddTraits(.isHeader)
                Text("Barakah Family Ledger, for every home you have").font(.system(.title3, design: .serif)).foregroundStyle(.white.opacity(0.8))
                    .multilineTextAlignment(.center).padding(.top, 4)
                Text("Daily spending, budgets, wallets, the family year and zakat, in every country, private to your family.")
                    .font(.callout).foregroundStyle(.white.opacity(0.7)).multilineTextAlignment(.center).padding(.horizontal, 36).padding(.top, 10)
                Spacer(minLength: 28)
                Button {
                    store.signingIn = true
                } label: {
                    Text("Sign in").font(.headline).foregroundStyle(Color(hex: "#06201F"))
                        .frame(maxWidth: .infinity, minHeight: 56).background(Color(hex: "#6BD3C5"), in: .capsule)
                }
                .buttonStyle(Pressed()).frame(maxWidth: 480).padding(.horizontal, 24)
                Text("Invited by someone? Open their link in Safari to choose your password, then sign in here.")
                    .font(.footnote).foregroundStyle(.white.opacity(0.75)).multilineTextAlignment(.center)
                    .padding(.horizontal, 36).padding(.top, 16).padding(.bottom, 12)
            }
            .foregroundStyle(.white)
            .dynamicTypeSize(...DynamicTypeSize.accessibility2)
        }
        .ignoresSafeArea(.keyboard)
        .environment(\.colorScheme, .dark)
        .onAppear { withAnimation(calm ? nil : .spring(duration: 1.3, bounce: 0.22).delay(0.15)) { shown = true } }
        .sheet(isPresented: $store.signingIn) {
            if store.openedLink { LinkPage() } else { SignInView() }
        }
    }
}

/// Everything a family looks after, going slowly round the heart. It opens out from the
/// logo, which stands where the launch screen left it.
private struct Orbits: View {
    let open: Bool
    let calm: Bool
    @Environment(\.scenePhase) private var scene

    private struct Ring { let reach, badge, turn, start: Double; let icons: [(String, String)] }
    private let rings = [
        Ring(reach: 0.265, badge: 0.112, turn: 80, start: -90, icons: [
            ("house.fill", "#DDA033"), ("moon.stars.fill", "#5B62B5"), ("basket.fill", "#2FA08A"),
        ]),
        Ring(reach: 0.405, badge: 0.122, turn: -130, start: -54, icons: [
            ("airplane", "#3D7A9A"), ("graduationcap.fill", "#8C6BB8"), ("chart.line.uptrend.xyaxis", "#2FB79A"), ("heart.fill", "#E0664C"), ("fork.knife", "#C98A2B"),
        ]),
    ]

    var body: some View {
        GeometryReader { space in
            let size = min(space.size.width, space.size.height)
            TimelineView(.animation(minimumInterval: 1 / 30, paused: calm || scene != .active)) { time in
                let now = calm ? 0 : time.date.timeIntervalSinceReferenceDate
                ZStack {
                    Circle().fill(RadialGradient(colors: [Color(hex: "#6BD3C5").opacity(0.34), .clear], center: .center, startRadius: 0, endRadius: size * 0.46))
                        .scaleEffect(open ? 1 : 0.4)
                    ForEach(rings.indices, id: \.self) { index in
                        let ring = rings[index], reach = size * ring.reach * (open ? 1 : 0.15)
                        Circle().stroke(.white.opacity(open ? 0.16 : 0), lineWidth: 1).frame(width: reach * 2, height: reach * 2)
                        ForEach(ring.icons.indices, id: \.self) { place in
                            let angle = Angle.degrees(ring.start + Double(place) * 360 / Double(ring.icons.count) + (now / ring.turn * 360).truncatingRemainder(dividingBy: 360))
                            Badge(icon: ring.icons[place].0, color: ring.icons[place].1, size: size * ring.badge)
                                .shadow(color: .black.opacity(0.25), radius: 8, y: 4)
                                .scaleEffect(open ? 1 : 0.3).opacity(open ? 1 : 0)
                                .offset(x: cos(angle.radians) * reach, y: sin(angle.radians) * reach)
                        }
                    }
                    Image("BarakahHeart").resizable().scaledToFit().frame(width: size * 0.27)
                }
                .frame(width: space.size.width, height: space.size.height)
            }
        }
        .frame(maxWidth: 560, maxHeight: 560)
    }
}

/// A page the website draws, with the app's own loading and error states.
struct WebScreen: View {
    var clear = false
    @EnvironmentObject private var web: LedgerWeb

    var body: some View {
        ZStack {
            if !clear { Color.page.ignoresSafeArea() }
            WebPage(web: web).opacity(web.failed ? 0 : 1)
            if web.failed {
                Unreachable { web.retry(); try? await Task.sleep(for: .seconds(1)) }
            } else if web.loading, !clear {
                ProgressView()
            }
        }
    }
}

struct Unreachable: View {
    let retry: () async -> Void
    @Environment(\.scenePhase) private var scene
    @State private var trying = false

    var body: some View {
        ContentUnavailableView {
            Label { Text("Can't reach Barakah") } icon: { Image(systemName: "wifi.slash").foregroundStyle(Color(hex: "#E0664C").gradient) }
        } description: {
            Text("Check your connection. Barakah keeps trying by itself.")
        } actions: {
            Button { Task { await again() } } label: {
                // The button says at once that the tap was taken, however long the answer takes.
                HStack(spacing: 8) {
                    if trying { ProgressView().tint(Color.onBrand) }
                    Text(trying ? "Trying" : "Try again")
                }
                .frame(minWidth: 120, minHeight: 28)
            }
            .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand).disabled(trying)
        }
        // As the "No connection" bar does: nobody should have to tap to find the server is back.
        .task(id: scene) {
            // Coming back to the app, or past its Face ID lock, is a reason to try at once.
            var wait = 1.0
            while scene == .active, !Task.isCancelled {
                try? await Task.sleep(for: .seconds(wait))
                if !Task.isCancelled { await again() }
                wait = 5
            }
        }
    }

    private func again() async {
        if trying { return }
        trying = true
        await retry()
        trying = false
    }
}

/// Says that the figures may be old, and tries again by itself while it shows.
private struct Stale: View {
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.scenePhase) private var scene

    var body: some View {
        Label("No connection. These figures may be out of date.", systemImage: "wifi.slash")
            .font(.footnote.weight(.medium))
            .foregroundStyle(.white)
            .frame(maxWidth: .infinity)
            .padding(.horizontal, 16).padding(.vertical, 8)
            .background(Theme.noticeCoral)
            .transition(.move(edge: .top).combined(with: .opacity))
            .onAppear { AccessibilityNotification.Announcement("No connection. These figures may be out of date.").post() }
            .task(id: scene) {
                while scene == .active, !Task.isCancelled {
                    try? await Task.sleep(for: .seconds(10))
                    if !Task.isCancelled { await store.refresh() }
                }
            }
    }
}

/// The year every screen shows.
struct YearMenu: View {
    @EnvironmentObject private var store: LedgerStore

    var body: some View {
        Menu {
            Picker("Year", selection: $store.year) {
                ForEach(store.years, id: \.self) { Text($0) }
            }
        } label: {
            // A toolbar shows only the icon of a Label.
            HStack(spacing: 4) {
                Text(store.year).fontWeight(.semibold)
                Image(systemName: "chevron.down").font(.caption.weight(.semibold))
            }
        }
        .accessibilityLabel("Year, \(store.year)")
    }
}
