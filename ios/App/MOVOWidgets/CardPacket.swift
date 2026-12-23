import Foundation

enum ProjectionError: Error { case unavailable }

enum MOVOCardPolicy {
    static let keys = ["daily", "flow", "worth", "spending", "recent", "quick", "assets", "goals",
                       "limits", "plans", "bills", "renewals", "debt", "emergency", "payday", "safe",
                       "investments", "calendar", "categories", "heatmap", "challenge", "insights", "forecast", "companion",
                       "planning", "mix", "glance"]
    /// The categories an expense can be logged in from a widget, with their short English names.
    static let tiles = ["food": "Food", "transport": "Transport", "bills": "Bills", "shopping": "Shopping",
                        "housing": "Housing & Home", "health": "Health", "entertainment": "Entertainment", "personal_care": "Personal Care",
                        "travel": "Travel", "education": "Education", "financial": "Financial & Debt", "other": "Other"]
    static let signs = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio",
                        "sagittarius", "capricorn", "aquarius", "pisces"]
    static let sessions = ["shopping", "grocery", "travel", "challenge", "event", "savings"]
    static let tones = ["plain", "in", "out", "alert"]
    /// The picture beside a line, by the name src/companion/widgets/detail.js gives it.
    static let symbols = [
        "food": "fork.knife", "transport": "car.fill", "housing": "house.fill", "bills": "bolt.fill", "shopping": "bag.fill",
        "health": "cross.case.fill", "personal_care": "scissors", "entertainment": "ticket.fill", "travel": "airplane",
        "education": "book.fill", "financial": "building.columns.fill", "other": "square.grid.2x2.fill",
        "income": "arrow.down.left", "wallet": "wallet.pass.fill", "layers": "square.stack.3d.up.fill", "calendar": "calendar",
        "bank": "building.columns.fill", "person": "person.fill", "target": "target", "renew": "arrow.triangle.2.circlepath",
    ]
    static func url(_ key: String) -> URL {
        let route = keys.contains(key) || ["income", "session"].contains(key) ? key : "gallery"
        // The route is one of the fixed ASCII literals above.
        return URL(string: "movo://widget/" + route)!
    }
    /// For a placed widget without a card. MOVO then opens the page where that card is set up, unless it already is.
    static func setup(_ key: String) -> URL {
        keys.contains(key) ? URL(string: "movo://widget/setup/" + key)! : url("gallery")
    }
    /// Opens an empty expense in one of the twelve categories. A link never carries an amount, a wallet or a name.
    static func log(_ category: String) -> URL {
        tiles[category] == nil ? url("gallery") : URL(string: "movo://widget/log/" + category)!
    }

    static func clean(_ value: String?, count: Int, blank: Bool = false) -> Bool {
        guard let value, (blank || !value.isEmpty), value.unicodeScalars.count <= count else { return false }
        return !value.unicodeScalars.contains { scalar in
            let c = scalar.value
            return c < 32 || (127...159).contains(c) || c == 60 || c == 62 ||
                (0x202A...0x202E).contains(c) || (0x2066...0x2069).contains(c)
        }
    }
    static func current(_ issued: Int64, _ expiry: Int64, now: Date, limit: Int64 = 3_600_000) -> Bool {
        let at = now.timeIntervalSince1970 * 1_000
        return issued > 0 && Double(issued) <= at && at < Double(expiry) && expiry - issued <= limit
    }
}

/// One line of a card, such as a transaction, a planning figure or a slice of the donut.
struct MOVOCardLine: Codable, Hashable {
    let label, value, note, symbol, tone: String
    let share: Int

    static let fields: Set<String> = ["label", "value", "note", "symbol", "tone", "share"]
    var valid: Bool {
        MOVOCardPolicy.clean(label, count: 40) && MOVOCardPolicy.clean(value, count: 54) &&
            MOVOCardPolicy.clean(note, count: 40, blank: true) && MOVOCardPolicy.tones.contains(tone) &&
            (symbol.isEmpty || MOVOCardPolicy.symbols[symbol] != nil) && (0...100).contains(share)
    }
}

/// A category in Week by category (`glance`). The person chose it, so it says nothing about what they spent.
struct MOVOCardTile: Codable, Hashable {
    let key, label: String

    static let fields: Set<String> = ["key", "label"]
    var valid: Bool { MOVOCardPolicy.tiles[key] != nil && MOVOCardPolicy.clean(label, count: 40) }
}

/// One day in Week by category (`glance`): how high its bar is beside the other days, and the amount and share of each tile.
/// What the shares leave open is everything else spent that day.
struct MOVOCardDay: Codable, Hashable {
    let label, mark, total: String
    let height: Int
    let values: [String]
    let shares: [Int]

    static let fields: Set<String> = ["label", "mark", "total", "height", "values", "shares"]
    func valid(tiles: Int) -> Bool {
        MOVOCardPolicy.clean(label, count: 20) && MOVOCardPolicy.clean(mark, count: 8) && MOVOCardPolicy.clean(total, count: 54) &&
            (0...100).contains(height) &&
            values.count == tiles && values.allSatisfy({ MOVOCardPolicy.clean($0, count: 54) }) &&
            shares.count == tiles && shares.allSatisfy((0...100).contains) && shares.reduce(0, +) <= 100
    }
}

