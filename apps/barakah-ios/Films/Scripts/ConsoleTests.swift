import XCTest

/// The Admin console on the iPhone, every page and every refusal, against a made-up service on this Mac.
/// Run by scripts/test-console.sh; not a film.
final class ConsoleTests: FilmTests {
    private var secret: String { Self.settings["CONSOLE_SECRET"] ?? "" }
    private let password = "made-up-console-only-1"


    private func shot(_ name: String) {
        pause(0.8)
        guard let place = Self.settings["CONSOLE_SHOTS"] else { return }
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(place)/\(name)\(dark ? "-dark" : "").png"))
    }

    private func gate() {
        go("page/appOwner"); find("Admin console"); tap("Admin console")
        need(app.secureTextFields["Console password"])
    }

    private func enter(_ password: String, _ code: String) {
        let email = app.textFields["Email"]
        if email.value as? String != "amina@example.test" { focus(email); app.typeText("amina@example.test") }
        focus(app.secureTextFields["Console password"]); app.typeText(password)
        focus(app.textFields["Code from your authenticator"]); app.typeText(code + "\n")
    }

    private func back() { app.navigationBars.buttons.firstMatch.tap(); pause(1) }
    private func says(_ words: String, _ seconds: Double = 12, line: UInt = #line) { need(app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", words)).firstMatch, seconds, line: line) }
    private func gone(_ words: String, line: UInt = #line) { XCTAssertFalse(app.staticTexts[words].exists, "\(words) is still shown", line: line) }
    private func page(_ row: String, _ title: String? = nil) { find(row); tap(row); need(app.navigationBars[title ?? row]) }
    private func flip(_ words: String) { find(words); let one = app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch; need(one); (one.switches.firstMatch.exists ? one.switches.firstMatch : one).tap(); pause(0.6) }
    private func state(_ words: String) -> String { app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch.value as? String ?? "" }
    private func ok() { need(app.alerts.buttons["OK"]).tap(); pause(0.6) }
    private func limit(_ words: String) -> XCUIElement { need(app.textFields.matching(NSPredicate(format: "label == %@", words)).firstMatch) }
    /// Puts these digits in place of what is there.
    private func fill(_ box: XCUIElement, _ digits: String) {
        for _ in 0..<3 {
            box.coordinate(withNormalizedOffset: .init(dx: 0.97, dy: 0.5)).tap()
            if app.keyboards.firstMatch.waitForExistence(timeout: 3) { break }
        }
        pause(0.5); app.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 4) + digits); pause(0.5)
    }
    /// The answer to a question about something that changes a household.
    private func answer(_ button: String) { need(app.alerts.buttons[button]).tap(); pause(1.5) }

    // MARK: Every page

