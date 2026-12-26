import ActivityKit
import Foundation
import SwiftUI
import WidgetKit

private struct ActivityPresentation {
    let state: MOVOSessionDisplay
    let stale: Bool
    init(_ context: ActivityViewContext<MOVOAllowance>) {
        state = context.state
        stale = context.isStale || state.expiry <= Date()
    }
    var hidden: Bool { stale || state.hidden }
    var title: String { stale ? "MOVO" : state.title }
    var remaining: String { hidden ? "••••" : state.remaining ?? "••••" }
    var spent: String { hidden ? "" : state.spent ?? "" }
    var percent: Int? { hidden ? nil : state.progress }
    var saving: Bool { state.kind == "savings" }
    func portrait(_ size: CGFloat) -> some View {
        MOVOPose(sign: stale ? "aries" : state.sign, index: stale ? 3 : percent == 100 && saving ? 2 : 0,
                 size: size)
    }
    var amount: some View {
        ViewThatFits(in: .horizontal) {
            Text(verbatim: remaining).font(.headline).fixedSize()
            Text(verbatim: remaining).font(.caption.bold()).fixedSize()
            Text("••••")
        }.monospacedDigit().privacySensitive()
    }
    var summary: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(verbatim: title).font(.subheadline).lineLimit(1)
            if !stale {
                HStack {
                    Text("Remaining").font(.caption)
                    amount
                }
            }
        }
    }
    @ViewBuilder var progress: some View {
        if let percent {
            VStack(alignment: .leading, spacing: 5) {
                ProgressView(value: Double(percent), total: 100).tint(.mint)
                HStack {
                    if saving { Text("Savings") } else { Text("Spending") }
                    Text(verbatim: spent).monospacedDigit().lineLimit(1)
                    Spacer()
                    Text(state.expiry, style: .time).monospacedDigit()
                }.font(.caption)
            }.privacySensitive()
        }
    }
    @ViewBuilder var action: some View {
        if !stale && !saving {
            Link(destination: MOVOCardPolicy.url("quick")) {
                Label("Quick add", systemImage: "plus.circle.fill").labelStyle(.iconOnly)
                    .font(.title2).frame(width: 44, height: 44)
            }
        }
    }
}

struct MOVOActivityWidget: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: MOVOAllowance.self) { context in
            let display = ActivityPresentation(context)
            HStack(spacing: 12) {
                display.portrait(66)
                VStack(alignment: .leading, spacing: 9) {
                    display.summary
                    display.progress
                }
                Spacer(minLength: 0)
                display.action
            }
            .padding()
            .widgetURL(MOVOCardPolicy.url("session"))
            .activitySystemActionForegroundColor(.primary)
        } dynamicIsland: { context in
            let display = ActivityPresentation(context)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { display.portrait(51) }
                DynamicIslandExpandedRegion(.center) { display.summary }
                DynamicIslandExpandedRegion(.trailing) { display.action }
                DynamicIslandExpandedRegion(.bottom) { display.progress.padding(.horizontal, 12) }
            } compactLeading: {
                display.portrait(23)
            } compactTrailing: {
                if let percent = display.percent {
                    Text(verbatim: String(percent) + "%").monospacedDigit().font(.caption).privacySensitive()
                } else {
                    Image(systemName: "lock.fill").accessibilityLabel("MOVO")
                }
            } minimal: {
                display.portrait(20)
            }
            .widgetURL(MOVOCardPolicy.url("session"))
            .keylineTint(.mint)
        }
    }
}
