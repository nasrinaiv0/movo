import AppIntents
import Foundation
import SwiftUI
import UIKit
import WidgetKit

enum MOVOCardKind: String, CaseIterable, AppEnum {
    case daily, flow, worth, spending, recent, quick, assets, goals
    case limits, plans, bills, renewals, debt, emergency, payday, safe
    case investments, calendar, categories, heatmap, challenge, insights, forecast, companion
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "MOVO")
    static let caseDisplayRepresentations: [Self: DisplayRepresentation] = [
        .daily: "Daily summary",
        .flow: "Money flow",
        .worth: "Net worth",
        .spending: "Spending graph",
        .recent: "Recent transactions",
        .quick: "Quick add",
        .assets: "Assets",
        .goals: "Savings goals",
        .limits: "Budget limits",
        .plans: "Financial plans",
        .bills: "Upcoming bills",
        .renewals: "Subscriptions",
        .debt: "Debt tracker",
        .emergency: "Emergency fund",
        .payday: "Payday countdown",
        .safe: "Safe to spend",
        .investments: "Investments",
        .calendar: "Financial calendar",
        .categories: "Spending by category",
        .heatmap: "Spending heatmap",
        .challenge: "No-spend challenge",
        .insights: "NasrinAI insights",
        .forecast: "Future balance",
        .companion: "Living companion",
    ]
}

struct MOVOCardChoice: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Widget gallery"
    @Parameter(title: "MOVO", default: .daily)
    var card: MOVOCardKind
}

struct MOVOEntry: TimelineEntry {
    let date: Date
    let card: MOVOCard?
    let issued: Date?
    let expiry: Date?

    static func empty(at date: Date) -> MOVOEntry {
        MOVOEntry(date: date, card: nil, issued: nil, expiry: nil)
    }
    var visible: MOVOCard? {
        let now = Date()
        guard let expiry, let issued, now >= issued, now < expiry else { return nil }
        return card
    }
}

struct MOVOTimeline: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> MOVOEntry { .empty(at: Date()) }
    func snapshot(for configuration: MOVOCardChoice, in context: Context) async -> MOVOEntry {
        // Widget gallery and StandBy previews never need real financial amounts.
        guard let row = MOVOCardStore.read()?.rows.first(where: { $0.key == configuration.card.rawValue }) else {
            return .empty(at: Date())
        }
        let date = Date()
        return MOVOEntry(date: date, card: row.masked, issued: date, expiry: date.addingTimeInterval(3600))
    }

    func timeline(for configuration: MOVOCardChoice, in context: Context) async -> Timeline<MOVOEntry> {
        let now = Date()
        guard let packet = MOVOCardStore.read(), let row = packet.rows.first(where: { $0.key == configuration.card.rawValue }) else {
            return Timeline(entries: [.empty(at: now)], policy: .never)
        }
        var dates = [now]
        if row.key == "companion", !row.hidden,
           let nextHour = Calendar.current.dateInterval(of: .hour, for: now)?.end,
           nextHour > now && nextHour < packet.expiry { dates.append(nextHour) }
        let entries = dates.map { MOVOEntry(date: $0, card: row, issued: packet.updated, expiry: packet.expiry) }
        // End explicitly with a blank entry. A refresh budget is not a privacy timer.
        return Timeline(entries: entries + [.empty(at: packet.expiry)], policy: .never)
    }
}

struct MOVOPose: View {
    /// Six square poses in a 3 by 2 sheet, made by scripts/companion/widget_poses.py.
    private static let tile = 256
    let sign: String
    let index: Int
    let size: CGFloat