    func testEveryPage() {
        gate(); shot("01-gate")
        // Refused: a wrong password says nothing about which part was wrong, and nothing opens.
        enter("not-the-password", code(secret)); says("Incorrect email, password or code"); ok()
        app.secureTextFields["Console password"].tap()
        app.textFields["Code from your authenticator"].doubleTap(); app.typeText(XCUIKeyboardKey.delete.rawValue)
        focus(app.secureTextFields["Console password"]); app.typeText(XCUIKeyboardKey.delete.rawValue)
        app.textFields["Code from your authenticator"].tap()
        enter(password, code(secret))
        need(app.staticTexts["Look after the app"], 20); shot("02-home")

        page("Overview"); says("people active this week"); shot("03-overview"); down(); down(); shot("04-overview-more")
        find("Karim's home"); tap("Karim's home"); down(); says("Using Daily"); back()

        page("Health"); says("All well"); shot("05-health")
        find("Send a test alert"); tap("Send a test alert"); answer("Cancel"); gone("Test alert sent.")
        tap("Send a test alert"); answer("Send it"); says("Test alert noted"); back()

        page("Start links"); says("Waiting home"); shot("06-starts")
        // Refused: a bad address.
        tap("Start a new household"); XCTAssertFalse(app.buttons["Make the link"].isEnabled)
        focus(app.textFields["Their email"]); app.typeText("not-an-email"); focus(app.textFields["Household name"]); app.typeText("Test home")
        app.buttons["Make the link"].tap(); need(app.alerts.firstMatch); ok()
        focus(app.textFields["Their email"]); app.typeText("@example.test"); app.buttons["Make the link"].tap()
        says("Here is the link"); says("#start="); shot("07-start-link")
        app.swipeDown(velocity: .fast); need(app.buttons["Done"]).tap(); pause(1.5); says("Test home")
        let withdraw = app.buttons["Withdraw the link for Test home"]; need(withdraw).tap(); answer("Withdraw"); says("Withdrawn"); XCTAssertFalse(withdraw.exists); back()

        find("Requests"); says("3 waiting for an answer"); page("Requests"); says("Hana Siddiq"); shot("08-requests")
        XCTAssertEqual(app.links.count, 0, "a stranger's words are never a link")
        app.buttons.matching(identifier: "Dismiss").firstMatch.tap(); answer("Dismiss"); pause(1)
        app.buttons["Make a start link"].firstMatch.tap(); says("#start="); pause(1.5)
        // The second link does not take the first one's place: neither is ever shown again.
        for _ in 0..<4 where !app.buttons["Make a start link"].firstMatch.isHittable { down(0.3) }
        app.buttons["Make a start link"].firstMatch.tap(); says("No requests waiting"); shot("08b-two-links")
        for _ in 0..<3 { up(0.3) }
        XCTAssertEqual(app.staticTexts.matching(NSPredicate(format: "label CONTAINS '#start='")).count, 2, "both links are shown"); back()
        find("Requests"); says("People who asked to join")

        page("Assistant"); says("Who helps to understand questions"); shot("09-assistant")
        find("Test connections"); tap("Test connections"); says("Working.", 40); says("No key on the server."); shot("10-connections")
        flip("Pause for maintenance"); find("Save for every household"); tap("Save for every household"); answer("Cancel")
        tap("Save for every household"); shot("11-pause-question"); answer("Pause it"); says("Saved for every household."); pause(5)
        XCTAssertEqual(state("Pause for maintenance"), "1"); flip("Pause for maintenance"); find("Save for every household"); tap("Save for every household"); says("Saved for every household.")
        for _ in 0..<6 { up() }
        page("What every household has", "Every household"); says("Features"); shot("12-defaults")
        find("Live talk minutes"); fill(limit("Live talk minutes, up to 120"), "999"); says("choose a whole number from 0 to 120"); shot("13-limit-refused")
        if app.buttons["Done"].exists { app.buttons["Done"].tap() }
        find("Save the defaults"); XCTAssertFalse(app.buttons["Save the defaults"].isEnabled, "a number that is too big cannot be saved"); back(); back()

        page("Ask, A question", "Ask"); shot("14-ask"); tap("Which households have no recovery key?"); app.buttons["Ask"].tap(); says("One has no recovery key.", 30); shot("15-answer"); back()

        page("Log, Everything", "Log"); says("Asked the assistant"); says("Dismissed a request"); says("Withdrew a start link"); shot("16-log"); back()
    }

