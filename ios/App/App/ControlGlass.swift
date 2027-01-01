import Capacitor
import UIKit
import WebKit

/// Passive UIKit faces for MOVO buttons, switches, appearance sliders and segmented choices.
/// WebKit remains the sole tap, focus, form and VoiceOver target.
final class ControlGlass: UIView {
    private var buttons: [GlassButton] = []

    init(webView: WKWebView) {
        super.init(frame: webView.bounds)
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        isUserInteractionEnabled = false
        accessibilityElementsHidden = true
        backgroundColor = .clear
        clipsToBounds = true
        // Capacitor also hosts the header, dock and side rail in this WKWebView.
        // Scrolling controls belong immediately above the page, even when the
        // bars were installed first. An unattached host keeps WebKit's own UI.
        guard webView.scrollView.superview === webView else { return }
        webView.insertSubview(self, aboveSubview: webView.scrollView)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func clear() {
        buttons.forEach { $0.removeFromSuperview() }
        buttons.removeAll()
    }

    func apply(_ items: [JSObject], dark: Bool, rtl: Bool) -> Bool {
        let systemOnly = items.allSatisfy { ["switch", "slider"].contains($0["kind"] as? String ?? "") }
        guard window != nil, systemOnly || !UIAccessibility.isReduceTransparencyEnabled,
              (1...20).contains(items.count) else { clear(); return false }
        overrideUserInterfaceStyle = dark ? .dark : .light
        for (index, item) in items.enumerated() {
            guard let x = item["x"] as? Double, let y = item["y"] as? Double,
                  let width = item["width"] as? Double, let height = item["height"] as? Double,
                  [x, y, width, height].allSatisfy({ $0.isFinite }),
                  width >= 8, height >= 6 else { clear(); return false }
            let frame = CGRect(x: x, y: y, width: width, height: height)
            guard bounds.insetBy(dx: -1, dy: -1).contains(frame) else { clear(); return false }
            if index == buttons.count {
                let button = GlassButton(frame: frame)
                addSubview(button)
                buttons.append(button)
            }
            buttons[index].frame = frame
            guard buttons[index].configure(item, dark: dark, rtl: rtl) else { clear(); return false }
        }
        while buttons.count > items.count { buttons.removeLast().removeFromSuperview() }
        return true
    }
}

/// Keep the label and mark above the native material. A backdrop over a WebKit
/// label can blur it even when the effect view has a transparent centre mask.
private final class GlassButton: UIView {
    private let button = UIButton(type: .system)
    private let label = UILabel()
    private let glyph = UIImageView()
    private var control: UIControl?
    private var lastAppearance: (item: NSDictionary, dark: Bool, rtl: Bool)?

