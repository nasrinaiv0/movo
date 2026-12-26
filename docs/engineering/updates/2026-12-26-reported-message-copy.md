# Keeping a copy of a reported message, 26 December 2026

The owner asked for two things: keep a copy of reported messages, and update the Privacy Policy. Until now a message report held only references. Either person could delete the case by blocking or removing the other.

## What changed

- **Database, `20261226060000_movo_friend_report_copy.sql`.** A new message report stores the text, the kind of message and the time it was sent. The connection and message ids stay as plain values, so removing the thread no longer removes the report. **Applied to the live database on 26 December at 06:59 UTC**, with the owner's approval and after the PostgreSQL 17.11 and 18 checks of this pull request passed.
- **When the copy goes.** Closing a case, by "Mark reviewed" or "Dismiss report", deletes the text. Escalating keeps it. Deleting either account deletes the report with its copy. The server role cannot change the stored text.
- **What is never copied.** A shared transaction card is noted as a card, without its details. Other messages in the thread are not touched.
- **Owner console.** The note above the friend reports says that the stored text is deleted when a report is closed.
- **Privacy Policy, section 20.** It says what a message report stores, who can read the copy, that blocking or removing does not delete it, and when it is deleted. New effective date: 26 December 2026. Everyone accepts the documents again (`LEGAL_VERSION` 2026-12-26-r1). The Terms are unchanged.

The Report button on messages stays hidden while `MOVO_FRIEND_MESSAGE_REPORTS_ENABLED` is off.

## Choices the owner can change

- The copy is deleted when the case is closed. A closed case could not be opened before either, and no retention period had been decided. Keeping the text for a fixed time afterwards needs a period from the owner and a scheduled clean-up.
- An open or escalated case has no time limit.
- A person who deletes their account also deletes the case. The policy promises account deletion.

## State of the earlier update

`20261226020000` was applied to the live database on 26 December with the owner's approval. The review screens are on for the owner account only. The two waiting reports both involve that account, so a second reviewer is needed to close them. The live database has no message reports, so this update converts nothing there.

## Checks

- Local PostgreSQL 16, in the repository's order and in the order of the live database: the new `friend_report_copy.test.sql` reports two texts from one person, then blocks and removes from each side. The friend, chat, deletion and AI report tests pass in the first order. In the second, `ai_reporting_candidate.test.sql` stops because it signs in without a live session; it did so before this change.
- Two tests expected a removal to delete the report. They now expect the report to stay and the thread to go, which is the change the owner asked for.
- A report and a removal at the same moment, tried with two connections: the report that comes first survives with its text; a report after the removal is refused. CI repeats this on PostgreSQL 17.11 and 18.

## On the live database

The three functions match the tested file. A trial with a made-up message, rolled back afterwards, reported it, removed the friend, opened the report and closed it: the text stayed readable after the removal and was gone after closing. Both existing reports are unchanged, no client gained access and the server role cannot rewrite the text.

## Order of release

The switch for the Report button is on the server, but the policy is part of each iPhone and Android build. Turning the switch on early would show the button in installed apps that still carry the old policy. The order is:

1. The database update (done).
2. The website with the new policy.
3. New iPhone and Android builds from this commit or later, in people's hands.
4. `MOVO_FRIEND_MESSAGE_REPORTS_ENABLED`, with the owner's separate approval.

The current website works with or without the database update.

## Rollback

Revert the pull request; the added columns can stay. The database update is live, so the report function still copies the text while the reverted policy would say that it does not. The Report switch must stay off in that state.

If the merge happens after 26 December, move the policy date and `LEGAL_VERSION` to the day of publication first.
