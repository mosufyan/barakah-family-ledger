import SwiftUI
import UniformTypeIdentifiers

struct DailyTools: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var importing = false
    @State private var sharing = false
    @State private var choice = 0

    var body: some View {
        if let whose = daily.whose { visiting(whose) } else { own }
    }

    /// Someone else's Daily: what they shared, and what changed.
    private func visiting(_ whose: DailyStore.Whose) -> some View {
        DailyPage(title: "Daily tools", color: Theme.more, choices: [(0, "")], choice: $choice, main: false, rates: nil) {
            VStack(spacing: 6) {
                Text("\(whose.name)'s tools").font(.system(.title2, design: .serif).weight(.medium))
                Text("Categories, repeating and settings stay with \(whose.name).").font(.callout).opacity(0.85)
            }
            .multilineTextAlignment(.center).padding(.vertical, 10)
        } content: {
            card { link("Export", "PDF, photos, Excel or CSV of what you can see", "square.and.arrow.up.fill", "#3D7A9A") { DailyExport() } }
            if !daily.log.isEmpty {
                Panel(title: "Changes") {
                    VStack(alignment: .leading, spacing: 10) {
                        ForEach(Array(daily.log.prefix(40).enumerated()), id: \.offset) { _, line in
                            VStack(alignment: .leading, spacing: 2) { Text(line.words(daily)); Text(line.when).font(.footnote).foregroundStyle(Color.soft) }
                                .frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
                        }
                    }
                }
            }
        }
    }

    private var own: some View {
        DailyPage(title: "Daily tools", color: Theme.more, choices: [(0, "")], choice: $choice, main: false, rates: nil) {
            VStack(spacing: 6) {
                Text("Set Daily up your way").font(.system(.title2, design: .serif).weight(.medium))
                Text("\(daily.seenBy) can see your Daily\(daily.sharing.on ? ", without the wallets you keep private" : "").").font(.callout).opacity(0.85)
            }
            .multilineTextAlignment(.center).padding(.vertical, 10)
        } content: {
            card {
                link("Categories", "Names, icons and colours", "square.grid.2x2.fill", "#E0664C") { DailyCategories() }
                link("Repeating", daily.book.bills.isEmpty ? "Rent, salary, subscriptions" : "\(daily.book.bills.count) set up", "repeat", "#8C6BB8") { DailyBills() }
                link("Reminders", "Each day, each week, before bills", "bell.fill", "#DDA033") { DailyReminders() }
                link("Widgets", "On your Home Screen", "square.stack.fill", "#5F9A46") { DailyWidgetHelp() }
            }
            card {
                Button { sharing = true } label: { row("Sharing", "\(daily.seenBy) can see it", "person.2.fill", "#2FB79A") }.buttonStyle(.plain)
            }
            card {
                Button { importing = true } label: { row("Import", "Bring transactions from another app", "square.and.arrow.down.fill", "#2FB79A") }.buttonStyle(.plain)
                Divider().padding(.leading, 54)
                link("Export", "PDF, photos, Excel or CSV", "square.and.arrow.up.fill", "#3D7A9A") { DailyExport() }
            }
            card { link("Settings", "Colours, currency, usual choices", "gearshape.fill", "#6B7FA8") { DailySettings() } }
        }
        .sheet(isPresented: $importing) { DailyImportView().environmentObject(daily) }
        .sheet(isPresented: $sharing) { DailySharing().environmentObject(daily) }
    }

    private func card(@ViewBuilder _ content: () -> some View) -> some View { Panel { VStack(spacing: 6) { content() } } }
    private func link(_ title: String, _ detail: String, _ icon: String, _ color: String, @ViewBuilder _ page: () -> some View) -> some View {
        NavigationLink { page().bar(Theme.more) } label: { row(title, detail, icon, color) }.buttonStyle(.plain)
    }
    private func row(_ title: String, _ detail: String, _ icon: String, _ color: String) -> some View {
        HStack(spacing: 14) {
            Badge(icon: icon, color: color)
            VStack(alignment: .leading, spacing: 2) { Text(title).font(.headline); Text(detail).font(.subheadline).foregroundStyle(Color.soft) }
            Spacer(minLength: 4)
            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).foregroundStyle(Color.soft.opacity(0.7))
        }
        .multilineTextAlignment(.leading).frame(minHeight: 54).contentShape(.rect)
    }
}

