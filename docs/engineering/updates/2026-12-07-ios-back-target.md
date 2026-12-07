# Route iOS Back while the bridge acknowledges

Date 2026-12-07. Contributor Codex. Follow-up to PR #378.

The iOS acceptance run [47742067788](https://github.com/nasrinaiv0/movo/actions/runs/47742067788) reached Appearance and tapped Back, but Settings did not reappear. The source bridge could drop a Back tap between UIKit applying the new payload and JavaScript receiving the acknowledgement. UIKit now echoes the Back target for the screen it rendered. JavaScript routes a matching target to the current enabled web Back control even while the acknowledgement is pending. Replaced screens, covered or disabled controls, expired bridge updates and stopped listeners cannot accept that tap.

The JavaScript regression covers an unresolved acknowledgement and a tap for a replaced screen. XCTest records a screenshot and accessibility diagnostics if Back fails to return to Settings. Hosted iOS and physical-device acceptance remain open. Data, permissions and Android behavior are unchanged. Revert the commit to restore the prior native bridge behavior.
