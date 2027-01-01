import Charts
import SwiftUI

/// Eight colors that stay apart on a light or dark card, also for color-blind eyes.
/// Their order is part of that, so they are given out from the first.
private let inks = ["#00A888", "#E76624", "#338CED", "#D28E05", "#E24D8B", "#0AAC23", "#9887EF", "#EB6263"].map { Color(hex: $0) }
private func ink(_ index: Int) -> Color { inks[index % inks.count] }
private let panel = Color("CardFill")

/// The card every chart sits on.
private struct ChartPanel<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if !title.isEmpty { Text(title.prefix(1).uppercased() + title.dropFirst()).font(.subheadline.weight(.semibold)).accessibilityAddTraits(.isHeader) }
            content
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(panel, in: .rect(cornerRadius: 18, style: .continuous))
    }
}

/// Parts of a whole. Touch a part, or its line below, to see it in the middle.
struct Ring: View {
    let title: String
    let slices: [Answer.Slice]
    @State private var touched: Double?
    @State private var picked: Int?
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var calm

    private var all: Double { max(slices.reduce(0) { $0 + $1.value }, 0.01) }

    private func share(_ slice: Answer.Slice) -> String {
        let part = slice.value / all
        return part > 0 && part < 0.01 ? "<1%" : part.formatted(.percent.precision(.fractionLength(0)))
    }

    private func at(_ angle: Double) -> Int? {
        var sum = 0.0
        return slices.indices.first { sum += slices[$0].value; return angle <= sum }
    }

    var body: some View {
        let chosen = picked.flatMap { slices.indices.contains($0) ? $0 : nil } ?? 0
        ChartPanel(title: title) {
            Chart(Array(slices.enumerated()), id: \.element.id) { index, slice in
                SectorMark(
                    angle: .value("Amount", shown ? slice.value : slice.value * 0.001),
                    innerRadius: .ratio(0.64), outerRadius: .ratio(picked == nil || picked == index ? 1 : 0.93), angularInset: 1.5
                )
                .cornerRadius(4)
                .foregroundStyle(ink(index))
                .opacity(picked == nil || picked == index ? 1 : 0.45)
            }
            .chartLegend(.hidden)
            .chartAngleSelection(value: $touched)
            .chartBackground { _ in
                VStack(spacing: 2) {
                    Text(share(slices[chosen])).font(.system(size: 26, weight: .bold, design: .rounded)).contentTransition(.numericText())
                    Text(slices[chosen].label).font(.caption).foregroundStyle(Color.soft).multilineTextAlignment(.center).lineLimit(2)
                }
                .fixedShape().frame(width: 92)
            }
            .frame(height: 160)
            .accessibilityHidden(true)
            VStack(spacing: 0) {
                ForEach(Array(slices.enumerated()), id: \.element.id) { index, slice in
                    Button { withAnimation(calm ? nil : .snappy) { picked = picked == index ? nil : index } } label: {
                        HStack(alignment: .firstTextBaseline, spacing: 10) {
                            Circle().fill(ink(index)).frame(width: 12, height: 12)
                            Line(alignment: .firstTextBaseline) {
                                Text(slice.label).multilineTextAlignment(.leading)
                                Gap()
                                Text(slice.shown).amount().fontWeight(.semibold).monospacedDigit()
                            }
                            Text(share(slice)).foregroundStyle(Color.soft).monospacedDigit().frame(minWidth: 40, alignment: .trailing)
                        }
                        .font(.subheadline)
                        .frame(minHeight: 36)
                        .contentShape(.rect)
                    }
                    .buttonStyle(Pressed())
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("\(slice.label), \(slice.shown), \(share(slice))")
                }
            }
        }
        .onChange(of: touched) { _, angle in if let angle { withAnimation(calm ? nil : .snappy) { picked = at(angle) } } }
        .onAppear { withAnimation(calm ? nil : .easeOut(duration: 0.7)) { shown = true } }
        .sensoryFeedback(.selection, trigger: picked)
    }
}

