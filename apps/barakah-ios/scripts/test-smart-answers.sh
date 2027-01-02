#!/bin/bash
# "Understand me better", checked on the Mac without the app: what the server says is read the same way, an older
# website hides it, and the words are the website's own.
#   scripts/test-smart-answers.sh              only that
#   scripts/test-smart-answers.sh light|dark   also the real app in a simulator, against a made-up household on this Mac.
#                                              APP, FILM_PORT and FILM_WORK as in films.sh; SHOTS=<folder> keeps pictures.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
(cd ../barakah-web && node --input-type=module -e '
import { NOTICE, NOTICE_VERSION, servicesInUse } from "./lib/smartAnswers.js";
const services = servicesInUse({ chatProvider: "claude", chatFallbackEnabled: true }, { grok: true, claude: true });
console.log(JSON.stringify({ ok: true, on: false, askAgain: false, available: true, services, notice: { version: NOTICE_VERSION, ...NOTICE } }));
') > "$work/real.json"
cat > "$work/main.swift" <<'S'
import Foundation
var failed = 0, passed = 0
func check(_ ok: Bool, _ words: String) { if ok { passed += 1 } else { failed += 1; print("✗ \(words)") } }
let real = try! Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let web = try! String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8), offer = try! String(contentsOfFile: CommandLine.arguments[3], encoding: .utf8)
let view = try! String(contentsOfFile: "Barakah/SmartAnswersView.swift", encoding: .utf8), icons = try! String(contentsOfFile: "Barakah/GuidesView.swift", encoding: .utf8)
func changed(_ change: (inout [String: Any]) -> Void) -> SmartChoice? {
    var all = try! JSONSerialization.jsonObject(with: real) as! [String: Any]; change(&all)
    return SmartChoice.read(try! JSONSerialization.data(withJSONObject: all))
}
let off = SmartChoice.read(real)!
check(off.notice.parts.count >= 6 && off.notice.parts.allSatisfy { !$0.title.isEmpty && !$0.words.isEmpty }, "the server's notice is read")
check(off.now == "Now: Claude, with Grok as the backup.", "both services are named")
check(changed { $0["services"] = [["id": "grok", "name": "Grok", "by": "xAI"]] }?.now == "Now: Grok.", "one service is named")
check(off.words(of: off.notice.parts.first { $0.id == "service" }!).hasSuffix(off.now) && off.words(of: off.notice.parts[0]) == off.notice.parts[0].words, "the service in use is said in its own part")
for part in off.notice.parts where !part.icon.contains(".") && part.icon != "sparkles" { check(icons.contains("\"\(part.icon)\": \""), "an icon for \(part.icon)") }
for old in ["", "null", "[]", "{}", "<!doctype html><p>Barakah</p>", #"{"ok":true}"#, #"{"on":"true","askAgain":false,"available":true,"services":[],"notice":{}}"#] { check(SmartChoice.read(Data(old.utf8)) == nil, "“\(old)” hides it") }
check(changed { $0["on"] = 1.5 } == nil && changed { $0["on"] = "yes" } == nil, "on is true or false, nothing else")
check(off.offered(answered: nil) && off.offered(answered: "0-grok") && !off.offered(answered: off.notice.version), "offered once for each notice")
check(changed { $0["on"] = true }?.offered(answered: nil) == false && changed { $0["available"] = false }?.offered(answered: nil) == false, "not offered when on, or where the household lacks it")
let yes = off.asking(true)
check(yes["on"] as? Bool == true && yes["notice"] as? String == off.notice.version && yes.count == 2, "a yes says which notice it is for")
check(web.contains(off.state) && web.contains(changed { $0["on"] = true }!.state), "the switch's words are the website's")
for words in ["Your household does not have this", "The Barakah admin decides that. ", "You turned it on before, so it works again if they bring it back.", "The assistant works without it.", "Turn it off"] { check(web.contains(words) && view.contains(words), "both say “\(words)”") }
for words in ["Optional: let an outside AI service read your questions, so Barakah understands them better. It's off now.", "Turn on", "Not now"] { check(offer.contains(words) && view.contains(words), "both offers say “\(words)”") }
print("\(passed) right, \(failed) wrong"); exit(failed == 0 ? 0 : 1)
S
swiftc -o "$work/check" "$work/main.swift" Barakah/SmartAnswerWords.swift
"$work/check" "$work/real.json" ../barakah-web/src/settings/understand.js ../barakah-web/src/assistant/understandOffer.js
[ -n "${1:-}" ] || exit 0
TEST_RUNNER_FILM_SCREENS=${SHOTS:-$work} NO_RECORDING=1 LONGEST=600 bash scripts/films.sh "$1" testUnderstand && ok=0 || ok=1
xcrun simctl shutdown "Barakah Films $1" 2>/dev/null || true
exit $ok
