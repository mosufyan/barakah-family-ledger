import PDFKit
import QuickLook
import SwiftUI
import UniformTypeIdentifiers

/// The years in the ledger and the categories the household made.
struct YearsView: View {
    @EnvironmentObject private var store: LedgerStore
    @StateObject private var run = Runner()
    @State private var adding: String?
    @State private var name = ""
    @State private var deleting: String?
    @State private var choosing = false
    @State private var removing: (type: String, category: LedgerCore.Category)?

    private static let lists = ["expense": "Expenses", "income": "Income", "invest": "Investments", "fixed": "Fixed costs", "zakat": "Zakat"]
    private var canEdit: Bool { store.member?.canEdit == true }
    private var nextYear: String { String((store.years.compactMap(Int.init).max() ?? 2025) + 1) }
    private var earlierYear: String { String((store.years.compactMap(Int.init).min() ?? 2025) - 1) }

    var body: some View {
        Form {
            Group {
                Section("Countries") {
                    ForEach(store.homes.homes) { home in LabeledContent("\(home.flag) \(home.name)") { Text(home.money.name).foregroundStyle(Color.soft) } }
                    if canEdit { Button("Change your countries", systemImage: "globe") { choosing = true } }
                }
                Section {
                    ForEach(store.years, id: \.self) { year in
                        Button { store.year = year } label: {
                            HStack {
                                Text(year).font(.system(.title3, design: .serif).weight(.medium)).foregroundStyle(Color.primary)
                                Spacer()
                                if year == store.year { Image(systemName: "checkmark").fontWeight(.semibold).accessibilityLabel("Showing") }
                            }
                        }
                        .swipeActions(allowsFullSwipe: false) {
                            if store.member?.isOwner == true, store.years.count > 1 { Button("Delete") { deleting = year }.tint(.red) }
                        }
                    }
                    if canEdit {
                        Button("Add \(nextYear)", systemImage: "plus") { add(nextYear) }
                        Button("Add \(earlierYear)", systemImage: "plus") { add(earlierYear) }
                    }
                } header: { Text("Years").foregroundStyle(Color.soft) } footer: { Quiet {
                    if canEdit { Text(store.member?.isOwner == true ? "A new year starts with the latest year's fixed costs, with their amounts, and your zakat rules. Swipe a year to delete it." : "A new year starts with the latest year's fixed costs, with their amounts, and your zakat rules. Only the Owner can delete a year.") }
                } }
                ForEach((store.revision > 0 ? try? store.core.customCategories() : nil) ?? [], id: \.type) { list in
                    Section("\(Self.lists[list.type] ?? list.type): your own categories") {
                        ForEach(list.rows) { category in
                            HStack(spacing: 12) {
                                Badge(icon: category.symbol ?? "tag.fill", color: category.color ?? "#6B7FA8", size: 30).accessibilityHidden(true)
                                Text(category.label)
                            }
                            .swipeActions(allowsFullSwipe: false) {
                                if canEdit { Button("Remove") { removing = (list.type, category) }.tint(.red) }
                            }
                        }
                        if canEdit { Button("Add a category", systemImage: "plus") { name = ""; adding = list.type } }
                    }
                }
            }
            .listRowBackground(Color("CardFill"))
        }
        .sheet(isPresented: $choosing) { HouseholdCountries() }
        .page("Years and categories")
        .reports(run)
        .alert("New category", isPresented: Binding(get: { adding != nil }, set: { if !$0 { adding = nil } }), presenting: adding) { type in
            TextField("Name", text: $name)
            Button("Add") { run { try await store.save(.ledger("category_add", ["type": type, "label": name])); return "\(name) added" } }
            Button("Cancel", role: .cancel) {}
        } message: { Text("For \((Self.lists[$0] ?? "").lowercased()).") }
        .alert("Delete \(deleting ?? "")?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }), presenting: deleting) { year in
            Button("Delete \(year)", role: .destructive) { run { try await store.save(.ledger("year_delete", ["yearId": year]), year: year); return "\(year) deleted" } }
            Button("Cancel", role: .cancel) {}
        } message: { Text("Everything in \($0) is deleted for the whole household. Save a backup first if you might need it. If anyone's Daily has transactions in \($0), the year comes back with their totals, but without its fixed costs and Zakat.") }
        .alert("Remove \(removing?.category.label ?? "")?", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } })) {
            if let removing {
                Button("Remove", role: .destructive) {
                    run { try await store.save(.ledger("category_remove", ["type": removing.type, "id": removing.category.id])); return "Category removed" }
                }
            }
            Button("Cancel", role: .cancel) {}
        } message: { Text("Transactions that use it stay, and show as Other.") }
    }

    private func add(_ year: String) {
        run { try await store.save(.ledger("year_add", ["yearId": year])); return "\(year) added" }
    }
}

