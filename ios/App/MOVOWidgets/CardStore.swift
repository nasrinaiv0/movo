import Foundation

/// No preferences, authentication token, database or API client are available
/// in the extension. Complete protection makes the file unreadable while locked.
enum MOVOCardStore {
    /// The widget where a person picks any card. Widgets on people's Home Screens know it by this name.
    static let widgetKind = "MOVOCompanion"
    /// A widget for one card only, so iOS lists it under its own name.
    static func kind(_ card: String) -> String { widgetKind + "." + card }
    static func location() throws -> URL {
        guard let suite = Bundle.main.object(forInfoDictionaryKey: "MOVOSharedSuite") as? String,
              suite.range(of: #"^group\.[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$"#, options: .regularExpression) != nil,
              let base = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: suite)
        else { throw ProjectionError.unavailable }
        return base.appendingPathComponent("companion-v1.json", isDirectory: false)
    }

    static func read() -> MOVOCardFile {
        guard let url = try? location() else { return .missing }
        if let data = try? Data(contentsOf: url) { return .read(data) }
        return FileManager.default.fileExists(atPath: url.path) ? .locked : .missing
    }

    static func save(_ packet: MOVOCardPacket) throws {
        var url = try location()
        guard MOVOCardPolicy.current(packet.issued, packet.expires, now: Date()) else { throw ProjectionError.unavailable }
        // Re-encode from the typed projection, never preserve unknown fields.
        let data = try JSONEncoder().encode(packet)
        _ = try MOVOCardPacket.decode(data)
        do {
            try data.write(to: url, options: [.atomic, .completeFileProtection])
            var policy = URLResourceValues()
            policy.isExcludedFromBackup = true
            try url.setResourceValues(policy)
        } catch {
            try? clear()
            throw ProjectionError.unavailable
        }
    }

    static func clear() throws {
        // Without the shared folder nothing was ever saved. Failing here would keep the person from signing out,
        // resetting MOVO or deleting their account.
        guard let url = try? location() else { return }
        do { try FileManager.default.removeItem(at: url) }
        catch let error as CocoaError where error.code == .fileNoSuchFile { return }
    }

    /// How often Shuffle was tapped, in its own small file. It says nothing about the person or their records.
    private static func turns() throws -> URL {
        try location().deletingLastPathComponent().appendingPathComponent("mix-turn", isDirectory: false)
    }
    static func turn() -> Int {
        guard let url = try? turns(), let text = try? String(contentsOf: url, encoding: .utf8), let count = Int(text),
              (0..<1_000_000).contains(count) else { return 0 }
        return count
    }
    static func shuffle() throws {
        try Data(String((turn() + 1) % 1_000_000).utf8).write(to: turns(), options: .atomic)
    }

    /// The day chosen in Week by category.
    private static func shownDay() throws -> URL {
        try location().deletingLastPathComponent().appendingPathComponent("glance-day", isDirectory: false)
    }
    static func day(_ packet: MOVOCardPacket) -> Int {
        guard let url = try? shownDay() else { return 0 }
        return MOVODayTurn.day(try? String(contentsOf: url, encoding: .utf8), issued: packet.issued)
    }
    static func show(day: Int) throws {
        guard case .current(let packet) = read() else { throw ProjectionError.unavailable }
        try Data(MOVODayTurn.text(day, issued: packet.issued).utf8).write(to: shownDay(), options: .atomic)
    }

    /// A Home Screen action can only reduce disclosure. If the phone races this
    /// action, never copy any values or a stale card list back into the group.
    static func hide() throws { try clear() }
}
