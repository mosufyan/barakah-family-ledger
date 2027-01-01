import XCTest

/// Filmed after the others: a new year becomes the one the app opens on, and the key changes how the family gets back in.
final class ZzLastFilms: FilmTests {
    func testYears() {
        go("daily")
        film("years") {
            tap("More"); pause(0.6)
            find("Years and countries"); tap("Years and countries")
            step(); tap("Add \(Calendar(identifier: .gregorian).component(.year, from: .now) + 1)"); pause(1)
            step(); closeMore(); bar("Family"); tap("Year before"); pause(1)
        }
    }

    func testRecoveryKey() {
        go("daily")
        film("recovery-key") {
            tap("More"); pause(0.6)
            find("Sign-in and security"); tap("Sign-in and security"); find("Make the key"); pause(0.6)
            step(); tap("Make the key"); need(app.secureTextFields.firstMatch).tap(); type("made-up-family-only-1"); pause(0.5); need(app.navigationBars.buttons["Make"]).tap(); touched(); pause(1.6); quiet()
            step(); pause(2.4)
        }
    }

    /// A passkey belongs to a name, never to a number, so this one opens the films' server as "localhost".
    /// iPhone's own sheets are other apps to the test, so their buttons are looked for in each place.
    func testPasskeys() {
        host = "localhost"; open(); go("page/security")
        let sheets = [home, XCUIApplication(bundleIdentifier: "com.apple.SafariViewService"), XCUIApplication(bundleIdentifier: "com.apple.AuthKitUIService"), app]
        func agree(until done: () -> Bool) {
            for _ in 0..<20 where !done() {
                for place in sheets where place.state != .notRunning { let one = place.buttons.matching(NSPredicate(format: "label IN %@", ["Add Passkey", "Use Passkey"])).firstMatch; if one.exists, one.isHittable { pause(1); one.tap(); touched(); break } }
                pause(1); if !done() { face() }
                pause(0.6)
            }
        }
        film("passkeys") {
            tap("Passkeys"); tap("Add a passkey"); pause(0.6)
            step(); focus(need(app.secureTextFields.firstMatch)); type("made-up-family-only-1"); pause(0.5); need(app.navigationBars.buttons["Next"]).tap(); touched()
            let mine = app.buttons["Change iPhone"].firstMatch
            agree { mine.exists }; need(mine); quiet(); pause(1.4)
            step(); go("more"); find("Sign out"); tap("Sign out"); pause(0.6)
            let sure = app.alerts.buttons["Sign out"].firstMatch; if sure.exists { sure.tap(); touched() }
            let pass = app.buttons["Sign in with a passkey"].firstMatch
            for _ in 0..<12 where !pass.exists { let on = app.buttons["Sign in"].firstMatch; if on.exists { on.tap(); touched() }; pause(1) }
            need(pass).tap(); touched()
            let ready = app.tabBars.buttons["Family"]
            agree { ready.exists }; need(ready); quiet(); pause(1.2)
            step(); go("page/security"); tap("Passkeys"); need(mine).tap(); touched(); pause(1); tap("Remove"); pause(1.6)
        }
    }

