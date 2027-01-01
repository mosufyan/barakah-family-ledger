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
            step(); down(0.3); pause(1.6); tap("Save"); pause(0.8)
        }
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
            step(); for _ in 0..<5 { up(0.45) }; pause(1.6)
        }
        find("Your rules"); find("Weights for the nisab"); tap("Rounded"); tap("Hanafi")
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
