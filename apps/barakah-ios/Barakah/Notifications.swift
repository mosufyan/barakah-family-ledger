import BackgroundTasks
import UserNotifications

/// What notifications look like and do when tapped. Their words never hold amounts.
@MainActor
final class Notifications: NSObject, @preconcurrency UNUserNotificationCenterDelegate {
    static let shared = Notifications()
    nonisolated static let check = "family-changes"

    func start() {
        let center = UNUserNotificationCenter.current()
        center.delegate = self
        Self.setActions()
    }

    /// The buttons under a reminder. The first two countries have one each.
    static func setActions() {
        let center = UNUserNotificationCenter.current()
        func button(_ id: String, _ title: String, _ icon: String, opens: Bool = true) -> UNNotificationAction {
            UNNotificationAction(identifier: id, title: title, options: opens ? [.foreground] : [], icon: .init(systemImageName: icon))
        }
        let later = button("later", "Remind me in an hour", "clock", opens: false)
        center.setNotificationCategories([
            .init(identifier: "daily", actions: Snapshot.read().places.prefix(3).map { button("add/\($0.id)/expense", "Add \($0.name) expense to Daily", "plus") } + [later], intentIdentifiers: []),
            .init(identifier: "monthly", actions: [button("dashboard", "Open Family", "calendar"), later], intentIdentifiers: []),
            .init(identifier: "weekly", actions: [button("daily", "Open Daily", "wallet.pass"), later], intentIdentifiers: []),
            .init(identifier: "bill", actions: [button("daily", "Open Daily", "wallet.pass"), later], intentIdentifiers: []),
            .init(identifier: "zakat", actions: [button("zakat", "Work out zakat", "moon.stars"), later], intentIdentifiers: []),
            .init(identifier: "changes", actions: [button("transactions", "See transactions", "list.bullet")], intentIdentifiers: []),
        ])
    }

    // iOS needs its answer on the main thread. The async versions of these two
    // answer from a background one, which crashes the app.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler done: @escaping (UNNotificationPresentationOptions) -> Void) {
        done([.banner, .list, .sound])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler done: @escaping () -> Void) {
        let content = response.notification.request.content
        switch response.actionIdentifier {
        case UNNotificationDismissActionIdentifier:
            break
        case "later":
            let hour = UNTimeIntervalNotificationTrigger(timeInterval: 3600, repeats: false)
            center.add(.init(identifier: "later-\(content.categoryIdentifier)", content: content, trigger: hour)) { _ in
                DispatchQueue.main.async(execute: done)
            }
            return
        case UNNotificationDefaultActionIdentifier:
            let places = ["daily": "daily", "monthly": "dashboard", "zakat": "zakat", "weekly": "daily", "bill": "daily", "changes": "transactions"]
            go(places[content.categoryIdentifier] ?? "dashboard")
        default:
            go(response.actionIdentifier)
        }
        done()
    }

    private func go(_ place: String) {
        if let url = URL(string: "familyledger://\(place)") { LedgerStore.shared.open(url) }
    }

    // MARK: - Changes by others in the household

    func planCheck() {
        BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: Self.check)
        guard Reminders.saved().changes else { return }
        let request = BGAppRefreshTaskRequest(identifier: Self.check)
        request.earliestBeginDate = Date(timeIntervalSinceNow: 30 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }

    func runCheck() async {
        planCheck()
        guard Reminders.saved().changes, await LedgerStore.shared.checkForChanges() else { return }
        let content = UNMutableNotificationContent()
        content.title = "Family changed"
        content.body = "Someone in your household saved a change. Open it to see what is new."
        content.sound = .default
        content.categoryIdentifier = "changes"
        content.threadIdentifier = "changes"
        try? await UNUserNotificationCenter.current().add(.init(identifier: "changes", content: content, trigger: nil))
    }
}
