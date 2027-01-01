import SwiftUI
import UniformTypeIdentifiers

/// "Everything in Barakah": every year and this person's Daily in one file, and the Import that brings
/// back any file Barakah makes. The same as the website's recovery/everything.js.

extension UTType {
    static let excel = UTType("org.openxmlformats.spreadsheetml.sheet") ?? .data
}

/// A finished file waiting to be saved to Files.
struct MadeFile: FileDocument {
    static let readableContentTypes = [UTType.json, .excel]
    let data: Data
    let type: UTType
    let name: String

    init(_ data: Data, type: UTType, name: String) { (self.data, self.type, self.name) = (data, type, name) }
    init(configuration: ReadConfiguration) throws { (data, type, name) = (configuration.file.regularFileContents ?? Data(), configuration.contentType, "") }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

/// Reads the person's own Daily first, so the file never quietly misses a part.
@MainActor private func ownDaily() async throws -> DailyBook {
    await DailyStore.shared.goHome()
    await DailyStore.shared.refresh()
    guard DailyStore.shared.phase == .ready, !DailyStore.shared.stale else { throw Problem("Your Daily could not be read just now. Try again.") }
    return DailyStore.shared.book
}

/// The heavy work runs on its own copy of the shared code, so the screen keeps moving.
private func worker(_ ledger: String) throws -> LedgerCore {
    let core = LedgerCore()
    _ = try core.load(ledger)
    return core
}

struct EverythingForm: View {
    private enum Kind: String, CaseIterable, Identifiable {
        case lockedExcel, backup, excel
        var id: String { rawValue }
        var title: String { switch self { case .lockedExcel: "Locked Excel"; case .backup: "Locked Barakah file"; case .excel: "Excel, not locked" } }
        var hint: String {
            switch self {
            case .lockedExcel: "Opens in Excel, Numbers or Google Sheets with the password. Barakah can bring it back."
            case .backup: "Opens only in Barakah. The strongest lock."
            case .excel: "Anyone who gets the file can read every amount in it."
            }
        }
    }

    let done: (MadeFile) -> Void
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var kind = Kind.lockedExcel
    @State private var password = ""
    @State private var again = ""

    private var ready: Bool { kind == .excel || (password.count >= BackupLock.shortest && again == password) }

    var body: some View {
        NavigationStack {
            Form {
                SwiftUI.Group {
                    Section {
                        Picker("Kind of file", selection: $kind) {
                            ForEach(Kind.allCases) { one in
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(one.title)
                                    Text(one.hint).font(.footnote).foregroundStyle(Color.soft)
                                }
                                .tag(one)
                            }
                        }
                        .pickerStyle(.inline)
                        .labelsHidden()
                    } header: { Text("Kind of file").foregroundStyle(Color.soft) } footer: { Quiet { Text("Every year and your own Daily, in one file. Receipt photos are not in it: they stay with your account.") } }
                    if kind != .excel {
                        Section {
                            SecureField("Password for this file", text: $password).textContentType(.newPassword)
                            SecureField("The same password again", text: $again).textContentType(.newPassword)
                        } footer: { Quiet {
                            if !again.isEmpty, again != password { Text("The two passwords are different.").foregroundStyle(Color("Bad")) } else {
                                Text("At least \(BackupLock.shortest) characters. Nobody can open the file without it, and we cannot recover it.")
                            }
                        } }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Export everything")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Export", action: export).fontWeight(.semibold).disabled(!ready || run.busy) }
            }
            .reports(run)
            .interactiveDismissDisabled(run.busy)
        }
    }

