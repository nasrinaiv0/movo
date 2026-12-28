import SwiftUI
import WatchConnectivity
import WatchKit

/// No bank details, tokens, receipts, balances or transaction contents are
/// transferred to or persisted on Apple Watch. The iPhone performs the log.
@main
struct MOVOWatchApp: App {
    @StateObject private var bridge = WatchQuickLogBridge()

    var body: some Scene {
        WindowGroup {
            WatchHome(bridge: bridge)
        }
    }
}

// MARK: - Screens

/// One page: the actions, or what is happening with the one just tapped.
private struct WatchHome: View {
    @ObservedObject var bridge: WatchQuickLogBridge
    @Environment(\.scenePhase) private var scenePhase
    @State private var scrolled = false

    var body: some View {
        NavigationStack {
            ZStack {
                if let handoff = bridge.handoff {
                    HandoffPage(scrolled: $scrolled, handoff: handoff, retry: bridge.request, close: bridge.close)
                        .transition(.opacity)
                } else {
                    ActionsPage(scrolled: $scrolled, open: bridge.request)
                        .transition(.opacity)
                }
            }
            .animation(.easeOut(duration: 0.25), value: bridge.handoff == nil)
            .navigationTitle {
                HStack(spacing: 5) {
                    MovoMark().frame(width: 19, height: 16.5)
                    Text("MOVO").font(.caption2.weight(.bold)).foregroundStyle(.white)
                }
                .accessibilityElement(children: .combine)
                // The green mark must never lie on the green button that scrolls up behind it.
                .opacity(scrolled ? 0 : 1)
                .animation(.easeOut(duration: 0.15), value: scrolled)
            }
            .navigationBarTitleDisplayMode(.inline)
        }
        .fontDesign(.rounded)
        .onChange(of: bridge.handoff == nil) { scrolled = false }
        .onChange(of: bridge.handoff) { _, handoff in
            guard let handoff else { return }
            AccessibilityNotification.Announcement(handoff.message).post()
        }
        .onChange(of: scenePhase) { _, phase in
            // A finished message is old news the next time the watch is opened.
            if phase == .background { bridge.closeFinished() }
        }
    }
}

private struct ActionsPage: View {
    @Binding var scrolled: Bool
    let open: (WatchPhoneAction) -> Void
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        ScrollView {
            VStack(spacing: 10) {
                Button { open(.quickLog) } label: { QuickLogLabel() }
                    .buttonStyle(SoftPress())
                    .accessibilityLabel(Text(WatchPhoneAction.quickLog.title))
                    .accessibilityHint("Continue logging in the MOVO app on your iPhone")
                // Three circles hold a short word each. Larger text needs a full row to stay readable.
                if typeSize > .xLarge {
                    ForEach(WatchPhoneAction.more, id: \.self) { action in
                        shortcut(action) { RowLabel(action: action) }
                    }
                } else {
                    HStack(alignment: .top, spacing: 8) {
                        ForEach(WatchPhoneAction.more, id: \.self) { action in
                            shortcut(action) { CircleLabel(action: action) }
                        }
                    }
                }
                Text("Your financial information stays on your iPhone.")
                    .font(.footnote)
                    .foregroundStyle(Color.watchMuted)
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.horizontal, 6)
            }
            .padding(.horizontal, 2)
            .padding(.bottom, 10)
            .reportsScroll(to: $scrolled)
        }
        .scrollIndicators(.hidden)
    }

    private func shortcut<Label: View>(_ action: WatchPhoneAction, @ViewBuilder label: () -> Label) -> some View {
        Button(action: { open(action) }, label: label)
            .buttonStyle(SoftPress())
            .accessibilityLabel(Text(action.title))
            .accessibilityHint("Opens in the MOVO app on your iPhone")
    }
}

/// Fills the screen, so the answer is seen wherever the tapped button was and nothing moves under a finger.
private struct HandoffPage: View {
    @Binding var scrolled: Bool
    let handoff: WatchHandoff
    let retry: (WatchPhoneAction) -> Void
    let close: () -> Void
    @Environment(\.dynamicTypeSize) private var typeSize

    private var height: CGFloat { WKInterfaceDevice.current().screenBounds.height }
    private var compact: Bool { height < 240 }

