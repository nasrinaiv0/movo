"""Capture-only changes to the Watch app: open on a chosen state so a Mac can photograph it. Never merged."""
from pathlib import Path
path = Path('ios/App/MOVOWatch/MOVOWatchApp.swift')
text = path.read_text()
for old, new in [
    ('@Published private(set) var handoff: WatchHandoff?', '@Published var handoff: WatchHandoff?'),
    ('            WatchHome(bridge: bridge)\n', """            WatchHome(bridge: bridge)
                .dynamicTypeSize(CommandLine.arguments.contains("--capture-large") ? DynamicTypeSize.accessibility3 ... .accessibility3 : DynamicTypeSize.xSmall ... .accessibility5)
                .defaultScrollAnchor(CommandLine.arguments.contains("--capture-end") ? .bottom : .top)
                .onAppear {
                    let arguments = CommandLine.arguments
                    if arguments.contains("--capture-sending") { bridge.handoff = .sending }
                    if arguments.contains("--capture-sent") { bridge.handoff = .sent }
                    // The real path: with no iPhone beside it, the watch must say so.
                    if arguments.contains("--capture-tap") { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { bridge.request(.income) } }
                }
"""),
]:
    assert text.count(old) == 1, old
    text = text.replace(old, new)
path.write_text(text)