    func testHousehold() {
        gate(); enter(password, code(secret)); need(app.staticTexts["Look after the app"], 20)
        page("Karim's home"); says("Locked"); shot("20-household")
        find("Hand the household over"); shot("21-controls"); tap("Hand the household over")
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'New owner'")).firstMatch.tap(); pause(0.8); tap("Salma Aziz (editor)")
        XCTAssertFalse(app.buttons["Arrange the handover"].isEnabled, "not before the name is typed")
        focus(app.textFields["Household name"]); app.typeText("Karim"); XCTAssertFalse(app.buttons["Arrange the handover"].isEnabled)
        app.typeText("'s home"); shot("22-handover"); need(app.buttons["Arrange the handover"]).tap(); says("Arranged.")
        find("Stop the handover"); tap("Stop the handover"); says("Handover stopped."); find("Hand the household over")

        app.buttons["Pause the household"].tap(); answer("Cancel"); need(app.buttons["Pause the household"]).tap(); answer("Pause"); need(app.buttons["Resume the household"]).tap(); pause(1.5); need(app.buttons["Pause the household"])
        tap("Sign everyone out"); answer("Sign out"); says("Signed out.")
        for _ in 0..<2 { up() }
        find("Salma Aziz"); need(app.buttons["Actions for Salma Aziz"]).tap(); pause(0.8); shot("23-person"); app.buttons["Pause"].tap(); answer("Pause"); says("Paused.")
        need(app.buttons["Actions for Salma Aziz"]).tap(); pause(0.8); app.buttons["Resume"].tap(); says("Resumed.")
        app.buttons["Actions for Salma Aziz"].tap(); pause(0.8); app.buttons["Ask for a new authenticator"].tap(); answer("Ask for it"); says("Asked for.")

        find("Features and limits"); says("Follows the defaults"); page("Features and limits"); flip("Live talk"); find("Questions")
        fill(limit("Questions, up to 200"), "7"); app.buttons["Done"].tap()
        find("Save"); app.buttons["Save"].tap(); says("Saved."); for _ in 0..<5 { up() }
        says("Set apart from the defaults"); XCTAssertEqual(state("Live talk"), "0"); shot("24-set-apart")
        tap("Use the defaults again"); answer("Use the defaults"); says("It follows the defaults again."); XCTAssertEqual(state("Live talk"), "1"); back(); back()

        // The household that allowed it shows its yearly totals, and only those.
        find("Our household"); let granted = app.buttons.matching(NSPredicate(format: "label CONTAINS 'Help on'")).firstMatch
        need(granted).tap(); pause(2); find(String(Calendar(identifier: .gregorian).component(.year, from: .now))); says("Income"); shot("25-money")
        back()
        // Leaving the app closes the console, even from a page inside it.
        for _ in 0..<3 { up() }
        page("Health"); XCUIDevice.shared.press(.home); pause(2); app.activate(); face(); pause(3); face()
        need(app.secureTextFields["Console password"], 20); says("signs you out when you leave it"); gone("Server"); shot("26-signed-out")
        // And nothing brings it back without all three.
        XCTAssertFalse(app.buttons["Sign in"].isEnabled)
        app.buttons["Close"].firstMatch.tap(); pause(1)
    }

    // MARK: What a household opens to the Barakah admin

    private func allow(_ part: String) {
        go("page/appOwner"); find(part)
        let give = app.buttons.matching(NSPredicate(format: "label IN %@", ["Give access", "Change"]))
        need(give.element(boundBy: part == "Your Daily" ? give.count - 1 : 0)).tap(); pause(1)
        tap("View and edit"); tap("Next"); tap("Allow"); says("On. You see a banner")
    }