    override init(frame: CGRect) {
        super.init(frame: frame)
        button.isUserInteractionEnabled = false
        addSubview(button)
        label.textAlignment = .center
        label.adjustsFontSizeToFitWidth = true
        label.minimumScaleFactor = 0.85
        addSubview(label)
        glyph.contentMode = .scaleAspectFit
        glyph.isHidden = true
        addSubview(glyph)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    private func decode(_ item: JSObject) -> UIImage? {
        guard let png = item["icon"] as? String, png.count <= 32768, let data = Data(base64Encoded: png) else { return nil }
        return UIImage(data: data, scale: 3)
    }

    /// NasrinAI: a suggestion row (text, then its arrow), a shortcut (icon, then text) or a round composer button.
    private func configureChat(_ kind: String, item: JSObject, title: String, size: CGFloat, dark: Bool, rtl: Bool) -> Bool {
        guard let image = decode(item) else { return false }
        let send = kind == "send"
        let round = send || kind == "circle"
        let selected = item["selected"] as? Bool == true
        let pressed = item["pressed"] as? Bool == true
        let enabled = item["enabled"] as? Bool != false
        var ink: UIColor = dark ? .white : .black
        // Icons keep MOVO's readable accent, as on the web and in the header.
        var mark = UIColor(hex: item["glyph"] as? String) ?? ink
        var fill: UIColor?
        if send {
            guard let accent = UIColor(hex: item["fill"] as? String),
                  let foreground = UIColor(hex: item["ink"] as? String) else { return false }
            fill = accent
            ink = foreground
        } else if selected {
            fill = .systemRed
            ink = .white
        }
        if fill != nil { mark = ink }
        // Attach and the resting microphone are bare icons: the owner does not want a rimmed lens around each one.
        var style = kind == "circle" && fill == nil ? UIButton.Configuration.plain() : buttonStyle(prominent: fill != nil)
        if kind == "suggestion" {
            style.cornerStyle = .fixed
            style.background.cornerRadius = 15
        } else {
            style.cornerStyle = .capsule
        }
        style.contentInsets = .zero
        if let fill = fill { style.baseBackgroundColor = fill }
        button.frame = bounds
        button.tintColor = fill
        button.configuration = style
        button.isHighlighted = pressed
        button.isEnabled = enabled
        let strength: CGFloat = !enabled ? 0.45 : pressed ? 0.74 : 1

        glyph.isHidden = false
        glyph.image = image.withTintColor(mark, renderingMode: .alwaysOriginal)
        glyph.alpha = strength
        label.isHidden = round
        label.alpha = strength
        if round {
            let side = min(18, bounds.width * 0.55)
            glyph.frame = CGRect(x: bounds.midX - side / 2, y: bounds.midY - side / 2, width: side, height: side)
            return true
        }
        let font = UIFont.systemFont(ofSize: size, weight: kind == "shortcut" ? .semibold : .medium)
        label.attributedText = NSAttributedString(string: title, attributes: [.font: font, .foregroundColor: ink])
        label.textAlignment = rtl ? .right : .left
        let side: CGFloat = kind == "shortcut" ? 14 : 15
        let gap: CGFloat = kind == "shortcut" ? 5 : 10
        let inset: CGFloat = kind == "shortcut" ? 11 : 14
        let content = bounds.insetBy(dx: inset, dy: 0)
        // The icon leads a shortcut and trails a suggestion. Right-to-left mirrors both.
        let iconAtLeft = (kind == "shortcut") != rtl
        let iconX = iconAtLeft ? content.minX : content.maxX - side
        glyph.frame = CGRect(x: iconX, y: bounds.midY - side / 2, width: side, height: side)
        label.frame = CGRect(x: iconAtLeft ? content.minX + side + gap : content.minX, y: 0,
                             width: content.width - side - gap, height: bounds.height)
        let natural = label.intrinsicContentSize
        return natural.height <= bounds.height && natural.width * label.minimumScaleFactor <= label.bounds.width
    }

    private func buttonStyle(prominent: Bool) -> UIButton.Configuration {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            return prominent ? .prominentGlass() : .glass()
        }
        #endif
        var style: UIButton.Configuration = prominent ? .filled() : .plain()
        style.background.visualEffect = UIBlurEffect(style: .systemThinMaterial)
        return style
    }

    // Reuse the live UIKit controls through a drag or selection. All changes still
    // come from the controlled value after WebKit's permission and plan checks.
    private func use<T: UIControl>(_ make: @autoclosure () -> T) -> T {
        if let existing = control as? T { return existing }
        control?.removeFromSuperview()
        let next = make()
        control = next
        addSubview(next)
        return next
    }

