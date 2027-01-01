import UIKit
import AVFoundation
import Speech
import Capacitor
import LocalAuthentication
import Security
import CryptoKit
import StoreKit
import UniformTypeIdentifiers
import ImageIO

/// MOVO's native bridge (JS name "MovoNative").
/// - Questions understood by the language model on the device (QuestionReader.swift).
/// - Face ID / Touch ID for App Lock (LocalAuthentication; nothing leaves the device).
/// - The Liquid Glass top bar and dock (GlassChrome), mirrored from the web app's own header and dock.
@objc(MovoNativePlugin)
public class MovoNativePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MovoNativePlugin"
    public let jsName = "MovoNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "printMonthlyReview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startLocalSpeech", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopLocalSpeech", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "questionReaderStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readQuestion", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "cancelQuestion", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "biometricStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticateDeviceOwner", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setChrome", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setStatusNotice", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setControlGlass", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getInterfacePreferences", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "secureSet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "secureGet", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "secureRemove", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "referralDevice", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setAppIcon", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getAppIconState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumeWearRequest", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumeShortcutRequest", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestReview", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareFriendInvite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "copyFriendInvite", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "captureSheetBackdrop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showSheetGlass", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "showGuideGlass", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "updateSheetGlass", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hideSheetGlass", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "releaseSheetBackdrop", returnType: CAPPluginReturnPromise)
    ]
    public override func load() {
        super.load()
        for name in [UIApplication.didEnterBackgroundNotification, AVAudioSession.interruptionNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(interruptSpeech), name: name, object: nil)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(shortcutReady),
                                               name: MOVOShortcutInbox.changed, object: nil)
        for name in [Notification.Name.NSProcessInfoPowerStateDidChange,
                     UIContentSizeCategory.didChangeNotification,
                     UIAccessibility.reduceMotionStatusDidChangeNotification,
                     UIAccessibility.reduceTransparencyStatusDidChangeNotification,
                     UIAccessibility.boldTextStatusDidChangeNotification,
                     UIAccessibility.darkerSystemColorsStatusDidChangeNotification] {
            NotificationCenter.default.addObserver(self, selector: #selector(interfacePreferencesChanged), name: name, object: nil)
        }
    }

    deinit { NotificationCenter.default.removeObserver(self) }

    // A single, explicitly requested on-device turn. Keep the audio buffer
    // private to Speech and AVFoundation. Do not fall back to network recognition.
    private var speechCall: CAPPluginCall?
    private var speechEngine: AVAudioEngine?
    private var speechRecognizer: SFSpeechRecognizer?
    private var speechRequest: SFSpeechAudioBufferRecognitionRequest?
    private var speechTask: SFSpeechRecognitionTask?
    private var speechTimer: DispatchWorkItem?

    @objc func startLocalSpeech(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard self.speechCall == nil, UIApplication.shared.applicationState == .active,
                  let language = call.getString("language"), language.count <= 32,
                  let recognizer = SFSpeechRecognizer(locale: Locale(identifier: language)),
                  recognizer.supportsOnDeviceRecognition else {
                call.reject("local_speech_unavailable")
                return
            }
            self.speechCall = call
            self.speechRecognizer = recognizer
            let timeout = DispatchWorkItem { [weak self, weak call] in
                guard let self, let call, self.speechCall === call else { return }
                self.finishSpeech(nil)
            }
            self.speechTimer = timeout
            DispatchQueue.main.asyncAfter(deadline: .now() + 30, execute: timeout)
            SFSpeechRecognizer.requestAuthorization { [weak self, weak call] status in
                DispatchQueue.main.async {
                    guard let self, let call, self.speechCall === call else { return }
                    guard status == .authorized else { self.finishSpeech(nil); return }
                    let granted: (Bool) -> Void = { [weak self, weak call] allowed in
                        DispatchQueue.main.async {
                            guard let self, let call, self.speechCall === call else { return }
                            guard allowed else { self.finishSpeech(nil); return }
                            self.beginSpeech(call)
                        }
                    }
                    if #available(iOS 17.0, *) {
                        AVAudioApplication.requestRecordPermission(completionHandler: granted)
                    } else {
                        AVAudioSession.sharedInstance().requestRecordPermission(granted)
                    }
                }
            }
        }
    }

    private func beginSpeech(_ call: CAPPluginCall) {
        guard let recognizer = speechRecognizer, recognizer.supportsOnDeviceRecognition,
              recognizer.isAvailable, UIApplication.shared.applicationState != .background else {
            finishSpeech(nil)
            return
        }
        do {
            let audio = AVAudioSession.sharedInstance()
            try audio.setCategory(.record, mode: .measurement)
            try audio.setActive(true)
            let engine = AVAudioEngine()
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.channelCount > 0, format.sampleRate > 0 else {
                try? audio.setActive(false, options: .notifyOthersOnDeactivation)
                finishSpeech(nil)
                return
            }
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = false
            speechEngine = engine
            speechRequest = request
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                request.append(buffer)
            }
            speechTask = recognizer.recognitionTask(with: request) { [weak self, weak call] recognition, error in
                let final = recognition?.isFinal == true
                let text = final ? recognition?.bestTranscription.formattedString : nil
                if final || error != nil {
                    DispatchQueue.main.async {
                        guard let self, let call, self.speechCall === call else { return }
                        self.finishSpeech(text)
                    }
                }
            }
            engine.prepare()
            try engine.start()
        } catch { finishSpeech(nil) }
    }

    private func finishSpeech(_ text: String?) {
        let call = speechCall
        speechCall = nil
        speechTimer?.cancel()
        speechTimer = nil
        if let engine = speechEngine {
            engine.stop()
            engine.inputNode.removeTap(onBus: 0)
            try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
            try? AVAudioSession.sharedInstance().setCategory(.ambient)
        }
        speechRequest?.endAudio()
        speechTask?.cancel()
        speechTask = nil
        speechRequest = nil
        speechEngine = nil
        speechRecognizer = nil
        guard let call else { return }
        if let text, !text.isEmpty, text.utf16.count <= 300, UIApplication.shared.applicationState == .active {
            call.resolve(["text": text])
        } else { call.reject("local_speech_unavailable") }
    }

    @objc private func interruptSpeech() {
        DispatchQueue.main.async { self.finishSpeech(nil) }
    }

    @objc func stopLocalSpeech(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.finishSpeech(nil)
            call.resolve()
        }
    }

    @objc private func shortcutReady() {
        notifyListeners("shortcutReady", data: [:])
    }

    @objc func consumeShortcutRequest(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let request = MOVOShortcutInbox.consume(), call.getBool("discard") != true {
                call.resolve(["request": request])
            } else {
                call.resolve()
            }
        }
    }

    private var verticalBars = false
    private var divisionSize = CGSize.zero
    private var divisions: [CGRect] = []

    func updateDivisions(size: CGSize, frames: [CGRect]) {
        guard frames != divisions || (!frames.isEmpty && size != divisionSize) else { return }
        divisionSize = size
        divisions = frames
        interfacePreferencesChanged()
    }

    private var windowLayout: JSObject {
        let folds: [JSObject] = divisions.map { frame in
            // Keep a zero-width crease. The pane validator rejects off-screen
            // or non-separating regions.
            ["left": Double(max(0, frame.minX)), "top": Double(max(0, frame.minY)),
             "right": Double(min(divisionSize.width, frame.maxX)),
             "bottom": Double(min(divisionSize.height, frame.maxY)), "separating": true]
        }
        return ["width": Double(divisionSize.width), "height": Double(divisionSize.height), "folds": folds]
    }

    func updateVerticalBars(_ value: Bool) {
        guard value != verticalBars else { return }
        verticalBars = value
        interfacePreferencesChanged()
    }

    /// Where an iPhone Duo wants its bars. Nil on every other device, which keeps the existing layout rules.
    struct WindowBars: Equatable {
        /// Physical: "left", "right" or "bottom".
        let placement: String
        /// UIKit's region for a side bar, in the app view's coordinates.
        var region: CGRect?
        /// From the display edge to where content may start.
        var inset: CGFloat = 0
    }
    private(set) var windowBars: WindowBars?
    var sideFrames: [CGRect] { chrome?.sideFrames ?? [] }

    func updateWindowBars(_ value: WindowBars?) {
        chrome?.barRegion = value?.region
        guard value != windowBars else { return }
        windowBars = value
        interfacePreferencesChanged()
    }

    private func interfacePreferences() -> JSObject {
        let headline = UIFont.preferredFont(forTextStyle: .headline)
        let traits = bridge?.viewController?.view.window?.traitCollection ?? UITraitCollection.current
        func cssColor(_ color: UIColor) -> String {
            var red: CGFloat = 0, green: CGFloat = 0, blue: CGFloat = 0, alpha: CGFloat = 0
            color.resolvedColor(with: traits).getRed(&red, green: &green, blue: &blue, alpha: &alpha)
            return "rgba(\(Int((red * 255).rounded())), \(Int((green * 255).rounded())), \(Int((blue * 255).rounded())), \(alpha))"
        }
        let colors: JSObject = [
            "panel": cssColor(.secondarySystemGroupedBackground),
            "field": cssColor(.tertiarySystemFill),
            "separator": cssColor(.separator)
        ]
        var preferences: JSObject = [
            "supportsSystemAppearance": true,
            "supportsControlGlass": true,
            "supportsNativeControls": true,
            "supportsRightRail": true,
            "verticalBars": verticalBars,
            "windowLayout": windowLayout,
            "colors": colors,
            "textScale": Double(UIFont.preferredFont(forTextStyle: .body).pointSize / 17),
            // Shared guide and form actions resize with the system. Larger
            // accessibility labels can still wrap beyond this minimum.
            "buttonHeight": Double(min(72, max(44, ceil(headline.lineHeight + 22)))),
            "topBarHeight": Double(chrome?.topBarHeight ?? max(48, headline.lineHeight + 12) + 6),
            "railWidth": Double(chrome?.railWidth ?? 0),
            "lowPower": ProcessInfo.processInfo.isLowPowerModeEnabled,
            "reduceMotion": UIAccessibility.isReduceMotionEnabled,
            "reduceTransparency": UIAccessibility.isReduceTransparencyEnabled,
            "boldText": UIAccessibility.isBoldTextEnabled,
            "increaseContrast": UIAccessibility.isDarkerSystemColorsEnabled
        ]
        if let bars = windowBars {
            preferences["windowBars"] = ["placement": bars.placement, "inset": Double(bars.inset),
                                         "top": Double(bars.region?.minY ?? 0)] as JSObject
        }
        return preferences
    }

    @objc private func interfacePreferencesChanged() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if UIAccessibility.isReduceTransparencyEnabled {
                self.controlGlass?.clear()
                self.sheetGlass?.discardAll()
            }
            self.notifyListeners("interfacePreferencesChanged", data: self.interfacePreferences())
        }
    }

    @objc func getInterfacePreferences(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { call.reject("interface_unavailable"); return }
            call.resolve(self.interfacePreferences())
        }
    }

    private func friendInviteURL(_ call: CAPPluginCall) -> URL? {
        guard let value = call.getString("url"),
              value.range(of: #"\Ahttps://movo\.nasrinai\.com/friend#invite=[A-Za-z0-9_-]{43}\z"#,
                          options: .regularExpression) != nil,
              let url = URL(string: value) else {
            call.reject("invalid_friend_invite")
            return nil
        }
        return url
    }

    @objc func shareFriendInvite(_ call: CAPPluginCall) {
        guard let url = friendInviteURL(call) else { return }
        var items: [Any] = [url]
        if let encoded = call.getString("image") {
            let prefix = "data:image/png;base64,"
            guard encoded.hasPrefix(prefix), encoded.utf8.count <= 1_500_000,
                  let data = Data(base64Encoded: String(encoded.dropFirst(prefix.count))), data.count <= 1_000_000,
                  data.starts(with: [137, 80, 78, 71, 13, 10, 26, 10]),
                  let source = CGImageSourceCreateWithData(data as CFData, nil),
                  let properties = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
                  let width = properties[kCGImagePropertyPixelWidth] as? NSNumber,
                  let height = properties[kCGImagePropertyPixelHeight] as? NSNumber,
                  width.intValue > 0, height.intValue > 0, width.intValue <= 1200, height.intValue <= 1200,
                  let image = UIImage(data: data) else { call.reject("invalid_friend_card"); return }
            items.insert(image, at: 0)
        }
        let activityItems = items
        DispatchQueue.main.async { [weak self] in
            guard let presenter = self?.bridge?.viewController, presenter.presentedViewController == nil else {
                call.reject("share_unavailable")
                return
            }
            let share = UIActivityViewController(activityItems: activityItems, applicationActivities: nil)
            share.popoverPresentationController?.sourceView = presenter.view
            share.popoverPresentationController?.sourceRect = CGRect(
                x: presenter.view.bounds.midX, y: presenter.view.bounds.midY, width: 1, height: 1
            )
            share.completionWithItemsHandler = { _, completed, _, error in
                if error != nil { call.reject("share_unavailable") }
                else { call.resolve(["completed": completed]) }
            }
            presenter.present(share, animated: !UIAccessibility.isReduceMotionEnabled)
        }
    }

    // The user confirms export before calling this bridge, then chooses a
    // destination in the system dialog. No HTML, URL, account ID or disk cache.
    @objc func printMonthlyReview(_ call: CAPPluginCall) {
        guard let rows = call.getArray("rows", [String].self), !rows.isEmpty, rows.count <= 3000,
              rows.first?.first == "title" else { call.reject("invalid_report"); return }
        var units = 0
        for row in rows {
            guard let kind = row.first, ["title", "heading", "note", "row"].contains(kind),
                  row.count == (kind == "row" ? 3 : 2),
                  row.allSatisfy({ $0.utf16.count <= 800 && !$0.unicodeScalars.contains(where: { $0.value < 32 || (127...159).contains($0.value) }) })
            else { call.reject("invalid_report"); return }
            units += row.reduce(0) { $0 + $1.utf16.count }
        }
        guard units <= 240_000 else { call.reject("report_size"); return }
        let rtl = call.getBool("rtl") == true
        DispatchQueue.main.async { [weak self] in
            guard UIApplication.shared.applicationState == .active, UIPrintInteractionController.isPrintingAvailable,
                  let host = self?.bridge?.viewController, host.presentedViewController == nil else {
                call.reject("print_unavailable")
                return
            }
            let result = NSMutableAttributedString(string: "")
            for row in rows {
                let kind = row[0]
                let text = (kind == "title" ? "MOVO · " : "") + row[1] +
                    (kind == "row" ? "    \u{2068}" + row[2] + "\u{2069}" : "") + "\n"
                let section = kind == "heading" || kind == "title"
                let style = NSMutableParagraphStyle()
                style.baseWritingDirection = rtl ? .rightToLeft : .leftToRight
                style.alignment = rtl ? .right : .left
                style.paragraphSpacingBefore = section ? 10 : 2
                style.paragraphSpacing = 3
                let size: CGFloat = kind == "title" ? 20 : section ? 14 : 11
                result.append(NSAttributedString(string: text, attributes: [
                    .paragraphStyle: style, .foregroundColor: UIColor.black,
                    .font: UIFont.systemFont(ofSize: size, weight: section ? .bold : .regular)
                ]))
            }
            let formatter = UISimpleTextPrintFormatter(attributedText: result)
            formatter.perPageContentInsets = UIEdgeInsets(top: 36, left: 36, bottom: 36, right: 36)
            let controller = UIPrintInteractionController.shared
            let info = UIPrintInfo(dictionary: nil)
            info.jobName = "MOVO"
            info.outputType = .general
            controller.printInfo = info
            controller.printFormatter = formatter
            let done: (UIPrintInteractionController, Bool, Error?) -> Void = { printer, completed, error in
                printer.printFormatter = nil
                if error != nil { call.reject("print_unavailable") }
                else { call.resolve(["completed": completed]) }
            }
            let animated = !UIAccessibility.isReduceMotionEnabled
            let shown: Bool
            if host.traitCollection.userInterfaceIdiom == .pad {
                let rect = CGRect(x: host.view.bounds.midX, y: host.view.bounds.midY, width: 1, height: 1)
                shown = controller.present(from: rect, in: host.view, animated: animated, completionHandler: done)
            } else {
                shown = controller.present(animated: animated, completionHandler: done)
            }
            if !shown {
                controller.printFormatter = nil
                call.reject("print_unavailable")
            }
        }
    }

    @objc func copyFriendInvite(_ call: CAPPluginCall) {
        guard let url = friendInviteURL(call) else { return }
        DispatchQueue.main.async {
            UIPasteboard.general.setItems([[UTType.url.identifier: url as NSURL]], options: [
                .localOnly: true,
                .expirationDate: Date().addingTimeInterval(3600)
            ])
            call.resolve()
        }
    }

    /// Alternate home-screen icons compiled from Assets.xcassets.
    private static let alternateIcons: Set<String> = [
        "AppIcon-Bronze", "AppIcon-Silver", "AppIcon-Gold", "AppIcon-Platinum",
        "AppIcon-Plain", "AppIcon-Bronze-Plain", "AppIcon-Silver-Plain", "AppIcon-Gold-Plain", "AppIcon-Platinum-Plain",
    ]


    // Auth credentials are persisted only in the device-bound Keychain and
    // unavailable until the device is unlocked. No iCloud Keychain/backup sync.
    private let authService = "com.nasrinai.movo.auth.v1"

    /// Keychain and Face ID answers come from other processes and can take seconds. Capacitor runs every plugin call on
    /// one serial queue, so waiting there froze the native header and tab bar. They keep their own order here instead.
    private let deviceQueue = DispatchQueue(label: "com.nasrinai.movo.device-calls", qos: .userInitiated)

    private func authQuery(_ key: String) -> [String: Any] {
        return [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: authService,
            kSecAttrAccount as String: key
        ]
    }

    private func authKey(_ call: CAPPluginCall) -> String? {
        guard let key = call.getString("key"),
              (key == "movo-autolog-key" || key == "movo-finance-cache-key-v1" || key == "movo-finance-vault-key-v1" || (key.hasPrefix("sb-") && key.contains("-auth-token"))),
              key.count < 128 else {
            call.reject("invalid_secure_auth_key")
            return nil
        }
        return key
    }

    @objc func secureGet(_ call: CAPPluginCall) { deviceQueue.async { self.readSecure(call) } }

    private func readSecure(_ call: CAPPluginCall) {
        guard let key = authKey(call) else { return }
        var query = authQuery(key)
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        if status == errSecItemNotFound {
            call.resolve(["value": NSNull()])
        } else if status == errSecSuccess, let data = item as? Data,
                  let value = String(data: data, encoding: .utf8) {
            call.resolve(["value": value])
        } else {
            call.reject("secure_auth_read_failed")
        }
    }

    @objc func secureSet(_ call: CAPPluginCall) { deviceQueue.async { self.writeSecure(call) } }

    private func writeSecure(_ call: CAPPluginCall) {
        guard let key = authKey(call) else { return }
        guard let value = call.getString("value") else {
            call.reject("invalid_secure_auth_value")
            return
        }
        var add = authQuery(key)
        let valueData = Data(value.utf8)
        add[kSecValueData as String] = valueData
        add[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let result = SecItemAdd(add as CFDictionary, nil)
        if result == errSecDuplicateItem {
            let updated: [String: Any] = [
                kSecValueData as String: valueData,
                kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            ]
            if SecItemUpdate(authQuery(key) as CFDictionary, updated as CFDictionary) != errSecSuccess {
                call.reject("secure_auth_write_failed")
                return
            }
        } else if result != errSecSuccess {
            call.reject("secure_auth_write_failed")
            return
        }
        call.resolve()
    }

    // One referral award per device (owner, 2026-12-22). A random value of its own, in this device's Keychain only, which
    // iOS currently keeps when the app is deleted. Sign-out must not remove it, so it is not an auth key. JavaScript
    // receives a one-way hash. A read or write failure is reported: a temporary value would count as a new device.
    private let referralDeviceQuery: [String: Any] = [
        kSecClass as String: kSecClassGenericPassword,
        kSecAttrService as String: "com.nasrinai.movo.referral-device.v1",
        kSecAttrAccount as String: "device"
    ]

    private func storedReferralDevice() -> (status: OSStatus, value: Data?) {
        var query = referralDeviceQuery
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(query as CFDictionary, &item)
        return (status, item as? Data)
    }

    @objc func referralDevice(_ call: CAPPluginCall) { deviceQueue.async { self.readReferralDevice(call) } }

    private func readReferralDevice(_ call: CAPPluginCall) {
        var stored = storedReferralDevice()
        if stored.status == errSecItemNotFound {
            var add = referralDeviceQuery
            add[kSecValueData as String] = Data(UUID().uuidString.utf8)
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            let added = SecItemAdd(add as CFDictionary, nil)
            if added == errSecSuccess || added == errSecDuplicateItem { stored = storedReferralDevice() }
        }
        guard stored.status == errSecSuccess, let value = stored.value, !value.isEmpty else {
            call.reject("referral_device_unavailable")
            return
        }
        let digest = SHA256.hash(data: Data("movo-referral-device:v1:ios:".utf8) + value)
        call.resolve(["id": digest.map { String(format: "%02x", $0) }.joined()])
    }

    @objc func secureRemove(_ call: CAPPluginCall) { deviceQueue.async { self.deleteSecure(call) } }

    private func deleteSecure(_ call: CAPPluginCall) {
        guard let key = authKey(call) else { return }
        let status = SecItemDelete(authQuery(key) as CFDictionary)
        if status == errSecSuccess || status == errSecItemNotFound {
            call.resolve()
        } else {
            call.reject("secure_auth_delete_failed")
        }
    }

    private var chrome: GlassChrome?
    private var statusNotice: GlassStatusNotice?
    private var sheetGlass: SheetGlass?
    private weak var controlGlass: ControlGlass?

    @objc func setControlGlass(_ call: CAPPluginCall) {
        let controls = call.getArray("controls", JSObject.self) ?? []
        let dark = call.getBool("dark") ?? false
        let rtl = call.getBool("rtl") ?? false
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let web = self.bridge?.webView, !controls.isEmpty else {
                self?.controlGlass?.clear()
                call.resolve(["shown": false])
                return
            }
            let host = self.controlGlass ?? ControlGlass(webView: web)
            self.controlGlass = host
            call.resolve(["shown": host.apply(controls, dark: dark, rtl: rtl)])
        }
    }

    private func sheetGlassHost() -> SheetGlass? {
        if let existing = sheetGlass { return existing }
        guard let web = bridge?.webView else { return nil }
        sheetGlass = SheetGlass(webView: web)
        return sheetGlass
    }

    private func sheetFrame(_ call: CAPPluginCall) -> CGRect? {
        guard let x = call.getDouble("x"), let y = call.getDouble("y"),
              let width = call.getDouble("width"), let height = call.getDouble("height"),
              [x, y, width, height].allSatisfy({ $0.isFinite }), width > 0, height > 0 else { return nil }
        return CGRect(x: x, y: y, width: width, height: height)
    }

    /// Native Liquid Glass behind the topmost web sheet (SheetGlass.swift, src/lib/nativeSheetGlass.js).
    @objc func captureSheetBackdrop(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), !id.isEmpty, id.count <= 64 else { call.resolve(["captured": false]); return }
        DispatchQueue.main.async { [weak self] in
            guard let glass = self?.sheetGlassHost() else { call.resolve(["captured": false]); return }
            glass.capture(id: id) { captured in call.resolve(["captured": captured]) }
        }
    }

    @objc func showSheetGlass(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), let frame = sheetFrame(call),
              let tint = sheetGlassColor(call.getString("tint"), alpha: call.getDouble("tintAlpha") ?? 0.66),
              let dim = sheetGlassColor(call.getString("dim"), alpha: call.getDouble("dimAlpha") ?? 0.4) else {
            call.resolve(["shown": false]); return
        }
        let radius = CGFloat(max(0, min(60, call.getDouble("radius") ?? 0)))
        let bottomRadius = CGFloat(max(0, min(60, call.getDouble("bottomRadius") ?? 0)))
        let dark = call.getBool("dark") ?? false
        DispatchQueue.main.async { [weak self] in
            let shown = self?.sheetGlassHost()?.show(id: id, frame: frame, radius: radius, bottomRadius: bottomRadius,
                                                     tint: tint, dim: dim, dark: dark) ?? false
            call.resolve(["shown": shown])
        }
    }

    @objc func showGuideGlass(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), id.hasPrefix("guide-"), id.count <= 64,
              let frame = sheetFrame(call), frame.width >= 44, frame.height >= 44,
              let base = UIColor(hex: call.getString("base")), let accent = UIColor(hex: call.getString("accent")),
              let radius = call.getDouble("radius"), radius.isFinite else {
            call.resolve(["shown": false]); return
        }
        let dark = call.getBool("dark") ?? false
        DispatchQueue.main.async { [weak self] in
            let shown = self?.sheetGlassHost()?.showGuide(id: id, frame: frame, radius: CGFloat(max(0, min(60, radius))),
                                                          base: base, accent: accent, dark: dark) ?? false
            call.resolve(["shown": shown])
        }
    }

    @objc func updateSheetGlass(_ call: CAPPluginCall) {
        guard let frame = sheetFrame(call) else { call.resolve(); return }
        let id = call.getString("id")
        DispatchQueue.main.async { [weak self] in
            self?.sheetGlass?.update(id: id, frame: frame)
            call.resolve()
        }
    }

    @objc func hideSheetGlass(_ call: CAPPluginCall) {
        let id = call.getString("id")
        DispatchQueue.main.async { [weak self] in
            self?.sheetGlass?.hide(id: id)
            call.resolve()
        }
    }

    @objc func releaseSheetBackdrop(_ call: CAPPluginCall) {
        let id = call.getString("id") ?? ""
        DispatchQueue.main.async { [weak self] in
            self?.sheetGlass?.release(id: id)
            call.resolve()
        }
    }

    @objc func biometricStatus(_ call: CAPPluginCall) { deviceQueue.async { self.readBiometricStatus(call) } }

    private func readBiometricStatus(_ call: CAPPluginCall) {
        let context = LAContext()
        var error: NSError?
        let available = context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &error)
        let type: String
        switch context.biometryType {
        case .faceID: type = "faceId"
        case .touchID: type = "touchId"
        default: type = available ? "biometric" : "none"
        }
        // Owner authentication can still work while biometry is locked out.
        let ownerAvailable = LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
        call.resolve(["available": available, "type": type, "deviceOwnerAvailable": ownerAvailable])
    }

    // Only the active profile gate requests this policy. iOS chooses the
    // initial challenge and owns all passcode entry, retries and cancellation.
    @objc func authenticateDeviceOwner(_ call: CAPPluginCall) { deviceQueue.async { self.verifyDeviceOwner(call) } }

    private func verifyDeviceOwner(_ call: CAPPluginCall) {
        let context = LAContext()
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else {
            call.resolve(["success": false])
            return
        }
        let reason = call.getString("reason") ?? "Unlock MOVO"
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { success, _ in
            call.resolve(["success": success])
        }
    }

    @objc func authenticate(_ call: CAPPluginCall) {
        let context = LAContext()
        context.localizedFallbackTitle = ""
        let reason = call.getString("reason") ?? "Unlock MOVO"
        context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: reason) { success, _ in
            call.resolve(["success": success])
        }
    }

    /// One-shot Apple Watch prompt: no auth token or financial data in UserDefaults.
    @objc func consumeWearRequest(_ call: CAPPluginCall) {
        let defaults = UserDefaults.standard
        let requested = defaults.string(forKey: MovoWearAction.key) ?? ""
        defaults.removeObject(forKey: MovoWearAction.key)
        defaults.removeObject(forKey: "movo.wear.quickLog.v1") // before 2.0
        call.resolve(["action": MovoWearAction.allowed.contains(requested) ? requested : NSNull()])
    }

    /// UIKit owns the actual icon and capability, including iPad.
    @objc func getAppIconState(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let app = UIApplication.shared
            call.resolve(["supported": app.supportsAlternateIcons, "name": app.alternateIconName ?? "default"])
        }
    }

    /// Badge app icons: only the compiled alternate icons are accepted; nil/empty restores the standard icon.
    @objc func setAppIcon(_ call: CAPPluginCall) {
        let requested = call.getString("name") ?? ""
        let name: String? = requested.isEmpty || requested == "default" ? nil : requested
        if let name = name, !Self.alternateIcons.contains(name) {
            call.reject("Unknown app icon.")
            return
        }
        DispatchQueue.main.async {
            guard UIApplication.shared.supportsAlternateIcons else {
                call.reject("This device cannot change the app icon.")
                return
            }
            if UIApplication.shared.alternateIconName == name {
                call.resolve(["name": name ?? "default"])
                return
            }
            UIApplication.shared.setAlternateIconName(name) { error in
                DispatchQueue.main.async {
                    if let error = error { call.reject(error.localizedDescription); return }
                    guard UIApplication.shared.alternateIconName == name else {
                        call.reject("app_icon_change_unconfirmed")
                        return
                    }
                    call.resolve(["name": name ?? "default"])
                }
            }
        }
    }

    /// Rate MOVO (src/lib/reviewPrompt.js): asks StoreKit to show Apple's own rating dialog in the active scene.
    /// Apple decides whether it appears (at most three times a year) and never reports what was rated.
    @objc func requestReview(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let scene = UIApplication.shared.connectedScenes
                .compactMap({ $0 as? UIWindowScene })
                .first(where: { $0.activationState == .foregroundActive }) else {
                call.resolve(["requested": false])
                return
            }
            if #available(iOS 16.0, *) {
                Task { @MainActor in AppStore.requestReview(in: scene) }
            } else {
                SKStoreReviewController.requestReview(in: scene)
            }
            call.resolve(["requested": true])
        }
    }

    @objc func setStatusNotice(_ call: CAPPluginCall) {
        guard let id = call.getString("id"), !id.isEmpty, id.count <= 48 else {
            call.resolve(["shown": false])
            return
        }
        let hide = call.getBool("hide") ?? false
        let text = call.getString("message") ?? ""
        let progress = call.getBool("progress") ?? false
        let bottom = CGFloat(call.getDouble("bottom") ?? 80)
        let width = CGFloat(call.getDouble("width") ?? 0)
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let host = self.bridge?.viewController?.view, !hide else {
                if hide { self?.statusNotice?.hide(id) }
                call.resolve(["shown": false])
                return
            }
            if self.statusNotice == nil { self.statusNotice = GlassStatusNotice(host: host) }
            let scale = width > 0 ? host.bounds.width / width : 1
            let shown = self.statusNotice?.present(id, message: text, offset: bottom * scale, progress: progress) ?? false
            call.resolve(["shown": shown])
        }
    }

    @objc func setChrome(_ call: CAPPluginCall) {
        let theme = call.getString("theme")
        let accent = call.getString("accent")
        let top = call.getObject("top")
        let dock = call.getObject("dock")
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let host = self.bridge?.viewController?.view else {
                call.reject("The app view is not ready.")
                return
            }
            if self.chrome == nil {
                self.chrome = GlassChrome(host: host, scrollView: self.bridge?.webView?.scrollView) { [weak self] data in
                    self?.notifyListeners("chromeTap", data: data)
                }
                self.chrome?.barRegion = self.windowBars?.region
            }
            self.chrome?.apply(theme: theme, accent: accent, top: top, dock: dock)
            call.resolve(self.interfacePreferences())
        }
    }
}
