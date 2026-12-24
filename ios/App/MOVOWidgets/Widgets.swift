import AppIntents
import Foundation
import SwiftUI
import UIKit
import WidgetKit

enum MOVOCardKind: String, CaseIterable, AppEnum {
    case daily, flow, worth, spending, recent, quick, assets, goals
    case limits, plans, bills, renewals, debt, emergency, payday, safe
    case investments, calendar, categories, heatmap, challenge, insights, forecast, companion
    case planning, mix, glance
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
        .planning: "Financial planning",
        .mix: "Mixed widget",
        .glance: "Week by category",
    ]
}

/// The mascot on one placed widget. Edit Widget offers the ones in the person's plan, and none at all.
struct MOVOMascot: AppEntity {
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "Mascot")
    static let defaultQuery = MOVOMascotQuery()
    let id: String

    var displayRepresentation: DisplayRepresentation {
        switch id {
        case MOVOMascotRule.own: return "As in MOVO"
        case MOVOMascotRule.none: return "No mascot"
        default: return DisplayRepresentation(title: LocalizedStringResource(String.LocalizationValue(id.capitalized)))
        }
    }
}

struct MOVOMascotQuery: EntityQuery {
    func entities(for identifiers: [String]) async throws -> [MOVOMascot] {
        let known = MOVOMascotRule.offered(nil)
        return identifiers.filter { known.contains($0) }.map { MOVOMascot(id: $0) }
    }
    func suggestedEntities() async throws -> [MOVOMascot] {
        MOVOMascotRule.offered(MOVOCardStore.read().signs).map { MOVOMascot(id: $0) }
    }
    func defaultResult() async -> MOVOMascot? { MOVOMascot(id: MOVOMascotRule.own) }
}

struct MOVOCardChoice: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Widget gallery"
    @Parameter(title: "MOVO", default: .daily)
    var card: MOVOCardKind
    @Parameter(title: "Mascot")
    var mascot: MOVOMascot?
}

/// For a widget that is always the same card.
struct MOVOMascotChoice: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Mascot"
    @Parameter(title: "Mascot")
    var mascot: MOVOMascot?
}

struct MOVOEntry: TimelineEntry {
    let date: Date
    let kind: MOVOCardKind
    let face: MOVOCardFace
    var issued: Date?
    var expiry: Date?
    /// Nil when the person chose a widget without a mascot.
    var sign: String? = "aries"
    /// The parts of a mixed widget that this entry shows.
    var parts: [MOVOCardFace] = []
    var shuffles = false
    /// How many days back Week by category looks.
    var day = 0

    /// iOS may draw an older entry again, for example after a change of wallpaper. Never with amounts past their time.
    var shown: MOVOCardFace {
        let now = Date()
        guard face.current, let issued, let expiry else { return face }
        return now >= issued && now < expiry ? face : face.lapsed
    }
}

/// What a MOVO widget shows, whichever entry of iOS's own list it came from.
enum MOVOCardTimeline {
    /// iOS cannot say when the phone is unlocked, so a widget that was refreshed while it was locked asks again.
    private static let unlockRetry: TimeInterval = 15 * 60

    private static func places(_ family: WidgetFamily) -> Int {
        switch family {
        case .systemMedium: return 2
        case .systemLarge: return 3
        case .systemExtraLarge: return 4
        default: return 1
        }
    }
    private static func sign(_ mascot: MOVOMascot?, _ face: MOVOCardFace, _ file: MOVOCardFile) -> String? {
        MOVOMascotRule.sign(mascot?.id, card: face.card?.sign, allowed: file.signs)
    }

