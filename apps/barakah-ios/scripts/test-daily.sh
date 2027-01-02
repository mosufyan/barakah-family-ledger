#!/bin/sh
# Checks Daily's calculations on the Mac, without a simulator.
set -e
cd "$(dirname "$0")/.."
out=$(mktemp -d)
trap 'rm -rf "$out"' EXIT
swiftc -enable-bare-slash-regex -o "$out/daily" Shared/Countries.swift Shared/Sky.swift Shared/Snapshot.swift Barakah/Daily/Day.swift Barakah/Daily/DailyBook.swift Barakah/Daily/OldFixed.swift Barakah/Daily/OldCategories.swift Barakah/Daily/TransferRate.swift Barakah/PageColours.swift Barakah/InvestCount.swift Barakah/ZakatMine.swift Barakah/Daily/DailyImport.swift Barakah/AppOwnerRules.swift Barakah/ConsoleRules.swift Barakah/Links.swift Barakah/AssistantThread.swift Shared/Biometry.swift tests/main.swift
"$out/daily"
node scripts/check-console.mjs