    private func configureSystem(_ kind: String, item: JSObject, rtl: Bool) -> Bool {
        button.isHidden = true
        label.isHidden = true
        glyph.isHidden = true
        let enabled = item["disabled"] as? Bool != true
        let pressed = item["pressed"] as? Bool == true
        let direction: UISemanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        switch kind {
        case "switch":
            guard let selected = item["selected"] as? Bool else { return false }
            let animate = control is UISwitch && !UIAccessibility.isReduceMotionEnabled
            let toggle = use(UISwitch(frame: .zero))
            toggle.semanticContentAttribute = direction
            toggle.isEnabled = enabled
            toggle.isHighlighted = pressed
            toggle.sizeToFit()
            toggle.center = CGPoint(x: bounds.midX, y: bounds.midY)
            if toggle.isOn != selected { toggle.setOn(selected, animated: animate) }
        case "slider":
            guard let fraction = item["fraction"] as? Double, (0...1).contains(fraction) else { return false }
            let slider = use(UISlider(frame: .zero))
            slider.semanticContentAttribute = direction
            slider.isEnabled = enabled
            slider.isHighlighted = pressed
            slider.frame = bounds
            slider.minimumTrackTintColor = UIColor(hex: item["fill"] as? String) ?? .systemGreen
            slider.setValue(Float(fraction), animated: false)
        case "segments":
            guard let titles = item["titles"] as? [String], (2...5).contains(titles.count),
                  titles.allSatisfy({ !$0.isEmpty && $0.count <= 80 }),
                  let widths = item["widths"] as? [Double], widths.count == titles.count,
                  widths.allSatisfy({ $0.isFinite && $0 >= 8 && $0 <= Double(bounds.width) }),
                  let locks = item["locks"] as? [Bool], locks.count == titles.count,
                  let index = item["index"] as? Int, titles.indices.contains(index),
                  let size = item["font"] as? Double, (9...40).contains(size) else { return false }
            let segments = use(UISegmentedControl(items: []))
            segments.semanticContentAttribute = direction
            segments.frame = bounds
            let total = widths.reduce(0, +)
            let font = UIFont.systemFont(ofSize: size, weight: UIAccessibility.isBoldTextEnabled ? .semibold : .medium)
            segments.setTitleTextAttributes([.font: font], for: .normal)
            if segments.numberOfSegments != titles.count {
                segments.removeAllSegments()
                for (i, title) in titles.enumerated() { segments.insertSegment(withTitle: title, at: i, animated: false) }
            }
            for (i, title) in titles.enumerated() {
                segments.setWidth(bounds.width * CGFloat(widths[i] / total), forSegmentAt: i)
                if locks[i] {
                    guard let image = lockedTitle(title, font: font, rtl: rtl) else { return false }
                    segments.setImage(image, forSegmentAt: i)
                } else if segments.titleForSegment(at: i) != title {
                    segments.setTitle(title, forSegmentAt: i)
                }
            }
            segments.selectedSegmentIndex = index
            segments.alpha = (item["held"] as? Int ?? -1) >= 0 ? 0.82 : 1
        default: return false
        }
        return true
    }

    /// UISegmentedControl accepts either a title or an image. Keep the lock next to the translated name.
    private func lockedTitle(_ title: String, font: UIFont, rtl: Bool) -> UIImage? {
        let config = UIImage.SymbolConfiguration(pointSize: font.pointSize * 0.76, weight: .semibold)
        guard let lock = UIImage(systemName: "lock.fill", withConfiguration: config) else { return nil }
        let attributes: [NSAttributedString.Key: Any] = [.font: font]
        let size = (title as NSString).size(withAttributes: attributes)
        let canvas = CGSize(width: ceil(size.width + lock.size.width + 4), height: ceil(max(size.height, lock.size.height)))
        return UIGraphicsImageRenderer(size: canvas).image { _ in
            let text = CGPoint(x: rtl ? lock.size.width + 4 : 0, y: (canvas.height - size.height) / 2)
            (title as NSString).draw(at: text, withAttributes: attributes)
            lock.draw(at: CGPoint(x: rtl ? 0 : size.width + 4, y: (canvas.height - lock.size.height) / 2))
        }.withRenderingMode(.alwaysTemplate)
    }

