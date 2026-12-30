#!/bin/bash
# Locks files with the iPhone's code and opens them with the website's, and the other way round.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cat > "$work/main.swift" <<'S'
import Foundation
struct Case: Codable { var id, key, salt, body, password, name, type, data: String }
let way = CommandLine.arguments[1], file = URL(fileURLWithPath: CommandLine.arguments[2])
if way == "lock" {
    let cases = try (0..<200).map { i -> Case in
        let data = Data((0..<(i * 53)).map { _ in UInt8.random(in: 0...255) }), password = i % 20 == 0 ? "Ünïcode ﬁ \(i) زكاة" : "", name = "ملف \(i) 🧾.pdf"
        let made = try ShareLock(name: name, type: "application/pdf", data: data, password: password)
        return Case(id: made.id, key: made.key, salt: made.salt, body: made.body, password: password, name: name, type: "application/pdf", data: data.base64EncodedString())
    }
    try JSONEncoder().encode(cases).write(to: file)
    try JSONEncoder().encode(try (0..<10).map { try BackupLock(Data("{\"ledger\":{\"years\":{\"\($0)\":\"زكاة ₹\"}}}".utf8), password: "Ünïcode ﬁ \($0)") }).write(to: file.appendingPathExtension("backup"))
} else {
    let cases = try JSONDecoder().decode([Case].self, from: Data(contentsOf: file))
    for c in cases {
        let got = try ShareLock.open(id: c.id, key: c.key, salt: c.salt, body: c.body, password: c.password)
        guard got.name == c.name, got.type == c.type, got.data == Data(base64Encoded: c.data) else { fatalError("differs") }
        if (try? ShareLock.open(id: c.id, key: c.key, salt: c.salt, body: c.body, password: c.password + "x")) != nil { fatalError("a wrong password opened it") }
    }
    print("The iPhone opened \(cases.count) files from the website")
    let backups = try JSONDecoder().decode([BackupLock].self, from: Data(contentsOf: file.appendingPathExtension("backup")))
    for (i, b) in backups.enumerated() {
        guard String(decoding: try b.open(password: "pässwörd ﬁ \(i)"), as: UTF8.self) == "{\"ledger\":{\"years\":{\"\(i)\":\"زكاة ₹\"}}}" else { fatalError("a backup differs") }
        if (try? b.open(password: "pässwörd")) != nil { fatalError("a wrong password opened a backup") }
    }
    print("The iPhone opened \(backups.count) backups from the website")
}
S
swiftc -O -o "$work/share" "$work/main.swift" Barakah/ShareLock.swift
"$work/share" lock "$work/swift.json"
cat > "$work/share.mjs" <<J
import { readFileSync, writeFileSync } from "node:fs";
import { deepStrictEqual as same } from "node:assert";
import { lockFile, unlockFile, toBase64 } from "$PWD/../barakah-web/src/share/crypto.js";
import { lockBackup, openBackup } from "$PWD/../barakah-web/src/backupLock.js";
const content = (i) => ({ ledger: { years: { [i]: "زكاة ₹" } } });
const backups = JSON.parse(readFileSync("$work/swift.json.backup"));
for (const [i, b] of backups.entries()) same(await openBackup(b, "Ünïcode ﬁ " + i), content(i));
console.log("The website opened " + backups.length + " backups from the iPhone");
writeFileSync("$work/js.json.backup", JSON.stringify(await Promise.all(backups.map(async (_, i) => JSON.parse(await lockBackup(content(i), "pässwörd ﬁ " + i))))));
const cases = JSON.parse(readFileSync("$work/swift.json"));
for (const c of cases) {
  const got = await unlockFile(c);
  same([got.name, got.type, toBase64(got.data)], [c.name, c.type, c.data]);
}
console.log("The website opened " + cases.length + " files from the iPhone");
const out = [];
for (let i = 0; i < 200; i++) {
  const file = { name: "Zakat " + i + " ₹.csv", type: "text/csv", data: crypto.getRandomValues(new Uint8Array(i * 41)), password: i % 20 ? "" : "pässwörd ﬁ " + i };
  out.push({ ...(await lockFile(file)), ...file, data: toBase64(file.data) });
}
writeFileSync("$work/js.json", JSON.stringify(out));
J
node "$work/share.mjs"
"$work/share" open "$work/js.json"
