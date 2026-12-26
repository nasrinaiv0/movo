import AppIntents
import Foundation

/// Keep one request in the foreground app process. Neither Shortcuts input nor
/// financial details go into a URL, shared defaults, the pasteboard or a log.
@MainActor
enum MOVOShortcutInbox {
    nonisolated static let changed = Notification.Name("MOVOShortcutReady")
    private static var pending: (id: UUID, deadline: Date, fields: [String: String])?
    private static let lifetime: TimeInterval = 120

    static func enqueue(_ fields: [String: String]) throws {
        let now = Date()
        if let request = pending, request.deadline > now, request.deadline.timeIntervalSince(now) <= lifetime {
            throw MOVOIntentError.busy
        }
        let id = UUID()
        pending = (id, now.addingTimeInterval(lifetime), fields)
        DispatchQueue.main.asyncAfter(deadline: .now() + lifetime) {
            if pending?.id == id { pending = nil }
        }
        NotificationCenter.default.post(name: changed, object: nil)
    }

    static func consume() -> [String: String]? {
        defer { pending = nil }
        guard let request = pending else { return nil }
        let remaining = request.deadline.timeIntervalSinceNow
        guard remaining > 0, remaining <= lifetime else { return nil }
        var fields = request.fields
        fields["requestID"] = request.id.uuidString.lowercased()
        return fields
    }
}

private enum MOVOIntentError: Error, LocalizedError {
    case invalidAmount, invalidText, sameAccount, busy

    var errorDescription: String? {
        switch self {
        case .invalidAmount: return "Enter a positive amount below 100 million with up to two decimal places."
        case .invalidText: return "Check that each field contains a single, complete entry."
        case .sameAccount: return "Choose two different accounts."
        case .busy: return "Open MOVO and finish the previous request first."
        }
    }
}

private func amountString(_ amount: Double) throws -> String {
    guard amount.isFinite, amount > 0, amount < 100_000_000,
          (amount * 100).rounded() / 100 == amount else { throw MOVOIntentError.invalidAmount }
    return String(amount)
}

private func field(_ value: String, limit: Int = 160) throws -> String {
    let trimmed = value.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !trimmed.isEmpty, trimmed.utf16.count <= limit else { throw MOVOIntentError.invalidText }
    return trimmed
}

private func optionalField(_ value: String?, limit: Int = 100) throws -> String {
    guard let value, !value.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return "" }
    return try field(value, limit: limit)
}

// Currency and time are optional so existing actions still work. A supplied
// currency constrains account selection instead of converting the payment.
private func transactionFields(_ fields: [String: String], currency: String?, date: Date?) throws -> [String: String] {
    var result = fields
    let code = try optionalField(currency, limit: 3).uppercased()
    if !code.isEmpty {
        guard code.range(of: "^[A-Z]{3}$", options: .regularExpression) != nil else { throw MOVOIntentError.invalidText }
        result["currency"] = code
    }
    if let date { result["occurredAt"] = ISO8601DateFormatter().string(from: date) }
    return result
}

// Keep the existing intent and parameter names so installed Shortcuts keep working.
@available(iOS 16.0, *)
struct ReviewMOVOExpenseIntent: AppIntent {
    static var title: LocalizedStringResource = "Review an expense in MOVO"
    static var description = IntentDescription("Prepare one purchase for review. The person chooses Save in MOVO to record it.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Amount", description: "Positive amount spent, without a currency symbol.")
    var amount: Double
    @Parameter(title: "Merchant", description: "Store name or description of the purchase.")
    var merchant: String
    @Parameter(title: "Account", description: "Optional name of the MOVO account that paid.")
    var account: String?

    @Parameter(title: "Category") var category: String?
    @Parameter(title: "Note") var note: String?
    @Parameter(title: "Currency code", description: "Optional three-letter ISO currency code, such as PHP or EUR. Leave empty when unspecified.")
    var currency: String?
    @Parameter(title: "Transaction date", description: "When this happened. Leave empty for now.")
    var transactionDate: Date?

