# Native Android API compatibility follow-up

Date: 2026-11-30 PHT. Contributor: ChatGPT. Parent `83e627341fbf41a294bd47e2e130aac117ad1eae`. Static review of the new selector caught use of Java String.isBlank(), which can be unavailable on older Android runtime APIs. Use trim().isEmpty() instead; same ASCII token/plan validation, no reliance on a newer Android String API. No billing behavior, server gate, dependency or production change. Fresh native build and device acceptance remain required.
