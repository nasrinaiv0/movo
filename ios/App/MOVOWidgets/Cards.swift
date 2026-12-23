import SwiftUI
import WidgetKit

/// The colours of one card. A tinted or clear Home Screen keeps only how strong a mark is, so there everything is told
/// apart by strength, order and words.
struct MOVOCardInk {
    let ink: Color
    let tint: Color
    let dark: Bool
    let plain: Bool

    private static func hex(_ value: UInt32) -> Color {
        Color(red: Double(value >> 16 & 255) / 255, green: Double(value >> 8 & 255) / 255, blue: Double(value & 255) / 255)
    }
    /// One colour for each category, the same as on Home where Home has one.
    static let categories: [String: UInt32] = [
        "food": 0x4D8DFF, "shopping": 0xF7B73E, "bills": 0xFF6B7B, "transport": 0x9A7BFF, "housing": 0x2EC4B6, "health": 0xEF5DA8,
        "personal_care": 0xC77DFF, "entertainment": 0xFF9F43, "travel": 0x4CC38A, "education": 0x5AC8FA, "financial": 0xB08968,
        "other": 0x8E98AC,
    ]
    var soft: Color { ink.opacity(0.76) }
    // Far apart in lightness too, for people who do not tell red from green.
    var income: Color { plain ? ink : Self.hex(dark ? 0x7ADBA7 : 0x17633A) }
    var expense: Color { plain ? ink.opacity(0.42) : Self.hex(dark ? 0xC9665F : 0xCF6A65) }
    var alert: Color { plain ? ink : Self.hex(dark ? 0xF0A29C : 0xA63F3C) }
    func mark(_ line: MOVOCardLine) -> Color {
        if line.tone == "in" { return income }
        if line.tone == "alert" { return alert }
        guard !plain, let color = Self.categories[line.symbol] else { return soft }
        return Self.hex(color)
    }
    func slice(_ line: MOVOCardLine, _ place: Int) -> Color {
        if plain { return ink.opacity([1, 0.8, 0.64, 0.5, 0.38, 0.28][min(place, 5)]) }
        return Self.hex(Self.categories[line.symbol] ?? 0x8E98AC)
    }
}

/// An amount is never cut: a figure that loses its end reads as another figure. Without room at any size, dots stand in.
struct MOVOAmount: View {
    static let large: [Font] = [.largeTitle.bold(), .title2.bold(), .callout.bold(), .caption.bold()] + fixed
    static let medium: [Font] = [.title2.bold(), .callout.bold(), .caption.bold()] + fixed
    static let small: [Font] = [.callout.bold(), .caption.bold()] + fixed
    static let row: [Font] = [.footnote.weight(.semibold), .caption2.weight(.semibold), .system(size: 11, weight: .semibold), .system(size: 9, weight: .semibold)]
    /// These sizes do not grow with large text, which must not turn a visible amount into dots.
    private static let fixed: [Font] = [.system(size: 14, weight: .bold), .system(size: 11, weight: .bold), .system(size: 9, weight: .bold)]

    let text: String
    let sizes: [Font]

    var body: some View {
        ViewThatFits(in: .horizontal) {
            ForEach(sizes.indices, id: \.self) { Text(verbatim: text).font(sizes[$0]).fixedSize() }
            Text(verbatim: "••••")
        }.monospacedDigit().privacySensitive()
    }
}

/// In and out side by side for each day, week or month, as in Home's Money Flow. A dot stands for nothing.
struct MOVOFlowPlot: View {
    let points: [Int]
    let labels: [String]
    let ink: MOVOCardInk

