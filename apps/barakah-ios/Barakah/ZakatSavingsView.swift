import SwiftUI

/// The pages behind the lines of Zakat, from 2027 on.
enum ZakatPage: Hashable { case cash, invest, fresh, metals, debts, notCounted, others, rules }

/// What a page can ask of Zakat's own screen, which holds every sheet.
struct ZakatActions {
    let canEdit: Bool
    /// An amount typed here, to change.
    let edit: (LedgerCore.Asset) -> Void
    /// A new one of this category, beside any that are there.
    let add: (String) -> Void
    /// The list of everything Zakat may be due on.
    let choose: () -> Void
    /// The same list with only debts in it.
    let chooseDebt: () -> Void
    /// Gold and silver at today's price, in dollars for a gram of pure metal.
    let price: () -> Void
    let pricing: Bool
    let set: (LedgerCore.Zakat.Rules) -> Void
    /// What is shared of one's own Daily, to say yes or no to.
    let share: () -> Void
}

extension LedgerCore.Zakat {
    /// Typed here and not in Daily: cash at home, a business, money lent.
    var others: [LedgerCore.Asset] { assets.filter { $0.manual && !$0.owed && !$0.metal } }
    var typedDebts: [LedgerCore.Asset] { assets.filter { $0.manual && $0.owed } }
    var ratePart: Double { rules.solar ? 0.02577 : 0.025 }
}

// MARK: Zakat's own page

/// Each line of the sum, opening to where it comes from.
struct ZakatSavingsPanels: View {
    let data: LedgerCore.Zakat
    let said: LedgerCore.Zakat.Savings
    @ObservedObject var mine: ZakatMineModel
    let act: ZakatActions

    var body: some View {
        workedOut
        pictures
        notCounted
        if said.ways != nil || data.frozen == nil, !said.invest.countries.isEmpty { InvestWays(data: data, said: said, act: act) }
        if act.canEdit {
            Panel(title: "Something else?") { ActionRow(name: "Add something you own or owe", icon: "plus.circle.fill", action: act.choose) }
        }
        rules
        people
        ZakatNotes(notes: said.about.main + said.notes, more: said.about.private)
    }

    private var workedOut: some View {
        Panel(title: "How it is worked out") {
            Text("Tap a line to see where it comes from.").font(.footnote).foregroundStyle(Color.soft)
            line(.cash, "building.columns.fill", "#2E9468", "Banks and cash", places(said.cash.countries), said.cash.total)
            line(.invest, "chart.line.uptrend.xyaxis", "#3A7BD0", "Investments", said.invest.counted != nil ? "The part that counts of \(said.invest.total)" : said.byWorth ? "Worth now" : "What you put in", said.invest.counted ?? said.invest.total)
            ForEach(said.more) { more in line(.notCounted, ZakatGroupLook.icon(more.id), ZakatGroupLook.color(more.id), more.name, "You included this", more.total) }
            let fresh = ZakatMine.newMoneyLine(total: said.fresh.total, off: said.fresh.off, counts: said.countsNew)
            line(.fresh, said.countsNew ? "calendar.badge.checkmark" : "calendar.badge.minus", "#D2603A", "New this year", fresh.note, fresh.value)
            line(.metals, "sparkles", "#A97418", "Gold and silver", said.metals.rows.isEmpty ? "Add what you have" : said.metals.rows.contains { !$0.from.isEmpty } ? "Weights from last year" : "Weight and price", said.metals.total)
            line(.debts, "creditcard.fill", "#C2475A", "Debts", "Loans and credit cards", data.debts.isEmpty ? said.debts.total : ZakatMine.off(data.debts))
            if !data.others.isEmpty {
                line(.others, "tray.full.fill", "#2F8C9A", "Other things you added", plural(data.others.count, "thing"), said.about.diagrams.counts.first { $0.id == "more" }?.text ?? "")
            }
            Divider()
            SumLine(name: "Counts for Zakat", value: data.total, strong: true)
            SumLine(name: "Zakat at \(data.rules.solar ? "2.577%" : "2.5%")", value: data.due, strong: true)
            SumLine(name: data.frozen == nil ? "Given so far" : "Given", value: data.paid.isEmpty ? (Money(rawValue: data.currency ?? "USD") ?? .usd).symbol + "0" : ZakatMine.off(data.paid))
            SumLine(name: "Left to give", value: data.left, strong: true)
        }
    }