// MARK: - Categories

struct DailyCategories: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var editing: DailyBook.Category?
    @State private var group: DailyBook.Group?
    @State private var making = false
    @State private var search = ""
    @StateObject private var run = Runner()
    @ObservedObject private var ledger = LedgerStore.shared
    /// Categories Family once had of its own.
    @State private var old: [DailyBook.OldCategory] = []

    private struct Source: Equatable { let person: String?, revision: Int, categories: [DailyBook.Category] }
    /// Only in one's own Daily, and only for someone who may change Family.
    private var person: String? {
        guard daily.isOwn, daily.phase == .ready, let member = ledger.member, member.canEdit else { return nil }
        return member.id
    }

    var body: some View {
        let book = daily.book, hidden = book.categories.filter { $0.removed == true }
        List {
            SwiftUI.Group {
                if !old.isEmpty, search.isEmpty { fromFamily }
                ForEach(book.groups) { group in
                    let list = book.categories.filter { $0.group == group.id && $0.removed != true && (search.isEmpty || $0.name.localizedStandardContains(search)) }
                    if search.isEmpty || !list.isEmpty {
                        Section {
                            ForEach(list) { category in
                                Button { editing = category } label: { row(category, group.color) }.foregroundStyle(.primary)
                                    .swipeActions { Button("Hide", systemImage: "eye.slash") { hide(category, true) }.tint(Color(hex: "#6B7FA8")) }
                            }
                        } header: {
                            HStack { Text(group.name).foregroundStyle(Color.soft); Spacer(); Button("Edit") { self.group = group }.font(.subheadline).textCase(nil).accessibilityLabel("Edit group \(group.name)") }
                        }
                    }
                }
                if !hidden.isEmpty {
                    Section("Hidden") {
                        ForEach(hidden) { category in
                            HStack { row(category, "#6B7FA8"); Button("Show") { hide(category, false) }.buttonStyle(.bordered) }
                        }
                    }
                }
            }
            .listRowBackground(Color.card)
        }
        .page("Categories")
        .task(id: Source(person: person, revision: ledger.revision, categories: book.categories)) {
            guard let person, UserDefaults.standard.string(forKey: DailyBook.OldCategory.hidden(person)) != "1" else { return old = [] }
            old = ledger.core.oldCategories(daily.book)
        }
        .searchable(text: $search, prompt: "Search categories")
        .toolbar {
            Menu("Add", systemImage: "plus") {
                Button("New category") { making = true }
                Button("New group") { group = DailyBook.Group() }
            }
        }
        .sheet(item: $editing) { CategoryForm(category: $0, flow: .expense).environmentObject(daily) }
        .sheet(isPresented: $making) { CategoryForm(category: nil, flow: .expense).environmentObject(daily) }
        .sheet(item: $group) { GroupForm(group: $0).environmentObject(daily) }
        .reports(run)
    }

    /// One tap brings them here. Family keeps its copy, so old lines there keep their names.
    private var fromFamily: some View {
        Section {
            HStack(spacing: 12) {
                Badge(icon: "tray.and.arrow.down.fill", color: "#DDA033", size: 34).accessibilityHidden(true)
                VStack(alignment: .leading, spacing: 2) {
                    Text("From Family").font(.headline)
                    Text(old.map(\.name).formatted(.list(type: .and))).font(.subheadline).foregroundStyle(Color.soft)
                }
            }
            .accessibilityElement(children: .combine)
            Button(old.count == 1 ? "Add it to Daily" : "Add all \(old.count) to Daily", systemImage: "plus") {
                let list = old
                run { try await daily.change { try $0.bring(list) }; return "\(list.count) \(list.count == 1 ? "category" : "categories") added to Daily" }
            }
            Button("Hide this") {
                if let person { UserDefaults.standard.set("1", forKey: DailyBook.OldCategory.hidden(person)) }
                withAnimation(Motion.or(.snappy)) { old = [] }
            }
            .foregroundStyle(Color.soft).accessibilityLabel("Hide this: categories from Family, on this device")
        }
    }

    private func row(_ category: DailyBook.Category, _ color: String) -> some View {
        HStack(spacing: 12) { Badge(icon: category.icon, color: color, size: 34); Text(category.name); Spacer() }.contentShape(.rect)
    }

    private func hide(_ category: DailyBook.Category, _ hidden: Bool) {
        run { try await daily.change { book in
            guard var now = book.category(category.id) else { return }
            now.removed = hidden ? true : nil
            book.put(now)
        }; return nil }
    }
}

