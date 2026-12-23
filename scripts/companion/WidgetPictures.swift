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
    /// Each sheet is one picture for each phone.
    private static func sheets(_ packet: Written) -> [(name: String, shots: [Shot])] {[
        ("cards", [card(packet, .flow), card(packet, .recent, sign: "leo"), card(packet, .planning, sign: "virgo"),
                   card(packet, .categories, sign: "gemini"), card(packet, .renewals, sign: "pisces"), card(packet, .bills, sign: "taurus")]),
        ("mixed", [mixed(packet, ["flow", "categories", "recent"]), mixed(packet, ["planning", "renewals", "spending"]),
                   mixed(packet, ["categories", "goals", "bills"], theme: "dark"),
                   card(packet, .flow, sign: nil, theme: "dark"), card(packet, .categories, sign: nil, theme: "tinted", accent: "berry"),
                   card(packet, .planning, theme: "tinted", accent: "sky")]),
        ("others", [card(packet, .daily), card(packet, .goals, sign: "leo", theme: "dark", accent: "sky"),
                    card(packet, .worth, sign: "pisces", theme: "tinted", accent: "berry", changes: ["primary": "₱12,345,678.90"]),
                    waiting(.bills), waiting(.quick), card(packet, .companion, sign: "cancer")]),
        ("glance", [card(packet, .glance), card(packet, .glance, sign: "leo", theme: "dark"), card(packet, .glance, sign: nil, theme: "tinted", accent: "berry"),
                    lapsed(packet, .glance), waiting(.glance)]),
        ("added", [example(.glance), example(.flow), example(.categories), example(.recent), example(.planning), example(.mix)]),
    ]}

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
    private struct Sheet: View {
        let phone: (name: String, small: CGSize, medium: CGSize, large: CGSize)
        let shots: [Shot]
        let dark: Bool
        var body: some View {
            HStack(alignment: .top, spacing: 16) {
                ForEach(shots) { shot in
                    VStack(spacing: 16) {
                        Tile(entry: shot.entries[0], family: .systemSmall, size: phone.small)
                        Tile(entry: shot.entries[1], family: .systemMedium, size: phone.medium)
                        Tile(entry: shot.entries[2], family: .systemLarge, size: phone.large)
                    }
                }
            }.padding(24).background(dark ? Color(white: 0.16) : Color(white: 0.82))
        }
    }

    @MainActor static func main() {
        let arguments = CommandLine.arguments
        guard arguments.count >= 5 else { fatalError("Usage: MOVOPictures PACKET FOLDER NAME LANGUAGE [dark] [largest]") }
        let packet = Written(arguments[1]), language = arguments[4]
        let dark = arguments.contains("dark")
        for phone in phones {
            for part in sheets(packet) {
                let sheet = Sheet(phone: phone, shots: part.shots, dark: dark)
                    .environment(\.colorScheme, dark ? .dark : .light)
                    .environment(\.locale, Locale(identifier: language))
                    .environment(\.layoutDirection, language == "ar" ? .rightToLeft : .leftToRight)
                    .environment(\.dynamicTypeSize, arguments.contains("largest") ? .accessibility5 : .large)
                let renderer = ImageRenderer(content: sheet)
                renderer.scale = 2
                let name = [arguments[3], part.name, phone.name].joined(separator: "-")
                guard let png = renderer.uiImage?.pngData() else { fatalError("No picture for " + name) }
                let file = URL(fileURLWithPath: arguments[2]).appendingPathComponent(name + ".png")
                do { try png.write(to: file) } catch { fatalError("Could not save " + file.path) }
                print("Saved", file.lastPathComponent)
            }
        }
    }
}