    /// scripts/films.sh puts budget-app.csv in Files. The import is taken out again, so the figures stay as they were.
    func testDailyImport() {
        go("daily/tools")
        film("daily-import") {
            find("Import"); tap("Import"); find("Every column, and what it means"); tap("Every column, and what it means"); pause(1.6)
            step(); up(0.4); tap("Choose a file"); pause(1.6)
            let file = app.cells.matching(NSPredicate(format: "label CONTAINS 'budget-app'")).firstMatch
            if !file.waitForExistence(timeout: 4) { for place in ["Browse", "On My iPhone"] { let one = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", place)).allElementsBoundByIndex.last { $0.isHittable }; one?.tap(); pause(1.2) } }
            need(file).tap(); touched(); pause(1.6)
            step(); down(0.35); pause(1.6); need(app.navigationBars.buttons["Import"]).tap(); touched(); pause(2.4)
            step(); if !app.navigationBars["Import"].exists { find("Import"); tap("Import") }
            find("Earlier imports"); need(app.buttons["Remove budget-app.csv"]).tap(); touched(); pause(1.4)
            need(app.buttons["Remove"].firstMatch).tap(); touched(); pause(0.8); face(); pause(2)
        }
    }

    func testAskPerson() {
        become("yusuf@example.test", "made-up-family-only-2")
        go("assistant")
        film("ask-person") {
            tap("Ask the household owner")
            step(); let words = need(app.alerts.textFields.firstMatch); words.tap(); type("Can you add the school fees?"); pause(0.6); app.alerts.buttons["Send"].tap(); touched(); pause(1.6)
            step(); pause(2.6)
        }
        let done = app.buttons["Done"].firstMatch; if done.exists { done.tap() }
    }

    /// The key of the made-up authenticator, kept for the next film. It belongs to a server that is gone when the films are done.
    private var key: String {
        get { UserDefaults.standard.string(forKey: "made-up-key") ?? "" }
        set { UserDefaults.standard.set(newValue, forKey: "made-up-key"); UserDefaults.standard.synchronize() }
    }

    func testTwoStep() {
        become("amina@example.test", "made-up-family-only-1")
        go("daily")
        film("two-step") {
            tap("More"); pause(0.6)
            find("Sign-in and security"); tap("Sign-in and security"); pause(0.6); tap("Turn on authenticator")
            focus(need(app.secureTextFields.firstMatch)); type("made-up-family-only-1"); need(app.navigationBars.buttons["Next"]).tap(); touched()
            // Passwords opens by itself once the key is made; Barakah comes back after a look at it.
            for _ in 0..<24 where app.state == .runningForeground { pause(0.5) }
            pause(1.2); app.activate(); pause(1); face(); quiet()
            step(); need(app.buttons["Add to Passwords"].firstMatch); pause(1.8)
            let shown = app.staticTexts.matching(NSPredicate(format: "label MATCHES '(Or type this key, )?[A-Z2-7]{16,}'")).firstMatch
            if !shown.exists { down(0.35) }
            key = String(need(shown).label.split(separator: " ").last ?? ""); up(0.4)
            step(); let box = need(app.textFields["6-digit code"]); let now = code(key); focus(box); type(now); pause(0.6)
            need(app.navigationBars.buttons["Turn on authenticator"]).tap(); touched(); need(app.navigationBars["Save your codes"]); quiet(); pause(2.4)
        }
        app.navigationBars.buttons["I saved them"].tap()
    }

    func testRecovery() {
        go("daily")
        film("recovery") {
            tap("More"); pause(0.6)
            find("Sign-in and security"); tap("Sign-in and security"); find("Make new backup codes"); tap("Make new backup codes")
            focus(need(app.secureTextFields.firstMatch)); type("made-up-family-only-1"); let now = code(key); focus(need(app.textFields.matching(NSPredicate(format: "placeholderValue CONTAINS 'ode'")).firstMatch)); type(now)
            need(app.navigationBars.buttons["Make"]).tap(); touched()
            need(app.navigationBars["Your backup codes"]); pause(0.8)
            step(); quiet(); need(app.buttons["Save somewhere safe"].firstMatch); pause(1.6)
            step(); pause(2.4)
        }
        app.navigationBars.buttons["I saved them"].tap()
    }

    /// The very last: this phone then belongs to a household of its own.
    func testStartHousehold() {
        let link = Self.settings["FILM_START"] ?? ""
        XCTAssertFalse(link.isEmpty, "no start link")
        leave(); pause(1)
        var open = CharacterSet.alphanumerics; open.insert("-")
        film("start-household") {
            go("open?url=" + link.addingPercentEncoding(withAllowedCharacters: open)!)
            let password = need(app.webViews.secureTextFields.firstMatch, 20); pause(1.4)
            step(); let fields = app.webViews.textFields.allElementsBoundByIndex
            for (field, words) in zip(fields, fields.count > 1 ? ["karim@example.test", "Karim Aziz"] : ["karim@example.test"]) where (field.value as? String ?? "").isEmpty || field.value as? String == field.placeholderValue { focus(field); type(words) }
            focus(password); type("made-up-family-only-4"); pause(0.5)
            let start = app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'start'")).allElementsBoundByIndex.last { $0.isEnabled }
            (start ?? app.webViews.buttons.firstMatch).tap(); touched()
            need(app.tabBars.buttons["Family"], 25); quiet(); pause(1)
            step(); go("page/security"); find("Make the key"); pause(1.4); go("page/people"); pause(1.8)
        }
    }
}
