import CryptoKit
import XCTest
import notify

/// Films for the app's Guide: the real app, driven at a pace a person can follow, with a made-up family.
/// Recorded by scripts/films.sh; not part of the usual checks. One film for each guide in
/// barakah-web/src/guides.js, with a step() where each of the guide's steps after the first begins.
@MainActor class FilmTests: XCTestCase {
    let app = XCUIApplication(bundleIdentifier: "com.mohammedsufyan.familyledger")
    let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
    static let settings = ProcessInfo.processInfo.environment
    let dark = settings["FILM_DARK"] == "1"
    let port = settings["FILM_PORT"] ?? "3029"
    var host = "127.0.0.1"
    private var marks: [Double] = [], touches: [Double] = []

    override func setUp() async throws {
        continueAfterFailure = false
        XCUIDevice.shared.appearance = dark ? .dark : .light
        open()
        full()
    }

    /// Early in a month or a year there is little to see, so the films look at the one before.
    private func full() {
        guard name.contains("Films ") else { return }
        let now = Calendar.current.dateComponents([.month, .day], from: .now)
        if now.month == 1 { go("dashboard"); let before = app.buttons["Year before"].firstMatch; need(before).tap(); pause(0.8) }
        if now.day! < 15 { go("daily"); need(app.buttons["Month before"].firstMatch).tap(); pause(0.8) }
    }

    /// Back to the year it is now, for what only the newest year has.
    func newest() { let after = app.buttons["Year after"].firstMatch; if after.exists, after.isEnabled { after.tap(); pause(1) } }

    /// When a film gets stuck, say what was on the screen.
    override func tearDown() async throws {
        guard let run = testRun, run.failureCount > 0 else { return }
        let front = app.state == .runningForeground ? app : home
        for kind in [("NAV", front.navigationBars), ("BUTTONS", front.buttons), ("FIELDS", front.textFields), ("SWITCHES", front.switches), ("TEXTS", front.staticTexts)] as [(String, XCUIElementQuery)] {
            print("STUCK \(name) \(kind.0): " + kind.1.allElementsBoundByIndex.prefix(60).map { $0.label.isEmpty ? $0.identifier : $0.label }.joined(separator: " | "))
        }
    }

    // MARK: Getting ready, before the camera rolls

    func open(as email: String = "amina@example.test", _ password: String = "made-up-family-only-1") {
        app.launchArguments = ["-TestServer", "http://\(host):\(port)/", "-look", "phone"]
        app.launch()
        let ready = app.tabBars.buttons["Family"]
        for _ in 0..<40 where !ready.exists {
            if app.secureTextFields["Password"].exists { signIn(email, password) }
            else if app.buttons["Sign in"].firstMatch.exists { app.buttons["Sign in"].firstMatch.tap() }
            // A missed face asks for the phone's passcode. The simulator has none and takes anything.
            if home.secureTextFields.firstMatch.exists { home.secureTextFields.firstMatch.tap(); home.typeText("1\n") }
            face()
            pause(1)
        }
        need(ready)
        quiet()
    }

    private func signIn(_ email: String, _ password: String) {
        guard app.textFields["Email"].waitForExistence(timeout: 5) else { return }
        app.textFields["Email"].tap(); app.textFields["Email"].typeText(email)
        app.secureTextFields["Password"].tap(); app.secureTextFields["Password"].typeText(password)
        let keep = app.switches.firstMatch
        if keep.exists, keep.value as? String == "1" { keep.switches.firstMatch.tap() }
        app.buttons.matching(identifier: "Sign in").allElementsBoundByIndex.last?.tap()
        // A busy Mac can take longer than a moment, and a second try would then begin on a page that is going away.
        pause(4); for _ in 0..<52 where app.secureTextFields["Password"].exists { pause(0.5) }
    }

    /// The simulator's stand-in for a face that matches.
    func face() { notify_post("com.apple.BiometricKit_Sim.pearl.match") }