/// Copies entries that come back every year.
struct BringView: View {
    let kind: String
    let years: [LedgerCore.Earlier]
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var from: String
    @State private var chosen: Set<String>
    @State private var amounts = false

    init(kind: String, years: [LedgerCore.Earlier]) {
        self.kind = kind
        self.years = years
        _from = State(initialValue: years.first?.id ?? "")
        _chosen = State(initialValue: years.first?.fresh ?? [])
    }

    private var rows: [LedgerCore.Earlier.Row] { years.first { $0.id == from }?.rows ?? [] }
    private var fresh: Set<String> { years.first { $0.id == from }?.fresh ?? [] }

    var body: some View {
        NavigationStack {
            Form {
                Group {
                    Section {
                        Picker("From", selection: $from) { ForEach(years) { Text($0.id).tag($0.id) } }
                        Toggle("Copy the amounts too", isOn: $amounts)
                    }
                    Section {
                        ForEach(rows) { row in
                            let on = chosen.contains(row.id)
                            Button { if on { chosen.remove(row.id) } else { chosen.insert(row.id) } } label: {
                                Line {
                                    Image(systemName: row.here ? "checkmark" : on ? "checkmark.circle.fill" : "circle").foregroundStyle(on ? Color.brand : Color.soft).font(.title3)
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(row.label).foregroundStyle(row.here ? Color.soft : .primary)
                                        if row.here { Text("Already in \(store.year)").font(.caption).foregroundStyle(Color.soft) }
                                    }
                                    Gap()
                                    Text(row.value).foregroundStyle(Color.soft).monospacedDigit().amount()
                                }
                            }
                            .disabled(row.here)
                            .accessibilityAddTraits(on ? .isSelected : [])
                        }
                    } header: {
                        HStack {
                            Text("\(chosen.count) chosen").foregroundStyle(Color.soft)
                            Spacer()
                            if !fresh.isEmpty { Button(chosen == fresh ? "None" : "All") { chosen = chosen == fresh ? [] : fresh } }
                        }
                        .textCase(nil)
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Bring into \(store.year)")
            .onChange(of: from) { chosen = fresh }
            .sensoryFeedback(.selection, trigger: chosen)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Bring") {
                        run {
                            try await store.save(.ledger("bring_from_prior", ["kind": kind, "sourceYearId": from, "lineIds": Array(chosen), "includeAmounts": amounts] as [String: Any]))
                            dismiss()
                            return nil
                        }
                    }
                    .fontWeight(.semibold).disabled(chosen.isEmpty)
                }
            }
            .reports(run)
        }
    }
}

/// A table to hand to Daily's import.
struct ImportStart: Identifiable {
    let id = UUID()
    let name: String
    let csv: String
}

/// Reports, spreadsheets, a picture to share, and backups.
struct ExportView: View {
    private enum Format: String, CaseIterable, Identifiable {
        case pdf, excel, csv, picture, full
        var id: String { rawValue }
        var look: (title: String, hint: String, icon: String) {
            switch self {
            case .pdf: return ("PDF report", "To print or keep", "doc.richtext")
            case .excel: return ("Excel", "A workbook", "tablecells")
            case .csv: return ("CSV", "For other apps", "list.bullet.rectangle")
            case .picture: return ("Picture", "To share", "photo")
            case .full: return ("Full picture", "With every total", "photo.on.rectangle")
            }
        }
    }

    @EnvironmentObject private var store: LedgerStore
    @Environment(\.colorScheme) private var scheme
    @StateObject private var run = Runner()
    @State private var format = Format.pdf
    @AppStorage("currency") private var currency = "USD"
    @State private var scope = "latest"
    @State private var year = ""
    @State private var from = ""
    @State private var to = ""
    @State private var theme = "light"
    @State private var density = "executive"
    @State private var accent = "teal"
    @State private var parts: Set<String> = ["cover", "snapshot", "rates", "countries", "charts", "ledger", "comparison"]
    @State private var saving: MadeFile?
    @State private var finished: Finished?
    @State private var choosing = false
    @State private var backup: BackupChoice?
    @State private var excel: PickedFile?
    @State private var forDaily: ImportStart?
    @State private var locking = false

