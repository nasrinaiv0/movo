import UIKit
import WebKit

/// Apple's own Liquid Glass behind MOVO's web sheets (owner, 2026-12-13; web side: src/lib/nativeSheetGlass.js).
///
/// UIGlassEffect can only blur native layers, and a sheet's page lives inside the web view. When a sheet opens, the
/// web app keeps it invisible for a frame or two while `capture` snapshots the page at screen resolution. Once the
/// sheet has slid in, `show` places that snapshot, the dim layer and a glass panel the size of the sheet under the web
/// view's scroll view and makes the web view transparent, and the page then draws only the sheet's content on top.
/// Modal sheets have a stationary backdrop. The guide and search supply their own opaque backgrounds instead of a snapshot.
final class SheetGlass {
    private weak var webView: WKWebView?
    private var captures: [String: UIImage] = [:]
    private var pending: [String: UUID] = [:]
    private var displayedID: String?
    private var order: [String] = []
    private var backdrop: UIView?
    private var glass: UIVisualEffectView?
    private var saved: (opaque: Bool, background: UIColor?, scroll: UIColor?)?

    /// Snapshots are full-screen bitmaps; a handful of stacked sheets is the most MOVO ever opens.
    private static let maxCaptures = 4

    init(webView: WKWebView) { self.webView = webView }

    func capture(id: String, completion: @escaping (Bool) -> Void) {
        guard let web = webView, web.window != nil, !web.bounds.isEmpty,
              !UIAccessibility.isReduceTransparencyEnabled, pending.count < Self.maxCaptures else { completion(false); return }
        let token = UUID()
        pending[id] = token
        let config = WKSnapshotConfiguration()
        config.rect = web.bounds
        // Wait for the frame in which the new sheet is still invisible.
        config.afterScreenUpdates = true
        web.takeSnapshot(with: config) { [weak self] image, _ in
            guard let self = self, self.pending[id] == token else { completion(false); return }
            self.pending.removeValue(forKey: id)
            guard let image = image, !UIAccessibility.isReduceTransparencyEnabled else { completion(false); return }
            self.order.removeAll { $0 == id }
            while self.order.count >= Self.maxCaptures { self.captures.removeValue(forKey: self.order.removeFirst()) }
            self.order.append(id)
            self.captures[id] = image
            completion(true)
        }
    }

    func release(id: String) {
        pending.removeValue(forKey: id)
        hide(id: id)
        captures.removeValue(forKey: id)
        order.removeAll { $0 == id }
    }

    func discardAll() {
        pending.removeAll()
        captures.removeAll()
        order.removeAll()
        hide()
    }

    /// Returns false (and changes nothing) when the glass cannot be shown.
    func show(id: String, frame: CGRect, radius: CGFloat, bottomRadius: CGFloat,
              tint: UIColor, dim: UIColor, dark: Bool) -> Bool {
        guard let web = webView, let image = captures[id], !frame.isEmpty,
              !UIAccessibility.isReduceTransparencyEnabled,
              image.size.width.rounded() == web.bounds.width.rounded() else { return false }
        let container = UIView(frame: web.bounds)
        // The material follows MOVO's own light or dark theme, not the iPhone's.
        container.overrideUserInterfaceStyle = dark ? .dark : .light
        let page = UIImageView(image: image)
        page.frame = container.bounds
        page.contentMode = .scaleToFill
        page.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.addSubview(page)

        let dimView = UIView(frame: container.bounds)
        dimView.backgroundColor = dim
        dimView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.addSubview(dimView)

        install(id: id, in: web, container: container, frame: frame, radius: radius,
                bottomRadius: bottomRadius, tint: tint, dark: dark)
        return true
    }

