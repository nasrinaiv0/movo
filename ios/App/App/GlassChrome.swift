import UIKit
import Capacitor

/// Liquid Glass on iOS 26 (UIGlassEffect); a system blur material on earlier iOS versions.
private func chromeGlassEffect(interactive: Bool = true) -> UIVisualEffect {
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
        let glass = UIGlassEffect(style: .regular)
        glass.isInteractive = interactive
        return glass
    }
    #endif
    return UIBlurEffect(style: .systemThinMaterial)
}

private func flag(_ value: JSValue?) -> Bool {
    if let bool = value as? Bool { return bool }
    if let number = value as? NSNumber { return number.boolValue }
    return false
}

private func number(_ value: JSValue?) -> Int {
    if let int = value as? Int { return int }
    if let number = value as? NSNumber { return number.intValue }
    if let double = value as? Double { return Int(double) }
    return -1
}

/// Icons arrive as PNGs rendered from the web app's own icon set, so native and web icons match exactly.
private func chromeImage(_ base64: String?, template: Bool = true) -> UIImage? {
    guard let base64 = base64, let data = Data(base64Encoded: base64), let image = UIImage(data: data, scale: 3) else { return nil }
    return image.withRenderingMode(template ? .alwaysTemplate : .alwaysOriginal)
}

private extension UIColor {
    convenience init?(hex: String?) {
        guard var text = hex?.trimmingCharacters(in: .whitespaces), text.hasPrefix("#") else { return nil }
        text.removeFirst()
        guard text.count == 6, let value = UInt32(text, radix: 16) else { return nil }
        self.init(red: CGFloat((value >> 16) & 0xff) / 255, green: CGFloat((value >> 8) & 0xff) / 255, blue: CGFloat(value & 0xff) / 255, alpha: 1)
    }
}

/// A glass surface that reports layout changes (used to keep the dock's selection capsule in place).
private final class GlassSurface: UIVisualEffectView {
    var onLayout: (() -> Void)?
    private let clearSurface: Bool
    private let interactive: Bool

    /// `clear` gives a plain, transparent container (no glass, no border): used for the top bar's buttons.
    init(radius: CGFloat, clear: Bool = false, interactive: Bool = true) {
        self.interactive = interactive
        clearSurface = clear
        super.init(effect: nil)
        translatesAutoresizingMaskIntoConstraints = false
        layer.cornerRadius = radius
        layer.cornerCurve = .continuous
        clipsToBounds = true
        refreshMaterial()
        NotificationCenter.default.addObserver(self, selector: #selector(refreshMaterial), name: UIAccessibility.reduceTransparencyStatusDidChangeNotification, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func refreshMaterial() {
        guard !clearSurface else { return }
        effect = UIAccessibility.isReduceTransparencyEnabled ? nil : chromeGlassEffect(interactive: interactive)
        backgroundColor = UIAccessibility.isReduceTransparencyEnabled ? .secondarySystemBackground : .clear
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        onLayout?()
    }
}

/// Fade the scrolling page into the material at the top or bottom screen edge.
private final class FadingBlur: UIVisualEffectView {
    private let fade = CAGradientLayer()

    init(bottom: Bool = false) {
        super.init(effect: UIBlurEffect(style: .systemUltraThinMaterial))
        translatesAutoresizingMaskIntoConstraints = false
        isUserInteractionEnabled = false
        if bottom {
            fade.colors = [UIColor.clear.cgColor, UIColor.black.cgColor, UIColor.black.cgColor]
            fade.locations = [0, 0.075, 1]
        } else {
            fade.colors = [UIColor.black.cgColor, UIColor.black.cgColor, UIColor.clear.cgColor]
            fade.locations = [0, 0.62, 1]
        }
        layer.mask = fade
        refreshMaterial()
        NotificationCenter.default.addObserver(self, selector: #selector(refreshMaterial), name: UIAccessibility.reduceTransparencyStatusDidChangeNotification, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func refreshMaterial() {
        let reduced = UIAccessibility.isReduceTransparencyEnabled
        effect = reduced ? nil : UIBlurEffect(style: .systemUltraThinMaterial)
        backgroundColor = reduced ? .systemBackground : .clear
        layer.mask = reduced ? nil : fade
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        fade.frame = bounds
    }
}

private final class ChromeButton: UIButton {
    private let dot = UIView()
    private var bellPulse: String?

