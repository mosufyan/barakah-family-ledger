import SwiftUI

/// The screens under More. Links in emails open some of them by name.
enum Page: String, Hashable {
    case tools, activity, years, rates, exports, shares, people, security, understand, chats, assistant, signins, guides, appOwner
    /// An invite or password link, which the website handles.
    case link
    /// The pages More lists under "Manage household".
    static let forOwner: Set<Page> = [.shares, .chats, .assistant, .signins]

    var look: (title: String, icon: String, color: String) {
        switch self {
        case .tools: return ("Daily tools", "wrench.and.screwdriver.fill", "#E0664C")
        case .activity: return ("Activity", "clock.arrow.circlepath", "#3D7A9A")
        case .years: return ("Years and categories", "calendar", "#DDA033")
        case .rates: return ("Currencies and rates", "arrow.left.arrow.right", "#5F9A46")
        case .exports: return ("Reports and backup", "square.and.arrow.up", "#E0664C")
        case .shares: return ("Shared files", "lock.doc.fill", "#8C6BB8")
        case .people: return ("People", "person.2.fill", "#2FB79A")
        case .security: return ("Sign-in and security", "lock.shield.fill", "#3D7A9A")
        case .understand: return ("Understand me better", "sparkles", "#8C6BB8")
        case .chats: return ("Chats with you", "bubble.left.and.bubble.right.fill", "#DDA033")
        case .assistant: return ("Assistant access", "slider.horizontal.3", "#E0664C")
        case .signins: return ("Sign-in activity", "lock.shield.fill", "#2FB79A")
        case .guides: return ("How to use Barakah", "book.fill", "#145C5F")
        case .appOwner: return ("Barakah admin", "hands.and.sparkles.fill", "#DDA033")
        case .link: return ("Barakah", "link", "#3D7A9A")
        }
    }
}

/// Light, dark, or whatever the phone uses.
enum Look: String, CaseIterable {
    static let key = "look"
    static var saved: Look { UserDefaults.standard.string(forKey: key).flatMap(Look.init) ?? .phone }
    case phone, light, dark
    var name: String { self == .phone ? "Same as phone" : rawValue.capitalized }
    var style: UIUserInterfaceStyle { self == .phone ? .unspecified : self == .light ? .light : .dark }

    /// Set on the windows, so sheets and the lock screen follow it too.
    @MainActor func apply() {
        for case let scene as UIWindowScene in UIApplication.shared.connectedScenes {
            for window in scene.windows { window.overrideUserInterfaceStyle = style }
        }
    }
}

struct MoreView: View {
    @EnvironmentObject private var store: LedgerStore
    @ObservedObject private var lock = AppLock.shared
    @ObservedObject private var smart = SmartAnswers.shared
    @State private var path = NavigationPath()
    @State private var reminders = Reminders.saved()
    @State private var remindersBlocked = false
    @Environment(\.scenePhase) private var scene
    @AppStorage(SiriAccess.key) private var siriAccess = false
    @AppStorage("widgetAmounts") private var widgetAmounts = false
    @AppStorage(Look.key) private var look = Look.phone
    @State private var signingOut = false
    @State private var problem: String?
    @StateObject private var leaving = Runner()