/// Bars, lines, or both on one scale. Touch a column to read its amounts.
struct Plot: View {
    let title: String
    let series: [Answer.Series]
    let unit: String
    @State private var touched: String?
    @State private var shown = false
    @Environment(\.accessibilityReduceMotion) private var calm

    private var labels: [String] { series[0].points.map(\.label) }
    private var bars: [Answer.Series] { series.filter { !$0.line } }

    /// Bars start at zero, so their heights compare honestly. Lines may hug their range.
    private var scale: ClosedRange<Double> {
        let values = series.flatMap { $0.points.map(\.value) }
        let low = values.min() ?? 0, high = values.max() ?? 1
        if bars.isEmpty, low > 0 {
            let room = max((high - low) * 0.25, high * 0.02)
            return max(0, low - room)...(high + room)
        }
        return min(0, low * 1.1)...max(high * 1.12, 1)
    }

    private func written(_ value: Double, short: Bool = false) -> String {
        let number = short && abs(value) >= 10_000 ? value.formatted(.number.notation(.compactName).precision(.fractionLength(0...1)))
            : value.formatted(.number.precision(.fractionLength(0...2)))
        let named = Money(rawValue: String(unit.uppercased().prefix(3))).flatMap { $0.known && (unit.count == 3 || unit.dropFirst(3).first?.isLetter == false) ? $0.symbol : nil }
        return (named ?? (unit.contains("₹") ? "₹" : unit.contains("$") ? "$" : "")) + number
    }

    /// One series needs no color code, so each column gets its own.
    private func color(_ one: Answer.Series, _ point: Int) -> Color { ink(series.count == 1 && !one.line && labels.count <= 8 ? point : one.id) }

    var body: some View {
        ChartPanel(title: title) {
            if series.count > 1 {
                HStack(spacing: 16) {
                    ForEach(series) { one in
                        HStack(spacing: 6) {
                            if one.line { Capsule().fill(ink(one.id)).frame(width: 16, height: 4) } else { Circle().fill(ink(one.id)).frame(width: 12, height: 12) }
                            Text(one.name)
                        }
                    }
                }
                .font(.subheadline).foregroundStyle(Color.soft).accessibilityHidden(true)
            }
            Chart {
                ForEach(bars) { one in
                    ForEach(one.points) { point in
                        BarMark(x: .value("When", point.label), y: .value(one.name, shown ? point.value : 0), width: .ratio(0.62))
                            .position(by: .value("Series", one.name))
                            .cornerRadius(6)
                            .foregroundStyle(color(one, point.id))
                            .opacity(touched == nil || touched == point.label ? 1 : 0.4)
                            .annotation(position: .top, spacing: 4) {
                                if series.count == 1, labels.count <= 6 {
                                    Text(written(point.value, short: true)).font(.caption.weight(.semibold)).foregroundStyle(.primary).fixedShape()
                                }
                            }
                    }
                }
                ForEach(series.filter(\.line)) { one in
                    ForEach(one.points) { point in
                        LineMark(x: .value("When", point.label), y: .value(one.name, point.value), series: .value("Series", one.name))
                            .lineStyle(StrokeStyle(lineWidth: 3, lineCap: .round, lineJoin: .round))
                            .foregroundStyle(ink(one.id))
                        PointMark(x: .value("When", point.label), y: .value(one.name, point.value))
                            .symbol { Circle().fill(ink(one.id)).stroke(panel, lineWidth: 2).frame(width: 12, height: 12) }
                            .annotation(position: .top, spacing: 4) {
                                if series.count == 1, labels.count <= 6 {
                                    Text(written(point.value, short: true)).font(.caption.weight(.semibold)).foregroundStyle(.primary).fixedShape()
                                }
                            }
                    }
                }
            }
            .chartYScale(domain: scale)
            .chartLegend(.hidden)
            .chartXSelection(value: $touched)
            // Names that would run into each other, as in large text, are left out. Touching the chart still reads each one.
            .chartXAxis { AxisMarks { _ in AxisValueLabel(collisionResolution: .greedy(minimumSpacing: 4)).foregroundStyle(Color.primary.opacity(0.7)) } }
            .chartYAxis {
                AxisMarks(position: .leading, values: .automatic(desiredCount: 4)) { mark in
                    AxisGridLine().foregroundStyle(Color.primary.opacity(0.1))
                    AxisValueLabel { if let value = mark.as(Double.self) { Text(written(value, short: true)) } }.foregroundStyle(Color.primary.opacity(0.7))
                }
            }
            .frame(height: 230)
            .accessibilityElement()
            .accessibilityLabel(series.map { one in "\(series.count > 1 ? one.name + ": " : "")" + one.points.map { "\($0.label), \(written($0.value))" }.joined(separator: "; ") }.joined(separator: ". "))
            let at = touched.flatMap { labels.firstIndex(of: $0) } ?? labels.count - 1
            if series.count > 1 || labels.count > 6 || touched != nil {
                VStack(alignment: .leading, spacing: 6) {
                    Text(labels[at]).font(.footnote).foregroundStyle(Color.soft)
                    ForEach(series) { one in
                        Line {
                            Text(series.count > 1 ? one.name : "Amount")
                            Gap()
                            Text(written(one.points[at].value)).amount().fontWeight(.semibold).monospacedDigit()
                        }
                        .font(.subheadline)
                    }
                }
                .accessibilityHidden(true)
            }
        }
        .onAppear { withAnimation(calm ? nil : .spring(duration: 0.7)) { shown = true } }
        .sensoryFeedback(.selection, trigger: touched)
    }
}