    func updateBell(_ pulse: String?) {
        guard pulse != bellPulse else { return }
        bellPulse = pulse
        imageView?.layer.removeAnimation(forKey: "ring")
        guard pulse != nil, !UIAccessibility.isReduceMotionEnabled else { return }
        let ring = CAKeyframeAnimation(keyPath: "transform.rotation.z")
        ring.values = [0, -0.32, 0.28, -0.20, 0.13, -0.06, 0]
        ring.duration = 0.68
        imageView?.layer.add(ring, forKey: "ring")
    }

    init(size: CGFloat, flexible: Bool = false) {
        super.init(frame: .zero)
        translatesAutoresizingMaskIntoConstraints = false
        imageView?.contentMode = .scaleAspectFit
        dot.backgroundColor = .systemRed
        // A ring in the bar's own background lifts the badge off the icon it overlaps.
        dot.layer.cornerRadius = 5
        dot.layer.borderWidth = 2
        dot.layer.borderColor = UIColor.systemBackground.cgColor
        dot.isHidden = true
        dot.isUserInteractionEnabled = false
        dot.translatesAutoresizingMaskIntoConstraints = false
        addSubview(dot)
        NSLayoutConstraint.activate([
            widthAnchor.constraint(greaterThanOrEqualToConstant: 44),
            heightAnchor.constraint(greaterThanOrEqualToConstant: 44),
            dot.widthAnchor.constraint(equalToConstant: 10),
            dot.heightAnchor.constraint(equalToConstant: 10),
            dot.topAnchor.constraint(equalTo: topAnchor, constant: size * 0.2),
            dot.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -size * 0.2)
        ])
        if !flexible {
            widthAnchor.constraint(equalToConstant: max(44, size)).isActive = true
            heightAnchor.constraint(equalToConstant: max(44, size)).isActive = true
        }
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// `fill` draws the button as a filled circle (the Plus action); other buttons have no background.
    func configure(image: UIImage?, label: String?, showDot: Bool, tint: UIColor, fill: UIColor? = nil) {
        // The containing bar supplies the material. Let UIButton own highlight,
        // disabled appearance and the capsule instead of painting another layer.
        var style: UIButton.Configuration = fill == nil ? .plain() : .filled()
        style.cornerStyle = .capsule
        style.contentInsets = .zero
        style.image = image
        style.baseForegroundColor = fill == nil ? tint : .white
        if let fill = fill { style.baseBackgroundColor = fill }
        configuration = style
        tintColor = style.baseForegroundColor
        accessibilityLabel = label
        dot.isHidden = !showDot
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        dot.layer.borderColor = UIColor.systemBackground.resolvedColor(with: traitCollection).cgColor
    }
}

/// Keep native buttons interactive while letting the web view receive taps through the bar's background.
private final class ChromeTopBar: UIView {
    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        let hit = super.hitTest(point, with: event)
        var target = hit
        while let view = target, view !== self {
            if view is UIControl { return hit }
            target = view.superview
        }
        return nil
    }
}

/// MOVO's native top bar and dock, drawn over the web view. The web app sends what to show; taps go back to it.
final class GlassChrome: NSObject {
    private weak var host: UIView?
    private let emit: ([String: Any]) -> Void
    private var accent = UIColor.systemGreen
    private var backTarget: String?

