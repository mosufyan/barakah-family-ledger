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
typealias DailyProblem = Problem

/// One household on a server that turns away a save made on an old version.
@MainActor enum Server {
    struct Failure: LocalizedError { let status: Int; let message: String; let body: Data; var errorDescription: String? { message } }
    static var ledger = "{}", version = 1
    /// Runs before the next save arrives, as another phone would.
    static var meanwhile: [() -> Void] = []
    /// Years whose Zakat it does not take, as for one that is frozen, and who froze one.
    static var keeps: [String] = [], seen = ""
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
        seen = sent
        if keeps.isEmpty {
            // Who froze it is written by the server.
            ledger = sent.replacingOccurrences(of: "\"zakatFrozen\":{", with: "\"zakatFrozen\":{\"by\":\"Amina\",")
        } else if !sent.contains("\"Tea\"") { /* only the Zakat part differed */ } else { ledger = sent }
        version += 1
        return Data("{\"updatedAt\":\"v\(version)\"\(keeps.isEmpty ? "" : ",\"zakatKept\":[\"\(keeps[0])\"]")}".utf8)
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
    var currentYear: String { years.filter { $0 <= "2026" }.max() ?? activeYear }
    func updateWidgets() {}
    func refresh() async { if let data = try? Server.call("api/ledger") { _ = try? take(data) } }
