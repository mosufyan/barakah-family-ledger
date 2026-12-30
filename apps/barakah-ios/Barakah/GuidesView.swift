import SwiftUI

/// "How to use Barakah": every feature with a short demo, for what this person's role can do.
struct GuidesView: View {
    @EnvironmentObject private var store: LedgerStore
    @State private var typed = ""
    @State private var playing: LedgerCore.Guide?

    var body: some View {
        let found = store.core.guides(store.member?.role ?? "", typed: typed, homes: store.homes.homes.map(\.name))
        let groups = found.reduce(into: [String]()) { if !$0.contains($1.group) { $0.append($1.group) } }
        List {
            ForEach(groups, id: \.self) { group in
                Section(group) {
                    ForEach(found.filter { $0.group == group }) { guide in
                        Button { playing = guide } label: {
                            HStack(spacing: 12) {
                                Badge(icon: Demo.symbol(guide.icon), color: guide.color, size: 36)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(guide.title).font(.body.weight(.medium))
                                    Text(guide.about).font(.footnote).foregroundStyle(Color.soft)
                                }
                                Spacer(minLength: 0)
                                Image(systemName: "play.circle.fill").font(.title3).foregroundStyle(.tint).accessibilityHidden(true)
                            }
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain).accessibilityHint("Plays a short demo")
                    }
                }
                .listRowBackground(Color("CardFill"))
            }
        }
        .overlay { if found.isEmpty { EmptyState("Nothing found", systemImage: "magnifyingglass", description: Text("Try a shorter word, such as “zakat” or “add”.")) } }
        .searchable(text: $typed, placement: .navigationBarDrawer(displayMode: .always), prompt: "What do you want to do?")
        .page(Page.guides.look.title)
        .sheet(item: $playing) { GuidePlayer(guide: $0, all: found).environmentObject(store) }
    }
}

/// Plays guides like short stories: a film of the real app with one live caption under it.
/// "How it works" goes down to the steps, and a swipe left or right moves to the next feature.
struct GuidePlayer: View {
    let guide: LedgerCore.Guide
    /// The guides around it, in the order of the list. Empty plays this one alone.
    var all: [LedgerCore.Guide] = []
    @EnvironmentObject private var store: LedgerStore
    @Environment(\.dismiss) private var dismiss
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var showing = ""
    @State private var playing = false
    /// The place "Try it" asked for. It opens once this sheet has gone, so a sheet it brings up is never lost.
    @State private var after: String?

    private var list: [LedgerCore.Guide] { all.contains { $0.id == guide.id } ? all : [guide] }
    private var current: LedgerCore.Guide { list.first { $0.id == showing } ?? guide }

    var body: some View {
        NavigationStack {
            TabView(selection: $showing) {
                ForEach(list) { one in
                    GuidePage(guide: one, active: one.id == showing, playing: $playing) { after = one.open; dismiss() }.tag(one.id)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .background(Color("Page"))
            .navigationTitle(current.title).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
                ToolbarItem(placement: .primaryAction) { Button(playing ? "Pause" : "Play", systemImage: playing ? "pause.fill" : "play.fill") { playing.toggle() } }
            }
        }
        .onAppear {
            guard showing.isEmpty else { return }
            showing = guide.id
            // Films wait to be asked when motion is reduced or VoiceOver is reading.
            playing = !calm && !UIAccessibility.isVoiceOverRunning
        }
        .onDisappear { if let after { store.tryOut(after) } }
    }
}

/// One guide: its film with the caption for the step on screen, then the steps in words.
private struct GuidePage: View {
    let guide: LedgerCore.Guide
    /// Only the page in front plays.
    let active: Bool
    @Binding var playing: Bool
    let tryIt: () -> Void
    @Environment(\.colorScheme) private var scheme
    @Environment(\.dynamicTypeSize) private var textSize
    @State private var at = 0

    private var film: URL? { GuideFilm.url(guide.id, dark: scheme == .dark) }
    private struct Moment: Equatable { let at: Int, playing: Bool }