    private var bars: some View {
        Canvas { ctx, size in
            let pairs = points.count / 2
            guard pairs > 0 else { return }
            let column = size.width / CGFloat(pairs), bar = min(9, column * 0.36)
            for pair in 0..<pairs {
                let middle = column * (CGFloat(pair) + 0.5)
                for side in 0...1 {
                    let value = points[pair * 2 + side], color = side == 0 ? ink.income : ink.expense
                    let x = side == 0 ? middle - 1 - bar : middle + 1
                    let height = value == 0 ? 2.5 : max(bar, size.height * CGFloat(value) / 100)
                    let width = value == 0 ? 2.5 : bar
                    let mark = CGRect(x: x + (bar - width) / 2, y: size.height - height, width: width, height: height)
                    ctx.fill(Path(roundedRect: mark, cornerRadius: min(width / 2, 3)), with: .color(value == 0 ? color.opacity(0.6) : color))
                }
            }
        }.flipsForRightToLeftLayoutDirection(true).widgetAccentable()
    }
    var body: some View {
        VStack(spacing: 3) {
            bars
            if !labels.isEmpty {
                HStack(spacing: 0) {
                    ForEach(labels.indices, id: \.self) {
                        Text(verbatim: labels[$0]).font(.system(size: 9, weight: .medium)).foregroundStyle(ink.soft)
                            .lineLimit(1).minimumScaleFactor(0.6).frame(maxWidth: .infinity)
                    }
                }.monospacedDigit()
            }
        }.privacySensitive().accessibilityHidden(true)
    }
}

struct MOVODonutPlot: View {
    let lines: [MOVOCardLine]
    let ink: MOVOCardInk
    let ring: CGFloat

    var body: some View {
        Canvas { ctx, size in
            let radius = (min(size.width, size.height) - ring) / 2
            guard radius > 0 else { return }
            let gap = Double(2.5 / radius) * 180 / .pi
            let arcs = MOVODonut.arcs(lines.map(\.share), gap: gap, least: gap + 4)
            for (place, arc) in arcs.enumerated() {
                var path = Path()
                path.addArc(center: CGPoint(x: size.width / 2, y: size.height / 2), radius: radius,
                            startAngle: .degrees(arc.lowerBound - 90), endAngle: .degrees(arc.upperBound - 90), clockwise: false)
                ctx.stroke(path, with: .color(ink.slice(lines[place], place)), style: StrokeStyle(lineWidth: ring))
            }
        }.widgetAccentable().privacySensitive().accessibilityHidden(true)
    }
}

/// A picture, a name with its note, and an amount.
struct MOVOLineRow: View {
    let line: MOVOCardLine
    let ink: MOVOCardInk

    var body: some View {
        HStack(spacing: 8) {
            if let symbol = MOVOCardPolicy.symbols[line.symbol] {
                Image(systemName: symbol).font(.system(size: 13, weight: .semibold)).foregroundStyle(ink.mark(line))
                    .frame(width: 20).accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 0) {
                Text(verbatim: line.label).font(.footnote.weight(.semibold))
                if !line.note.isEmpty {
                    Text(verbatim: line.note).font(.caption2).foregroundStyle(line.tone == "alert" ? ink.alert : ink.soft)
                }
            }.lineLimit(1).frame(minWidth: 56, maxWidth: .infinity, alignment: .leading)
            MOVOAmount(text: line.value, sizes: MOVOAmount.row).foregroundStyle(line.tone == "in" ? ink.income : ink.ink).layoutPriority(1)
        }.privacySensitive().accessibilityElement(children: .combine)
    }
}

/// As many whole rows as there is room for.
struct MOVOLineList: View {
    let lines: [MOVOCardLine]
    let ink: MOVOCardInk
    let most: Int