    private func export() {
        let (chosen, secret, ledgerText) = (kind, password, store.core.json())
        run {
            let daily = try await ownDaily()
            // The day on this phone, as the website names its files, not the day in Greenwich.
            let day = Day.today.description
            let file: MadeFile = try await Task.detached {
                if chosen == .backup {
                    var ledger = try JSONSerialization.jsonObject(with: Data(ledgerText.utf8)) as? [String: Any] ?? [:]
                    ledger["ownerPassHash"] = nil
                    let content = try SafeJSON.data(["ledger": ledger, "daily": try JSONSerialization.jsonObject(with: try JSONEncoder().encode(daily))])
                    return MadeFile(try JSONEncoder().encode(try BackupLock(content, password: secret)), type: .json, name: "Barakah backup \(day)")
                }
                let core = try worker(ledgerText)
                let workbook = Workbook.make(try core.wholeExcel(daily))
                if chosen == .excel { return MadeFile(workbook, type: .excel, name: "Barakah \(day)") }
                return MadeFile(try core.lockExcel(workbook, password: secret), type: .excel, name: "Barakah locked \(day)")
            }.value
            password = ""
            again = ""
            done(file)
            return nil
        }
    }
}

/// One file someone picked to bring in: a backup, a Barakah Excel file, or transactions for Daily.
struct PickedFile: Identifiable {
    let id = UUID()
    let name: String
    var data: Data
}

/// Opens a Barakah Excel file, asking for its password if it is locked, and shows a tick for each part.
struct ExcelImportForm: View {
    private enum DailyWay: String, CaseIterable, Identifiable {
        case keep, add, replace
        var id: String { rawValue }
    }

    @State var file: PickedFile
    /// For an Excel file with no Barakah data: its transactions go to Daily's import.
    let toDaily: (String, String) -> Void
    let done: (String) -> Void
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @StateObject private var run = Runner()
    @State private var password = ""
    @State private var read: LedgerCore.ExcelRead?
    @State private var daily: DailyBook?
    @State private var years: Set<String> = []
    @State private var way = DailyWay.keep
    @State private var earlier = false
    @State private var sure = false

    private var locked: Bool { LedgerCore.isLockedExcel(file.data) }
    private var replacing: [String] { read?.plan?.years.filter { $0.here && years.contains($0.id) }.map(\.label) ?? [] }