    var body: some View {
        ScrollView {
            VStack(spacing: 8) {
                // A smaller ring on the shorter watches, so two lines of text and both buttons fit without scrolling.
                let side = height * (compact ? 0.22 : 0.3)
                HandoffRing(handoff: handoff, compact: compact).frame(width: side, height: side)
                Text(handoff.message)
                    .font(.caption.weight(.semibold))
                    .multilineTextAlignment(.center)
                    .fixedSize(horizontal: false, vertical: true)
                    .frame(maxWidth: .infinity)
                if case .failed(let action, _) = handoff {
                    // Side by side, half of a small watch is too narrow for "Try again" in larger text.
                    if compact, typeSize > .xLarge {
                        pill("Try again", fill: .watchBrand) { retry(action) }
                        pill("Close", fill: .watchQuiet, action: close)
                    } else {
                        HStack(spacing: 8) {
                            pill("Close", fill: .watchQuiet, action: close)
                            pill("Try again", fill: .watchBrand) { retry(action) }
                        }
                    }
                } else {
                    pill("Close", fill: .watchQuiet, action: close)
                }
            }
            .padding(.horizontal, 2)
            .padding(.bottom, 10)
            .reportsScroll(to: $scrolled)
        }
        .scrollIndicators(.hidden)
    }

    private func pill(_ title: LocalizedStringKey, fill: Color, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title)
                .font(.caption2.weight(.semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
                .padding(.horizontal, 10)
                .frame(maxWidth: .infinity, minHeight: 44)
                .background(fill, in: Capsule())
        }
        .buttonStyle(SoftPress())
    }
}

private extension View {
    /// Goes on the content of a scroll view: true once that content has moved up from its resting place.
    func reportsScroll(to scrolled: Binding<Bool>) -> some View {
        onGeometryChange(for: Bool.self) { $0.frame(in: .scrollView).minY < -4 } action: { scrolled.wrappedValue = $0 }
    }
}

// MARK: - Parts

private struct QuickLogLabel: View {
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        HStack(spacing: 10) {
            ActionIcon(action: .quickLog)
                .frame(width: 42, height: 42)
                .background(.white.opacity(0.15), in: Circle())
            VStack(alignment: .leading, spacing: 0) {
                Text("Quick Log").font(.caption.weight(.bold))
                Text("on your iPhone").font(.footnote.weight(.medium)).foregroundStyle(.white.opacity(0.82))
            }
            // One line each on the smallest watch; larger text may wrap instead of shrinking.
            .lineLimit(typeSize > .xLarge ? nil : 1)
            .minimumScaleFactor(0.8)
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
        .padding(9)
        .frame(maxWidth: .infinity, minHeight: 60)
        // 30 outside, 9 of padding and a 21 circle inside: the two curves share one centre.
        .background(Color.watchBrand, in: RoundedRectangle(cornerRadius: 30, style: .continuous))
    }
}

private struct CircleLabel: View {
    let action: WatchPhoneAction

    var body: some View {
        VStack(spacing: 4) {
            Circle()
                .fill(Color.watchQuiet)
                .overlay { ActionIcon(action: action) }
                .aspectRatio(1, contentMode: .fit)
                .frame(maxWidth: 56)
            Text(action.shortTitle)
                .font(.footnote.weight(.semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.8)
        }
        .foregroundStyle(.white)
        .frame(maxWidth: .infinity)
    }
}

private struct RowLabel: View {
    let action: WatchPhoneAction

    var body: some View {
        HStack(spacing: 10) {
            ActionIcon(action: action).frame(width: 26)
            Text(action.title)
                .font(.caption.weight(.semibold))
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
            Spacer(minLength: 0)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .frame(maxWidth: .infinity, minHeight: 52)
        .background(Color.watchQuiet, in: RoundedRectangle(cornerRadius: 26, style: .continuous))
    }
}

private struct ActionIcon: View {
    let action: WatchPhoneAction

    var body: some View {
        Group {
            if let symbol = action.symbol {
                Image(systemName: symbol).font(.system(size: 18, weight: .bold, design: .rounded))
            } else {
                NasrinMark().frame(width: 25, height: 25)
            }
        }
        .accessibilityHidden(true)
    }
}

/// A short arc travels while the phone is asked, then closes into a full ring around a tick.
private struct HandoffRing: View {
    let handoff: WatchHandoff
    let compact: Bool
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.isLuminanceReduced) private var isDimmed

    private static let turn: TimeInterval = 1.3
    private var line: CGFloat { compact ? 4.5 : 6 }
    private var travels: Bool { handoff.isSending && !reduceMotion && !isDimmed }
    private var arc: CGFloat {
        switch handoff {
        case .sending: return 0.28
        case .sent: return 1
        case .failed: return 0
        }
    }