    private var pictures: some View {
        Panel(title: "In pictures") {
            ZakatBars(bars: said.about.diagrams.counts)
            Divider()
            ZakatMoons(times: said.about.diagrams.year)
        }
    }

    @ViewBuilder private var notCounted: some View {
        if let groups = mine.detail?.notCounted, mine.detail?.share == true, !groups.isEmpty {
            Panel(title: "Not counted") {
                Text("Turn on any account you want to include.").font(.footnote).foregroundStyle(Color.soft)
                ForEach(groups) { group in
                    // The household's money, when the group is all in one country; otherwise each country is on the next page.
                    line(.notCounted, ZakatGroupLook.icon(group.id), ZakatGroupLook.color(group.id), group.name, group.words, group.countries.count == 1 ? group.countries[0].total : places(group.countries.map(\.flag)))
                }
            }
        }
    }

    private var rules: some View {
        Panel(title: "Your rules") {
            NavigationLink(value: ZakatPage.rules) {
                VStack(spacing: 12) {
                    RuleRow(name: "Zakat day", note: said.day, value: data.next?.islamic ?? "")
                    Divider()
                    RuleRow(name: "New money this year", note: said.countsNew ? "Counts like the rest" : "Waits for its full year", value: said.countsNew ? "Count it" : "Leave it out")
                    Divider()
                    RuleRow(name: "Least amount (nisab)", note: data.rules.nisab.isEmpty ? "Not checked" : "\(data.nisabGrams.formatted()) g of \(data.rules.nisab)", value: data.nisab)
                    Divider()
                    RuleRow(name: "Shares kept for years", note: "Some count only 30%", value: data.rules.longTerm == 100 ? "All of it" : "\(data.rules.longTerm.formatted())%")
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain).accessibilityHint("Opens your rules")
        }
    }

    @ViewBuilder private var people: some View {
        if let detail = mine.detail, detail.can, detail.share {
            Panel(title: "People") {
                Button(action: act.share) {
                    ZakatRow(icon: "person.crop.circle.badge.checkmark", color: "#2E9468", name: "Your Daily counts here", note: "Others see only your totals", value: said.people > 1 ? plural(said.people, "person", "people") : "")
                }
                .buttonStyle(.plain)
            }
        } else if said.people > 1 || mine.detail == nil {
            Panel(title: "People") {
                Text("\(plural(said.people, "person", "people")) \(said.people == 1 ? "has" : "have") added their money. You see only the totals.").font(.subheadline).foregroundStyle(Color.soft)
            }
        }
    }

    private func line(_ page: ZakatPage, _ icon: String, _ color: String, _ name: String, _ note: String, _ value: String) -> some View {
        NavigationLink(value: page) { ZakatRow(icon: icon, color: color, name: name, note: note, value: value) }.buttonStyle(.plain)
    }
    private func places(_ all: [LedgerCore.Zakat.Savings.Place]) -> String { all.isEmpty ? "Every account in Daily" : all.map { "\($0.flag) \($0.name)" }.joined(separator: ", ") }
    private func places(_ flags: [String]) -> String { flags.joined(separator: " ") }
}

/// Somebody whose own Daily is not in yet: what it would add, and a yes.
struct ZakatJoinPanel: View {
    let year: String
    let action: () -> Void

    var body: some View {
        Panel(title: "Count from your accounts") {
            HStack(alignment: .top, spacing: 12) {
                Badge(icon: "person.crop.circle.badge.plus", color: "#2E9468")
                Text("Barakah can work out your part of Zakat for \(year) from your Daily. You see exactly what is shared before you say yes.")
                    .font(.subheadline).fixedSize(horizontal: false, vertical: true)
            }
            Button(action: action) { Text("Count my money").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 32) }
                .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
        }
    }
}

/// What investments count as, with what Zakat would be for each.
struct InvestWays: View {
    let data: LedgerCore.Zakat
    let said: LedgerCore.Zakat.Savings
    let act: ZakatActions
    @EnvironmentObject private var store: LedgerStore

