import Capacitor
import FoundationModels
import UIKit

// The iPhone's own language model works out what a question is about. It gets the question and nothing else: no
// record, name or amount. It can only pick from the fixed words below, so it never writes an answer or a number.
// MOVO's own code checks the words (src/lib/questionReader.js) and does the math.
//
// Every use names SystemLanguageModel.default, the model on this device. FoundationModels is linked weakly, because
// MOVO also runs on iOS versions without it.

@available(iOS 26.0, *)
@Generable(description: "What one question about a person's own money records asks for")
struct MOVOQuestion {
    @Guide(description: "yes when the question names one shop, brand, person, account or product, otherwise no",
           .anyOf(["no", "yes"]))
    var specific: String
    @Guide(description: "What is asked. summary is income and spending together. topCategories is where most money went. latest is the newest record. balance is the money in all accounts. budget is what is left of spending limits. bills is what must be paid soon. safeToSpend is what can still be spent. savings is money set aside for goals. debt is money owed. purchase is whether something is affordable. other is everything else, also advice, predictions and explanations",
           .anyOf(["other", "spending", "income", "summary", "topCategories", "latest", "balance", "budget", "bills", "safeToSpend", "savings", "debt", "purchase"]))
    var topic: String
    @Guide(description: "The time the question names. none when it names no time. another when it names a time that is not in this list",
           .anyOf(["none", "today", "yesterday", "thisWeek", "lastWeek", "thisMonth", "lastMonth", "thisYear", "another"]))
    var period: String
    @Guide(description: "The kind of spending the question names. none when it names no kind. another when the kind is narrower than this list or not in it",
           .anyOf(["none", "food", "transport", "housing", "bills", "shopping", "health", "personal_care", "entertainment", "travel", "education", "financial", "another"]))
    var category: String
}

@available(iOS 26.0, *)
@MainActor
final class MOVOQuestionReader {
    static let shared = MOVOQuestionReader()
    private var task: Task<[String: String]?, Never>?

    private init() {
        NotificationCenter.default.addObserver(forName: UIApplication.didEnterBackgroundNotification,
                                               object: nil, queue: .main) { _ in
            Task { @MainActor in MOVOQuestionReader.shared.cancel() }
        }
    }

    static func status(_ language: String) -> String {
        let model = SystemLanguageModel.default
        switch model.availability {
        case .available: return model.supportsLocale(Locale(identifier: language)) ? "ready" : "language"
        case .unavailable(.appleIntelligenceNotEnabled): return "off"
        case .unavailable(.modelNotReady): return "downloading"
        default: return "device"
        }
    }

    func cancel() {
        task?.cancel()
        task = nil
    }

    /// A new session for each question: nothing is remembered. Any error means "not understood".
    func read(_ question: String, language: String) async -> [String: String]? {
        cancel()
        let instructions = """
        You sort one question about a person's own money records. Choose one option for every field. \
        Never answer the question. When unsure, choose other. The person's locale is \(language).
        """
        let reading = Task { @MainActor () -> [String: String]? in
            let session = LanguageModelSession(model: SystemLanguageModel.default, instructions: instructions)
            guard let reply = try? await session.respond(to: question, generating: MOVOQuestion.self,
                                                         options: GenerationOptions(samplingMode: .greedy)),
                  !Task.isCancelled else { return nil }
            return ["specific": reply.content.specific, "topic": reply.content.topic,
                    "period": reply.content.period, "category": reply.content.category]
        }
        task = reading
        return await reading.value
    }
}

extension MovoNativePlugin {
    @objc func questionReaderStatus(_ call: CAPPluginCall) {
        let language = call.getString("language") ?? ""
        guard #available(iOS 26.0, *) else { call.resolve(["status": "device"]); return }
        Task { @MainActor in call.resolve(["status": MOVOQuestionReader.status(language)]) }
    }

    @objc func readQuestion(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *), let question = call.getString("question"), !question.isEmpty,
              question.utf16.count <= 300, let language = call.getString("language"), language.count <= 32 else {
            call.resolve()
            return
        }
        Task { @MainActor in
            guard UIApplication.shared.applicationState == .active, MOVOQuestionReader.status(language) == "ready",
                  let choice = await MOVOQuestionReader.shared.read(question, language: language) else {
                call.resolve()
                return
            }
            call.resolve(["choice": choice])
        }
    }

    @objc func cancelQuestion(_ call: CAPPluginCall) {
        guard #available(iOS 26.0, *) else { call.resolve(); return }
        Task { @MainActor in
            MOVOQuestionReader.shared.cancel()
            call.resolve()
        }
    }
}
