import XCTest

/// The assistant, safety, this phone, and the owner's pages.
final class AppFilms: FilmTests {
    private var words: XCUIElement { need(app.textViews.firstMatch.exists ? app.textViews.firstMatch : app.textFields.firstMatch) }

    private func say(_ text: String) {
        focus(words); type(text); pause(0.4)
        need(app.buttons["Send"].firstMatch).tap()
        pause(2.6)
    }

    private func clear() { let new = app.buttons["New conversation"].firstMatch; if new.exists, new.isEnabled { new.tap(); pause(1) } }

    func testAsk() {
        go("daily")
        film("ask") {
            tap("Ask Barakah")
            step(); say("How much did we spend last month?"); pause(1.4)
            step(); say("Analyse my last 3 months and show where I can save"); pause(1.4); down(0.4); pause(1.4)
        }
        clear()
    }

    func testAssistantLedger() {
        go("assistant")
        film("assistant-ledger") {
            say("Add an investment of 48 dollars in gold")
            step(); pause(2.2)
            step(); tap("Confirm"); face(); pause(2)
            step(); say("Delete the gold investment"); pause(2)
        }
        clear()
    }

    func testAssistantDaily() {
        go("assistant")
        film("assistant-daily") {
            say("Add 12 dollars for pizza yesterday")
            step(); pause(1.2); tap("Confirm"); face(); pause(2)
            step(); say("Delete the pizza from yesterday"); pause(2)
        }
        clear()
    }

    func testPlanAhead() {
        go("assistant")
        film("plan-ahead") {
            say("How am I doing with my money?"); pause(2)
            step(); say("I want to save 12000 for Hajj in 2 years"); pause(2.4)
            step(); say("Create a budget from my last 6 months"); pause(1); tap("In the USA"); touched(); pause(2.6)
        }
        clear()
    }