    var body: some View {
        TimelineView(.animation(paused: !travels)) { timeline in
            let progress = timeline.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: Self.turn) / Self.turn
            ZStack {
                Circle().stroke(Color.watchQuiet, lineWidth: line)
                Circle()
                    .trim(from: 0, to: arc)
                    .stroke(Color.watchMint, style: StrokeStyle(lineWidth: line, lineCap: .round))
                    .opacity(arc > 0 ? 1 : 0)
                    .rotationEffect(.degrees((travels ? progress * 360 : 0) - 90))
                Image(systemName: handoff.symbol)
                    .font(.system(size: compact ? 18 : 28, weight: .semibold, design: .rounded))
                    .foregroundStyle(.white)
                    .contentTransition(.opacity)
            }
            .padding(line / 2)
            .animation(.easeOut(duration: reduceMotion ? 0 : 0.4), value: handoff)
        }
        .accessibilityHidden(true)
    }
}

/// A soft sink under the finger, with no bounce back.
private struct SoftPress: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View { Pressed(configuration: configuration) }

    private struct Pressed: View {
        let configuration: ButtonStyleConfiguration
        @Environment(\.accessibilityReduceMotion) private var reduceMotion

        var body: some View {
            configuration.label
                .contentShape(Rectangle())
                .scaleEffect(configuration.isPressed && !reduceMotion ? 0.96 : 1)
                .opacity(configuration.isPressed ? 0.8 : 1)
                .animation(.easeOut(duration: 0.18), value: configuration.isPressed)
        }
    }
}

// MARK: - MOVO's own marks, drawn in code

private extension Color {
    static let watchBrand = Color(red: 0.031, green: 0.420, blue: 0.227) // #086b3a, MOVO's green
    static let watchMint = Color(red: 0.133, green: 0.647, blue: 0.396)
    static let watchQuiet = Color(red: 0.094, green: 0.145, blue: 0.118)
    static let watchMuted = Color(red: 0.600, green: 0.671, blue: 0.631)
}

/// The wallet from src/components/MovoLogo.js, on the same 120 × 104 grid.
private struct MovoMark: View {
    private static let light = Color(red: 0.239, green: 0.729, blue: 0.471)
    private static let mid = Color(red: 0.063, green: 0.659, blue: 0.400)
    private static let dark = Color(red: 0.043, green: 0.478, blue: 0.329)

    private static let wallet = Path(roundedRect: CGRect(x: 4, y: 10, width: 112, height: 90), cornerRadius: 22, style: .continuous)
    private static let flapLeft = Path { path in
        path.move(to: CGPoint(x: 4, y: 32))
        path.addQuadCurve(to: CGPoint(x: 26, y: 10), control: CGPoint(x: 4, y: 10))
        path.addLine(to: CGPoint(x: 34, y: 10))
        path.addLine(to: CGPoint(x: 60, y: 46))
        path.addLine(to: CGPoint(x: 60, y: 56))
        path.addLine(to: CGPoint(x: 10, y: 56))
        path.addQuadCurve(to: CGPoint(x: 4, y: 50), control: CGPoint(x: 4, y: 56))
        path.closeSubpath()
    }
    private static let flapRight = Path { path in
        path.move(to: CGPoint(x: 60, y: 46))
        path.addLine(to: CGPoint(x: 86, y: 10))
        path.addLine(to: CGPoint(x: 94, y: 10))
        path.addQuadCurve(to: CGPoint(x: 116, y: 32), control: CGPoint(x: 116, y: 10))
        path.addLine(to: CGPoint(x: 116, y: 50))
        path.addQuadCurve(to: CGPoint(x: 110, y: 56), control: CGPoint(x: 116, y: 56))
        path.addLine(to: CGPoint(x: 60, y: 56))
        path.closeSubpath()
    }
    private static let clasp = Path(roundedRect: CGRect(x: 80, y: 64, width: 40, height: 24), cornerRadius: 12, style: .continuous)
    private static let stud = Path(ellipseIn: CGRect(x: 89, y: 71, width: 10, height: 10))

    var body: some View {
        Canvas { context, size in
            let scale = min(size.width / 120, size.height / 104)
            context.scaleBy(x: scale, y: scale)
            context.fill(Self.wallet, with: .color(Self.dark))
            context.fill(Self.flapLeft, with: .color(Self.light))
            context.fill(Self.flapRight, with: .color(Self.mid))
            context.fill(Self.clasp, with: .color(Self.mid))
            context.fill(Self.stud, with: .color(Self.light))
        }
        .accessibilityHidden(true)
    }
}

/// NasrinAI's dotted sphere from src/components/Icon.js, standing still and with fewer dots so it stays crisp this small.
private struct NasrinMark: View {
    private struct Dot { let x, y, radius, opacity: Double }