    var body: some View {
        NavigationStack(path: $path) {
            VStack(spacing: 0) {
            if let member = store.member { person(member) }
            Form {
                Group {
                    Section { link(.tools); link(.guides) }
                    Section { link(.activity); link(.years); if hasRates { link(.rates) }; link(.exports) }
                    Section {
                        link(.people); link(.security)
                        // An older website has no such setting.
                        if smart.choice != nil { link(.understand) }
                        // The owner finds it under "Manage household".
                        if store.member?.isOwner != true { link(.appOwner) }
                        if let role = store.member?.role {
                            let mine = GoodToKnow.role(role)
                            NavigationLink(value: mine.id) {
                                Label {
                                    VStack(alignment: .leading, spacing: 1) { Text("What you can do"); Text(mine.name).font(.footnote).foregroundStyle(Color.soft) }
                                } icon: {
                                    Badge(icon: mine.symbol, color: mine.color, size: 34)
                                }
                            }
                        }
                    }
                    if store.member?.isOwner == true { Section("Manage household") { link(.shares); link(.chats); link(.appOwner); link(.assistant); link(.signins) } }
                    Section {
                        Toggle(isOn: Binding(
                            get: { lock.enabled },
                            set: { on in Task { if await !lock.setEnabled(on) { problem = "Nothing was changed, because it could not check that it's you." } } }
                        )) { badged("Lock with \(AppLock.name)", Biometry.now.symbol, "#2FA08A") }
                        .disabled(!AppLock.available)
                    } footer: { Quiet {
                        if !AppLock.available { Text("Set a passcode on this phone first.") }
                    } }
                    Section {
                        Picker(selection: $look) { ForEach(Look.allCases, id: \.self) { Text($0.name) } } label: { badged("Appearance", "circle.lefthalf.filled", "#3B4A8A") }
                    }
                    Section {
                        Toggle(isOn: asked($widgetAmounts, "Show amounts in widgets")) { badged("Show amounts in widgets", "rectangle.grid.2x2.fill", "#DDA033") }
                    } footer: { Quiet {
                        Text("Amounts are hidden while the phone is locked, and never appear in Lock Screen widgets.")
                    } }
                    Section {
                        Toggle(isOn: asked($siriAccess, "Use Barakah with Siri")) { badged("Use with Siri", "waveform", "#8C6BB8") }
                    } footer: { Quiet {
                        Text("Try “How much have we spent in Barakah”, “Log income in Barakah” or “Ask Barakah”. Siri works while the phone is unlocked, without the app's own lock, and asks before it saves.")
                    } }
                    reminderSection
                    Section {
                        Button("Sign out", role: .destructive) { signingOut = true }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .scrollContentBackground(.hidden)
            }
            .background(Color("Page"))
            .navigationTitle("More")
            .toolbar { ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { store.more = false }.tint(.white) } }
            .task(id: store.member?.id) { if smart.choice == nil { await smart.load() } }
            .bar(Theme.more)
            .navigationDestination(for: String.self) { GoodToKnowPage(mine: $0).bar(Theme.more) }
            .navigationDestination(for: Page.self) { page in
                Group { switch page {
                case .tools: DailyTab { DailyTools() }
                case .activity: ActivityView()
                case .years: YearsView()
                case .rates: RatesView()
                case .exports: ExportView()
                case .shares: SharedFilesView()
                case .people: PeopleView()
                case .security: SecurityView()
                case .chats: ChatsView()
                case .assistant: AssistantSettings()
                case .signins: SignInsView()
                case .guides: GuidesView()
                case .understand: SmartAnswersView()
                case .appOwner: AppOwnerPage()
                case .link: WebScreen().page(page.look.title)
                } }
                .bar(Theme.more)
            }
            .onAppear(perform: follow)
            .onChange(of: widgetAmounts) { store.updateWidgets() }
            .onChange(of: store.section) { follow() }
            .onChange(of: store.moreHome) { path = NavigationPath() }
            .onChange(of: reminders) { _, next in
                Task {
                    remindersBlocked = await !next.apply()
                    store.updateWidgets()
                }
            }
            // Also runs on the way back from Settings, where notifications may have changed.
            .task(id: scene) {
                if scene == .active, reminders.anyOn { remindersBlocked = await !reminders.apply() }
            }
            .reports(leaving)
            .alert("Sign out of Barakah?", isPresented: $signingOut) {
                Button("Sign out", role: .destructive) {
                    leaving {
                        do { try await store.signOut() } catch { problem = "Could not sign out. Check your connection and try again." }
                        return nil
                    }
                }
                Button("Cancel", role: .cancel) {}
            }
            .alert("Something went wrong", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
                Button("OK") {}
            } message: { Text(problem ?? "") }
        }
    }

    private func person(_ member: LedgerStore.Member) -> some View {
        Button { path.append(Page.people) } label: {
            HStack(spacing: 14) {
                Face(photo: member.avatarData, name: member.shown).frame(width: 60, height: 60)
                VStack(alignment: .leading, spacing: 2) {
                    Text(member.shown).font(.system(.title3, design: .serif).weight(.semibold))
                    Text(member.email).font(.subheadline).opacity(0.85).lineLimit(1).truncationMode(.middle)
                    Text(GoodToKnow.role(member.role).name).font(.footnote).opacity(0.85)
                }
                Spacer(minLength: 4)
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).opacity(0.6).accessibilityHidden(true)
            }
            .fixedShape(.accessibility2).multilineTextAlignment(.leading).contentShape(.rect).hero(Theme.more)
        }
        .buttonStyle(.plain).accessibilityElement(children: .combine).accessibilityHint("Opens People")
    }

    /// A household with only dollars has no rate to look at.
    private var hasRates: Bool { store.homes.currencies.contains { $0.id != "USD" } }

    private func link(_ page: Page) -> some View {
        NavigationLink(value: page) {
            Label {
                Text(page.look.title)
            } icon: {
                Badge(icon: page.look.icon, color: page.look.color, size: 34)
            }
        }
    }

    /// A link opened the app and asked for a page.
    private func follow() {
        guard let section = store.section else { return }
        path = NavigationPath([section])
        store.section = nil
    }

    private var reminderSection: some View {
        Section {
            Toggle(isOn: $reminders.daily) { badged("Add today's transactions, every day", "plus.circle.fill", "#2FB79A") }
            if reminders.daily {
                DatePicker("Time", selection: Binding(
                    get: { Calendar.current.startOfDay(for: Date()).addingTimeInterval(Double(reminders.dailyMinute) * 60) },
                    set: {
                        let time = Calendar.current.dateComponents([.hour, .minute], from: $0)
                        reminders.dailyMinute = (time.hour ?? 20) * 60 + (time.minute ?? 0)
                    }
                ), displayedComponents: .hourAndMinute)
            }
            Toggle(isOn: $reminders.monthly) { badged("Review, every month", "calendar", "#4A7FB5") }
            if reminders.monthly {
                Picker("Day of the month", selection: $reminders.monthlyDay) {
                    ForEach(1...28, id: \.self) { Text("\($0)") }
                }
            }
            Toggle(isOn: $reminders.zakat) { badged("Zakat, every year", "moon.stars.fill", "#5B63A8") }
            if reminders.zakat {
                DatePicker("Zakat date", selection: $reminders.zakatDate, displayedComponents: .date)
                Picker("Repeats by", selection: $reminders.zakatIslamicYear) {
                    Text("Islamic year").tag(true)
                    Text("Calendar year").tag(false)
                }
                if let next = reminders.nextZakat {
                    LabeledContent("Next reminder") { Text(next.formatted(date: .abbreviated, time: .omitted)).foregroundStyle(Color.soft) }
                }
            }
            Toggle(isOn: $reminders.changes) { badged("When someone changes Family", "person.2.fill", "#E0664C") }
            if remindersBlocked {
                Button("Turn on notifications in Settings", systemImage: "bell.badge") {
                    if let url = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(url) }
                }
            }
        } header: {
            Text("Notifications on this phone").foregroundStyle(Color.soft)
        } footer: { Quiet {
            if remindersBlocked {
                Text("Notifications are off for Barakah, so none of these can reach you. Your choices are kept and start once notifications are on.").foregroundStyle(Color("Bad"))
            } else {
                Text("Monthly and zakat reminders arrive at 9 in the morning. iOS decides how often to check for family changes, so those can arrive later. No notification shows an amount.")
            }
        } }
    }
}

/// A switch's words with a coloured badge beside them, like the rows above it.
/// Siri and widgets show money without the app's own lock, so switching either on asks who is holding the phone.
@MainActor
private func asked(_ value: Binding<Bool>, _ reason: String) -> Binding<Bool> {
    Binding(get: { value.wrappedValue }, set: { on in
        guard on, AppLock.available else { return value.wrappedValue = on }
        Task { if await AppLock.shared.ask(reason) { value.wrappedValue = on } }
    })
}

private func badged(_ words: String, _ icon: String, _ color: String) -> some View {
    HStack(spacing: 12) { Badge(icon: icon, color: color, size: 34); Text(words) }
}