    var body: some View {
        Panel(title: "Investments count as") {
            way("What I put in", "Gains and losses are not counted", said.ways?.invested, on: !said.byWorth, "invested")
            way("Worth now", "Today’s value, with gains and losses", said.ways?.worth, on: said.byWorth, "worth")
            Text("The amount beside each is the Zakat it makes. Some scholars use today’s worth. Ask a scholar you trust.").font(.footnote).foregroundStyle(Color.soft)
        }
    }

    private func way(_ name: String, _ hint: String, _ value: String?, on: Bool, _ by: String) -> some View {
        WayRow(name: name, hint: hint, value: value, on: on, canPick: act.canEdit && !store.saving) { var new = data.rules; new.investBy = by; act.set(new) }
    }
}

/// This year's new money: left out for its first year, or counted like the rest.
struct NewMoneyWays: View {
    let data: LedgerCore.Zakat
    let said: LedgerCore.Zakat.Savings
    let act: ZakatActions
    @EnvironmentObject private var store: LedgerStore

    var body: some View {
        Panel(title: "New money this year") {
            way("Leave it out", "The usual. It counts after a full year with you", said.newWays?.out, on: !said.countsNew, "out")
            way("Count it", "Everything you have on your Zakat day", said.newWays?.count, on: said.countsNew, "count")
            Text("The amount beside each is the Zakat it makes. Scholars differ on this. Ask a scholar you trust.").font(.footnote).foregroundStyle(Color.soft)
        }
    }

    private func way(_ name: String, _ hint: String, _ value: String?, on: Bool, _ pick: String) -> some View {
        WayRow(name: name, hint: hint, value: value, on: on, canPick: act.canEdit && !store.saving) { var new = data.rules; new.newMoney = pick; act.set(new) }
    }
}

// MARK: Pieces

enum ZakatGroupLook {
    static func icon(_ id: String) -> String {
        ["retirement": "beach.umbrella.fill", "children": "figure.and.child.holdinghands", "insurance": "shield.fill", "gift": "giftcard.fill"][id] ?? "tray.fill"
    }
    static func color(_ id: String) -> String {
        ["retirement": "#7A5BD0", "children": "#CF4B86", "insurance": "#2C7FB8", "gift": "#1F8F78"][id] ?? "#B8743F"
    }
}

/// A line with a round icon, its words, its amount and a way in.
struct ZakatRow: View {
    let icon: String, color: String, name: String
    var note = ""
    var value = ""

    var body: some View {
        HStack(spacing: 12) {
            Badge(icon: icon, color: color)
            Line(spacing: 6) {
                VStack(alignment: .leading, spacing: 2) {
                    Text(name)
                    if !note.isEmpty { Text(note).font(.caption).foregroundStyle(Color.soft) }
                }
                .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Gap(least: 6)
                Text(value).fontWeight(.semibold).monospacedDigit().amount().layoutPriority(1).contentTransition(.numericText())
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Chevron()
        }
        .padding(.vertical, 2).contentShape(.rect).accessibilityElement(children: .combine)
    }
}

private struct RuleRow: View {
    let name: String, note: String, value: String

    var body: some View {
        HStack(spacing: 10) {
            Line(spacing: 6) {
                VStack(alignment: .leading, spacing: 2) { Text(name); Text(note).font(.caption).foregroundStyle(Color.soft) }
                    .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                Gap(least: 6)
                Text(value).fontWeight(.semibold).monospacedDigit().multilineTextAlignment(.trailing)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Chevron()
        }
        .frame(minHeight: 44).accessibilityElement(children: .combine)
    }
}

/// One of two ways, with its tick and what Zakat would be.
private struct WayRow: View {
    let name: String, hint: String
    let value: String?
    let on: Bool, canPick: Bool
    let pick: () -> Void

