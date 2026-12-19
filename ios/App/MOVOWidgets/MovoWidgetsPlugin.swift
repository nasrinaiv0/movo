import ActivityKit
import Capacitor
import Foundation
import UIKit
import WidgetKit

/// Registered only in the opt-in widget host produced by the staging tool.
/// No API reads financial content from the group back into a web view.
@available(iOS 17.0, *)
@objc(MovoWidgetsPlugin)
public final class MovoWidgetsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MovoWidgetsPlugin"
    public let jsName = "MovoWidgets"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "publish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "beginSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "refreshSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "endSession", returnType: CAPPluginReturnPromise)
    ]
    @MainActor private var last: Task<Void, Never>?
    @MainActor private var deadline: Task<Void, Never>?

    @objc func status(_ call: CAPPluginCall) {
        Task { @MainActor in
            call.resolve(["widget": (try? MOVOCardStore.location()) != nil,
                          "live": ActivityAuthorizationInfo().areActivitiesEnabled])
        }
    }

    @objc func publish(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                guard UIApplication.shared.isProtectedDataAvailable, UIApplication.shared.applicationState == .active,
                      let json = call.getString("packet") else { throw ProjectionError.unavailable }
                let packet = try MOVOCardPacket.decode(Data(json.utf8))
                try MOVOCardStore.save(packet)
                WidgetCenter.shared.reloadTimelines(ofKind: MOVOCardStore.widgetKind)
                call.resolve()
            } catch {
                try? MOVOCardStore.clear()
                WidgetCenter.shared.reloadTimelines(ofKind: MOVOCardStore.widgetKind)
                call.reject("widget_unavailable")
            }
        }
    }

    @objc func clear(_ call: CAPPluginCall) {
        Task { @MainActor in
            do {
                try MOVOCardStore.clear()
                WidgetCenter.shared.reloadTimelines(ofKind: MOVOCardStore.widgetKind)
                call.resolve()
            } catch {
                WidgetCenter.shared.reloadTimelines(ofKind: MOVOCardStore.widgetKind)
                call.reject("widget_clear_failed")
            }
        }
    }

    @MainActor private func finishAll() async {
        deadline?.cancel()
        deadline = nil
        for activity in Activity<MOVOAllowance>.activities {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
    }

    @MainActor private func apply(_ call: CAPPluginCall, begin: Bool) async {
        do {
            guard UIApplication.shared.applicationState == .active,
                  UIApplication.shared.isProtectedDataAvailable,
                  ActivityAuthorizationInfo().areActivitiesEnabled,
                  let json = call.getString("packet") else { throw ProjectionError.unavailable }
            let state = try MOVOSessionDisplay.decode(Data(json.utf8))
            let content = ActivityContent(state: state, staleDate: state.expiry)
            if begin {
                await finishAll()
                guard UIApplication.shared.applicationState == .active, state.expiry > Date() else {
                    throw ProjectionError.unavailable
                }
                _ = try Activity.request(attributes: MOVOAllowance(reference: state.id),
                                         content: content, pushType: nil)
            } else {
                // Never create an Activity because of a refresh or after user dismissal.
                guard let match = Activity<MOVOAllowance>.activities.first(where: {
                    $0.attributes.reference == state.id && $0.activityState == .active
                }) else { call.resolve(["active": false]); return }
                guard match.content.state.expires == state.expires, match.content.state.issued == state.issued,
                      match.content.state.kind == state.kind else { throw ProjectionError.unavailable }
                await match.update(content)
            }
            deadline?.cancel()
            deadline = Task { @MainActor in
                let wait = max(0, min(14_400, state.expiry.timeIntervalSinceNow))
                do { try await Task.sleep(nanoseconds: UInt64(wait * 1_000_000_000)) } catch { return }
                for activity in Activity<MOVOAllowance>.activities where activity.attributes.reference == state.id {
                    await activity.end(nil, dismissalPolicy: .immediate)
                }
            }
            call.resolve(["active": true])
        } catch {
            await finishAll()
            call.reject("session_unavailable")
        }
    }

    @MainActor private func queue(_ call: CAPPluginCall, begin: Bool?) {
        let previous = last
        last = Task { @MainActor [weak self] in
            await previous?.value
            guard let self else { call.reject("session_unavailable"); return }
            if let begin { await apply(call, begin: begin) }
            else { await finishAll(); call.resolve() }
        }
    }

    @objc func beginSession(_ call: CAPPluginCall) { Task { @MainActor in queue(call, begin: true) } }
    @objc func refreshSession(_ call: CAPPluginCall) { Task { @MainActor in queue(call, begin: false) } }
    @objc func endSession(_ call: CAPPluginCall) { Task { @MainActor in queue(call, begin: nil) } }
}
