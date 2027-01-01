#!/bin/bash
# How the app reads an assistant answer into sentences, figures and charts, checked on the Mac without a simulator.
set -euo pipefail
cd "$(dirname "$0")/.."
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
# The reading only: what draws it needs an iPhone.
awk '/^struct AnswerView/ { exit } { print }' Barakah/Answer.swift > "$work/Answer.swift"
cat > "$work/main.swift" <<'S'
import Foundation
var failed = 0, passed = 0
func check(_ ok: Bool, _ words: String) { if ok { passed += 1 } else { failed += 1; print("✗ \(words)") } }
func ring(_ text: String) -> [String] { Answer(text).parts.compactMap { if case .ring(_, let all) = $0 { return all.map { "\($0.label) \($0.shown)" } } else { return nil } }.first ?? [] }
func figures(_ text: String) -> [String] { Answer(text).parts.flatMap { part -> [String] in if case .figures(let all) = part { return all.map { "\($0.label) \($0.value)" } } else { return [] } } }
func words(_ text: String) -> String { Answer(text).parts.compactMap { if case .text(let one) = $0 { return one } else { return nil } }.joined(separator: "\n") }

let pie = "```mermaid\npie showData title Where it went\n\"Rent\" : 7050\n\"Groceries\" : 2354.04\n```"
let analysis = "You spent **$9,404.04** in all.\n\n\(pie)\n\n### What went up\n- **Groceries:** $784.68 a month, up $147.81\n- **Car costs:** $260.00 a month, new"
check(ring(analysis) == ["Rent $7,050.00", "Groceries $2,354.04"], "a slice shows its own amount, never another list's: \(ring(analysis))")
check(figures(analysis) == ["Groceries $784.68 a month, up $147.81", "Car costs $260.00 a month, new"], "the other list stays whole: \(figures(analysis))")
check(words(analysis).contains("**What went up**") && !words(analysis).contains("#"), "a heading is bold, with no marks")
check(ring("You spent ₹9,404.\n\(pie)") == ["Rent ₹7,050.00", "Groceries ₹2,354.04"], "the currency comes from the sentence when no list says it")
check(ring("$5 is ₹425.\n\(pie)").allSatisfy { !$0.contains("$") && !$0.contains("₹") }, "two currencies: neither is guessed")
let listed = "You spent $9,404.04.\n- **Rent:** $7,050.00 (75%)\n- **Groceries:** $2,354.04 (25%)\n\(pie)"
check(ring(listed) == ["Rent $7,050.00", "Groceries $2,354.04"] && figures(listed).isEmpty, "a list that the ring shows is not written twice: \(figures(listed))")
let usual = "You keep a lot.\n- **Rent:** $7,050 a month, 75% of income\n- **Groceries:** $2,354 a month, 25%\n\(pie)"
check(ring(usual) == ["Rent $7,050", "Groceries $2,354"], "only the amount stands beside a ring: \(ring(usual))")
check(figures(usual).count == 2, "a line that says more than the ring stays in its list")
check(!words("### **Where a usual month goes**\nRent").contains("****"), "a heading that is bold already is bold once")
print("\(passed) passed, \(failed) failed"); exit(failed == 0 ? 0 : 1)
S
swiftc -enable-bare-slash-regex -o "$work/answer" "$work/Answer.swift" "$work/main.swift"
"$work/answer"