    private func swatch(_ name: String, accent: UIColor) -> UIImage? {
        let colors: [UIColor]
        switch name {
        case "gold": colors = ["#f8dc8c", "#e3b04a", "#a87618"].compactMap { UIColor(hex: $0) }
        case "platinum": colors = ["#ffffff", "#cfe8f8", "#b9d3f5", "#d2d2f5", "#eef4fa", "#ffffff"].compactMap { UIColor(hex: $0) }
        case "app": colors = [accent, accent]
        default: return nil
        }
        let size = CGSize(width: 16, height: 16)
        return UIGraphicsImageRenderer(size: size).image { context in
            let disk = CAGradientLayer()
            disk.frame = CGRect(origin: .zero, size: size)
            disk.colors = colors.map { $0.cgColor }
            disk.startPoint = name == "platinum" ? CGPoint(x: 0.5, y: 0.5) : .zero
            disk.endPoint = CGPoint(x: 1, y: 1)
            disk.type = name == "platinum" ? .conic : .axial
            context.cgContext.addEllipse(in: disk.bounds)
            context.cgContext.clip()
            disk.render(in: context.cgContext)
        }.withRenderingMode(.alwaysOriginal)
    }

    private func configureChoice(_ kind: String, item: JSObject, rtl: Bool) -> Bool {
        let selected = item["selected"] as? Bool == true
        let accent = UIColor(hex: item["fill"] as? String) ?? .systemGreen
        var style = buttonStyle(prominent: false)
        style.contentInsets = .zero
        style.cornerStyle = .capsule
        if selected { style.baseBackgroundColor = accent.withAlphaComponent(0.24) }
        style.baseForegroundColor = .label
        label.isHidden = true
        glyph.isHidden = kind != "symbol"
        if kind == "symbol" {
            guard let image = decode(item) else { return false }
            let side = min(20, min(bounds.width, bounds.height) * 0.52)
            glyph.frame = CGRect(x: bounds.midX - side / 2, y: bounds.midY - side / 2, width: side, height: side)
            glyph.image = image.withRenderingMode(.alwaysTemplate)
            glyph.tintColor = selected ? accent : .label
            glyph.alpha = item["pressed"] as? Bool == true ? 0.7 : 1
        } else {
            guard let title = item["title"] as? String, !title.isEmpty, title.count <= 80,
                  let size = item["font"] as? Double, (9...40).contains(size) else { return false }
            style.title = title
            style.titleTextAttributesTransformer = UIConfigurationTextAttributesTransformer { incoming in
                var outgoing = incoming
                outgoing.font = UIFont.systemFont(ofSize: size, weight: selected ? .semibold : .medium)
                return outgoing
            }
            if kind == "sample" {
                guard let image = decode(item) else { return false }
                style.image = image.withRenderingMode(.alwaysTemplate)
                style.imagePlacement = .top
                style.imagePadding = 2
                style.cornerStyle = .large
            } else {
                guard let image = swatch(item["swatch"] as? String ?? "", accent: accent) else { return false }
                style.image = image
                style.imagePadding = 7
            }
        }
        button.semanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        button.tintColor = accent
        button.frame = bounds
        button.configuration = style
        button.isEnabled = item["disabled"] as? Bool != true
        button.isHighlighted = item["pressed"] as? Bool == true
        button.titleLabel?.adjustsFontSizeToFitWidth = true
        button.titleLabel?.minimumScaleFactor = 0.85
        return true
    }

    func configure(_ item: JSObject, dark: Bool, rtl: Bool) -> Bool {
        // A drag updates one slider many times per second. Leave the rest of
        // the row, its rasterized type samples and the other controls alone.
        let payload = item as NSDictionary
        if let last = lastAppearance, last.dark == dark, last.rtl == rtl, last.item.isEqual(payload) {
            return true
        }
        guard drawFace(item, dark: dark, rtl: rtl) else { return false }
        lastAppearance = (payload, dark, rtl)
        return true
    }