    var body: some View {
        GeometryReader { box in
            ScrollViewReader { reader in
                ScrollView {
                    VStack(spacing: 20) {
                        stage(box.size) { withAnimation(Motion.or(.snappy)) { reader.scrollTo("steps", anchor: .top) } }
                            .frame(minHeight: box.size.height)
                        words.id("steps").padding(.horizontal, 20).padding(.bottom, 28).frame(maxWidth: 560)
                    }
                    .frame(maxWidth: .infinity)
                }
                .scrollIndicators(.hidden)
            }
        }
        .background(LinearGradient(colors: [Color(hex: guide.color).opacity(0.36), Color(hex: guide.color).opacity(0.06)], startPoint: .top, endPoint: .bottom).ignoresSafeArea())
        .onChange(of: active) { if active { at = 0 } }
        // A guide with no film turns its captions by itself.
        .task(id: Moment(at: at, playing: playing && active && film == nil)) {
            guard playing, active, film == nil else { return }
            try? await Task.sleep(for: .seconds(max(4, 10 / Double(guide.steps.count))))
            guard !Task.isCancelled else { return }
            withAnimation(Motion.or(.snappy)) { at = (at + 1) % guide.steps.count }
        }
    }

    private func stage(_ box: CGSize, down: @escaping () -> Void) -> some View {
        let room = box.height - (textSize.isAccessibilitySize ? 270 : 180)
        // The shape of an iPhone's screen, as large as the page allows.
        let height = max(220, min(room, (box.width - 48) * 1304 / 600)), width = height * 600 / 1304, corner = width * 0.13
        return VStack(spacing: 14) {
            Button { playing.toggle() } label: {
                Group {
                    if let film {
                        FilmStage(url: film, starts: GuideFilm.starts(guide.id, dark: scheme == .dark, steps: guide.steps.count), playing: playing && active, step: $at)
                    } else {
                        RealScreen(place: guide.open, scene: guide.steps[at].scene, fill: true)
                    }
                }
                .frame(width: width, height: height).background(Color("Page")).clipShape(.rect(cornerRadius: corner, style: .continuous))
                .overlay { RoundedRectangle(cornerRadius: corner, style: .continuous).strokeBorder(Color(hex: guide.color).opacity(0.55), lineWidth: 2) }
                .overlay {
                    if !playing {
                        Image(systemName: "play.fill").font(.title2.weight(.bold)).foregroundStyle(.white)
                            .frame(width: 64, height: 64).background(.black.opacity(0.3), in: .circle).background(Color(hex: guide.color), in: .circle)
                    }
                }
                .shadow(color: .black.opacity(0.18), radius: 18, y: 8)
            }
            .buttonStyle(.plain).sensoryFeedback(.selection, trigger: playing).padding(.top, 8)
            .accessibilityLabel(playing ? "Pause the demo" : "Play the demo")
            VStack(spacing: 12) {
                HStack(spacing: 6) {
                    ForEach(guide.steps.indices, id: \.self) { index in
                        Capsule().fill(index == at ? Color(hex: guide.color) : Color.primary.opacity(0.18)).frame(width: index == at ? 22 : 8, height: 8)
                    }
                }
                .accessibilityHidden(true)
                Text(guide.steps[at].words).font(.headline).multilineTextAlignment(.center)
                    .lineLimit(textSize.isAccessibilitySize ? nil : 3).minimumScaleFactor(0.8).id(at).transition(.opacity)
                    .accessibilityLabel("Step \(at + 1) of \(guide.steps.count). \(guide.steps[at].words)").accessibilityAddTraits(.updatesFrequently)
                Button(action: down) {
                    Label("How it works", systemImage: "chevron.down").font(.subheadline.weight(.semibold)).frame(minWidth: 160, minHeight: 44).contentShape(.rect)
                }
                .buttonStyle(.plain).foregroundStyle(.tint).accessibilityHint("Goes down to the steps in words")
            }
            .animation(Motion.or(.snappy), value: at).padding(.horizontal, 24).frame(maxWidth: 520)
        }
        .frame(maxWidth: .infinity)
    }