struct CategoryForm: View {
    let isNew: Bool
    @EnvironmentObject private var daily: DailyStore
    @State private var category: DailyBook.Category

    init(category: DailyBook.Category?, flow: DailyBook.Flow) {
        isNew = category == nil
        let groups = DailyStore.shared.book.groups
        _category = State(initialValue: category ?? DailyBook.Category(group: (groups.first { $0.type == flow } ?? groups.first)?.id ?? ""))
    }

    var body: some View {
        DailySheet(title: isNew ? "New category" : "Edit category", ready: !category.name.trimmingCharacters(in: .whitespaces).isEmpty && !category.group.isEmpty) {
            var category = category
            category.name = String(category.name.trimmingCharacters(in: .whitespaces).prefix(60))
            return { $0.put(category) }
        } content: {
            Section {
                TextField("Name", text: $category.name)
                Picker("Group", selection: $category.group) { ForEach(daily.book.groups) { Text($0.name).tag($0.id) } }
                if !isNew { Toggle("Hidden", isOn: Binding(get: { category.removed == true }, set: { category.removed = $0 ? true : nil })) }
            } footer: { Quiet { Text(isNew ? "Its colour comes from the group." : "A hidden category keeps its old transactions and is not offered for new ones.") } }
            Section("Icon") { IconPicker(icon: $category.icon, color: daily.book.groups.first { $0.id == category.group }?.color ?? "#6B7FA8") }
        }
    }
}

private struct GroupForm: View {
    @State var group: DailyBook.Group
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var deleting = false
    @StateObject private var run = Runner()

    var body: some View {
        let isNew = !daily.book.groups.contains { $0.id == group.id }
        let empty = !daily.book.categories.contains { $0.group == group.id }
        DailySheet(title: isNew ? "New group" : "Edit group", ready: !group.name.trimmingCharacters(in: .whitespaces).isEmpty) {
            var group = group
            group.name = String(group.name.trimmingCharacters(in: .whitespaces).prefix(60))
            return { $0.put(group) }
        } content: {
            Section {
                TextField("Name", text: $group.name)
                Picker("For", selection: $group.type) { ForEach(DailyBook.Flow.allCases) { Text($0.name).tag($0) } }
            }
            Section("Colour") { ColorPick(color: $group.color) }
            if !isNew {
                Section { Button("Delete group", role: .destructive) { deleting = true }.disabled(!empty) } footer: { Quiet { if !empty { Text("Move its categories to another group first.") } } }
            }
        }
        .alert("Delete \(group.name)?", isPresented: $deleting) {
            Button("Delete", role: .destructive) {
                let id = group.id
                run { try await daily.change { book in if !book.categories.contains(where: { $0.group == id }) { book.groups.removeAll { $0.id == id } } }; dismiss(); return nil }
            }
            Button("Cancel", role: .cancel) {}
        }
        .reports(run)
    }
}

// MARK: - Repeating

