"""Capture-only copy of the Watch app: open further down the page, or show the words it gives after a tap."""
from pathlib import Path
path = Path('ios/App/MOVOWatch/MOVOWatchApp.swift')
text = path.read_text()
anchor = "                .scrollIndicators(.hidden)\n"
assert text.count(anchor) == 1
path.write_text(text.replace(anchor, anchor + """                .onAppear {
                    let arguments = CommandLine.arguments
                    if arguments.contains("--capture-sent") { bridge.message = "Open MOVO on your iPhone to finish." }
                    if arguments.contains("--capture-sending") { bridge.message = "Contacting iPhone\u2026" }
                    if arguments.contains("--capture-more") {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { page.scrollTo(WatchPhoneAction.ask, anchor: UnitPoint(x: 0.5, y: 0.93)) }
                    }
                }
"""))
text = path.read_text()
for old, new in [
    ('                            .id("status")\n', '                            .id("status")\n                            .opacity(CommandLine.arguments.contains("--capture-more") ? 0 : 1)\n'),
    ('                    .padding(.vertical, 12)\n', '                    .padding(.vertical, 12)\n                    .dynamicTypeSize(CommandLine.arguments.contains("--capture-small") ? DynamicTypeSize.xSmall ... .xSmall : DynamicTypeSize.xSmall ... .accessibility5)\n'),
]:
    assert text.count(old) == 1, old
    text = text.replace(old, new)
path.write_text(text)
