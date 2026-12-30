#!/bin/bash
# The passkey question and answer, checked on the Mac without the app.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
cat > "$work/main.swift" <<'S'
import Foundation
var failed = 0, passed = 0
func check(_ ok: Bool, _ words: String) { if ok { passed += 1 } else { failed += 1; print("✗ \(words)") } }
for size in 0..<300 {
    let data = Data((0..<size).map { _ in UInt8.random(in: 0...255) }), text = data.base64URL
    check(!text.contains { "+/=".contains($0) }, "web-safe letters only")
    check(size == 0 || Data(base64URL: text) == data, "\(size) bytes come back the same")
}
for bad in ["", "a", "a b", "ab+/", "ab==", "ab\n", "é", "😀"] { check(Data(base64URL: bad) == nil, "“\(bad)” is refused") }
func question(_ text: String) -> PasskeyQuestion? { try? JSONDecoder().decode(PasskeyQuestion.self, from: Data(text.utf8)) }
let adding = question(#"{"ok":true,"token":"t","options":{"challenge":"AQID","rp":{"name":"Barakah","id":"made-up.example"},"user":{"id":"bWU","name":"x@example.test","displayName":"X"},"excludeCredentials":[{"id":"BAU","type":"public-key"},{"id":"!"}],"timeout":300000},"page":{"asked":"made-up","mark":"ab"}}"#)
check(adding?.site == "made-up.example" && adding?.challenge == Data([1, 2, 3]) && adding?.person == Data("me".utf8) && adding?.known == [Data([4, 5])], "a question for adding")
let signing = question(#"{"token":"t","options":{"challenge":"AQID","rpId":"made-up.example","allowCredentials":[],"userVerification":"required"}}"#)
check(signing?.site == "made-up.example" && signing?.person == nil && signing?.known == [], "a question for signing in")
check(question(#"{"options":{"challenge":"AQID"}}"#) == nil && question("[]") == nil, "a broken question is refused")
let one = Data([251, 255]), signed = PasskeyAnswer.signed(id: one, clientData: one, authenticator: one, signature: one, person: one)
check(signed["id"] as? String == "-_8" && signed["rawId"] as? String == "-_8" && signed["type"] as? String == "public-key", "an answer's id")
check((signed["response"] as? [String: String])?.keys.sorted() == ["authenticatorData", "clientDataJSON", "signature", "userHandle"], "an answer for signing in")
let added = PasskeyAnswer.added(id: one, clientData: one, attestation: one)
check((added["response"] as? [String: Any])?.keys.sorted() == ["attestationObject", "clientDataJSON", "transports"] && JSONSerialization.isValidJSONObject(added), "an answer for adding")
let home = URL(string: "https://made-up.example/")!
func said(_ url: URL?) -> [String: Any]? { url?.fragment.flatMap { Data(base64URL: $0) }.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } }
let toAdd = PasskeyPage.address(home, adding!, adding: true), toSign = PasskeyPage.address(home, signing!, adding: false)
check(toAdd?.absoluteString.hasPrefix("https://made-up.example/passkey-app.html#") == true && toAdd?.query == nil, "the page's address, with the question after the #")
check(said(toAdd)?["do"] as? String == "add" && said(toAdd)?["asked"] as? String == "made-up" && said(toAdd)?["mark"] as? String == "ab" && said(toAdd)?.count == 3, "what the page is told when adding")
check(said(toSign)?.keys.sorted() == ["challenge", "do"], "what the page is told when signing in")
check([toAdd, toSign].allSatisfy { !(String(data: Data(base64URL: $0!.fragment!)!, encoding: .utf8)!.contains("token")) }, "the server's token stays in the app")
check(PasskeyPage.address(home, signing!, adding: true) == nil, "no adding without the server's own request")
func back(_ body: String) -> URL { URL(string: "familyledger://passkey#" + Data(body.utf8).base64URL)! }
let good = #"{"id":"AQ","rawId":"AQ","type":"public-key","response":{"signature":"AQ"},"clientExtensionResults":{}}"#
check((PasskeyPage.answer(back(good))?["response"] as? [String: String]) == ["signature": "AQ"], "the page's answer")
for bad in ["{}", "[]", "null", #"{"id":1,"type":"public-key","response":{}}"#, #"{"id":"AQ","type":"other","response":{}}"#, #"{"id":"AQ","type":"public-key","response":"x"}"#] { check(PasskeyPage.answer(back(bad)) == nil, "\(bad) is refused") }
for bad in ["https://passkey#e30", "familyledger://daily#e30", "familyledger://passkey", "familyledger://passkey#%7B", "familyledger://passkey?x=1"] { check(PasskeyPage.answer(URL(string: bad)!) == nil, "\(bad) is refused") }
check(PasskeyPage.answer(URL(string: "familyledger://passkey#" + String(repeating: "A", count: 60_000))!) == nil, "an answer too long is refused")
check(passkeyName(for: "iPhone", among: []) == "iPhone", "the first name")
check(passkeyName(for: "iPhone", among: ["iphone", "iPhone 2", "iPad"]) == "iPhone 3", "a free name")
print("\(passed) passed, \(failed) failed")
exit(failed == 0 ? 0 : 1)
S
swiftc -o "$work/passkeys" "$work/main.swift" Barakah/PasskeyWords.swift
"$work/passkeys"
