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
        go("daily")
        film("roles") {
            tap("More"); pause(0.6)
            find("People"); tap("People")
            step(); pause(1); find("Roles and limits"); tap("Roles and limits"); pause(1.6); down(0.5); pause(1)
            step(); down(0.4); pause(1.8)
        }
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

    func testCategories() {
        go("daily")
        film("categories") {
            tap("More"); pause(0.6)
            find("Years and categories"); tap("Years and categories")
            step(); find("Add a category"); tap("Add a category")
            step(); let name = need(app.alerts.textFields.firstMatch); type("Quran class"); _ = name; pause(0.6); app.alerts.buttons["Add"].tap(); pause(1.4)
        }
    }

    func testExchangeRate() {
        go("more")
        film("exchange-rate") {
            find("Currencies and rates"); tap("Currencies and rates")
            step(); tap("Indian Rupee"); pause(1.6); tap("Cancel")
            step(); tap("Freeze"); pause(2.2)
        }
        tap("Unfreeze")
    }

    func testActivity() {
        go("daily")
        film("activity") {
            tap("More"); pause(0.6)
            find("Activity"); tap("Activity")
            step(); down(0.3); up(0.3)
            step(); tap("Money"); pause(1.6); tap("All")
            step(); tap("Me"); pause(0.8); tap("Others"); pause(0.8)
        }
    }

    func testReports() {
        go("daily")
        film("reports") {
            tap("More"); pause(0.6)
            find("Reports and backup"); tap("Reports and backup")
            step(); pause(0.8); down(0.55); pause(1.6); up(0.5); pause(0.4)
            step(); tap("Make the PDF"); pause(5)
        }
    }

    func testYearInvest() {
        go("dashboard")
        film("year-invest") {
            tap("Transactions"); tap("🇺🇸 USA"); kind("Invest")
            step(); find("529 plan, $2,400"); tap("529 plan, $2,400"); pause(1.4)
            step(); tap("Don’t count"); pause(1.8); tap("Cancel"); pause(0.8)
            step(); find("Today’s worth, Everyone"); tap("Today’s worth, Everyone"); pause(1.4); tap("Done"); pause(1.8)
        }
    }
}
