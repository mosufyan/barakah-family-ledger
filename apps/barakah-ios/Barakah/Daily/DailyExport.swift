import SwiftUI

/// Daily as a designed PDF, a picture, or a spreadsheet, made by the same code as the website's.
struct DailyExport: View {
    private enum Format: String, CaseIterable, Identifiable {
        case pdf, short, full, excel, csv
        var id: Self { self }
        var look: (title: String, hint: String, icon: String) {
            switch self {
            case .pdf: ("PDF", "Charts and every transaction", "doc.richtext")
            case .short: ("Short photo", "The main figures and charts", "photo")
            case .full: ("Full photo", "Every chart in one tall picture", "photo.on.rectangle.angled")
            case .excel: ("Excel", "Figures on separate pages", "tablecells")
            case .csv: ("CSV", "One plain table for any app", "list.bullet.rectangle")
            }
        }
        var noun: String {
            switch self {
            case .pdf: "PDF"
            case .short, .full: "photo"
            case .excel: "Excel file"
            case .csv: "CSV file"
            }
        }
    }
    private enum Span: String, CaseIterable, Identifiable {
        case month = "This month", last = "Last month", year = "This year", all = "Everything", days = "Choose days"
        var id: Self { self }
    }
    private struct Ask: Encodable { let kind: String, book: DailyBook, rates: [String: Double], months: [String: [String: Double]], years: [String: [String: Double]], country: String, today: String, start: String, end: String, only: [String], show: Show }
    private struct Show: Encodable { let rates, countries, budget, wallets, worth, list: Bool, kinds: [String] }
    /// What can go in a report, and the files it can be in. Wallets and net worth wait to be asked for.
    private enum Part: String, CaseIterable, Identifiable {
        case rates = "Rates and giving", countries = "Each country", budget = "Budget", list = "Transactions", wallets = "Wallets and balances", worth = "Net worth"
        var id: Self { self }
        var formats: [Format] { self == .rates ? [.pdf, .short, .full, .excel] : self == .list ? [.pdf, .excel] : [.pdf, .full, .excel] }
    }
    private struct Drawing: Decodable { let wide: Double, high: Double, svg: String }

    @EnvironmentObject private var daily: DailyStore
    @StateObject private var run = Runner()
    @State private var format = Format.pdf
    @State private var span = Span.month
    @State private var from = Day.today
    @State private var to = Day.today
    @State private var parts: Set<Part> = [.rates, .countries, .budget, .list]
    @State private var finished: Finished?
    /// Which kinds a list of transactions has, and which wallets every figure is from.
    @State private var kinds = Set(DailyBook.EntryKind.allCases)
    @State private var only = Set<String>()
    @State private var details = true
    private var table: Bool { [.csv, .excel].contains(format) }
    /// The kinds are for a list; the figures and charts always count every kind.
    private var lists: Bool { table || (format == .pdf && parts.contains(.list)) }
    private func has(_ part: Part) -> Bool { parts.contains(part) && part.formats.contains(format) }
    private func keep(_ entry: DailyBook.Entry) -> Bool {
        (only.isEmpty || only.contains(entry.wallet) || entry.to.map(only.contains) == true) && (!lists || kinds.contains(entry.type))
    }
    private var walletsOut: [DailyBook.Wallet] { details ? daily.sums.book.wallets.filter { only.isEmpty || only.contains($0.id) } : [] }

    /// Everything there is, so the file can stand in for the whole book.
    private var whole: Bool { span == .all && details && only.isEmpty && kinds.count == DailyBook.EntryKind.allCases.count && daily.sums.country == nil }

    private var period: Period {
        let today = daily.sums.today
        let month = Period.month(holding: today, startDay: daily.book.budget.startDay)
        switch span {
        case .month: return month
        case .last: return month.moved(-1)
        case .year: return Period(start: Day(today.year, 1, 1), end: Day(today.year, 12, 31))
        case .days: return Period(start: from, end: to)
        case .all:
            let days = daily.sums.book.entries.map(\.date)
            let last = max(days.max() ?? today, today)
            return Period(start: min(days.min() ?? today, today), end: last > today ? Day(last.year, last.month, Day.length(last.year, last.month)) : last)
        }
    }

