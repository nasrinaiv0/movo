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
                        DispatchQueue.main.asyncAfter(deadline: .now() + 1) { page.scrollTo(WatchPhoneAction.ask, anchor: .bottom) }
                    }
                }
"""))
