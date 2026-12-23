import Foundation

enum ProjectionError: Error { case unavailable }

enum MOVOCardPolicy {
    static let keys = ["daily", "flow", "worth", "spending", "recent", "quick", "assets", "goals",
                       "limits", "plans", "bills", "renewals", "debt", "emergency", "payday", "safe",
                       "investments", "calendar", "categories", "heatmap", "challenge", "insights", "forecast", "companion"]
    static let signs = ["aries", "taurus", "gemini", "cancer", "leo", "virgo", "libra", "scorpio",
                        "sagittarius", "capricorn", "aquarius", "pisces"]
    static let sessions = ["shopping", "grocery", "travel", "challenge", "event", "savings"]
    static func url(_ key: String) -> URL {
        let route = keys.contains(key) || ["income", "session"].contains(key) ? key : "gallery"
        // The route is one of the fixed ASCII literals above.
        return URL(string: "movo://widget/" + route)!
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

/// The only values shared with WidgetKit are already formatted display strings,
/// normalized graph heights, localization, and a small set of artwork choices.
struct MOVOCard: Codable, Hashable {
    let key, title, accent, theme, style, sign: String
    let hidden: Bool
    var primary: String?
    var secondary: String?
    var detail: String?
    var points: [Int]?
    var estimate: Bool?
    var pose: String?
    var garden: Bool?

    static let fields: Set<String> = ["key", "title", "accent", "theme", "style", "sign", "hidden"]
    static let details: Set<String> = ["primary", "secondary", "detail", "points", "estimate", "pose", "garden"]
    var masked: MOVOCard {
        MOVOCard(key: key, title: title, accent: accent, theme: theme, style: style, sign: sign, hidden: true)
    }

    func validated(keys: Set<String>) -> Bool {
        guard MOVOCardPolicy.keys.contains(key), MOVOCardPolicy.signs.contains(sign),
              MOVOCardPolicy.clean(title, count: 80), ["leaf", "sky", "berry", "clay"].contains(accent),
              ["system", "light", "dark", "tinted", "transparent"].contains(theme),
              ["bars", "line", "tiles"].contains(style) else { return false }
        if hidden { return keys == Self.fields }
        guard keys == Self.fields.union(Self.details), let points, points.count <= 90,
              points.allSatisfy({ (0...100).contains($0) }), estimate != nil, garden != nil,
              let pose, ["rest", "umbrella"].contains(pose) else { return false }
        return MOVOCardPolicy.clean(primary, count: 54) && MOVOCardPolicy.clean(secondary, count: 54, blank: true) &&
            MOVOCardPolicy.clean(detail, count: 94, blank: true)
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

struct MOVOCardPacket: Codable, Hashable {
    let version: Int
    let issued, expires: Int64
    let rows: [MOVOCard]
    var updated: Date { Date(timeIntervalSince1970: Double(issued) / 1000) }
    var expiry: Date { Date(timeIntervalSince1970: Double(expires) / 1000) }

    static func decode(_ data: Data, now: Date = Date()) throws -> MOVOCardPacket {
        guard data.count <= 49152,
              let dictionary = try JSONSerialization.jsonObject(with: data) as? [String:Any],
              Set(dictionary.keys) == ["version", "issued", "expires", "rows"],
              let raw = dictionary["rows"] as? [[String:Any]], (1...24).contains(raw.count)
        else { throw ProjectionError.unavailable }
        let packet = try JSONDecoder().decode(MOVOCardPacket.self, from: data)
        guard packet.version == 1, MOVOCardPolicy.current(packet.issued, packet.expires, now: now),
              Set(packet.rows.map(\.key)).count == raw.count, packet.rows.count == raw.count,
              zip(packet.rows, raw).allSatisfy({ $0.0.validated(keys: Set($0.1.keys)) })
        else { throw ProjectionError.unavailable }
        return packet
    }
}

/// What the shared folder holds when a widget asks. iOS cannot open the file while the phone is locked.
enum MOVOCardFile {
    case missing, locked
    case lapsed([MOVOCard])
    case current(MOVOCardPacket)

    static func read(_ data: Data, now: Date = Date()) -> MOVOCardFile {
        if let packet = try? MOVOCardPacket.decode(data, now: now) { return .current(packet) }
        // After its hour only the look of a card is left: its title, colours and mascot. Never an amount.
        guard let old = try? JSONDecoder().decode(MOVOCardPacket.self, from: data),
              let packet = try? MOVOCardPacket.decode(data, now: old.updated) else { return .missing }
        return .lapsed(packet.rows.map(\.masked))
    }
}

/// One placed widget. The key is always the card the person picked, so an expired, cleared or locked file can hide what
/// it shows but never turn it into another card.
struct MOVOCardFace: Equatable {
    let key: String
    let card: MOVOCard?
    let current: Bool

    private init(key: String, card: MOVOCard?, current: Bool) {
        self.key = key
        self.card = card
        self.current = current
    }
    init(_ key: String, _ file: MOVOCardFile) {
        switch file {
        case .missing, .locked: self.init(key: key, card: nil, current: false)
        case .lapsed(let cards): self.init(key: key, card: cards.first { $0.key == key }?.masked, current: false)
        case .current(let packet):
            let card = packet.rows.first { $0.key == key }
            self.init(key: key, card: card, current: card != nil)
        }
    }

    var hidden: Bool { card?.hidden != false }
    /// Quick add has no amount to wait for. Its two buttons always work.
    var waiting: Bool { !current && key != "quick" }
    var url: URL { MOVOCardPolicy.url(key) }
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