    var body: some View {
        let count = period.start <= period.end ? daily.sums.entries(in: period).filter(keep).count : 0
        Form {
            SwiftUI.Group {
                Section {
                    ScrollView(.horizontal, showsIndicators: false) {
                        HStack(spacing: 10) {
                            ForEach(Format.allCases) { item in
                                FormatTile(title: item.look.title, hint: item.look.hint, icon: item.look.icon, on: item == format) { format = item }
                            }
                        }
                        .padding(.horizontal, 2)
                    }
                    // In line with the cards below, as on Reports and backup.
                    .scrollClipDisabled()
                    .listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
                }
                Section {
                    Picker("Time", selection: $span) { ForEach(Span.allCases) { Text($0.rawValue).tag($0) } }
                    if span == .days {
                        DatePicker("From", selection: Binding(get: { from.local }, set: { from = Day($0) }), displayedComponents: .date)
                        DatePicker("To", selection: Binding(get: { to.local }, set: { to = Day($0) }), displayedComponents: .date)
                    }
                } footer: { Quiet { Text(period.start > period.end ? "The first day is after the last." : count == 0 ? "Nothing was added in this time. Choose another." : count == 1 ? "1 transaction" : "\(count) transactions") } }
                if format != .csv {
                    Section {
                        ForEach(Part.allCases.filter { $0.formats.contains(format) }) { part in
                            Toggle(part.rawValue, isOn: Binding(get: { parts.contains(part) }, set: { if $0 { parts.insert(part) } else { parts.remove(part) } }))
                        }
                    } header: { Text("What to include").foregroundStyle(Color.soft) }
                }
                if lists {
                    Section {
                        ForEach(DailyBook.EntryKind.allCases, id: \.self) { kind in
                            Toggle(kind.name, isOn: Binding(get: { kinds.contains(kind) }, set: { if $0 { kinds.insert(kind) } else { kinds.remove(kind) } }))
                        }
                    } header: { Text("Which transactions").foregroundStyle(Color.soft) }
                }
                Section {
                    Toggle("All wallets", isOn: Binding(get: { only.isEmpty }, set: { if $0 { only = [] } }))
                    ForEach(daily.sums.book.wallets) { wallet in
                        Toggle(wallet.name, isOn: Binding(get: { only.contains(wallet.id) }, set: { if $0 { only.insert(wallet.id) } else { only.remove(wallet.id) } }))
                    }
                } header: { Text("Which wallets").foregroundStyle(Color.soft) }
                if table {
                    Section {
                        Toggle("Wallet and category details", isOn: $details)
                    } footer: { Quiet { Text(whole ? "This file holds all your transactions, wallets and categories. Import brings them back just the same." : "Import brings this file back too. To move all of Daily, choose Everything, with every kind, every wallet and their details.") } }
                }
                if !table {
                    Section {} footer: { Quiet { Text("For reading only. To bring transactions back into Barakah, choose Excel or CSV.") } }
                }
            }
            .listRowBackground(Color("CardFill"))
        }
        .page("Export").reports(run)
        .safeAreaInset(edge: .bottom) {
            Button(action: make) {
                Text(run.busy ? "Making it…" : "Make the \(format.noun)")
                    .fontWeight(.semibold).foregroundStyle(Color("CardFill"))
                    .frame(maxWidth: 480, minHeight: 54).background(Color.brand, in: .capsule)
            }
            .buttonStyle(Pressed()).disabled(count == 0 || run.busy).opacity(count == 0 ? 0.5 : 1)
            .padding(.horizontal).padding(.vertical, 10).frame(maxWidth: .infinity).background(Color("Page"))
        }
        .sheet(item: $finished) { ShareView(finished: $0) }
        .onAppear { to = daily.sums.today; from = Day(to.year, to.month, 1) }
    }

    private func make() {
        let period = period, format = format
        run {
            let core = LedgerStore.shared.core
            let name = "Barakah Daily \(daily.sums.country.map { Land.of($0).short + " " } ?? "")\(span == .all ? "everything" : core.dailySpanName(period))"
            if format == .csv {
                finished = Finished(file: try Files.write(Data(("\u{FEFF}" + daily.sums.csv(period, wallets: walletsOut, keep: keep)).utf8), "\(name).csv"))
                return nil
            }
            let ask = Ask(kind: format.rawValue, book: daily.book, rates: daily.sums.rates.all, months: daily.sums.rates.months, years: Dictionary(uniqueKeysWithValues: daily.sums.rates.years.map { (String($0), $1) }), country: daily.sums.country ?? "", today: "\(daily.sums.today)", start: "\(period.start)", end: "\(period.end)", only: Array(only), show: Show(rates: has(.rates), countries: has(.countries), budget: has(.budget), wallets: has(.wallets), worth: has(.worth), list: has(.list), kinds: kinds.map(\.rawValue)))
            guard let made = core.export("dailyReport", String(decoding: try JSONEncoder().encode(ask), as: UTF8.self)) else { throw Problem("The file could not be made.") }
            switch format {
            case .pdf: finished = Finished(file: try await Files.dailyReport(made, name: "\(name).pdf"))
            case .excel:
                var sheets = try JSONDecoder().decode([Workbook.Sheet].self, from: Data(made.utf8))
                sheets.append(Workbook.Sheet(name: "For import", rows: daily.sums.tableRows(period, wallets: walletsOut, keep: keep).map { $0.map { .text($0) } }))
                finished = Finished(file: try Files.write(Workbook.make(sheets), "\(name).xlsx"))
            default:
                let drawing = try JSONDecoder().decode(Drawing.self, from: Data(made.utf8))
                let image = try await Files.picture(drawing.svg, CGSize(width: drawing.wide, height: drawing.high))
                guard let png = image.pngData() else { throw Problem("The picture could not be made.") }
                finished = Finished(file: try Files.write(png, "\(name).png"), image: image)
            }
            return nil
        }
    }
}