    private func drawFace(_ item: JSObject, dark: Bool, rtl: Bool) -> Bool {
        guard let kind = item["kind"] as? String else { return false }
        if ["switch", "slider", "segments"].contains(kind) {
            return configureSystem(kind, item: item, rtl: rtl)
        }
        control?.removeFromSuperview()
        control = nil
        button.isHidden = false
        if ["symbol", "swatch", "sample"].contains(kind) {
            return configureChoice(kind, item: item, rtl: rtl)
        }
        button.semanticContentAttribute = .unspecified
        guard let title = item["title"] as? String, !title.isEmpty, title.count <= 80,
              let size = item["font"] as? Double, size.isFinite, (10...40).contains(size) else { return false }
        if ["suggestion", "shortcut", "circle", "send"].contains(kind) {
            return configureChat(kind, item: item, title: title, size: CGFloat(size), dark: dark, rtl: rtl)
        }
        // Views are reused by position when the screen changes.
        glyph.isHidden = true
        label.isHidden = false
        label.textAlignment = .center
        button.isEnabled = true
        let filter = kind == "filter"
        let welcome = kind == "signup" || kind == "signin"
        let selected = item["selected"] as? Bool == true
        let pressed = item["pressed"] as? Bool == true
        let primary: UIColor = dark ? .white : .black
        let inverse: UIColor = dark ? .black : .white
        let fill: UIColor?
        let ink: UIColor
        switch kind {
        case "filter":
            fill = selected ? primary : nil
            ink = selected ? inverse : primary
        case "signup", "apple", "google":
            fill = primary
            ink = inverse
        case "signin":
            fill = inverse
            ink = primary
        case "email":
            guard let accent = UIColor(hex: item["fill"] as? String),
                  let foreground = UIColor(hex: item["ink"] as? String) else { return false }
            fill = accent
            ink = foreground
        default:
            return false
        }
        let font = UIFont.systemFont(ofSize: CGFloat(size), weight: welcome || selected ? .bold : .semibold)
        let text = NSMutableAttributedString(string: title, attributes: [.font: font, .foregroundColor: ink])
        if welcome || kind == "apple" || kind == "google" {
            guard let png = item["icon"] as? String, png.count <= 32768,
                  let data = Data(base64Encoded: png), let image = UIImage(data: data, scale: 3) else { return false }
            let mark = NSTextAttachment()
            mark.image = kind == "google" ? image : image.withTintColor(ink, renderingMode: .alwaysOriginal)
            let side: CGFloat = welcome ? 22 : 20
            mark.bounds = CGRect(x: 0, y: (font.capHeight - side) / 2, width: side, height: side)
            let spacer = NSAttributedString(string: "  ", attributes: [.font: font])
            let icon = NSMutableAttributedString(attributedString: NSAttributedString(attachment: mark))
            if welcome {
                icon.append(spacer)
                text.insert(icon, at: 0)
            } else {
                let range = (title as NSString).range(of: "{brand}")
                guard range.location != NSNotFound else { return false }
                if range.location > 0 { icon.insert(spacer, at: 0) }
                if NSMaxRange(range) < text.length { icon.append(spacer) }
                text.replaceCharacters(in: range, with: icon)
            }
        }
        let paragraph = NSMutableParagraphStyle()
        paragraph.alignment = .center
        paragraph.baseWritingDirection = rtl ? .rightToLeft : .leftToRight
        text.addAttribute(.paragraphStyle, value: paragraph, range: NSRange(location: 0, length: text.length))

        var style = buttonStyle(prominent: fill != nil)
        if filter || welcome {
            style.cornerStyle = .capsule
        } else {
            style.cornerStyle = .fixed
            style.background.cornerRadius = 14
        }
        style.contentInsets = .zero
        if let fill = fill { style.baseBackgroundColor = fill }
        button.frame = bounds
        button.tintColor = fill
        button.configuration = style
        button.isHighlighted = pressed
        label.frame = bounds.insetBy(dx: filter ? 2 : 10, dy: 0)
        label.attributedText = text
        label.alpha = pressed ? 0.74 : 1
        // Use the wrapping WebKit button at accessibility sizes that cannot fit.
        let natural = label.intrinsicContentSize
        return natural.height <= bounds.height && natural.width * label.minimumScaleFactor <= label.bounds.width
    }
}
