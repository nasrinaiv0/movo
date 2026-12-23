import SwiftUI
import UIKit
import WidgetKit

/// Draws the real widget views with made-up amounts, for review. It runs from a copy of the built extension on an iPhone
/// Simulator, so it uses the same artwork and translations. It is never part of the app or the widget.
@main
enum WidgetPictures {
    private struct Shot: Identifiable {
        let name: String
        let entry: MOVOEntry
        var id: String { name }
    }
    /// The sizes iOS gives on an iPhone 17 and on the smallest iPhone that runs iOS 17, with the margins it adds.
    private static let phones: [(name: String, small: CGSize, medium: CGSize, large: CGSize)] = [
        ("iphone", CGSize(width: 158, height: 158), CGSize(width: 338, height: 158), CGSize(width: 338, height: 354)),
        ("smallest", CGSize(width: 148, height: 148), CGSize(width: 321, height: 148), CGSize(width: 321, height: 324)),
    ]

    private static func card(_ kind: MOVOCardKind, _ title: String, _ sign: String, accent: String = "leaf",
                             theme: String = "system", style: String = "bars", primary: String, secondary: String = "",
                             detail: String = "", points: [Int] = []) -> Shot {
        let card = MOVOCard(key: kind.rawValue, title: title, accent: accent, theme: theme, style: style, sign: sign,
                            hidden: false, primary: primary, secondary: secondary, detail: detail, points: points,
                            estimate: false, pose: "rest", garden: false)
        let now = Date()
        let ms = Int64(now.timeIntervalSince1970 * 1000)
        let packet = MOVOCardPacket(version: 1, issued: ms - 1000, expires: ms + 3_000_000, rows: [card])
        return Shot(name: kind.rawValue + theme, entry: MOVOEntry(date: now, kind: kind,
            face: MOVOCardFace(kind.rawValue, .current(packet)), issued: packet.updated, expiry: packet.expiry))
    }
    private static func waiting(_ kind: MOVOCardKind) -> Shot {
        Shot(name: kind.rawValue + "waiting", entry: MOVOEntry(date: Date(), kind: kind, face: MOVOCardFace(kind.rawValue, .missing)))
    }
    private static let shots: [Shot] = [
        card(.daily, "Daily summary", "aries", primary: "₱1,240.50", secondary: "₱3,000.00 left today",
             detail: "Groceries is the largest category today.", points: [20, 45, 60, 30, 80, 55, 40, 70, 25, 90, 35, 65, 50, 75]),
        card(.goals, "Savings goals", "leo", accent: "sky", theme: "dark", primary: "68%", secondary: "₱34,000.00 of ₱50,000.00",
             detail: "Travel fund", points: [68]),
        card(.worth, "Net worth", "pisces", accent: "berry", theme: "tinted", primary: "₱12,345,678.90", points: [30, 42, 40, 58, 66, 80]),
        waiting(.bills), waiting(.quick),
    ]

    private struct Tile: View {
        @Environment(\.colorScheme) private var scheme
        let shot: Shot
        let family: WidgetFamily
        let size: CGSize
        var body: some View {
            let view = MOVOCardView(entry: shot.entry, size: family)
            view.padding(16).frame(width: size.width, height: size.height)
                .background(view.fill(scheme), in: RoundedRectangle(cornerRadius: 22, style: .continuous))
                .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        }
    }
    private struct Sheet: View {
        let phone: (name: String, small: CGSize, medium: CGSize, large: CGSize)
        let dark: Bool
        var body: some View {
            HStack(alignment: .top, spacing: 16) {
                ForEach(WidgetPictures.shots) { shot in
                    VStack(spacing: 16) {
                        Tile(shot: shot, family: .systemSmall, size: phone.small)
                        Tile(shot: shot, family: .systemMedium, size: phone.medium)
                        Tile(shot: shot, family: .systemLarge, size: phone.large)
                    }
                }
            }.padding(24).background(dark ? Color(white: 0.16) : Color(white: 0.82))
        }
    }

    @MainActor static func main() {
        let arguments = CommandLine.arguments
        guard arguments.count >= 4 else { fatalError("Usage: MOVOPictures FOLDER NAME LANGUAGE [dark] [largest]") }
        let dark = arguments.contains("dark"), rightToLeft = arguments[3] == "ar"
        for phone in phones {
            let sheet = Sheet(phone: phone, dark: dark)
                .environment(\.colorScheme, dark ? .dark : .light)
                .environment(\.locale, Locale(identifier: arguments[3]))
                .environment(\.layoutDirection, rightToLeft ? .rightToLeft : .leftToRight)
                .environment(\.dynamicTypeSize, arguments.contains("largest") ? .accessibility5 : .large)
            let renderer = ImageRenderer(content: sheet)
            renderer.scale = 2
            guard let png = renderer.uiImage?.pngData() else { fatalError("No picture for " + phone.name) }
            let file = URL(fileURLWithPath: arguments[1]).appendingPathComponent(arguments[2] + "-" + phone.name + ".png")
            do { try png.write(to: file) } catch { fatalError("Could not save " + file.path) }
            print("Saved", file.lastPathComponent)
        }
    }
}