    /// Given by the household on this phone, then used in the console, and seen again by the household.
    func testAccess() {
        allow("Family and Zakat"); allow("Your Daily"); shot("40-given")
        gate(); enter(password, code(secret)); need(app.staticTexts["Look after the app"], 20)
        page("Our household"); find("Open Family"); shot("41-access"); down(0.3); shot("41-access-people")
        find("Ask about Maryam"); app.buttons["Ask about Maryam Rahman's Daily"].tap(); pause(0.8); shot("42-ask-menu"); app.buttons["Ask to look"].tap(); pause(0.8); shot("43-ask"); app.alerts.buttons.allElementsBoundByIndex.first { $0.label != "Cancel" }?.tap(); says("You asked to look")
        find("Open Family"); tap("Open Family"); says("Every change is marked as yours"); shot("44-family")
        find("Add"); app.buttons["Add"].firstMatch.tap(); pause(1); shot("45-line-form")
        focus(app.textFields["Name"]); app.typeText("Water filter"); focus(app.textFields["Amount"]); app.typeText("9000"); need(app.navigationBars.buttons["Save"]).tap(); pause(1.5); find("Water filter"); shot("46-family-added"); back()
        find("Open Zakat"); tap("Open Zakat"); says("Gold bangles"); shot("47-zakat"); back()
        find("Open Amina"); tap("Open Amina"); says("Wallets"); shot("48-daily"); find("Add spending"); tap("Add spending"); pause(1)
        focus(app.textFields["Amount"]); app.typeText("7"); focus(app.textFields["Note"]); app.typeText("Admin test"); shot("49-daily-form"); need(app.navigationBars.buttons["Save"]).tap(); pause(1.5); find("Admin test"); shot("50-daily-added"); back(); back()
        app.buttons["Close"].firstMatch.tap(); pause(1)
        // The household sees whose change it was.
        go("daily"); tap("List"); find("Admin test"); tap("Admin test"); find("Changed by"); says("Changed by Barakah admin"); shot("51-changed-by")
        // Listed for them too, while they share with nobody.
        tap("Cancel"); go("page/tools"); find("Sharing"); tap("Sharing"); find("Barakah admin added Admin test"); shot("53-changes"); tap("Cancel")
        go("page/activity"); says("Barakah admin"); shot("52-activity")
    }

    // MARK: Daily's search

    /// Categories are in Daily only. Family's own come over with one tap, and Zakat keeps its own.
    func testCategories() {
        go("page/tools"); find("Categories"); tap("Categories"); pause(1)
        need(app.staticTexts.matching(NSPredicate(format: "label CONTAINS 'Pet care and Tutoring'")).firstMatch); shot("75-categories")
        need(app.buttons["Add all 2 to Daily"].firstMatch).tap(); pause(2); shot("76-added")
        XCTAssertFalse(app.buttons["Add all 2 to Daily"].exists, "the offer stays")
        let field = app.searchFields.firstMatch; if !field.exists { app.swipeDown() }
        need(field).tap(); field.typeText("Pet"); need(app.buttons["Pet care"].firstMatch); shot("77-found")
        go("page/years"); pause(1); XCTAssertFalse(app.buttons["Add a category"].exists, "categories are still with the years"); shot("78-years")
        go("zakat"); find("Add something you own or owe"); tap("Add something you own or owe"); find("Add a category"); shot("79-zakat-own")
        tap("Add a category"); need(app.alerts.textFields.firstMatch).typeText("Rare coins"); app.alerts.buttons["Add"].tap(); pause(2)
        need(app.staticTexts["Your own"].firstMatch); need(app.staticTexts["Rare coins"].firstMatch); shot("80-zakat-added")
    }

