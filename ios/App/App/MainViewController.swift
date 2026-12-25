import UIKit
import Capacitor
import WebKit

// UIKit tracks the regions queried here and invalidates constraints on a pose
// change, including when the window size itself stays the same.
private final class MovoWebView: WKWebView {
    var onDivisionChange: ((CGSize, [CGRect]) -> Void)?
    var startURL: URL?
    private var reopened = 0

    /// Capacitor reloads when the page's process ends. Before a first page has opened, WebKit has nothing to reload and
    /// leaves the app blank for good, so ask for the first page again. Three tries: a page that cannot run must not loop.
    override func reload() -> WKNavigation? {
        guard backForwardList.currentItem == nil, let startURL else {
            reopened = 0
            return super.reload()
        }
        guard reopened < 3 else { return nil }
        reopened += 1
        NSLog("MOVO opens its first page again, try %ld", reopened)
        return load(URLRequest(url: startURL))
    }

    override func updateConstraints() {
        #if compiler(>=6.4) && MOVO_DUO
        if #available(iOS 27.1, *) {
            let divisions = reservedRegions(kind: .division).filter { $0.isActive }.map { $0.frame }
            onDivisionChange?(bounds.size, divisions)
        }
        #endif
        super.updateConstraints()
    }

    #if DEBUG && targetEnvironment(simulator)
    private var pageWatches: [NSKeyValueObservation] = []
    private var pageNotes: [String] = []
    private let pageStart = Date()

    /// Debug simulator builds only: note how far each page gets, because a page that stays white leaves no other trace.
    /// Process 0: WebKit has not started one. Loading with no page open for long: it hangs. A new number: it ended.
    /// The file holds these states only, never an address or anything on a page.
    func recordPages() {
        notePage()
        pageWatches = [
            observe(\.isLoading) { web, _ in DispatchQueue.main.async { web.notePage() } },
            observe(\.estimatedProgress) { web, _ in DispatchQueue.main.async { web.notePage() } }
        ]
    }

    private func notePage() {
        let name = "_webProcessIdentifier"
        let process = responds(to: NSSelectorFromString(name)) ? value(forKey: name) as? Int : nil
        let state = "process \(process.map(String.init) ?? "unknown"), \(isLoading ? "loading" : "idle") "
            + "\(Int(estimatedProgress * 10) * 10)%, \(backForwardList.currentItem == nil ? "no page" : "page") open"
        guard pageNotes.last != state, pageNotes.count < 30,
              let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
        let start = pageNotes.isEmpty ? "launch \(ISO8601DateFormatter().string(from: pageStart))\n" : ""
        pageNotes.append(state)
        let file = folder.appendingPathComponent("movo-pages.log")
        let earlier = (try? String(contentsOf: file, encoding: .utf8)) ?? ""
        let line = String(format: "%.1fs ", Date().timeIntervalSince(pageStart)) + state + "\n"
        try? (earlier + start + line).write(to: file, atomically: true, encoding: .utf8)
    }
    #endif
}