S
  { echo "import Foundation"; sed -n '/^enum SafeJSON/,/^}/p' Barakah/Server.swift; } >"$work/SafeJSON.swift"
  # LedgerCore reads the roles too. Only the words are needed here, not the pages that show them.
  { echo "import Foundation"; sed -n '/^struct GoodToKnow: Decodable/,/^}/p' Barakah/RoleViews.swift | sed '/@MainActor static/d'; } >"$work/GoodToKnow.swift"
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

        // Family's old fixed costs are shown nowhere, and no save, by whoever, changes them.
        let old = #"{"activeYear":"2026","homes":["US","IN","AE"],"years":{"2026":{"items":[],"usaFixed":[{"id":"g1","label":"Costco","amount":120,"category":"fixed"}],"indiaFixed":[{"id":"f1","label":"Parents","amount":25000,"category":"family"}],"more":{"AE":{"expense":[],"income":[],"invest":[],"fixed":[{"id":"e1","label":"Dubai rent","amount":3000,"category":"rent"}],"monthlyInvest":0}}}}}"#
        func fixed(_ json: String, _ year: String = "2026") -> [String: [[String: Any]]] {
            let years = (try! JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any])["years"] as! [String: Any], one = years[year] as? [String: Any] ?? [:]
            let more = (one["more"] as? [String: Any])?["AE"] as? [String: Any]
            return ["US": one["usaFixed"] as? [[String: Any]] ?? [], "IN": one["indiaFixed"] as? [[String: Any]] ?? [], "AE": more?["fixed"] as? [[String: Any]] ?? []]
        }
        func told(_ json: String, _ year: String = "2026") -> String {
            fixed(json, year).sorted { $0.key < $1.key }.flatMap { country, rows in rows.map { "\(country) \($0["id"]!) \($0["label"]!) \($0["amount"]!) \($0["category"]!)" } }.joined(separator: ", ")
        }
        let whole = "AE e1 Dubai rent 3000 rent, IN f1 Parents 25000 family, US g1 Costco 120 fixed"
        check(told(old) == whole, "the test reads the old list")
        Server.ledger = old; Server.version += 1; Server.meanwhile = [{ Server.others(add: "School", year: "2026") }]
        store = LedgerStore(); await store.refresh()
        try await store.save(add("Tea"))
        check(has("Tea") && has("School") && told(Server.ledger) == whole, "saves here and by someone else keep them: \(told(Server.ledger))")
        try await store.save(.ledger("year_add", ["yearId": "2027"]))
        check(Server.ledger.contains("\"2027\"") && told(Server.ledger, "2027") == "", "a new year starts without them: \(told(Server.ledger, "2027"))")
        check(told(Server.ledger) == whole, "and the year before keeps its own")

        // What the page "Repeating" offers from them.
        var book = DailyBook.fresh()
        book.wallets = [.init(id: "us", name: "Everyday", currency: .usd), .init(id: "in", name: "Hyderabad", currency: .inr)]
        let today = Day("2026-12-31")!
        if let offer = store.core.oldFixed(book, today: today) {
            check(offer.year == "2026" && offer.first == "2027-01-01" && offer.lines.count == 3, "the latest year holding any, from next month")
            func one(_ name: String) -> OldFixed.Line? { offer.lines.first { $0.name == name } }
            check(one("Costco")?.amount == 10 && one("Costco")?.wallets == ["us"], "the USA's were for a year, so a month is a twelfth")
            check(one("Parents")?.amount == 25000 && one("Parents")?.wallets == ["in"], "India's were for a month already")
            check(one("Dubai rent")?.wallets == [], "no wallet with that money yet")
            check(offer.words == "3 you can make repeating", offer.words)
            let picks = ["Costco", "Parents"].compactMap(one).map { OldFixed.Pick($0, first: offer.first, today: today) }
            let count = book.makeRepeating(picks, today: today)
            check(count == 2 && book.bills.count == 2 && book.entries.isEmpty, "both repeat, with nothing for the past")
            check(store.core.oldFixed(book, today: today)?.lines.map(\.name) == ["Dubai rent"], "what repeats now is not offered again")
            check(told(store.core.json()) == whole, "and Family's list is as it was")
        } else { check(false, "the app's core answers oldFixed") }

        // Zakat: freezing, what it then refuses, and unfreezing.
        func typed(_ amount: Double) -> LedgerStore.Change { .ledger("zakat_asset_add", ["category": "cash", "label": "Cash", "amount": amount, "currency": "USD", "country": "US", "notes": ""]) }
        func zakat(_ store: LedgerStore, _ year: String = "2026") throws -> LedgerCore.Zakat { try store.core.zakat(year, currency: "USD") }
        store = await fresh()
        check(try zakat(store, "2024").canFreeze == false && zakat(store, "2024").freeze == nil, "a year without figures cannot be frozen")
        try await store.save(typed(4000))
        var now = try zakat(store)
        check(now.canFreeze == true && now.freeze?.gapWord == "Left" && now.freeze?.equal == false && now.frozen == nil, "a year with figures can")
        check(now.investBy == "invested", "what was invested is the usual")
        let due = now.due
        try await store.save(.ledger("zakat_freeze", ["settled": true, "today": "2026-12-31"]))
        now = try zakat(store)
        check(now.frozen?.settled == true && now.frozen?.line == "Frozen on 31 December 2026 by Amina", "the phone shows who froze it: \(now.frozen?.line ?? "nothing")")
        check(now.due == due && now.left == "$0" && now.canFreeze == false && now.frozen?.changed == false, "due stays and nothing is left: \(now.due) \(now.left)")
        do { try await store.save(typed(900)); check(false, "a frozen year refuses a change") }
        catch { check(error.localizedDescription == "Zakat for 2026 is frozen, so it can’t change. Only the household owner can unfreeze it.", "a frozen year says why: \(error.localizedDescription)") }
        try await store.save(.add(kind: "expense", label: "Given", amount: 30, category: "zakat"))
        now = try zakat(store)
        check(has("Given") && now.due == due && now.paid.isEmpty && now.frozen?.changed == true && now.frozen?.changes.isEmpty == false, "Family goes on, the frozen figures stay and it says what changed")
        try await store.save(.ledger("zakat_unfreeze", [:]))
        now = try zakat(store)
        check(Server.seen.contains("\"zakatFrozen\":null") && now.frozen == nil && !now.paid.isEmpty, "unfreezing is sent, and Zakat follows the records again")

        // The server keeps a year's Zakat as it was.
        Server.keeps = ["2026"]
        do { try await store.save(.ledger("zakat_rules", ["nisab": "", "standard": "hanafi", "pricePerGram": 0, "pricedOn": "", "solar": true, "longTerm": 100])); check(false, "a Zakat change that was not taken is told") }
        catch { check(error.localizedDescription == "Zakat for 2026 was not changed. It is frozen, or its figures changed just now. Look again.", "in these words: \(error.localizedDescription)") }
        check(try zakat(store).due == now.due && !store.saving, "and this phone shows the server's figures again")
        do { try await store.save(add("Tea")) } catch { check(false, "another change is saved without an error, so nobody makes it twice") }
        check(has("Tea") && store.core.json().contains("\"Tea\""), "and stays")
        Server.keeps = []

        // Copying last year's typed rows.
        store = await fresh()
        try await store.save(.ledger("year_add", ["yearId": "2025"]))
        try await store.save(.ledger("zakat_asset_add", ["category": "gold", "label": "Gold", "amount": 1500, "currency": "USD", "country": "US", "notes": "", "grams": 20, "liveRatePerGram": 75, "karat": "24"] as [String: Any]), year: "2025")
        guard let copy = try zakat(store).copy, let row = copy.rows.first else { check(false, "last year's rows are offered"); exit(1) }
        check(copy.from == "2025" && row.metal == "gold" && row.detail.hasPrefix("20 g"), "gold keeps its weight: \(row.detail)")
        do { try await store.save(.ledger("zakat_copy", ["ids": [row.id], "prices": [String: Double]()]), year: "2026"); check(false, "gold needs today's price") } catch { check(error.localizedDescription == "Today’s price must be looked up first.", "it says the price is missing") }
        try await store.save(.ledger("zakat_copy", ["ids": [row.id], "prices": ["gold": 100.0]]), year: "2026")
        now = try zakat(store)
        check(now.assets.first { $0.category == "gold" }?.amount == 2000 && now.copy == nil, "priced again, once")

        // Zakat from 2027 on, from the same rules as the website: a made-up person who said yes.
        let asked = #"{"activeYear":"2027","homes":["US","IN"],"years":{"2026":{"items":[],"zakatAssets":[{"id":"g","category":"gold","label":"Gold","grams":100,"karat":"24","liveRatePerGram":50,"adjustedRatePerGram":40,"adjustPercent":80,"amount":4000,"currency":"USD","country":"US","manual":true}]},"2027":{"items":[]}},"zakatMoney":{"2027":{"amina":{"year":2027,"from":"2026-02-18","to":"2027-02-07","day":"2027-02-08","on":"2027-01-01","homes":{"US":{"cash":20000,"invest":{"stocks":{"worth":9000,"put":6000,"added":1000}},"debts":{"cards":{"owed":500,"off":500}},"flow":{"in":8000,"out":3000,"away":1000,"cross":0,"fresh":4000}}}}}}}"#
        func year27() async -> LedgerStore { Server.ledger = asked; Server.version += 1; let store = LedgerStore(); store.year = "2027"; await store.refresh(); store.year = "2027"; return store }
        func zakat27(_ store: LedgerStore, _ year: String = "2027") throws -> LedgerCore.Zakat { try store.core.zakat(year, currency: "USD") }
        store = await year27()
        now = try zakat27(store)
        guard let said = now.savings else { check(false, "2027 counts what people have"); print("\(passed) passed, \(failed) failed"); exit(1) }
        check(said.byWorth == false && !said.countsNew && said.newWays != nil && said.ways != nil, "what was put in counts and new money waits, until somebody chooses otherwise")
        check(said.fresh.savedBy?.first?.value.hasPrefix("$5,000") == true && said.metals.gold == said.metals.total, "what each country saved, and gold by itself")
        check(said.metals.rows.first?.from == "2026" && now.assets.contains { $0.carried == true && $0.isThere && !$0.manual }, "gold carries over from the year before")
        check(!said.about.main.isEmpty && said.about.diagrams.counts.count > 3 && said.about.diagrams.year.count == 3, "the notes and the pictures come with it")
        check(try zakat27(store, "2026").privateNote == said.about.private && !said.about.private.isEmpty, "the privacy words are there before anybody says yes")
        check(try zakat27(store, "2026").savings == nil, "2026 is worked out as before")
        let before = try [store.core.zakat("2026", currency: "USD").due, store.core.zakat("2026", currency: "INR").due]

        // The switch for this year's new money.
        var rules = now.rules; rules.newMoney = "count"
        try await store.save(.ledger("zakat_rules", rules.payload), year: "2027")
        var turned = try zakat27(store)
        check(turned.savings?.countsNew == true && turned.due == said.newWays?.count && turned.due != now.due, "counting it makes the Zakat that was shown beside it")
        check(turned.savings?.fresh.total == said.fresh.total && turned.savings?.fresh.off?.contains(where: { ("1"..."9").contains($0) }) == false, "there is as much new money, and none is taken off")
        rules = turned.rules; rules.investBy = "worth"; rules.newMoney = nil
        try await store.save(.ledger("zakat_rules", rules.payload), year: "2027")
        turned = try zakat27(store)
        check(turned.savings?.countsNew == true && turned.savings?.byWorth == true, "a choice that is not sent stays")
        rules = turned.rules; rules.newMoney = "out"; rules.investBy = "invested"
        try await store.save(.ledger("zakat_rules", rules.payload), year: "2027")
        check(try zakat27(store).due == now.due, "and back again is the same Zakat as at first")

        // Gold: changed, added beside, priced and deleted.
        guard let gold = now.assets.first(where: { $0.category == "gold" && $0.isThere }) else { check(false, "the gold is there"); exit(1) }
        let edit: [String: Any] = ["id": gold.saved, "category": "gold", "label": "Gold", "amount": 4500.0, "currency": "USD", "country": "US", "notes": "", "grams": 100.0, "newGrams": 10.0, "ownPrice": true, "liveRatePerGram": 100.0, "adjustedRatePerGram": 50.0, "adjustPercent": 50.0, "karat": "24"]
        try await store.save(.ledger("zakat_asset_edit", edit), year: "2027")
        var weights = try zakat27(store).savings?.metals.rows ?? []
        check(weights.count == 1 && weights[0].ownPrice && weights[0].newGrams == 10 && weights[0].percent == 50 && weights[0].counts.hasPrefix("$4,500"), "its first change makes it this year’s own, not a second one")
        var second = edit; second["id"] = nil; second["another"] = true; second["ownPrice"] = false; second["country"] = "IN"
        try await store.save(.ledger("zakat_asset_add", second), year: "2027")
        try await store.save(.ledger("zakat_prices", ["prices": ["gold": 200.0]]), year: "2027")
        weights = try zakat27(store).savings?.metals.rows ?? []
        check(weights.count == 2 && weights.map(\.ownPrice) == [true, false] && weights[0].counts.hasPrefix("$4,500") && weights[1].counts.hasPrefix("$9,000"), "a second is kept beside it, and the live price leaves one’s own alone: \(weights.map(\.counts))")
        for row in weights { try await store.save(.ledger("zakat_asset_delete", ["id": row.id, "category": "gold"]), year: "2027") }
        check(try zakat27(store).savings?.metals.gold?.contains(where: { ("1"..."9").contains($0) }) == false, "deleted gold does not come back from the year before")
        check(try [store.core.zakat("2026", currency: "USD").due, store.core.zakat("2026", currency: "INR").due] == before, "and 2026 never moved")
        // An answer from before this has none of it.
        check(try JSONDecoder().decode(LedgerCore.Zakat.Rules.self, from: Data(#"{"nisab":"","standard":"hanafi","pricePerGram":0,"pricedOn":"","solar":false,"longTerm":100}"#.utf8)).newMoney == nil, "older rules still read")
        print("\(passed) passed, \(failed) failed"); exit(failed == 0 ? 0 : 1)
    }
}
S
} > "$work/Saves.swift"
swiftc -enable-bare-slash-regex -parse-as-library -o "$work/saves" "$work/Saves.swift" "$work/SafeJSON.swift" "$work/GoodToKnow.swift" Barakah/LedgerCore.swift Barakah/Workbook.swift Barakah/NativeCipher.swift Barakah/InvestCount.swift Shared/*.swift Barakah/Daily/Day.swift Barakah/Daily/DailyBook.swift Barakah/Daily/OldFixed.swift Barakah/Daily/OldCategories.swift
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
struct Problem: LocalizedError { let words: String; init(_ words: String) { self.words = words }; var errorDescription: String? { words } }
enum Reminders { struct Kept { var bills: Bool? }; static func saved() -> Kept { Kept() } }

@MainActor enum Server {
    struct Failure: LocalizedError { let status: Int; let message: String; let body: Data; var errorDescription: String? { message } }
    static var book = DailyBook.fresh(), version = 1, down = false
    /// The website as it was before sharing person by person: no `people` or `everyone` in its answers, and neither is read.
    static var old = false
    /// Turned back to the older website between this phone's look and its request.
    static var turnsOld = false
    static var on = true, everyone = "null", listed = "[]", posts: [[String: Any]] = [], calls = 0, wait = 0.0
    static func answer() throws -> Data {
        let sharing = "\"on\":\(on),\"private\":[],\"log\":[]" + (old ? "" : ",\"everyone\":\(everyone),\"people\":\(listed)")
        return try answer(sharing)
    }
    static func answer(_ sharing: String) throws -> Data {
        Data("{\"book\":\(String(decoding: try JSONEncoder().encode(book), as: UTF8.self)),\"updatedAt\":\"v\(version)\",\"sharing\":{\(sharing)},\"others\":[],\"people\":[],\"me\":\"me\"}".utf8)
    }
    static func call(_ path: String, method: String = "GET", json: String = "", query: [String: String] = [:]) async throws -> Data {
        guard path == "api/daily" else { throw URLError(.cannotFindHost) }
        calls += 1
        if method == "POST" {
            if turnsOld { (old, turnsOld) = (true, false) }
            let sent = try JSONSerialization.jsonObject(with: Data(json.utf8)) as! [String: Any]
            posts.append(sent)
            if old {
                guard let turned = sent["on"] as? Bool else { throw Failure(status: 400, message: "Something went wrong sending that. Try again.", body: Data()) }
                on = turned
            }
            version += 1; return try answer()
        }
        if down { throw URLError(.notConnectedToInternet) }
        if query["of"] != nil { return Data("{\"book\":\(String(decoding: try JSONEncoder().encode(DailyBook.fresh()), as: UTF8.self)),\"updatedAt\":\"o1\",\"of\":{\"id\":\"omar\",\"name\":\"Omar\",\"canEdit\":true},\"log\":[],\"people\":[],\"others\":[]}".utf8) }
        if method == "PUT", wait > 0 { try? await Task.sleep(for: .seconds(wait)) }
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
        var passed = 2 - failed
        func check(_ ok: Bool, _ words: String) { if ok { passed += 1 } else { failed += 1; print("✗ \(words)") } }
        func start(old: Bool, on: Bool = true) async -> DailyStore {
            (Server.old, Server.turnsOld, Server.on, Server.everyone, Server.listed, Server.posts) = (old, false, on, "null", "[]", [])
            Server.book = .fresh(); Server.book.wallets = [try! wallet("First")]; Server.version += 1
            let store = DailyStore(); await store.refresh(); return store
        }
        /// The words it stops with, and that nothing at all went out.
        func refused(_ store: DailyStore, on: Bool, _ who: DailyStore.Who, _ words: String) async {
            let before = Server.calls
            do { try await store.share(on: on, hidden: [], who: who); check(false, "\(words): not refused") }
            catch { check(error.localizedDescription == DailyStore.needsNewest, "\(words): \(error.localizedDescription)") }
            check(Server.calls == before && Server.posts.isEmpty, "\(words): something was sent")
        }

        // The website that is live before this one.
        var store = await start(old: true)
        check(store.sharing.isOld && store.sharing.everyone == .init(edit: true) && store.seenBy == "Everyone", "an older website that shares means everyone")
        await refused(store, on: true, .init(people: [.init(id: "omar")]), "one person to view")
        await refused(store, on: true, .init(people: [.init(id: "omar", edit: true)]), "one person to edit")
        await refused(store, on: true, .init(everyone: .init(edit: false)), "everyone to view")
        await refused(store, on: true, .init(everyone: nil, people: []), "on for nobody named")
        try await store.share(on: true, hidden: [], who: .init(everyone: .init(edit: true)))
        check(Server.posts.count == 1 && Server.on, "everyone, view and edit is sent")
        try await store.share(on: false, hidden: [], who: .init())
        check(Server.posts.last?["on"] as? Bool == false && !store.sharing.on && store.seenBy == "Only you", "turning it off is sent")
        for on in [true, false] {
            store = await start(old: true)
            Server.on = on // changed on another device since
            try await store.share(on: true, hidden: ["First"])
            check(Server.posts.last?["on"] as? Bool == on && Server.on == on, "a private wallet leaves sharing \(on ? "on" : "off")")
        }
        store = await start(old: true, on: false)
        check(store.seenBy == "Only you", "off is off on an older website")
        await refused(store, on: true, .init(people: [.init(id: "omar")]), "one person, from off")

        // Nothing loaded yet: nothing is sent.
        let early = DailyStore(), calls = Server.calls
        do { try await early.share(on: false, hidden: [], who: .init()); check(false, "sharing before loading is refused") } catch { check(Server.calls == calls, "nothing goes out before loading") }

        // The newest website.
        store = await start(old: false)
        Server.listed = #"[{"id":"omar","edit":false}]"#
        try await store.share(on: true, hidden: [], who: .init(people: [.init(id: "omar")]))
        check(!store.sharing.isOld && (Server.posts.last?["people"] as? [Any])?.count == 1, "one person is sent to the newest website")
        try await store.share(on: true, hidden: ["First"])
        check(Server.posts.last?["on"] == nil, "a private wallet leaves sharing alone there")
        // Put back to the older one in between: closed again.
        store = await start(old: false, on: false); Server.turnsOld = true
        do { try await store.share(on: true, hidden: [], who: .init(people: [.init(id: "omar")])); check(false, "an older answer is told") } catch {}
        check(!Server.on && Server.posts.last?["on"] as? Bool == false, "and nobody is left with access")

        // Two quick changes, then someone else's Daily at once.
        store = await start(old: false); Server.wait = 0.2
        for name in ["Tea", "Milk"] { let one = try wallet(name); try store.changeNow { $0.put(one) } }
        await store.visit(.init(id: "omar", name: "Omar"))
        check(Server.book.wallets.map(\.name).sorted() == ["First", "Milk", "Tea"], "both quick changes are saved before a switch: \(Server.book.wallets.map(\.name))")
        check(store.whose?.id == "omar" && store.unsaved == nil, "and the other Daily opens")
        // No answer: it says so, never drops the change without a word.
        Server.wait = 0; await store.goHome(); DailyStore.patience = 0.2; Server.wait = 1
        let slow = try wallet("Slow"); try store.changeNow { $0.put(slow) }
        await store.goHome()
        await store.visit(.init(id: "omar", name: "Omar"))
        check(store.unsaved?.contains("may not be saved") == true, "a change that could not be saved is told")

        // Someone else's Daily that cannot open leaves a way back to one's own ("My Daily" on that page).
        Server.wait = 0; DailyStore.patience = 10; store = await start(old: false); Server.down = true
        await store.visit(.init(id: "omar", name: "Omar"))
        if case .failed = store.phase { check(!store.isOwn, "it stays on theirs, so the page can offer My Daily") } else { check(false, "a Daily that cannot open says so") }
        Server.down = false; await store.visit(nil)
        check(store.isOwn && store.phase == .ready && store.book.wallets.map(\.name) == ["First"], "My Daily opens one's own again")

        // The household, the admin's access and roles, as the older website answers.
        let home = try JSONDecoder().decode(Household.self, from: Data(#"{"name":"Home","paused":"","grant":{"until":"2999-01-01T00:00:00.000Z"}}"#.utf8))
        check(!home.isNewest && home.shownHelp?.family?.on == true && home.shownHelp?.family?.can == "totals" && home.shownHelp?.asks.isEmpty == true, "the admin's access shows from the older grant")
        let read = try JSONDecoder().decode(Household.GrantRead.self, from: Data(#"{"ok":true,"grant":null}"#.utf8))
        check(read.help == nil && read.shown.family == nil, "no grant reads as closed")
        let both = try JSONDecoder().decode(Household.GrantRead.self, from: Data(#"{"ok":true,"grant":{"until":"2999-01-01T00:00:00.000Z"},"help":{"family":null,"daily":{"can":"view","until":null},"asks":[]}}"#.utf8))
        check(both.shown.family == nil && both.shown.daily?.on == true, "the newest website's own words win")
        let core = LedgerCore(); _ = try core.load("{}")
        let roles = core.goodToKnow()
        check(roles.offered(newest: false).map(\.id).sorted() == ["editor", "viewer"], "Contributor is not offered on an older website")
        check(roles.offered(newest: true).map(\.id) == roles.given, "every role is offered on the newest")
        let invited = try JSONDecoder().decode(Said.self, from: Data(#"{"ok":true,"emailed":true,"invite":{"id":"1","email":"a@example.com","role":"viewer","name":"","expiresAt":"2999-01-01"}}"#.utf8))
        check(invited.otherRole(than: "contributor")?.contains("a Viewer, not a Contributor") == true && invited.otherRole(than: "viewer") == nil, "another role than asked for is said")
        let changed = try JSONDecoder().decode(Said.self, from: Data(#"{"ok":true,"action":"set-role","member":{"id":"1","email":"a@example.com","role":"editor"},"message":"Done"}"#.utf8))
        check(changed.otherRole(than: "editor") == nil && changed.otherRole(than: "contributor") != nil, "and for a person already here")
        print("Daily sharing: \(passed) passed, \(failed) failed"); exit(failed == 0 ? 0 : 1)
    }
}
S
# The real answers' shapes, cut from the app.
{ sed -n '/^    struct Household: Decodable/,/^    }/p' Barakah/LedgerStore.swift; sed -n '/^    struct Said: Decodable/,/^    }/p;/^    struct JoinLink: Identifiable/p' Barakah/PeopleView.swift; } | { echo "import Foundation"; cat; } >"$work/Shapes.swift"
{ echo "import Foundation"; sed -n '/^struct GoodToKnow: Decodable/,/^}/p' Barakah/RoleViews.swift | sed '/@MainActor static/d'; } >"$work/GoodToKnow.swift"
# A command has no notifications to plan.
sed 's/^        reminding.async {/        if false {/' Barakah/Daily/DailyStore.swift >"$work/DailyStore.swift"
swiftc -enable-bare-slash-regex -parse-as-library -o "$work/daily" "$work/Daily.swift" "$work/Shapes.swift" "$work/GoodToKnow.swift" Barakah/LedgerCore.swift Barakah/Workbook.swift Barakah/NativeCipher.swift "$work/SafeJSON.swift" "$work/DailyStore.swift" Barakah/Daily/DailyImport.swift Shared/*.swift Barakah/Daily/Day.swift Barakah/Daily/DailyBook.swift Barakah/PageColours.swift Barakah/InvestCount.swift Barakah/Daily/OldFixed.swift Barakah/Daily/OldCategories.swift
"$work/daily"