    private static let accents = [("teal", "Teal", "#2a9d8f"), ("coral", "Coral", "#c45c48"), ("gold", "Gold", "#b8893d"), ("slate", "Slate", "#3d7a9a")]
    private static let sections = [("cover", "Cover"), ("snapshot", "The year at a glance"), ("rates", "Rates and giving"), ("countries", "Each country"), ("charts", "Charts"), ("ledger", "Transactions and fixed costs"), ("comparison", "Years side by side")]
    private static let presets: [(String, Set<String>, String)] = [
        ("Summary", ["cover", "snapshot", "rates"], "compact"), ("With charts", ["cover", "snapshot", "rates", "countries", "charts", "comparison"], "executive"),
        ("Everything", ["cover", "snapshot", "rates", "countries", "charts", "ledger", "comparison"], "executive"), ("Transactions only", ["cover", "ledger"], "compact"),
        ("Charts only", ["cover", "rates", "countries", "charts", "comparison"], "relaxed"),
    ]

    var body: some View {
        Form {
            Section {
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 12) { ForEach(Format.allCases, content: tile) }.padding(.horizontal, 2)
                }
                .scrollClipDisabled()
                .listRowInsets(EdgeInsets())
                .listRowBackground(Color.clear)
            }
            Section {
                if store.member?.canEdit == true { Button("Export everything", systemImage: "square.and.arrow.down.on.square") { locking = true } }
                if store.member != nil { NavigationLink { DailyExport().environmentObject(DailyStore.shared) } label: { Label("Daily", systemImage: "calendar") } }
                if store.member?.canEdit == true { Button("Import a file", systemImage: "square.and.arrow.up.on.square") { choosing = true } }
            } header: { Text(store.member?.canEdit == true ? "More to export, and import" : "More to export").foregroundStyle(Color.soft) } footer: { Quiet {
                Text(store.member?.canEdit == true
                    ? "Everything is every year and your own Daily, as a locked Excel file at first. Import brings back any file Barakah makes, and you tick what comes in."
                    : "You can export reports and your own Daily. Exporting everything and importing are for the owner and editors.")
            } }
            .listRowBackground(Color("CardFill"))
            Group {
                Section {
                    if format != .pdf { Picker("Year", selection: $year) { ForEach(store.years, id: \.self) { Text($0) } } }
                    if format != .csv, format != .excel {
                        Picker("Currency", selection: Binding(get: { store.homes.currency(currency) }, set: { currency = $0 })) { ForEach(store.homes.currencies) { Text($0.id == "USD" ? "Dollars" : $0.id == "INR" ? "Rupees" : $0.name).tag($0.id) } }
                    }
                    if format == .pdf { pdfYears }
                }
                if format == .pdf { pdfLook }
            }
            .listRowBackground(Color("CardFill"))
        }
        .page("Reports and backup")
        .reports(run)
        .safeAreaInset(edge: .bottom) {
            // Shows the file first; sharing or printing is the next tap.
            Button(action: make) {
                Label("Make \(makes)", systemImage: "doc.badge.plus").fontWeight(.semibold)
                    .foregroundStyle(Color("CardFill")).frame(maxWidth: .infinity, minHeight: 52).background(Color.brand, in: .capsule)
            }
            .buttonStyle(Pressed())
            .frame(maxWidth: 480)
            .padding(.horizontal).padding(.vertical, 10)
        }
        .sensoryFeedback(.selection, trigger: format)
        .sheet(item: $finished) { ShareView(finished: $0) }
        .onAppear {
            if year.isEmpty { year = store.year; to = store.year; from = store.years.last ?? store.year; theme = scheme == .dark ? "dark" : "light" }
        }
        .fileExporter(isPresented: Binding(get: { saving != nil }, set: { if !$0 { saving = nil } }), document: saving, contentType: saving?.type ?? .json, defaultFilename: saving?.name ?? "Barakah") { result in
            run { _ = try result.get(); return "Saved" }
        }
        .fileImporter(isPresented: $choosing, allowedContentTypes: [.json, .excel, .commaSeparatedText, .tabSeparatedText, .plainText]) { result in
            run {
                let url = try result.get()
                let open = url.startAccessingSecurityScopedResource()
                defer { if open { url.stopAccessingSecurityScopedResource() } }
                let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
                guard size <= 32_000_000 else { throw Problem("This file is too big to be one Barakah made.") }
                let data = try Data(contentsOf: url)
                switch url.pathExtension.lowercased() {
                case "json": backup = try BackupChoice(data)
                case "xlsx": excel = PickedFile(name: url.lastPathComponent, data: data)
                default:
                    guard size <= DailyImport.mostBytes else { throw Problem("This file is too big. Export a shorter time and import it in parts.") }
                    let text = try DailyImport.text(data)
                    await DailyStore.shared.goHome()
                    await DailyStore.shared.refresh()
                    forDaily = ImportStart(name: url.lastPathComponent, csv: text)
                }
                return nil
            }
        }
        .sheet(isPresented: $locking) { EverythingForm { locking = false; saving = $0 } }
        .sheet(item: $excel) { picked in
            ExcelImportForm(file: picked, toDaily: { name, csv in
                Task {
                    await DailyStore.shared.goHome()
                    await DailyStore.shared.refresh()
                    forDaily = ImportStart(name: name, csv: csv)
                }
            }, done: { run.notice = $0 })
        }
        .sheet(item: $forDaily) { DailyImportView(start: ($0.name, $0.csv)).environmentObject(DailyStore.shared) }
        .sheet(item: $backup) { RestoreForm(choice: $0) { backup = nil; run.notice = "Backup restored" } }
    }

    private var makes: String {
        switch format {
        case .pdf: return "the PDF"
        case .excel: return "the Excel file"
        case .csv: return "the CSV file"
        case .picture, .full: return "the picture"
        }
    }

    private func tile(_ item: Format) -> some View {
        FormatTile(title: item.look.title, hint: item.look.hint, icon: item.look.icon, on: item == format) { format = item }
    }

    @ViewBuilder private var pdfYears: some View {
        Picker("Years", selection: $scope) {
            Text("One year").tag("latest")
            Text("All years").tag("all")
            Text("From one to another").tag("range")
            Text("Compare two").tag("compare")
        }
        if scope == "latest" { Picker("Year", selection: $year) { ForEach(store.years, id: \.self) { Text($0) } } }
        if scope == "range" || scope == "compare" {
            Picker(scope == "range" ? "From" : "First year", selection: $from) { ForEach(store.years, id: \.self) { Text($0) } }
            Picker(scope == "range" ? "To" : "Second year", selection: $to) { ForEach(store.years, id: \.self) { Text($0) } }
        }
    }

    @ViewBuilder private var pdfLook: some View {
        Section("What's in it") {
            Menu("Choose a ready-made report") {
                ForEach(Self.presets, id: \.0) { preset in Button(preset.0) { parts = preset.1; density = preset.2 } }
            }
            ForEach(Self.sections, id: \.0) { part in
                Toggle(part.1, isOn: Binding(get: { parts.contains(part.0) }, set: { if $0 { parts.insert(part.0) } else if parts.count > 1 { parts.remove(part.0) } }))
            }
        }
        Section("Look") {
            Picker("Paper", selection: $theme) { Text("Light").tag("light"); Text("Dark").tag("dark") }
            Picker("Colour", selection: $accent) { ForEach(Self.accents, id: \.0) { Text($0.1).tag($0.0) } }
            Picker("Spacing", selection: $density) {
                Text("Tightest").tag("ultra"); Text("Tight").tag("compact"); Text("Normal").tag("executive"); Text("Roomy").tag("relaxed"); Text("Widest").tag("editorial")
            }
        }
    }

    private func make() {
        run {
            switch format {
            case .pdf:
                let options: [String: Any] = [
                    "currency": store.homes.currency(currency), "scope": scope, "yearId": scope == "latest" ? year : scope == "all" ? store.years.first ?? year : max(from, to), "fromYear": min(from, to), "toYear": max(from, to), "yearA": from, "yearB": to,
                    "theme": theme, "density": density, "accent": accent,
                    "sections": Dictionary(uniqueKeysWithValues: Self.sections.map { ($0.0, parts.contains($0.0)) }),
                ]
                let first = min(from, to), last = max(from, to)
                finished = Finished(file: try await Files.report(options, name: scope == "latest" ? year : scope == "all" ? "All years" : "\(first) \(scope == "range" ? "to" : "and") \(last)"))
            case .csv:
                guard let text = store.core.export("csv", year) else { throw Problem("The file could not be made.") }
                // The mark at the start tells Excel the rupee signs are text it knows.
                finished = Finished(file: try Files.write(Data(("\u{feff}" + text).utf8), "Barakah \(year).csv"))
            case .excel: finished = Finished(file: try Files.workbook(year))
            case .picture, .full:
                let renderer = ImageRenderer(content: ShareCard(year: year, data: try store.core.dashboard(year, currency: store.homes.currency(currency)), full: format == .full))
                renderer.scale = 3
                guard let image = renderer.uiImage, let png = image.pngData() else { throw Problem("The picture could not be made.") }
                finished = Finished(file: try Files.write(png, "Barakah \(year).png"), image: image)
            }
            return nil
        }
    }
}