    func perform() async throws -> some IntentResult {
        let fields = try transactionFields(
            ["kind": "expense", "amount": amountString(amount), "merchant": field(merchant), "account": optionalField(account),
             "category": optionalField(category, limit: 50), "note": optionalField(note, limit: 250)],
            currency: currency, date: transactionDate
        )
        try await MOVOShortcutInbox.enqueue(fields)
        return .result()
    }
}

@available(iOS 16.0, *)
struct ReviewMOVOIncomeIntent: AppIntent {
    static var title: LocalizedStringResource = "Review income in MOVO"
    static var description = IntentDescription("Prepare received income for review. Save in MOVO to record it.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Amount", description: "Positive amount received, without a currency symbol.")
    var amount: Double
    @Parameter(title: "Payer", description: "Who paid or what the income was for.")
    var payer: String
    @Parameter(title: "Account", description: "Optional name of the MOVO account that received the income.")
    var account: String?

    @Parameter(title: "Category") var category: String?
    @Parameter(title: "Note") var note: String?
    @Parameter(title: "Currency code", description: "Optional three-letter ISO currency code, such as PHP or EUR. Leave empty when unspecified.")
    var currency: String?
    @Parameter(title: "Transaction date", description: "When this happened. Leave empty for now.")
    var transactionDate: Date?

    func perform() async throws -> some IntentResult {
        let fields = try transactionFields(
            ["kind": "income", "amount": amountString(amount), "merchant": field(payer), "account": optionalField(account),
             "category": optionalField(category, limit: 50), "note": optionalField(note, limit: 250)],
            currency: currency, date: transactionDate
        )
        try await MOVOShortcutInbox.enqueue(fields)
        return .result()
    }
}

@available(iOS 16.0, *)
struct ReviewMOVOTransferIntent: AppIntent {
    static var title: LocalizedStringResource = "Review a transfer in MOVO"
    static var description = IntentDescription("Prepare a record of a past transfer between two of your own accounts. This never moves money. Save the record in MOVO.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Amount", description: "Positive amount already transferred.")
    var amount: Double
    @Parameter(title: "From account", description: "Name of the MOVO account the money left.")
    var fromAccount: String
    @Parameter(title: "To account", description: "Name of the MOVO account the money entered, in the same currency.")
    var toAccount: String

    @Parameter(title: "Currency code", description: "Optional three-letter ISO currency code, such as PHP or EUR. Leave empty when unspecified.")
    var currency: String?
    @Parameter(title: "Transaction date", description: "When this happened. Leave empty for now.")
    var transactionDate: Date?

    func perform() async throws -> some IntentResult {
        let from = try field(fromAccount, limit: 100)
        let to = try field(toAccount, limit: 100)
        guard from.caseInsensitiveCompare(to) != .orderedSame else { throw MOVOIntentError.sameAccount }
        let fields = try transactionFields(
            ["kind": "transfer", "amount": amountString(amount), "from": from, "to": to],
            currency: currency, date: transactionDate
        )
        try await MOVOShortcutInbox.enqueue(fields)
        return .result()
    }
}

@available(iOS 16.0, *)
struct ReviewMOVOApplePayIntent: AppIntent {
    static var title: LocalizedStringResource = "Review a wallet payment in MOVO"
    static var description = IntentDescription("Use the transaction’s amount, merchant and card to prepare a payment record for review.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Amount") var amount: Double
    @Parameter(title: "Merchant") var merchant: String
    @Parameter(title: "Card or Pass") var card: String?

    @Parameter(title: "Currency code", description: "Optional three-letter ISO currency code, such as PHP or EUR. Leave empty when unspecified.")
    var currency: String?
    @Parameter(title: "Transaction date", description: "When this happened. Leave empty for now.")
    var transactionDate: Date?