    var body: some View {
        NavigationStack {
            Form {
                SwiftUI.Group {
                    if locked {
                        Section { SecureField("Password for this file", text: $password).textContentType(.password).onSubmit(open) } footer: { Quiet { Text("The one chosen when it was made.") } }
                    } else if let read, let plan = read.plan {
                        Section {
                            ForEach(plan.years) { year in
                                Toggle(isOn: Binding(get: { years.contains(year.id) }, set: { if $0 { years.insert(year.id) } else { years.remove(year.id) } })) {
                                    VStack(alignment: .leading, spacing: 2) {
                                        Text(year.label)
                                        Text("\(plural(year.lines, "transaction")). \(year.here ? "Already here: ticking it replaces this year, for everyone." : "New here.")").font(.footnote).foregroundStyle(Color.soft)
                                    }
                                }
                            }
                        } header: { Text("Years").foregroundStyle(Color.soft) } footer: { Quiet { Text("\(read.kind == "whole" ? "Everything" : "One year") from Barakah\(read.made.map { ", made \($0)" } ?? ""). Tick what to bring in.") } }
                        if let daily {
                            Section {
                                Picker("Your Daily", selection: $way) {
                                    Text("Leave it as it is").tag(DailyWay.keep)
                                    Text("Add the file's transactions").tag(DailyWay.add)
                                    Text("Replace my Daily with the file's").tag(DailyWay.replace)
                                }
                                .pickerStyle(.inline)
                                .labelsHidden()
                                if way == .add { Toggle("Also remove earlier imports", isOn: $earlier) }
                            } header: { Text("Your Daily").foregroundStyle(Color.soft) } footer: { Quiet {
                                switch way {
                                case .keep: Text("\(plural(daily.entries.count, "transaction")) in the file.")
                                case .add: Text("Ones already here are skipped, and wallets already here stay as they are. You can remove this import later in Daily.")
                                case .replace: Text("What is in your Daily now is lost.")
                                }
                            } }
                        }
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
            .page("Import")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    if locked { Button("Open", action: open).fontWeight(.semibold).disabled(password.isEmpty || run.busy) } else if read?.plan != nil {
                        Button("Bring in") { if replacing.isEmpty && way != .replace { bring() } else { sure = true } }
                            .fontWeight(.semibold).disabled((years.isEmpty && way == .keep) || run.busy)
                    }
                }
            }
            .reports(run)
            .interactiveDismissDisabled(run.busy)
            .alert("Replace what is there now?", isPresented: $sure) {
                Button("Replace", role: .destructive, action: bring)
                Button("Cancel", role: .cancel) {}
            } message: {
                Text([replacing.isEmpty ? nil : "\(replacing.formatted(.list(type: .and))) will be replaced for the whole household.", way == .replace ? "Your Daily will be replaced." : nil].compactMap { $0 }.joined(separator: " "))
            }
            .task { if !locked { look() } }
        }
    }

    private func open() {
        let (secret, data, ledger) = (password, file.data, store.core.json())
        run {
            file.data = try await Task.detached { try worker(ledger).openExcel(data, password: secret) }.value
            password = ""
            // In the same run: a run started inside another would be skipped.
            try await reading()
            return nil
        }
    }

    private func look() { run { try await reading(); return nil } }

    private func reading() async throws {
        let (data, ledger) = (file.data, store.core.json())
        let (found, book) = try await Task.detached { () -> (LedgerCore.ExcelRead, DailyBook?) in
            let core = try worker(ledger)
            let found = try core.readExcel(data)
            return (found, found.kind == "whole" ? try core.excelDaily(data) : nil)
        }.value
        if let problem = found.problem { throw Problem(problem) }
        if found.kind == "pages", let pages = found.pages, let page = pages.first(where: { ["for import", "daily"].contains($0.name.lowercased()) }) ?? pages.first {
            dismiss()
            toDaily(file.name, page.csv)
            return
        }
        read = found
        daily = store.member == nil ? nil : book
        years = Set(found.plan?.years.filter { !$0.here }.map(\.id) ?? [])
    }

    private func bring() {
        let (data, chosen, adding, wipe) = (file.data, Array(years).sorted(), way, earlier)
        run {
            var said: [String] = []
            if adding != .keep, let daily {
                let mine = try await ownDaily()
                if adding == .replace {
                    try await DailyStore.shared.change { $0 = daily }
                    said.append("Daily replaced")
                } else {
                    // The file keeps each transaction's own id, so ones already here, typed or imported, are not added twice.
                    let have = Set(mine.entries.map(\.id))
                    var fresh = daily
                    fresh.entries = daily.entries.filter { !have.contains($0.id) }
                    if fresh.entries.isEmpty, !wipe || fresh.wallets.isEmpty { said.append("Daily already had every transaction") } else {
                        var table = try DailyImport(try store.core.dailyTable(fresh))
                        // Ones left out of the rows are in the file all the same, so they are never taken out.
                        let (keep, rates) = (daily.entries.map(\.id), DailyStore.shared.sums.rates)
                        table.name = file.name
                        table.replace = wipe
                        var added = 0
                        try await DailyStore.shared.change { book in
                            let result = table.into(book, rates: rates, keep: keep)
                            guard result.full.isEmpty else { throw Problem(result.full) }
                            added = result.added
                            book = result.book
                        }
                        said.append("\(added) Daily \(added == 1 ? "transaction" : "transactions") added")
                    }
                }
            }
            if !chosen.isEmpty {
                try await store.save(.years(data, chosen))
                said.append("\(chosen.count) \(chosen.count == 1 ? "year" : "years") brought in")
            }
            done(said.joined(separator: ", "))
            dismiss()
            return nil
        }
    }
}
