# Review desk for reported friends, 26 December 2026

> Later the same day the database update was applied and the review screens were turned on for the owner account. The owner decided to keep a copy of reported messages: see [the follow-up](2026-12-26-reported-message-copy.md). The text below describes the state at the merge.

The owner asked for the open items to be finished. A person can report a friend, and the owner console listed those reports, but nobody could read a reported message or mark a report as handled. Two reports are waiting in the live database.

## What changed

- **Owner console, Support.** A new "Friend report review" next to the AI review: open reports, oldest first, 50 a page. Opening one shows only the reported message. It can then be reviewed, dismissed or escalated. A shared transaction card is named without its amounts. Message reports were labelled "Friend request" in the old list; that is corrected.
- **Who can use it.** The same rules as the AI review: an owner account, two-step sign-in and the separate `MOVO_MODERATOR_USER_IDS` list with `MOVO_AI_MODERATION_ENABLED`. Nobody can open or decide a report they are part of. The older "Friends reports" table below stays a plain history of the latest reports, with type, account and date but without their state.
- **Database.** `20261226020000_movo_friend_report_review.sql` adds the state of a report, a log of who opened or decided it, and one server-only function. The server role could rewrite or delete any report; it can now only add, read and decide. **Not applied to the live database.** Until it is, the console leaves the new review out and works as before.
- **Automatic logging without Platinum** answered "MOVO could not log this payment". It now names the plan.

No switch, setting, price, legal text or client screen of the app changed. The Report button on messages stays hidden while `MOVO_FRIEND_MESSAGE_REPORTS_ENABLED` is off.

## Before the Report buttons are turned on

1. The owner approves the database update above, the reviewer account and the switches. The AI update `20261217164638` has been live since 18 December; `docs/engineering/updates/2026-12-17-ai-reporting-migration.md` describes the time before that.
2. The Privacy Policy says which references a message report stores. It does not say that a reviewer can read the reported message. That sentence and a new effective date belong to the activation, and everyone accepts the documents again.
3. **The most important decision.** Either person can block or remove the other. That deletes the thread, the reported message, the message report and its access log. So the reported person can erase the case before anyone reads it. Keeping it would mean storing a copy of the message for review, which is a new kind of storage and the owner's decision.
4. Friend reports have no automatic clean-up. The owner decides how long closed ones are kept.

## Checks

- A local PostgreSQL 16 database with the repository's updates, except two that need PostgreSQL 17: the new `friend_report_review.test.sql` and nine existing friend, AI report and account deletion tests pass, then the live-session updates apply on top. A second database with live sessions already on, the order the live database will see, passes the new test and the existing friend tests. CI runs the full set on 17.11 and 18.
- New API and console tests cover the separate reviewer list, invalid requests, a missing database update, opening, deciding and reports without a message.

## Rollback

Revert the pull request. If the database update has been applied by then, it can stay: the old code ignores the added columns.
