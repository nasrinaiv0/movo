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
        }
        return web
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(movoNative)
        #if MOVO_WIDGET_HOST
        if #available(iOS 17.0, *) { bridge?.registerPluginInstance(MovoWidgetsPlugin()) }
        #endif
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        movoNative.updateVerticalBars(MOVOPrefersVerticalBars(traitCollection))
    }
}
