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
    let kind: MOVOCardKind
    let face: MOVOCardFace
    var issued: Date?
    var expiry: Date?

    /// iOS may draw an older entry again, for example after a change of wallpaper. Never with amounts past their time.
    var shown: MOVOCardFace {
        let now = Date()
        guard face.current, let issued, let expiry else { return face }
        return now >= issued && now < expiry ? face : face.lapsed
    }
}

struct MOVOTimeline: AppIntentTimelineProvider {
    /// iOS cannot say when the phone is unlocked, so a widget that was refreshed while it was locked asks again.
    private static let unlockRetry: TimeInterval = 15 * 60

    func placeholder(in context: Context) -> MOVOEntry {
        MOVOEntry(date: Date(), kind: .daily, face: MOVOCardFace(MOVOCardKind.daily.rawValue, .missing).preview)
    }
    func snapshot(for configuration: MOVOCardChoice, in context: Context) async -> MOVOEntry {
        // Widget gallery and StandBy previews never need real financial amounts.
        let kind = configuration.card
        return MOVOEntry(date: Date(), kind: kind, face: MOVOCardFace(kind.rawValue, MOVOCardStore.read()).preview)
    }

    func timeline(for configuration: MOVOCardChoice, in context: Context) async -> Timeline<MOVOEntry> {
        let now = Date(), kind = configuration.card
        let file = MOVOCardStore.read()
        let face = MOVOCardFace(kind.rawValue, file)
        guard case .current(let packet) = file, face.current else {
            let entry = MOVOEntry(date: now, kind: kind, face: face)
            if case .locked = file {
                return Timeline(entries: [entry], policy: .after(now.addingTimeInterval(Self.unlockRetry)))
            }
            return Timeline(entries: [entry], policy: .never)
        }
        var dates = [now]
        if kind == .companion, !face.hidden,
           let nextHour = Calendar.current.dateInterval(of: .hour, for: now)?.end,
           nextHour > now && nextHour < packet.expiry { dates.append(nextHour) }
        let entries = dates.map { MOVOEntry(date: $0, kind: kind, face: face, issued: packet.updated, expiry: packet.expiry) }
        // End explicitly without amounts. A refresh budget is not a privacy timer.
        return Timeline(entries: entries + [MOVOEntry(date: packet.expiry, kind: kind, face: face.lapsed)], policy: .never)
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
    @Environment(\.widgetFamily) private var placed
    @Environment(\.colorScheme) private var scheme
    private let entry: MOVOEntry
    private let face: MOVOCardFace
    private let size: WidgetFamily?

    /// Only scripts/companion/WidgetPictures.swift passes a size. On a phone iOS sets it.
    init(entry: MOVOEntry, size: WidgetFamily? = nil) {
        self.entry = entry
        self.size = size
        face = entry.shown
    }

    private var family: WidgetFamily { size ?? placed }
    private var small: Bool { family == .systemSmall }
    private var big: Bool { family == .systemLarge || family == .systemExtraLarge }
    private var card: MOVOCard? { face.card }
    private var theme: String { card?.theme ?? "system" }
    private func isDark(_ scheme: ColorScheme) -> Bool { theme == "dark" || theme == "tinted" || (scheme == .dark && theme != "light") }
    private var dark: Bool { isDark(scheme) }
    private var color: Color {
        switch card?.accent {
        case "sky": return Color(red: 0.14, green: 0.36, blue: 0.69)
        case "berry": return Color(red: 0.49, green: 0.22, blue: 0.49)
        case "clay": return Color(red: 0.60, green: 0.27, blue: 0.15)
        default: return Color(red: 0.03, green: 0.39, blue: 0.26)
        }
    }
    private var ink: Color {
        if theme == "transparent" { return Color.primary }
        return dark ? .white : .black
    }
    private var tint: Color { dark ? .white : color }
    /// The caller passes the scheme: outside `body` this view would read light mode, whatever the phone uses.
    func fill(_ scheme: ColorScheme) -> Color {
        if theme == "transparent" { return .clear }
        if theme == "tinted" { return color }
        return isDark(scheme) ? Color(red: 0.06, green: 0.13, blue: 0.11) : Color(red: 0.97, green: 0.99, blue: 0.97)
    }

    @ViewBuilder private var title: some View {
        if let text = card?.title {
            Text(verbatim: text)
        } else if let name = MOVOCardKind.caseDisplayRepresentations[entry.kind]?.title {
            Text(name)
        }
    }
    private var primary: String {
        guard !face.hidden, let value = card?.primary else { return "••••" }
        return (card?.estimate == true ? "≈ " : "") + value
    }
    private var points: [Int] { face.hidden ? [] : card?.points ?? [] }
    private var secondary: String { face.hidden ? "" : card?.secondary ?? "" }
    private var detail: String { face.hidden ? "" : card?.detail ?? "" }

    private func character(_ size: CGFloat) -> some View {
        MOVOPose(sign: card?.sign ?? "aries", index: card?.poseIndex(at: entry.date) ?? 0, size: size)
    }
    private var number: some View {
        ViewThatFits(in: .horizontal) {
            if big { Text(verbatim: primary).font(.largeTitle.bold()).fixedSize() }
            Text(verbatim: primary).font(.title2.bold()).fixedSize()
            Text(verbatim: primary).font(.callout.bold()).fixedSize()
            Text(verbatim: primary).font(.caption.bold()).fixedSize()
            // Large text must not turn a visible amount into dots, so these sizes do not grow with it.
            Text(verbatim: primary).font(.system(size: 14, weight: .bold)).fixedSize()
            Text(verbatim: primary).font(.system(size: 11, weight: .bold)).fixedSize()
            Text(verbatim: primary).font(.system(size: 9, weight: .bold)).fixedSize()
            Text(verbatim: "••••")
        }.monospacedDigit().privacySensitive().widgetAccentable()
    }
    /// Opening MOVO is the one thing that brings a card back, whatever the reason it has nothing to show.
    private var hint: some View {
        Text("Open MOVO to see this card").font(.caption).foregroundStyle(ink.opacity(0.76))
            .lineLimit(3).minimumScaleFactor(0.8).fixedSize(horizontal: false, vertical: true)
    }
    /// One value is a progress bar. More are a chart, which may use the room that is left.
    @ViewBuilder private func plot(_ height: CGFloat? = nil) -> some View {
        let chart = CardPlot(values: points, mode: card?.style ?? "bars",
                             paired: ["flow", "worth", "daily"].contains(face.key), color: tint).privacySensitive()
        if points.count == 1 { chart.frame(height: 10).flipsForRightToLeftLayoutDirection(true) }
        else if let height { chart.frame(height: height) }
        else { chart.frame(minHeight: 40, maxHeight: .infinity) }
    }

    @ViewBuilder private var compact: some View {
        switch family {
        case .accessoryCircular:
            character(52)
        case .accessoryInline:
            HStack(spacing: 2) {
                character(15)
                title.lineLimit(1)
            }
        default:
            HStack {
                character(39)
                VStack(alignment: .leading) {
                    title.font(.caption2).lineLimit(1)
                    if face.key != "quick" { number }
                }
            }
        }
    }

    /// Without words the button keeps its name for VoiceOver.
    private func entryButton(_ route: String, _ name: LocalizedStringKey, _ symbol: String, words: Font?) -> some View {
        Link(destination: MOVOCardPolicy.url(route)) {
            Group {
                if let words { Label(name, systemImage: symbol).font(words.weight(.semibold)).lineLimit(1).fixedSize() }
                else { Label(name, systemImage: symbol).labelStyle(.iconOnly).font(.title2) }
            }
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity, minHeight: 52, maxHeight: 60)
            .background(tint.opacity(0.14), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        }.foregroundStyle(tint)
    }
    private func entryRow(_ words: Font?) -> some View {
        HStack(spacing: 8) {
            entryButton("quick", "Expense", "minus", words: words)
            entryButton("income", "Income", "plus", words: words)
        }
    }
    @ViewBuilder private var entryButtons: some View {
        if small { entryRow(nil) }
        else { ViewThatFits(in: .horizontal) { entryRow(.subheadline); entryRow(.footnote); entryRow(nil) } }
    }

    /// The amount, or what to do when there is none.
    private var amount: some View {
        VStack(alignment: .leading, spacing: 3) {
            number
            if face.waiting { hint }
            else if !secondary.isEmpty {
                // Never cut: a figure that loses its end reads as another figure. Without room the whole line goes.
                Text(verbatim: secondary).font(.caption).lineLimit(big ? 3 : nil).privacySensitive()
            }
        }
    }

    private var square: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(alignment: .top, spacing: 6) {
                title.font(.subheadline.weight(.semibold)).lineLimit(2).minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                character(36)
            }
            Spacer(minLength: 4)
            if face.key == "quick" { entryButtons }
            else {
                // With large text the amount wins over the chart.
                ViewThatFits(in: .vertical) {
                    if !points.isEmpty {
                        VStack(alignment: .leading, spacing: 5) { amount; plot(18) }
                    }
                    amount
                    number
                }
            }
        }
    }

    private var header: some View {
        HStack(spacing: 8) {
            title.font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8)
            Spacer(minLength: 0)
            if !face.hidden {
                if let date = entry.issued {
                    Text(date, style: .time).font(.caption2.monospacedDigit()).foregroundStyle(ink.opacity(0.76)).lineLimit(1)
                }
                Button(intent: HideMOVOAmounts()) {
                    Label("Hide balances", systemImage: "eye.slash").labelStyle(.iconOnly).font(.footnote)
                        .frame(width: 44, height: 28, alignment: .trailing).contentShape(Rectangle())
                }.buttonStyle(.plain)
            }
        }.frame(minHeight: 28)
    }

    private var wide: some View {
        VStack(alignment: .leading, spacing: 4) {
            header
            HStack(spacing: 12) {
                if face.key == "quick" { entryButtons }
                else {
                    ViewThatFits(in: .vertical) {
                        if !points.isEmpty {
                            VStack(alignment: .leading, spacing: 5) { amount; plot(22) }
                        }
                        amount
                        number
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }
                character(76)
            }.frame(maxHeight: .infinity)
        }
    }

    private var tall: some View {
        VStack(alignment: .leading, spacing: 12) {
            header
            if face.key == "quick" {
                character(150).frame(maxWidth: .infinity, maxHeight: .infinity)
                entryButtons
            } else {
                HStack(spacing: 12) {
                    amount.frame(maxWidth: .infinity, alignment: .leading)
                    character(points.isEmpty ? 140 : 104)
                }.frame(maxHeight: points.count < 2 ? .infinity : nil)
                if !points.isEmpty { plot() }
                if !detail.isEmpty {
                    Text(verbatim: detail).font(.footnote).lineLimit(4).privacySensitive()
                }
            }
        }
    }

    private func fitted(_ content: some View) -> some View {
        content.foregroundStyle(ink).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    var body: some View {
        Group {
            switch family {
            case .accessoryCircular, .accessoryRectangular, .accessoryInline: compact
            case .systemSmall: fitted(square)
            case .systemMedium: fitted(wide)
            default: fitted(tall)
            }
        }
        // Past this size words push the amount out of the widget. iOS reads the whole card aloud at any size.
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .widgetURL(face.url)
        .containerBackground(for: .widget) { fill(scheme) }
    }
}

struct MOVOCompanionWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: MOVOCardStore.widgetKind, intent: MOVOCardChoice.self, provider: MOVOTimeline()) { entry in
            MOVOCardView(entry: entry)
        }
        .configurationDisplayName("MOVO")
        .description("See a MOVO card at a glance.")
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

#if !MOVO_PICTURES
@main
#endif
struct MOVOCompanionBundle: WidgetBundle {
    @WidgetBundleBuilder var body: some Widget {
        MOVOCompanionWidget()
        MOVOActivityWidget()
        if #available(iOSApplicationExtension 18.0, *) { MOVOQuickControl() }
    }
}
