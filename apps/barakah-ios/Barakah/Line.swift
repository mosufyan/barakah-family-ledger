import SwiftUI

/// A label and its figure side by side, or one above the other at the largest
/// text sizes, where an amount would otherwise break in the middle.
struct Line<Content: View>: View {
    var alignment = VerticalAlignment.center
    var spacing: CGFloat?
    @ViewBuilder let content: Content
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let big = size.isAccessibilitySize
        let layout = big ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(alignment: alignment, spacing: spacing))
        layout { content }.frame(maxWidth: big ? .infinity : nil, alignment: .leading)
    }
}

/// The space between them, gone once they are stacked.
struct Gap: View {
    var least: CGFloat = 8
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        if !size.isAccessibilitySize { Spacer(minLength: least) }
    }
}

extension View {
    /// An amount stays on one line and shrinks rather than breaks.
    func amount() -> some View { lineLimit(1).minimumScaleFactor(0.4) }

    /// For a symbol or words inside a shape that does not grow.
    func fixedShape(_ most: DynamicTypeSize = .xxLarge) -> some View { dynamicTypeSize(...most) }
}