    var body: some View {
        Button { if !on { pick() } } label: {
            HStack(spacing: 12) {
                Image(systemName: on ? "checkmark.circle.fill" : "circle").font(.title2).foregroundStyle(Color.brand).accessibilityHidden(true)
                Line(spacing: 6) {
                    VStack(alignment: .leading, spacing: 2) { Text(name); Text(hint).font(.caption).foregroundStyle(Color.soft) }
                        .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                    Gap(least: 6)
                    if let value { Text(value).fontWeight(.semibold).monospacedDigit().amount().layoutPriority(1) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
            .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        // Not "disabled" for someone who may only read: that fades the words.
        .allowsHitTesting(canPick).accessibilityElement(children: .combine).accessibilityAddTraits(on ? .isSelected : [])
    }
}

struct SumLine: View {
    let name: String, value: String
    var strong = false
    var body: some View {
        Line { Text(name); Gap(); Text(value).monospacedDigit().amount().contentTransition(.numericText()) }.fontWeight(strong ? .semibold : .regular).accessibilityElement(children: .combine)
    }
}

struct ActionRow: View {
    let name: String, icon: String
    let action: () -> Void
    var body: some View {
        Button(action: action) { Label(name, systemImage: icon).fontWeight(.semibold).multilineTextAlignment(.leading).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).contentShape(.rect) }
    }
}

/// A card's name with its total beside it.
struct TotalPanel<Content: View>: View {
    let title: String
    var total = ""
    @ViewBuilder let content: Content

    var body: some View {
        Panel {
            Line(alignment: .firstTextBaseline) {
                Text(title).font(.system(.title3, design: .serif).weight(.semibold)).fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
                Gap()
                Text(total).fontWeight(.semibold).monospacedDigit().amount().layoutPriority(1)
            }
            .accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
            content
        }
    }
}

/// A country with its total in its own money. Closed at first; a tap shows what is in it.
struct LandRow<Rows: View>: View {
    let flag: String, name: String, value: String
    var other = ""
    /// Nothing behind it, so there is no way in.
    var empty = false
    @ViewBuilder let rows: Rows
    @State private var open = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if empty { head } else {
                Button { withAnimation(Motion.or(.snappy)) { open.toggle() } } label: { head }
                    .buttonStyle(.plain).accessibilityValue(open ? "Open" : "Closed").accessibilityHint(open ? "Hides what is in it" : "Shows what is in it")
                if open { VStack(alignment: .leading, spacing: 12) { rows }.padding(.leading, 34).transition(.opacity) }
            }
        }
    }

    private var head: some View {
        HStack(spacing: 10) {
            Text(flag).font(.title2).fixedShape().accessibilityHidden(true)
            Line(spacing: 6) {
                Text(name).fontWeight(.semibold).fixedSize(horizontal: false, vertical: true)
                Gap(least: 6)
                VStack(alignment: .trailing, spacing: 1) {
                    Text(value).fontWeight(.semibold)
                    if !other.isEmpty { Text(other).font(.caption).foregroundStyle(Color.soft) }
                }
                .monospacedDigit().amount().layoutPriority(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            Chevron(open: open).opacity(empty ? 0 : 1)
        }
        .frame(minHeight: 44).contentShape(.rect).accessibilityElement(children: .combine)
    }
}

/// One thing inside a country.
struct SubRow: View {
    let name: String
    var note = ""
    let value: String
    var strong = false

    var body: some View {
        Line(spacing: 6) {
            VStack(alignment: .leading, spacing: 1) {
                Text(name)
                if !note.isEmpty { Text(note).font(.caption).foregroundStyle(Color.soft) }
            }
            .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
            Gap(least: 6)
            Text(value).monospacedDigit().amount().layoutPriority(1)
        }
        .font(.subheadline).fontWeight(strong ? .semibold : .regular).accessibilityElement(children: .combine)
    }
}

/// What every page behind a line shares: the coloured top with its figure, and white cards.
struct ZakatSheet<Content: View>: View {
    let title: String, line: String, total: String, words: String
    @ViewBuilder let content: Content
    @Environment(\.pageTop) private var top

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                VStack(spacing: 4) {
                    Text(line).font(.callout).foregroundStyle(.white.opacity(0.85))
                    Text(total).font(.system(size: 44, weight: .medium, design: .serif)).monospacedDigit().lineLimit(1).minimumScaleFactor(0.5).contentTransition(.numericText())
                    if !words.isEmpty { Text(words).font(.subheadline).foregroundStyle(.white.opacity(0.85)).fixedSize(horizontal: false, vertical: true) }
                }
                .multilineTextAlignment(.center).fixedShape(.accessibility3).padding(.top, 8).accessibilityElement(children: .combine)
                .hero(top)
                VStack(spacing: 16) { content }.padding(.horizontal, 16).frame(maxWidth: 720)
            }
            .padding(.bottom, 24)
        }
        .background(Color.page).navigationTitle(title).bar(top)
    }
}
