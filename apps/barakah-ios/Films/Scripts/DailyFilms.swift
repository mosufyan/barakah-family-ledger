import XCTest

final class DailyFilms: FilmTests {
    func testDailyStart() {
        go("daily")
        film("daily-start") {
            bar("Wallets"); tap("Add a wallet"); pause(0.5)
            step(); let name = need(app.textFields["Name"]); name.tap(); type("Travel money"); pause(0.5)
            step(); down(0.3); pause(0.8); tap("Save"); pause(1.4)
        }
    }

    func testDailyAdd() {
        go("daily")
        film("daily-add") {
            tap("Add a transaction"); pause(0.5)
            step(); amount("45"); pause(0.6); if app.buttons["Done"].exists { tap("Done") }
            step(); tap("Category"); tap("Groceries"); pause(0.8)
            step(); tap("Date"); tap("Tomorrow"); down(0.25); tap("Schedule"); pause(1.4); tap("Save"); pause(1)
        }
    }

    func testDailyOverview() {
        go("daily")
        film("daily-overview") {
            tap("Overview"); down(0.35); up(0.4)
            step(); tap("Spending"); down(0.45); tap("Food"); pause(1); up(0.45); up(0.4)
            step(); tap("Month before"); pause(0.6); tap("Month before"); pause(0.8)
        }
        tap("Month after"); tap("Month after")
    }

    func testDailyYear() {
        go("daily")
        film("daily-year") {
            tap("Year"); pause(1); find("Rent"); tap("Rent")
            step(); pause(1.4); down(0.3)
            step(); app.navigationBars.buttons.firstMatch.tap(); pause(1); up(0.5); up(0.4); tap("Year before"); pause(1.4)
        }
        tap("Year after")
    }

    func testDailySaved() {
        go("daily")
        film("daily-saved") {
            tap("Year"); find("Whole year by category"); tap("Saved"); up(0.45); up(0.45)
            step(); pause(1.6); down(0.3)
            step(); pause(2); up(0.3)
        }
        find("Whole year by category"); tap("Expenses")
    }

    func testDailyShare() {
        // Off to begin with, also when this is a second take.
        go("page/tools"); find("Sharing"); tap("Sharing"); tap("Only me"); tap("Save"); pause(1)
        go("daily")
        film("daily-share") {
            tap("More"); pause(0.6)
            tap("Daily tools"); find("Sharing"); tap("Sharing")
            step(); tap("People I choose"); find("Share with Yusuf Rahman"); tap("Share with Yusuf Rahman"); find("Can view and edit"); tap("Can view and edit"); pause(1)
            step(); find("Rainy Day Savings"); flip("Rainy Day Savings"); pause(0.6); tap("Save"); pause(1)
            step(); bar("Daily"); tap("Whose Daily"); pause(0.6); tap("Yusuf Rahman's Daily"); pause(1.8)
        }
        tap("Whose Daily"); tap("My Daily")
    }

    func flip(_ words: String) {
        let all = app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch
        need(all)
        let inner = all.switches.firstMatch
        (inner.exists ? inner : all).tap()
        pause(0.8)
    }

    func testDailyBudget() {
        go("daily")
        film("daily-budget") {
            bar("Budget")
            step(); pause(1.4); down(0.4)
            step(); up(0.45); tap("Plan"); down(0.35); pause(1); find("New section"); tap("New section"); pause(1.4)
        }
    }

    func testGivingGoal() {
        go("daily/budget")
        film("giving-goal") {
            find("Set a monthly giving goal"); tap("Set a monthly giving goal")
            step(); let field = need(app.textFields.firstMatch); field.tap(); pause(0.4)
            if app.keyboards.firstMatch.exists { type("300") } else { amount("300") }
            pause(0.5); if app.buttons["Done"].exists { tap("Done") }
            step(); tap("Save"); pause(2)
        }
    }

    func testReceipts() {
        go("daily")
        film("receipts") {
            tap("List"); need(app.textFields.matching(NSPredicate(format: "label BEGINSWITH 'Search ' OR placeholderValue BEGINSWITH 'Search '")).firstMatch).tap(); type("Orphan"); pause(1); tap("Orphan sponsorship")
            step(); find("Add a receipt"); pause(1.8)
            step(); app.buttons.matching(NSPredicate(format: "label CONTAINS[c] 'sponsorship-receipt' OR label BEGINSWITH 'Receipt'")).firstMatch.tap(); pause(6)
        }
    }

    func testDailyWallets() {
        go("daily")
        film("daily-wallets") {
            bar("Wallets"); down(0.3)
            step(); find("Index Funds"); tap("Index Funds"); tap("Edit"); pause(1)
            step(); down(0.3); pause(1.8); tap("Cancel")
            step(); tap("Transfer"); pause(2)
        }
    }

    func testDailyInvest() {
        go("daily/wallets")
        film("daily-invest") {
            step(); find("401(k)"); tap("401(k)"); tap("Add what you put in"); pause(0.8); amount("90000"); pause(0.8); tap("Save"); pause(1.4)
            step(); tap("Update value"); pause(2); tap("Cancel")
            step(); pause(2.4)
        }
    }

    func testDailyEverything() {
        go("daily/wallets")
        film("daily-everything") {
            tap("Show everything"); pause(1.4); tap("Show net worth")
            step(); tap("Show amounts in Indian Rupee"); pause(2.4)
        }
        tap("Show amounts in US Dollar")
    }

    func testDailyRepeat() {
        go("daily")
        film("daily-repeat") {
            tap("Add a transaction"); amount("25"); if app.buttons["Done"].exists { tap("Done") }
            tap("Repeat"); find("Every month"); tap("Every month"); if app.buttons["Done"].exists { tap("Done") }; tap("Save")
            step(); find("Coming up"); pause(1.4)
            step(); tap("More"); pause(0.6); tap("Daily tools"); tap("Repeating"); pause(1.6)
        }
    }

    func testDailyCategories() {
        go("daily")
        film("daily-categories") {
            tap("More"); pause(0.6)
            tap("Daily tools"); pause(0.6)
            step(); tap("Categories"); pause(0.6); down(0.35); up(0.3); tap("Add"); pause(1); tap("New category"); pause(1); tap("Cancel")
            step(); app.navigationBars.buttons.firstMatch.tap(); pause(0.8); find("Settings"); tap("Settings"); down(0.4); pause(1.2)
            step(); find("Family colours"); down(0.3); tap("Family colours"); pause(0.8); tap("Iris"); pause(1.4)
        }
        // The other films show the usual colours.
        tap("Teal"); pause(1)
    }

    func testDailyExport() {
        go("daily")
        film("daily-export") {
            tap("More"); pause(0.6)
            tap("Daily tools"); find("Export"); tap("Export")
            step(); pause(0.6); down(0.35); pause(0.6); find("Net worth"); app.switches["Net worth"].firstMatch.switches.firstMatch.tap(); pause(1); up(0.3)
            step(); app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Make'")).firstMatch.tap(); pause(4)
        }
    }
}