    /// The steps in words. Tapping one jumps the film to it.
    private var words: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(spacing: 12) {
                Badge(icon: Demo.symbol(guide.icon), color: guide.color, size: 44)
                Text(guide.about).font(.callout).frame(maxWidth: .infinity, alignment: .leading)
            }
            steps
            reasons
            Button(action: tryIt) { Text("Try it").fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 32) }
                .buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand).buttonBorderShape(.capsule)
        }
        .padding(.top, 12)
    }

    private var steps: some View {
        VStack(spacing: 6) {
            ForEach(guide.steps.indices, id: \.self) { index in
                Button { at = index } label: {
                    HStack(spacing: 12) {
                        Text("\(index + 1)").font(.subheadline.bold()).foregroundStyle(index == at ? .white : .primary)
                            .frame(width: 30, height: 30).background(index == at ? Color(hex: Theme.dashboard) : Color(hex: Theme.dashboard).opacity(0.16), in: .circle)
                        Text(guide.steps[index].words).fontWeight(index == at ? .semibold : .regular).multilineTextAlignment(.leading)
                        Spacer(minLength: 0)
                    }
                    .padding(10).frame(minHeight: 48)
                    .background(index == at ? Color("CardFill") : .clear, in: .rect(cornerRadius: 16, style: .continuous)).contentShape(.rect)
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Step \(index + 1). \(guide.steps[index].words)").accessibilityAddTraits(index == at ? .isSelected : [])
            }
        }
    }

    private var reasons: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Why it helps").font(.system(.title3, design: .serif).weight(.semibold)).accessibilityAddTraits(.isHeader)
            ForEach(guide.good, id: \.self) { Label($0, systemImage: "checkmark") }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

/// A real picture of a place in the app, taken in the simulator with a made-up household
/// (scripts/capture-screens.sh). A place with no picture falls back to the drawn scene.
struct RealScreen: View {
    let place: String
    let scene: [LedgerCore.Guide.Block]
    let fill: Bool

    static func picture(_ place: String) -> UIImage? {
        let name = "screen-" + place.replacingOccurrences(of: "/", with: "-")
        let url = Bundle.main.url(forResource: name, withExtension: "jpg") ?? Bundle.main.url(forResource: name, withExtension: "jpg", subdirectory: "Screens")
        return url.flatMap { UIImage(contentsOfFile: $0.path) }
    }

    var body: some View {
        if let picture = Self.picture(place) {
            Image(uiImage: picture).resizable().aspectRatio(contentMode: fill ? .fill : .fit).accessibilityHidden(true)
        } else {
            Demo(scene: scene)
        }
    }
}

/// One picture in the small phone. It only repeats the step's words, so VoiceOver skips it.
struct Demo: View {
    let scene: [LedgerCore.Guide.Block]
    @Environment(\.accessibilityReduceMotion) private var calm
    @State private var shown = false
    @State private var pressed = false

    var body: some View {
        VStack(spacing: 11) {
            ForEach(scene.indices, id: \.self) { index in
                let block = scene[index]
                draw(block)
                    .overlay(alignment: .bottomTrailing) { if block.tap == true, block.kind != "pick" { finger.offset(x: -30, y: 6) } }
                    .opacity(shown ? 1 : 0).offset(y: shown ? 0 : 12)
                    .animation(calm ? nil : .easeOut(duration: 0.4).delay(Double(index) * 0.12), value: shown)
            }
        }
        .padding(12).frame(width: 240, height: 262)
        .background(Color(hex: "#F3F1EC")).foregroundStyle(Color(hex: "#12252A"))
        .clipShape(.rect(cornerRadius: 28, style: .continuous))
        .padding(8).background(Color(hex: "#12252A"), in: .rect(cornerRadius: 36, style: .continuous))
        .environment(\.colorScheme, .light).dynamicTypeSize(.large).accessibilityHidden(true)
        .onAppear { shown = true; pressed = true }
    }

    private var finger: some View {
        Circle().fill(Color(hex: "#E0664C").opacity(0.38)).stroke(Color(hex: "#E0664C"), lineWidth: 2).frame(width: 30, height: 30)
            .keyframeAnimator(initialValue: calm ? 1 : 0, trigger: pressed) { view, shown in
                view.opacity(min(1, shown)).scaleEffect(calm ? 1 : 1.5 - shown * 0.5)
            } keyframes: { _ in
                KeyframeTrack {
                    LinearKeyframe(calm ? 1 : 0, duration: 0.9)
                    CubicKeyframe(1, duration: 0.45)
                    CubicKeyframe(calm ? 1 : 1.5, duration: 0.15)
                    SpringKeyframe(1, duration: 0.4)
                }
            }
    }

    @ViewBuilder private func draw(_ block: LedgerCore.Guide.Block) -> some View {
        let title = block.title ?? "", value = block.value ?? "", note = block.note ?? "", color = Color(hex: block.color ?? Theme.dashboard)
        switch block.kind {
        case "top":
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.caption)
                if !value.isEmpty { Text(value).font(.system(.title2, design: .serif).weight(.semibold)) }
                if !note.isEmpty { Text(note).font(.caption) }
            }
            .foregroundStyle(.white).frame(maxWidth: .infinity, alignment: .leading).padding(12).background(color, in: .rect(cornerRadius: 16, style: .continuous))
        case "row":
            HStack(spacing: 8) {
                Badge(icon: Self.symbol(block.icon ?? ""), color: block.color ?? "#6B7FA8", size: 28)
                Text(title).font(.subheadline).frame(maxWidth: .infinity, alignment: .leading)
                Text(value).font(.footnote.weight(.semibold))
            }
            .card()
        case "field":
            VStack(alignment: .leading, spacing: 0) {
                Text(title).font(.caption).foregroundStyle(Color(hex: "#52676C"))
                Text(value).font(.subheadline.weight(.semibold))
            }
            .card()
        case "pick":
            let items = block.items ?? []
            HStack(spacing: 0) {
                ForEach(items.indices, id: \.self) { index in
                    let on = if case .choice(index) = block.on { true } else { false }
                    Text(items[index]).font(.caption.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8).frame(maxWidth: .infinity, minHeight: 28)
                        .background { if on { Capsule().fill(.white) } }
                        .overlay(alignment: .bottomTrailing) { if on, block.tap == true { finger.offset(y: 8) } }
                }
            }
            .padding(3).background(Color(hex: "#DFE4E2"), in: .capsule)
        case "button":
            Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(.white).frame(maxWidth: .infinity, minHeight: 36)
                .background { Capsule().fill(color).overlay(Capsule().fill(.black.opacity(0.18))) }
        case "me", "it":
            let mine = block.kind == "me"
            Text(title).font(.subheadline).foregroundStyle(mine ? .white : Color(hex: "#12252A")).padding(.horizontal, 12).padding(.vertical, 8)
                .background(mine ? Color(hex: Theme.dashboard) : .white, in: .rect(cornerRadius: 16, style: .continuous))
                .frame(maxWidth: .infinity, alignment: mine ? .trailing : .leading).padding(mine ? .leading : .trailing, 24)
        case "ring":
            let share = (block.percent ?? 0) / 100
            HStack(spacing: 10) {
                Circle().stroke(Color(hex: "#E4E7E4"), lineWidth: 6)
                    .overlay {
                        Circle().trim(from: 0, to: shown ? share : 0).stroke(color, style: .init(lineWidth: 6, lineCap: .round)).rotationEffect(.degrees(-90))
                            .animation(calm ? nil : .easeOut(duration: 0.9).delay(0.3), value: shown)
                    }
                    .frame(width: 48, height: 48).padding(3)
                Text("\(Int(block.percent ?? 0))%").font(.headline)
                Text(title).font(.caption)
                Spacer(minLength: 0)
            }
            .card()
        case "bars":
            let values = block.values ?? []
            HStack(alignment: .bottom, spacing: 6) {
                ForEach(values.indices, id: \.self) { index in
                    UnevenRoundedRectangle(topLeadingRadius: 5, topTrailingRadius: 5).fill(color).frame(height: shown ? values[index] * 6.5 : 2)
                        .animation(calm ? nil : .easeOut(duration: 0.7).delay(0.2), value: shown)
                }
            }
            .frame(height: 65, alignment: .bottom).card()
        case "switch":
            let on = if case .state(true) = block.on { true } else { false }
            HStack {
                Text(title).font(.subheadline).frame(maxWidth: .infinity, alignment: .leading)
                Capsule().fill(Color(hex: on ? "#2FB79A" : "#C5CCCB")).frame(width: 40, height: 24)
                    .overlay(alignment: on ? .trailing : .leading) { Circle().fill(.white).padding(2) }
            }
            .card()
        case "code":
            Text(title).font(.title3.bold()).kerning(1.5).frame(maxWidth: .infinity).card()
        case "done":
            Label(title, systemImage: "checkmark").font(.subheadline.weight(.semibold)).foregroundStyle(Color(hex: "#1D6B59")).padding(.vertical, 4)
        case "ask":
            VStack(alignment: .leading, spacing: 1) {
                Text(title).font(.caption)
                Text(value).font(.system(.title2, design: .serif).weight(.semibold))
            }
            .card().overlay { RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(color, lineWidth: 2) }
        default: EmptyView()
        }
    }

    /// The website draws a few icons of its own; these are Apple's for the same thing.
    static func symbol(_ name: String) -> String {
        ["plus": "plus", "search": "magnifyingglass", "pencil": "pencil", "person": "person.fill", "clock": "clock.arrow.circlepath", "export": "square.and.arrow.up",
         "import": "square.and.arrow.down", "list": "list.bullet", "repeat": "repeat", "send": "paperplane.fill", "chat": "bubble.left.fill", "mic": "mic.fill", "key": "key.fill",
         "bell": "bell.fill", "gear": "gearshape.fill", "grid": "square.grid.2x2.fill", "pulse": "waveform", "shield": "lock.shield.fill", "dots": "ellipsis", "rise": "chart.line.uptrend.xyaxis",
         "doc": "doc.fill"][name] ?? name
    }
}

