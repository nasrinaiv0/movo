import Foundation

@main
enum CardPacketChecks {
    static func main() throws {
        let now = Date(timeIntervalSince1970: 1000)
        typealias Row = [String: Any]
        func encode(_ value: Any) throws -> Data { try JSONSerialization.data(withJSONObject: value) }
        func packet(_ rows: [Row], at: Date? = nil) throws -> MOVOCardPacket {
            try MOVOCardPacket.decode(encode(["issued": 900_000, "expires": 1_020_000, "version": 1, "rows": rows]),
                                      now: at ?? now)
        }
        func invalid(_ check: () throws -> Void) {
            do { try check(); fatalError("Accepted an invalid projection") } catch {}
        }
        let keys = MOVOCardPolicy.keys
        precondition(Set(keys).count == 24 && Set(MOVOCardPolicy.signs).count == 12)
        let hidden: Row = ["key":"daily", "title":"Today", "theme":"system", "accent":"leaf",
                           "sign":"libra", "style":"bars", "hidden":true]
        var sample = hidden
        sample["hidden"] = false
        sample.merge(["primary":"₱12.09", "secondary":"", "detail":"", "points":[11,89],
                      "estimate":false, "pose":"rest", "garden":false] as Row) { _, new in new }
        let rows = keys.enumerated().map { i,key -> Row in
            var row = i < 12 ? hidden : sample
            row["key"] = key
            row["sign"] = MOVOCardPolicy.signs[i % 12]
            return row
        }
        let check = try packet(rows)
        precondition(check.rows.count == 24 && check.rows.last?.primary == "₱12.09")
        for row in check.rows {
            precondition(row.masked.points == nil && row.masked.primary == nil)
            precondition(MOVOCardPolicy.url(row.key).lastPathComponent == row.key)
        }
        precondition(MOVOCardPolicy.url("quick?amount=5").lastPathComponent == "gallery")
        invalid { _ = try packet([sample,hidden]) }
        invalid { _ = try packet([sample], at: Date(timeIntervalSince1970: 1020)) }
        invalid { _ = try packet([sample], at: Date(timeIntervalSince1970: 800)) }
        invalid { _ = try packet([]) }
        for (key, value) in ["points":[2,-1], "sign":"other", "title":"<bad>", "hidden":true, "owner":"wrong"] as Row {
            var bad = sample
            bad[key] = value
            invalid { _ = try packet([bad]) }
        }
        for key in MOVOCard.details {
            var bad = hidden
            bad[key] = NSNull()
            invalid { _ = try packet([bad]) }
        }
        // A placed widget stays the card the person picked, whatever happened to the shared file.
        let shared = try encode(["issued": 900_000, "expires": 1_020_000, "version": 1, "rows": rows])
        func face(_ key: String, at second: Double) -> MOVOCardFace {
            MOVOCardFace(key, .read(shared, now: Date(timeIntervalSince1970: second)))
        }
        for key in keys {
            let live = face(key, at: 1000)
            precondition(live.current && !live.waiting && live.card?.key == key)
            precondition(live.hidden == (live.card?.primary == nil))
            // Expired, saved ahead of a clock that was set back, or drawn for a preview: the look stays, no amount does.
            for quiet in [face(key, at: 1020), face(key, at: 800), live.preview, live.lapsed] {
                precondition(quiet.key == key && quiet.card?.title == "Today" && quiet.card?.sign == live.card?.sign)
                precondition(quiet.hidden && quiet.card?.primary == nil && quiet.card?.points == nil)
            }
            precondition(!live.preview.waiting && live.lapsed == face(key, at: 1020))
            // Never set up, signed out, hidden from the widget, or unreadable while the phone is locked.
            for file in [MOVOCardFile.missing, .locked, .lapsed([]), .read(Data("{}".utf8), now: now)] {
                let empty = MOVOCardFace(key, file)
                precondition(empty.card == nil && empty.hidden && empty.url.lastPathComponent == key)
                precondition(empty.waiting == (key != "quick"))
            }
        }
        // A card that is no longer shared never shows another card's values.
        let one = MOVOCardFace("bills", .current(try packet([sample])))
        precondition(one.waiting && one.card == nil && one.key == "bills")
        var activity: Row = ["version":1,"id":UUID().uuidString,"issued":900_000,"expires":1_020_000,"sign":"aries",
                             "title":"Shopping","kind":"shopping","hidden":true]
        _ = try MOVOSessionDisplay.decode(encode(activity), now: now)
        activity["remaining"] = "₱7.91"
        invalid { _ = try MOVOSessionDisplay.decode(encode(activity), now: now) }
        activity["spent"] = "₱2.09"
        activity["progress"] = 21
        activity["hidden"] = false
        _ = try MOVOSessionDisplay.decode(encode(activity), now: now)
        activity["expires"] = 16_000_000
        invalid { _ = try MOVOSessionDisplay.decode(encode(activity), now: now) }
        print("Validated 24 cards, all signs, masked projections, action routes and bounded session data")
    }
}