    /// The rates at the end of a page are only the chosen year's. Wallets and Daily tools have none.
    func testRates() {
        let rate = { (words: String) in self.app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH '1 USD = ' AND label CONTAINS %@", words)).firstMatch }
        let end = { for _ in 0..<14 { self.app.swipeUp(velocity: .fast) }; self.pause(1) }
        let now = Calendar(identifier: .gregorian).component(.year, from: .now)
        go("daily"); tap("Year"); need(app.buttons["Year before"].firstMatch).tap(); end()
        need(rate("in \(now - 1), as set")); XCTAssertFalse(rate("\(now - 2)").exists, "another year's rate is shown"); XCTAssertFalse(rate("today").exists, "today's rate is shown"); shot("70-daily-year")
        go("daily/budget"); end(); need(rate("today")); XCTAssertFalse(rate("\(now - 2)").exists); shot("71-budget")
        for (place, name) in [("daily/wallets", "72-wallets"), ("page/tools", "72b-tools")] {
            go(place); end(); shot(name)
            XCTAssertFalse(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH '1 USD = '")).firstMatch.exists, "\(place) shows rates")
        }
        go("dashboard"); need(app.buttons["Year before"].firstMatch).tap(); pause(1); end(); need(rate("in \(now - 1), as set")); shot("73-family")
        go("zakat"); end(); need(rate("in \(now - 1), as set")); shot("74-zakat")
    }

    /// It stays in the month on screen. The other months are one tap away, and another month is that month only again.
    func testSearch() {
        go("daily"); tap("List"); pause(1)
        let field = app.textFields.firstMatch, rows = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Rent, '"))
        need(field).tap(); field.typeText("Rent\n"); pause(1.5)
        XCTAssertEqual(rows.count, 1, "only this month's rent"); shot("60-search-month")
        find("Show "); let more = app.buttons.matching(NSPredicate(format: "label ENDSWITH 'more from other months'")).firstMatch
        need(more).tap(); pause(1); XCTAssertGreaterThan(rows.count, 1, "every month's rent"); shot("61-search-everywhere")
        for _ in 0..<3 { up() }
        need(app.buttons["Month before"]).tap(); pause(1); XCTAssertFalse(app.staticTexts["Today"].exists, "this month's rent is gone")
        XCTAssertEqual(field.value as? String, "Rent", "the words stay"); find("Rent, "); find("Show "); shot("62-search-before")
    }

    // MARK: The console's own authenticator

    func testOwnAuthenticator() {
        gate(); enter(password, code(secret)); need(app.staticTexts["Look after the app"], 20)
        // From the banner: it goes away once this is done, and must not take the codes with it.
        tap("Give the console its own authenticator"); says("Shared with your household sign-in"); shot("30-sign-in")
        focus(app.secureTextFields["Console password"]); app.typeText("wrong"); tap("Set up the authenticator"); says("Incorrect console password"); ok()
        app.secureTextFields["Console password"].tap(); app.typeText(XCUIKeyboardKey.delete.rawValue + password); tap("Set up the authenticator")
        says("Copy the key"); shot("31-key")
        let key = app.staticTexts.matching(NSPredicate(format: "label MATCHES '([A-Z2-7]{4} )+[A-Z2-7]{1,4}'")).firstMatch; need(key)
        let fresh = key.label
        // Away for the code, and back: still here, after a face.
        XCUIDevice.shared.press(.home); pause(3); app.activate(); pause(1); face(); pause(3); face(); pause(1)
        find("Confirm"); let field = app.textFields["6-digit code"]
        focus(field); app.typeText("000000"); app.buttons["Confirm"].tap(); need(app.alerts.firstMatch); ok()
        field.doubleTap(); app.typeText(XCUIKeyboardKey.delete.rawValue)
        Self.lastStep = 0; app.typeText(code(fresh)); app.buttons["Confirm"].tap()
        says("Recovery codes", 15); pause(3); says("Each one opens the console once"); shot("32-codes")
        let codes = app.staticTexts.matching(NSPredicate(format: "label MATCHES '[a-z0-9]{5}(-[a-z0-9]{5}){3}'")).allElementsBoundByIndex.map(\.label)
        XCTAssertEqual(codes.count, 8, "eight recovery codes")
        XCTAssertFalse(app.navigationBars.buttons["Admin console"].exists, "no way back that skips saving them")
        find("I have saved them"); tap("I have saved them"); need(app.staticTexts["Look after the app"]); gone("Give the console its own authenticator"); shot("33-home-after")
        for _ in 0..<2 { up() }
        tap("Sign out"); need(app.secureTextFields["Console password"])
        // Refused: the household authenticator no longer opens the console.
        Self.lastStep = 0; enter(password, code(secret)); says("Incorrect email, password or code"); ok()
        app.buttons["Close"].tap(); pause(1); tap("Admin console"); need(app.secureTextFields["Console password"])
        enter(password, codes[0]); need(app.staticTexts["Look after the app"], 20)
        page("Sign-in"); says("7 of 8"); shot("34-own"); back(); app.buttons["Close"].firstMatch.tap(); pause(1)
        // The same recovery code does not work twice.
        tap("Admin console"); need(app.secureTextFields["Console password"]); enter(password, codes[0]); says("Incorrect email, password or code"); ok()
    }
}