    /// Puts away offers and questions that would cover a film.
    func quiet() {
        for word in ["Not now", "Not Now", "Don’t Allow"] {
            for place in [app, home] { let one = place.buttons[word].firstMatch; if one.exists, one.isHittable { one.tap(); pause(0.6) } }
        }
    }

    /// Opens a place by its link, as "Try it" does, before the film starts.
    func go(_ place: String) {
        XCUIDevice.shared.system.open(URL(string: "familyledger://\(place)")!)
        pause(1.5)
        let ask = home.buttons["Open"].firstMatch
        if ask.exists { ask.tap(); pause(1) }
        quiet()
    }

    /// Signs this phone out and someone else in, off camera.
    func become(_ email: String, _ password: String) {
        leave(); open(as: email, password)
    }
    func leave() {
        go("more"); find("Sign out"); tap("Sign out")
        let sure = app.alerts.buttons["Sign out"].firstMatch; if sure.exists { sure.tap() }
        for _ in 0..<12 where app.tabBars.buttons["Family"].exists { pause(0.5) }
    }

    // MARK: Codes from an authenticator

    static var lastStep: UInt64 = 0
    /// A fresh code. The server takes each one once, so this waits for the next when needed.
    func code(_ key: String) -> String {
        while step30 <= Self.lastStep { pause(1) }
        // Not in its last seconds: typing takes a while.
        while Int(Date.now.timeIntervalSince1970) % 30 > 20 { pause(1) }
        Self.lastStep = step30
        var bits = "", bytes: [UInt8] = []
        for c in key.replacingOccurrences(of: " ", with: "").uppercased() {
            guard let at = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".firstIndex(of: c) else { continue }
            let n = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".distance(from: "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".startIndex, to: at)
            bits += String(repeating: "0", count: 5 - String(n, radix: 2).count) + String(n, radix: 2)
        }
        while bits.count >= 8 { bytes.append(UInt8(bits.prefix(8), radix: 2)!); bits = String(bits.dropFirst(8)) }
        var counter = Self.lastStep.bigEndian
        let mac = Array(HMAC<Insecure.SHA1>.authenticationCode(for: Data(bytes: &counter, count: 8), using: SymmetricKey(data: bytes)))
        let at = Int(mac[19] & 15)
        let n = (UInt32(mac[at] & 127) << 24) | (UInt32(mac[at + 1]) << 16) | (UInt32(mac[at + 2]) << 8) | UInt32(mac[at + 3])
        return String(format: "%06d", n % 1_000_000)
    }
    private var step30: UInt64 { UInt64(Date.now.timeIntervalSince1970) / 30 }

    // MARK: Filming

    func film(_ id: String, _ scene: () -> Void) {
        pause(1)
        marks = []; touches = []
        let from = Date.now.timeIntervalSince1970
        pause(1.2)
        scene()
        pause(1.8)
        print("FILM \(id)\(dark ? "-dark" : "") \(from) \(Date.now.timeIntervalSince1970) M\(marks.map { String($0) }.joined(separator: ",")) T\(touches.map { String($0) }.joined(separator: ","))")
    }

    /// The guide's next step begins here, and its words get time to be read.
    func step() { marks.append(Date.now.timeIntervalSince1970); pause(1) }

    func pause(_ seconds: Double) { usleep(UInt32(seconds * 1_000_000)) }

    // MARK: Finding and touching

    @discardableResult func need(_ one: XCUIElement, _ seconds: Double = 12, line: UInt = #line) -> XCUIElement {
        XCTAssertTrue(one.waitForExistence(timeout: seconds), "missing \(one)", line: line)
        return one
    }

    /// Anything a person can touch whose words are, or else begin with or hold, these.
    func thing(_ words: String) -> XCUIElement {
        for test in ["label == %@", "label BEGINSWITH %@", "label CONTAINS %@"] {
            let touchable = app.descendants(matching: .any).matching(NSPredicate(format: "(elementType IN %@) AND " + test, [9, 40, 48, 52, 53, 74, 75] as [Int], words))
            for one in touchable.allElementsBoundByIndex where one.isHittable { return one }
        }
        return app.staticTexts[words].firstMatch
    }