/// The app's root view controller: Capacitor's web view plus MOVO's own native plugin (Face ID, glass chrome).
class MainViewController: CAPBridgeViewController {
    private let movoNative = MovoNativePlugin()

    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        let web = MovoWebView(frame: frame, configuration: configuration)
        web.scrollView.showsHorizontalScrollIndicator = false
        web.scrollView.showsVerticalScrollIndicator = false
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            // The loading screen fills the display, so UIKit must not soften its edges: over a dark holiday screen that
            // drew a pale strip behind the clock. GlassChrome turns each edge on together with its bar.
            web.scrollView.topEdgeEffect.isHidden = true
            web.scrollView.bottomEdgeEffect.isHidden = true
        }
        #endif
        web.onDivisionChange = { [weak self] size, divisions in
            self?.movoNative.updateDivisions(size: size, frames: divisions)
            #if DEBUG && targetEnvironment(simulator)
            self?.poseDivisions = divisions
            #endif
        }
        #if DEBUG && targetEnvironment(simulator)
        web.recordPages()
        #endif
        return web
    }

    override func capacitorDidLoad() {
        (webView as? MovoWebView)?.startURL = bridge?.config.appStartServerURL
        bridge?.registerPluginInstance(movoNative)
        #if MOVO_WIDGET_HOST
        if #available(iOS 17.0, *) { bridge?.registerPluginInstance(MovoWidgetsPlugin()) }
        #endif
    }

    #if DEBUG && targetEnvironment(simulator)
    /// Debug simulator builds only: MOVOAcceptance.testWhiteFirstPageOpensAgain asks for the page's process to end
    /// before its first page opens. A renamed WebKit call stops the test instead of letting it pass without ending it.
    override func viewDidLoad() {
        super.viewDidLoad()
        guard ProcessInfo.processInfo.arguments.contains("-MovoEndFirstPage"), let webView else { return }
        let end = NSSelectorFromString("_killWebContentProcessAndResetState")
        precondition(webView.responds(to: end) && webView.backForwardList.currentItem == nil)
        webView.perform(end)
    }
    #endif

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        movoNative.updateVerticalBars(MOVOPrefersVerticalBars(traitCollection))
        updateWindowBars()
        #if DEBUG && targetEnvironment(simulator)
        recordPose()
        #endif
    }

    private var barGuides: [UILayoutGuide] = []

    /// iPhone Duo only: tell MOVO's bars and page where UIKit wants bars in this pose. An open Duo held upright has no
    /// side for them, so they go along the bottom; phone idiom with regular width and height describes that pose
    /// without naming a device.
    private func updateWindowBars() {
        #if compiler(>=6.4) && MOVO_DUO
        guard #available(iOS 27.1, *) else { return }
        // Read during layout: UIKit then lays out again when the bar changes side without a new window size.
        let traits = traitCollection
        let edge = traits.verticalBarEdge
        guard traits.userInterfaceIdiom == .phone else { return }
        if barGuides.isEmpty {
            let edges: [UIRectEdge] = [.left, .right]
            barGuides = edges.map { view.layoutGuide(for: .bar(onEdge: $0, extent: 64)) }
        }
        guard edge != .unspecified else {
            let open = traits.horizontalSizeClass == .regular && traits.verticalSizeClass == .regular
            movoNative.updateWindowBars(open ? MovoNativePlugin.WindowBars(placement: "bottom") : nil)
            return
        }
        // Leading and trailing follow the system's direction, not MOVO's own language.
        let left = (edge == .leading) != (traits.layoutDirection == .rightToLeft)
        // The guides settle after this layout pass.
        DispatchQueue.main.async { [weak self] in
            guard let self else { return }
            let width = self.view.bounds.width, safe = self.view.safeAreaInsets
            var region = self.barGuides[left ? 0 : 1].layoutFrame
            if region.width < 44 || region.minX < 0 || region.maxX > width {
                // No usable region yet: keep the usual 64 pt bar beside the safe area.
                region = CGRect(x: left ? safe.left + 6 : width - safe.right - 70, y: 0, width: 64, height: self.view.bounds.height)
            }
            self.movoNative.updateWindowBars(MovoNativePlugin.WindowBars(
                placement: left ? "left" : "right", region: region,
                inset: (left ? region.maxX : width - region.minX) + 8))
        }
        #endif
    }

    #if DEBUG && targetEnvironment(simulator)
    private var poseDivisions: [CGRect] = []
    private var poseLines: [String] = []

    /// Debug simulator builds only: note where UIKit puts bars in each pose, because Apple does not document the
    /// iPhone Duo's geometry. The file holds sizes and edges, never anything a person entered.
    private func recordPose() {
        #if compiler(>=6.4) && MOVO_DUO
        guard #available(iOS 27.1, *) else { return }
        // The guides settle after this layout pass.
        DispatchQueue.main.async { [weak self] in
            guard let self, let window = self.view.window else { return }
            func text(_ rect: CGRect) -> String {
                "\(Int(rect.minX)),\(Int(rect.minY)),\(Int(rect.width))x\(Int(rect.height))"
            }
            let traits = window.traitCollection
            let edge: String
            switch traits.verticalBarEdge {
            case .leading: edge = "leading"
            case .trailing: edge = "trailing"
            default: edge = "none"
            }
            let safe = self.view.safeAreaInsets
            let line = [
                "window \(text(window.bounds))", "idiom \(traits.userInterfaceIdiom.rawValue)",
                "size \(traits.horizontalSizeClass.rawValue)/\(traits.verticalSizeClass.rawValue)", "edge \(edge)",
                "rtl \(window.effectiveUserInterfaceLayoutDirection == .rightToLeft)",
                "safe t\(Int(safe.top)) l\(Int(safe.left)) b\(Int(safe.bottom)) r\(Int(safe.right))",
                "guides [\(self.barGuides.map { text($0.layoutFrame) }.joined(separator: " "))]",
                "bars \(self.movoNative.windowBars.map { "\($0.placement) \(Int($0.inset))" } ?? "none")",
                "folds [\(self.poseDivisions.map(text).joined(separator: " "))]",
                "side [\(self.movoNative.sideFrames.map(text).joined(separator: " "))]"
            ].joined(separator: " | ")
            guard self.poseLines.last != line, self.poseLines.count < 200,
                  let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
            self.poseLines.append(line)
            let file = folder.appendingPathComponent("movo-pose.log")
            let earlier = (try? String(contentsOf: file, encoding: .utf8)) ?? ""
            try? (earlier + line + "\n").write(to: file, atomically: true, encoding: .utf8)
        }
        #endif
    }
    #endif
}
