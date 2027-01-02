import XCTest

/// Zakat on the iPhone from 2027 on, and the years before it, against a made-up family on this Mac.
/// Run by scripts/test-zakat.sh; not a film.
final class ZakatTests: FilmTests {
    private func shot(_ name: String) {
        pause(0.8)
        guard let place = Self.settings["ZAKAT_SHOTS"], !place.isEmpty else { return }
        try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "\(place)/\(name)\(dark ? "-dark" : "").png"))
    }

    private func has(_ words: String) -> XCUIElement { app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", words)).firstMatch }
    private func says(_ words: String, _ seconds: Double = 12, line: UInt = #line) { need(has(words), seconds, line: line) }
    private func gone(_ words: String, line: UInt = #line) { XCTAssertFalse(has(words).exists, "\(words) is still shown", line: line) }
    private func back() { app.navigationBars.buttons.firstMatch.tap(); pause(1) }
    private func top() { for _ in 0..<6 { up(0.45) } }
    private func page(_ row: String, _ title: String? = nil) { find(row); tap(row); need(app.navigationBars[title ?? row]); pause(0.6) }
    /// The line's own words, amount and all.
    private func line(_ name: String) -> String {
        find(name)
        return need(app.descendants(matching: .any).matching(NSPredicate(format: "label BEGINSWITH %@", "\(name), ")).firstMatch).label
    }
    private func flip(_ words: String) {
        find(words)
        let one = need(app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch)
        (one.switches.firstMatch.exists ? one.switches.firstMatch : one).tap(); pause(3)
    }
    private func state(_ words: String) -> String { app.switches.matching(NSPredicate(format: "label BEGINSWITH %@", words)).firstMatch.value as? String ?? "" }
    private func fill(_ field: String, _ digits: String) {
        find(field)
        let box = need(app.textFields[field].firstMatch)
        focus(box)
        pause(0.8)
        // The number already there is chosen first, so the new one takes its place.
        if let old = box.value as? String, old != "0", old.allSatisfy({ $0.isNumber || $0 == "." }) { box.typeKey("a", modifierFlags: .command); pause(0.5) }
        app.typeText(digits); pause(0.6)
        XCTAssertEqual(box.value as? String, digits, field)
        let done = app.toolbars.buttons["Done"].firstMatch; if done.exists { done.tap(); pause(0.5) }
    }

    /// Says yes to sharing, after seeing what is shared.
    private func join() {
        go("zakat")
        find("Count my money"); tap("Count my money")
        need(app.navigationBars["Count my money"]); says("Nothing is shared until you say yes"); says("kept apart from other people’s"); shot("01-what-is-shared")
        find("The names of your accounts"); for _ in 0..<2 { down() }; app.buttons.matching(NSPredicate(format: "label == 'Count my money'")).allElementsBoundByIndex.last { $0.isHittable }?.tap(); pause(1)
        says("How it is worked out", 20); pause(2); top()
    }

    // MARK: A person who counts

    func testMine() {
        join(); shot("02-zakat")
        find("Investments"); shot("03-lines")
        let before = line("Left to give")
        find("In pictures"); shot("04-pictures"); find("Your Zakat day")

        top(); page("Banks and cash"); tap("USA"); says("Everyday Checking"); shot("05-banks")
        gone("Yusuf"); back()
        page("Investments"); tap("USA"); says("Index Funds"); shot("06-investments")
        find("Worth now, Today’s value"); tap("Worth now, Today’s value"); pause(3); up(0.45); says("You put in:"); find("What I put in"); tap("What I put in"); pause(3); back()

        page("New this year"); shot("07-new-this-year")
        find("Money that came in"); find("You saved"); tap("USA"); pause(0.6); shot("08-saved")
        find("New money still with you"); shot("09-still-with-you")
        find("Sent to India"); XCTAssertEqual(state("Sent to India"), "1", "money sent to one’s own country arrived"); flip("Sent to India"); XCTAssertEqual(state("Sent to India"), "0"); flip("Sent to India"); back()

        page("Debts"); tap("USA"); says("Add its monthly payment"); shot("10-debts")
        tap("Car Loan"); need(app.navigationBars["Car Loan"])
        fill("You pay each month in US Dollar", "250"); shot("11-loan"); app.buttons["Save"].tap(); pause(4)
        says("next 12 months"); says("3,000"); back()

        page("Retirement", "Not counted"); tap("USA"); find("401(k)"); shot("12-not-counted")
        flip("401(k)"); XCTAssertEqual(state("401(k)"), "1"); back(); pause(1)
        XCTAssertNotEqual(line("Left to give"), before, "an account that is turned on counts")
        top(); page("Retirement", "Not counted"); tap("USA"); flip("401(k)"); XCTAssertEqual(state("401(k)"), "0"); back()

        // The small second amounts follow the currency shown.
        top(); tap("Showing US dollars"); pause(3)
        page("Banks and cash"); XCTAssertTrue(line("USA").contains("₹"), "USA has its rupees beside it"); tap("USA"); says("Everyday Checking"); shot("16-in-rupees"); back()
        top(); tap("Showing Indian rupees"); pause(3); page("Banks and cash"); XCTAssertFalse(line("USA").contains("₹"), "and not in dollars"); back()

        // This year's new money: left out at first, then counted, and back.
        XCTAssertTrue(line("New this year").contains("\u{2212}"), "new money is taken off")
        page("New money this year", "Your rules"); shot("13-rules")
        tap("Count it"); pause(3); XCTAssertTrue(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Count it,'")).firstMatch.isSelected, "the choice is kept"); back()
        top(); XCTAssertTrue(line("New this year").contains("Counts too"), "it says that it counts"); XCTAssertFalse(line("New this year").contains("\u{2212}"), "and has no minus"); shot("14-new-money-counts")
        page("New money this year", "Your rules"); tap("Leave it out"); pause(3); back()

        find("How this is worked out"); tap("How this is worked out"); down(); says("We add what you have"); shot("15-notes")
        // Out again, and nothing of theirs is left.
        find("Your Daily counts here"); tap("Your Daily counts here"); find("Take mine out"); tap("Take mine out"); need(app.alerts.buttons["Take mine out"]).tap(); pause(4)
        top(); find("Count my money"); gone("How it is worked out")
    }

    func testGold() {
        join(); page("Gold and silver"); shot("20-gold")
        find("Gold"); tap("USA, jewelry"); says("Weight"); shot("21-gold-open")
        find("Change gold"); tap("Change gold"); need(app.navigationBars.buttons["Save"]); pause(2); shot("22-gold-sheet")
        fill("Weight in grams", "90"); fill("Grams bought since last Ramadan", "10"); says("Not counted until next year")
        find("My own price"); tap("My own price"); fill("Your price for a gram", "100"); shot("23-own-price")
        find("Count, "); tap("Count, "); need(app.navigationBars["How much to count"]); tap("80%"); shot("24-percentage")
        fill("Your own percentage", "150"); says("Type a number from 1 to 100"); fill("Your own percentage", "50"); back()
        // 80 grams at $100, half of it.
        find("Counts for Zakat"); says("$4,000.00"); app.navigationBars.buttons["Save"].tap(); pause(4)
        up(0.45); find("Your own prices stay"); find("Gold"); if !has("Bought since last Ramadan").exists { tap("USA, jewelry") }; find("Bought since last Ramadan"); says("50%"); shot("25-gold-changed")

        // A second weight of the same kind is added beside the first.
        find("Add silver"); tap("Add silver"); need(app.navigationBars.buttons["Save"])
        fill("Weight in grams", "100"); find("My own price"); tap("My own price"); fill("Your price for a gram", "2")
        app.navigationBars.buttons["Save"].tap(); pause(4)
        up(0.45); find("Silver"); XCTAssertEqual(app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'USA' AND NOT label CONTAINS 'jewelry'")).count, 2, "two weights of silver")
        back()

        // Something that is not in Daily, and a debt that is not either.
        find("Add something you own or owe"); tap("Add something you own or owe"); find("Cash at home"); tap("Cash at home")
        need(app.textFields.firstMatch).tap(); app.typeText("500"); app.navigationBars.buttons["Save"].tap(); pause(4)
        top(); page("Other things you added"); says("Cash at home"); shot("26-others"); back()
        page("Debts"); find("Add a debt that is not in Daily"); tap("Add a debt that is not in Daily"); gone("Cash at home"); find("Owed to people"); tap("Owed to people")
        need(app.textFields.firstMatch).tap(); app.typeText("200"); app.navigationBars.buttons["Save"].tap(); pause(4)
        up(0.45); find("Debts you added"); back()
    }

    // MARK: Everybody else, and a frozen year

    func testOthers() {
        join()
        find("Freeze Zakat"); tap("Freeze Zakat"); need(app.navigationBars.buttons["Freeze"]).tap(); pause(4)
        top(); says("Frozen"); shot("30-frozen")
        find("Gold and silver"); gone("Add something you own or owe")
        page("Gold and silver"); gone("Change gold"); gone("Add gold"); gone("Update the price"); back()
        page("Retirement", "Not counted"); tap("USA"); find("401(k)")
        XCTAssertFalse(app.switches.matching(NSPredicate(format: "label BEGINSWITH '401(k)'")).firstMatch.isEnabled, "a frozen year has no switches to turn"); back()
        find("Unfreeze"); tap("Unfreeze"); need(app.alerts.buttons["Unfreeze"]).tap(); pause(4)

        become("maryam@example.test", "made-up-family-only-3"); go("zakat")
        says("How it is worked out", 20); shot("31-viewer")
        gone("Count my money"); gone("Freeze Zakat"); gone("Add something you own or owe")
        page("Banks and cash"); says("Only the person whose Daily it is"); gone("Everyday Checking"); gone("Add cash that is not in Daily"); shot("32-viewer-banks"); back()
        page("Gold and silver"); gone("Change gold"); back()
        page("Debts"); tap("USA"); says("Loans"); gone("Car Loan"); back()
        gone("Retirement")
    }

    /// 2026 and before look and work as they did.
    func testEarlier() {
        join()
        tap("Year before"); pause(1.5); gone("How it is worked out"); gone("Count my money"); says("What counts"); shot("40-year-2026")
        find("Gold jewelry"); tap("Gold jewelry"); need(app.navigationBars.buttons["Save"]); gone("Bought since last Ramadan"); gone("My own price"); shot("41-gold-2026"); tap("Cancel")
        find("What you owe"); find("Your rules"); find("Investments count as"); find("Earlier years that count"); shot("42-rules-2026"); gone("New money this year")
        top(); tap("Year after"); pause(1.5); says("How it is worked out")
    }
}
