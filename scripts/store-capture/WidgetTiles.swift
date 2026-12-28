import SwiftUI
import UIKit
import WidgetKit

/// Draws the real widget views with made-up amounts, for review. It runs from a copy of the built extension on an iPhone
/// Simulator, so it uses the same artwork and translations. It is never part of the app or the widget.
@main
enum WidgetPictures {
    private struct Shot: Identifiable {
        let name: String
        /// Small, medium and large, because a mixed widget shows more parts in a larger size.
        let entries: [MOVOEntry]
        var id: String { name }
    }
    /// The sizes iOS gives on an iPhone 17 and on the smallest iPhone that runs iOS 17, with the margins it adds.
    private static let phones: [(name: String, small: CGSize, medium: CGSize, large: CGSize)] = [
        ("iphone", CGSize(width: 158, height: 158), CGSize(width: 338, height: 158), CGSize(width: 338, height: 354)),
        ("smallest", CGSize(width: 148, height: 148), CGSize(width: 321, height: 148), CGSize(width: 321, height: 324)),
    ]

    /// The rows that src/companion/widgets/detail.test.js wrote with the app's own code.
    private struct Written {
        let rows: [String: [String: Any]]
        let parts: [String: [String: Any]]

        init(_ path: String) {
            func byKey(_ value: Any?) -> [String: [String: Any]] {
                Dictionary(uniqueKeysWithValues: (value as? [[String: Any]] ?? []).compactMap { row in (row["key"] as? String).map { ($0, row) } })
            }
            guard let data = FileManager.default.contents(atPath: path),
                  let raw = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { fatalError("Cannot read " + path) }
            rows = byKey(raw["rows"])
            parts = byKey((raw["mix"] as? [String: Any])?["rows"])
        }
        static func face(_ row: [String: Any]?, _ changes: [String: Any]) -> MOVOCardFace {
            guard let row, let data = try? JSONSerialization.data(withJSONObject: row.merging(changes) { $1 }),
                  let card = try? JSONDecoder().decode(MOVOCard.self, from: data) else { fatalError("Cannot read a card") }
            return MOVOCardFace(part: card, current: true)
        }
    }
    private static func shot(_ kind: MOVOCardKind, _ face: MOVOCardFace, sign: String?, mix: [MOVOCardFace] = [], name: String) -> Shot {
        let now = Date()
        return Shot(name: name, entries: [1, 2, 3].map { places in
            MOVOEntry(date: now, kind: kind, face: face, issued: now.addingTimeInterval(-60), expiry: now.addingTimeInterval(3000),
                      sign: sign, parts: Array(mix.prefix(places)), shuffles: !mix.isEmpty)
        })
    }
    private static func card(_ packet: Written, _ kind: MOVOCardKind, sign: String? = "aries", theme: String = "system", accent: String = "leaf",
                             changes: [String: Any] = [:]) -> Shot {
        let face = Written.face(packet.rows[kind.rawValue], ["theme": theme, "accent": accent].merging(changes) { $1 })
        return shot(kind, face, sign: sign, name: kind.rawValue + theme + (sign ?? "none"))
    }
    private static func mixed(_ packet: Written, _ keys: [String], theme: String = "system") -> Shot {
        let look: [String: Any] = ["theme": theme]
        return shot(.mix, Written.face(packet.rows["mix"], look), sign: "leo", mix: keys.map { Written.face(packet.parts[$0], look) },
                    name: "mix" + keys.joined())
    }
    private static func waiting(_ kind: MOVOCardKind) -> Shot {
        Shot(name: kind.rawValue + "waiting", entries: Array(repeating: MOVOEntry(date: Date(), kind: kind, face: MOVOCardFace(kind.rawValue, .missing)), count: 3))
    }
    /// After its hour: the tiles stay, the amounts do not.
    private static func lapsed(_ packet: Written, _ kind: MOVOCardKind) -> Shot {
        let face = Written.face(packet.rows[kind.rawValue], [:]).lapsed
        return Shot(name: kind.rawValue + "lapsed", entries: Array(repeating: MOVOEntry(date: Date(), kind: kind, face: face, sign: "aries"), count: 3))
    }
    /// What iOS's own list of widgets shows before one is added.
    private static func example(_ kind: MOVOCardKind) -> Shot {
        Shot(name: kind.rawValue + "example", entries: [WidgetFamily.systemSmall, .systemMedium, .systemLarge].map { MOVOCardTimeline.example(kind, $0) })
    }
    /// Capture only: every kind on its own, light and dark, at four times its size.
    private static func all(_ packet: Written) -> [Shot] {
        [card(packet, .flow), card(packet, .recent), card(packet, .planning), card(packet, .categories), card(packet, .renewals), card(packet, .bills),
         card(packet, .glance), card(packet, .goals), card(packet, .daily), card(packet, .worth), card(packet, .quick),
         mixed(packet, ["flow", "categories", "recent"]), mixed(packet, ["planning", "renewals", "spending"])]
    }

    private struct Tile: View {
        @Environment(\.colorScheme) private var scheme
        let entry: MOVOEntry
        let family: WidgetFamily
        let size: CGSize
        var body: some View {
            let view = MOVOCardView(entry: entry, size: family)
            view.padding(16).frame(width: size.width, height: size.height)
                .background(view.fill(scheme), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
    }
    @MainActor static func main() {
        let arguments = CommandLine.arguments
        let packet = Written(arguments[1]), dark = arguments.contains("dark")
        let phone = phones[0]
        for shot in all(packet) {
            for (index, family, size, label) in [(0, WidgetFamily.systemSmall, phone.small, "small"), (1, .systemMedium, phone.medium, "medium"), (2, .systemLarge, phone.large, "large")] {
                let renderer = ImageRenderer(content: Tile(entry: shot.entries[index], family: family, size: size)
                    .environment(\.colorScheme, dark ? .dark : .light).environment(\.locale, Locale(identifier: "en")))
                renderer.scale = 4
                renderer.isOpaque = false
                guard let png = renderer.uiImage?.pngData() else { print("No picture for", shot.name, label); continue }
                try? png.write(to: URL(fileURLWithPath: arguments[2]).appendingPathComponent("widget-\(shot.name)-\(label)\(dark ? "-dark" : "").png"))
            }
        }
    }
}