/// One kind of file to make.
struct FormatTile: View {
    let title: String, hint: String, icon: String
    let on: Bool
    let choose: () -> Void

    var body: some View {
        Button { withAnimation(Motion.or(.snappy)) { choose() } } label: {
            VStack(alignment: .leading, spacing: 6) {
                Image(systemName: icon).font(.title2).frame(height: 30)
                Spacer(minLength: 0)
                Text(title).font(.headline)
                Text(hint).font(.footnote).opacity(0.8).multilineTextAlignment(.leading)
            }
            .foregroundStyle(on ? Color("CardFill") : .primary)
            .padding(16)
            .fixedShape(.xxxLarge)
            .frame(width: 140, alignment: .leading)
            .frame(minHeight: 136)
            .background(on ? Color.brand : Color("CardFill"), in: .rect(cornerRadius: 22, style: .continuous))
        }
        .buttonStyle(Pressed())
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

/// The year as one picture.
struct ShareCard: View {
    let year: String
    let data: LedgerCore.Dashboard
    let full: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 22) {
            HStack(alignment: .center) {
                Text(year).font(.system(size: 46, weight: .medium, design: .serif))
                Spacer()
                Image("BarakahHeart").resizable().scaledToFit().frame(width: 52, height: 52)
            }
            VStack(alignment: .leading, spacing: 2) {
                Text("Earned").opacity(0.8)
                Text(data.flow.earned).font(.system(size: 30, weight: .medium, design: .serif))
            }
            if !data.flow.parts.isEmpty { MoneyRing(parts: data.flow.parts).frame(height: 150) }
            figures(full ? data.totals : Array(data.totals.prefix(4)))
            if full {
                ForEach(Array(stride(from: 0, to: data.homes.count, by: 2)), id: \.self) { row in
                    HStack(alignment: .top, spacing: 28) {
                        ForEach(data.homes[row..<min(row + 2, data.homes.count)]) { home in
                            VStack(alignment: .leading, spacing: 8) { Text(home.name).font(.system(.title3, design: .serif).weight(.semibold)); figures(home.stats) }
                        }
                    }
                }
                figures(data.rates)
                if !data.insight.isEmpty { Text(data.insight).opacity(0.85).fixedSize(horizontal: false, vertical: true) }
            }
        }
        .foregroundStyle(.white)
        .padding(28)
        .frame(width: full ? 520 : 400)
        .background(DeepTeal())
        .environment(\.colorScheme, .dark)
        .environment(\.dynamicTypeSize, .large)
    }

