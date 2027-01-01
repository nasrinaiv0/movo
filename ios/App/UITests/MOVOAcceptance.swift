import XCTest
import Foundation
import UIKit

// Disposable CI simulator, no sign-in, no real user records or financial writes.
final class MOVOAcceptance: XCTestCase {
    @MainActor
    @discardableResult
    private func attach(_ name: String, screenshot: XCUIScreenshot? = nil) -> XCUIScreenshot {
        let screenshot = screenshot ?? XCUIScreen.main.screenshot()
        let shot = XCTAttachment(screenshot: screenshot)
        shot.name = name
        shot.lifetime = .keepAlways
        add(shot)
        return screenshot
    }

    /// The loading screen as iOS draws it. A person checks that nothing pale lies over its top edge.
    /// WebKit shows plain white until its first frame, for seconds on a busy simulator, so wait for that frame first.
    @MainActor
    private func attachLoading(_ name: String) {
        guard UIDevice.current.userInterfaceIdiom == .phone else { return }
        let started = ProcessInfo.processInfo.systemUptime
        var frame = XCUIScreen.main.screenshot()
        while !isDrawn(frame), ProcessInfo.processInfo.systemUptime - started < 30 {
            Thread.sleep(forTimeInterval: 0.05)
            frame = XCUIScreen.main.screenshot()
        }
        print("MOVO first drawn frame after \(ProcessInfo.processInfo.systemUptime - started)s, drawn \(isDrawn(frame))")
        attach("\(name)-1", screenshot: frame)
        for number in 2...6 {
            Thread.sleep(forTimeInterval: 0.2)
            attach("\(name)-\(number)")
        }
    }

    /// Anything darker than white below the clock. The light loading screen is #f5f5f8.
    private func isDrawn(_ screenshot: XCUIScreenshot) -> Bool {
        let width = 40, height = 80
        guard let image = screenshot.image.cgImage,
              let pixels = try? grayscale(image, width: width, height: height) else { return false }
        return pixels.dropFirst(width * height / 8).contains { $0 < 250 }
    }

    private func grayscale(_ image: CGImage, width: Int, height: Int) throws -> [UInt8] {
        var pixels = [UInt8](repeating: 0, count: width * height)
        try pixels.withUnsafeMutableBytes { buffer in
            let context = try XCTUnwrap(CGContext(data: buffer.baseAddress, width: width, height: height,
                                                 bitsPerComponent: 8, bytesPerRow: width,
                                                 space: CGColorSpaceCreateDeviceGray(),
                                                 bitmapInfo: CGImageAlphaInfo.none.rawValue))
            context.draw(image, in: CGRect(x: 0, y: 0, width: CGFloat(width), height: CGFloat(height)))
        }
        return pixels
    }

    // Ignore isolated bright/dark pixels and support either appearance.
    private func hasVisibleInk(_ pixels: [UInt8]) -> Bool {
        guard pixels.count >= 24 else { return false }
        let values = pixels.sorted()
        return Int(values[values.count - 12]) - Int(values[11]) > 48
    }

    func testGuideLabelContrast() {
        let light = [UInt8](repeating: 235, count: 120)
        let dark = [UInt8](repeating: 42, count: 120)
        XCTAssertTrue(hasVisibleInk(light + dark.prefix(12)))
        XCTAssertTrue(hasVisibleInk(dark + light.prefix(12)))
        XCTAssertFalse(hasVisibleInk(light + dark.prefix(11)))
        XCTAssertFalse(hasVisibleInk(dark))
        XCTAssertFalse(hasVisibleInk([]))
    }

    /// WebKit can publish Get started while the loading placeholders are still
    /// onscreen. Keep the very frame whose label passed the contrast check.
    @MainActor
    private func visibleGuide(_ frame: CGRect, screen: CGRect) throws -> XCUIScreenshot? {
        guard !frame.isEmpty, screen.contains(frame) else { return nil }
        let shot = XCUIScreen.main.screenshot()
        let image = try XCTUnwrap(shot.image.cgImage)
        let scale = CGFloat(image.width) / screen.width
        let center = frame.insetBy(dx: frame.width * 0.19, dy: frame.height * 0.24)
            .offsetBy(dx: -screen.minX, dy: -screen.minY)
            .applying(CGAffineTransform(scaleX: scale, y: scale))
        guard let label = image.cropping(to: center) else { return nil }
        return hasVisibleInk(try grayscale(label, width: 96, height: 24)) ? shot : nil
    }

    /// Empty tabs still respond to taps. Check ink inside each glyph area
    /// on the same screen capture we keep, away from the glass rim and badge.
    @MainActor
    private func checkDockIcons(_ tabs: [CGRect], in shot: XCUIScreenshot, screen: CGRect) throws {
        let image = try XCTUnwrap(shot.image.cgImage)
        XCTAssertFalse(screen.isEmpty)
        let scale = CGFloat(image.width) / screen.width
        for (index, tab) in tabs.enumerated() {
            let box = CGRect(x: (tab.midX - screen.minX - 14) * scale, y: (tab.midY - screen.minY - 14) * scale,
                             width: 28 * scale, height: 28 * scale)
            let glyph = try XCTUnwrap(image.cropping(to: box))
            let pixels = try grayscale(glyph, width: 28, height: 28)
            XCTAssertTrue(hasVisibleInk(pixels), "Missing icon in native tab \(index) at \(tab)")
        }
    }

    private func welcomeContrast(_ pixels: [UInt8]) -> Bool {
        pixels.filter { $0 < 64 }.count > 12 && pixels.filter { $0 > 191 }.count > 12
    }

    func testWelcomeTitleContrast() {
        let dark = [UInt8](repeating: 63, count: 13)
        let light = [UInt8](repeating: 192, count: 13)
        XCTAssertTrue(welcomeContrast(dark + light))
        XCTAssertFalse(welcomeContrast(Array(dark.dropLast()) + light))
        XCTAssertFalse(welcomeContrast(dark + Array(light.dropLast())))
        XCTAssertFalse(welcomeContrast([UInt8](repeating: 128, count: 128 * 24)))
    }

    // Accessibility can expose both buttons during the entrance fade. Require
    // both titles to pass on one frame and keep that exact frame for review.
    @MainActor
    private func checkWelcomeTitles(_ app: XCUIApplication, initial: GuestButtons,
                                    screen: CGRect, overallDeadline: TimeInterval) throws -> Bool {
        let deadline = min(overallDeadline, ProcessInfo.processInfo.systemUptime + 10)
        guard !screen.isEmpty else { return false }
        // The snapshot that found Skip has both frames. Four live existence
        // and frame queries cost more than the entire budget on a busy Mac.
        var frames = initial.welcomeFrames
        repeat {
            let shot = XCUIScreen.main.screenshot()
            let image = try XCTUnwrap(shot.image.cgImage)
            let scale = CGFloat(image.width) / screen.width
            let visible = try frames.map { frame -> Bool in
                guard !frame.isEmpty, screen.contains(frame) else { return false }
                let center = frame.insetBy(dx: frame.width * 0.30, dy: frame.height * 0.25)
                    .offsetBy(dx: -screen.minX, dy: -screen.minY)
                    .applying(CGAffineTransform(scaleX: scale, y: scale))
                guard let crop = image.cropping(to: center) else { return false }
                return welcomeContrast(try grayscale(crop, width: 128, height: 24))
            }
            let expired = ProcessInfo.processInfo.systemUptime >= deadline
            if !expired && visible.allSatisfy({ $0 }) {
                attach("MOVO-welcome", screenshot: shot)
                return true
            }
            if !expired { Thread.sleep(forTimeInterval: 0.25) }
            guard ProcessInfo.processInfo.systemUptime < deadline else {
                attach("MOVO-welcome-timeout", screenshot: shot)
                print("Welcome contrast [Sign up, Sign in] \(visible), frames \(frames)")
                return false
            }
            frames = guestButtons(in: try app.snapshot()).welcomeFrames
        } while true
    }