    /// iOS's list of widgets draws the real layouts from this, with dots for amounts.
    private static var examples: MOVOCardExample {
        func word(_ text: String) -> String { String(localized: String.LocalizationValue(text)) }
        return MOVOCardExample(word: word, title: { key in
            MOVOCardKind(rawValue: key).flatMap { MOVOCardKind.caseDisplayRepresentations[$0]?.title }.map { String(localized: $0) } ?? "MOVO"
        }, date: { Date().addingTimeInterval(Double($0) * 86_400).formatted(.dateTime.month(.abbreviated).day()) },
           mark: { Date().addingTimeInterval(Double($0) * 86_400).formatted(.dateTime.day()) })
    }
    static func example(_ kind: MOVOCardKind, _ family: WidgetFamily, file: MOVOCardFile = .missing, mascot: MOVOMascot? = nil) -> MOVOEntry {
        let saved = MOVOCardFace(kind.rawValue, file), examples = Self.examples
        func face(_ key: String, _ look: MOVOCard?) -> MOVOCardFace? {
            examples.card(key, look: look).map { MOVOCardFace(part: $0, current: true) }
        }
        let parts = kind == .mix ? MOVOCardExample.mix.compactMap { face($0, nil) } : []
        return MOVOEntry(date: Date(), kind: kind, face: face(kind.rawValue, saved.card) ?? saved.preview, sign: sign(mascot, saved, file),
                         parts: Array(parts.prefix(places(family))), shuffles: !parts.isEmpty)
    }

    static func placeholder(_ kind: MOVOCardKind) -> MOVOEntry {
        MOVOEntry(date: Date(), kind: kind, face: MOVOCardFace(kind.rawValue, .missing).preview)
    }
    static func snapshot(_ kind: MOVOCardKind, _ mascot: MOVOMascot?, _ context: TimelineProviderContext) -> MOVOEntry {
        let file = MOVOCardStore.read()
        if context.isPreview { return example(kind, context.family, file: file, mascot: mascot) }
        // StandBy and other passing looks never need real financial amounts.
        let face = MOVOCardFace(kind.rawValue, file)
        var entry = MOVOEntry(date: Date(), kind: kind, face: face.preview, sign: sign(mascot, face, file))
        if kind == .mix, case .current(let packet) = file, let mix = packet.mix {
            entry.parts = mix.rows.prefix(places(context.family)).map { MOVOCardFace(part: $0, current: true).preview }
        }
        return entry
    }

    static func timeline(_ kind: MOVOCardKind, _ chosen: MOVOMascot?, _ context: TimelineProviderContext) -> Timeline<MOVOEntry> {
        let now = Date(), file = MOVOCardStore.read()
        let face = MOVOCardFace(kind.rawValue, file)
        let mascot = sign(chosen, face, file)
        guard case .current(let packet) = file, face.current else {
            let entry = MOVOEntry(date: now, kind: kind, face: face, sign: mascot)
            if case .locked = file {
                return Timeline(entries: [entry], policy: .after(now.addingTimeInterval(unlockRetry)))
            }
            return Timeline(entries: [entry], policy: .never)
        }
        let mix = kind == .mix ? packet.mix : nil
        let shuffles = mix.map { $0.shuffle && $0.rows.count > 1 } ?? false
        var dates = [now]
        if kind == .companion, !face.hidden,
           let nextHour = Calendar.current.dateInterval(of: .hour, for: now)?.end,
           nextHour > now && nextHour < packet.expiry { dates.append(nextHour) }
        if shuffles {
            var next = Double(MOVOMix.step(at: now) + 1) * MOVOMix.interval
            while next < packet.expiry.timeIntervalSince1970 {
                dates.append(Date(timeIntervalSince1970: next))
                next += MOVOMix.interval
            }
        }
        let turn = MOVOCardStore.turn(), day = Calendar.current.ordinality(of: .day, in: .era, for: now) ?? 0
        let order = mix.map { shuffles ? MOVOMix.order($0.rows, day: day) : $0.rows } ?? []
        let shownDay = kind == .glance ? MOVOCardStore.day(packet) : 0
        let entries = dates.map { date -> MOVOEntry in
            let parts = MOVOMix.pick(order, places: places(context.family), turn: MOVOMix.step(at: date) + turn, shuffle: shuffles)
            return MOVOEntry(date: date, kind: kind, face: face, issued: packet.updated, expiry: packet.expiry, sign: mascot,
                             parts: parts.map { MOVOCardFace(part: $0, current: true) }, shuffles: shuffles, day: shownDay)
        }
        // End explicitly without amounts. A refresh budget is not a privacy timer.
        return Timeline(entries: entries + [MOVOEntry(date: packet.expiry, kind: kind, face: face.lapsed, sign: mascot)], policy: .never)
    }
}