    func testBackup() {
        go("daily")
        film("backup") {
            tap("More"); pause(0.6)
            find("Reports and backup"); tap("Reports and backup"); tap("Export everything")
            step(); let password = need(app.secureTextFields.firstMatch); password.tap(); type("olive-river-lamp-27"); pause(1.4)
            step(); tap("Cancel"); find("Import a file"); tap("Import a file"); pause(1.6)
            // The file picker opens where it was last; the made-up file is on the phone itself.
            let file = app.cells.matching(NSPredicate(format: "label CONTAINS 'budget-app'")).firstMatch
            if !file.waitForExistence(timeout: 3) { for place in ["Browse", "On My iPhone"] { let one = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", place)).allElementsBoundByIndex.last { $0.isHittable }; one?.tap(); pause(1.2) } }
            _ = need(file); pause(1.8)
        }
    }

    func testDevices() {
        go("daily")
        film("devices") {
            tap("More"); pause(0.6)
            find("Sign-in and security"); tap("Sign-in and security")
            step(); find("Sign out of every device"); tap("Sign out of every device"); pause(1)
            step(); pause(2)
        }
        app.alerts.buttons["Cancel"].tap()
    }

    func testAlerts() {
        go("more")
        // Off to begin with, so the film shows it being turned on.
        find("When someone changes Family")
        if app.switches.matching(NSPredicate(format: "label BEGINSWITH 'When someone changes Family'")).firstMatch.value as? String == "1" { flip("When someone changes Family"); pause(1) }
        up(0.4); up(0.4); up(0.4)
        film("alerts") {
            find("Notifications on this phone"); pause(0.4)
            step(); down(0.2); pause(1.4); let one = app.switches.allElementsBoundByIndex.last { $0.isHittable }; if let one { (one.switches.firstMatch.exists ? one.switches.firstMatch : one).tap() }; pause(1); if home.buttons["Allow"].exists { home.buttons["Allow"].tap() }
            step(); down(0.25); pause(1.6)
        }
    }

    func testLook() {
        // The other films fix the look as they open the app, and nothing chosen on screen can change that.
        app.launchArguments.removeAll { $0 == "-look" || $0 == "phone" }
        app.launch(); pause(1); face(); need(app.tabBars.buttons["Family"])
        go("daily")
        film("look") {
            tap("More"); pause(0.6)
            find("Appearance"); tap("Appearance")
            step(); tap(dark ? "Light" : "Dark"); pause(1.6); tap("Appearance"); tap(dark ? "Dark" : "Light"); pause(1.2)
        }
        tap("Appearance"); tap("Same as phone")
    }

    func testFaceID() {
        go("more")
        find("Lock with Face ID")
        if app.switches.matching(NSPredicate(format: "label BEGINSWITH 'Lock with Face ID'")).firstMatch.value as? String == "1" { flip("Lock with Face ID"); face(); pause(1.5) }
        up(0.4); up(0.4)
        film("faceid") {
            find("Lock with Face ID"); pause(0.4)
            step(); flip("Lock with Face ID"); face(); pause(1.8)
            step(); XCUIDevice.shared.press(.home); pause(1.2); app.activate(); pause(1.6); face(); pause(1.6)
        }
        // Off again, so no later film meets the lock.
        find("Lock with Face ID"); flip("Lock with Face ID"); face(); pause(1.5)
    }

    private func flip(_ words: String) {
        let all = need(app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch)
        (all.switches.firstMatch.exists ? all.switches.firstMatch : all).tap()
        pause(0.6)
    }

    func testPhoto() {
        go("daily")
        film("photo") {
            tap("More"); pause(0.6)
            find("People"); tap("People"); tap("Your photo"); pause(0.6)
            step(); tap("Choose a photo"); pause(2)
            let photo = app.images.matching(NSPredicate(format: "label BEGINSWITH 'Photo'")).firstMatch
            if photo.waitForExistence(timeout: 8) { photo.tap(); pause(2.4) }
        }
    }

    func testInvite() {
        go("daily")
        film("invite") {
            tap("More"); pause(0.6)
            find("People"); tap("People"); tap("Invite someone")
            step(); app.textFields["Email"].tap(); type("bilal\(dark ? "2" : "")@example.test\n"); pause(0.8); 
            // Not the word beside someone on the page behind, which would put the form away.
            let role = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Editor'")).firstMatch
            for _ in 0..<4 where !role.isHittable { down(0.2) }
            role.tap(); touched(); pause(1.2)
            step(); tap("Send"); pause(2.2)
        }
    }

    func testManagePeople() {
        go("daily")
        film("manage-people") {
            tap("More"); pause(0.6)
            find("People"); tap("People"); tap("Options for Yusuf Rahman")
            step(); tap("Make Viewer"); pause(1); need(app.alerts.buttons["Make Viewer"]).tap(); touched(); pause(2)
            step(); tap("Options for Maryam Rahman"); pause(1.4); tap("Sign out their devices"); pause(1.8); need(app.alerts.buttons["Back"]).tap(); pause(0.6)
        }
        tap("Options for Yusuf Rahman"); tap("Make Editor"); app.alerts.buttons["Make Editor"].tap(); pause(1)
    }

    func testSecureShare() {
        go("page/exports")
        film("secure-share") {
            app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Make'")).firstMatch.tap(); pause(5); tap("Share securely")
            step(); let who = need(app.textFields["name@example.com"].exists ? app.textFields["name@example.com"] : app.textFields.firstMatch); who.tap(); type("teacher@example.test\n"); pause(1)
            step(); tap("Send link by email"); let sent = app.staticTexts["Sent"]; for _ in 0..<6 where !sent.exists { face(); pause(0.8) }; need(sent); pause(2)
        }
    }

    func testSharedFiles() {
        go("daily")
        film("shared-files") {
            tap("More"); pause(0.6)
            find("Shared files"); tap("Shared files"); pause(1.4)
            step(); tap("Stop sharing"); pause(0.8); need(app.alerts.buttons["Stop sharing"]).tap(); touched(); pause(1.8)
        }
    }

    func testAppOwnerHelp() {
        go("daily")
        film("app-owner-help") {
            tap("More"); pause(0.6)
            find("Barakah admin"); tap("Barakah admin")
            tap("Give access"); pause(1)
            step(); tap("Next"); pause(1); tap("Allow"); pause(1.6)
            step(); pause(1.8); tap("Stop"); pause(1.4)
        }
    }

    func testMessages() {
        go("daily")
        film("messages") {
            tap("More"); pause(0.6)
            find("Chats with you"); tap("Chats with you"); app.cells.firstMatch.tap(); pause(1)
            step(); need(app.textFields["Message"]).tap(); type("Yes, I will add it tonight."); tap("Send"); pause(0.8)
            step(); tap("Options"); pause(0.8); tap("Close chat"); pause(1.4)
        }
    }

    func testAssistantControls() {
        go("daily")
        film("assistant-controls") {
            tap("More"); pause(0.6)
            find("Assistant access"); tap("Assistant access")
            step(); tap("Viewers"); pause(1.8); let one = app.switches.allElementsBoundByIndex.first { $0.isHittable && $0.isEnabled }; if let one { (one.switches.firstMatch.exists ? one.switches.firstMatch : one).tap() }; pause(1); app.navigationBars.buttons.firstMatch.tap(); pause(0.8)
            step(); tap("Save"); pause(1.6)
        }
    }

    func testHealth() {
        go("daily")
        film("health") {
            tap("More"); pause(0.6)
            find("Sign-in activity"); tap("Sign-in activity"); pause(0.8)
            step(); down(0.3); pause(1.6)
        }
    }

    func testWidgets() {
        go("more")
        film("widgets") {
            XCUIDevice.shared.press(.home); pause(1)
            home.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.72)).press(forDuration: 1.6); pause(0.8)
            need(home.buttons["Edit"].firstMatch).tap(); pause(0.8); need(home.buttons["Add Widget"].firstMatch).tap(); pause(1)
            step(); need(home.searchFields.firstMatch).tap(); for letter in "Barakah" { home.typeText(String(letter)) }; pause(1); home.staticTexts["Barakah"].firstMatch.tap(); pause(4)
            step(); app.activate(); pause(1); face(); pause(1); go("more"); find("Show amounts in widgets"); pause(1)
            step(); go("daily/add/expense"); pause(1.4)
        }
    }
}
