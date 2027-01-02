import XCTest

/// Zakat as it is from 2027 on. In January the other films look at the year before, so each of these goes to the newest first.
final class ZakatFilms: FilmTests {
    private func back() { app.navigationBars.buttons.firstMatch.tap(); touched(); pause(0.9) }
    private func top() { let year = app.buttons["Year before"].firstMatch; for _ in 0..<5 where !(year.exists && year.isHittable) { up(0.45) } }
    private func flip(_ words: String, to on: Bool) {
        find(words)
        let one = need(app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch)
        guard (one.value as? String == "1") != on else { return }
        (one.switches.firstMatch.exists ? one.switches.firstMatch : one).tap(); touched(); pause(2)
    }
    /// The number keys, one at a time, over what was there.
    private func fill(_ field: String, _ digits: String) {
        find(field); focus(need(app.textFields[field].firstMatch)); pause(0.5); amount(digits); pause(0.7)
        let done = app.toolbars.buttons["Done"].firstMatch; if done.exists { done.tap(); pause(0.5) }
    }
    private func sayYes() {
        app.buttons.matching(NSPredicate(format: "label == 'Count my money'")).allElementsBoundByIndex.last { $0.isHittable }?.tap(); touched()
        need(app.staticTexts["How it is worked out"], 20); pause(1)
    }

    /// Off camera: opens the newest year, where this person's Daily counts or does not yet.
    private func open(counting: Bool) {
        go("zakat"); newest(); pause(1.5)
        let counts = app.staticTexts["How it is worked out"].waitForExistence(timeout: 5)
        if counting, !counts {
            find("Count my money"); tap("Count my money"); need(app.navigationBars["Count my money"])
            find("The names of your accounts"); down(); down(); sayYes()
        } else if !counting, counts {
            find("Your Daily counts here"); tap("Your Daily counts here"); find("Take mine out"); tap("Take mine out")
            need(app.alerts.buttons["Take mine out"]).tap(); pause(4)
        }
        top(); pause(0.5)
    }

    func testZakatAssets() {
        open(counting: false); need(app.buttons["Year before"].firstMatch).tap(); pause(1)
        film("zakat-assets") {
            find("Add something you own or owe"); tap("Add something you own or owe")
            step(); find("401(k)"); pause(0.6); tap("401(k)"); pause(0.5)
            step(); amounts("52000")
            tap("Save"); pause(1.2)
            step(); top(); newest(); find("Copy from last year"); tap("Copy from last year"); pause(2); tap("Cancel")
            step(); find("Add something you own or owe"); tap("Add something you own or owe"); find("401(k)"); tap("401(k)"); pause(0.5)
            let tax = app.textFields["e.g. 22"], penalty = app.textFields["e.g. 10"]
            for _ in 0..<4 where !penalty.isHittable { down(0.2) }
            need(tax).tap(); type("22"); need(penalty).tap(); type("10"); pause(1.8)
        }
        tap("Cancel")
    }

    private func amounts(_ digits: String) {
        let field = need(app.textFields.firstMatch)
        field.tap(); pause(0.4)
        if app.keyboards.firstMatch.waitForExistence(timeout: 2) { type(digits) } else { amount(digits) }
        pause(0.8)
    }

    func testZakatMine() {
        open(counting: false)
        film("zakat-mine") {
            find("Count my money"); tap("Count my money"); pause(1); find("The names of your accounts"); down(); down(0.3); sayYes()
            step(); find("Banks and cash"); tap("Banks and cash"); tap("USA"); pause(1.6); back()
            step(); find("New this year"); tap("New this year"); pause(0.8); find("You saved"); pause(1.8); back()
            step(); find("Retirement"); tap("Retirement"); tap("USA"); flip("401(k)", to: true); pause(0.8); back()
            step(); up(0.45); up(0.45); find("Debts"); tap("Debts"); tap("USA"); find("Car Loan"); tap("Car Loan"); need(app.navigationBars["Car Loan"])
            fill("You pay each month in US Dollar", "250"); need(app.buttons["Save"].firstMatch).tap(); touched(); pause(2.6)
        }
        back(); find("Retirement"); tap("Retirement"); tap("USA"); flip("401(k)", to: false)
    }

    func testZakat() {
        open(counting: true); go("dashboard")
        film("zakat") {
            bar("Zakat"); pause(0.8)
            step(); find("Banks and cash"); pause(1); down(0.3); pause(1.4)
            step(); find("Left to give"); pause(2)
            step(); top(); tap("Showing US dollars"); pause(0.8); down(0.4); pause(1.6)
        }
        top(); tap("Showing Indian rupees")
    }

    func testGold() {
        open(counting: true)
        film("gold") {
            find("Gold and silver"); tap("Gold and silver"); find("Add gold"); tap("Add gold")
            step(); fill("Weight in grams", "40"); fill("Grams bought since last Ramadan", "8"); find("Purity"); tap("Purity"); tap("22 karat")
            step(); find("Update the price"); tap("Update the price"); pause(1.6); find("Count, "); tap("Count, "); need(app.navigationBars["How much to count"]); tap("80%"); pause(1); back(); find("Counts for Zakat"); pause(1.8)
        }
        tap("Cancel")
    }

    func testZakatRules() {
        open(counting: true)
        film("zakat-rules") {
            find("Your rules"); pause(1); tap("New money this year")
            step(); find("Least amount (nisab)"); pause(1); find("Shares kept for years"); pause(1.6)
            step(); find("Weights for the nisab"); tap("Hanafi"); pause(0.6); tap("Rounded"); pause(1)
            step(); top(); tap("Count it"); pause(2); back(); find("Worth now, Today’s value"); tap("Worth now, Today’s value"); pause(1.6)
            step(); top(); find("Left to give"); pause(1.8)
        }
        find("What I put in"); tap("What I put in"); pause(2)
        find("New money this year"); tap("New money this year"); tap("Leave it out"); pause(2)
        find("Weights for the nisab"); tap("Rounded"); tap("Hanafi")
    }

    func testCategories() {
        open(counting: true); find("Add something you own or owe")
        film("categories") {
            pause(0.8); tap("Add something you own or owe"); pause(0.9); for _ in 0..<4 { app.swipeUp(velocity: .fast); pause(0.3) }; find("Add a category")
            step(); tap("Add a category"); need(app.alerts.textFields.firstMatch); type("Rare coins"); pause(0.6); app.alerts.buttons["Add"].tap(); pause(1.8)
        }
    }

    func testZakatFreeze() {
        open(counting: true)
        film("zakat-freeze") {
            find("Freeze Zakat"); tap("Freeze Zakat")
            step(); pause(2.4)
            step(); need(app.navigationBars.buttons["Freeze"]).tap(); touched(); pause(2); top(); pause(1.6)
            step(); find("Unfreeze"); tap("Unfreeze"); pause(1.2); need(app.alerts.buttons["Unfreeze"]).tap(); pause(1.6)
        }
    }

    func testZakatDate() {
        open(counting: true)
        film("zakat-date") {
            find("Your rules"); pause(0.6); tap("New money this year"); find("Your zakat date"); pause(0.6)
            step(); tap("Not set"); tap("Islamic calendar"); pause(1.4)
            step(); pause(2.4)
        }
    }
}