/// The widget where Edit Widget picks the card.
struct MOVOTimeline: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> MOVOEntry { MOVOCardTimeline.placeholder(.daily) }
    func snapshot(for configuration: MOVOCardChoice, in context: Context) async -> MOVOEntry {
        MOVOCardTimeline.snapshot(configuration.card, configuration.mascot, context)
    }
    func timeline(for configuration: MOVOCardChoice, in context: Context) async -> Timeline<MOVOEntry> {
        MOVOCardTimeline.timeline(configuration.card, configuration.mascot, context)
    }
}

/// A widget that is always the same card. Edit Widget changes only its mascot.
struct MOVOOneCardTimeline: AppIntentTimelineProvider {
    let kind: MOVOCardKind

    func placeholder(in context: Context) -> MOVOEntry { MOVOCardTimeline.placeholder(kind) }
    func snapshot(for configuration: MOVOMascotChoice, in context: Context) async -> MOVOEntry {
        MOVOCardTimeline.snapshot(kind, configuration.mascot, context)
    }
    func timeline(for configuration: MOVOMascotChoice, in context: Context) async -> Timeline<MOVOEntry> {
        MOVOCardTimeline.timeline(kind, configuration.mascot, context)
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

struct CardPlot: View {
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
    @Environment(\.widgetRenderingMode) private var rendering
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
    private var palette: MOVOCardInk {
        MOVOCardInk(ink: ink, tint: tint, dark: dark, plain: theme == "tinted" || rendering != .fullColor)
    }
    /// The caller passes the scheme: outside `body` this view would read light mode, whatever the phone uses.
    func fill(_ scheme: ColorScheme) -> Color {
        if theme == "transparent" { return .clear }
        if theme == "tinted" { return color }
        return isDark(scheme) ? Color(red: 0.06, green: 0.13, blue: 0.11) : Color(red: 0.97, green: 0.99, blue: 0.97)
    }

    /// The name iOS knows, until MOVO has sent the card with its own.
    @ViewBuilder private func name(_ face: MOVOCardFace) -> some View {
        if let text = face.card?.title {
            Text(verbatim: text)
        } else if let kind = MOVOCardKind(rawValue: face.key), let name = MOVOCardKind.caseDisplayRepresentations[kind]?.title {
            Text(name)
        }
    }
    private var title: some View { name(face) }
    private var primary: String {
        guard !face.hidden, let value = card?.primary else { return "••••" }
        return (card?.estimate == true ? "≈ " : "") + value
    }
    private var points: [Int] { face.hidden ? [] : card?.points ?? [] }
    private var secondary: String { face.hidden ? "" : card?.secondary ?? "" }
    private var detail: String { face.hidden ? "" : card?.detail ?? "" }

    /// Nothing at all when the person chose a widget without a mascot.
    @ViewBuilder private func character(_ size: CGFloat) -> some View {
        if let sign = entry.sign { MOVOPose(sign: sign, index: card?.poseIndex(at: entry.date) ?? 0, size: size) }
    }
    private var number: some View {
        MOVOAmount(text: primary, sizes: big ? MOVOAmount.large : MOVOAmount.medium).widgetAccentable()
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
        // The Lock Screen has room for the first part of a mixed widget.
        let lead = parts.first ?? face
        switch family {
        case .accessoryCircular:
            if entry.sign == nil { Text(verbatim: "MOVO").font(.caption2.bold()).minimumScaleFactor(0.6) } else { character(52) }
        case .accessoryInline:
            HStack(spacing: 2) {
                character(15)
                name(lead).lineLimit(1)
            }
        default:
            HStack {
                character(39)
                VStack(alignment: .leading) {
                    name(lead).font(.caption2).lineLimit(1)
                    if lead.key != "quick" { MOVOAmount(text: lead.hidden ? "••••" : lead.card?.primary ?? "••••", sizes: MOVOAmount.medium).widgetAccentable() }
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
                updated
                hideButton.frame(height: 28)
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

    // MARK: Cards with a layout of their own
    /// The donut keeps the mascot in its middle.
    private var centred: Bool { face.key == "categories" }
    private func inside(_ size: CGFloat) -> AnyView { AnyView(character(size)) }
    private func content(_ card: MOVOCard, _ room: MOVOCardBody.Room) -> MOVOCardBody {
        MOVOCardBody(card: card, room: room, ink: palette, character: centred && entry.sign != nil ? inside : nil)
    }
    private func pill(_ card: MOVOCard) -> some View {
        MOVOAmount(text: (card.estimate == true ? "≈ " : "") + (card.primary ?? ""), sizes: MOVOAmount.small).widgetAccentable()
            .padding(.horizontal, 10).padding(.vertical, 4).background(tint.opacity(0.1), in: Capsule())
    }
    private static func totals(_ key: String, _ room: MOVOCardBody.Room) -> Bool {
        ["categories", "bills", "renewals"].contains(key) || (key == "flow" && room == .wide)
    }
    private var hideButton: some View {
        Button(intent: HideMOVOAmounts()) {
            Label("Hide balances", systemImage: "eye.slash").labelStyle(.iconOnly).font(.footnote)
                .frame(width: 32, height: 32, alignment: .trailing).contentShape(Rectangle())
        }.buttonStyle(.plain)
    }
    @ViewBuilder private var updated: some View {
        if let date = entry.issued {
            Text(date, style: .time).font(.caption2.monospacedDigit()).foregroundStyle(ink.opacity(0.76)).lineLimit(1)
        }
    }
    private func detailed(_ card: MOVOCard, _ room: MOVOCardBody.Room) -> some View {
        VStack(alignment: .leading, spacing: room == .tall ? 12 : 6) {
            HStack(spacing: 8) {
                if room != .square, !centred { character(room == .tall ? 40 : 30) }
                VStack(alignment: .leading, spacing: 0) {
                    title.font(.subheadline.weight(.semibold)).lineLimit(room == .square ? 2 : 1).minimumScaleFactor(0.8)
                    if room != .square {
                        if ["planning", "recent"].contains(card.key) { updated }
                        else if !secondary.isEmpty { Text(verbatim: secondary).font(.caption2).foregroundStyle(ink.opacity(0.76)).lineLimit(1).privacySensitive() }
                    }
                }.frame(minWidth: 60, maxWidth: .infinity, alignment: .leading)
                if room == .square { if !centred { character(32) } }
                else {
                    if Self.totals(card.key, room) { pill(card).layoutPriority(1) }
                    hideButton
                }
            }
            content(card, room).frame(maxHeight: .infinity, alignment: .top)
        }
    }

    // MARK: Week by category
    /// The categories stay when the amounts go, so an expense can always be logged from here.
    private func week(_ card: MOVOCard) -> some View {
        let days = face.hidden ? [] : card.days ?? [], shown = days.indices.contains(entry.day) ? entry.day : 0
        let tiles = family == .systemMedium ? Array(card.tiles.prefix(4)) : card.tiles
        let columns = family == .systemMedium || tiles.count > 6 ? 4 : tiles.count > 4 ? 3 : 2
        return VStack(alignment: .leading, spacing: big ? 12 : 5) {
            HStack(spacing: 8) {
                character(big ? 40 : 28)
                VStack(alignment: .leading, spacing: 0) {
                    if days.isEmpty {
                        if big || !face.waiting { title.font(.subheadline.weight(.semibold)).lineLimit(1).minimumScaleFactor(0.8) }
                        if face.waiting { hint }
                    } else {
                        MOVOAmount(text: (card.estimate == true ? "≈ " : "") + days[shown].total, sizes: big ? MOVOAmount.medium : MOVOAmount.small)
                        (Text("Out") + Text(verbatim: " · " + days[shown].label)).font(.caption2).foregroundStyle(palette.soft)
                            .lineLimit(1).minimumScaleFactor(0.8).privacySensitive()
                    }
                }.frame(maxWidth: .infinity, alignment: .leading)
                if !days.isEmpty { hideButton }
            }.frame(minHeight: big ? 40 : 30, maxHeight: big ? nil : 30)
            MOVOWeekPlot(days: days, shown: shown, tiles: tiles, ink: palette).frame(maxHeight: .infinity)
            MOVOWeekKeys(tiles: tiles, day: days.isEmpty ? nil : days[shown], columns: columns, big: big, ink: palette)
        }
    }

    // MARK: Mixed widget
    private func part(_ face: MOVOCardFace, _ room: MOVOCardBody.Room) -> some View {
        Link(destination: face.url) {
            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 8) {
                    name(face).font(.caption.weight(.semibold)).foregroundStyle(palette.soft).lineLimit(1).minimumScaleFactor(0.8)
                        .frame(minWidth: 60, maxWidth: .infinity, alignment: .leading)
                    if let card = face.card, MOVOCardBody.draws(face), room == .wide || room == .tall, Self.totals(card.key, room) { pill(card).layoutPriority(1) }
                }
                if let card = face.card, MOVOCardBody.draws(face) { MOVOCardBody(card: card, room: room, ink: palette) }
                else { MOVOPlainBody(face: face, ink: palette) }
            }.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading).contentShape(Rectangle())
        }
    }
    private func shuffle(_ label: some View) -> some View {
        Button(intent: ShuffleMOVOMix()) { label.contentShape(Rectangle()) }.buttonStyle(.plain)
            .accessibilityLabel(Text("Shuffle"))
    }
    private var mixHeader: some View {
        HStack(spacing: 8) {
            character(28)
            Text(verbatim: "MOVO").font(.subheadline.weight(.semibold)).lineLimit(1)
            updated
            Spacer(minLength: 0)
            if entry.shuffles {
                shuffle(Image(systemName: "shuffle").font(.footnote.weight(.semibold)).frame(width: 36, height: 28, alignment: .trailing))
            }
            if parts.contains(where: { !$0.hidden }) { hideButton.frame(height: 28) }
        }.frame(height: 28)
    }
    private var parts: [MOVOCardFace] { face.current ? entry.parts : [] }

    /// The mascot is the Shuffle button here, with its sign in the corner: a square has no room for both.
    @ViewBuilder private func mixSquare(_ part: MOVOCardFace) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .top, spacing: 6) {
                name(part).font(.subheadline.weight(.semibold)).lineLimit(2).minimumScaleFactor(0.8)
                    .frame(maxWidth: .infinity, alignment: .leading)
                if entry.shuffles {
                    shuffle(ZStack(alignment: .bottomTrailing) {
                        character(34)
                        Image(systemName: "shuffle").font(.system(size: entry.sign == nil ? 13 : 9, weight: .bold)).padding(3)
                            .background(fill(scheme), in: Circle())
                    }.frame(minWidth: 34, minHeight: 34, alignment: .topTrailing))
                } else { character(34) }
            }
            if let card = part.card, MOVOCardBody.draws(part) { MOVOCardBody(card: card, room: .square, ink: palette) }
            else { MOVOPlainBody(face: part, ink: palette) }
        }
    }
    @ViewBuilder private var mixed: some View {
        if small { mixSquare(parts[0]) }
        else {
            VStack(alignment: .leading, spacing: big ? 12 : 6) {
                mixHeader
                if parts.count == 1 { part(parts[0], big ? .tall : .wide) }
                else if !big { HStack(alignment: .top, spacing: 16) { part(parts[0], .half); part(parts[1], .half) } }
                else if parts.count == 2 { part(parts[0], .wide); part(parts[1], .wide) }
                else if parts.count == 3 {
                    part(parts[0], .wide)
                    HStack(alignment: .top, spacing: 16) { part(parts[1], .half); part(parts[2], .half) }
                } else {
                    HStack(alignment: .top, spacing: 20) { part(parts[0], .wide); part(parts[1], .wide) }
                    HStack(alignment: .top, spacing: 20) { part(parts[2], .wide); part(parts[3], .wide) }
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
            default:
                if !parts.isEmpty { fitted(mixed) }
                else if let card, card.key == "glance", !small { fitted(week(card)) }
                else if let card, MOVOCardBody.draws(face) { fitted(detailed(card, small ? .square : big ? .tall : .wide)) }
                else if small { fitted(square) }
                else if big { fitted(tall) }
                else { fitted(wide) }
            }
        }
        // Past this size words push the amount out of the widget. iOS reads the whole card aloud at any size.
        .dynamicTypeSize(...DynamicTypeSize.accessibility1)
        .widgetURL(parts.first?.url ?? face.url)
        .containerBackground(for: .widget) { fill(scheme) }
    }
}

struct MOVOCompanionWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: MOVOCardStore.widgetKind, intent: MOVOCardChoice.self, provider: MOVOTimeline()) { entry in
            MOVOCardView(entry: entry)
        }
        .configurationDisplayName("MOVO")
        .description("Any MOVO card. Edit the widget to choose it.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge,
                            .accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

// Each of these has its own page, name and preview when a person adds a widget. Their kinds must never change: iOS knows
// the widgets people have placed by them.
extension MOVOCardKind {
    static let homeScreen: [WidgetFamily] = [.systemSmall, .systemMedium, .systemLarge, .systemExtraLarge]
    @MainActor func widget(_ name: LocalizedStringKey, _ about: LocalizedStringKey, _ sizes: [WidgetFamily] = MOVOCardKind.homeScreen) -> some WidgetConfiguration {
        AppIntentConfiguration(kind: MOVOCardStore.kind(rawValue), intent: MOVOMascotChoice.self, provider: MOVOOneCardTimeline(kind: self)) { entry in
            MOVOCardView(entry: entry)
        }
        .configurationDisplayName(name).description(about).supportedFamilies(sizes)
    }
}
struct MOVOGlanceWidget: Widget {
    // A square has one tap for the whole widget, so it cannot offer tiles.
    var body: some WidgetConfiguration {
        MOVOCardKind.glance.widget("Week by category", "A week of spending by category. Tap a category to log an expense.",
                                   [.systemMedium, .systemLarge, .systemExtraLarge])
    }
}
struct MOVOFlowWidget: Widget {
    var body: some WidgetConfiguration { MOVOCardKind.flow.widget("Money flow", "Money in and money out, by day, week or month.") }
}
struct MOVOCategoriesWidget: Widget {
    var body: some WidgetConfiguration { MOVOCardKind.categories.widget("Spending by category", "A ring chart of where your money goes.") }
}
struct MOVORecentWidget: Widget {
    var body: some WidgetConfiguration { MOVOCardKind.recent.widget("Recent transactions", "Your latest income and expenses.") }
}
struct MOVOPlanningWidget: Widget {
    var body: some WidgetConfiguration { MOVOCardKind.planning.widget("Financial planning", "Net worth, bills due, loans and goals in one place.") }
}
struct MOVORenewalsWidget: Widget {
    var body: some WidgetConfiguration { MOVOCardKind.renewals.widget("Subscriptions", "Subscriptions that renew in the next 30 days.") }
}
struct MOVOMixWidget: Widget {
    var body: some WidgetConfiguration { MOVOCardKind.mix.widget("Mixed widget", "Several cards in one widget. Shuffle to change them.") }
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
    // The order of the pages in iOS's list. A bundle takes ten entries at most.
    @WidgetBundleBuilder var body: some Widget {
        MOVOGlanceWidget()
        MOVOFlowWidget()
        MOVOCategoriesWidget()
        MOVORecentWidget()
        MOVOPlanningWidget()
        MOVORenewalsWidget()
        MOVOMixWidget()
        MOVOCompanionWidget()
        MOVOActivityWidget()
        if #available(iOSApplicationExtension 18.0, *) { MOVOQuickControl() }
    }
}