    @MainActor
    private func tapIfVisible(_ element: XCUIElement, timeout: TimeInterval = 2, whileCurrent: () -> Bool = { true }) -> Bool {
        let deadline = Date().addingTimeInterval(timeout)
        repeat {
            guard whileCurrent() else { return false }
            if element.exists && element.isHittable && element.isEnabled {
                guard whileCurrent() else { return false }
                element.tap()
                return true
            }
            if Date() >= deadline { return false }
            Thread.sleep(forTimeInterval: 0.25)
        } while Date() < deadline
        return false
    }

    /// Waits until an element stops moving. A tap that lands while the web view is still decelerating after a
    /// swipe stops the scroll instead of pressing the control underneath it.
    @MainActor
    private func waitForSteadyFrame(_ element: XCUIElement, timeout: TimeInterval = 3) {
        let deadline = Date().addingTimeInterval(timeout)
        var last = element.exists ? element.frame : CGRect.zero
        while Date() < deadline {
            Thread.sleep(forTimeInterval: 0.3)
            let current = element.exists ? element.frame : CGRect.zero
            if current == last && current != CGRect.zero { return }
            last = current
        }
    }

    /// What the first run was showing when Menu never became usable, printed last so the CI log tail keeps it.
    @MainActor
    private func firstRunSummary(_ app: XCUIApplication, web: XCUIElement, menu: XCUIElementQuery) -> String {
        func labels(_ query: XCUIElementQuery, _ limit: Int) -> String {
            let items = query.allElementsBoundByIndex.prefix(limit).map { "'\($0.label)'" }.filter { $0 != "''" }
            return items.isEmpty ? "none" : items.joined(separator: " ")
        }
        let menus = menu.allElementsBoundByIndex.map { element in
            "[\(element.identifier.isEmpty ? "-" : element.identifier) exists=\(element.exists) enabled=\(element.isEnabled) hittable=\(element.isHittable) \(element.frame)]"
        }
        return """
        MOVO first-run summary (guest navigation not ready)
          App state: \(app.state.rawValue) WebView exists=\(web.exists)
          Menu controls: \(menus.isEmpty ? "none" : menus.joined(separator: " "))
          Web texts: \(labels(web.staticTexts, 14))
          Web buttons: \(labels(web.buttons, 14))
          Native chrome buttons: \(labels(app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "movo.chrome.")), 10))
        """
    }

    /// A short summary printed after the full tree: the CI log keeps only its last lines, which cut off the top bar.
    @MainActor
    private func chromeSummary(_ app: XCUIApplication, title: String) -> String {
        func describe(_ query: XCUIElementQuery) -> String {
            let items = query.allElementsBoundByIndex.prefix(8).map { element in
                "[\(element.identifier.isEmpty ? "-" : element.identifier) '\(element.label)' \(element.frame) hittable=\(element.isHittable)]"
            }
            return items.isEmpty ? "none" : items.joined(separator: " ")
        }
        return """
        MOVO chrome summary (\(title))
          Back buttons: \(describe(app.buttons.matching(NSPredicate(format: "label == %@", "Back"))))
          Native chrome buttons: \(describe(app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "movo.chrome."))))
          Title texts: \(describe(app.staticTexts.matching(NSPredicate(format: "label == %@", title))))
        """
    }

    // The guide, welcome, agreement and plan offer are separate screens. Menu
    // may already be in the tree behind a sheet. Never tap through a closing one.
    private enum GuestStep: String, CaseIterable {
        case guide = "Get started"
        case walkthrough = "Skip"
        case agreement = "Accept and continue"
        case plans = "Close MOVO plans"
        case tour = "Close Interactive tour"
        case menu = "Menu"

        static func visible(buttons: Set<String>, menuEnabled: Bool, completed: Set<GuestStep>) -> GuestStep? {
            guard let front = allCases.first(where: { buttons.contains($0.rawValue) }),
                  !completed.contains(front), front != .menu || menuEnabled else { return nil }
            return front
        }
    }

    // WebKit can acknowledge a tap during first layout without dismissing
    // Welcome. Never repeat a setup action on a different or closing sheet.
    private func dismissWelcome(tapSkip: () -> Bool, waitForDismissal: () -> Bool,
                                stillOnWelcome: () -> Bool) -> Bool {
        guard tapSkip() else { return false }
        if waitForDismissal() { return true }
        guard stillOnWelcome(), tapSkip() else { return false }
        return waitForDismissal()
    }

    // During WebKit compositing a successful tap is not evidence of dismissal.
    // Retry only this non-purchasing close control, on the same identified sheet.
    private func dismissPlans(tapClose: () -> Bool, isGone: () -> Bool,
                              sameOffer: () -> Bool) -> Bool {
        guard tapClose() else { return false }
        if isGone() { return true }
        guard sameOffer(), tapClose() else { return false }
        return isGone()
    }

    func testPlanCloseMustDismissTheSameOffer() {
        var taps = 0
        func attempt(_ clearsAfter: Int, same: Bool) -> Bool {
            taps = 0
            return dismissPlans(tapClose: { taps += 1; return true },
                                isGone: { taps >= clearsAfter }, sameOffer: { same })
        }
        XCTAssertTrue(attempt(1, same: false))
        XCTAssertEqual(taps, 1)
        XCTAssertFalse(attempt(2, same: false))
        XCTAssertEqual(taps, 1)
        XCTAssertTrue(attempt(2, same: true))
        XCTAssertEqual(taps, 2)
        XCTAssertFalse(attempt(3, same: true))
        XCTAssertEqual(taps, 2)
        XCTAssertFalse(dismissPlans(tapClose: { false }, isGone: { true }, sameOffer: { true }))
    }

    func testWelcomeDismissalIsBounded() {
        var taps = 0
        func attempt(_ clearsAfter: Int, welcome: Bool) -> Bool {
            taps = 0
            return dismissWelcome(tapSkip: { taps += 1; return true },
                                  waitForDismissal: { taps >= clearsAfter },
                                  stillOnWelcome: { welcome })
        }
        XCTAssertTrue(attempt(1, welcome: false))
        XCTAssertEqual(taps, 1)
        XCTAssertTrue(attempt(2, welcome: true))
        XCTAssertEqual(taps, 2)
        XCTAssertFalse(attempt(2, welcome: false))
        XCTAssertEqual(taps, 1)
        XCTAssertFalse(attempt(3, welcome: true))
        XCTAssertEqual(taps, 2)
    }

    func testFirstRunTransitionsOnSlowIPad() {
        // Detect each foreground step even when underlying navigation remains
        // in the accessibility tree during a delayed WebKit transition.
        var completed: Set<GuestStep> = []
        func current(_ labels: [String], enabled: Bool = true) -> GuestStep? {
            GuestStep.visible(buttons: Set(labels), menuEnabled: enabled, completed: completed)
        }
        XCTAssertEqual(current(["Get started", "Menu"]), .guide)
        completed.insert(.guide)
        XCTAssertNil(current(["Get started", "Menu"]))
        XCTAssertEqual(current(["Skip", "Menu"]), .walkthrough)
        completed.insert(.walkthrough)
        XCTAssertNil(current(["Skip", "Menu"]))
        XCTAssertEqual(current(["Accept and continue", "Menu"]), .agreement)
        completed.insert(.agreement)
        XCTAssertNil(current(["Accept and continue", "Menu"]))
        XCTAssertEqual(current(["Close MOVO plans", "Menu"]), .plans)
        completed.insert(.plans)
        XCTAssertNil(current(["Close MOVO plans", "Menu"]))
        XCTAssertEqual(current(["Close Interactive tour", "Menu"]), .tour)
        completed.insert(.tour)
        XCTAssertNil(current(["Close Interactive tour", "Menu"]))
        XCTAssertNil(current(["Menu"], enabled: false))
        XCTAssertEqual(current(["Menu"]), .menu)
        XCTAssertNil(current([]))
    }