struct DailyBills: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var draft: EntryDraft?
    /// What is left of Family's old fixed costs, to make repeating.
    @State private var old: OldFixed?
    @State private var opened: OldFixedOffer.Opened?

    var body: some View {
        let sums = daily.sums
        ScrollView {
            VStack(spacing: 16) {
                if old?.lines.isEmpty == false { OldFixedRow(old: $old, opened: $opened) }
                if sums.book.bills.isEmpty {
                    ContentUnavailableView {
                        Label { Text("Nothing repeats yet") } icon: { Image(systemName: "repeat").foregroundStyle(Color(hex: "#8C6BB8").gradient) }
                    } description: { Text("Add rent, salary or a subscription once, and Daily adds it each time it is due.") }
                }
                ForEach(DailyBook.EntryKind.allCases) { kind in
                    let list = sums.book.bills.filter { $0.type == kind }.sorted { ($0.next, $0.id) < ($1.next, $1.id) }
                    if !list.isEmpty {
                        Panel(title: kind == .income ? "Income" : "\(kind.name)s") {
                            ForEach(list) { ComingRow(item: .init(entry: $0.entry(on: $0.next), bill: $0)) }
                        }
                    }
                }
                let month = sums.upcoming(days: 30).filter { $0.bill != nil && $0.entry.type == .expense }.reduce(0) { $0 + sums.worth($1.entry) }
                if month > 0 { Text("\(sums.text(month)) of expenses in the next 30 days").font(.subheadline).foregroundStyle(Color.soft) }
            }
            .padding(16).frame(maxWidth: 720).frame(maxWidth: .infinity)
        }
        .page("Repeating")
        .toolbar { Button("Add", systemImage: "plus") { draft = EntryDraft(.expense, repeats: .month) }.disabled(daily.isEmpty) }
        .sheet(item: $draft) { DailyEntryForm(draft: $0).environmentObject(daily) }
        .modifier(OldFixedOffer(old: $old, opened: $opened))
    }
}

// MARK: - Reminders and widgets

struct DailyReminders: View {
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.scenePhase) private var scene
    @State private var reminders = Reminders.saved()
    @State private var blocked = false

    var body: some View {
        Form {
            SwiftUI.Group {
                Section {
                    Toggle("Add today's transactions", isOn: $reminders.daily)
                    if reminders.daily {
                        DatePicker("Time", selection: Binding(
                            get: { Calendar.current.startOfDay(for: Date()).addingTimeInterval(Double(reminders.dailyMinute) * 60) },
                            set: { let time = Calendar.current.dateComponents([.hour, .minute], from: $0); reminders.dailyMinute = (time.hour ?? 20) * 60 + (time.minute ?? 0) }
                        ), displayedComponents: .hourAndMinute)
                    }
                    Toggle("Weekly summary", isOn: Binding(get: { reminders.weekly == true }, set: { reminders.weekly = $0 }))
                    Toggle("The evening before a bill", isOn: Binding(get: { reminders.bills == true }, set: { reminders.bills = $0 }))
                } footer: { Quiet {
                    if blocked { Text("Notifications are off for Barakah. Your choices are kept and start once you turn notifications on.").foregroundStyle(Color("Bad")) }
                    else { Text("The weekly summary comes on the first morning of the week. No notification shows an amount.") }
                } }
                if blocked {
                    Button("Turn on notifications in Settings") { if let url = URL(string: UIApplication.openNotificationSettingsURLString) { UIApplication.shared.open(url) } }
                }
            }
            .listRowBackground(Color.card)
        }
        .page("Reminders")
        .onChange(of: reminders) { _, next in Task { blocked = await !next.apply(); daily.planBills() } }
        .task(id: scene) { if scene == .active, reminders.anyOn { blocked = await !reminders.apply() } }
    }
}

private struct DailyWidgetHelp: View {
    @AppStorage("widgetAmounts") private var amounts = false

    var body: some View {
        Form {
            SwiftUI.Group {
                Section("Add one") {
                    Label("Press and hold an empty place on your Home Screen", systemImage: "1.circle.fill")
                    Label("Tap Edit, then Add Widget", systemImage: "2.circle.fill")
                    Label("Search for Barakah and choose Daily", systemImage: "3.circle.fill")
                }
                Section {
                    Toggle("Show amounts in widgets", isOn: $amounts)
                } footer: { Quiet { Text("Amounts are hidden while the phone is locked. The buttons to add an expense, income or transfer work either way.") } }
            }
            .listRowBackground(Color.card)
        }
        .page("Widgets").onChange(of: amounts) { LedgerStore.shared.updateWidgets() }
    }
}

// MARK: - Import

struct DailyImportView: View {
    /// A file's name and table, when the main Import already read it.
    var start: (name: String, csv: String)? = nil
    @EnvironmentObject private var daily: DailyStore
    @Environment(\.dismiss) private var dismiss
    @State private var choosing = false
    @State private var file: DailyImport?
    @State private var name = ""
    @State private var result: DailyImport.Result?
    @State private var working = false
    /// The book `result` was made from. While it is still the newest, that work is not done twice.
    @State private var counted: DailyBook?
    @State private var forgetting: DailyImport.Earlier?
    /// The sample as a real file, so saving it keeps its name.
    @State private var sample: URL?
    @StateObject private var run = Runner()

