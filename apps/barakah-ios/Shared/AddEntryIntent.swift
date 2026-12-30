import AppIntents

/// One of the household's countries, to choose in Siri, Shortcuts and widgets.
struct Country: AppEntity {
    let place: HomePlace
    var id: String { place.id }
    var name: String { place.name }

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Country"
    static let defaultQuery = Countries()
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
}

/// The app writes the list down for this, so it also works while the app is closed.
struct Countries: EntityStringQuery {
    private var all: [Country] { Snapshot.read().places.map(Country.init) }

    func entities(for ids: [String]) async throws -> [Country] { all.filter { ids.contains($0.id) } }
    func suggestedEntities() async throws -> [Country] { all }
    func defaultResult() async -> Country? { all.first }
    func entities(matching words: String) async throws -> [Country] {
        let said = words.trimmingCharacters(in: .whitespaces).lowercased()
        let mine = said.hasPrefix("the ") ? String(said.dropFirst(4)) : said
        return all.filter { country in
            ([country.id, country.name, Land.of(country.id).name] + (country.id == "US" ? ["America", "States", "U.S."] : country.id == "GB" ? ["UK", "Britain", "England"] : country.id == "AE" ? ["UAE", "Emirates"] : []))
                .contains { $0.lowercased() == mine || ($0.count > 3 && $0.localizedStandardContains(mine)) }
        }
    }
}

/// What Daily records: money out, money in, or money moved between two wallets.
enum EntryType: String, AppEnum {
    case expense, income, transfer

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Type"
    static let caseDisplayRepresentations: [EntryType: DisplayRepresentation] = [
        .expense: .init(title: "expense", synonyms: ["spending", "purchase"]),
        .income: .init(title: "income", synonyms: ["salary", "earnings", "pay"]),
        .transfer: .init(title: "transfer", synonyms: ["move money", "moving money"]),
    ]

    var name: String { rawValue.capitalized }
    /// "Add an expense"
    var one: String {
        switch self {
        case .expense: "an expense"
        case .income: "income"
        case .transfer: "a transfer"
        }
    }
    var icon: String {
        switch self {
        case .expense: "minus"
        case .income: "plus"
        case .transfer: "arrow.left.arrow.right"
        }
    }
}

/// Opens Daily's form. Nothing is saved until someone presses Save there.
struct AddEntryIntent: AppIntent {
    static let title: LocalizedStringResource = "Open Daily's form"
    static let description = IntentDescription("Opens Daily in Barakah, ready for a new expense, income or transfer.")
    static let openAppWhenRun = true
    static let asked = Notification.Name("AddEntryAsked")

    @Parameter(title: "Type", default: .expense) var type: EntryType
    /// Empty means the country Daily is showing.
    @Parameter(title: "Country") var country: Country?

    static var parameterSummary: some ParameterSummary { Summary("Add \(\.$type) for \(\.$country)") }

    init() {}
    init(_ country: Country?, _ type: EntryType) {
        self.country = country
        self.type = type
    }

    @MainActor func perform() async throws -> some IntentResult {
        Snapshot.defaults.set("\(country?.id ?? "")/\(type.rawValue)", forKey: "askedToAdd")
        NotificationCenter.default.post(name: Self.asked, object: nil)
        return .result()
    }
}
