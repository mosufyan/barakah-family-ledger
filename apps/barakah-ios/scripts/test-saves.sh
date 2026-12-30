#!/bin/bash
# The app's own saving code against a small stand-in server: a newer change by someone else is never written over.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cp Barakah/Resources/ledger-core.js "$work/"
{
  cat <<'S'
import CryptoKit
import Foundation

struct Problem: LocalizedError { let words: String; init(_ words: String) { self.words = words }; var errorDescription: String? { words } }

/// One household on a server that turns away a save made on an old version.
@MainActor enum Server {
    struct Failure: LocalizedError { let status: Int; let message: String; let body: Data; var errorDescription: String? { message } }
    static var ledger = "{}", version = 1
    /// Runs before the next save arrives, as another phone would.
    static var meanwhile: [() -> Void] = []
    /// The next save is lost on its way out, and arrives when `late` is called.
    static var lose = false, late: () -> Void = {}
    static var answer: Data { Data("{\"ledger\":\(ledger),\"updatedAt\":\"v\(version)\"}".utf8) }
    static func call(_ path: String, method: String = "GET", json: String = "") throws -> Data {
        guard method == "PUT" else { return answer }
        let body = try JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]
        let sent = String(decoding: try SafeJSON.data(body["ledger"]!), as: UTF8.self), base = body["expectedUpdatedAt"] as! String
        if lose { lose = false; late = { if base == "v\(version)" { ledger = sent; version += 1 } }; throw URLError(.networkConnectionLost) }
        if !meanwhile.isEmpty { meanwhile.removeFirst()() }
        guard base == "v\(version)" else { throw Failure(status: 409, message: "changed", body: answer) }
        ledger = sent; version += 1
        return Data("{\"updatedAt\":\"v\(version)\"}".utf8)
    }
    static func others(add label: String, year: String) {
        let core = LedgerCore(); _ = try! core.load(ledger)
        let done = try! core.apply("{\"yearId\":\"\(year)\",\"action\":\"txn_add\",\"kind\":\"expense\",\"payload\":{\"label\":\"\(label)\",\"amount\":50,\"category\":\"shopping\"}}")
        precondition(done.ok, done.message); ledger = core.json(); version += 1
    }
}

