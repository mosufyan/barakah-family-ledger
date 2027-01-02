import XCTest

/// Still pictures of each place a guide opens, for the welcome page and the guides no film can show. Run by scripts/capture-screens.sh; not a film.
final class Screens: FilmTests {
    func testScreens() throws {
        guard let folder = Self.settings["FILM_SCREENS"], let places = Self.settings["FILM_PLACES"] else { return XCTFail("run scripts/capture-screens.sh") }
        executionTimeAllowance = 900 // Every place, one after another.
        for place in places.split(separator: " ").map(String.init) {
            // From a fresh start, so a sheet left open by the last place does not cover this one.
            app.terminate(); open(); quiet(); go(place); pause(2.5); quiet()
            // The app opens on the kind last looked at.
            if place == "transactions" { tap("Expenses"); tap("All countries") }
            // Out of the way of the picture: the offer to show how a page works.
            pause(1)
            try XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(folder)/\(place.replacingOccurrences(of: "/", with: "-")).png"))
        }
    }

    /// "Understand me better": the offer opens the notice and turns nothing on, the switch works both ways, and "Not now"
    /// is the last word. Run by scripts/test-smart-answers.sh; FILM_SCREENS keeps a picture of each step.
    func testUnderstand() throws {
        executionTimeAllowance = 600
        let name = "Understand me better", look = dark ? "dark" : "light"
        func shot(_ step: String) {
            pause(1)
            guard let folder = Self.settings["FILM_SCREENS"] else { return }
            try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(folder)/understand-\(look)-\(step).png"))
        }
        func toggle() -> XCUIElement { app.switches[name].firstMatch }
        func isOn(_ on: Bool) { XCTAssertTrue(NSPredicate(format: "value == %@", on ? "1" : "0").evaluate(with: toggle()) || toggle().waitForValue(on ? "1" : "0")) }
        let offer = app.staticTexts["Optional: let an outside AI service read your questions, so Barakah understands them better. It's off now."].firstMatch

        /// Opens the assistant as a person does, without go()'s putting away of every offer.
        func assistant() {
            XCUIDevice.shared.system.open(URL(string: "familyledger://assistant")!); pause(2.5)
            need(app.staticTexts["What would you like to know?"]); pause(1.5)
        }
        /// The page's own demo is offered first, and this only the next time.
        func afterTheDemo() {
            assistant(); XCTAssertFalse(offer.exists)
            app.buttons["Not now"].firstMatch.tap(); pause(1)
            app.buttons["Close"].firstMatch.tap(); pause(1); assistant()
        }

        // Signing in answered every offer for Amina, so this is somebody new to the phone.
        become("yusuf@example.test", "made-up-family-only-2")
        afterTheDemo(); need(offer); shot("1-offer")
        app.buttons["Turn on"].firstMatch.tap(); pause(2)
        need(app.staticTexts.matching(NSPredicate(format: "label CONTAINS %@", "What is sent")).firstMatch); shot("2-notice")
        for part in ["What is hidden first", "What goes as you typed it", "What this never sends", "Which service", "It is your choice", "Asking aloud is separate"] { find(part) }
        for _ in 0..<4 where !(toggle().exists && toggle().isHittable) { down() }
        isOn(false); shot("3-off")
        toggle().switches.firstMatch.tap(); pause(1.5); isOn(true); shot("4-on")
        pause(4); toggle().switches.firstMatch.tap(); pause(1.5); isOn(false)

        // Its answer was kept, so it is not offered again.
        assistant(); XCTAssertFalse(offer.exists)

        // The largest letters.
        app.terminate()
        app.launchArguments += ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]
        app.launch(); face(); pause(3); quiet()
        go("page/understand"); pause(2); shot("5-largest-top")
        for _ in 0..<14 where !(toggle().exists && toggle().isHittable && toggle().frame.maxY < app.frame.height * 0.8) { down(0.5) }
        XCTAssertTrue(toggle().exists); shot("6-largest-switch")

        // Somebody else on this phone is asked for themselves. "Not now" puts it away.
        app.terminate(); app.launchArguments.removeLast(2)
        open(); become("maryam@example.test", "made-up-family-only-3")
        afterTheDemo(); need(offer)
        app.buttons["Not now"].firstMatch.tap(); pause(1)
        XCTAssertFalse(offer.exists)
    }
}

private extension XCUIElement {
    func waitForValue(_ value: String) -> Bool {
        XCTWaiter.wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate(format: "value == %@", value), object: self)], timeout: 8) == .completed
    }
}
