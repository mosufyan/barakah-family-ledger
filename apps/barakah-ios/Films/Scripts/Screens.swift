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
}
