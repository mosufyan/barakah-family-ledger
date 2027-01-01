import SwiftUI

/// What each role can do, the household's rules and its limits. The words, colours and answers come from the website's
/// own list, so both apps always say the same.
struct GoodToKnow: Decodable {
    struct Line: Decodable, Identifiable { let id, symbol, title: String; let can: Bool }
    struct Role: Decodable, Identifiable {
        let id, name, a, symbol, color, short, about: String
        let given: Bool
        let lines: [Line]
    }
    struct Fact: Decodable, Identifiable { let symbol, color, title, detail: String; var id: String { title } }
    let roles: [Role]
    let given: [String]
    let limits, rules: [Fact]

    /// Contributor came with the newest website. An older one would make them a Viewer without a word.
    func offered(newest: Bool) -> [Role] { given.filter { newest || $0 != "contributor" }.compactMap { id in roles.first { $0.id == id } } }

    @MainActor static let all: GoodToKnow = LedgerStore.shared.core.goodToKnow()
    @MainActor static func role(_ id: String) -> Role { all.roles.first { $0.id == id } ?? all.roles[all.roles.count - 1] }
    /// The roles an owner can give, in the order they are offered.
    @MainActor static var choices: [Role] { all.offered(newest: LedgerStore.shared.household?.isNewest == true) }
}

/// One role as a coloured card: its picture, its name, and a tick or a cross for each thing.
struct RoleCard: View {
    let role: GoodToKnow.Role
    var chosen: Bool?
    @ScaledMetric(relativeTo: .body) private var signs = 24.0

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                Badge(icon: role.symbol, color: role.color, size: 44)
                VStack(alignment: .leading, spacing: 1) {
                    Text(role.name).font(.headline).fixedSize(horizontal: false, vertical: true)
                    Text(role.short).font(.subheadline).foregroundStyle(Color.soft).fixedSize(horizontal: false, vertical: true)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                if let chosen {
                    Image(systemName: chosen ? "checkmark.circle.fill" : "circle").font(.title2)
                        .foregroundStyle(Color(hex: role.color)).accessibilityHidden(true)
                }
            }
            if chosen != false {
                ForEach(role.lines) { line in
                    HStack(spacing: 10) {
                        Image(systemName: line.symbol).foregroundStyle(Color(hex: role.color)).frame(width: signs)
                        Text(line.title).font(.subheadline).fixedSize(horizontal: false, vertical: true)
                        Spacer(minLength: 0)
                        Image(systemName: line.can ? "checkmark.circle.fill" : "xmark.circle.fill")
                            .symbolRenderingMode(.palette).foregroundStyle(.white, Color(hex: line.can ? "#1B7A4B" : "#B4412A"))
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(line.title): \(line.can ? "yes" : "no")")
                }
            }
        }
        .padding(16)
        .background(Color(hex: role.color).opacity(0.13), in: .rect(cornerRadius: 20))
        .overlay { if chosen == true { RoundedRectangle(cornerRadius: 20).strokeBorder(Color(hex: role.color), lineWidth: 2.5) } }
    }
}

/// The roles to choose from. The chosen one opens to show what it can do.
struct RolePicker: View {
    @Binding var role: String

    var body: some View {
        VStack(spacing: 10) {
            ForEach(GoodToKnow.choices) { one in
                Button { withAnimation(.snappy) { role = one.id } } label: { RoleCard(role: one, chosen: role == one.id) }
                    .buttonStyle(.plain)
                    .accessibilityAddTraits(role == one.id ? .isSelected : [])
            }
        }
        .sensoryFeedback(.selection, trigger: role)
    }
}

/// Every role, the rules and the limits on one page.
struct GoodToKnowPage: View {
    /// The signed-in person's role, shown first.
    var mine = ""

    var body: some View {
        let all = GoodToKnow.all
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                if !mine.isEmpty {
                    title("Your role")
                    RoleCard(role: GoodToKnow.role(mine))
                    title("The other roles")
                }
                ForEach(all.roles.filter { $0.id != mine }) { RoleCard(role: $0) }
                facts("Rules", all.rules)
                facts("Limits", all.limits)
            }
            .padding()
        }
        .background(Color("Page"))
        .page("Roles and limits")
    }

    private func title(_ words: String) -> some View {
        Text(words).font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader)
    }

    private func facts(_ title: String, _ list: [GoodToKnow.Fact]) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            self.title(title)
            ForEach(list) { fact in
                HStack(spacing: 12) {
                    Badge(icon: fact.symbol, color: fact.color, size: 38)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(fact.title).fontWeight(.semibold)
                        Text(fact.detail).font(.subheadline).foregroundStyle(Color.soft)
                    }
                }
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(16)
        .background(Color("CardFill"), in: .rect(cornerRadius: 20))
    }
}
