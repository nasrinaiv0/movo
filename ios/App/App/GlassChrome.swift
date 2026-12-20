import UIKit
import Capacitor

/// Liquid Glass on iOS 26 (UIGlassEffect); a system blur material on earlier iOS versions.
private func chromeGlassEffect() -> UIVisualEffect {
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
        let glass = UIGlassEffect(style: .regular)
        glass.isInteractive = true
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

    /// `clear` gives a plain, transparent container (no glass, no border): used for the top bar's buttons.
    init(radius: CGFloat, clear: Bool = false) {
        clearSurface = clear
        super.init(effect: clear ? nil : chromeGlassEffect())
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
        effect = UIAccessibility.isReduceTransparencyEnabled ? nil : chromeGlassEffect()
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

    func configure(image: UIImage?, label: String?, showDot: Bool, tint: UIColor, fill: UIColor? = nil, glass: Bool = false) {
        var style = movoButtonStyle(prominent: fill != nil, glass: glass)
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
    // Header buttons own their glass. The containers stay transparent.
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
    private let dockGlass = GlassSurface(radius: 27)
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
        dockGlass.alpha = 0
        host.addSubview(dockGlass)
        NSLayoutConstraint.activate([
            bottomBlur.leadingAnchor.constraint(equalTo: host.leadingAnchor),
            bottomBlur.trailingAnchor.constraint(equalTo: host.trailingAnchor),
            // Fade through the last 6pt before the bottom dock.
            bottomBlur.topAnchor.constraint(equalTo: dockGlass.topAnchor, constant: -6),
            bottomBlur.bottomAnchor.constraint(equalTo: host.bottomAnchor)
        ])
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
        updateDockShape()
        selection.layer.borderWidth = 1
        selection.layer.shadowColor = UIColor.black.cgColor
        selection.layer.shadowOffset = CGSize(width: 0, height: 2)
        selection.layer.shadowRadius = 6
        refreshSelectionRim()
        let fittingWidth = dockStack.widthAnchor.constraint(equalTo: dockScroll.frameLayoutGuide.widthAnchor)
        fittingWidth.priority = .defaultHigh
        let safe = host.safeAreaLayoutGuide
        let leading = dockGlass.leadingAnchor.constraint(equalTo: safe.leadingAnchor)
        let trailing = dockGlass.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        let bottom = dockGlass.bottomAnchor.constraint(equalTo: safe.bottomAnchor)
        // Match the horizontal glass to the lower display corners. Leave 16pt
        // over the Home indicator, 6pt on a home-button phone, and preserve
        // extra system insets. Quick Add mirrors these metrics in App.css.
        let position = { [weak host] in
            let inset = host?.safeAreaInsets.bottom ?? 0
            let gap = max(6, min(16, inset), inset - 18)
            let margin = min(16, max(12, gap))
            if leading.constant != margin {
                leading.constant = margin
                trailing.constant = -margin
            }
            if bottom.constant != inset - gap { bottom.constant = inset - gap }
        }
        position()
        dockGlass.onLayout = { [weak self] in
            if self?.railPlacement == false { position() }
            self?.placeSelection(animated: false)
        }
        bottomConstraints = [
            leading, trailing, bottom, dockGlass.heightAnchor.constraint(equalToConstant: 54)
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
        // 54pt shell, 46pt targets and a 44pt selection. Preserve the rail insets.
        bottomStackConstraints = [
            fittingWidth, dockStack.heightAnchor.constraint(equalTo: dockScroll.frameLayoutGuide.heightAnchor),
            dockScroll.topAnchor.constraint(equalTo: dockGlass.contentView.topAnchor, constant: 4),
            dockScroll.bottomAnchor.constraint(equalTo: dockGlass.contentView.bottomAnchor, constant: -4)
        ]
        railStackConstraints = [
            dockStack.widthAnchor.constraint(equalTo: dockScroll.frameLayoutGuide.widthAnchor),
            dockScroll.topAnchor.constraint(equalTo: dockGlass.contentView.topAnchor, constant: 6),
            dockScroll.bottomAnchor.constraint(equalTo: dockGlass.contentView.bottomAnchor, constant: -6)
        ]
        NSLayoutConstraint.activate([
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
        let glass = flag(top["glass"])
        backTarget = hasBack ? top["backTarget"] as? String : nil
        backGlass.isHidden = !hasBack
        titleAtEdge.isActive = !hasBack
        titleAfterBack.isActive = hasBack
        backButton.configure(image: chromeImage(top["backIcon"] as? String) ?? UIImage(systemName: "chevron.left"), label: top["backLabel"] as? String ?? "Back", showDot: false, tint: ink, glass: glass)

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
            button.configure(image: chromeImage(action["icon"] as? String), label: action["label"] as? String, showDot: flag(action["dot"]), tint: ink, fill: primary ? fill : nil, glass: glass)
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
            updateDockShape()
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

    private func updateDockShape() {
        let rail = railPlacement
        dockGlass.layer.cornerRadius = rail ? 31 : 27
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            dockGlass.cornerConfiguration = rail
                ? .uniformCorners(radius: .fixed(31))
                : .uniformCorners(radius: .containerConcentric(minimum: 24))
        }
        #endif
        selection.backgroundColor = UIColor { traits in
            traits.userInterfaceStyle == .dark
                ? UIColor(white: 1, alpha: rail ? 0.14 : 0.18)
                : UIColor(white: 0.45, alpha: rail ? 0.13 : 0.17)
        }
    }

    private func placeSelection(animated: Bool) {
        guard showSelection, activeTab >= 0, activeTab < tabButtons.count else {
            selection.alpha = 0
            return
        }
        let button = tabButtons[activeTab]
        let frame = dockStack.convert(button.frame, to: dockScroll)
            .insetBy(dx: railPlacement ? 4 : 2, dy: railPlacement ? 4 : 1)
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
