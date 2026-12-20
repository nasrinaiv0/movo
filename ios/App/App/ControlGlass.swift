import Capacitor
import UIKit
import WebKit

/// Shared by Wallet and native header actions. The tab bar already has one material.
func movoButtonStyle(prominent: Bool, glass: Bool) -> UIButton.Configuration {
    if glass && !UIAccessibility.isReduceTransparencyEnabled {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            return prominent ? .prominentGlass() : .glass()
        }
        #endif
        var material: UIButton.Configuration = prominent ? .filled() : .plain()
        material.background.visualEffect = UIBlurEffect(style: .systemThinMaterial)
        return material
    }
    return prominent ? .filled() : .plain()
}

/// A passive UIKit surface above the web view, below native navigation.
/// The underlying HTML controls remain the only tap and accessibility targets.
final class ControlGlass: UIView {
    private var surfaces: [UIView] = []

    init(webView: WKWebView) {
        super.init(frame: webView.bounds)
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        isUserInteractionEnabled = false
        accessibilityElementsHidden = true
        backgroundColor = .clear
        clipsToBounds = true
        webView.addSubview(self)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func clear() {
        surfaces.forEach { $0.removeFromSuperview() }
        surfaces.removeAll()
    }

    func apply(_ items: [JSObject], dark: Bool) -> Bool {
        guard window != nil, !UIAccessibility.isReduceTransparencyEnabled,
              !items.isEmpty, items.count <= 64 else { clear(); return false }
        overrideUserInterfaceStyle = dark ? .dark : .light
        for (index, item) in items.enumerated() {
            guard let kind = item["kind"] as? String,
                  let x = item["x"] as? Double, let y = item["y"] as? Double,
                  let width = item["width"] as? Double, let height = item["height"] as? Double,
                  let radius = item["radius"] as? Double,
                  [x, y, width, height, radius].allSatisfy({ $0.isFinite }),
                  width >= 8, height >= 6, radius >= 0 else { clear(); return false }
            let frame = CGRect(x: x, y: y, width: width, height: height)
            guard bounds.insetBy(dx: -1, dy: -1).contains(frame) else { clear(); return false }
            let pressed = item["pressed"] as? Bool == true
            if kind == "filter" {
                guard let title = item["title"] as? String, !title.isEmpty, title.count <= 80,
                      let font = item["font"] as? Double, font.isFinite else { clear(); return false }
                let button = surface(at: index) { UIButton(type: .system) }
                button.frame = frame
                let selected = item["selected"] as? Bool == true
                let size = CGFloat(min(40, max(10, font)))
                var style = movoButtonStyle(prominent: selected, glass: true)
                style.cornerStyle = .capsule
                style.contentInsets = NSDirectionalEdgeInsets(top: 0, leading: 2, bottom: 0, trailing: 2)
                style.title = title
                style.baseForegroundColor = selected ? .systemBackground : .label
                if selected { style.baseBackgroundColor = .label }
                style.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { incoming in
                    var attributes = incoming
                    attributes.font = .systemFont(ofSize: size, weight: selected ? .bold : .semibold)
                    return attributes
                }
                button.configuration = style
                button.titleLabel?.numberOfLines = 1
                button.titleLabel?.adjustsFontSizeToFitWidth = true
                button.titleLabel?.minimumScaleFactor = 0.8
                button.isHighlighted = pressed
            } else {
                guard ["button", "field", "switch", "placeholder", "dialog"].contains(kind) else {
                    clear(); return false
                }
                let material = surface(at: index) { ControlMaterial() }
                material.apply(frame: frame, radius: CGFloat(radius), kind: kind, pressed: pressed)
            }
        }
        while surfaces.count > items.count { surfaces.removeLast().removeFromSuperview() }
        return true
    }

    private func surface<T: UIView>(at index: Int, make: () -> T) -> T {
        if index < surfaces.count, let existing = surfaces[index] as? T { return existing }
        let view = make()
        if index < surfaces.count {
            surfaces[index].removeFromSuperview()
            surfaces[index] = view
        } else {
            surfaces.append(view)
        }
        insertSubview(view, at: index)
        return view
    }
}

/// Keep WebKit's live text, cursor, selection, icons and switch state sharp.
/// Apply the system effect directly to the outside of controls with an open
/// centre. Loading placeholders have no foreground content and take full glass.
private final class ControlMaterial: UIVisualEffectView {
    private var shape: String?
    private let rim = CAShapeLayer()

    init() {
        super.init(effect: Self.material())
        clipsToBounds = true
        layer.cornerCurve = .continuous
        rim.fillColor = nil
        rim.strokeColor = UIColor.black.cgColor
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    private static func material() -> UIVisualEffect {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            let glass = UIGlassEffect(style: .clear)
            glass.isInteractive = true
            return glass
        }
        #endif
        return UIBlurEffect(style: .systemThinMaterial)
    }

    func apply(frame rect: CGRect, radius: CGFloat, kind: String, pressed: Bool) {
        let corner = min(radius, min(rect.width, rect.height) / 2)
        let rebuild = rect.size != bounds.size || layer.cornerRadius != corner || shape != kind
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        defer { CATransaction.commit() }
        frame = rect
        contentView.backgroundColor = pressed ? UIColor.label.withAlphaComponent(0.12) : .clear
        guard rebuild else { return }
        shape = kind
        layer.cornerRadius = corner
        if kind == "placeholder" { layer.mask = nil; return }

        // UIKit's image mask can leave the glass backdrop covering the title.
        // Clip the composited effect at the layer, as in the dock's fading blur.
        // The stroked path has no fill anywhere over live WebKit content.
        let edge = min(kind == "switch" ? 1.5 : 2.5, min(rect.width, rect.height) * 0.12)
        let inset = edge / 2
        rim.frame = bounds
        rim.lineWidth = edge
        rim.path = UIBezierPath(roundedRect: bounds.insetBy(dx: inset, dy: inset),
                                cornerRadius: max(0, corner - inset)).cgPath
        layer.mask = rim
    }
}
