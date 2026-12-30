import SwiftUI

@main
struct BarakahApp: App {
    @UIApplicationDelegateAdaptor private var actions: QuickActions
    @StateObject private var store = LedgerStore.shared
    @Environment(\.scenePhase) private var phase
    @AppStorage(Look.key) private var look = Look.phone

    init() {
        Notifications.shared.start()
        Files.clear()
        Server.Cookies.offBackups()
        LiveCall.clearIsland()
        LedgerShortcuts.updateAppShortcutParameters()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .environmentObject(store)
                .environmentObject(store.web)
                .tint(.brand)
                .onChange(of: look, initial: true) { _, now in now.apply() }
                .onOpenURL { store.open($0) }
                .onReceive(NotificationCenter.default.publisher(for: AddEntryIntent.asked)) { _ in store.takeRequest() }
        }
        .onChange(of: phase) { _, now in
            AppLock.shared.phaseChanged(now)
            if now == .active {
                look.apply()
                store.takeRequest()
                Task { await store.refresh() }
            }
            if now == .background {
                // Whatever page is open: a recording never goes on outside the app.
                Assistant.shared.leave()
                Notifications.shared.planCheck()
            }
        }
        .backgroundTask(.appRefresh(Notifications.check)) { await Notifications.shared.runCheck() }
    }
}

/// The choices on the app's icon when it is pressed and held. Each one's type is
/// the link it opens, and the app's lock still comes first.
final class QuickActions: NSObject, UIApplicationDelegate {
    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        if let item = options.shortcutItem { Self.open(item) }
        let scene = UISceneConfiguration(name: nil, sessionRole: session.role)
        scene.delegateClass = Scene.self
        return scene
    }

    final class Scene: NSObject, UIWindowSceneDelegate {
        func windowScene(_ windowScene: UIWindowScene, performActionFor item: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
            completionHandler(QuickActions.open(item))
        }
    }

    /// "Add USA expense" and the like, one for each of the household's homes, made from
    /// its own homes. They come after Ask Barakah and Zakat, which are fixed in Info.plist.
    /// The type is the same link as before, "add/<home>/expense", so opening it is unchanged.
    @MainActor static func show(homes: [LedgerCore.Homes.Home]) {
        let items = homes.prefix(2).map { home in
            UIApplicationShortcutItem(type: "add/\(home.id)/expense", localizedTitle: "Add \(home.name) expense", localizedSubtitle: nil,
                                      icon: UIApplicationShortcutIcon(systemImageName: "cart.fill"), userInfo: nil)
        }
        if UIApplication.shared.shortcutItems?.map(\.type) != items.map(\.type) || UIApplication.shared.shortcutItems?.map(\.localizedTitle) != items.map(\.localizedTitle) {
            UIApplication.shared.shortcutItems = items
        }
    }

    @discardableResult private static func open(_ item: UIApplicationShortcutItem) -> Bool {
        guard let url = URL(string: "familyledger://\(item.type)") else { return false }
        LedgerStore.shared.open(url)
        return true
    }
}
