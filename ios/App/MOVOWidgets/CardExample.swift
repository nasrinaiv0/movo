import Foundation

/// What iOS's own list of widgets shows before one is added: the real layout with nobody's records in it. The shapes are
/// fixed, and every amount is dots, so it can never be taken for money the person has or spent.
struct MOVOCardExample {
    /// The words in the phone's language.
    let word: (String) -> String
    /// The name of a card in the phone's language.
    let title: (String) -> String
    /// A short date, counted in days from today.
    let date: (Int) -> String
    /// The day of the month, counted in days from today.
    let mark: (Int) -> String

    static let mix = ["flow", "categories", "recent", "renewals"]
    private static let dots = "••••"
    /// A made-up mix of the categories that differs from day to day and fills the bar.
    private static func shares(_ count: Int, _ day: Int) -> [Int] {
        let weights = (0..<count).map { [5, 3, 4, 2, 3, 1, 2, 1][($0 + day) % 8] }, all = weights.reduce(0, +)
        var parts = weights.map { $0 * 100 / all }
        if !parts.isEmpty { parts[0] += 100 - parts.reduce(0, +) }
        return parts
    }

    private func line(_ label: String, note: String = "", symbol: String = "", tone: String = "plain", share: Int = 0) -> MOVOCardLine {
        MOVOCardLine(label: label, value: Self.dots, note: note, symbol: symbol, tone: tone, share: share)
    }
    private func category(_ key: String, note: String = "", tone: String = "plain", share: Int = 0) -> MOVOCardLine {
        line(word(MOVOCardPolicy.tiles[key] ?? "Other"), note: note, symbol: key, tone: tone, share: share)
    }

    /// `look` is the card as the person set it up, if they did: its colours, its mascot and its categories.
    /// Nil for a card that is only drawn with amounts.
    func card(_ key: String, look: MOVOCard?) -> MOVOCard? {
        var points: [Int] = [], items: [MOVOCardLine] = [], tiles: [MOVOCardTile] = [], days: [MOVOCardDay] = []
        var primary = Self.dots, secondary = ""
        switch key {
        case "daily":
            points = [38, 72]
        case "flow":
            points = [62, 24, 0, 40, 18, 12, 0, 56, 0, 30, 88, 20, 0, 46, 34, 16, 0, 68, 0, 26, 74, 38, 0, 18, 26, 52, 100, 34]
            secondary = date(-13) + " – " + date(0)
            items = [line(word("In"), tone: "in"), line(word("Out"), tone: "out")]
        case "recent":
            items = [category("food", note: word("Today"), tone: "out"), line(word("Income"), note: word("Today"), symbol: "income", tone: "in"),
                     category("transport", note: word("Yesterday"), tone: "out"), category("shopping", note: date(-2), tone: "out"),
                     category("bills", note: date(-3), tone: "out"), category("health", note: date(-5), tone: "out")]
        case "categories":
            secondary = word("This month")
            items = [category("food", share: 36), category("transport", share: 24), category("bills", share: 18),
                     category("shopping", share: 13), category("other", share: 9)]
        case "renewals":
            secondary = word("Next 30 days")
            items = [1, 5, 12, 19, 26].map { line(word("Subscription"), note: $0 == 1 ? word("Tomorrow") : date($0), symbol: "renew") }
        case "planning":
            secondary = word("Net worth")
            items = [line(word("Assets"), symbol: "wallet"), line(word("Liabilities"), symbol: "layers"),
                     line(word("Bills due"), note: word("This month"), symbol: "calendar"), line(word("Loans & debts"), symbol: "bank"),
                     line(word("Owed to you"), symbol: "person"), line(word("Goals & Plans"), symbol: "target")]
        case "glance":
            tiles = look?.tiles ?? ["food", "bills", "shopping", "transport"].map { MOVOCardTile(key: $0, label: word(MOVOCardPolicy.tiles[$0] ?? "")) }
            secondary = word("Today")
            days = [58, 84, 36, 100, 22, 64, 46].enumerated().map { back, height in
                MOVOCardDay(label: back == 0 ? word("Today") : back == 1 ? word("Yesterday") : date(-back), mark: mark(-back), total: Self.dots,
                            height: height, values: tiles.map { _ in Self.dots }, shares: Self.shares(tiles.count, back))
            }
        default: return nil
        }
        return MOVOCard(key: key, title: look?.title ?? title(key), accent: look?.accent ?? "leaf", theme: look?.theme ?? "system",
                        style: "bars", sign: look?.sign ?? "aries", hidden: false, tiles: tiles, primary: primary, secondary: secondary,
                        detail: "", points: points, estimate: false, pose: "rest", garden: false, items: items, labels: [], days: days)
    }
}