    private var frame: UIImage? {
        guard MOVOCardPolicy.signs.contains(sign), (0...5).contains(index),
              let url = Bundle.main.url(forResource: "atlas_" + sign, withExtension: "webp"),
              let image = UIImage(contentsOfFile: url.path)?.cgImage, image.width == Self.tile * 3, image.height == Self.tile * 2,
              let cropped = image.cropping(to: CGRect(x: (index % 3) * Self.tile, y: (index / 3) * Self.tile, width: Self.tile, height: Self.tile))
        else { return nil }
        return UIImage(cgImage: cropped)
    }
    var body: some View {
        Group {
            if let frame {
                if #available(iOSApplicationExtension 18.0, *) {
                    Image(uiImage: frame).resizable().widgetAccentedRenderingMode(.fullColor).scaledToFit()
                } else {
                    Image(uiImage: frame).resizable().scaledToFit()
                }
            } else { Text("MOVO").font(.caption2.bold()).minimumScaleFactor(0.6) }
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

private struct CardPlot: View {
    let values: [Int]
    let mode: String
    let paired: Bool
    let color: Color

    var body: some View {
        Canvas { ctx, size in
            let count = values.count
            guard count > 0 else { return }
            let width = size.width, height = size.height
            if count == 1 {
                let bar = CGRect(x: 0, y: height/2-3, width: width, height: 6)
                ctx.fill(Path(roundedRect: bar, cornerRadius: 3), with: .color(color.opacity(0.2)))
                let mark = CGRect(x: 0, y: bar.minY, width: bar.width * CGFloat(values[0])/100, height: 6)
                ctx.fill(Path(roundedRect: mark, cornerRadius: 3), with: .color(color))
            } else if mode == "tiles" {
                let w = width/7, h = height/CGFloat((count+6)/7)
                for (idx, value) in values.enumerated() {
                    let cell = CGRect(x: w*CGFloat(idx%7), y: h*CGFloat(idx/7), width: max(1,w-2), height: max(1,h-2))
                    ctx.fill(Path(roundedRect: cell, cornerRadius: 2), with: .color(color.opacity(0.12 + Double(value)*0.0088)))
                }
            } else if mode == "line", !paired {
                var path = Path()
                for (idx, value) in values.enumerated() {
                    let p = CGPoint(x: width * CGFloat(idx)/CGFloat(count-1), y: height * (1-CGFloat(value)/100))
                    if idx == 0 { path.move(to: p) } else { path.addLine(to: p) }
                }
                ctx.stroke(path, with: .color(color), style: StrokeStyle(lineWidth: 2.5, lineCap: .round, lineJoin: .round))
            } else {
                let w = width/CGFloat(count)
                for (idx, value) in values.enumerated() where value > 0 {
                    let h = height * CGFloat(value)/100
                    let bar = CGRect(x: w * CGFloat(idx), y: height-h, width: max(1, w-min(w/4,3)), height: h)
                    let alpha = paired && idx%2 == 1 ? 0.50 : 1.0
                    ctx.fill(Path(roundedRect: bar, cornerRadius: 2), with: .color(color.opacity(alpha)))
                }
            }
        }.accessibilityHidden(true).widgetAccentable()
    }
}

struct MOVOCardView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    let entry: MOVOEntry

    private var row: MOVOCard? { entry.visible }
    private var hidden: Bool { row?.hidden != false }
    private var dark: Bool {
        row?.theme == "dark" || row?.theme == "tinted" ||
          (scheme == .dark && row?.theme != "light")
    }
    private var color: Color {
        switch row?.accent {
        case "sky": return Color(red: 0.14, green: 0.36, blue: 0.69)
        case "berry": return Color(red: 0.49, green: 0.22, blue: 0.49)
        case "clay": return Color(red: 0.60, green: 0.27, blue: 0.15)
        default: return Color(red: 0.03, green: 0.39, blue: 0.26)
        }
    }
    private var ink: Color {
        if row?.theme == "transparent" { return Color.primary }
        return dark ? .white : .black
    }
    private var tint: Color { dark ? .white : color }
    private var fill: Color {
        if row?.theme == "transparent" { return .clear }
        if row?.theme == "tinted" { return color }
        return dark ? Color(red: 0.06, green: 0.13, blue: 0.11) : Color(red: 0.97, green: 0.99, blue: 0.97)
    }
    private var primary: String {
        guard !hidden, let value = row?.primary else { return "••••" }
        return (row?.estimate == true ? "≈ " : "") + value
    }
    private var title: String { row?.title ?? "MOVO" }
    private var url: URL { MOVOCardPolicy.url(row?.key ?? "gallery") }
    private var small: Bool { family == .systemSmall }
    private var big: Bool { family == .systemLarge || family == .systemExtraLarge }

    private func character(_ size: CGFloat) -> some View {
        MOVOPose(sign: row?.sign ?? "aries", index: row?.poseIndex(at: entry.date) ?? 0, size: size)
    }
    private var number: some View {
        ViewThatFits(in: .horizontal) {
            Text(verbatim: primary).font(.title2.bold()).fixedSize()
            Text(verbatim: primary).font(.callout.bold()).fixedSize()
            Text(verbatim: primary).font(.caption.bold()).fixedSize()
            Text("••••")
        }.monospacedDigit().privacySensitive()
    }
    @ViewBuilder private var compact: some View {
        switch family {
        case .accessoryCircular:
            character(52)
        case .accessoryInline:
            HStack(spacing: 2) {
                character(15)
                Text(verbatim: title).lineLimit(1)
            }
        default:
            HStack {
                character(39)
                VStack(alignment: .leading) {
                    Text(verbatim: title).font(.caption2).lineLimit(1)
                    number
                }
            }
        }
    }

    private var regular: some View {
        VStack(alignment: .leading, spacing: small ? 4 : 9) {
            HStack(spacing: 6) {
                Text(verbatim: title).font(.subheadline.weight(.semibold)).lineLimit(2)
                Spacer(minLength: 0)
                if !hidden && !small {
                    Button(intent: HideMOVOAmounts()) {
                        Label("Hide balances", systemImage: "eye.slash").labelStyle(.iconOnly)
                    }.buttonStyle(.plain).frame(minWidth: 32, minHeight: 32)
                }
                if small { character(36) }
            }
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    if row == nil {
                        Text("Widget gallery").font(.caption)
                    } else if row?.key == "quick" {
                        HStack {
                            Link(destination: MOVOCardPolicy.url("quick")) {
                                Label("Expense", systemImage: "minus.circle.fill").labelStyle(.iconOnly)
                            }
                            Link(destination: MOVOCardPolicy.url("income")) {
                                Label("Income", systemImage: "plus.circle.fill").labelStyle(.iconOnly)
                            }
                        }.font(.title2).foregroundStyle(tint)
                    } else {
                        number
                        if !hidden, let text = row?.secondary, !text.isEmpty {
                            Text(verbatim: text).font(.caption).privacySensitive().lineLimit(2)
                        }
                    }
                }
                Spacer(minLength: 0)
                if !small { character(big ? 108 : 72) }
            }
            if !hidden, let row, let points = row.points, !points.isEmpty {
                CardPlot(values: points, mode: row.style, paired: ["flow", "worth", "daily"].contains(row.key), color: tint)
                    .frame(maxHeight: big ? 78 : 25).privacySensitive()
            }
            if !hidden, let text = row?.detail, !text.isEmpty, big {
                Text(verbatim: text).font(.footnote).fixedSize(horizontal: false, vertical: true).privacySensitive()
            }
            Spacer(minLength: 0)
            if !hidden, let date = entry.issued {
                Text(date, style: .time).font(.caption2.monospacedDigit()).foregroundStyle(ink.opacity(0.76))
            }
        }.foregroundStyle(ink)
    }
    var body: some View {
        Group {
            switch family {
            case .accessoryCircular, .accessoryRectangular, .accessoryInline: compact
            default: regular
            }
        }
        .widgetURL(url)
        .containerBackground(for: .widget) { fill }
    }
}

struct MOVOCompanionWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: MOVOCardStore.widgetKind, intent: MOVOCardChoice.self, provider: MOVOTimeline()) { entry in
            MOVOCardView(entry: entry)
        }
        .configurationDisplayName("MOVO")
        .description("Widget gallery")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge,
                            .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

@available(iOSApplicationExtension 18.0, *)
struct MOVOQuickControl: ControlWidget {
    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: "MOVOQuickReview") {
            ControlWidgetButton(action: OpenMOVOControl(.quick)) {
                Label("Quick add", systemImage: "plus.circle")
            }
        }
        .displayName("Quick add")
        .description("Add transaction")
    }
}

@main
struct MOVOCompanionBundle: WidgetBundle {
    @WidgetBundleBuilder var body: some Widget {
        MOVOCompanionWidget()
        MOVOActivityWidget()
        if #available(iOSApplicationExtension 18.0, *) { MOVOQuickControl() }
    }
}
