import LocalAuthentication
import SwiftUI

/// Asks for Face ID, Touch ID or the passcode when the app opens. The ledger is always hidden in the app
/// switcher, with or without the lock.
@MainActor
final class AppLock: ObservableObject {
    static let shared = AppLock()

    @Published private(set) var locked: Bool
    @Published private(set) var failed = false
    @Published private(set) var enabled = UserDefaults.standard.bool(forKey: "lockEnabled")
    private var asking = false
    private var window: UIWindow?

    private init() { locked = UserDefaults.standard.bool(forKey: "lockEnabled") }

    /// "Face ID", "Touch ID" or "passcode": whatever this phone really asks for.
    static var name: String { Biometry.now.name }

    func phaseChanged(_ phase: ScenePhase) {
        switch phase {
        case .background:
            locked = enabled
            failed = false
            cover()
            Passkeys.leftApp()
        case .inactive:
            // Face ID's own prompt also makes the app inactive.
            if !asking { cover() }
        case .active:
            Biometry.refresh()
            if locked { unlock() } else if !held { uncover() }
        @unknown default: break
        }
    }

    /// The Admin console was left for a moment: the cover stays until it knows who is back.
    private var held = false
    func hold() { held = true }
    func release() {
        guard held else { return }
        held = false
        // Still behind iPhone's own prompt: the cover goes once the app is active again.
        if !locked, UIApplication.shared.applicationState == .active { uncover() }
    }

    func unlock() {
        cover()
        guard !asking else { return }
        Task {
            if await ask("Unlock Barakah") {
                locked = false
                failed = false
                uncover()
            } else {
                failed = true
            }
        }
    }

    /// The lock starts on for everyone who signs in. Turning it off is a choice.
    func protectNewSignIn() {
        let defaults = UserDefaults.standard
        guard defaults.object(forKey: "lockEnabled") == nil, Self.available else { return }
        enabled = true
        defaults.set(true, forKey: "lockEnabled")
    }

    /// Turning it on or off needs the owner of the phone.
    func setEnabled(_ on: Bool) async -> Bool {
        guard on != enabled else { return true }
        guard await ask(on ? "Lock Barakah" : "Stop locking Barakah") else { return false }
        enabled = on
        UserDefaults.standard.set(on, forKey: "lockEnabled")
        return true
    }

    /// Asked before the assistant changes anything. A phone with no passcode has
    /// nothing to ask for, so there the tap on the card is the confirmation.
    func approve(_ reason: String) async -> Bool {
        guard Self.available else { return true }
        return await ask(reason)
    }

    /// The picture on a button that asks for it. None on a phone with no passcode.
    static var symbol: String? { Biometry.secured ? Biometry.now.symbol : nil }

    static var available: Bool { Biometry.secured }

    func ask(_ reason: String, _ context: LAContext = LAContext(), _ policy: LAPolicy = .deviceOwnerAuthentication) async -> Bool {
        asking = true
        defer {
            asking = false
            // Locked while another question was open: offer the button.
            if locked { failed = true }
        }
        // The phone's passcode is the usual fallback, so a failed scan never locks anyone out.
        return (try? await context.evaluatePolicy(policy, localizedReason: reason)) ?? false
    }

    /// Another of iPhone's own sheets, such as the one for passkeys. It makes the app inactive too,
    /// and the cover must not hide it. Leaving the app while it is open still locks.
    func during<T>(_ work: () async throws -> T) async rethrows -> T {
        asking = true
        defer {
            asking = false
            if locked { failed = true }
        }
        return try await work()
    }

    /// Its own window, so it also covers open forms and alerts.
    private func cover() {
        // The app's own screen, never an external display.
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.filter { $0.session.role == .windowApplication }
        guard window == nil, let scene = scenes.first(where: { $0.activationState == .foregroundActive }) ?? scenes.first else { return }
        // VoiceOver and Switch Control must not read the amounts under the cover.
        for under in scene.windows { under.accessibilityElementsHidden = true }
        let cover = UIWindow(windowScene: scene)
        cover.windowLevel = .alert + 1
        cover.overrideUserInterfaceStyle = .dark
        cover.rootViewController = UIHostingController(rootView: LockView(lock: self))
        cover.rootViewController?.view.accessibilityViewIsModal = true
        cover.isHidden = false
        window = cover
    }

    private func uncover() {
        for under in window?.windowScene?.windows ?? [] { under.accessibilityElementsHidden = false }
        window?.isHidden = true
        window = nil
    }
}

private struct LockView: View {
    @ObservedObject var lock: AppLock

    var body: some View {
        ZStack {
            Opening().accessibilityHidden(lock.failed)
            if lock.failed {
                VStack {
                    Spacer()
                    Button { lock.unlock() } label: {
                        Label("Unlock with \(AppLock.name)", systemImage: "lock.open.fill")
                            .font(.headline)
                            .foregroundStyle(Color(hex: "#06201F"))
                            .padding(.horizontal, 24).padding(.vertical, 14)
                            .background(Color(hex: "#6BD3C5"), in: .capsule)
                    }
                    .padding(.bottom, 60)
                }
            }
        }
    }
}
