import AppIntents
import WidgetKit

@available(iOS 17.0, *)
struct HideMOVOAmounts: AppIntent {
    static var title: LocalizedStringResource = "Hide balances"
    static var isDiscoverable: Bool = false

    func perform() async throws -> some IntentResult {
        try MOVOCardStore.hide()
        // Every widget, whichever entry of iOS's list it came from: none may keep an amount.
        WidgetCenter.shared.reloadAllTimelines()
        return .result()
    }
}

/// Shows other parts in a mixed widget. iOS draws the tapped widget again when this ends.
@available(iOS 17.0, *)
struct ShuffleMOVOMix: AppIntent {
    static var title: LocalizedStringResource = "Shuffle"
    static var isDiscoverable: Bool = false

    func perform() async throws -> some IntentResult {
        try MOVOCardStore.shuffle()
        return .result()
    }
}

/// Shows another day in Week by category. iOS draws the tapped widget again when this ends.
@available(iOS 17.0, *)
struct ShowMOVODay: AppIntent {
    static var title: LocalizedStringResource = "Week by category"
    static var isDiscoverable: Bool = false

    @Parameter(title: "Days") var day: Int
    init() {}
    init(_ day: Int) { self.day = day }

    func perform() async throws -> some IntentResult {
        try MOVOCardStore.show(day: day)
        return .result()
    }
}

@available(iOS 18.0, *)
enum MOVOControlDestination: String, AppEnum {
    case quick
    static let typeDisplayRepresentation = TypeDisplayRepresentation(name: "MOVO")
    static let caseDisplayRepresentations: [Self: DisplayRepresentation] = [.quick: "Quick add"]
}

/// The same intent belongs to the host and extension. Only the foreground
/// host can request an empty entry, through the existing authenticated inbox.
@available(iOS 18.0, *)
struct OpenMOVOControl: OpenIntent {
    static var title: LocalizedStringResource = "Quick add"
    static var isDiscoverable: Bool = false
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "MOVO") var target: MOVOControlDestination
    init() {}
    init(_ destination: MOVOControlDestination) { target = destination }

    func perform() async throws -> some IntentResult {
        #if MOVO_WIDGET_HOST
        try await MOVOShortcutInbox.enqueue(["kind":"widgetQuick"])
        #endif
        return .result()
    }
}
