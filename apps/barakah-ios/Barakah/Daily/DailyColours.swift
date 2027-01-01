import SwiftUI

/// "Page colours" in Daily's settings: pick a page from its small picture, then its top and the rest of it.
struct PageColoursSection: View {
    @EnvironmentObject private var daily: DailyStore
    @State private var page = PageKind.overview
    /// Colours on their way from the system's picker, which sends one for every small move of a finger.
    @State private var moving: [Spot: String] = [:]
    @State private var resetting = false
    @State private var problem: String?

    private struct Spot: Hashable { let page: PageKind; let isTop: Bool }

    /// What is saved, with the colour a finger is choosing now.
    private var now: DailyBook.Settings {
        var now = daily.book.settings
        for (spot, hex) in moving { spot.isTop ? now.setTop(spot.page, hex) : now.setRest(spot.page, hex) }
        return now
    }
    private var original: Bool {
        var first = now
        first.resetColours()
        return PageKind.allCases.allSatisfy { now.pickedTop($0) == first.pickedTop($0) && now.pickedRest($0) == first.pickedRest($0) }
    }

    var body: some View {
        let now = now
        Section {
            ViewThatFits(in: .horizontal) {
                HStack(spacing: 2) { pictures(now) }
                ScrollView(.horizontal) { HStack(spacing: 12) { pictures(now) } }.scrollIndicators(.hidden)
            }
            .padding(.vertical, 6)
            .sensoryFeedback(.selection, trigger: page)
            row("Top", Spot(page: page, isTop: true), now.pickedTop(page))
            Toggle("Match the top", isOn: Binding(get: { now.matchesTop(page) }, set: { on in let page = page; change { $0.match(page, on) } }))
                .accessibilityHint("The rest of \(page.name) uses the same colour as its top")
            if !now.matchesTop(page) { row("Rest of the page", Spot(page: page, isTop: false), now.pickedRest(page)) }
            Button("Reset to original") { resetting = true }.disabled(original)
                .confirmationDialog("Reset the colours of all five pages?", isPresented: $resetting, titleVisibility: .visible) {
                    Button("Reset to original") { moving = [:]; change { $0.resetColours() } }
                }
        } header: { SoftTitle(words: "Page colours") } footer: { Quiet {
            if let problem { Text(problem).foregroundStyle(Color("Bad")) } else { Text("These colours are yours, on your iPhone and on the website.") }
        } }
        .task(id: moving) {
            guard !moving.isEmpty else { return }
            try? await Task.sleep(for: .milliseconds(500))
            if !Task.isCancelled { keep() }
        }
        .onDisappear(perform: keep)
    }

    @ViewBuilder private func pictures(_ now: DailyBook.Settings) -> some View {
        ForEach(PageKind.allCases) { one in
            Button { withAnimation(Motion.or(.snappy)) { page = one } } label: {
                VStack(spacing: 6) {
                    PagePicture(top: now.top(one), rest: now.pickedRest(one))
                        .padding(3)
                        .overlay { RoundedRectangle(cornerRadius: 15, style: .continuous).strokeBorder(page == one ? Color.primary : .clear, lineWidth: 2) }
                    Text(one.name).font(.caption.weight(page == one ? .bold : .medium)).foregroundStyle(page == one ? Color.primary : .soft).lineLimit(1).fixedSize()
                }
                .frame(minWidth: 58, maxWidth: .infinity, minHeight: 44).contentShape(.rect)
            }
            .buttonStyle(.plain).fixedShape(.accessibility2)
            .accessibilityLabel("\(one.name) colours").accessibilityAddTraits(page == one ? .isSelected : [])
        }
    }

    private func row(_ name: String, _ spot: Spot, _ picked: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(name).font(.headline).accessibilityAddTraits(.isHeader)
            ColorPick(color: Binding(get: { picked }, set: { hex in moving[spot] = nil; save([spot: hex]) }), choices: DailyIcons.pages)
                .accessibilityElement(children: .contain).accessibilityLabel(name)
            ColorPicker(selection: Binding(get: { Color(hex: picked) }, set: { moving[spot] = Self.hex($0) }), supportsOpacity: false) {
                HStack(spacing: 6) {
                    Text("Any colour").accessibilityLabel("Any colour, \(name.lowercased())")
                    if !DailyIcons.pages.contains(picked) { Image(systemName: "checkmark").font(.footnote.bold()).foregroundStyle(Color.brand).accessibilityLabel("Chosen") }
                }
            }
            .frame(minHeight: 44)
            if PageColour.darkened(picked) != picked {
                Label("Darkened a little so white text stays readable", systemImage: "circle.righthalf.filled").labelStyle(.close)
                    .font(.footnote).foregroundStyle(Color.soft)
            }
        }
        .padding(.vertical, 4)
    }

    private static func hex(_ color: Color) -> String {
        var (r, g, b): (CGFloat, CGFloat, CGFloat) = (0, 0, 0)
        UIColor(color).getRed(&r, green: &g, blue: &b, alpha: nil)
        return PageColour.hex([r, g, b].map { Double($0) * 255 })
    }

    private func keep() {
        let chosen = moving
        guard !chosen.isEmpty else { return }
        moving = [:]
        save(chosen)
    }
    private func save(_ chosen: [Spot: String]) {
        change { settings in for (spot, hex) in chosen { spot.isTop ? settings.setTop(spot.page, hex) : settings.setRest(spot.page, hex) } }
    }
    private func change(_ edit: @escaping (inout DailyBook.Settings) -> Void) {
        do { try daily.changeNow { edit(&$0.settings) }; problem = nil } catch { problem = error.localizedDescription }
    }
}

/// A page, very small, in two colours.
private struct PagePicture: View {
    let top, rest: String
    @Environment(\.colorScheme) private var scheme

    var body: some View {
        let shades = scheme == .dark ? PageColour.dark(rest) : PageColour.light(rest)
        VStack(spacing: 5) {
            Color(hex: top)
                .overlay {
                    VStack(spacing: 4) { Capsule().fill(.white.opacity(0.6)).frame(width: 16, height: 3); Capsule().fill(.white).frame(width: 28, height: 6) }
                }
                .frame(height: 34).clipShape(.rect(bottomLeadingRadius: 8, bottomTrailingRadius: 8, style: .continuous))
            VStack(spacing: 4) {
                HStack(spacing: 3) { ForEach(0..<3) { RoundedRectangle(cornerRadius: 2.5).fill(Color(hex: shades.accent).opacity($0 == 1 ? 1 : 0.25)).frame(height: 9) } }
                Capsule().fill(Color(hex: shades.accent)).frame(height: 3)
            }
            .padding(5).background(Color(hex: shades.card), in: .rect(cornerRadius: 6, style: .continuous)).padding(.horizontal, 5)
            Capsule().fill(Color(hex: shades.accent)).frame(height: 8).padding(.horizontal, 5)
            Spacer(minLength: 0)
        }
        .frame(width: 52, height: 88).background(Color(hex: shades.page))
        .clipShape(.rect(cornerRadius: 12, style: .continuous))
        .overlay { RoundedRectangle(cornerRadius: 12, style: .continuous).strokeBorder(Color.primary.opacity(0.12)) }
        .accessibilityHidden(true)
    }
}