    var body: some View {
        NavigationStack {
            Form {
                SwiftUI.Group {
                    if let file { check(file) } else {
                        Section {
                            Button("Choose a file", systemImage: "folder") { choosing = true }
                        } footer: { Quiet { Text("A CSV or Excel file.") } }
                        guide
                        earlier
                    }
                }
                .listRowBackground(Color.card)
            }
            .page("Import")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                if file != nil { ToolbarItem(placement: .confirmationAction) { Button("Import", action: save).fontWeight(.semibold).disabled(result.map { !$0.full.isEmpty || ($0.added == 0 && $0.removed == 0 && $0.setUp.isEmpty && $0.newCategories.isEmpty) } ?? true || working) } }
            }
            .fileImporter(isPresented: $choosing, allowedContentTypes: [.commaSeparatedText, .tabSeparatedText, .plainText, .excel]) { picked in
                run { try await read(try picked.get()); return nil }
            }
            .task {
                sample = sample ?? (try? Files.write(Data(("\u{FEFF}" + DailyImport.sample).utf8), "barakah-import-sample.csv"))
                guard let start, file == nil else { return }
                run {
                    name = start.name
                    file = try DailyImport(start.csv)
                    file?.name = start.name
                    count()
                    return nil
                }
            }
            .reports(run)
            .interactiveDismissDisabled(run.busy)
            .confirmationDialog(forgetting.map { "Remove \($0.name)?" } ?? "", isPresented: Binding(get: { forgetting != nil }, set: { if !$0 { forgetting = nil } }), titleVisibility: .visible, presenting: forgetting) { one in
                Button("Remove", role: .destructive) { forget(one) }
            } message: { one in
                Text("Takes out the \(one.left) \(one.left == 1 ? "transaction" : "transactions") this import added, and any wallet or category it made that nothing else uses. You can import the file again later.")
            }
        }
    }

    private static let steps = [
        ("square.and.arrow.up.fill", "#3D7A9A", "1. Export from Barakah", "Open Daily tools, then Export. Choose CSV or Excel, and Everything."),
        ("doc.text.fill", "#DDA033", "2. Choose that file here", "Leave its column names as they are. A file from another app, a bank or a spreadsheet works too."),
        ("checkmark", "#2FB79A", "3. Check, then import", "You see what will be added first. Nothing is saved until you press Import."),
    ]

    /// Which file, and how, the same as on the website.
    @ViewBuilder private var guide: some View {
        Section {
            ForEach(Self.steps, id: \.2) { step in told(step.0, step.1, step.2, step.3) }
        } header: { Text("The best file is Barakah's own").foregroundStyle(Color.soft) } footer: { Quiet { Text("It comes back with every transaction, wallet, category and colour, and importing it twice adds nothing twice.") } }
        Section {
            DisclosureGroup("Every column, and what it means") {
                Text("Only Date and Amount are needed. The first row holds the names, in any order, and each row after it is one transaction.").font(.footnote).foregroundStyle(Color.soft)
                ForEach(DailyImport.guide) { column in
                    told(column.icon, column.color, column.name, column.words, need: column.need, example: column.example)
                }
            }
            if let sample { ShareLink(item: sample) { Label("Save a sample file", systemImage: "square.and.arrow.down") } }
            DisclosureGroup("What a file does not hold") {
                Text("A PDF or a photo is for reading only and can't be imported. Repeating transactions, your budget, settings and receipt photos are not in a CSV or Excel file from Daily. To keep the first three, use Export everything in Reports and backup.").font(.footnote).foregroundStyle(Color.soft)
            }
        }
    }

    private func told(_ icon: String, _ color: String, _ title: String, _ words: String, need: String = "", example: String = "") -> some View {
        HStack(alignment: .top, spacing: 12) {
            Badge(icon: icon, color: color, size: 34)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.weight(.semibold))
                if !need.isEmpty { Text(need).font(.caption.weight(.semibold)).foregroundStyle(need == "Needed" ? Color.brand : Color.soft) }
                Text(words).font(.footnote).foregroundStyle(Color.soft)
                if !example.isEmpty { Text("Example: \(Text(example).monospaced())").font(.footnote).foregroundStyle(Color.soft) }
            }
        }
        .padding(.vertical, 2)
        .accessibilityElement(children: .combine)
    }

    /// Each earlier import, to take out on its own.
    @ViewBuilder private var earlier: some View {
        let list = DailyImport.earlier(daily.book)
        if !list.isEmpty {
            Section {
                ForEach(list) { one in
                    Line {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(one.name)
                            Text("\(one.at > 0 ? Date(timeIntervalSince1970: one.at).formatted(date: .abbreviated, time: .omitted) : "Before Dec 2026"), \(one.left) \(one.left == 1 ? "transaction" : "transactions")").font(.footnote).foregroundStyle(Color.soft)
                        }
                        Gap()
                        Button("Remove") { forgetting = one }.buttonStyle(.borderless).frame(minWidth: 44, minHeight: 44).contentShape(Rectangle()).accessibilityLabel("Remove \(one.name)")
                    }
                }
            } header: { Text("Earlier imports").foregroundStyle(Color.soft) } footer: { Quiet { Text("Remove takes out only what that import added. Transactions you typed and other imports stay.") } }
        }
    }

    private func forget(_ one: DailyImport.Earlier) {
        run {
            // Taking out a whole import is hard to undo, so it asks for Face ID or the phone's passcode first.
            guard await AppLock.shared.ask("Remove \(one.name)") else { throw DailyProblem("Nothing was removed.") }
            var gone = 0
            try await daily.change { book in
                let out = DailyImport.remove(one.id, from: book)
                gone = out.removed
                book = out.book
            }
            return gone == 1 ? "1 transaction removed" : "\(gone) transactions removed"
        }
    }

    @ViewBuilder private func check(_ file: DailyImport) -> some View {
        Section(name) {
            if working { ProgressView() } else if let result {
                if !result.full.isEmpty { Label { Text(result.full) } icon: { Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(Color("Bad")) } }
                if result.added == 0, result.known > 0, result.skipped.isEmpty { Text("Everything in this file is already here.") }
                figure("Will be added", result.added)
                if result.known > 0 { figure("Already here", result.known) }
                if result.removed > 0 { figure("Earlier imports taken out", result.removed) }
                if !result.setUp.isEmpty { names("Wallets set up", result.setUp) }
                let others = result.newWallets.filter { !result.setUp.contains($0) }
                if !others.isEmpty { names("New wallets", others) }
                if !result.newCategories.isEmpty { names("New categories", result.newCategories) }
                if result.shortened > 0 {
                    Label {
                        Text("\(result.shortened) \(result.shortened == 1 ? "note is" : "notes are") longer than \(DailyBook.noteLimit) characters. Only the first \(DailyBook.noteLimit) of each will be kept.")
                            .font(.footnote)
                    } icon: { Image(systemName: "scissors").foregroundStyle(Color("Bad")) }
                }
                if !result.skipped.isEmpty {
                    DisclosureGroup("\(result.skipped.count) left out, and how to fix \(result.skipped.count == 1 ? "it" : "them")") {
                        ForEach(result.skipped.prefix(50), id: \.row) { Text("Row \($0.row). \($0.reason)").font(.footnote).foregroundStyle(Color.soft) }
                        if result.skipped.count > 50 { Text("And \(result.skipped.count - 50) more.").font(.footnote).foregroundStyle(Color.soft) }
                    }
                }
            }
        }
        if daily.book.entries.contains(where: DailyImport.imported) {
            Section {
                Toggle("Replace earlier imports", isOn: Binding(get: { file.replace }, set: { self.file?.replace = $0; count() }))
            } footer: { Quiet { Text("Takes out transactions you imported before that are not in this file. Ones you typed in stay.") } }
        }
        if file.dayUnsure {
            Section {
                Picker("Dates are written", selection: Binding(get: { file.dayFirst }, set: { self.file?.dayFirst = $0; count() })) {
                    Text("Month first").tag(false); Text("Day first").tag(true)
                }
            } footer: { Quiet { Text("The dates in this file could be read either way. Check the first ones below.") } }
        }
        if let result, result.added > 0 {
            Section("The first few") {
                ForEach(result.book.entries.suffix(result.added).prefix(4)) { entry in
                    Line {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(result.book.title(entry))
                            Text("\(entry.type.name), \(entry.date.words(daily.sums.today)), \(result.book.wallet(entry.wallet)?.name ?? "")").font(.footnote).foregroundStyle(Color.soft)
                        }
                        Gap()
                        Text((result.book.wallet(entry.wallet)?.currency ?? .usd).text(entry.amount)).monospacedDigit()
                    }
                }
            }
        }
        Section {
            ForEach(DailyImport.Field.allCases) { field in
                Picker(field.name, selection: Binding(get: { file.columns[field] ?? -1 }, set: { self.file?.columns[field] = $0 < 0 ? nil : $0; count() })) {
                    Text("Not in the file").tag(-1)
                    ForEach(file.heads.indices, id: \.self) { Text(file.heads[$0].isEmpty ? "Column \($0 + 1)" : file.heads[$0]).tag($0) }
                }
            }
        } header: { Text("Columns").foregroundStyle(Color.soft) } footer: { Quiet { Text("Barakah guessed these from the names in the file. " + (result?.setUp.isEmpty == false ? "Wallet balances come from the file." : "New wallets start at zero, so set each one's balance after the import.")) } }
    }

    private func figure(_ name: String, _ count: Int) -> some View { LabeledContent(name) { Text("\(count)").monospacedDigit().foregroundStyle(Color.soft) } }
    private func names(_ title: String, _ list: [String]) -> some View {
        VStack(alignment: .leading, spacing: 2) { Text("\(title): \(list.count)"); Text(list.formatted()).font(.footnote).foregroundStyle(Color.soft) }
    }

    private func read(_ url: URL) async throws {
        // Off the main thread: a large file takes a while to open and to read.
        let made = try await Task.detached { try Self.opened(url) }.value
        (name, file) = (made.name, made)
        count()
    }

    nonisolated private static func opened(_ url: URL) throws -> DailyImport {
        let open = url.startAccessingSecurityScopedResource()
        defer { if open { url.stopAccessingSecurityScopedResource() } }
        let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
        guard size <= DailyImport.mostBytes else { throw DailyProblem("This file is too big. Export a shorter time and import it in parts.") }
        let data = try Data(contentsOf: url)
        let text = data.starts(with: [0x50, 0x4B]) ? try excelText(data) : try DailyImport.text(data)
        var file = try DailyImport(text)
        file.name = url.lastPathComponent
        return file
    }

    /// The page of an Excel file that holds transactions, as CSV: Barakah's own page first, then the first page.
    nonisolated static func excelText(_ data: Data) throws -> String {
        let core = LedgerCore()
        _ = try core.load("{}")
        let read = try core.readExcel(data)
        if let problem = read.problem { throw DailyProblem(problem) }
        if read.kind == "whole", let book = try core.excelDaily(data) { return try core.dailyTable(book) }
        guard read.kind == "pages", let pages = read.pages, let page = pages.first(where: { ["for import", "daily"].contains($0.name.lowercased()) }) ?? pages.first else {
            throw DailyProblem("This file holds years, not Daily. Tap your profile button at the top, then Reports and backup, then Import a file.")
        }
        return page.csv
    }

    /// Off the main thread, because a file can hold years.
    private func count() {
        guard let file else { return }
        let (book, today, rates) = (daily.book, daily.sums.today, daily.sums.rates)
        working = true
        Task {
            let made = await Task.detached { file.into(book, today: today, rates: rates) }.value
            guard self.file?.columns == file.columns, self.file?.dayFirst == file.dayFirst, self.file?.replace == file.replace else { return }
            (result, counted) = (made, book)
            working = false
        }
    }

    private func save() {
        guard let file, let result, let counted else { return }
        let added = result.added, removing = result.removed
        run {
            if removing > 0, !(await AppLock.shared.ask("Take out \(removing) earlier imported transactions")) {
                throw DailyProblem("Nothing was imported. Taking out earlier imports needs \(Biometry.now == .passcode ? "your passcode" : Biometry.now.orPasscode).")
            }
            // Read again onto the newest book, so nothing from another phone is lost.
            let (today, rates) = (daily.sums.today, daily.sums.rates)
            try await daily.change { book in
                let made = book == counted ? result : file.into(book, today: today, rates: rates)
                guard made.full.isEmpty else { throw DailyProblem(made.full) }
                book = made.book
            }
            daily.month = 0
            DispatchQueue.main.asyncAfter(deadline: .now() + 1) { dismiss() }
            return added == 1 ? "1 transaction added" : "\(added) transactions added"
        }
    }
}

