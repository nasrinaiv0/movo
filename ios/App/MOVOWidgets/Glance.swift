import SwiftUI
import WidgetKit

/// Week by category: a bar for each of the last seven days, stacked by the chosen categories, oldest first.
/// A tap on a bar shows that day. Without amounts only the places of the bars are left.
struct MOVOWeekPlot: View {
    let days: [MOVOCardDay]
    let shown: Int
    let tiles: [MOVOCardTile]
    let ink: MOVOCardInk

    private func bar(_ day: MOVOCardDay?) -> some View {
        Canvas { ctx, size in
            let width = min(26, size.width * 0.58)
            func place(_ bottom: CGFloat, _ height: CGFloat) -> CGRect {
                CGRect(x: (size.width - width) / 2, y: bottom - height, width: width, height: height)
            }
            guard let day, day.height > 0 else {
                ctx.fill(Path(roundedRect: place(size.height, 3), cornerRadius: 1.5), with: .color(ink.ink.opacity(0.2)))
                return
            }
            let whole = max(6, size.height * CGFloat(day.height) / 100)
            ctx.clip(to: Path(roundedRect: place(size.height, whole), cornerRadius: min(6, whole / 2)))
            var bottom = size.height
            for part in MOVOWeek.parts(day.shares, places: tiles.count) {
                let height = whole * CGFloat(part.share) / 100
                let color = part.place.map { ink.slice(tiles[$0].key, $0) } ?? ink.ink.opacity(0.24)
                // The gap keeps neighbours apart where iOS draws everything in one colour.
                ctx.fill(Path(place(bottom, height > 4 ? height - 1.5 : height)), with: .color(color))
                bottom -= height
            }
        }
    }
    private func column(_ back: Int) -> some View {
        let day = days[back], chosen = back == shown
        return Button(intent: ShowMOVODay(back)) {
            VStack(spacing: 3) {
                bar(day).opacity(chosen ? 1 : 0.42)
                Text(verbatim: day.mark).font(.system(size: 10, weight: chosen ? .bold : .medium)).monospacedDigit()
                    .foregroundStyle(chosen ? ink.ink : ink.soft).lineLimit(1).minimumScaleFactor(0.6)
            }.frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
        }
        .buttonStyle(.plain).accessibilityLabel(Text(verbatim: day.label)) // No amount: iOS may not hide a label when it hides the drawing.
        .accessibilityAddTraits(chosen ? .isSelected : [])
    }
    var body: some View {
        HStack(spacing: 0) {
            // The row turns around by itself in Arabic, as time does there.
            ForEach(Array((0..<7).reversed()), id: \.self) { back in
                if days.indices.contains(back) { column(back) } else { bar(nil).accessibilityHidden(true) }
            }
        }.widgetAccentable().privacySensitive()
    }
}

/// The chosen categories: what each colour means, and what went to it that day. A tap starts an empty expense in that
/// category, also when the amounts are hidden.
struct MOVOWeekKeys: View {
    let tiles: [MOVOCardTile]
    let day: MOVOCardDay?
    let columns: Int
    let big: Bool
    let ink: MOVOCardInk

    private func key(_ place: Int) -> some View {
        Link(destination: MOVOCardPolicy.log(tiles[place].key)) {
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 4) {
                    RoundedRectangle(cornerRadius: 3, style: .continuous).fill(ink.slice(tiles[place].key, place))
                        .frame(width: 8, height: 8).widgetAccentable().accessibilityHidden(true)
                    Text(verbatim: tiles[place].label).font(big ? .caption : .caption2).foregroundStyle(ink.soft).lineLimit(1).minimumScaleFactor(0.75)
                }
                MOVOAmount(text: day?.values[place] ?? "••••", sizes: big ? MOVOAmount.small : MOVOAmount.row)
            }.frame(maxWidth: .infinity, minHeight: big ? 44 : 36, alignment: .leading).contentShape(Rectangle())
        }.foregroundStyle(ink.ink).accessibilityHint(Text("Add transaction"))
    }
    var body: some View {
        VStack(spacing: 8) {
            ForEach(Array(stride(from: 0, to: tiles.count, by: columns)), id: \.self) { start in
                HStack(spacing: 8) {
                    // Fewer categories than columns share the whole width.
                    ForEach(start..<start + min(columns, max(tiles.count, 1)), id: \.self) { place in
                        if place < tiles.count { key(place) } else { Color.clear.frame(height: 1) }
                    }
                }
            }
        }
    }
}