    private static let dots: [Dot] = {
        let count = 40
        let golden = Double.pi * (3 - 5.0.squareRoot())
        let (turn, tilt) = (0.6, -0.38)
        return (0..<count).map { index in
            let y = 1 - Double(index) / Double(count - 1) * 2
            let ring = max(0, 1 - y * y).squareRoot()
            let angle = golden * Double(index)
            let (x, z) = (cos(angle) * ring, sin(angle) * ring)
            let across = x * cos(turn) + z * sin(turn)
            let away = z * cos(turn) - x * sin(turn)
            let up = y * cos(tilt) - away * sin(tilt)
            let depth = (y * sin(tilt) + away * cos(tilt) + 1) / 2
            return Dot(x: 12 + across * 9.4, y: 12 + up * 9.4, radius: 0.45 + depth * 1.05, opacity: 0.16 + depth * 0.84)
        }
    }()

    var body: some View {
        Canvas { context, size in
            let scale = min(size.width, size.height) / 24
            context.scaleBy(x: scale, y: scale)
            for dot in Self.dots {
                let box = CGRect(x: dot.x - dot.radius, y: dot.y - dot.radius, width: dot.radius * 2, height: dot.radius * 2)
                context.fill(Path(ellipseIn: box), with: .color(.white.opacity(dot.opacity)))
            }
        }
        .accessibilityHidden(true)
    }
}

// MARK: - Asking the iPhone

/// The only words this watch ever sends. The iPhone keeps the same list and ignores anything else.
enum WatchPhoneAction: String {
    case quickLog, income, bills, ask
    static let more: [WatchPhoneAction] = [.income, .bills, .ask]

    var title: LocalizedStringKey {
        switch self {
        case .quickLog: return "Quick Log on iPhone"
        case .income: return "Add income"
        case .bills: return "Upcoming bills"
        case .ask: return "Ask NasrinAI"
        }
    }

    /// The word under a round button. VoiceOver always reads the full title.
    var shortTitle: LocalizedStringKey {
        switch self {
        case .quickLog: return "Quick Log"
        case .income: return "Income"
        case .bills: return "Bills"
        case .ask: return "Ask"
        }
    }

    /// Nil for NasrinAI, which has its own mark.
    var symbol: String? {
        switch self {
        case .quickLog: return "plus"
        case .income: return "arrow.down"
        case .bills: return "calendar"
        case .ask: return nil
        }
    }
}

/// Where a tapped action is. The watch never claims that anything was logged: only the iPhone can.
enum WatchHandoff: Equatable {
    case sending
    case sent
    case failed(WatchPhoneAction, String)

    var isSending: Bool { self == .sending }

    var message: String {
        switch self {
        case .sending: return "Contacting iPhone…"
        case .sent: return "Open MOVO on your iPhone to finish."
        case .failed(_, let message): return message
        }
    }

    var symbol: String {
        switch self {
        case .sending, .failed: return "iphone"
        case .sent: return "checkmark"
        }
    }
}

final class WatchQuickLogBridge: NSObject, ObservableObject, WCSessionDelegate {
    @Published private(set) var handoff: WatchHandoff?
    private var requestID: UUID?

    override init() {
        super.init()
        if WCSession.isSupported() {
            WCSession.default.delegate = self
            WCSession.default.activate()
        }
    }

    func request(_ action: WatchPhoneAction) {
        guard requestID == nil else { return }
        guard WCSession.isSupported(),
              WCSession.default.activationState == .activated,
              WCSession.default.isReachable else {
            handoff = .failed(action, "Open MOVO on your iPhone to continue.")
            return
        }
        let id = UUID()
        let unanswered = WatchHandoff.failed(action, "Open MOVO manually on your iPhone.")
        requestID = id
        handoff = .sending
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) { [weak self] in
            self?.complete(id, unanswered)
        }
        WCSession.default.sendMessage(["action": action.rawValue], replyHandler: { [weak self] reply in
            DispatchQueue.main.async {
                self?.complete(id, (reply["ok"] as? Bool) == true ? .sent : unanswered)
            }
        }, errorHandler: { [weak self] _ in
            DispatchQueue.main.async {
                self?.complete(id, unanswered)
            }
        })
    }

    /// Back to the actions. An answer that arrives later is ignored.
    func close() {
        requestID = nil
        handoff = nil
    }

    func closeFinished() {
        if requestID == nil { handoff = nil }
    }

    private func complete(_ id: UUID, _ result: WatchHandoff) {
        guard requestID == id else { return }
        requestID = nil
        handoff = result
    }

    func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        // The watch has no access to the phone's sign-in state.
    }
}