    private let topBar = ChromeTopBar()
    private let topBlur = FadingBlur()
    // Top bar buttons stand on the page with no capsule or border (owner, 2026-11-12); the soft blur behind the bar
    // keeps them readable over content.
    private let backGlass = GlassSurface(radius: 22, clear: true)
    private let backButton = ChromeButton(size: 44)
    private let titleLabel = UILabel()
    private let actionsGlass = GlassSurface(radius: 22, clear: true)
    private let actionsStack = UIStackView()
    private var actionButtons: [ChromeButton] = []
    private var contentHeight: NSLayoutConstraint!
    private var titleAfterBack: NSLayoutConstraint!
    private var titleAtEdge: NSLayoutConstraint!
    private var topLeft: NSLayoutConstraint!
    private var topRight: NSLayoutConstraint!
    private var railLeft: NSLayoutConstraint!
    private var railRight: NSLayoutConstraint!
    private var railOnRight = false

    private let bottomBlur = FadingBlur(bottom: true)
    private let dockGlass = GlassSurface(radius: 31)
    private let dockStack = UIStackView()
    private let dockScroll = UIScrollView()
    private var bottomConstraints: [NSLayoutConstraint] = []
    private var railConstraints: [NSLayoutConstraint] = []
    private var bottomStackConstraints: [NSLayoutConstraint] = []
    private var railStackConstraints: [NSLayoutConstraint] = []
    private var railPlacement = false
    private let selection = UIView()
    private var tabButtons: [ChromeButton] = []
    private var activeTab = -1
    private var showSelection = false

    var railWidth: CGFloat { railPlacement ? 76 : 0 }
    var topBarHeight: CGFloat { contentHeight.constant + 14 }

