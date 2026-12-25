import UIKit
import Capacitor

/// Liquid Glass on iOS 26 (UIGlassEffect); a system blur material on earlier iOS versions.
private func chromeGlassEffect(selection: Bool, interactive: Bool) -> UIVisualEffect {
    #if compiler(>=6.2)
    if #available(iOS 26.0, *) {
        // The clear selection keeps the bar visible through the moving lens.
        // UIKit supplies its tint, highlights and edge treatment in both themes.
        let glass = UIGlassEffect(style: selection ? .clear : .regular)
        glass.isInteractive = interactive && !selection
        if selection { glass.tintColor = .systemFill }
        return glass
    }
    #endif
    return UIBlurEffect(style: selection ? .systemUltraThinMaterial : .systemThinMaterial)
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

extension UIColor {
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
    private let selection: Bool
    private let interactive: Bool

    init(radius: CGFloat, selection: Bool = false, interactive: Bool = true) {
        self.interactive = interactive
        self.selection = selection
        super.init(effect: nil)
        // The tab stack supplies the moving lens frame. Only the outer bar uses constraints.
        translatesAutoresizingMaskIntoConstraints = selection
        layer.cornerRadius = radius
        layer.cornerCurve = .continuous
        clipsToBounds = true
        refreshMaterial()
        NotificationCenter.default.addObserver(self, selector: #selector(refreshMaterial), name: UIAccessibility.reduceTransparencyStatusDidChangeNotification, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func refreshMaterial() {
        let reduced = UIAccessibility.isReduceTransparencyEnabled
        effect = reduced ? nil : chromeGlassEffect(selection: selection, interactive: interactive)
        backgroundColor = reduced ? (selection ? .systemGray4 : .secondarySystemBackground) : .clear
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { return }
        #endif
        contentView.backgroundColor = selection && !reduced ? .systemFill : .clear
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    override func layoutSubviews() {
        super.layoutSubviews()
        onLayout?()
    }
}

/// Fallback for iOS releases without scroll edge interactions.
private final class FadingBlur: UIVisualEffectView {
    private let fade = CAGradientLayer()

    init(style: UIBlurEffect.Style = .systemUltraThinMaterial) {
        super.init(effect: UIBlurEffect(style: style))
        translatesAutoresizingMaskIntoConstraints = false
        isUserInteractionEnabled = false
        fade.colors = [UIColor.black.cgColor, UIColor.black.cgColor, UIColor.clear.cgColor]
        fade.locations = [0, 0.57, 1]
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

/// The page's own colour behind the title, once rows scroll under it. UIKit's soft edge blurs strongly behind the clock
/// but lightly behind the title, so a row's words could be read through it. It fades out below the bar, without a line.
private final class TitleWash: UIView {
    private let fade = CAGradientLayer()
    var color = UIColor.systemBackground { didSet { paint() } }

    init() {
        super.init(frame: .zero)
        translatesAutoresizingMaskIntoConstraints = false
        alpha = 0
        fade.opacity = 0
        fade.locations = [0, 0.7, 0.79, 0.89, 0.96, 1]
        layer.addSublayer(fade)
        paint()
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) is not used") }

    /// 0 while the page rests, so its scenery stays whole, up to 1 once it has moved a little.
    func show(_ amount: CGFloat) {
        let opacity = Float(min(1, max(0, amount)))
        if fade.opacity != opacity { withoutAnimation { fade.opacity = opacity } }
    }

    /// Taps always reach the page.
    override func point(inside point: CGPoint, with event: UIEvent?) -> Bool { false }

    override func layoutSubviews() {
        super.layoutSubviews()
        withoutAnimation { fade.frame = bounds }
    }

    private func paint() {
        let strength: [CGFloat] = [0.94, 0.94, 0.7, 0.32, 0.08, 0]
        withoutAnimation { fade.colors = strength.map { color.withAlphaComponent($0).cgColor } }
    }

    private func withoutAnimation(_ change: () -> Void) {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        change()
        CATransaction.commit()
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
        dot.layer.cornerRadius = 5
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

    // Buttons draw plain accent glyphs (owner, PR #512). The header groups
    // its actions in one shared glass capsule instead of a rimmed lens per
    // icon, which also replaced the accent with label colour. The 44pt hit
    // area stays; the dock and rail share one material.
    func configure(image: UIImage?, label: String?, showDot: Bool, tint: UIColor, textAction: Bool = false) {
        var style = UIButton.Configuration.plain()
        style.background = .clear()
        style.contentInsets = .zero
        style.image = image
        if textAction && image == nil { style.title = label }
        style.baseForegroundColor = tint
        configuration = style
        titleLabel?.adjustsFontSizeToFitWidth = true
        tintColor = tint
        accessibilityLabel = label
        dot.isHidden = !showDot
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
final class GlassChrome: NSObject, UITabBarDelegate {
    private weak var host: UIView?
    private let emit: ([String: Any]) -> Void
    private var accent = UIColor.systemGreen
    private var backTarget: String?

    private let topBar = ChromeTopBar()
    private var readsRightToLeft = false
    private let topBlur = FadingBlur()
    private let titleWash = TitleWash()
    private let backButton = ChromeButton(size: 44)
    private let titleLabel = UILabel()
    private let actionsStack = UIStackView()
    /// One capsule behind every header action, like a grouped iOS bar button.
    private let actionsGlass = GlassSurface(radius: 22)
    private var actionButtons: [ChromeButton] = []
    private var contentHeight: NSLayoutConstraint!
    private weak var pageScroll: UIScrollView?
    private var pageScrollWatch: NSKeyValueObservation?
    /// "none" until the web app describes a header: a loading screen has none and keeps its own edge.
    private var headerEdge: String? = "none"
    private var titleAfterBack: NSLayoutConstraint!
    private var titleAtEdge: NSLayoutConstraint!
    private var topLeft: NSLayoutConstraint!
    private var topRight: NSLayoutConstraint!
    private var topLeftAtMiddle: NSLayoutConstraint!
    private var topRightAtMiddle: NSLayoutConstraint!
    private var topHalf: String?
    private var railLeft: NSLayoutConstraint!
    private var railRight: NSLayoutConstraint!
    private var railOnRight = false
    /// Back and the page's buttons above the tabs, while a closed iPhone Duo keeps its bars at the side. The same two
    /// controls move here from the header: a second copy would double every VoiceOver entry.
    private let sideBar = ChromeTopBar()
    private let sideStack = UIStackView()
    private var buttonsAtSide = false
    private var headerButtonConstraints: [NSLayoutConstraint] = []
    private var sideButtonConstraints: [NSLayoutConstraint] = []
    private var actionInsets: [NSLayoutConstraint] = []
    private var railRegionTop: NSLayoutConstraint!
    private var railRegionBottom: NSLayoutConstraint!
    private var railRegionMiddle: NSLayoutConstraint!
    private var railRegionEnd: NSLayoutConstraint!
    private var sideTop: NSLayoutConstraint!

    private let bottomBar = UITabBar()
    /// UIKit always draws a 62pt tab capsule and has no height setting. Scaling the whole system bar evenly gives the
    /// owner's slimmer 54pt one with UIKit's material and touch tracking intact, and 47pt targets.
    private static let barScale: CGFloat = 0.87
    private static let barRise: CGFloat = 55 // UIKit's own size: from the bar's top edge to the bottom safe area
    private struct TabArtwork: Equatable {
        let normal: String?
        let selected: String?
        let original: Bool
    }
    private var tabArtwork: [TabArtwork] = []
    private let dockGlass = GlassSurface(radius: 27)
    private let dockStack = UIStackView()
    private let dockScroll = UIScrollView()
    private var bottomConstraints: [NSLayoutConstraint] = []
    private var railConstraints: [NSLayoutConstraint] = []
    private var railInSafeArea: [NSLayoutConstraint] = []
    private var bottomStackConstraints: [NSLayoutConstraint] = []
    private var railStackConstraints: [NSLayoutConstraint] = []
    private var railPlacement = false
    private let selection = GlassSurface(radius: 24, selection: true)
    private var tabButtons: [ChromeButton] = []
    private var activeTab = -1
    private var showSelection = false

    var railWidth: CGFloat { railPlacement ? railSpace : 0 }
    /// UIKit's own region for a side bar on an iPhone Duo; the glass sits in it instead of beside the safe area.
    var barRegion: CGRect? { didSet { placeRail() } }
    /// Room the side bar takes from the safe area's edge, with a gap before the content.
    private var railSpace: CGFloat {
        guard let host, let region = barRegion else { return 76 }
        let safe = host.safeAreaInsets
        // The region's own side: the web reply that moves the rail arrives a moment after UIKit's.
        let used = region.midX > host.bounds.midX ? host.bounds.width - region.minX - safe.right : region.maxX - safe.left
        return max(0, used + 8)
    }

    private func placeRail() {
        guard let host else { return }
        let safe = host.safeAreaInsets
        let left = barRegion.map { $0.minX - safe.left } ?? 6
        let right = barRegion.map { $0.maxX - (host.bounds.width - safe.right) } ?? -6
        let space = railPlacement ? railSpace : 0
        // Assign only changes: this also runs from layout.
        for (constraint, constant) in [(railLeft, left), (railRight, right),
                                       (topLeft, railOnRight ? 0 : space), (topRight, railOnRight ? -space : 0)] {
            if let constraint, constraint.constant != constant { constraint.constant = constant }
        }
        placeRailVertically()
    }

    /// On an iPhone Duo UIKit's region starts below the camera, so the tabs stay inside it. Closed, they rest at its
    /// end and the page's buttons at its start, so changing screen never moves a tab.
    private func placeRailVertically() {
        guard let host, let top = railRegionTop, let bottom = railRegionBottom, let middle = railRegionMiddle,
              let end = railRegionEnd, let sideTop else { return }
        var wanted: [NSLayoutConstraint] = railPlacement ? railInSafeArea : []
        var side = false
        if railPlacement, let region = barRegion {
            for constraint in [top, sideTop] where constraint.constant != region.minY { constraint.constant = region.minY }
            for constraint in [bottom, end] where constraint.constant != region.maxY { constraint.constant = region.maxY }
            if middle.constant != region.midY { middle.constant = region.midY }
            side = host.traitCollection.horizontalSizeClass == .compact
            wanted = side ? [top, end] : [top, bottom, middle]
        }
        movePageButtons(toSide: side)
        let all: [NSLayoutConstraint] = railInSafeArea + [top, bottom, middle, end]
        NSLayoutConstraint.deactivate(all.filter { item in item.isActive && !wanted.contains { $0 === item } })
        NSLayoutConstraint.activate(wanted.filter { !$0.isActive })
    }

    private func movePageButtons(toSide side: Bool) {
        guard side != buttonsAtSide else { return }
        buttonsAtSide = side
        titleAfterBack.isActive = false
        NSLayoutConstraint.deactivate(headerButtonConstraints + sideButtonConstraints)
        if side {
            for view in [backButton, actionsGlass] as [UIView] { view.removeFromSuperview() }
            placeSideButtons()
        } else {
            topBar.addSubview(backButton)
            topBar.addSubview(actionsGlass)
        }
        actionsStack.axis = side ? .vertical : .horizontal
        actionsGlass.layer.cornerRadius = side ? 31 : 22
        let insets: [CGFloat] = side ? [10, -10, 10, -10] : [0, 0, 4, -4]
        for (constraint, inset) in zip(actionInsets, insets) { constraint.constant = inset }
        NSLayoutConstraint.activate(side ? sideButtonConstraints : headerButtonConstraints)
        placeTitle()
    }

    /// The side stack holds only what the page shows. UIStackView collapses a hidden item by forcing its height to 0,
    /// which contradicts these controls' own 44pt: UIKit then drops layout rules for good and the buttons drift apart
    /// (hosted Duo run 51067458600).
    private func placeSideButtons() {
        guard buttonsAtSide else { return }
        let shown = ([backButton, actionsGlass] as [UIView]).filter { !$0.isHidden }
        for (index, view) in shown.enumerated() where sideStack.arrangedSubviews.firstIndex(of: view) != index {
            sideStack.insertArrangedSubview(view, at: index)
        }
    }

    private func setShown(_ view: UIView, _ shown: Bool) {
        if buttonsAtSide && !shown { view.removeFromSuperview() }
        view.isHidden = !shown
    }

    /// The title follows Back in the header and starts at the edge when Back is absent or at the side.
    private func placeTitle() {
        let afterBack = !backButton.isHidden && !buttonsAtSide
        guard titleAfterBack.isActive != afterBack || titleAtEdge.isActive == afterBack else { return }
        NSLayoutConstraint.deactivate([afterBack ? titleAtEdge : titleAfterBack])
        NSLayoutConstraint.activate([afterBack ? titleAfterBack : titleAtEdge])
    }

    /// Where the side controls ended up, for the simulator's geometry report.
    var sideFrames: [CGRect] {
        guard railPlacement else { return [] }
        return [dockGlass.frame] + (buttonsAtSide ? [sideBar.frame] : [])
    }

    var topBarHeight: CGFloat { contentHeight.constant + 6 }

    init(host: UIView, scrollView: UIScrollView?, emit: @escaping ([String: Any]) -> Void) {
        self.host = host
        self.emit = emit
        self.pageScroll = scrollView
        super.init()
        buildTopBar(in: host)
        buildDock(in: host)
        #if compiler(>=6.2)
        if #available(iOS 26.0, *), let scrollView {
            // UIKit samples the WKWebView's real scrolling surface. Do not
            // stack a second material or a fake opaque footer under the bar.
            let headerEdge = UIScrollEdgeElementContainerInteraction()
            headerEdge.scrollView = scrollView
            headerEdge.edge = .top
            topBar.addInteraction(headerEdge)
            // WebKit switches to a hard edge over fixed content such as the
            // scenery, which draws a line under the header.
            scrollView.topEdgeEffect.style = .soft
            scrollView.bottomEdgeEffect.style = .soft
            topBlur.isHidden = true
            let footerEdge = UIScrollEdgeElementContainerInteraction()
            footerEdge.scrollView = scrollView
            footerEdge.edge = .bottom
            bottomBar.addInteraction(footerEdge)
        }
        #endif
        pageScrollWatch = scrollView?.observe(\.contentOffset) { [weak self] _, _ in self?.updateHeaderEdge() }
        updateHeaderEdge()
        updateTypography()
        NotificationCenter.default.addObserver(self, selector: #selector(updateTypography), name: UIContentSizeCategory.didChangeNotification, object: nil)
        NotificationCenter.default.addObserver(self, selector: #selector(updateTypography), name: UIAccessibility.boldTextStatusDidChangeNotification, object: nil)
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    @objc private func updateTypography() {
        let headline = UIFont.preferredFont(forTextStyle: .headline)
        let rounded = headline.fontDescriptor.withDesign(.rounded) ?? headline.fontDescriptor
        titleLabel.font = UIFont(descriptor: rounded, size: 0)
        contentHeight.constant = max(48, titleLabel.font.lineHeight + 12)
        host?.setNeedsLayout()
    }

    /// UIKit softens whatever lies under the bar even before anyone scrolls. "scroll" waits until the page moves; "none"
    /// is for a page whose own header stays pinned there, like Home's, and for a loading screen, which has no header.
    private func updateHeaderEdge() {
        guard let pageScroll else { return }
        let moved = pageScroll.contentOffset.y + pageScroll.adjustedContentInset.top
        let resting = moved <= 4
        let clear = headerEdge == "none" || (headerEdge == "scroll" && resting)
        // Only a page with a title needs the wash; Home keeps its own header.
        titleWash.show(headerEdge == nil ? (moved - 4) / 20 : 0)
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            if pageScroll.topEdgeEffect.isHidden != clear { pageScroll.topEdgeEffect.isHidden = clear }
            return
        }
        #endif
        if topBlur.isHidden != clear { topBlur.isHidden = clear }
    }

    /// The lower edge comes and goes with the tab bar. An ordinary sheet only fades the bar out, so the page behind it
    /// keeps its edge; a loading screen or lock has no bar to soften for.
    private func updateFooterEdge(barHidden: Bool, fade: Bool) {
        #if compiler(>=6.2)
        guard #available(iOS 26.0, *), let pageScroll, !barHidden || !fade else { return }
        if pageScroll.bottomEdgeEffect.isHidden != barHidden { pageScroll.bottomEdgeEffect.isHidden = barHidden }
        #endif
    }

    // MARK: Layout

    private func buildTopBar(in host: UIView) {
        topBar.translatesAutoresizingMaskIntoConstraints = false
        topBar.alpha = 0
        // Below the bar, not inside it, so UIKit does not shape its edge around it.
        host.addSubview(titleWash)
        host.addSubview(topBar)
        topBar.addSubview(topBlur)
        topBar.addSubview(backButton)
        topBar.addSubview(titleLabel)
        topBar.addSubview(actionsGlass)
        actionsGlass.contentView.addSubview(actionsStack)

        titleLabel.translatesAutoresizingMaskIntoConstraints = false
        titleLabel.adjustsFontForContentSizeCategory = true
        titleLabel.adjustsFontSizeToFitWidth = true
        titleLabel.minimumScaleFactor = 0.8
        titleLabel.accessibilityTraits = .header
        titleLabel.accessibilityIdentifier = "movo.chrome.title"

        actionsStack.translatesAutoresizingMaskIntoConstraints = false
        actionsStack.axis = .horizontal
        actionsStack.spacing = 0

        backButton.addTarget(self, action: #selector(tapBack), for: .touchUpInside)
        backButton.accessibilityIdentifier = "movo.chrome.back"

        let content = UILayoutGuide()
        topBar.addLayoutGuide(content)
        contentHeight = content.heightAnchor.constraint(equalToConstant: 48)
        topLeft = topBar.leftAnchor.constraint(equalTo: host.safeAreaLayoutGuide.leftAnchor)
        topRight = topBar.rightAnchor.constraint(equalTo: host.safeAreaLayoutGuide.rightAnchor)
        topLeftAtMiddle = topBar.leftAnchor.constraint(equalTo: host.centerXAnchor)
        topRightAtMiddle = topBar.rightAnchor.constraint(equalTo: host.centerXAnchor)
        titleAfterBack = titleLabel.leadingAnchor.constraint(equalTo: backButton.trailingAnchor, constant: 12)
        titleAtEdge = titleLabel.leadingAnchor.constraint(equalTo: topBar.leadingAnchor, constant: 20)
        NSLayoutConstraint.activate([
            topBar.topAnchor.constraint(equalTo: host.topAnchor),
            topLeft, topRight,
            content.topAnchor.constraint(equalTo: host.safeAreaLayoutGuide.topAnchor),
            contentHeight,
            content.leadingAnchor.constraint(equalTo: topBar.leadingAnchor),
            content.trailingAnchor.constraint(equalTo: topBar.trailingAnchor),
            topBar.bottomAnchor.constraint(equalTo: content.bottomAnchor, constant: 6),

            titleWash.topAnchor.constraint(equalTo: topBar.topAnchor),
            titleWash.leadingAnchor.constraint(equalTo: topBar.leadingAnchor),
            titleWash.trailingAnchor.constraint(equalTo: topBar.trailingAnchor),
            titleWash.bottomAnchor.constraint(equalTo: topBar.bottomAnchor, constant: 20),

            topBlur.topAnchor.constraint(equalTo: topBar.topAnchor),
            topBlur.leadingAnchor.constraint(equalTo: topBar.leadingAnchor),
            topBlur.trailingAnchor.constraint(equalTo: topBar.trailingAnchor),
            topBlur.bottomAnchor.constraint(equalTo: topBar.bottomAnchor),

            titleLabel.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            titleLabel.trailingAnchor.constraint(lessThanOrEqualTo: topBar.trailingAnchor, constant: -16),
            titleAtEdge
        ])
        headerButtonConstraints = [
            backButton.leadingAnchor.constraint(equalTo: topBar.leadingAnchor, constant: 16),
            backButton.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            titleLabel.trailingAnchor.constraint(lessThanOrEqualTo: actionsGlass.leadingAnchor, constant: -10),
            actionsGlass.trailingAnchor.constraint(equalTo: topBar.trailingAnchor, constant: -16),
            actionsGlass.centerYAnchor.constraint(equalTo: content.centerYAnchor)
        ]
        // Both controls keep these in either place: top, bottom, leading, trailing.
        actionInsets = [
            actionsStack.topAnchor.constraint(equalTo: actionsGlass.contentView.topAnchor),
            actionsStack.bottomAnchor.constraint(equalTo: actionsGlass.contentView.bottomAnchor),
            actionsStack.leadingAnchor.constraint(equalTo: actionsGlass.contentView.leadingAnchor, constant: 4),
            actionsStack.trailingAnchor.constraint(equalTo: actionsGlass.contentView.trailingAnchor, constant: -4)
        ]
        NSLayoutConstraint.activate(headerButtonConstraints + actionInsets)
    }

    private func buildDock(in host: UIView) {
        dockGlass.alpha = 0
        host.addSubview(dockGlass)
        // Keep the system bar outside the clipped glass used by the rail.
        // UIKit owns the material, lifted selection, pointer and touch tracking.
        bottomBar.translatesAutoresizingMaskIntoConstraints = false
        bottomBar.accessibilityIdentifier = "movo.chrome.bottom"
        bottomBar.itemPositioning = .fill
        bottomBar.unselectedItemTintColor = .secondaryLabel
        bottomBar.delegate = self
        bottomBar.alpha = 0
        bottomBar.isHidden = true
        host.addSubview(bottomBar)
        // `full` is the bar at UIKit's own size, which it keeps for layout. `footer` is what the scaled bar covers on
        // screen, resting on the same bottom edge.
        let full = UILayoutGuide()
        let footer = UILayoutGuide()
        host.addLayoutGuide(full)
        host.addLayoutGuide(footer)
        bottomBar.transform = CGAffineTransform(scaleX: Self.barScale, y: Self.barScale)
        NSLayoutConstraint.activate([
            // Give UIKit the real bottom inset exactly once on rotation and resizing.
            full.topAnchor.constraint(equalTo: host.safeAreaLayoutGuide.bottomAnchor, constant: -Self.barRise),
            full.bottomAnchor.constraint(equalTo: host.bottomAnchor),
            footer.leadingAnchor.constraint(equalTo: host.safeAreaLayoutGuide.leadingAnchor),
            footer.trailingAnchor.constraint(equalTo: host.safeAreaLayoutGuide.trailingAnchor),
            footer.bottomAnchor.constraint(equalTo: host.bottomAnchor),
            footer.heightAnchor.constraint(equalTo: full.heightAnchor, multiplier: Self.barScale),
            bottomBar.centerXAnchor.constraint(equalTo: footer.centerXAnchor),
            bottomBar.centerYAnchor.constraint(equalTo: footer.centerYAnchor),
            bottomBar.widthAnchor.constraint(equalTo: footer.widthAnchor, multiplier: 1 / Self.barScale),
            bottomBar.heightAnchor.constraint(equalTo: full.heightAnchor)
        ])
        dockScroll.translatesAutoresizingMaskIntoConstraints = false
        dockScroll.delaysContentTouches = false
        dockScroll.showsHorizontalScrollIndicator = false
        dockScroll.showsVerticalScrollIndicator = false
        dockScroll.contentInsetAdjustmentBehavior = .never
        dockGlass.contentView.addSubview(dockScroll)
        dockScroll.addSubview(dockStack)
        dockStack.translatesAutoresizingMaskIntoConstraints = false
        dockStack.axis = .horizontal
        dockStack.distribution = .fillEqually
        selection.layer.cornerCurve = .circular
        selection.isUserInteractionEnabled = false
        selection.accessibilityElementsHidden = true
        updateDockShape()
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
            fittingRail
        ]
        railInSafeArea = [
            dockGlass.centerYAnchor.constraint(equalTo: host.safeAreaLayoutGuide.centerYAnchor),
            dockGlass.topAnchor.constraint(greaterThanOrEqualTo: host.safeAreaLayoutGuide.topAnchor, constant: 8),
            dockGlass.bottomAnchor.constraint(lessThanOrEqualTo: host.safeAreaLayoutGuide.bottomAnchor, constant: -8)
        ]
        railRegionTop = dockGlass.topAnchor.constraint(greaterThanOrEqualTo: host.topAnchor)
        railRegionBottom = dockGlass.bottomAnchor.constraint(lessThanOrEqualTo: host.topAnchor)
        railRegionMiddle = dockGlass.centerYAnchor.constraint(equalTo: host.topAnchor)
        railRegionEnd = dockGlass.bottomAnchor.constraint(equalTo: host.topAnchor)
        buildSideBar(in: host)
        // 54pt shell, 46pt targets and a 48pt selection. Preserve the rail insets.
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

    private func buildSideBar(in host: UIView) {
        sideBar.translatesAutoresizingMaskIntoConstraints = false
        sideBar.alpha = 0
        host.addSubview(sideBar)
        sideStack.translatesAutoresizingMaskIntoConstraints = false
        sideStack.axis = .vertical
        sideStack.alignment = .center
        sideStack.spacing = 8
        sideBar.addSubview(sideStack)
        sideTop = sideBar.topAnchor.constraint(equalTo: host.topAnchor)
        let empty = sideStack.heightAnchor.constraint(equalToConstant: 0)
        empty.priority = .fittingSizeLevel
        NSLayoutConstraint.activate([
            sideTop, empty,
            sideBar.centerXAnchor.constraint(equalTo: dockGlass.centerXAnchor),
            sideBar.widthAnchor.constraint(equalToConstant: 64),
            sideStack.topAnchor.constraint(equalTo: sideBar.topAnchor),
            sideStack.bottomAnchor.constraint(equalTo: sideBar.bottomAnchor),
            sideStack.leadingAnchor.constraint(equalTo: sideBar.leadingAnchor),
            sideStack.trailingAnchor.constraint(equalTo: sideBar.trailingAnchor)
        ])
        // A short region makes the tabs scroll rather than run under these buttons.
        sideButtonConstraints = [dockGlass.topAnchor.constraint(greaterThanOrEqualTo: sideBar.bottomAnchor, constant: 8)]
    }

    // MARK: Updates from the web app

    func apply(theme: String?, accent hex: String?, top: JSObject?, dock: JSObject?) {
        if let theme = theme {
            let style: UIUserInterfaceStyle = theme == "system" ? .unspecified : theme == "dark" ? .dark : .light
            topBar.overrideUserInterfaceStyle = style
            sideBar.overrideUserInterfaceStyle = style
            bottomBar.overrideUserInterfaceStyle = style
            dockGlass.overrideUserInterfaceStyle = style
            host?.window?.overrideUserInterfaceStyle = style // status bar, keyboard and pickers follow MOVO's theme
        }
        if let color = UIColor(hex: hex) { accent = color }
        if let direction = dock?["direction"] as? String { applyDirection(rtl: direction == "rtl") }
        if let top = top { applyTop(top) }
        if let dock = dock { applyDock(dock) }
    }

    /// MOVO's language can differ from the phone's. UIKit does not pass this attribute on to subviews, so without
    /// setting each one an Arabic MOVO on an English iPhone kept Back on the left and the actions on the right.
    private func applyDirection(rtl: Bool) {
        readsRightToLeft = rtl
        let direction: UISemanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        host?.semanticContentAttribute = direction
        let views: [UIView] = [topBar, topBlur, backButton, titleLabel, actionsGlass, actionsGlass.contentView, actionsStack]
        for view in views where view.semanticContentAttribute != direction { view.semanticContentAttribute = direction }
    }

    private func applyTop(_ top: JSObject) {
        // An open iPhone Duo shows a list beside its detail: the bar covers only the page's half.
        let half = top["half"] as? String
        if half != topHalf {
            topHalf = half
            NSLayoutConstraint.deactivate([topLeft, topRight, topLeftAtMiddle, topRightAtMiddle])
            NSLayoutConstraint.activate([half == "right" ? topLeftAtMiddle : topLeft, half == "left" ? topRightAtMiddle : topRight])
        }
        for bar in [titleWash, topBar, sideBar] as [UIView] {
            setVisible(bar, !flag(top["hidden"]), fade: (top["transition"] as? String) == "fade")
        }
        titleWash.color = (top["page"] as? String).flatMap { UIColor(hex: $0) } ?? .systemBackground
        headerEdge = top["edge"] as? String
        updateHeaderEdge()
        titleLabel.text = top["title"] as? String ?? ""
        titleLabel.textColor = .label
        let ink = (top["ink"] as? String).flatMap { UIColor(hex: $0) } ?? accent
        let hasBack = flag(top["back"])
        backTarget = hasBack ? top["backTarget"] as? String : nil
        setShown(backButton, hasBack)
        placeTitle()
        backButton.configure(image: UIImage(systemName: readsRightToLeft ? "chevron.right" : "chevron.left") ?? chromeImage(top["backIcon"] as? String), label: top["backLabel"] as? String ?? "Back", showDot: false, tint: ink)

        backButton.isEnabled = !flag(top["backDisabled"])

        let actions = (top["actions"] as? JSArray ?? []).compactMap { $0 as? JSObject }
        // Remove spare fixed-width cells so the stack never tries to collapse a 44pt target.
        while actionButtons.count > actions.count { actionButtons.removeLast().removeFromSuperview() }
        while actionButtons.count < actions.count {
            let button = ChromeButton(size: 44)
            button.tag = actionButtons.count
            button.addTarget(self, action: #selector(tapAction(_:)), for: .touchUpInside)
            actionButtons.append(button)
            actionsStack.addArrangedSubview(button)
        }
        for (index, button) in actionButtons.enumerated() {
            let action = actions[index]
            button.isEnabled = !flag(action["disabled"])
            button.configure(image: chromeImage(action["icon"] as? String), label: action["label"] as? String,
                             showDot: flag(action["dot"]), tint: ink, textAction: true)
            button.updateBell(action["pulse"] as? String)
            button.accessibilityIdentifier = "movo.chrome.action." + (action["label"] as? String ?? "")
        }
        actionsStack.isHidden = actions.isEmpty
        setShown(actionsGlass, !actions.isEmpty)
        placeSideButtons()
    }

    private func applyDock(_ dock: JSObject) {
        let rtl = (dock["direction"] as? String) == "rtl"
        let placement = dock["placement"] as? String
        let vertical = placement == "leading" || placement == "left" || placement == "right"
        // Physical left and right edges stay put when labels switch reading direction.
        let right = placement == "right" || (placement == "leading" && rtl)
        if vertical != railPlacement || right != railOnRight {
            NSLayoutConstraint.deactivate([railLeft, railRight])
            NSLayoutConstraint.deactivate(bottomConstraints + bottomStackConstraints + railConstraints + railInSafeArea + railStackConstraints)
            railPlacement = vertical
            railOnRight = right
            updateDockShape()
            dockStack.axis = vertical ? .vertical : .horizontal
            dockStack.spacing = vertical ? 6 : 0
            dockStack.distribution = vertical ? .fill : .fillEqually
            placeRail()
            if vertical {
                NSLayoutConstraint.activate(railConstraints + railStackConstraints)
                if right { railRight.isActive = true } else { railLeft.isActive = true }
            } else {
                NSLayoutConstraint.activate(bottomConstraints + bottomStackConstraints)
            }
            dockScroll.setContentOffset(.zero, animated: false)
        }
        let tabs = (dock["tabs"] as? JSArray ?? []).compactMap { $0 as? JSObject }
        let hidden = flag(dock["hidden"])
        let systemBar: Bool
        if #available(iOS 26.0, *), !vertical, tabs.count == 5,
           let host, host.safeAreaLayoutGuide.layoutFrame.width >= 5 * 44 + 44 {
            systemBar = true
        } else {
            // Preserve the scrollable fallback for exceptionally narrow panes,
            // earlier OS versions and the existing iPad side rail.
            systemBar = false
        }
        bottomBar.isHidden = !systemBar
        dockGlass.isHidden = systemBar
        let fade = (dock["transition"] as? String) == "fade"
        updateFooterEdge(barHidden: hidden, fade: fade)
        setVisible(bottomBar, systemBar && !hidden, fade: fade)
        setVisible(dockGlass, !systemBar && !hidden, fade: fade)
        // Keep the last complete images during the fade. The bridge skips
        // rasterizing the hidden dock while a sheet or the guide is open.
        guard !hidden else { return }
        let active = number(dock["active"])
        if systemBar {
            applyBottomBar(tabs, active: active, rtl: rtl)
            return
        }
        // An open iPhone Duo has seven items and a closed one five. Remove the spare ones, as the header does: hiding
        // them in the stack contradicts their 44pt.
        while tabButtons.count > tabs.count { tabButtons.removeLast().removeFromSuperview() }
        while tabButtons.count < tabs.count {
            let button = ChromeButton(size: 50, flexible: true)
            button.tag = tabButtons.count
            button.addTarget(self, action: #selector(tapTab(_:)), for: .touchUpInside)
            tabButtons.append(button)
            dockStack.addArrangedSubview(button)
        }
        for (index, button) in tabButtons.enumerated() {
            let tab = tabs[index]
            button.isEnabled = !flag(tab["disabled"])
            let isActive = index == active
            // The Plus takes the same system tint as the tabs around it.
            let template = flag(tab["quickAdd"]) || !flag(tab["original"])
            let icon = chromeImage((isActive ? tab["iconActive"] : tab["icon"]) as? String ?? tab["icon"] as? String, template: template)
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

    /// The same picture, larger by the factor the bar shrinks it, so icons keep their size and stay pixel-sharp.
    private func barImage(_ image: UIImage?) -> UIImage? {
        guard let image, let pixels = image.cgImage else { return image }
        return UIImage(cgImage: pixels, scale: image.scale * Self.barScale, orientation: image.imageOrientation)
            .withRenderingMode(image.renderingMode)
    }

    private func applyBottomBar(_ tabs: [JSObject], active: Int, rtl: Bool) {
        // A bridge refresh can arrive mid-gesture. Retain the actual tab items
        // and avoid restarting UIKit's tracking when nothing has changed.
        if bottomBar.items?.count != tabs.count {
            bottomBar.items = tabs.indices.map { index in
                let item = UITabBarItem(title: nil, image: nil, selectedImage: nil)
                item.tag = index
                return item
            }
            tabArtwork.removeAll()
        }
        guard let items = bottomBar.items else { return }
        let direction: UISemanticContentAttribute = rtl ? .forceRightToLeft : .forceLeftToRight
        if bottomBar.semanticContentAttribute != direction { bottomBar.semanticContentAttribute = direction }
        if bottomBar.tintColor != accent { bottomBar.tintColor = accent }
        var artwork: [TabArtwork] = []
        for (index, tab) in tabs.enumerated() {
            let item = items[index]
            let label = tab["label"] as? String ?? ""
            let badge = flag(tab["badge"]) ? "" : nil
            let enabled = !flag(tab["disabled"])
            let images = TabArtwork(normal: tab["icon"] as? String, selected: tab["iconActive"] as? String,
                                    original: flag(tab["original"]))
            artwork.append(images)
            if !tabArtwork.indices.contains(index) || tabArtwork[index] != images {
                item.image = barImage(chromeImage(images.normal, template: !images.original))
                item.selectedImage = barImage(chromeImage(images.selected, template: !images.original)) ?? item.image
            }
            if item.accessibilityLabel != label {
                item.accessibilityLabel = label
                item.accessibilityIdentifier = "movo.chrome.tab." + label
            }
            if item.isEnabled != enabled { item.isEnabled = enabled }
            if item.badgeValue != badge { item.badgeValue = badge }
        }
        tabArtwork = artwork
        let selected = items.indices.contains(active) ? items[active] : nil
        if bottomBar.selectedItem !== selected { bottomBar.selectedItem = selected }
    }

    func tabBar(_ tabBar: UITabBar, didSelect item: UITabBarItem) {
        guard tabBar === bottomBar, !tabBar.isHidden, tabBar.isUserInteractionEnabled,
              item.isEnabled, tabBar.items?.contains(where: { $0 === item }) == true else { return }
        emit(["kind": "tab", "index": item.tag, "label": item.accessibilityLabel ?? ""])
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
    }

    private func placeSelection(animated: Bool) {
        guard showSelection, activeTab >= 0, activeTab < tabButtons.count else {
            selection.isHidden = true
            return
        }
        // The larger bottom lens extends beyond the buttons' scroll view.
        // Put its material behind that view so the glyphs have an independent
        // foreground. Keep the lens with the buttons when they can scroll.
        let scrolls = railPlacement || dockStack.bounds.width > dockScroll.bounds.width + 0.5
        let parent: UIView = scrolls ? dockScroll : dockGlass.contentView
        let movedParent = selection.superview !== parent
        if movedParent {
            parent.insertSubview(selection, belowSubview: scrolls ? dockStack : dockScroll)
        }
        let button = tabButtons[activeTab]
        let frame = dockStack.convert(button.frame, to: parent)
            .insetBy(dx: railPlacement ? 4 : -3, dy: railPlacement ? 4 : -1)
        let glide = animated && !movedParent && !selection.isHidden && !selection.frame.isEmpty && !UIAccessibility.isReduceMotionEnabled
        selection.isHidden = false
        let update = {
            self.selection.frame = frame
            self.selection.layer.cornerRadius = min(frame.width, frame.height) / 2
        }
        if glide {
            UIView.animate(withDuration: 0.32, delay: 0, options: [.curveEaseOut, .beginFromCurrentState], animations: update)
        } else {
            update()
        }
    }

    private func setVisible(_ view: UIView, _ visible: Bool, fade: Bool = false) {
        // Taps and VoiceOver leave a bar at once; only its alpha follows the transition.
        view.isUserInteractionEnabled = visible
        view.accessibilityElementsHidden = !visible
        if !visible {
            // An ordinary sheet (transaction details) fades the bars with its own entrance instead of blinking
            // them out (Build 1.0.25 feedback). Launch, auth, lock, setup and recovery still hide at once, so no
            // ghost image survives them, and Reduce Motion always hides at once.
            if fade, !UIAccessibility.isReduceMotionEnabled, view.alpha > 0 {
                UIView.animate(withDuration: 0.2, delay: 0, options: [.curveEaseOut, .beginFromCurrentState]) { view.alpha = 0 }
                return
            }
            view.layer.removeAllAnimations()
            view.alpha = 0
            return
        }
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
