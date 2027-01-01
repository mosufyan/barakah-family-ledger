import XCTest

/// Start here, and Family.
final class FamilyFilms: FilmTests {
    private func kind(_ name: String) { tap(name) }

    func testDashboard() {
        go("daily")
        film("dashboard") {
            bar("Family")
            step(); tap("🇮🇳 India"); tap("All countries")
            step(); tap("Year before"); tap("Year after")
            step(); tap("Expenses"); pause(1.5)
        }
    }

    func testRoles() {
        go("more")
        film("roles") {
            find("People"); tap("People")
            step(); pause(1); find("Roles and limits"); tap("Roles and limits"); pause(1.6); down(0.5); pause(1)
            step(); down(0.4); pause(1.8)
        }
    }

    func testAddEntry() {
        go("dashboard")
        film("add-entry") {
            tap("Transactions"); tap("🇺🇸 USA"); kind("Fixed")
            step(); tap("Add"); pause(0.6)
            step(); fixedForm("48", "Gym")
        }
    }

    private func fixedForm(_ money: String, _ name: String) {
        let first = need(app.textFields.firstMatch); first.tap(); type(money)
        let words = need(app.textFields["Description"]); words.tap(); type(name); pause(0.6)
        tap("Save"); pause(1)
    }

    func testFindEntry() {
        go("dashboard")
        film("find-entry") {
            tap("Transactions"); tap("All countries"); kind("Expenses")
            step(); down(0.45); down(0.45); pause(0.8)
            step(); find("By category"); tap("By category"); down(0.4); tap("Food"); pause(1.2); up(0.4); up(0.4); up(0.4)
            step(); tap("Year before"); pause(1.2)
        }
    }

    func testChangeEntry() {
        go("daily")
        film("change-entry") {
            tap("List"); down(0.45); tap("Fresh Basket"); pause(0.6)
            step(); let note = need(app.textFields.element(boundBy: 1)); for _ in 0..<3 where !app.keyboards.firstMatch.exists { note.coordinate(withNormalizedOffset: .init(dx: 0.96, dy: 0.5)).tap(); pause(0.8) }; type(" market"); pause(0.6); tap("Save"); pause(0.8)
            step(); tap("Fresh Basket"); down(0.5); down(0.4); pause(1.4)
        }
    }

    func testBringYear() {
        go("transactions/fixed")
        film("bring-year") {
            tap("🇺🇸 USA"); tap("Bring from an earlier year")
            step(); tap("Gardener"); pause(0.8); tap("Gardener"); pause(0.8)
            step(); find("Copy the amounts too"); app.switches["Copy the amounts too"].firstMatch.switches.firstMatch.tap(); pause(1); tap("Bring"); pause(1)
        }
    }

    func testCategories() {
        go("more")
        film("categories") {
            find("Years and categories"); tap("Years and categories")
            step(); find("Add a category"); tap("Add a category")
            step(); let name = need(app.alerts.textFields.firstMatch); type("Quran class"); _ = name; pause(0.6); app.alerts.buttons["Add"].tap(); pause(1.4)
        }
    }

    func testExchangeRate() {
        go("dashboard")
        film("exchange-rate") {
            bar("Family"); find("Rates"); pause(0.5)
            step(); tap("Change the rate"); pause(1.6); tap("Cancel")
            step(); tap("Freeze"); pause(2.2)
        }
        tap("Unfreeze")
    }

    func testActivity() {
        go("more")
        film("activity") {
            find("Activity"); tap("Activity")
            step(); down(0.3); up(0.3)
            step(); tap("Money"); pause(1.6); tap("All")
            step(); tap("Me"); pause(0.8); tap("Others"); pause(0.8)
        }
    }

    func testReports() {
        go("more")
        film("reports") {
            find("Reports and backup"); tap("Reports and backup")
            step(); pause(0.8); down(0.55); pause(1.6); up(0.5); pause(0.4)
            step(); tap("Make the PDF"); pause(5)
        }
    }

    func testYearInvest() {
        go("dashboard")
        film("year-invest") {
            tap("Transactions"); tap("🇺🇸 USA"); kind("Invest")
            step(); find("Chosen by you"); tap("Chosen by you"); pause(1); tap("Choose them myself"); pause(1.4)
            step(); tap("Pick from Daily"); pause(1.2); app.cells.element(boundBy: 1).tap(); pause(0.8); tap("Add 1"); pause(1.4)
            step(); tap("Add investment"); pause(2.4)
        }
    }
}