@MainActor final class LedgerStore {
    let core = LedgerCore()
    var saving = false, stale = false, updatedAt = "", ratesSeen = "", years: [String] = [], activeYear = "", year = "2026", revision = 0, saves = 0
    func updateWidgets() {}
    func refresh() async { if let data = try? Server.call("api/ledger") { _ = try? take(data) } }
S
  { echo "import Foundation"; sed -n '/^enum SafeJSON/,/^}/p' Barakah/Server.swift; } >"$work/SafeJSON.swift"
  # The real thing, not a copy: from taking a ledger to making a change ready to send.
  awk '/Takes a newer copy of the ledger/ {on=1} /func signOut\(\) async/ {on=0} on' Barakah/LedgerStore.swift
  echo "}"
  cat <<'S'

@main struct Main {
    @MainActor static func main() async throws {
        var failed = 0, passed = 0
        func check(_ ok: Bool, _ words: String) { if ok { passed += 1 } else { failed += 1; print("✗ \(words)") } }
        func fresh() async -> LedgerStore {
            Server.ledger = #"{"activeYear":"2026","years":{"2024":{"items":[]},"2026":{"items":[]}}}"#; Server.version += 1; Server.meanwhile = []
            Server.others(add: "Rent", year: "2026"); Server.others(add: "Old shoes", year: "2024")
            let store = LedgerStore(); await store.refresh(); return store
        }
        func has(_ label: String) -> Bool { Server.ledger.contains("\"\(label)\"") }
        func add(_ label: String) -> LedgerStore.Change { .add(kind: "expense", label: label, amount: 5, category: "shopping") }

        // Someone saves just before this phone does.
        var store = await fresh()
        Server.meanwhile = [{ Server.others(add: "School", year: "2026") }]
        try await store.save(add("Tea"))
        check(has("Rent") && has("School") && has("Tea"), "both changes are kept")

        // Bringing in one year from Excel while someone else saves in another.
        let file: Data = try {
            let core = LedgerCore(); _ = try core.load(#"{"activeYear":"2024","years":{"2024":{"items":[]}}}"#)
            _ = try core.apply(#"{"yearId":"2024","action":"txn_add","kind":"expense","payload":{"label":"From the file","amount":7,"category":"shopping"}}"#)
            return Workbook.make(try core.wholeExcel(nil))
        }()
        for early in [true, false] {
            store = await fresh()
            if early { Server.others(add: "School", year: "2026") } else { Server.meanwhile = [{ Server.others(add: "School", year: "2026") }] }
            try await store.save(.years(file, ["2024"]))
            check(has("From the file") && !has("Old shoes"), "the chosen year is replaced")
            check(has("Rent") && has("School"), "a year not chosen keeps a change saved \(early ? "before" : "during") the import")
            check(store.core.json().contains("\"School\""), "and this phone shows it")
        }
        // The server filled Daily's totals in and this phone already has them.
        store = await fresh()
        Server.others(add: "School", year: "2026"); await store.refresh()
        try await store.save(.years(file, ["2024"]))
        check(has("School") && has("From the file"), "an import after loading again keeps what was loaded")

        // A save with a lost answer arrives late, between this phone's look and its next save.
        store = await fresh()
        Server.lose = true
        do { try await store.save(add("Tea")); check(false, "a lost answer is told") } catch {}
        let late = Server.late
        Server.meanwhile = [{ late(); Server.others(add: "School", year: "2026") }]
        do { try await store.save(add("Milk")); check(false, "the earlier change is told") } catch { check("\(error.localizedDescription)".contains("saved after all"), "it says the earlier change was saved") }
        check(store.core.json().contains("\"School\"") && store.core.json().contains("\"Tea\""), "this phone shows the newer ledger")
        await store.refresh()
        try await store.save(add("Milk"))
        check(["Rent", "Tea", "School", "Milk"].allSatisfy(has), "the next save keeps all of it")

        // The same change again after a lost answer is not made twice.
        store = await fresh()
        Server.lose = true
        do { try await store.save(add("Tea")) } catch {}
        Server.late()
        try await store.save(add("Tea"))
        check(Server.ledger.components(separatedBy: "\"Tea\"").count == 2, "saved once")
        print("\(passed) passed, \(failed) failed"); exit(failed == 0 ? 0 : 1)
    }
}
S
} > "$work/Saves.swift"
swiftc -enable-bare-slash-regex -parse-as-library -o "$work/saves" "$work/Saves.swift" "$work/SafeJSON.swift" Barakah/LedgerCore.swift Barakah/Workbook.swift Barakah/NativeCipher.swift Shared/*.swift Barakah/Daily/Day.swift Barakah/Daily/DailyBook.swift
"$work/saves"

# Daily, the whole of its own code: turning sharing on after another device added something.
cat > "$work/Daily.swift" <<'S'
import Foundation

@MainActor final class LedgerStore {
    static let shared = LedgerStore()
    struct Core { func total(_ year: String) throws -> (rate: Double, Void) { (90, ()) }; func fixedRates(_ year: Int) -> [Int: [String: Double]] { [:] } }
    let core = Core(), currentYear = "2026"
    func refresh() async {}
    func updateWidgets() {}
}
enum Reminders { struct Kept { var bills: Bool? }; static func saved() -> Kept { Kept() } }

@MainActor enum Server {
    struct Failure: LocalizedError { let status: Int; let message: String; let body: Data; var errorDescription: String? { message } }
    static var book = DailyBook.fresh(), version = 1, down = false
    static func answer() throws -> Data {
        Data("{\"book\":\(String(decoding: try JSONEncoder().encode(book), as: UTF8.self)),\"updatedAt\":\"v\(version)\",\"sharing\":{\"on\":true,\"private\":[],\"log\":[]},\"others\":[],\"people\":[],\"me\":\"me\"}".utf8)
    }
    static func call(_ path: String, method: String = "GET", json: String = "", query: [String: String] = [:]) async throws -> Data {
        guard path == "api/daily" else { throw URLError(.cannotFindHost) }
        if method == "POST" { version += 1; return try answer() }
        if down { throw URLError(.notConnectedToInternet) }
        guard method == "PUT" else { return try answer() }
        struct Sent: Decodable { let book: DailyBook; let expectedUpdatedAt: String? }
        let sent = try JSONDecoder().decode(Sent.self, from: Data(json.utf8))
        guard sent.expectedUpdatedAt == "v\(version)" else { throw Failure(status: 409, message: "changed", body: try answer()) }
        book = sent.book; version += 1
        return Data("{\"updatedAt\":\"v\(version)\"}".utf8)
    }
}

@main struct Main {
    @MainActor static func main() async throws {
        func wallet(_ name: String) throws -> DailyBook.Wallet {
            try JSONDecoder().decode(DailyBook.Wallet.self, from: Data("{\"id\":\"\(name)\",\"name\":\"\(name)\",\"kind\":\"spending\",\"icon\":\"creditcard.fill\",\"color\":\"#3D7A9A\",\"currency\":\"USD\",\"opening\":0,\"inNetWorth\":true,\"archived\":false}".utf8))
        }
        var failed = 0
        for down in [false, true] {
            Server.book = .fresh(); Server.book.wallets = [try wallet("First")]; Server.version += 1; Server.down = false
            let store = DailyStore(); await store.refresh()
            Server.book.wallets.append(try wallet("Website")); Server.version += 1
            Server.down = down
            try await store.share(on: true, hidden: [])
            Server.down = false
            let here = try wallet("Phone")
            try await store.change { $0.wallets.append(here) }
            if Server.book.wallets.map(\.name).sorted() != ["First", "Phone", "Website"] { failed += 1; print("✗ sharing Daily \(down ? "with the newer book not loaded " : "")lost a change: \(Server.book.wallets.map(\.name))") }
        }
        print("Daily sharing: \(2 - failed) passed, \(failed) failed"); exit(failed == 0 ? 0 : 1)
    }
}
S
swiftc -enable-bare-slash-regex -parse-as-library -o "$work/daily" "$work/Daily.swift" "$work/SafeJSON.swift" Barakah/Daily/DailyStore.swift Barakah/Daily/DailyImport.swift Shared/*.swift Barakah/Daily/Day.swift Barakah/Daily/DailyBook.swift
"$work/daily"