private extension View {
    func card() -> some View {
        padding(.horizontal, 10).padding(.vertical, 7).frame(maxWidth: .infinity, alignment: .leading).background(.white, in: .rect(cornerRadius: 14, style: .continuous))
    }
}

/// Offers a page's demo the first time someone opens it. "Not now" is the last word.
private struct GuideOffer: ViewModifier {
    let page: String
    let busy: Bool
    @EnvironmentObject private var store: LedgerStore
    @State private var playing: LedgerCore.Guide?
    @State private var answered = false

    private var key: String { "guidesSeen-\(store.member?.id ?? "")" }
    private var wanted: Bool { !busy && !answered && store.member != nil && !(UserDefaults.standard.stringArray(forKey: key) ?? []).contains(page) }

    func body(content: Content) -> some View {
        content
            .safeAreaInset(edge: .bottom) {
                if wanted {
                    VStack(alignment: .leading, spacing: 10) {
                        Text("**New to this page?** See how it works in about ten seconds.").font(.subheadline)
                        HStack(spacing: 10) {
                            Button("Show me") { play(); answer() }.buttonStyle(.borderedProminent).foregroundStyle(Color.onBrand)
                            Button("Not now", action: answer).buttonStyle(.bordered)
                        }
                        .buttonBorderShape(.capsule)
                    }
                    .frame(maxWidth: 560, alignment: .leading).padding(16)
                    .background(Color("CardFill"), in: .rect(cornerRadius: 24, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(.primary.opacity(0.12)))
                    .shadow(color: .black.opacity(0.14), radius: 14, y: 4).fixedShape(.xxxLarge)
                    .padding(.horizontal, 16).padding(.bottom, 10)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                }
            }
            .sheet(item: $playing) { GuidePlayer(guide: $0).environmentObject(store) }
    }

    private func play() {
        let id = store.core.firstGuide(page, canEdit: store.member?.canEdit == true)
        playing = store.core.guides(store.member?.role ?? "", homes: store.homes.homes.map(\.name)).first { $0.id == id }
    }

    private func answer() {
        let seen = UserDefaults.standard.stringArray(forKey: key) ?? []
        if !seen.contains(page) { UserDefaults.standard.set(seen + [page], forKey: key) }
        withAnimation { answered = true }
    }
}

extension View {
    /// `busy` puts the offer away while someone types or talks, so it never covers what they came for.
    func offersGuide(_ page: String, unless busy: Bool = false) -> some View { modifier(GuideOffer(page: page, busy: busy)) }
}