    private func figures(_ stats: [LedgerCore.Stat]) -> some View {
        VStack(spacing: 8) {
            ForEach(stats) { stat in
                HStack { Text(stat.label).opacity(0.8); Spacer(); Text(stat.value).fontWeight(.semibold).monospacedDigit() }
            }
        }
        .font(.subheadline)
    }
}

/// The whole ledger, without the field that is only for the website.
/// The first page of a report.
struct ReportCover: View {
    let title: String
    let data: LedgerCore.Dashboard
    let year: String

    private var places: String {
        let names = data.homes.map(\.name)
        guard names.count > 1 else { return names.first ?? "" }
        return "\(names.count == 2 ? "Two" : "\(names.count)") homes, \(names.dropLast().joined(separator: ", ")) and \(names[names.count - 1])"
    }

    var body: some View {
        ZStack {
            Color(hex: "#0B2B30")
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 14) {
                    Image("BarakahHeart").resizable().scaledToFit().frame(width: 54, height: 54)
                    Text("Barakah").font(.system(size: 26, weight: .medium, design: .serif))
                }
                Spacer()
                Text(title).font(.system(size: 92, weight: .medium, design: .serif)).lineLimit(1).minimumScaleFactor(0.4)
                Text(places).font(.system(size: 20, design: .serif)).opacity(0.8)
                if !data.flow.parts.isEmpty {
                    MoneyRing(parts: data.flow.parts).frame(height: 230).padding(.vertical, 48)
                }
                HStack(alignment: .top) {
                    ForEach(data.totals.prefix(3)) { stat in
                        VStack(alignment: .leading, spacing: 4) {
                            Text("\(stat.label), \(year)").font(.system(size: 13)).opacity(0.75)
                            Text(stat.value).font(.system(size: 22, weight: .medium, design: .serif))
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                    }
                }
                Spacer()
                Text("Prepared \(Date().formatted(date: .long, time: .omitted))").font(.system(size: 12)).opacity(0.7)
            }
            .padding(48)
        }
        .foregroundStyle(.white)
        .environment(\.colorScheme, .dark)
        .environment(\.dynamicTypeSize, .large)
    }
}