/// The only values shared with WidgetKit are already formatted display strings,
/// normalized graph heights, localization, and a small set of artwork choices.
struct MOVOCard: Codable, Hashable {
    let key, title, accent, theme, style, sign: String
    let hidden: Bool
    /// Only `glance` has tiles. They stay when the amounts go.
    let tiles: [MOVOCardTile]
    var primary: String?
    var secondary: String?
    var detail: String?
    var points: [Int]?
    var estimate: Bool?
    var pose: String?
    var garden: Bool?
    var items: [MOVOCardLine]?
    var labels: [String]?
    /// Today first.
    var days: [MOVOCardDay]?

    static let fields: Set<String> = ["key", "title", "accent", "theme", "style", "sign", "hidden", "tiles"]
    static let details: Set<String> = ["primary", "secondary", "detail", "points", "estimate", "pose", "garden", "items", "labels", "days"]
    var masked: MOVOCard {
        MOVOCard(key: key, title: title, accent: accent, theme: theme, style: style, sign: sign, hidden: true, tiles: tiles)
    }

    func validated(_ raw: [String: Any]) -> Bool {
        let keys = Set(raw.keys)
        guard MOVOCardPolicy.keys.contains(key), MOVOCardPolicy.signs.contains(sign),
              MOVOCardPolicy.clean(title, count: 80), ["leaf", "sky", "berry", "clay"].contains(accent),
              ["system", "light", "dark", "tinted", "transparent"].contains(theme),
              ["bars", "line", "tiles"].contains(style), tiles.allSatisfy(\.valid), Set(tiles.map(\.key)).count == tiles.count,
              (key == "glance" ? 1...8 : 0...0).contains(tiles.count), Self.exactly(MOVOCardTile.fields, raw["tiles"]) else { return false }
        if hidden { return keys == Self.fields }
        guard keys == Self.fields.union(Self.details), let points, points.count <= 90,
              points.allSatisfy({ (0...100).contains($0) }), estimate != nil, garden != nil,
              let pose, ["rest", "umbrella"].contains(pose),
              let items, items.count <= 8, items.allSatisfy(\.valid),
              Self.exactly(MOVOCardLine.fields, raw["items"]),
              let days, days.count == (key == "glance" ? 7 : 0), days.allSatisfy({ $0.valid(tiles: tiles.count) }),
              Self.exactly(MOVOCardDay.fields, raw["days"]),
              let labels, labels.count <= 14, labels.allSatisfy({ MOVOCardPolicy.clean($0, count: 8) }) else { return false }
        return MOVOCardPolicy.clean(primary, count: 54) && MOVOCardPolicy.clean(secondary, count: 54, blank: true) &&
            MOVOCardPolicy.clean(detail, count: 94, blank: true)
    }
    /// Every object in a list has these fields and no others.
    private static func exactly(_ fields: Set<String>, _ list: Any?) -> Bool {
        (list as? [[String: Any]])?.allSatisfy { Set($0.keys) == fields } ?? false
    }
    func poseIndex(at date: Date) -> Int {
        if key == "quick" { return 1 }
        if hidden { return 0 }
        if pose == "umbrella" { return 4 }
        if garden == true { return 5 }
        if ["goals", "plans", "emergency"].contains(key) && points?.first == 100 { return 2 }
        if key == "companion" {
            let hour = Calendar.current.component(.hour, from: date)
            return (7..<22).contains(hour) ? 1 : 3
        }
        return 0
    }
}

/// The parts of a mixed widget, each with its own choice to show or hide amounts.
struct MOVOCardMix: Codable, Hashable {
    let shuffle: Bool
    let rows: [MOVOCard]
}

struct MOVOCardPacket: Codable, Hashable {
    let version: Int
    let issued, expires: Int64
    let rows: [MOVOCard]
    /// The mascots this person's plan includes.
    let signs: [String]
    var mix: MOVOCardMix?
    var updated: Date { Date(timeIntervalSince1970: Double(issued) / 1000) }
    var expiry: Date { Date(timeIntervalSince1970: Double(expires) / 1000) }

