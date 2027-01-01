import XCTest

final class ZakatFilms: FilmTests {
    func testZakat() {
        go("dashboard")
        film("zakat") {
            bar("Zakat"); pause(0.8)
            step(); down(0.4); pause(1.2)
            step(); up(0.45); pause(1.6)
            step(); tap("Showing US dollars"); pause(2)
        }
        tap("Showing Indian rupees")
    }

    func testZakatAssets() {
        go("zakat")
        film("zakat-assets") {
            find("Add something you own or owe"); tap("Add something you own or owe")
            step(); find("401(k)"); pause(0.6); tap("401(k)"); pause(0.5)
            step(); amounts("52000")
            tap("Save"); pause(1.2)
            step(); for _ in 0..<4 { up(0.45) }; newest(); find("Copy from last year"); tap("Copy from last year"); pause(2); tap("Cancel")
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

    func testGold() {
        go("zakat")
        film("gold") {
            find("Add something you own or owe"); tap("Add something you own or owe"); tap("Gold")
            step(); need(app.textFields["Weight in grams"]).tap(); pause(0.4); amount("40"); pause(0.8); tap("Purity"); tap("22 karat")
            step(); find("Price per gram"); tap("Price per gram"); pause(2.4)
        }
    }

    func testZakatRules() {
        go("zakat")
        film("zakat-rules") {
            find("Your rules"); pause(0.6)
            step(); find("Shares kept for years"); pause(2)
            step(); up(0.3); tap("Hanafi"); pause(0.6); tap("Rounded"); pause(1)
            step(); find("Investments count as"); pause(0.8); tap("What you invested"); tap("Today’s worth"); pause(1.4)
            step(); for _ in 0..<5 { up(0.45) }; pause(1.6)
        }
        find("Your rules"); find("Weights for the nisab"); tap("Rounded"); tap("Hanafi")
        find("Investments count as"); tap("Today’s worth"); tap("What you invested")
    }

    func testCategories() {
        go("zakat"); find("Add something you own or owe")
        film("categories") {
            pause(0.8); tap("Add something you own or owe"); pause(0.9); for _ in 0..<4 { app.swipeUp(velocity: .fast); pause(0.3) }; find("Add a category")
            step(); tap("Add a category"); need(app.alerts.textFields.firstMatch); type("Rare coins"); pause(0.6); app.alerts.buttons["Add"].tap(); pause(1.8)
        }
    }

    func testZakatFreeze() {
        go("zakat")
        film("zakat-freeze") {
            find("Freeze Zakat"); tap("Freeze Zakat")
            step(); pause(2.4)
            step(); need(app.navigationBars.buttons["Freeze"]).tap(); pause(2.4)
            step(); find("Unfreeze"); tap("Unfreeze"); pause(1.2); need(app.alerts.buttons["Unfreeze"]).tap(); pause(1.6)
        }
    }

    func testZakatDate() {
        go("zakat")
        film("zakat-date") {
            find("Your zakat date"); pause(0.6)
            step(); tap("Not set"); tap("Islamic calendar"); pause(1.4)
            step(); pause(2.4)
        }
    }
}
