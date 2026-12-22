import Capacitor
import UIKit
import WebKit

/// Passive native button faces for the Wallet filters, five account actions and NasrinAI's fixed buttons.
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
        webView.addSubview(self)
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    func clear() {
        buttons.forEach { $0.removeFromSuperview() }
        buttons.removeAll()
    }

    func apply(_ items: [JSObject], dark: Bool, rtl: Bool) -> Bool {
        guard window != nil, !UIAccessibility.isReduceTransparencyEnabled,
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

    func configure(_ item: JSObject, dark: Bool, rtl: Bool) -> Bool {
        guard let kind = item["kind"] as? String,
              let title = item["title"] as? String, !title.isEmpty, title.count <= 80,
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
