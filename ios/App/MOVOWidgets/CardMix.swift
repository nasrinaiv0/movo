import Foundation

/// Which parts a mixed widget shows. The choice is a pure function of the time and of how often the person tapped
/// Shuffle, so iOS may draw the same entry again and get the same picture.
enum MOVOMix {
    /// A widget that shuffles changes this often without a tap.
    static let interval: TimeInterval = 15 * 60

    static func step(at date: Date) -> Int { Int((date.timeIntervalSince1970 / interval).rounded(.down)) }

    /// `turn` moves on with the clock and with each tap. Two turns in a row never show the same parts in the same places.
    static func pick<Part>(_ parts: [Part], places: Int, turn: Int, shuffle: Bool) -> [Part] {
        guard shuffle, parts.count > 1, places > 0 else { return Array(parts.prefix(max(0, places))) }
        let count = parts.count, turn = max(0, turn)
        // A full round shows every part, then the order is drawn again.
        let stride = (1...max(1, min(places, count - 1))).last { common($0, count) == 1 } ?? 1
        let start = turn * stride % count
        return (0..<min(places, count)).map { parts[(start + $0) % count] }
    }
    /// The order changes from day to day, and never within a day: a widget holds its cards until midnight at most.
    static func order<Part>(_ parts: [Part], day: Int) -> [Part] {
        var result = parts, state = UInt64(truncatingIfNeeded: day) &* 0x9E37_79B9_7F4A_7C15 | 1
        guard result.count > 1 else { return result }
        for last in stride(from: result.count - 1, to: 0, by: -1) {
            state ^= state << 13
            state ^= state >> 7
            state ^= state << 17
            result.swapAt(last, Int(state % UInt64(last + 1)))
        }
        return result
    }
    private static func common(_ a: Int, _ b: Int) -> Int { b == 0 ? a : common(b, a % b) }
}

/// The arcs of a donut, in degrees from the top. A thin slice still shows, and the gap never swallows one.
enum MOVODonut {
    static func arcs(_ shares: [Int], gap: Double = 5, least: Double = 9) -> [ClosedRange<Double>] {
        let total = Double(shares.reduce(0) { $0 + max(0, $1) })
        guard total > 0 else { return [] }
        guard shares.count > 1 else { return [0...360] }
        let room = shares.map { max(least, 360 * Double(max(0, $0)) / total) }
        let scale = 360 / room.reduce(0, +)
        var at = 0.0
        return room.map { size in
            let end = at + size * scale
            defer { at = end }
            return (at + gap / 2)...max(at + gap / 2 + 1, end - gap / 2)
        }
    }
}

/// The mascot a person picks in Edit Widget.
enum MOVOMascotRule {
    static let own = "movo", none = "none"

    /// Nil draws no mascot. A mascot outside the plan falls back to the one of the card. Without a file to ask, for
    /// example on a locked phone, the choice stays.
    static func sign(_ choice: String?, card: String?, allowed: [String]?) -> String? {
        let mine = card ?? "aries"
        guard let choice, choice != own else { return mine }
        if choice == none { return nil }
        guard MOVOCardPolicy.signs.contains(choice), allowed?.contains(choice) != false else { return mine }
        return choice
    }
    static func offered(_ allowed: [String]?) -> [String] {
        [own, none] + MOVOCardPolicy.signs.filter { allowed?.contains($0) != false }
    }
}

/// The day chosen in Week by category. New figures from MOVO start at today again.
enum MOVOWeek {
    /// The parts of one bar from the bottom up. Without a place: everything outside the categories that are drawn.
    static func parts(_ shares: [Int], places: Int) -> [(place: Int?, share: Int)] {
        let drawn = shares.prefix(places), rest = 100 - drawn.reduce(0, +)
        return drawn.enumerated().filter { $0.element > 0 }.map { ($0.offset, $0.element) } + (rest > 0 ? [(nil, rest)] : [])
    }
}

enum MOVODayTurn {
    static func text(_ day: Int, issued: Int64) -> String { String(issued) + " " + String(day) }
    static func day(_ text: String?, issued: Int64) -> Int {
        let parts = text?.split(separator: " ") ?? []
        guard parts.count == 2, Int64(parts[0]) == issued, let day = Int(parts[1]), (0..<7).contains(day) else { return 0 }
        return day
    }
}
