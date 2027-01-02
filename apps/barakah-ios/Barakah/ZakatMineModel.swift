import SwiftUI

/// The signed-in person's own accounts behind Zakat, from the server, and one choice at a time.
@MainActor final class ZakatMineModel: ObservableObject {
    @Published private(set) var detail: ZakatMine.Detail?
    @Published private(set) var busy = false
    /// Why the accounts could not be read. The household's totals are on the page either way.
    @Published private(set) var failed: String?
    @Published private(set) var saves = 0
    @Published var problem: String?
    @Published var notice: String?
    /// A switch moves at once, and back if the server says no.
    @Published private var waiting: [String: Bool] = [:]
    private var whose: String?, year = 0, currency = "USD"
    /// Counts up when another year, person or currency is opened, so a late answer never lands there.
    private var turn = 0

    /// - Parameter member: nil for someone whose Daily never counts, such as a Viewer.
    func open(_ member: String?, _ year: Int, _ currency: String) async {
        turn += 1
        let mine = turn
        if whose != member || self.year != year || self.currency != currency { (detail, failed, waiting) = (nil, nil, [:]) }
        (whose, self.year, self.currency) = (member, year, currency)
        guard member != nil, year >= ZakatMine.firstYear, !busy else { return }
        do {
            let answer = try await send(nil, year, currency)
            guard mine == turn else { return }
            (detail, failed) = (answer.zakat, nil)
        } catch is CancellationError {} catch let failure as Server.Failure where failure.status == 400 || failure.status == 403 {
            // No Daily yet, somebody who never counts, or a website from before this: there is nothing to show.
            if mine == turn { (detail, failed) = (nil, nil) }
        } catch {
            guard mine == turn, !Task.isCancelled else { return }
            failed = Self.words(error)
        }
    }

    func isOn(_ id: String, _ now: Bool) -> Bool { waiting[id] ?? now }

    /// - Parameter moves: the switches this turns, by wallet.
    func choose(_ choice: ZakatMine.Choice, moves: [String: Bool] = [:], done: @escaping () -> Void = {}) {
        guard !busy else { return }
        busy = true
        waiting = moves
        let mine = turn, year = year, currency = currency
        Task {
            do {
                let answer = try await send(choice, year, currency)
                if mine == turn { detail = answer.zakat }
                notice = answer.familyNote
                // Daily's version has moved, and the household's Zakat with it.
                await DailyStore.shared.refresh()
                await LedgerStore.shared.refresh()
                saves += 1
                done()
            } catch is CancellationError {} catch { problem = Self.words(error) }
            waiting = [:]
            busy = false
            // Another year or currency was opened while this was saved, and had to wait for it.
            if mine != turn { await open(whose, self.year, self.currency) }
        }
    }

    private func send(_ choice: ZakatMine.Choice?, _ year: Int, _ currency: String) async throws -> ZakatMine.Answer {
        let json = String(decoding: try SafeJSON.data(ZakatMine.body(year: year, today: "\(Day.today)", currency: currency, choice)), as: UTF8.self)
        return try JSONDecoder().decode(ZakatMine.Answer.self, from: try await Server.call("api/daily", method: "POST", json: json))
    }

    private static func words(_ error: Error) -> String {
        if error is DecodingError { return DailyStore.needsNewest }
        if error is URLError { return "Check your connection, then try again." }
        return error.localizedDescription
    }
}
