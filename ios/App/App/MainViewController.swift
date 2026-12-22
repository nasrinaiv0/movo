import UIKit
import Capacitor
import WebKit

// UIKit tracks the regions queried here and invalidates constraints on a pose
// change, including when the window size itself stays the same.
private final class MovoWebView: WKWebView {
    var onDivisionChange: ((CGSize, [CGRect]) -> Void)?

    override func updateConstraints() {
        #if compiler(>=6.4) && MOVO_DUO
        if #available(iOS 27.1, *) {
            let divisions = reservedRegions(kind: .division).filter { $0.isActive }.map { $0.frame }
            onDivisionChange?(bounds.size, divisions)
        }
        #endif
        super.updateConstraints()
    }
}

/// The app's root view controller: Capacitor's web view plus MOVO's own native plugin (Face ID, glass chrome).
class MainViewController: CAPBridgeViewController {
    private let movoNative = MovoNativePlugin()

    override func webView(with frame: CGRect, configuration: WKWebViewConfiguration) -> WKWebView {
        let web = MovoWebView(frame: frame, configuration: configuration)
        web.scrollView.showsHorizontalScrollIndicator = false
        web.scrollView.showsVerticalScrollIndicator = false
        web.onDivisionChange = { [weak self] size, divisions in
            self?.movoNative.updateDivisions(size: size, frames: divisions)
            #if DEBUG && targetEnvironment(simulator)
            self?.poseDivisions = divisions
            #endif
        }
        return web
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(movoNative)
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        movoNative.updateVerticalBars(MOVOPrefersVerticalBars(traitCollection))
        #if DEBUG && targetEnvironment(simulator)
        recordPose()
        #endif
    }

    #if DEBUG && targetEnvironment(simulator)
    private var poseDivisions: [CGRect] = []
    private var poseGuides: [UILayoutGuide] = []
    private var poseLines: [String] = []

    /// Debug simulator builds only: note where UIKit puts bars in each pose, because Apple does not document the
    /// iPhone Duo's geometry. The file holds sizes and edges, never anything a person entered.
    private func recordPose() {
        #if compiler(>=6.4) && MOVO_DUO
        guard #available(iOS 27.1, *) else { return }
        if poseGuides.isEmpty {
            let edges: [UIRectEdge] = [.left, .right]
            poseGuides = edges.map { view.layoutGuide(for: .bar(onEdge: $0, extent: 64)) }
        }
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
                "left \(text(self.poseGuides[0].layoutFrame))", "right \(text(self.poseGuides[1].layoutFrame))",
                "folds [\(self.poseDivisions.map(text).joined(separator: " "))]"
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