    init(host: UIView, emit: @escaping ([String: Any]) -> Void) {
        self.host = host
        self.emit = emit
        super.init()
        buildTopBar(in: host)
        buildDock(in: host)
        updateTypography()
        NotificationCenter.default.addObserver(self, selector: #selector(updateTypography), name: UIContentSizeCategory.didChangeNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(updateTypography), name: UIAccessibility.boldTextStatusDidChangeNotification, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func updateTypography() {
        let headline = UIFont.preferredFont(forTextStyle: .headline)
        let rounded = headline.fontDescriptor.withDesign(.rounded) ?? headline.fontDescriptor
        titleLabel.font = UIFont(descriptor: rounded, size: 0)
        contentHeight.constant = max(56, titleLabel.font.lineHeight + 16)
        host?.setNeedsLayout()
    }

    // MARK: Layout

    private func buildTopBar(in host: UIView) {
        topBar.translatesAutoresizingMaskIntoConstraints = false
        topBar.alpha = 0
        host.addSubview(topBar)
        topBar.addSubview(topBlur)
        topBar.addSubview(backGlass)
        topBar.addSubview(titleLabel)
        topBar.addSubview(actionsGlass)
        backGlass.contentView.addSubview(backButton)
        actionsGlass.contentView.addSubview(actionsStack)

        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        titleLabel.adjustsFontForContentSizeCategory = true
        titleLabel.adjustsFontSizeToFitWidth = true
        titleLabel.minimumScaleFactor = 0.8
        titleLabel.accessibilityTraits = .header

        actionsStack.translatesAutoresizingMaskIntoConstraints = false
        actionsStack.axis = .horizontal
        actionsStack.spacing = 0

        backButton.addTarget(self, action: #selector(tapBack), for: .touchUpInside)

        let content = UILayoutGuide()
        topBar.addLayoutGuide(content)
        contentHeight = content.heightAnchor.constraint(equalToConstant: 56)
        topLeft = topBar.leftAnchor.constraint(equalTo: host.safeAreaLayoutGuide.leftAnchor)
        topRight = topBar.rightAnchor.constraint(equalTo: host.safeAreaLayoutGuide.rightAnchor)
        titleAfterBack = titleLabel.leadingAnchor.constraint(equalTo: backGlass.trailingAnchor, constant: 12)
        titleAtEdge = titleLabel.leadingAnchor.constraint(equalTo: topBar.leadingAnchor, constant: 20)
        NSLayoutConstraint.activate([
            topBar.topAnchor.constraint(equalTo: host.topAnchor),
            topLeft, topRight,
            content.topAnchor.constraint(equalTo: host.safeAreaLayoutGuide.topAnchor),
            contentHeight,
            content.leadingAnchor.constraint(equalTo: topBar.leadingAnchor),
            content.trailingAnchor.constraint(equalTo: topBar.trailingAnchor),
            topBar.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: 14),

            topBlur.topAnchor.constraint(equalTo: topBar.topAnchor),
            topBlur.leadingAnchor.constraint(equalTo: topBar.leadingAnchor),
            topBlur.trailingAnchor.constraint(equalTo: topBar.trailingAnchor),
            topBlur.bottomAnchor.constraint(equalTo: topBar.bottomAnchor),

            backGlass.leadingAnchor.constraint(equalTo: topBar.leadingAnchor, constant: 16),
            backGlass.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            backButton.topAnchor.constraint(equalTo: backGlass.contentView.topAnchor),
            backButton.bottomAnchor.constraint(equalTo: backGlass.contentView.bottomAnchor),
            backButton.leadingAnchor.constraint(equalTo: backGlass.contentView.leadingAnchor),
            backButton.trailingAnchor.constraint(equalTo: backGlass.contentView.trailingAnchor),

            titleLabel.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            titleLabel.trailingAnchor.constraint(lessThanOrEqualTo: actionsGlass.leadingAnchor, constant: -10),
            titleAtEdge,

            actionsGlass.trailingAnchor.constraint(equalTo: topBar.trailingAnchor, constant: -16),
            actionsGlass.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            actionsStack.topAnchor.constraint(equalTo: actionsGlass.contentView.topAnchor, constant: 2),
            actionsStack.bottomAnchor.constraint(equalTo: actionsGlass.contentView.bottomAnchor, constant: -2),
            actionsStack.leadingAnchor.constraint(equalTo: actionsGlass.contentView.leadingAnchor),
            actionsStack.trailingAnchor.constraint(equalTo: actionsGlass.contentView.trailingAnchor)
        ])
    }

    private func buildDock(in host: UIView) {
        bottomBlur.isHidden = true
        host.addSubview(bottomBlur)
        NSLayoutConstraint.activate([
            bottomBlur.leadingAnchor.constraint(equalTo: host.leadingAnchor),
            bottomBlur.trailingAnchor.constraint(equalTo: host.trailingAnchor),
            // The WKWebView composer ends 76pt above the safe bottom. Fade
            // through the 6pt gap and reach full material at the dock edge.
            bottomBlur.topAnchor.constraint(equalTo: host.safeAreaLayoutGuide.bottomAnchor, constant: -76),
            bottomBlur.bottomAnchor.constraint(equalTo: host.bottomAnchor)
        ])
        dockGlass.alpha = 0
        host.addSubview(dockGlass)
        dockScroll.translatesAutoresizingMaskIntoConstraints = false
        dockScroll.showsHorizontalScrollIndicator = false
        dockScroll.showsVerticalScrollIndicator = false
        dockScroll.contentInsetAdjustmentBehavior = .never
        dockGlass.contentView.addSubview(dockScroll)
        dockScroll.addSubview(selection)
        dockScroll.addSubview(dockStack)
        dockStack.translatesAutoresizingMaskIntoConstraints = false
        dockStack.axis = .horizontal
        dockStack.distribution = .fillEqually
        selection.layer.cornerCurve = .circular
        selection.isUserInteractionEnabled = false
        // A neutral glass lens under the active tab (owner reference, 2026-12-14): a soft grey fill, a bright rim and a
        // faint shadow, with the accent kept for the filled icon itself.
        selection.backgroundColor = UIColor { $0.userInterfaceStyle == .dark ? UIColor(white: 1, alpha: 0.14) : UIColor(white: 0.45, alpha: 0.13) }
        selection.layer.borderWidth = 1
        selection.layer.shadowColor = UIColor.black.cgColor
        selection.layer.shadowOffset = CGSize(width: 0, height: 2)
        selection.layer.shadowRadius = 6
        refreshSelectionRim()
        dockGlass.onLayout = { [weak self] in self?.placeSelection(animated: false) }

        let fittingWidth = dockStack.widthAnchor.constraint(equalTo: dockScroll.frameLayoutGuide.widthAnchor)
        fittingWidth.priority = .defaultHigh
        bottomConstraints = [
            dockGlass.leadingAnchor.constraint(equalTo: host.safeAreaLayoutGuide.leadingAnchor, constant: 12),
            dockGlass.trailingAnchor.constraint(equalTo: host.safeAreaLayoutGuide.trailingAnchor, constant: -12),
            dockGlass.heightAnchor.constraint(equalToConstant: 62),
            dockGlass.bottomAnchor.constraint(equalTo: host.safeAreaLayoutGuide.bottomAnchor, constant: -8)
        ]
        railLeft = dockGlass.leftAnchor.constraint(equalTo: host.safeAreaLayoutGuide.leftAnchor, constant: 6)
        railRight = dockGlass.rightAnchor.constraint(equalTo: host.safeAreaLayoutGuide.rightAnchor, constant: -6)
        // Fit the glass to its buttons, centered in the safe region. Let only
        // the internal scroll view shrink if the available height is shorter.
        let fittingRail = dockGlass.heightAnchor.constraint(equalTo: dockStack.heightAnchor, constant: 12)
        fittingRail.priority = UILayoutPriority(999)
        railConstraints = [
            dockGlass.widthAnchor.constraint(equalToConstant: 64),
            dockGlass.centerYAnchor.constraint(equalTo: host.safeAreaLayoutGuide.centerYAnchor),
            dockGlass.topAnchor.constraint(greaterThanOrEqualTo: host.safeAreaLayoutGuide.topAnchor, constant: 8),
            dockGlass.bottomAnchor.constraint(lessThanOrEqualTo: host.safeAreaLayoutGuide.bottomAnchor, constant: -8),
            fittingRail
        ]
        bottomStackConstraints = [fittingWidth, dockStack.heightAnchor.constraint(equalTo: dockScroll.frameLayoutGuide.heightAnchor)]
        railStackConstraints = [dockStack.widthAnchor.constraint(equalTo: dockScroll.frameLayoutGuide.widthAnchor)]
        NSLayoutConstraint.activate([
            dockScroll.topAnchor.constraint(equalTo: dockGlass.contentView.topAnchor, constant: 6),
            dockScroll.bottomAnchor.constraint(equalTo: dockGlass.contentView.bottomAnchor, constant: -6),
            dockScroll.leadingAnchor.constraint(equalTo: dockGlass.contentView.leadingAnchor, constant: 6),
            dockScroll.trailingAnchor.constraint(equalTo: dockGlass.contentView.trailingAnchor, constant: -6),
            dockStack.topAnchor.constraint(equalTo: dockScroll.contentLayoutGuide.topAnchor),
            dockStack.bottomAnchor.constraint(equalTo: dockScroll.contentLayoutGuide.bottomAnchor),
            dockStack.leadingAnchor.constraint(equalTo: dockScroll.contentLayoutGuide.leadingAnchor),
            dockStack.trailingAnchor.constraint(equalTo: dockScroll.contentLayoutGuide.trailingAnchor)
        ])
        NSLayoutConstraint.activate(bottomConstraints + bottomStackConstraints)
    }

    // MARK: Updates from the web app

    func apply(theme: String?, accent hex: String?, top: JSObject?, dock: JSObject?) {
        if let theme = theme {
            let style: UIUserInterfaceStyle = theme == "system" ? .unspecified : theme == "dark" ? .dark : .light
            topBar.overrideUserInterfaceStyle = style
            dockGlass.overrideUserInterfaceStyle = style
            bottomBlur.overrideUserInterfaceStyle = style
            host?.window?.overrideUserInterfaceStyle = style // status bar, keyboard and pickers follow MOVO's theme
        }
        if let color = UIColor(hex: hex) { accent = color }
        if let top = top { applyTop(top) }
        if let dock = dock { applyDock(dock) }
    }

    private func applyTop(_ top: JSObject) {
        setVisible(topBar, !flag(top["hidden"]))
        titleLabel.text = top["title"] as? String ?? ""
        titleLabel.textColor = .label
        let ink = (top["ink"] as? String).flatMap { UIColor(hex: $0) } ?? .label
        let fill = (top["fill"] as? String).flatMap { UIColor(hex: $0) } ?? accent
        let onFill = (top["onFill"] as? String).flatMap { UIColor(hex: $0) } ?? .white
        let hasBack = flag(top["back"])
        backTarget = hasBack ? top["backTarget"] as? String : nil
        backGlass.isHidden = !hasBack
        titleAtEdge.isActive = !hasBack
        titleAfterBack.isActive = hasBack
        backButton.configure(image: chromeImage(top["backIcon"] as? String) ?? UIImage(systemName: "chevron.left"), label: top["backLabel"] as? String ?? "Back", showDot: false, tint: ink)

        backButton.isEnabled = !flag(top["backDisabled"])

        let actions = (top["actions"] as? JSArray ?? []).compactMap { $0 as? JSObject }
        while actionButtons.count < actions.count {
            let button = ChromeButton(size: 44)
            button.tag = actionButtons.count
            button.addTarget(self, action: #selector(tapAction(_:)), for: .touchUpInside)
            actionButtons.append(button)
            actionsStack.addArrangedSubview(button)
        }
        for (index, button) in actionButtons.enumerated() {
            guard index < actions.count else { button.updateBell(nil); button.isHidden = true; continue }
            let action = actions[index]
            button.isHidden = false
            button.isEnabled = !flag(action["disabled"])
            let primary = flag(action["primary"])
            button.configure(image: chromeImage(action["icon"] as? String), label: action["label"] as? String, showDot: flag(action["dot"]), tint: ink, fill: primary ? fill : nil)
            if primary { button.tintColor = onFill }
            button.updateBell(action["pulse"] as? String)
            button.accessibilityIdentifier = "movo.chrome.action." + (action["label"] as? String ?? "")
            // A little room before the filled Plus; the plain icons sit edge to edge.
            if index > 0 { actionsStack.setCustomSpacing(primary ? 6 : 0, after: actionButtons[index - 1]) }
        }
        actionsGlass.isHidden = actions.isEmpty
    }

    private func applyDock(_ dock: JSObject) {
        let rtl = (dock["direction"] as? String) == "rtl"
        host?.semanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        let placement = dock["placement"] as? String
        let vertical = placement == "leading" || placement == "right"
        // A physical right edge stays put when labels switch reading direction.
        let right = placement == "right" || (placement == "leading" && rtl)
        if vertical != railPlacement || right != railOnRight {
            NSLayoutConstraint.deactivate([railLeft, railRight])
            NSLayoutConstraint.deactivate(bottomConstraints + bottomStackConstraints + railConstraints + railStackConstraints)
            railPlacement = vertical
            railOnRight = right
            dockStack.axis = vertical ? .vertical : .horizontal
            dockStack.spacing = vertical ? 6 : 0
            dockStack.distribution = vertical ? .fill : .fillEqually
            topLeft.constant = vertical && !right ? railWidth : 0
            topRight.constant = right ? -railWidth : 0
            if vertical {
                NSLayoutConstraint.activate(railConstraints + railStackConstraints)
                if right { railRight.isActive = true } else { railLeft.isActive = true }
            } else {
                NSLayoutConstraint.activate(bottomConstraints + bottomStackConstraints)
            }
            dockScroll.setContentOffset(.zero, animated: false)
        }
        bottomBlur.isHidden = vertical || flag(dock["hidden"])
        setVisible(dockGlass, !flag(dock["hidden"]))
        let tabs = (dock["tabs"] as? JSArray ?? []).compactMap { $0 as? JSObject }
        while tabButtons.count < tabs.count {
            let button = ChromeButton(size: 50, flexible: true)
            button.tag = tabButtons.count
            button.addTarget(self, action: #selector(tapTab(_:)), for: .touchUpInside)
            tabButtons.append(button)
            dockStack.addArrangedSubview(button)
        }
        let active = number(dock["active"])
        for (index, button) in tabButtons.enumerated() {
            guard index < tabs.count else { button.isHidden = true; continue }
            let tab = tabs[index]
            button.isEnabled = !flag(tab["disabled"])
            let isActive = index == active
            let template = !flag(tab["original"])
            let icon = chromeImage((isActive ? tab["iconActive"] : tab["icon"]) as? String ?? tab["icon"] as? String, template: template)
            button.isHidden = false
            button.configure(image: icon, label: tab["label"] as? String, showDot: flag(tab["badge"]), tint: isActive ? accent : .secondaryLabel)
            button.accessibilityIdentifier = "movo.chrome.tab." + (tab["label"] as? String ?? "")
            button.accessibilityTraits = isActive ? [.button, .selected] : .button
        }
        showSelection = active >= 0 && active < tabs.count && !flag(tabs[active]["original"])
        let moved = active != activeTab
        activeTab = active
        dockGlass.layoutIfNeeded()
        placeSelection(animated: moved)
    }

    private func placeSelection(animated: Bool) {
        guard showSelection, activeTab >= 0, activeTab < tabButtons.count else {
            selection.alpha = 0
            return
        }
        let button = tabButtons[activeTab]
        // Concentric with the dock: the same gap on every side, and a true capsule (radius = half the shorter side).
        // A fixed 25pt radius on a 42pt-tall highlight drew a pointed lens (owner screenshot, 2026-12-13).
        let frame = dockStack.convert(button.frame, to: dockScroll).insetBy(dx: 4, dy: 4)
        let update = {
            self.selection.frame = frame
            self.selection.layer.cornerRadius = min(frame.width, frame.height) / 2
            self.refreshSelectionRim()
            self.selection.alpha = 1
        }
        if animated && !UIAccessibility.isReduceMotionEnabled {
            UIView.animate(withDuration: 0.32, delay: 0, options: [.curveEaseOut, .beginFromCurrentState], animations: update)
        } else {
            update()
        }
    }

    private func refreshSelectionRim() {
        let dark = selection.traitCollection.userInterfaceStyle == .dark
        selection.layer.borderColor = UIColor(white: 1, alpha: dark ? 0.16 : 0.85).cgColor
        selection.layer.shadowOpacity = dark ? 0 : 0.10
    }

    private func setVisible(_ view: UIView, _ visible: Bool) {
        view.isUserInteractionEnabled = visible
        view.accessibilityElementsHidden = !visible
        let target: CGFloat = visible ? 1 : 0
        guard view.alpha != target else { return }
        if UIAccessibility.isReduceMotionEnabled {
            view.alpha = target
        } else {
            UIView.animate(withDuration: 0.2, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) { view.alpha = target }
        }
    }

    // MARK: Taps

    @objc private func tapBack() {
        var event: JSObject = ["kind": "back", "label": backButton.accessibilityLabel ?? "Back"]
        if let backTarget = backTarget { event["backTarget"] = backTarget }
        emit(event)
    }
    @objc private func tapAction(_ sender: UIButton) { emit(["kind": "action", "index": sender.tag, "label": sender.accessibilityLabel ?? ""]) }
    @objc private func tapTab(_ sender: UIButton) { emit(["kind": "tab", "index": sender.tag, "label": sender.accessibilityLabel ?? ""]) }
}

/// A non-interactive status bubble above the live web view. The original
/// role=status remains the one and only VoiceOver announcement.
final class GlassStatusNotice {
    private let surface = GlassSurface(radius: 22, interactive: false)
    private let label = UILabel()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private let progressIcon = UIImageView(image: UIImage(systemName: "arrow.triangle.2.circlepath"))
    private var preferredBottom: NSLayoutConstraint!
    private var expiry: DispatchWorkItem?
    private var current: String?

    init(host: UIView) {
        host.addSubview(surface)
        surface.isUserInteractionEnabled = false
        surface.accessibilityElementsHidden = true
        surface.isHidden = true
        surface.accessibilityIdentifier = "movo.glass.status"
        label.translatesAutoresizingMaskIntoConstraints = false
        label.font = .preferredFont(forTextStyle: .subheadline)
        label.adjustsFontForContentSizeCategory = true
        label.numberOfLines = 0
        label.textColor = .label
        label.textAlignment = .center
        // Let the text expand vertically first, including combined save and upload notices.
        let row = UIStackView(arrangedSubviews: [spinner, progressIcon, label])
        row.translatesAutoresizingMaskIntoConstraints = false
        row.axis = .horizontal
        row.alignment = .center
        row.spacing = 10
        progressIcon.tintColor = .secondaryLabel
        progressIcon.setContentCompressionResistancePriority(.required, for: .horizontal)
        spinner.setContentCompressionResistancePriority(.required, for: .horizontal)
        surface.contentView.addSubview(row)
        preferredBottom = surface.bottomAnchor.constraint(equalTo: host.bottomAnchor)
        preferredBottom.priority = UILayoutPriority(740)
        let safe = host.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            surface.centerXAnchor.constraint(equalTo: safe.centerXAnchor),
            surface.leadingAnchor.constraint(greaterThanOrEqualTo: safe.leadingAnchor, constant: 16),
            surface.trailingAnchor.constraint(lessThanOrEqualTo: safe.trailingAnchor, constant: -16),
            surface.widthAnchor.constraint(lessThanOrEqualToConstant: 480),
            surface.topAnchor.constraint(greaterThanOrEqualTo: safe.topAnchor, constant: 8),
            surface.bottomAnchor.constraint(lessThanOrEqualTo: safe.bottomAnchor, constant: -10),
            surface.bottomAnchor.constraint(lessThanOrEqualTo: host.keyboardLayoutGuide.topAnchor, constant: -12),
            preferredBottom,
            row.leadingAnchor.constraint(equalTo: surface.contentView.leadingAnchor, constant: 18),
            row.trailingAnchor.constraint(equalTo: surface.contentView.trailingAnchor, constant: -18),
            row.topAnchor.constraint(equalTo: surface.contentView.topAnchor, constant: 12),
            row.bottomAnchor.constraint(equalTo: surface.contentView.bottomAnchor, constant: -12)
        ])
    }

    func hide(_ id: String? = nil) {
        guard id == nil || id == current else { return }
        expiry?.cancel()
        current = nil
        label.text = nil
        spinner.stopAnimating()
        surface.layer.removeAllAnimations()
        surface.isHidden = true
    }

    func present(_ id: String, message: String, offset: CGFloat, progress: Bool) -> Bool {
        guard let host = surface.superview, host.window != nil,
              !message.isEmpty, message.count <= 400, offset.isFinite else { return false }
        expiry?.cancel()
        preferredBottom.constant = -min(max(12, offset), host.bounds.height * 0.70)
        let animate = progress && !UIAccessibility.isReduceMotionEnabled
        if animate { spinner.startAnimating() } else { spinner.stopAnimating() }
        spinner.isHidden = !animate
        progressIcon.isHidden = !progress || animate
        label.text = message
        let newMessage = current != id
        current = id
        surface.isHidden = false
        host.bringSubviewToFront(surface)
        host.layoutIfNeeded()
        // At very large accessibility sizes prefer the wrapping web status
        // over presenting a truncated financial notification.
        let fit = label.sizeThatFits(CGSize(width: label.bounds.width, height: .greatestFiniteMagnitude))
        guard label.bounds.width > 0, fit.height <= label.bounds.height + 1 else {
            hide(id)
            return false
        }
        if newMessage && !UIAccessibility.isReduceMotionEnabled {
            surface.transform = CGAffineTransform(translationX: 0, y: 6)
            UIView.animate(withDuration: 0.22, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) {
                self.surface.transform = .identity
            }
        } else { surface.transform = .identity }
        // Also expire after a WebView crash or process suspension.
        let action = DispatchWorkItem { [weak self] in self?.hide(id) }
        expiry = action
        DispatchQueue.main.asyncAfter(deadline: .now() + (progress ? 15 : 3), execute: action)
        return true
    }
}