    func perform() async throws -> some IntentResult {
        let fields = try transactionFields(
            ["kind": "applepay", "amount": amountString(amount), "merchant": field(merchant), "account": optionalField(card)],
            currency: currency, date: transactionDate
        )
        try await MOVOShortcutInbox.enqueue(fields)
        return .result()
    }
}

@available(iOS 16.0, *)
enum MOVOAlertSource: String, AppEnum {
    case notifications, sms, wallet
    case issuer = "applepay-alerts"

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Payment alert source")
    static var caseDisplayRepresentations: [Self: DisplayRepresentation] = [
        .notifications: "Bank or wallet app", .sms: "Bank SMS", .wallet: "Wallet", .issuer: "Card issuer"
    ]
}

@available(iOS 16.0, *)
struct ReviewMOVOPaymentAlertIntent: AppIntent {
    static var title: LocalizedStringResource = "Review a payment alert in MOVO"
    static var description = IntentDescription("Read one completed payment alert on this device. Only pass messages from a known sender. Exclude sign-in and verification codes.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Source") var source: MOVOAlertSource
    @Parameter(title: "Alert text") var text: String
    @Parameter(title: "Bank or wallet name") var institution: String?

    func perform() async throws -> some IntentResult {
        try await MOVOShortcutInbox.enqueue(["kind": source.rawValue, "text": field(text, limit: 600),
                                             "app": optionalField(institution, limit: 60)])
        return .result()
    }
}

@available(iOS 16.0, *)
struct ReviewMOVOSentenceIntent: AppIntent {
    static var title: LocalizedStringResource = "Review a spoken transaction in MOVO"
    static var description = IntentDescription("Review one sentence about a purchase, income or transfer. For example, I spent 150 on lunch using Cash.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Transaction sentence") var text: String

    func perform() async throws -> some IntentResult {
        try await MOVOShortcutInbox.enqueue(["kind": "voice", "text": field(text, limit: 300)])
        return .result()
    }
}

@available(iOS 16.0, *)
enum MOVOAutomationDestination: String, AppEnum {
    case scanner, scheduled, setup

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "MOVO destination")
    static var caseDisplayRepresentations: [Self: DisplayRepresentation] = [
        .scanner: "Receipt scanner", .scheduled: "Scheduled transactions", .setup: "Automatic logging"
    ]
}

@available(iOS 16.0, *)
struct OpenMOVOAutomationIntent: AppIntent {
    static var title: LocalizedStringResource = "Open a MOVO automation"
    static var description = IntentDescription("Open the receipt scanner, scheduled transactions or automatic logging settings.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Destination") var destination: MOVOAutomationDestination

    func perform() async throws -> some IntentResult {
        try await MOVOShortcutInbox.enqueue(["kind": destination.rawValue])
        return .result()
    }
}

@available(iOS 16.0, *)
struct AskMOVOIntent: AppIntent {
    static var title: LocalizedStringResource = "Ask MOVO on this device"
    static var description = IntentDescription("Open an on-device answer in MOVO after unlock. No balance is spoken on the Lock Screen.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Question", description: "For example, how much did I spend today?")
    var question: String

    func perform() async throws -> some IntentResult {
        try await MOVOShortcutInbox.enqueue(["kind": "ask", "question": field(question, limit: 300)])
        return .result()
    }
}

@available(iOS 16.0, *)
enum MOVOCompanionDestination: String, AppEnum {
    case spending, allowance, bills, planning, accounts, voiceRoom
    case moneyFlow, recent, breakdown, renewals, netWorth, limits, goals, widgets

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "MOVO tool")
    static var caseDisplayRepresentations: [Self: DisplayRepresentation] = [
        .spending: "Today's spending", .allowance: "Weekly allowance", .bills: "Upcoming bills",
        .planning: "Financial planning", .accounts: "Account switcher", .voiceRoom: "Voice companion",
        .moneyFlow: "Money flow", .recent: "Recent transactions", .breakdown: "Spending breakdown",
        .renewals: "Upcoming renewals", .netWorth: "Net worth", .limits: "Budget limits", .goals: "Savings goals",
        .widgets: "Widget gallery"
    ]
}