    /// Scrolls until the words are clear of the bars, then taps them.
    func tap(_ words: String, line: UInt = #line) {
        var one = thing(words)
        for _ in 0..<10 where !one.exists { pause(0.4); one = thing(words) }
        need(one, line: line)
        one.tap()
        touched()
        pause(1)
    }

    /// Something was touched, so the picture must change about now. cut-films.py checks that the recording has it.
    func touched() { touches.append(Date.now.timeIntervalSince1970) }

    func bar(_ name: String) {
        // Scrolling down makes the bar small; a tap on what is left of it brings its buttons back.
        for _ in 0..<3 where !app.tabBars.buttons[name].isHittable { app.windows.firstMatch.coordinate(withNormalizedOffset: .init(dx: 0.095, dy: 0.945)).tap(); pause(0.8) }
        need(app.tabBars.buttons[name]).tap(); touched(); pause(1); quiet()
    }

    /// More lies over the whole app: back to its first page, then close it.
    func closeMore() {
        for _ in 0..<3 where !app.buttons["Close"].firstMatch.isHittable { app.buttons["BackButton"].firstMatch.tap(); pause(0.7) }
        need(app.buttons["Close"].firstMatch).tap(); touched(); pause(0.9); quiet()
    }

    /// A slow scroll a person can follow.
    func down(_ part: Double = 0.4) { drag(0.68, 0.68 - part) }
    func up(_ part: Double = 0.4) { drag(0.4, 0.4 + part) }
    private func drag(_ from: Double, _ to: Double) {
        let front = app.windows.firstMatch
        front.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: from)).press(forDuration: 0.05, thenDragTo: front.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: to)), withVelocity: 520, thenHoldForDuration: 0.15)
        pause(0.5)
    }

    /// Scrolls until these words are in the middle part of the screen.
    @discardableResult func find(_ words: String, line: UInt = #line) -> XCUIElement {
        var last = -1.0
        for _ in 0..<14 {
            // The very words first: "Add" is not the "Add a transaction" of a page behind this one.
            let exact = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", words)).firstMatch
            let one = exact.exists ? exact : app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch
            // The title bar sits lower when banners are above it, and covers what is behind it.
            let bar = app.navigationBars.firstMatch, top = max(120, bar.exists ? bar.frame.maxY + 24 : 0)
            if one.exists, one.frame.midY > top, one.frame.midY < app.frame.height * 0.74 { return one }
            // The last thing on a page cannot come any higher. It still moves a little, as the bar below changes size.
            if one.exists, last > 0, abs(one.frame.midY - last) < 80, one.isHittable { return one }
            last = one.exists ? one.frame.midY : -1
            if one.exists, one.frame.midY <= top { up(0.25) } else { down(0.35) }
        }
        XCTFail("never found \(words)", line: line)
        return app.staticTexts[words]
    }

    /// Taps a field until the keyboard is up. On a busy Mac the first tap can come before the field is ready.
    func focus(_ field: XCUIElement) {
        for _ in 0..<3 { field.tap(); if app.keyboards.firstMatch.waitForExistence(timeout: 3) { return } }
    }

    func type(_ words: String) { for letter in words { app.typeText(String(letter)); usleep(40_000) } }

    /// Amounts are tapped on the number keys.
    func amount(_ digits: String) {
        need(app.keyboards.firstMatch)
        for digit in digits { need(app.keyboards.descendants(matching: .any).matching(NSPredicate(format: "label == %@", String(digit))).firstMatch).tap() }
    }
}

/// Done once before the films, with the camera off.
final class SignIn: FilmTests {
    /// Leaving the app gives it time to write the sign-in down before it is closed.
    func testSignIn() {
        need(app.tabBars.buttons["Family"])
        // Each page offers its guide once. Answered here, so no offer covers a film.
        for page in ["daily", "transactions", "zakat", "page/activity", "dashboard", "assistant"] { go(page); quiet() }
        pause(2); XCUIDevice.shared.press(.home); pause(5)
    }
}