    var body: some View {
        ViewThatFits(in: .vertical) {
            ForEach(Array((1...max(1, min(most, lines.count))).reversed()), id: \.self) { count in
                VStack(spacing: 0) {
                    ForEach(0..<min(count, lines.count), id: \.self) { place in
                        if place > 0 { Spacer(minLength: 4).frame(maxHeight: 18) }
                        MOVOLineRow(line: lines[place], ink: ink)
                    }
                }
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }
}

/// A colour, a name and a share. The words say what the colours mean, so nobody needs to tell the colours apart.
struct MOVODonutLegend: View {
    let lines: [MOVOCardLine]
    let ink: MOVOCardInk
    var amounts = false

    var body: some View {
        VStack(spacing: 0) {
            ForEach(lines.indices, id: \.self) { place in
                if place > 0 { Spacer(minLength: 1).frame(maxHeight: 12) }
                HStack(spacing: 6) {
                    Circle().fill(ink.slice(lines[place], place)).frame(width: 8, height: 8).widgetAccentable().accessibilityHidden(true)
                    Text(verbatim: lines[place].label).lineLimit(1).frame(minWidth: 24, maxWidth: .infinity, alignment: .leading)
                    if amounts { MOVOAmount(text: lines[place].value, sizes: MOVOAmount.row).layoutPriority(1) }
                    Text(verbatim: lines[place].note).fontWeight(.semibold).fixedSize()
                        .frame(minWidth: amounts ? 34 : nil, alignment: .trailing).layoutPriority(1)
                }.accessibilityElement(children: .combine)
            }
        }.font(.caption2).monospacedDigit().privacySensitive()
    }
}

/// A card without a layout of its own as part of a mixed widget, or one that hides its amounts.
struct MOVOPlainBody: View {
    let face: MOVOCardFace
    let ink: MOVOCardInk

    private var card: MOVOCard? { face.hidden ? nil : face.card }
    private var points: [Int] { card?.points ?? [] }
    var body: some View {
        VStack(alignment: .leading, spacing: 5) {
            MOVOAmount(text: card.map { ($0.estimate == true ? "≈ " : "") + ($0.primary ?? "") } ?? "••••", sizes: MOVOAmount.medium)
                .widgetAccentable()
            if let text = card?.secondary, !text.isEmpty {
                Text(verbatim: text).font(.caption2).foregroundStyle(ink.soft).lineLimit(2).privacySensitive()
            }
            if !points.isEmpty {
                CardPlot(values: points, mode: card?.style ?? "bars", paired: ["worth", "daily"].contains(face.key), color: ink.tint)
                    .frame(minHeight: 10, maxHeight: points.count == 1 ? 10 : 56).flipsForRightToLeftLayoutDirection(points.count == 1).privacySensitive()
            }
        }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

/// What one card shows under its title. `half` is one of two parts side by side in a mixed widget.
struct MOVOCardBody: View {
    enum Room { case half, square, wide, tall }
    /// These cards have a layout of their own once MOVO sends their lines.
    static let detailed: Set<String> = ["flow", "recent", "planning", "categories", "renewals", "bills"]
    static func draws(_ face: MOVOCardFace) -> Bool {
        !face.hidden && detailed.contains(face.key) && face.card?.items?.isEmpty == false
    }

    let card: MOVOCard
    let room: Room
    let ink: MOVOCardInk
    /// Drawn in the middle of the donut, where there is room for it.
    var character: ((CGFloat) -> AnyView)?

    private var lines: [MOVOCardLine] { card.items ?? [] }
    private var total: String { (card.estimate == true ? "≈ " : "") + (card.primary ?? "") }
    private var small: Bool { room == .half || room == .square }

    private func amount(_ sizes: [Font]) -> some View {
        MOVOAmount(text: total, sizes: sizes).widgetAccentable().frame(maxWidth: .infinity, alignment: .leading)
    }
    @ViewBuilder private var period: some View {
        if let text = card.secondary, !text.isEmpty { Text(verbatim: text).font(.caption2).foregroundStyle(ink.soft).lineLimit(1) }
    }

    var body: some View {
        switch card.key {
        case "flow": flow
        case "categories": donut
        case "planning": planning
        case "recent": recent
        default: upcoming
        }
    }

    // MARK: Money flow
    private func legend(_ line: MOVOCardLine) -> some View {
        HStack(spacing: 5) {
            RoundedRectangle(cornerRadius: 2).fill(line.tone == "in" ? ink.income : ink.expense).frame(width: 8, height: 8).accessibilityHidden(true)
            Text(verbatim: line.label).font(.caption2).foregroundStyle(ink.soft).lineLimit(1)
            MOVOAmount(text: line.value, sizes: MOVOAmount.row).layoutPriority(1)
        }.accessibilityElement(children: .combine)
    }
    private func plot(_ least: CGFloat, labels: Bool) -> some View {
        MOVOFlowPlot(points: card.points ?? [], labels: labels ? card.labels ?? [] : [], ink: ink).frame(minHeight: least, maxHeight: .infinity)
    }
    @ViewBuilder private var flow: some View {
        if small {
            ViewThatFits(in: .vertical) {
                VStack(alignment: .leading, spacing: 5) {
                    amount(MOVOAmount.medium)
                    plot(26, labels: false)
                    ForEach(lines.indices, id: \.self) { legend(lines[$0]) }
                }
                VStack(alignment: .leading, spacing: 5) { amount(MOVOAmount.small); plot(24, labels: false) }
                amount(MOVOAmount.small)
            }
        } else {
            VStack(alignment: .leading, spacing: room == .tall ? 12 : 6) {
                if room == .tall { amount(MOVOAmount.large) }
                plot(30, labels: true)
                HStack(spacing: 14) { ForEach(lines.indices, id: \.self) { legend(lines[$0]) } }
            }
        }
    }

    // MARK: Spending donut
    private func ring(_ size: CGFloat) -> some View {
        ZStack {
            MOVODonutPlot(lines: lines, ink: ink, ring: size * 0.15)
            if let character, size > 60 { character(size * 0.5) }
        }.frame(width: size, height: size)
    }
    @ViewBuilder private var donut: some View {
        switch room {
        case .half:
            HStack(spacing: 8) {
                ring(52)
                MOVODonutLegend(lines: Array(lines.prefix(3)), ink: ink).frame(maxHeight: 60)
            }.frame(maxHeight: .infinity, alignment: .topLeading)
        case .square:
            VStack(alignment: .leading, spacing: 5) {
                ring(62).frame(maxWidth: .infinity, maxHeight: .infinity)
                amount(MOVOAmount.small)
                MOVODonutLegend(lines: Array(lines.prefix(1)), ink: ink)
            }
        case .wide:
            HStack(spacing: 16) {
                ring(92)
                legends(amounts: false)
            }.frame(maxHeight: .infinity)
        case .tall:
            VStack(spacing: 14) {
                ring(132)
                legends(amounts: true)
            }
        }
    }
    /// Large text leaves the smallest slices without a name before it cuts one.
    private func legends(amounts: Bool) -> some View {
        ViewThatFits(in: .vertical) {
            ForEach(Array((1...max(1, lines.count)).reversed()), id: \.self) {
                MOVODonutLegend(lines: Array(lines.prefix($0)), ink: ink, amounts: amounts)
            }
        }.frame(maxHeight: .infinity)
    }

    // MARK: Financial planning
    private func figure(_ line: MOVOCardLine) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(verbatim: line.label).font(.caption2).foregroundStyle(ink.soft).lineLimit(1).minimumScaleFactor(0.8)
            MOVOAmount(text: line.value, sizes: MOVOAmount.row)
            if room == .tall, !line.note.isEmpty {
                Text(verbatim: line.note).font(.caption2).foregroundStyle(line.tone == "alert" ? ink.alert : ink.soft).lineLimit(1).minimumScaleFactor(0.8)
            }
        }.frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
    }
    private func pairs(_ list: ArraySlice<MOVOCardLine>, tiles: Bool) -> some View {
        let items = Array(list)
        return VStack(spacing: tiles ? 8 : 6) {
            ForEach(Array(stride(from: 0, to: items.count, by: 2)), id: \.self) { start in
                HStack(alignment: .top, spacing: tiles ? 8 : 12) {
                    ForEach(start..<min(start + 2, items.count), id: \.self) { place in
                        if tiles {
                            HStack(alignment: .top, spacing: 8) {
                                if let symbol = MOVOCardPolicy.symbols[items[place].symbol] {
                                    Image(systemName: symbol).font(.system(size: 13, weight: .semibold))
                                        .foregroundStyle(items[place].tone == "alert" ? ink.alert : ink.tint).frame(width: 18).accessibilityHidden(true)
                                }
                                figure(items[place])
                            }
                            .padding(10).frame(maxHeight: .infinity, alignment: .topLeading)
                            .background(ink.tint.opacity(0.08), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
                        } else { figure(items[place]) }
                    }
                }
            }
        }
    }
    @ViewBuilder private var planning: some View {
        switch room {
        case .half, .square:
            ViewThatFits(in: .vertical) {
                VStack(alignment: .leading, spacing: 5) {
                    period
                    amount(MOVOAmount.medium)
                    ForEach(lines.dropFirst(2).filter { $0.symbol == "calendar" || $0.symbol == "target" }, id: \.self) { figure($0) }
                }
                VStack(alignment: .leading, spacing: 5) { period; amount(MOVOAmount.small) }
                amount(MOVOAmount.small)
            }.frame(maxHeight: .infinity, alignment: .topLeading)
        case .wide:
            VStack(alignment: .leading, spacing: 7) {
                HStack(alignment: .firstTextBaseline, spacing: 8) { amount(MOVOAmount.medium); period }
                ViewThatFits(in: .vertical) {
                    pairs(lines.count > 2 ? lines[2...] : lines[...], tiles: false)
                    pairs(lines.count > 2 ? lines[2..<min(4, lines.count)] : lines[...], tiles: false)
                }
            }.frame(maxHeight: .infinity, alignment: .topLeading)
        case .tall:
            VStack(alignment: .leading, spacing: 12) {
                VStack(alignment: .leading, spacing: 2) { period; amount(MOVOAmount.large) }
                pairs(lines.prefix(2), tiles: false)
                if lines.count > 2 { pairs(lines[2...], tiles: true) }
            }.frame(maxHeight: .infinity, alignment: .topLeading)
        }
    }

    // MARK: Recent transactions, bills and renewals
    private func stacked(_ line: MOVOCardLine) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            MOVOAmount(text: line.value, sizes: MOVOAmount.row).foregroundStyle(line.tone == "in" ? ink.income : ink.ink)
            Text(verbatim: line.note.isEmpty ? line.label : line.label + " · " + line.note).font(.caption2)
                .foregroundStyle(line.tone == "alert" ? ink.alert : ink.soft).lineLimit(1)
        }.frame(maxWidth: .infinity, alignment: .leading).privacySensitive().accessibilityElement(children: .combine)
    }
    private func stack(_ most: Int) -> some View {
        ViewThatFits(in: .vertical) {
            ForEach(Array((1...max(1, min(most, lines.count))).reversed()), id: \.self) { count in
                VStack(alignment: .leading, spacing: 7) { ForEach(0..<min(count, lines.count), id: \.self) { stacked(lines[$0]) } }
            }
        }.frame(maxHeight: .infinity, alignment: .topLeading)
    }
    @ViewBuilder private var recent: some View {
        if small { stack(3) } else { MOVOLineList(lines: lines, ink: ink, most: room == .tall ? 6 : 3) }
    }
    @ViewBuilder private var upcoming: some View {
        if small {
            ViewThatFits(in: .vertical) {
                VStack(alignment: .leading, spacing: 6) {
                    VStack(alignment: .leading, spacing: 0) { amount(MOVOAmount.medium); period }
                    stacked(lines[0])
                }
                VStack(alignment: .leading, spacing: 0) { amount(MOVOAmount.small); period }
                amount(MOVOAmount.small)
            }.frame(maxHeight: .infinity, alignment: .topLeading)
        } else { MOVOLineList(lines: lines, ink: ink, most: room == .tall ? 6 : 3) }
    }
}