    /// Keep the movie and every playback control in the live web view. A soft
    /// wash of the current accent gives the system material colour to sample.
    /// Never capture a video frame or expose the financial screen underneath.
    func showGuide(id: String, frame: CGRect, radius: CGFloat, base: UIColor, accent: UIColor, dark: Bool) -> Bool {
        guard let web = webView, web.window != nil, !web.bounds.isEmpty, web.bounds.intersects(frame),
              frame.width <= web.bounds.width + 1, frame.height <= web.bounds.height * 2,
              displayedID == nil || displayedID == id, !UIAccessibility.isReduceTransparencyEnabled else { return false }
        let container = UIView(frame: web.bounds)
        container.overrideUserInterfaceStyle = dark ? .dark : .light
        container.backgroundColor = base
        let glow = CAGradientLayer()
        glow.type = .radial
        glow.frame = container.bounds
        glow.startPoint = CGPoint(x: (frame.minX + frame.width * 0.18) / web.bounds.width,
                                  y: frame.maxY / web.bounds.height)
        glow.endPoint = CGPoint(x: glow.startPoint.x + 0.84, y: glow.startPoint.y + 0.38)
        glow.colors = [accent.withAlphaComponent(dark ? 0.27 : 0.16).cgColor, accent.withAlphaComponent(0).cgColor]
        container.layer.addSublayer(glow)
        // Give the search lens a contrasting curved edge to refract without
        // ever sampling transactions, keyboard contents or a web snapshot.
        let search = id.hasPrefix("guide-search-") && !UIAccessibility.isDarkerSystemColorsEnabled
        if search {
            let band = CAShapeLayer()
            let path = UIBezierPath()
            path.move(to: CGPoint(x: frame.minX - frame.height, y: frame.maxY))
            path.addCurve(to: CGPoint(x: frame.maxX + frame.height, y: frame.minY - frame.height),
                          controlPoint1: CGPoint(x: frame.midX, y: frame.maxY + frame.height * 0.5),
                          controlPoint2: CGPoint(x: frame.midX, y: frame.minY - frame.height * 0.8))
            band.path = path.cgPath
            band.fillColor = nil
            band.strokeColor = accent.withAlphaComponent(dark ? 0.18 : 0.10).cgColor
            band.lineWidth = frame.height * 0.6
            container.layer.addSublayer(band)
        }
        let tint = UIColor(white: dark ? 0.11 : 1, alpha: UIAccessibility.isDarkerSystemColorsEnabled ? 0.72 : 0.28)
        install(id: id, in: web, container: container, frame: frame, radius: radius,
                bottomRadius: radius, tint: tint, dark: dark, search: search)
        return true
    }

    private func install(id: String, in web: WKWebView, container: UIView, frame: CGRect, radius: CGFloat,
                         bottomRadius: CGFloat, tint: UIColor, dark: Bool, search: Bool = false) {
        hide()
        container.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        container.isUserInteractionEnabled = false
        container.accessibilityElementsHidden = true
        let panel = UIVisualEffectView(effect: Self.effect(tint: tint, dark: dark, search: search))
        panel.frame = frame
        panel.layer.cornerRadius = radius
        panel.layer.cornerCurve = .continuous
        if bottomRadius < 0.5 { panel.layer.maskedCorners = [.layerMinXMinYCorner, .layerMaxXMinYCorner] }
        panel.clipsToBounds = true
        if !Self.isSystemGlass(panel.effect) {
            // Before Liquid Glass: the system material plus the sheet's own colour, for the same contrast.
            let wash = UIView(frame: panel.bounds)
            wash.backgroundColor = tint
            wash.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            panel.contentView.addSubview(wash)
        }
        container.addSubview(panel)

        saved = (web.isOpaque, web.backgroundColor, web.scrollView.backgroundColor)
        web.isOpaque = false
        web.backgroundColor = .clear
        web.scrollView.backgroundColor = .clear
        Self.setUnderPage(web, .clear)
        web.insertSubview(container, belowSubview: web.scrollView)
        backdrop = container
        glass = panel
        displayedID = id
    }

    func update(id: String?, frame: CGRect) {
        guard id == nil || id == displayedID, let panel = glass, !frame.isEmpty else { return }
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        panel.frame = frame
        CATransaction.commit()
    }

    func hide(id: String? = nil) {
        guard id == nil || id == displayedID else { return }
        displayedID = nil
        backdrop?.removeFromSuperview()
        backdrop = nil
        glass = nil
        guard let web = webView, let saved = saved else { return }
        web.isOpaque = saved.opaque
        web.backgroundColor = saved.background
        web.scrollView.backgroundColor = saved.scroll
        // nil returns to WebKit's automatic colour. Restoring the colour read earlier would pin it across theme changes.
        Self.setUnderPage(web, nil)
        self.saved = nil
    }

    private static func effect(tint: UIColor, dark: Bool, search: Bool) -> UIVisualEffect {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            let glass = UIGlassEffect(style: search ? .clear : .regular)
            glass.tintColor = tint
            glass.isInteractive = false
            return glass
        }
        #endif
        return UIBlurEffect(style: dark ? .systemThickMaterialDark : .systemThickMaterialLight)
    }

    private static func isSystemGlass(_ effect: UIVisualEffect?) -> Bool {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { return effect is UIGlassEffect }
        #endif
        return false
    }

    private static func setUnderPage(_ web: WKWebView, _ color: UIColor?) {
        if #available(iOS 15.0, *) { web.underPageBackgroundColor = color }
    }
}

/// `#rrggbb` plus an alpha from the web app; nil for anything else.
func sheetGlassColor(_ hex: String?, alpha: Double) -> UIColor? {
    guard var text = hex?.trimmingCharacters(in: .whitespaces), text.hasPrefix("#") else { return nil }
    text.removeFirst()
    guard text.count == 6, let value = UInt32(text, radix: 16) else { return nil }
    return UIColor(red: CGFloat((value >> 16) & 0xff) / 255, green: CGFloat((value >> 8) & 0xff) / 255,
                   blue: CGFloat(value & 0xff) / 255, alpha: CGFloat(min(1, max(0, alpha))))
}