    // SpringBoard can leave the previous simctl confirmation on screen after a successful
    // Cancel tap. Only retry that specific alert, and require observed dismissal either way.
    private func dismissStalePrompt(isPresent: () -> Bool, cancel: () -> Bool, waitForDismissal: () -> Bool) -> Bool {
        for _ in 0..<2 {
            guard isPresent() else { return true }
            guard cancel() else { return !isPresent() }
            if waitForDismissal() { return true }
        }
        return false
    }

    @MainActor
    private func clearSmokePrompt(_ movoOpenPrompt: XCUIElement) -> Bool {
        dismissStalePrompt(
            isPresent: { movoOpenPrompt.exists },
            cancel: { self.tapIfVisible(movoOpenPrompt.buttons["Cancel"], timeout: 5) },
            waitForDismissal: { movoOpenPrompt.waitForNonExistence(timeout: 5) }
        )
    }

    func testStalePromptDismissal() {
        var taps = 0
        func dismiss(present: Bool, clearsAfter: Int) -> Bool {
            taps = 0
            return dismissStalePrompt(
                isPresent: { present },
                cancel: { taps += 1; return true },
                waitForDismissal: { taps >= clearsAfter }
            )
        }
        XCTAssertTrue(dismiss(present: false, clearsAfter: 1))
        XCTAssertEqual(taps, 0)
        XCTAssertTrue(dismiss(present: true, clearsAfter: 1))
        XCTAssertEqual(taps, 1)
        XCTAssertTrue(dismiss(present: true, clearsAfter: 2))
        XCTAssertEqual(taps, 2)
        XCTAssertFalse(dismiss(present: true, clearsAfter: 3))
        XCTAssertEqual(taps, 2)
        XCTAssertFalse(dismissStalePrompt(isPresent: { true }, cancel: { false }, waitForDismissal: { true }))
    }

    // A WebView can exist well before WebKit renders the first controls.
    // Only the initial blank view gets startup time. Once buttons appear,
    // even a transient or disabled control must never restart the clock.
    private struct GuestWait {
        private(set) var deadline: TimeInterval

        init(firstScreen: Bool, now: TimeInterval, overallDeadline: TimeInterval) {
            deadline = min(overallDeadline, now + (firstScreen ? 120 : 45))
        }

        mutating func observeButtons(_ buttons: Set<String>, now: TimeInterval) {
            if !buttons.isEmpty { deadline = min(deadline, now + 45) }
        }
    }

    func testColdWebViewDoesNotConsumeGuestTransition() {
        // Main run 50653258718 had a WebView at 36s, a blank screen at
        // 82s and Welcome by 121s. No first-run action had been taken.
        var cold = GuestWait(firstScreen: true, now: 36, overallDeadline: 456)
        cold.observeButtons([], now: 82)
        XCTAssertGreaterThan(cold.deadline, 121)
        cold.observeButtons(["Skip"], now: 121)
        XCTAssertEqual(cold.deadline, 156)

        var warm = GuestWait(firstScreen: true, now: 0, overallDeadline: 420)
        warm.observeButtons(["Menu"], now: 2)
        warm.observeButtons([], now: 30)
        warm.observeButtons(["Skip"], now: 46)
        XCTAssertEqual(warm.deadline, 47)
        XCTAssertEqual(GuestWait(firstScreen: false, now: 150, overallDeadline: 420).deadline, 195)
        XCTAssertEqual(GuestWait(firstScreen: true, now: 400, overallDeadline: 420).deadline, 420)
    }

    private struct GuestButtons {
        var labels = Set<String>()
        var guideFrame: CGRect?
        var menuEnabled = false
        private var signUp: CGRect?
        private var signIn: CGRect?

        mutating func record(_ label: String, frame: CGRect, enabled: Bool, inWebView: Bool) {
            labels.insert(label)
            if label == GuestStep.guide.rawValue && enabled { guideFrame = frame }
            if label == GuestStep.menu.rawValue && enabled { menuEnabled = true }
            // Match the web controls only. Missing or ambiguous frames must
            // fail their crop, never borrow a rectangle from a previous poll.
            guard inWebView else { return }
            if label == "Sign up" { signUp = signUp == nil ? frame : .zero }
            if label == "Sign in" { signIn = signIn == nil ? frame : .zero }
        }

        var welcomeFrames: [CGRect] { [signUp ?? .zero, signIn ?? .zero] }
    }

    func testWelcomeSnapshotRequiresBothWebButtonsOnTheSameScreen() {
        let signUpFrame = CGRect(x: 36, y: 561, width: 330, height: 47)
        let signInFrame = CGRect(x: 36, y: 619, width: 330, height: 47)
        var first = GuestButtons()
        first.record("Sign in", frame: signInFrame, enabled: true, inWebView: false)
        first.record("Sign up", frame: signUpFrame, enabled: true, inWebView: true)
        XCTAssertEqual(first.welcomeFrames, [signUpFrame, .zero])
        first.record("Sign in", frame: signInFrame, enabled: true, inWebView: true)
        XCTAssertEqual(first.welcomeFrames, [signUpFrame, signInFrame])
        first.record("Sign up", frame: signUpFrame, enabled: true, inWebView: true)
        XCTAssertEqual(first.welcomeFrames, [.zero, signInFrame])
        var next = GuestButtons()
        next.record("Sign up", frame: signUpFrame, enabled: true, inWebView: true)
        XCTAssertEqual(next.welcomeFrames, [signUpFrame, .zero])
    }

    @MainActor
    private func guestButtons(in root: any XCUIElementSnapshot) -> GuestButtons {
        var buttons = GuestButtons()
        var elements = [(root, false)]
        while let (item, parentIsWeb) = elements.popLast() {
            let inWebView = parentIsWeb || item.elementType == .webView
            for child in item.children { elements.append((child, inWebView)) }
            guard item.elementType == .button else { continue }
            buttons.record(item.label, frame: item.frame, enabled: item.isEnabled, inWebView: inWebView)
        }
        return buttons
    }

    @MainActor
    private func nextGuestStep(_ app: XCUIApplication, prompt: XCUIElement, screen: CGRect,
                               completed: Set<GuestStep>, overallDeadline: TimeInterval) throws -> (GuestStep, GuestButtons)? {
        var wait = GuestWait(firstScreen: completed.isEmpty, now: ProcessInfo.processInfo.systemUptime,
                             overallDeadline: overallDeadline)
        while ProcessInfo.processInfo.systemUptime < wait.deadline {
            if prompt.exists {
                attach("MOVO-stale-smoke-url-prompt")
                guard clearSmokePrompt(prompt) else { return nil }
            }
            // One fresh hierarchy per poll. On a cold iPad, issuing a separate
            // existence query for each absent control can take 10s per query.
            guard ProcessInfo.processInfo.systemUptime < wait.deadline else { return nil }
            let snapshot = try app.snapshot()
            // A blocked XCTest call may return after its readiness budget.
            guard ProcessInfo.processInfo.systemUptime < wait.deadline else { return nil }
            let buttons = guestButtons(in: snapshot)
            guard ProcessInfo.processInfo.systemUptime < wait.deadline else { return nil }
            wait.observeButtons(buttons.labels, now: ProcessInfo.processInfo.systemUptime)
            if let step = GuestStep.visible(buttons: buttons.labels, menuEnabled: buttons.menuEnabled, completed: completed) {
                if step != .guide { return (step, buttons) }
                if let frame = buttons.guideFrame, let shot = try visibleGuide(frame, screen: screen),
                   ProcessInfo.processInfo.systemUptime < wait.deadline {
                    attach("MOVO-first-launch-guide", screenshot: shot)
                    return (step, buttons)
                }
            }
            let remaining = wait.deadline - ProcessInfo.processInfo.systemUptime
            if remaining > 0 { Thread.sleep(forTimeInterval: min(0.5, remaining)) }
        }
        return nil
    }