    static func decode(_ data: Data, now: Date = Date()) throws -> MOVOCardPacket {
        guard data.count <= 49152,
              let raw = try JSONSerialization.jsonObject(with: data) as? [String: Any],
              Set(raw.keys).union(["mix"]) == ["version", "issued", "expires", "rows", "signs", "mix"]
        else { throw ProjectionError.unavailable }
        let packet = try JSONDecoder().decode(MOVOCardPacket.self, from: data)
        guard packet.version == 2, MOVOCardPolicy.current(packet.issued, packet.expires, now: now),
              valid(packet.rows, raw["rows"]), !packet.signs.isEmpty, packet.signs.allSatisfy(MOVOCardPolicy.signs.contains),
              packet.rows.contains(where: { $0.key == "mix" }) == (packet.mix != nil)
        else { throw ProjectionError.unavailable }
        if let mix = packet.mix {
            guard let parts = raw["mix"] as? [String: Any], Set(parts.keys) == ["shuffle", "rows"],
                  valid(mix.rows, parts["rows"]), !mix.rows.contains(where: { $0.key == "mix" })
            else { throw ProjectionError.unavailable }
        }
        return packet
    }
    private static func valid(_ cards: [MOVOCard], _ value: Any?) -> Bool {
        guard let raw = value as? [[String: Any]], (1...MOVOCardPolicy.keys.count).contains(raw.count),
              cards.count == raw.count, Set(cards.map(\.key)).count == raw.count else { return false }
        return zip(cards, raw).allSatisfy { $0.0.validated($0.1) }
    }
}

/// What the shared folder holds when a widget asks. iOS cannot open the file while the phone is locked.
enum MOVOCardFile {
    case missing, locked
    case lapsed([MOVOCard], signs: [String])
    case current(MOVOCardPacket)

    static func read(_ data: Data, now: Date = Date()) -> MOVOCardFile {
        if let packet = try? MOVOCardPacket.decode(data, now: now) { return .current(packet) }
        // After its hour only the look of a card is left: its title, colours and mascot. Never an amount.
        guard let old = try? JSONDecoder().decode(MOVOCardPacket.self, from: data),
              let packet = try? MOVOCardPacket.decode(data, now: old.updated) else { return .missing }
        return .lapsed(packet.rows.map(\.masked), signs: packet.signs)
    }

    /// The mascots a widget may use. Nil while nothing can be read: the choice made earlier then stays as it is.
    var signs: [String]? {
        switch self {
        case .missing, .locked: return nil
        case .lapsed(_, let signs): return signs
        case .current(let packet): return packet.signs
        }
    }
}

/// One placed widget. The key is always the card the person picked, so an expired, cleared or locked file can hide what
/// it shows but never turn it into another card.
struct MOVOCardFace: Equatable {
    let key: String
    let card: MOVOCard?
    let current: Bool

    init(part card: MOVOCard, current: Bool) { self.init(key: card.key, card: card, current: current) }
    private init(key: String, card: MOVOCard?, current: Bool) {
        self.key = key
        self.card = card
        self.current = current
    }
    init(_ key: String, _ file: MOVOCardFile) {
        switch file {
        case .missing, .locked: self.init(key: key, card: nil, current: false)
        case .lapsed(let cards, _): self.init(key: key, card: cards.first { $0.key == key }?.masked, current: false)
        case .current(let packet):
            let card = packet.rows.first { $0.key == key }
            self.init(key: key, card: card, current: card != nil)
        }
    }

    var hidden: Bool { card?.hidden != false }
    /// Quick add has no amount to wait for. Its two buttons always work.
    var waiting: Bool { !current && key != "quick" }
    var url: URL { card == nil && key != "quick" ? MOVOCardPolicy.setup(key) : MOVOCardPolicy.url(key) }
    /// For iOS previews, which need the look of the card and never an amount.
    var preview: MOVOCardFace { MOVOCardFace(key: key, card: card?.masked, current: true) }
    /// For the moment its time runs out.
    var lapsed: MOVOCardFace { MOVOCardFace(key: key, card: card?.masked, current: false) }
}

/// A session holds no ledger keys, credentials, free text from records or user identity.
/// A local, short-lived random UUID distinguishes the single active session.
struct MOVOSessionDisplay: Codable, Hashable {
    let version: Int
    let id: UUID
    let issued, expires: Int64
    let kind, title, sign: String
    let hidden: Bool
    var remaining: String?
    var spent: String?
    var progress: Int?
    var expiry: Date { Date(timeIntervalSince1970: Double(expires)/1000) }

    static func decode(_ data: Data, now: Date = Date()) throws -> MOVOSessionDisplay {
        guard data.count <= 2000, let raw = try JSONSerialization.jsonObject(with: data) as? [String:Any]
        else { throw ProjectionError.unavailable }
        let display = try JSONDecoder().decode(MOVOSessionDisplay.self, from: data)
        let fields: Set<String> = ["version", "id", "issued", "expires", "kind", "title", "sign", "hidden"]
        guard display.version == 1, MOVOCardPolicy.signs.contains(display.sign),
              MOVOCardPolicy.clean(display.title, count: 80), MOVOCardPolicy.sessions.contains(display.kind),
              MOVOCardPolicy.current(display.issued, display.expires, now: now, limit: 14_400_000)
        else { throw ProjectionError.unavailable }
        if display.hidden {
            guard Set(raw.keys) == fields else { throw ProjectionError.unavailable }
        } else {
            guard Set(raw.keys) == fields.union(["remaining", "spent", "progress"]),
                  MOVOCardPolicy.clean(display.remaining, count: 54), MOVOCardPolicy.clean(display.spent, count: 54),
                  let value = display.progress, (0...100).contains(value) else { throw ProjectionError.unavailable }
        }
        return display
    }
}
