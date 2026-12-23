import Foundation

@main
enum CardPacketChecks {
    static func main() throws {
        let now = Date(timeIntervalSince1970: 1000)
        typealias Row = [String: Any]
        func encode(_ value: Any) throws -> Data { try JSONSerialization.data(withJSONObject: value) }
        func file(_ rows: [Row], mix: Row? = nil, signs: [String] = ["aries", "leo"], extra: Row = [:]) -> Row {
            var value: Row = ["issued": 900_000, "expires": 1_020_000, "version": 2, "rows": rows, "signs": signs]
            value["mix"] = mix ?? NSNull()
            return value.merging(extra) { _, new in new }
        }
        func packet(_ rows: [Row], at: Date? = nil) throws -> MOVOCardPacket {
            try MOVOCardPacket.decode(encode(file(rows)), now: at ?? now)
        }
        func invalid(_ check: () throws -> Void) {
            do { try check(); fatalError("Accepted an invalid projection") } catch {}
        }
        // Every card except the mixed one, which needs its parts and has checks of its own below.
        let keys = MOVOCardPolicy.keys.filter { $0 != "mix" }
        precondition(Set(keys).count == 26 && Set(MOVOCardPolicy.signs).count == 12)
        let hidden: Row = ["key":"daily", "title":"Today", "theme":"system", "accent":"leaf",
                           "sign":"libra", "style":"bars", "hidden":true, "tiles":[[String: Any]]()]
        var sample = hidden
        sample["hidden"] = false
        sample.merge(["primary":"₱12.09", "secondary":"", "detail":"", "points":[11,89],
                      "estimate":false, "pose":"rest", "garden":false, "labels":["11","12"], "days":[[String: Any]](),
                      "items":[["label":"In", "value":"₱12.09", "note":"", "symbol":"income", "tone":"in", "share":0]]] as Row) { _, new in new }
        let tiles: [Row] = [["key":"food", "label":"Food"], ["key":"personal_care", "label":"Personal Care"]]
        let days: [Row] = (0..<7).map { ["label":"Day \($0)", "mark":"\($0)", "total":"₱30", "height":80, "values":["₱12","₱0"], "shares":[40,0]] }
        func glance(_ row: Row) -> Row {
            row.merging(["key":"glance", "tiles":tiles, "days":days, "items":[Row]()] as Row) { $0 as? Bool == true ? $0 : $1 }
        }
        let rows = keys.enumerated().map { i,key -> Row in
            var row = i < 12 ? hidden : sample
            row["key"] = key
            row["sign"] = MOVOCardPolicy.signs[i % 12]
            if key == "glance" { row = glance(row) }
            return row
        }
        let check = try packet(rows)
        precondition(check.rows.count == 26 && check.rows.last?.primary == "₱12.09")
        for row in check.rows {
            precondition(row.masked.points == nil && row.masked.primary == nil && row.masked.items == nil && row.masked.labels == nil && row.masked.days == nil)
            precondition(MOVOCardPolicy.url(row.key).lastPathComponent == row.key)
            precondition(MOVOCardFace(row.key, .lapsed([row], signs: [])).url == MOVOCardPolicy.url(row.key))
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
        let shared = try encode(file(rows))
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
            for file in [MOVOCardFile.missing, .locked, .lapsed([], signs: []), .read(Data("{}".utf8), now: now)] {
                let empty = MOVOCardFace(key, file)
                precondition(empty.card == nil && empty.hidden && empty.url.lastPathComponent == key)
                precondition(empty.waiting == (key != "quick"))
            }
        }
        // A card that is no longer shared never shows another card's values.
        let one = MOVOCardFace("bills", .current(try packet([sample])))
        precondition(one.waiting && one.card == nil && one.key == "bills")
        // Lines and labels are checked like every other text, and a card without amounts carries none.
        let line: Row = ["label":"Food", "value":"−₱9", "note":"Today", "symbol":"food", "tone":"out", "share":40]
        for (field, value) in [("label", ""), ("label", "a<b"), ("value", ""), ("value", "₱\u{202E}1"), ("note", String(repeating: "n", count: 41)),
                               ("symbol", "secret"), ("tone", "loud"), ("share", 101), ("extra", "x")] as [(String, Any)] {
            var bad = line, row = sample
            bad[field] = value
            row["items"] = [line, bad]
            invalid { _ = try packet([row]) }
        }
        for (field, value) in [("items", Array(repeating: line, count: 9)), ("items", ["text"]), ("labels", Array(repeating: "1", count: 15)),
                               ("labels", ["ninechars"]), ("labels", [""])] as [(String, Any)] {
            var row = sample
            row[field] = value
            invalid { _ = try packet([row]) }
            row = hidden
            row[field] = value
            invalid { _ = try packet([row]) }
        }

        // Week by category: twelve known categories, seven days, and as many figures as tiles. The tiles outlive the amounts.
        let full = glance(sample), open = try packet([full]).rows[0]
        precondition(open.days?.count == 7 && open.masked.tiles.map(\.key) == ["food", "personal_care"] && open.masked.days == nil)
        var quietGlance = hidden
        quietGlance["key"] = "glance"; quietGlance["tiles"] = tiles
        let quietRow = try packet([quietGlance]).rows[0]
        precondition(quietRow.tiles.count == 2 && quietRow.days == nil)
        let day = days[0]
        for (field, value) in [("tiles", [Row]()), ("tiles", [tiles[0], tiles[0]]), ("tiles", [["key":"rent", "label":"Rent"]] as [Row]),
                               ("tiles", [["key":"food", "label":""], tiles[1]] as [Row]), ("tiles", [tiles[0]]), ("days", [Row]()),
                               ("days", Array(days.dropLast())), ("days", Array(repeating: day.merging(["values":["₱1"]]) { $1 }, count: 7)),
                               ("days", Array(repeating: day.merging(["shares":[101,0]]) { $1 }, count: 7)),
                               ("days", Array(repeating: day.merging(["shares":[60,41]]) { $1 }, count: 7)),
                               ("days", Array(repeating: day.merging(["height":101]) { $1 }, count: 7)),
                               ("days", Array(repeating: day.merging(["mark":"Wednesday"]) { $1 }, count: 7)),
                               ("days", Array(repeating: day.merging(["shop":"x"]) { $1 }, count: 7)),
                               ("days", Array(repeating: day.merging(["total":"<₱1"]) { $1 }, count: 7))] as [(String, Any)] {
            var row = full
            row[field] = value
            invalid { _ = try packet([row]) }
        }
        for (field, value) in [("tiles", tiles), ("days", days)] as [(String, Any)] {
            var row = sample
            row[field] = value
            invalid { _ = try packet([row]) }
        }
        // A widget with no card asks for its setup page. Quick add works without one, and a lapsed card is set up already.
        precondition(MOVOCardFace("flow", .missing).url.absoluteString == "movo://widget/setup/flow")
        precondition(MOVOCardFace("quick", .missing).url.absoluteString == "movo://widget/quick")
        precondition(MOVOCardPolicy.setup("quick?amount=5").lastPathComponent == "gallery")
        precondition(MOVOCardPolicy.log("personal_care").absoluteString == "movo://widget/log/personal_care")
        for other in ["rent", "food?amount=5", "../quick", ""] { precondition(MOVOCardPolicy.log(other).lastPathComponent == "gallery") }
        // Every tile has a picture and a colour, by the same twelve names.
        precondition(MOVOCardPolicy.tiles.count == 12 && MOVOCardPolicy.tiles.keys.allSatisfy { MOVOCardPolicy.symbols[$0] != nil })
        // A bar from the bottom up. What the drawn categories leave open is everything else.
        let bar = MOVOWeek.parts([40, 0, 25, 35], places: 3)
        precondition(bar.map(\.place) == [0, 2, nil] && bar.map(\.share) == [40, 25, 35])
        precondition(MOVOWeek.parts([60, 40], places: 2).count == 2 && MOVOWeek.parts([0, 0], places: 2).map(\.share) == [100])
        // The chosen day is kept until MOVO sends new figures.
        precondition(MOVODayTurn.day(MOVODayTurn.text(3, issued: 900), issued: 900) == 3)
        for (text, issued) in [(MOVODayTurn.text(3, issued: 900), 901), (nil, 900), ("900", 900), ("900 7", 900), ("900 -1", 900), ("x y", 900)] as [(String?, Int64)] {
            precondition(MOVODayTurn.day(text, issued: issued) == 0)
        }

        // The previews in iOS's list of widgets: real layouts that would pass as cards, with dots for every amount.
        let example = MOVOCardExample(word: { "·" + $0 }, title: { "Title " + $0 }, date: { "Dec \(20 + $0 % 10)" }, mark: { String(20 + $0 % 10) })
        for key in ["glance", "flow", "categories", "recent", "planning", "renewals", "daily"] {
            guard let card = example.card(key, look: nil) else { fatalError("No preview for " + key) }
            precondition(card.title == "Title " + key && !card.hidden)
            let amounts = [card.primary ?? ""] + (card.items ?? []).map(\.value) + (card.days ?? []).flatMap { [$0.total] + $0.values }
            precondition(amounts.allSatisfy { $0 == "••••" } && (card.days ?? []).allSatisfy { $0.shares.reduce(0, +) == 100 })
            let sheet = MOVOCardPacket(version: 2, issued: 900_000, expires: 1_020_000, rows: [card], signs: ["aries"])
            let read = try MOVOCardPacket.decode(JSONEncoder().encode(sheet), now: now)
            precondition(read.rows == [card])
        }
        precondition(example.card("mix", look: nil) == nil && example.card("bills", look: nil) == nil && MOVOCardExample.mix.allSatisfy { example.card($0, look: nil) != nil })
        // The person's own colours, mascot and categories, still without an amount.
        let own = example.card("glance", look: open)
        precondition(own?.tiles == open.tiles && own?.sign == "libra" && own?.days?[0].values == ["••••", "••••"])

        // The mixed card: only its parts carry amounts, and each one can be hidden by itself.
        var shell = hidden, flow = sample, quiet = hidden
        shell["key"] = "mix"; flow["key"] = "flow"; quiet["key"] = "bills"
        let mix: Row = ["shuffle": true, "rows": [flow, quiet]]
        let mixed = try MOVOCardPacket.decode(encode(file([hidden, shell], mix: mix)), now: now)
        precondition(mixed.mix?.rows.map(\.key) == ["flow", "bills"] && mixed.mix?.rows[0].primary == "₱12.09" && mixed.mix?.rows[1].primary == nil)
        let again = try MOVOCardPacket.decode(JSONEncoder().encode(mixed), now: now)
        let plain = try MOVOCardPacket.decode(JSONEncoder().encode(packet([hidden])), now: now)
        precondition(again == mixed && plain.mix == nil)
        for bad in [file([shell]), file([hidden], mix: mix), file([shell], mix: ["shuffle": true, "rows": [shell]]),
                    file([shell], mix: ["shuffle": true, "rows": []]), file([shell], mix: ["shuffle": true, "rows": [flow, flow]]),
                    file([shell], mix: ["shuffle": true, "rows": [flow], "note": ""]), file([hidden], signs: []),
                    file([hidden], signs: ["dragon"]), file([hidden], extra: ["name": "x"]), file([hidden], extra: ["version": 1])] {
            invalid { _ = try MOVOCardPacket.decode(encode(bad), now: now) }
        }
        let late = MOVOCardFile.read(try encode(file([hidden, shell], mix: mix)), now: Date(timeIntervalSince1970: 1020))
        precondition(late.signs == ["aries", "leo"] && MOVOCardFile.locked.signs == nil && MOVOCardFile.missing.signs == nil)
        precondition(MOVOCardFace(part: mixed.mix!.rows[0], current: true).lapsed.card?.items == nil)

        // The parts change with every turn, stay the same for one turn, and all come round.
        for count in 1...10 {
            let parts = MOVOMix.order(Array(0..<count), day: 20_000 + count)
            precondition(Set(parts) == Set(0..<count) && parts == MOVOMix.order(Array(0..<count), day: 20_000 + count))
            for places in 1...4 {
                var seen = Set<Int>()
                for turn in 0..<count {
                    let one = MOVOMix.pick(parts, places: places, turn: turn, shuffle: true)
                    precondition(one.count == min(places, count) && Set(one).count == one.count)
                    precondition(count == 1 || one != MOVOMix.pick(parts, places: places, turn: turn + 1, shuffle: true))
                    if count > places { precondition(Set(one) != Set(MOVOMix.pick(parts, places: places, turn: turn + 1, shuffle: true))) }
                    precondition(MOVOMix.pick(parts, places: places, turn: turn, shuffle: false) == Array(parts.prefix(places)))
                    seen.formUnion(one)
                }
                precondition(seen.count == count)
            }
        }
        precondition(Set((0..<30).map { MOVOMix.order(Array(0..<5), day: $0) }).count > 15)
        precondition(MOVOMix.pick([Int](), places: 3, turn: 9, shuffle: true).isEmpty)

        // The donut closes, keeps its order and leaves no slice without a mark.
        for shares in [[100], [62, 19, 13, 4, 2], [98, 1, 1, 0], [50, 50], [17, 17, 17, 17, 16, 16]] {
            let arcs = MOVODonut.arcs(shares)
            precondition(arcs.count == shares.count && arcs.allSatisfy { $0.upperBound - $0.lowerBound >= 1 })
            precondition(zip(arcs, arcs.dropFirst()).allSatisfy { $0.upperBound < $1.lowerBound })
            precondition(arcs[0].lowerBound >= 0 && arcs.last!.upperBound <= 360)
        }
        precondition(MOVODonut.arcs([]).isEmpty && MOVODonut.arcs([0, 0]).isEmpty)

        // The mascot of a placed widget: the card's own, none, or one the plan includes. A locked phone cannot say which
        // ones those are, so the choice stays until MOVO's file can be read.
        let rule = MOVOMascotRule.self
        for untouched in [nil, rule.own] { precondition(rule.sign(untouched, card: "leo", allowed: ["aries"]) == "leo") }
        precondition(rule.sign(nil, card: nil, allowed: nil) == "aries")
        precondition(rule.sign(rule.none, card: "leo", allowed: ["aries"]) == nil)
        precondition(rule.sign("virgo", card: "leo", allowed: ["aries", "virgo"]) == "virgo")
        precondition(rule.sign("virgo", card: "leo", allowed: ["aries"]) == "leo")
        precondition(rule.sign("virgo", card: nil, allowed: nil) == "virgo")
        precondition(rule.sign("../atlas", card: "leo", allowed: nil) == "leo")
        precondition(rule.offered(["aries"]) == [rule.own, rule.none, "aries"] && rule.offered(nil).count == 14)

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
        // A packet made by the app itself, when the caller has one.
        if CommandLine.arguments.count > 1 {
            let data = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
            let old = try JSONDecoder().decode(MOVOCardPacket.self, from: data)
            let real = try MOVOCardPacket.decode(data, now: old.updated)
            print("Read", real.rows.count, "cards and", real.mix?.rows.count ?? 0, "parts from the app,", data.count, "bytes")
        }
        print("Validated 27 cards, all signs, masked projections, action routes and bounded session data")
    }
}