    @MainActor
    func testGuestPlanningAndDeepLinkEntitlementGate() throws {
        continueAfterFailure = false
        let app = XCUIApplication(bundleIdentifier: "com.nasrinai.movo")
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        // simctl openurl can leave SpringBoard's confirmation above the prior process.
        // On iPad a snapshot of the relaunched WebView can stall behind it. Resolve only
        // this synthetic MOVO prompt before requesting any accessibility snapshot of MOVO.
        let movoOpenPrompt = springboard.alerts.matching(NSPredicate(format: "label BEGINSWITH %@ AND label CONTAINS %@", "Open in", "MOVO")).firstMatch
        if movoOpenPrompt.exists {
            attach("MOVO-smoke-url-before-relaunch")
            XCTAssertTrue(clearSmokePrompt(movoOpenPrompt), "The previous MOVO URL prompt is still blocking launch")
        }
        app.launch()
        attachLoading("MOVO-loading-first")
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30))
        let web = app.webViews.firstMatch
        XCTAssertTrue(web.waitForExistence(timeout: 40), "MOVO WebView did not appear")
        // Follow real first-run controls. Do not inject local storage or bypass consent.
        let menu = app.buttons.matching(NSPredicate(format: "label == %@", "Menu")).firstMatch
        // Preserve #428's outer admission bound and #429's per-screen waits.
        // XCTest calls cannot be interrupted here; results after the bound fail closed.
        let overallDeadline = ProcessInfo.processInfo.systemUptime + 420
        let screenFrame = springboard.frame
        var completed = Set<GuestStep>()
        var guestReady = false
        for _ in GuestStep.allCases {
            guard let (step, buttons) = try nextGuestStep(app, prompt: movoOpenPrompt, screen: screenFrame,
                                                          completed: completed, overallDeadline: overallDeadline) else { break }
            print("MOVO guest setup: \(step.rawValue)")
            switch step {
            case .guide:
                let start = web.buttons[step.rawValue]
                waitForSteadyFrame(start)
                // Resize the live playback panel without advancing the tutorial.
                let enlarge = web.buttons["Enlarge video"]
                let restore = web.buttons["Restore video size"]
                let read = web.buttons["Read the steps"]
                let watch = web.buttons["Watch the video tutorial"]
                XCTAssertTrue(tapIfVisible(enlarge, timeout: 10), "Guide could not enlarge")
                XCTAssertTrue(restore.waitForExistence(timeout: 10))
                waitForSteadyFrame(restore)
                attach("MOVO-guide-expanded")
                XCTAssertTrue(tapIfVisible(restore, timeout: 10), "Guide could not restore")
                XCTAssertTrue(tapIfVisible(read, timeout: 10), "Guide steps did not open")
                XCTAssertTrue(watch.waitForExistence(timeout: 10))
                waitForSteadyFrame(watch)
                attach("MOVO-guide-steps")
                XCTAssertTrue(tapIfVisible(watch, timeout: 10), "Guide could not return to playback")
                XCTAssertTrue(read.waitForExistence(timeout: 10))
                waitForSteadyFrame(read)
                attach("MOVO-guide-playback")
                XCTAssertTrue(tapIfVisible(start, timeout: 10), "Could not leave the first-launch guide")
                XCTAssertTrue(start.waitForNonExistence(timeout: 10), "Guide remained open")
            case .walkthrough:
                let skip = web.buttons[step.rawValue]
                let current = { ProcessInfo.processInfo.systemUptime < overallDeadline }
                guard try checkWelcomeTitles(app, initial: buttons, screen: screenFrame,
                                             overallDeadline: overallDeadline) else {
                    XCTFail("Welcome buttons did not both show dark and light pixels before the deadline")
                    return
                }
                // Visit the empty form, then return. No provider, email or code submission.
                let signIn = web.buttons["Sign in"]
                XCTAssertTrue(tapIfVisible(signIn, timeout: 10, whileCurrent: current), "Sign in not tappable")
                let email = web.buttons["Email me a code"]
                XCTAssertTrue(email.waitForExistence(timeout: 15), "Missing email code action")
                XCTAssertTrue(web.buttons["Continue with Apple"].exists, "Missing Apple action")
                XCTAssertTrue(web.buttons["Continue with Google"].exists, "Missing Google action")
                waitForSteadyFrame(email)
                attach("MOVO-sign-in")
                XCTAssertTrue(tapIfVisible(web.buttons["Back"].firstMatch, timeout: 10, whileCurrent: current),
                              "Unable to return from the empty form")
                XCTAssertTrue(skip.waitForExistence(timeout: 15), "Back must restore Welcome")
                waitForSteadyFrame(skip)
                let dismissed = dismissWelcome(tapSkip: {
                    self.waitForSteadyFrame(skip)
                    return self.tapIfVisible(skip, timeout: 10, whileCurrent: current)
                }, waitForDismissal: {
                    skip.waitForNonExistence(timeout: 5)
                }, stillOnWelcome: {
                    current() && web.staticTexts["Welcome to MOVO"].exists &&
                        skip.exists && skip.isHittable && skip.isEnabled
                })
                XCTAssertTrue(dismissed, "Welcome remained open after tapping Skip")
            case .plans:
                let close = web.buttons[step.rawValue]
                let current = { ProcessInfo.processInfo.systemUptime < overallDeadline }
                let dismissed = dismissPlans(tapClose: {
                    self.waitForSteadyFrame(close)
                    return self.tapIfVisible(close, timeout: 10, whileCurrent: current)
                }, isGone: {
                    close.waitForNonExistence(timeout: 5) && current()
                }, sameOffer: {
                    current() && web.staticTexts["Upgrade MOVO"].exists &&
                        close.exists && close.isHittable && close.isEnabled
                })
                if !dismissed { attach("MOVO-plan-dismissal-incomplete") }
                XCTAssertTrue(dismissed, "Plan offer remained visible after closing it")
            case .agreement:
                XCTAssertTrue(web.staticTexts["Before you start"].waitForExistence(timeout: 10), "Missing setup agreement")
                attach("MOVO-first-acceptance")
                let age = web.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@", "I am at least 18 years old.")).firstMatch
                XCTAssertTrue(age.waitForExistence(timeout: 10), "Legal acknowledgement not accessible")
                let accept = web.buttons["Accept and continue"]
                if !accept.isEnabled { age.tap() }
                XCTAssertTrue(tapIfVisible(accept, timeout: 10), "Unable to accept synthetic guest setup")
            case .tour:
                // The live tour uses the web controls for its highlights. Dismiss it
                // through the visible button before checking the native rail.
                let closeTour = web.buttons[step.rawValue]
                XCTAssertTrue(tapIfVisible(closeTour, timeout: 10), "Unable to close the interactive tour")
                XCTAssertTrue(closeTour.waitForNonExistence(timeout: 10), "Tour stayed open after dismissal")
            case .menu:
                let remaining = overallDeadline - ProcessInfo.processInfo.systemUptime
                guard remaining > 0 else { break }
                guestReady = tapIfVisible(menu, timeout: min(60, remaining), whileCurrent: {
                    ProcessInfo.processInfo.systemUptime < overallDeadline
                }) && ProcessInfo.processInfo.systemUptime < overallDeadline
            }
            if step == .menu { break }
            completed.insert(step)
        }
        if !guestReady {
            attach("MOVO-guest-navigation-not-ready")
            // The screenshot artifact is not always retrievable and the log can start mid-test: print which first-run
            // screen held the app (texts and buttons the WebView exposed) and the state of every Menu control.
            print("MOVO accessibility tree without guest navigation:\n\(app.debugDescription)")
            print(firstRunSummary(app, web: web, menu: app.buttons.matching(NSPredicate(format: "label == %@", "Menu"))))
        }
        XCTAssertTrue(guestReady, "Guest navigation did not become ready")
        // Require the actual Menu content before tapping Settings. Native rail
        // and top bar can otherwise expose two Settings controls on tablets.
        let menuPlanning = web.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Financial planning")).firstMatch
        let menuRendered = menuPlanning.waitForExistence(timeout: 30)
        if !menuRendered { attach("MOVO-menu-content-not-ready") }
        XCTAssertTrue(menuRendered, "Menu content did not render after navigation")
        // UIKit 27.2 exposes the UITabBarItem labels but omits the item IDs.
        // Scope to the actual UITabBar so a WebView button cannot pass here.
        let nativeBar = app.tabBars["movo.chrome.bottom"]
        #if MOVO_REQUIRE_DUO
        // An open Duo puts its bars along the bottom when upright and at the side when turned. Closed, they stay at
        // the side: the simulator runs closed, and Xcode 27.2 documents no way to open it.
        let closed = app.frame.width < 600
        let compact = !app.buttons["movo.chrome.tab.Menu"].waitForExistence(timeout: 20)
        #else
        let compact = app.frame.width < 600
        #endif
        let nativeMenu = compact ? nativeBar.buttons["Menu"] : app.buttons["movo.chrome.tab.Menu"]
        #if MOVO_REQUIRE_DUO
        // Open, Menu is the list beside the page, so its header stays in the web view.
        let settings = closed ? app.buttons["movo.chrome.action.Settings"] : web.buttons["Settings"].firstMatch
        #else
        let settings = nativeMenu.exists && nativeMenu.isHittable
            ? app.buttons["movo.chrome.action.Settings"] : web.buttons["Settings"].firstMatch
        #endif
        let appFrame = app.frame
        #if MOVO_REQUIRE_DUO
        print("MOVO duo walk \(closed ? "closed" : "open") \(appFrame)")
        if closed { XCTAssertFalse(compact, "A closed Duo keeps its tabs beside the camera") }
        XCTAssertEqual(appFrame.minX, screenFrame.minX, accuracy: 1, "Duo app left a screen gutter")
        XCTAssertEqual(appFrame.maxX, screenFrame.maxX, accuracy: 1, "Duo app left a screen gutter")
        #endif
        let menuAvailable = nativeMenu.waitForExistence(timeout: 10)
        if !menuAvailable {
            attach("MOVO-native-menu-missing")
            print("MOVO native tabs: \(app.tabBars.debugDescription)")
        }
        XCTAssertTrue(menuAvailable, "Expected the native MOVO navigation controls")
        // Fetch each frame once. Each accessibility query can refresh WebKit.
        let dockTabs = compact ? nativeBar.buttons : app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "movo.chrome.tab."))
        let tabFrames = dockTabs.allElementsBoundByIndex.filter { $0.isHittable }.map { $0.frame }
        if !compact {
            let webFrame = web.frame
            XCTAssertEqual(webFrame.minX, appFrame.minX, accuracy: 1, "Unexpected left gutter")
            XCTAssertEqual(webFrame.maxX, appFrame.maxX, accuracy: 1, "Web view must extend underneath the native rail")
            let planningFrame = menuPlanning.frame
            let settingsFrame = settings.exists ? settings.frame : nil
            XCTAssertGreaterThanOrEqual(tabFrames.count, 5)
            for (index, tab) in tabFrames.enumerated() {
                XCTAssertGreaterThan(tab.minX, appFrame.midX)
                XCTAssertGreaterThanOrEqual(tab.width, 44)
                XCTAssertGreaterThanOrEqual(tab.height, 44)
                XCTAssertLessThanOrEqual(planningFrame.maxX, tab.minX)
                #if MOVO_REQUIRE_DUO
                if closed {
                    // Page buttons share the tabs' strip and come first.
                    let button = try XCTUnwrap(settingsFrame, "Settings must sit above the tabs")
                    XCTAssertLessThanOrEqual(button.maxY, tab.minY)
                    XCTAssertEqual(button.midX, tab.midX, accuracy: 1)
                } else if let settingsFrame { XCTAssertLessThanOrEqual(settingsFrame.maxX, tab.minX) }
                #else
                if let settingsFrame { XCTAssertLessThanOrEqual(settingsFrame.maxX, tab.minX) }
                #endif
                for other in tabFrames.dropFirst(index + 1) {
                    XCTAssertFalse(tab.intersects(other), "Native menu buttons overlap")
                }
            }
            #if MOVO_REQUIRE_DUO
            if closed { XCTAssertEqual(tabFrames.count, 5, "Five tabs leave room for the page's buttons") }
            #endif
            let menuShot = attach("MOVO-expanded-right-menu")
            try checkDockIcons(tabFrames, in: menuShot, screen: screenFrame)
        } else {
            let menuShot = attach("MOVO-compact-bottom-dock")
            print("MOVO compact dock \(nativeBar.frame) in \(appFrame), tabs \(tabFrames)")
            XCTAssertTrue(nativeBar.exists, "The compact bar must use UIKit tab tracking")
            XCTAssertTrue(nativeMenu.isSelected)
            XCTAssertEqual(tabFrames.count, 5, "The bottom dock must keep all five actions reachable")
            for (index, tab) in tabFrames.enumerated() {
                XCTAssertGreaterThanOrEqual(tab.width, 44)
                XCTAssertGreaterThanOrEqual(tab.height, 44)
                XCTAssertLessThanOrEqual(tab.height, 50, "Keep the compact bar slimmer than UIKit's 62pt capsule")
                for other in tabFrames.dropFirst(index + 1) {
                    // UIKit's accessibility focus rings extend beyond adjacent
                    // hit zones. Every item must have its own unobstructed
                    // 44pt touch target, including while the lens is lifted.
                    let touch = CGRect(x: tab.midX - 22, y: tab.midY - 22, width: 44, height: 44)
                    XCTAssertTrue(tab.contains(touch))
                    XCTAssertFalse(touch.intersects(other), "Adjacent control overlaps the minimum target")
                    XCTAssertGreaterThanOrEqual(abs(tab.midX - other.midX), 44)
                }
                // The system button is inset inside the floating material.
                // UIKit 27.2 lays 54pt items 10pt below the bar's top edge
                // (hosted iPhone 17 run 50846657495). Allow that system inset
                // only; the 21pt outer limit below still rejects a second
                // safe area or a taller bar.
                XCTAssertEqual(nativeBar.frame.maxY, appFrame.maxY, accuracy: 0.5)
                let lensInset = tab.minY - nativeBar.frame.minY
                XCTAssertGreaterThanOrEqual(lensInset, 0)
                XCTAssertLessThanOrEqual(lensInset, 12, "UIKit tab items sit too far below the bar's top edge")
                let bottomGap = appFrame.maxY - tab.maxY - lensInset
                XCTAssertGreaterThanOrEqual(bottomGap, 10)
                XCTAssertLessThanOrEqual(bottomGap, 21, "The Home indicator inset must not be applied twice")
            }
            if let left = tabFrames.map({ $0.minX }).min(), let right = tabFrames.map({ $0.maxX }).max() {
                XCTAssertEqual(left - appFrame.minX, appFrame.maxX - right, accuracy: 1)
            }
            try checkDockIcons(tabFrames, in: menuShot, screen: screenFrame)
        }
        let settingsOpened = tapIfVisible(settings, timeout: 15)
        if !settingsOpened { attach("MOVO-settings-action-not-ready") }
        XCTAssertTrue(settingsOpened, "Settings action missing")
        let settingsTheme = web.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Theme")).firstMatch
        let allThemes = web.buttons["All themes"].firstMatch
        let iconHeading = web.staticTexts["App icon"].firstMatch
        // When Settings first becomes accessible the native header can still be
        // taking over. Don't send the first tap to a stale WebKit row position.
        let stillInSettings = { settingsTheme.exists && !allThemes.exists && !iconHeading.exists }
        let themeReady = settingsTheme.waitForExistence(timeout: 20)
        if themeReady { waitForSteadyFrame(settingsTheme) }
        // Only Menu has this header button. Still there on another page means UIKit missed the page change (run 51216790972).
        let staleHeader = app.buttons["movo.chrome.action.Settings"]
        print("MOVO native header on Settings still shows Menu: \(staleHeader.exists)")
        let themeTapped = themeReady && tapIfVisible(settingsTheme, timeout: 5, whileCurrent: stillInSettings)
        if !themeTapped { attach("MOVO-appearance-action-not-ready") }
        XCTAssertTrue(themeTapped, "Appearance action missing")
        // A dispatched tap does not prove the WebView navigated. Only press Theme again
        // while Settings is still present, rechecking immediately before the tap.
        var appearanceOpened = allThemes.waitForExistence(timeout: 15) || iconHeading.exists
        if !appearanceOpened {
            if stillInSettings() {
                waitForSteadyFrame(settingsTheme)
                if tapIfVisible(settingsTheme, timeout: 5, whileCurrent: stillInSettings) {
                    print("MOVO Settings still showing after Theme tap, pressed Theme once more")
                }
            }
            appearanceOpened = allThemes.waitForExistence(timeout: 10) || iconHeading.exists
        }
        if !appearanceOpened {
            attach("MOVO-appearance-did-not-open")
            print(chromeSummary(app, title: "Appearance"))
        }
        XCTAssertTrue(appearanceOpened, "Theme must open Appearance")
        XCTAssertTrue(allThemes.waitForExistence(timeout: 10), "All themes action missing")
        waitForSteadyFrame(allThemes)
        attach("MOVO-appearance")
        let pickerReady = iconHeading.waitForExistence(timeout: 15)
        if !pickerReady { attach("MOVO-app-icon-picker-missing") }
        XCTAssertTrue(pickerReady, "App icon picker missing")
        for _ in 0..<4 {
            if iconHeading.isHittable { break }
            web.swipeUp()
        }
        XCTAssertTrue(iconHeading.isHittable, "App icon picker not visible")
        attach("MOVO-app-icon-picker-guest")
        if compact {
            // The UIKit faces must leave each WebKit accessibility target in place.
            // Capture both sections after scrolling settles, without changing preferences.
            for (title, shot) in [("Glass clarity", "MOVO-appearance-glass"), ("Text size", "MOVO-appearance-text")] {
                let slider = web.sliders[title].firstMatch
                for _ in 0..<3 {
                    if slider.isHittable { break }
                    web.swipeUp(velocity: .slow)
                }
                waitForSteadyFrame(slider)
                attach(shot)
                XCTAssertTrue(slider.exists, "Missing accessible slider: \(title)")
            }
        }
        print("MOVO native header on Appearance still shows Menu: \(staleHeader.exists)")
        // After capturing the scrolled picker, the actual navigation control may
        // be outside the viewport. Restore its visibility without bypassing it.
        // UIKit mirrors the web header when native chrome is active. Query the
        // application accessibility tree, which also includes the web fallback.
        #if MOVO_REQUIRE_DUO
        // Open, Settings stays beside Appearance with its own Back, so name the page's.
        let back = app.buttons["movo.chrome.back"]
        #else
        let back = app.buttons["Back"].firstMatch
        #endif
        let sceneryVisibility = web.sliders["Scenery visibility"].firstMatch
        let stillOnAppearance = { !settingsTheme.exists && (allThemes.exists || sceneryVisibility.exists) }
        var swiped = false
        for _ in 0..<4 {
            if back.exists && back.isHittable { break }
            web.swipeDown()
            swiped = true
        }
        // The Back header can stay pinned while the Appearance content is still scrolling.
        if swiped { waitForSteadyFrame(allThemes.exists ? allThemes : sceneryVisibility) }
        let leftAppearance = tapIfVisible(back, timeout: 15)
        if !leftAppearance {
            attach("MOVO-appearance-back-not-ready")
            // CI artifacts are not always retrievable; keep the controls actually exposed in the job log.
            print("MOVO accessibility tree without Appearance Back:\n\(app.debugDescription)")
            print(chromeSummary(app, title: "Appearance"))
        }
        XCTAssertTrue(leftAppearance, "Appearance Back control is not actionable")
        var settingsReturned = settingsTheme.waitForExistence(timeout: 6)
        var retriedBack = false
        // A Back press can be absorbed without navigating: by scroll deceleration on the web header, or by native
        // chrome dropping a tap whose target is being re-synced (nativeChrome.js re-syncs instead of guessing).
        // Use Appearance controls near the top after scrolling away from the icon picker screenshot. A second
        // press after Settings appeared would leave Settings, so recheck before tapping.
        if !settingsReturned {
            if stillOnAppearance() {
                waitForSteadyFrame(allThemes.exists ? allThemes : sceneryVisibility)
                retriedBack = tapIfVisible(back, timeout: 5, whileCurrent: stillOnAppearance)
                if retriedBack {
                    print("MOVO Appearance still showing after Back; pressed Back once more")
                }
            }
            settingsReturned = settingsTheme.waitForExistence(timeout: 10)
        }
        if !settingsReturned {
            attach("MOVO-appearance-back-did-not-return")
            print("MOVO accessibility tree after Appearance Back:\n\(app.debugDescription)")
            print(chromeSummary(app, title: "Settings"))
            print("MOVO Appearance Back retry: pressed=\(retriedBack) allThemes=\(allThemes.exists) scenery=\(sceneryVisibility.exists) settingsTheme=\(settingsTheme.exists)")
        }
        XCTAssertTrue(settingsReturned, "Back must return to Settings")
        #if !MOVO_REQUIRE_DUO
        if UIDevice.current.userInterfaceIdiom == .phone { try checkTitleReadable(app, web: web) }
        #endif
        checkSystemSwitch(web)
        #if MOVO_REQUIRE_DUO
        XCTAssertTrue(allThemes.waitForNonExistence(timeout: 15), "Back must close Appearance beside Settings")
        if closed {
            waitForSteadyFrame(back)
            checkSideButtons(app, tabs: tabFrames, atLeast: 1, "Settings")
        }
        #endif
        let leftSettings = tapIfVisible(app.buttons["Back"].firstMatch, timeout: 15)
        if !leftSettings {
            attach("MOVO-settings-back-not-ready")
            print("MOVO accessibility tree without Settings Back:\n\(app.debugDescription)")
            print(chromeSummary(app, title: "Settings"))
        }
        XCTAssertTrue(leftSettings, "Settings Back control is not actionable")
        XCTAssertTrue(menuPlanning.waitForExistence(timeout: 15))
        #if MOVO_REQUIRE_DUO
        // Back has left the strip and Settings is in it again.
        if closed {
            XCTAssertTrue(back.waitForNonExistence(timeout: 10), "Menu has no Back")
            XCTAssertTrue(settings.waitForExistence(timeout: 10), "Settings must return above the tabs")
            checkSideButtons(app, tabs: tabFrames, atLeast: 1, "Menu")
        }
        #endif
        // Slide across Quick add. UIKit must commit only the release target
        // and route it to the real Wallet. The side rail uses a regular tap.
        let wallet = compact ? nativeBar.buttons["Wallet"] : app.buttons["movo.chrome.tab.Wallet"]
        if compact {
            XCTAssertTrue(nativeBar.exists && nativeMenu.isHittable && wallet.isHittable)
            nativeMenu.press(forDuration: 0.55, thenDragTo: wallet)
        } else {
            XCTAssertTrue(tapIfVisible(wallet, timeout: 15), "Wallet tab not reachable")
        }
        // WebKit can map an aria-pressed button to a toggle in XCTest.
        // Match inside the WebView and verify the row before tapping. The
        // balance breakdown further down the page also contains "Banks".
        func filterNamed(_ title: String) -> XCUIElement {
            web.descendants(matching: .any).matching(NSPredicate(format: "label == %@", title)).firstMatch
        }
        let banks = filterNamed("Banks")
        let filterReady = banks.waitForExistence(timeout: 15)
        if !filterReady {
            attach("MOVO-wallet-filter-missing")
            print("MOVO Wallet accessibility tree:\n\(web.debugDescription)")
            print("MOVO selected tab: Wallet \(wallet.isSelected), Menu \(nativeMenu.isSelected)")
            print(chromeSummary(app, title: "Wallet"))
        }
        XCTAssertTrue(filterReady, "Wallet filter missing")
        waitForSteadyFrame(banks)
        // The dock stays in place while its selection moves to Wallet.
        let walletShot = attach("MOVO-wallet-filters")
        try checkDockIcons(tabFrames, in: walletShot, screen: screenFrame)
        if compact {
            XCTAssertTrue(wallet.isSelected)
            XCTAssertFalse(nativeMenu.isSelected)
        }
        let cardsFrame = filterNamed("Cards").frame
        let bankFrame = banks.frame
        let eWalletFrame = filterNamed("E-Wallets").frame
        print("MOVO Banks type \(banks.elementType), row \(cardsFrame) \(bankFrame) \(eWalletFrame)")
        XCTAssertGreaterThan(bankFrame.height, 0)
        XCTAssertEqual(cardsFrame.midY, bankFrame.midY, accuracy: 1)
        XCTAssertEqual(eWalletFrame.midY, bankFrame.midY, accuracy: 1)
        XCTAssertLessThanOrEqual(cardsFrame.maxX, bankFrame.minX)
        XCTAssertLessThanOrEqual(bankFrame.maxX, eWalletFrame.minX)
        XCTAssertTrue(tapIfVisible(banks, timeout: 10), "Banks filter covered")
        XCTAssertTrue(web.staticTexts["Bank Accounts"].firstMatch.waitForExistence(timeout: 15),
                      "Banks filter did not change the Wallet contents")
        attach("MOVO-wallet-banks")
        if compact {
            // Home's mascot and greeting share the native buttons' centre line, and the header stays clear until it scrolls.
            XCTAssertTrue(tapIfVisible(nativeBar.buttons["Home"], timeout: 15), "Home tab not reachable")
            // The wording follows the clock ("Hello" from 22:00 to 05:00); HomeHeaderEdges.test.js checks every hour against this list.
            let hello = web.staticTexts.matching(NSPredicate(format: "label MATCHES %@", "(Good morning|Good afternoon|Good evening|Hello).*")).firstMatch
            XCTAssertTrue(hello.waitForExistence(timeout: 15), "Home greeting missing")
            waitForSteadyFrame(hello)
            attach("MOVO-home-rest")
            let name = web.staticTexts["Friend"].firstMatch
            let homeSettings = app.buttons["movo.chrome.action.Settings"]
            XCTAssertTrue(name.exists && homeSettings.exists, "Home name or native header buttons missing")
            let greeting = hello.frame.union(name.frame)
            let metrics = "bar \(nativeBar.frame) tabs \(tabFrames) greeting \(greeting) settings \(homeSettings.frame)"
            print("MOVO home header \(metrics)")
            let note = XCTAttachment(string: metrics)
            note.name = "MOVO-home-metrics"
            note.lifetime = .keepAlways
            add(note)
            XCTAssertEqual(greeting.midY, homeSettings.frame.midY, accuracy: 4, "Home greeting is off the header buttons' line")
            XCTAssertLessThanOrEqual(greeting.maxX, homeSettings.frame.maxX)
            // The mascot and greeting stay in the header while the page moves under them (owner, 2026-12-23).
            let restingGreeting = hello.frame
            web.swipeUp(velocity: .slow)
            waitForSteadyFrame(hello)
            attach("MOVO-home-scrolled")
            XCTAssertEqual(hello.frame.midY, restingGreeting.midY, accuracy: 4, "Home greeting left the header while scrolling")
        }
        XCTAssertTrue(tapIfVisible(menu, timeout: 15), "Menu tab not reachable from Wallet")
        let planning = web.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Financial planning")).firstMatch
        XCTAssertTrue(tapIfVisible(planning, timeout: 15), "Financial Planning menu action missing")
        XCTAssertTrue(web.staticTexts["Financial planning"].waitForExistence(timeout: 15))
        XCTAssertTrue(web.staticTexts["Sign in to manage your financial records"].waitForExistence(timeout: 15) ||
                      web.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Sign in to manage your financial records")).firstMatch.exists,
                      "Guest financial records must require sign-in")
        attach("MOVO-guest-planning-verified")

        // Native URL delivery must result in the actual entitlement UI, not a SpringBoard prompt.
        // XCUIApplication.open(_:) needs iOS 16.4; the CI simulator runs a newer iOS, so this branch always runs there.
        guard #available(iOS 16.4, *) else {
            XCTFail("The deep-link acceptance step needs an iOS 16.4 or newer simulator")
            return
        }
        app.open(URL(string: "movo://log?src=siri_shortcut&amount=12.34&merchant=Simulator%20Test")!)
        let open = movoOpenPrompt.buttons["Open"]
        if open.waitForExistence(timeout: 5) { open.tap() }
        XCTAssertTrue(app.wait(for: .runningForeground, timeout: 30))
        // XCUIApplication.open can relaunch the process. Foreground does not
        // mean the bundled WebView has rendered interactive MOVO content.
        // Bound cold-start readiness separately; retain the entitlement test.
        let relaunchStart = Date()
        // Resolve the new WebView before traversing its accessibility tree.
        // A process-wide button predicate can stall while WebKit reconnects.
        let contentReady = web.waitForExistence(timeout: 90)
        print("MOVO deep-link WebView readiness: \(Date().timeIntervalSince(relaunchStart))s")
        if !contentReady { attach("MOVO-deeplink-relaunch-not-ready") }
        XCTAssertTrue(contentReady, "MOVO did not restore its WebView after native URL launch")
        let offerVisible = web.staticTexts["Unlock with Platinum"].waitForExistence(timeout: 90)
        if !offerVisible { attach("MOVO-deeplink-entitlement-missing") }
        XCTAssertTrue(offerVisible, "Synthetic free guest deep link did not reach the automation entitlement gate")
        XCTAssertTrue(web.buttons["Close MOVO plans"].exists, "Expected actual MOVO plans sheet")
        XCTAssertFalse(web.buttons["Log"].exists, "Free guest must not be offered a financial posting action")
        attach("MOVO-deeplink-entitlement-verified")
    }

    #if !MOVO_REQUIRE_DUO
    /// Records an ordinary iPhone's geometry on its side: the smoke script fails if it was given the Duo layout.
    @MainActor
    func testPosesOffDuo() throws {
        guard UIDevice.current.userInterfaceIdiom == .phone else { throw XCTSkip("iPad never uses the phone idiom") }
        let app = XCUIApplication()
        app.launch()
        attachLoading("MOVO-loading-return")
        XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 90), "MOVO did not open")
        XCUIDevice.shared.orientation = .landscapeLeft
        Thread.sleep(forTimeInterval: 2)
        attach("MOVO-phone-landscape")
        XCTAssertFalse(app.webViews.firstMatch.staticTexts["Choose an item from the list."].exists)
        XCUIDevice.shared.orientation = .portrait
    }

    /// The page's process ends before its first page opens (MainViewController.viewDidLoad does that on request). In runs
    /// 51580763105 and 51357830144 MOVO stayed white with a web view that held no text, so text is what counts.
    @MainActor
    func testWhiteFirstPageOpensAgain() {
        let app = XCUIApplication()
        app.launchArguments = ["-MovoEndFirstPage"]
        app.launch()
        let opened = app.webViews.firstMatch.staticTexts.firstMatch.waitForExistence(timeout: 90)
        attach("MOVO-first-page-again")
        XCTAssertTrue(opened, "MOVO stayed white after its page process ended")
    }
    #endif

    /// A row scrolled under the title must not be readable through it. The row's words reach past the title, so any ink
    /// beside the title is the row showing through.
    @MainActor
    private func checkTitleReadable(_ app: XCUIApplication, web: XCUIElement) throws {
        let title = app.staticTexts["movo.chrome.title"].firstMatch
        let row = web.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Display & Layout")).firstMatch
        XCTAssertTrue(title.waitForExistence(timeout: 10), "Native title missing")
        XCTAssertTrue(row.waitForExistence(timeout: 10), "Display & Layout row missing")
        let screen = app.windows.firstMatch.frame
        for _ in 0..<8 where abs(row.frame.midY - title.frame.midY) > 5 {
            let distance = min(260, max(-260, row.frame.midY - title.frame.midY))
            let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: distance > 0 ? 0.75 : 0.4))
            // WebKit starts to scroll only after about 10 points.
            let end = start.withOffset(CGVector(dx: 0, dy: -distance - (distance > 0 ? 10 : -10)))
            start.press(forDuration: 0.05, thenDragTo: end, withVelocity: .slow, thenHoldForDuration: 0.3)
        }
        waitForSteadyFrame(row)
        let shot = attach("MOVO-settings-title")
        print("MOVO title \(title.frame) row \(row.frame)")
        XCTAssertEqual(row.frame.midY, title.frame.midY, accuracy: 9, "The row did not stop under the title")
        let image = try XCTUnwrap(shot.image.cgImage)
        let scale = CGFloat(image.width) / screen.width
        let beside = CGRect(x: title.frame.maxX + 6, y: title.frame.minY, width: 70, height: title.frame.height)
            .applying(CGAffineTransform(scaleX: scale, y: scale))
        let pixels = try grayscale(try XCTUnwrap(image.cropping(to: beside)), width: 96, height: 32)
        XCTAssertFalse(hasVisibleInk(pixels), "The scrolled row can be read through the title")
    }

    /// MOVO's switches are drawn by iOS. One tap changes this one once, a second puts it back.
    @MainActor
    private func checkSystemSwitch(_ web: XCUIElement) {
        // The row's own text has the same label, so leave text and containers out.
        let alerts = web.descendants(matching: .any).matching(NSPredicate(
            format: "label == %@ AND NOT (elementType IN %@)", "In-App Alerts",
            [XCUIElement.ElementType.staticText, .other, .image].map { $0.rawValue })).firstMatch
        XCTAssertTrue(alerts.waitForExistence(timeout: 10), "In-App Alerts switch missing")
        for _ in 0..<6 where !alerts.isHittable { web.swipeUp() }
        waitForSteadyFrame(alerts)
        attach("MOVO-switches")
        let state = { String(describing: alerts.value ?? "none") }
        let before = state()
        print("MOVO switch type \(alerts.elementType.rawValue) frame \(alerts.frame) value \(before)")
        for (step, same) in [("changed", false), ("restored", true)] {
            XCTAssertTrue(tapIfVisible(alerts, timeout: 5), "In-App Alerts switch not tappable")
            let deadline = Date().addingTimeInterval(5)
            while (state() == before) != same && Date() < deadline { Thread.sleep(forTimeInterval: 0.25) }
            XCTAssertEqual(state() == before, same, "In-App Alerts switch was not \(step) by one tap")
            attach("MOVO-switch-\(step)")
        }
        let theme = web.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", "Theme")).firstMatch
        for _ in 0..<6 where !theme.isHittable { web.swipeDown() }
    }

    #if MOVO_REQUIRE_DUO
    /// Closed, a page's Back and buttons stack above the tabs in the same strip, each whole and separate.
    @MainActor
    private func checkSideButtons(_ app: XCUIApplication, tabs: [CGRect], atLeast count: Int, _ label: String) {
        let page = NSPredicate(format: "identifier BEGINSWITH %@ OR identifier == %@", "movo.chrome.action.", "movo.chrome.back")
        let found = app.buttons.matching(page).allElementsBoundByIndex
        let frames = found.map { $0.frame }.sorted { $0.minY < $1.minY }
        print("MOVO duo \(label) page buttons \(found.map { $0.identifier }) \(frames)")
        XCTAssertGreaterThanOrEqual(frames.count, count, "\(label): the page's buttons are missing")
        guard let first = tabs.first else { return }
        for (index, frame) in frames.enumerated() {
            XCTAssertGreaterThanOrEqual(frame.width, 43.5, "\(label): a page button is too narrow")
            XCTAssertGreaterThanOrEqual(frame.height, 43.5, "\(label): a page button is too short")
            XCTAssertEqual(frame.midX, first.midX, accuracy: 1, "\(label): a page button left the strip")
            let next = index + 1 < frames.count ? frames[index + 1].minY : first.minY
            XCTAssertLessThanOrEqual(frame.maxY, next + 0.5, "\(label): page buttons overlap")
        }
        XCTAssertTrue(found.allSatisfy { $0.isHittable }, "\(label): a page button cannot be pressed")
    }

    /// Rotates the Duo and relaunches it in Arabic. Runs after the guest walk above (test names sort), so setup is done
    /// and the bars are on screen. The app also records its geometry in each pose (MainViewController.recordPose).
    /// XCTest in Xcode 27.2 has no documented way to open the device: a run that stays closed proves only that pose.
    @MainActor
    func testPosesOnDuo() {
        continueAfterFailure = true // One run on a scarce Mac should report every pose.
        let device = XCUIDevice.shared
        let app = XCUIApplication()
        let sideTabs = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "movo.chrome.tab."))
        let bottomBar = app.tabBars["movo.chrome.bottom"]
        // The bars belong to a side of the device, so Arabic must not move them.
        var english: [String: String] = [:]
        for arabic in [false, true] {
            app.launchArguments = arabic ? ["-AppleLanguages", "(ar)", "-AppleLocale", "ar_AE"] : []
            app.launch()
            XCTAssertTrue(app.webViews.firstMatch.waitForExistence(timeout: 90), "MOVO did not open")
            for (name, pose) in [("portrait", UIDeviceOrientation.portrait), ("landscape-left", .landscapeLeft),
                                 ("landscape-right", .landscapeRight), ("upside-down", .portraitUpsideDown)] {
                device.orientation = pose
                Thread.sleep(forTimeInterval: 2)
                let label = "\(name)\(arabic ? "-ar" : "")"
                let window = app.frame
                let onSide = sideTabs.firstMatch.waitForExistence(timeout: 10) && sideTabs.firstMatch.isHittable
                let frames = (onSide ? sideTabs : bottomBar.buttons).allElementsBoundByIndex.map { $0.frame }
                let place = !onSide ? "bottom" : frames.allSatisfy({ $0.minX > window.midX }) ? "right" : "left"
                print("MOVO duo \(label) window \(window) bars \(place) tabs \(frames)")
                if arabic { XCTAssertEqual(place, english[name], "\(label): Arabic moved the bars") } else { english[name] = place }
                XCTAssertGreaterThanOrEqual(frames.count, 5, "\(label): every tab must stay reachable")
                XCTAssertTrue(frames.allSatisfy { window.contains($0) }, "\(label): a tab left the display")
                if onSide {
                    XCTAssertTrue(frames.allSatisfy { $0.maxX < window.midX } || frames.allSatisfy { $0.minX > window.midX },
                                  "\(label): side tabs must share one side")
                    if window.width < 600 { checkSideButtons(app, tabs: frames, atLeast: 2, label) }
                } else {
                    XCTAssertTrue(frames.allSatisfy { $0.minY > window.midY }, "\(label): tabs must sit along the bottom")
                }
                if !arabic, window.width >= 600 {
                    let menu = onSide ? app.buttons["movo.chrome.tab.Menu"] : bottomBar.buttons["Menu"]
                    XCTAssertTrue(tapIfVisible(menu, timeout: 10), "\(label): Menu tab not reachable")
                    let hint = app.webViews.firstMatch.staticTexts["Choose an item from the list."]
                    XCTAssertTrue(hint.waitForExistence(timeout: 15), "\(label): the list must sit beside its page")
                    // The list and the page meet at the middle, where the display folds.
                    let list = app.webViews.firstMatch.buttons.matching(NSPredicate(format: "label CONTAINS %@", "Financial planning")).firstMatch
                    if hint.exists, list.exists {
                        XCTAssertLessThanOrEqual(list.frame.maxX, window.midX + 1, "\(label): the list crosses the fold")
                        XCTAssertGreaterThanOrEqual(hint.frame.minX, window.midX - 1, "\(label): the page crosses the fold")
                    }
                }
                attach("MOVO-duo-\(label)")
            }
            app.terminate()
        }
        device.orientation = .portrait
    }
    #endif
}