@available(iOS 16.0, *)
struct OpenMOVOCompanionIntent: AppIntent {
    static var title: LocalizedStringResource = "Open a MOVO financial tool"
    static var description = IntentDescription("Choose an account or see your financial information in the unlocked app.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    @Parameter(title: "Tool") var destination: MOVOCompanionDestination

    func perform() async throws -> some IntentResult {
        try await MOVOShortcutInbox.enqueue(["kind": destination.rawValue])
        return .result()
    }
}

/// Turns off balances everywhere in MOVO, and with that on its widgets. There is no spoken way to show them again.
@available(iOS 16.0, *)
struct HideMOVOBalancesIntent: AppIntent {
    static var title: LocalizedStringResource = "Hide balances in MOVO"
    static var description = IntentDescription("Hide amounts in MOVO and on its widgets. Show them again with the eye button in MOVO.")
    static var authenticationPolicy: IntentAuthenticationPolicy { .requiresLocalDeviceAuthentication }
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *) static var supportedModes: IntentModes { .foreground }

    func perform() async throws -> some IntentResult {
        try await MOVOShortcutInbox.enqueue(["kind": "hideBalances"])
        return .result()
    }
}

// The iOS 27.3 SDK's @AppIntent(.tool) adds ToolIntent conformance. Put it on
// versioned extensions so the same Shortcuts remain available back to iOS 16.
// Raw notifications and free-form dictation are deliberately excluded.
#if MOVO_SIRI_TOOLS
@available(iOS 27.3, *)
extension ReviewMOVOExpenseIntent: ToolIntent {}
@available(iOS 27.3, *)
extension ReviewMOVOIncomeIntent: ToolIntent {}
@available(iOS 27.3, *)
extension ReviewMOVOTransferIntent: ToolIntent {}
#endif

@available(iOS 16.0, *)
struct MOVOAppShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: ReviewMOVOExpenseIntent(),
            phrases: ["Review an expense in \(.applicationName)", "Track a purchase in \(.applicationName)"],
            shortTitle: "Review expense", systemImageName: "creditcard"
        )
        AppShortcut(
            intent: ReviewMOVOIncomeIntent(),
            phrases: ["Review income in \(.applicationName)", "Track income in \(.applicationName)"],
            shortTitle: "Review income", systemImageName: "arrow.down.circle"
        )
        AppShortcut(
            intent: ReviewMOVOTransferIntent(),
            phrases: ["Review a transfer in \(.applicationName)"],
            shortTitle: "Review transfer", systemImageName: "arrow.left.arrow.right"
        )
        AppShortcut(
            intent: ReviewMOVOSentenceIntent(),
            phrases: ["Review a transaction in \(.applicationName)"],
            shortTitle: "Review transaction", systemImageName: "mic"
        )
        AppShortcut(
            intent: AskMOVOIntent(),
            phrases: ["Ask \(.applicationName) about my finances", "Ask \(.applicationName) a question"],
            shortTitle: "Ask MOVO", systemImageName: "bubble.left"
        )
        AppShortcut(
            intent: OpenMOVOCompanionIntent(),
            phrases: ["Show \(\.$destination) in \(.applicationName)", "Show my \(\.$destination) in \(.applicationName)",
                      "Use a financial tool in \(.applicationName)"],
            shortTitle: "Financial tools", systemImageName: "chart.bar"
        )
        AppShortcut(
            intent: HideMOVOBalancesIntent(),
            phrases: ["Hide my balances in \(.applicationName)", "Hide balances in \(.applicationName)"],
            shortTitle: "Hide balances", systemImageName: "eye.slash"
        )
        AppShortcut(
            intent: OpenMOVOAutomationIntent(),
            phrases: ["Open an automation in \(.applicationName)", "Open \(\.$destination) in \(.applicationName)"],
            shortTitle: "Open automation", systemImageName: "bolt"
        )
    }
}