/// How something works, from top to bottom.
struct Steps: View {
    let steps: [String]

    var body: some View {
        ChartPanel(title: "") {
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(steps.enumerated()), id: \.offset) { index, step in
                    HStack(alignment: .top, spacing: 14) {
                        VStack(spacing: 0) {
                            Circle().fill(ink(index)).frame(width: 14, height: 14).padding(.top, 4)
                            if index < steps.count - 1 { Rectangle().fill(Color.primary.opacity(0.15)).frame(width: 2).frame(maxHeight: .infinity) }
                        }
                        Text(AnswerView.styled(step)).fixedSize(horizontal: false, vertical: true).padding(.bottom, index < steps.count - 1 ? 18 : 0)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }
}

/// A wide list of figures. It scrolls sideways by itself, so the page never does.
struct Sheet: View {
    let head: [String]
    let rows: [[String]]

    var body: some View {
        ChartPanel(title: "") {
            ViewThatFits(in: .horizontal) {
                grid
                // Too wide for the screen: the edge fades to show that more follows.
                ScrollView(.horizontal) { grid.padding(.trailing, 28).padding(.bottom, 12) }
                    .scrollIndicators(.visible)
                    .scrollIndicatorsFlash(onAppear: true)
                    .mask {
                        HStack(spacing: 0) {
                            Color.black
                            LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing).frame(width: 28)
                        }
                    }
            }
        }
    }

    private var grid: some View {
        Grid(alignment: .leading, horizontalSpacing: 20, verticalSpacing: 10) {
            GridRow { ForEach(head.indices, id: \.self) { Text(AnswerView.styled(head[$0])).foregroundStyle(Color.soft) } }
            ForEach(rows.indices, id: \.self) { row in
                Divider()
                GridRow { ForEach(head.indices, id: \.self) { Text(AnswerView.styled(rows[row][$0])).monospacedDigit().fontWeight($0 == 0 ? .regular : .semibold) } }
                    .accessibilityElement(children: .combine)
            }
        }
        .font(.subheadline).fixedSize()
    }
}