// MARK: - Settings

struct DailySettings: View {
    @EnvironmentObject private var daily: DailyStore
    @StateObject private var run = Runner()
    @State private var choosing = false

    /// "₹85 for $1", never "$0.01 for ₹1": the stronger money is the one that counts as 1.
    private var about: String {
        let sums = daily.sums, main = daily.book.settings.currency
        var others: [Money] = []
        for money in sums.countries.map({ Land.of($0).money }) + daily.book.wallets.map(\.currency) where money != main && !others.contains(money) { others.append(money) }
        let words = others.prefix(4).map { money -> String in
            let (one, more) = sums.convert(1, from: main, to: money) >= 1 ? (main, money) : (money, main)
            return "\(more.text(sums.convert(1, from: one, to: more))) for \(one.text(1))"
        }
        return words.isEmpty ? "" : " Exchange rates now: \(words.joined(separator: ", "))."
    }
    private func totals(_ now: DailyBook.Settings) -> [Money] {
        var list: [Money] = []
        for money in [now.currency] + daily.sums.countries.map({ Land.of($0).money }) + [.usd, .inr] where !list.contains(money) { list.append(money) }
        return list
    }

    var body: some View {
        let book = daily.book, now = book.settings, countries = daily.sums.countries
        Form {
            SwiftUI.Group {
                Section("Countries") {
                    ForEach(countries, id: \.self) { country in LabeledContent(Land.of(country).flagged) { Text(Land.of(country).money.name).foregroundStyle(Color.soft) } }
                    Button("Add or remove countries") { choosing = true }
                }
                Section {
                    Picker(countries.count > 1 ? "Show all together in" : "Currency", selection: Binding(get: { now.currency }, set: { value in let rates = daily.sums.rates; set { $0.show(in: value, rates) } })) {
                        ForEach(totals(now)) { Text($0.name).tag($0) }
                    }
                    Toggle("Show cents", isOn: bind(\.decimals))
                    Toggle("Round totals", isOn: bind(\.roundTotals))
                } footer: { Quiet { Text((countries.count > 1 ? "Each country on its own is always in its own currency." : "Totals are shown in this currency.") + about) } }
                Section("New transactions start with") {
                    usual("Expense", .expense, \.expenseCategory)
                    usual("Income", .income, \.incomeCategory)
                    Picker("Wallet", selection: Binding(get: { now.wallet ?? "" }, set: { id in set { $0.settings.wallet = id.isEmpty ? nil : id } })) {
                        Text("First spending wallet").tag("")
                        ForEach(book.wallets.filter { !$0.archived }) { Text($0.name).tag($0.id) }
                    }
                }
                PageColoursSection()
            }
            .listRowBackground(Color.card)
        }
        .page("Settings").reports(run)
        .sheet(isPresented: $choosing) { CountriesForm().environmentObject(daily) }
    }

    private func set(_ edit: @escaping (inout DailyBook) -> Void) { run { try await daily.change(edit); return nil } }
    private func bind<Value>(_ path: WritableKeyPath<DailyBook.Settings, Value>) -> Binding<Value> {
        Binding(get: { daily.book.settings[keyPath: path] }, set: { value in set { $0.settings[keyPath: path] = value } })
    }
    private func usual(_ name: String, _ flow: DailyBook.Flow, _ path: WritableKeyPath<DailyBook.Settings, String>) -> some View {
        Picker(name, selection: bind(path)) {
            ForEach(daily.book.groups.filter { $0.type == flow }) { group in
                Section(group.name) { ForEach(daily.book.categories.filter { $0.group == group.id && $0.removed != true }) { Text($0.name).tag($0.id) } }
            }
        }
    }
}
