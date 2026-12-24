# Questions in your own words with Apple's on-device model

Date: 2026-12-24 · Branch `feat/ios-widgets-siri-20261223` · Author: Claude, for the owner

## Purpose

The owner asked for MOVO to use the local language model of Apple Intelligence, next to the widgets and App Intents already on this branch. MOVO answers common questions from its own word lists. "Did I go overboard on meals lately?" is not in them. On an iPhone with Apple Intelligence the model now works out what such a question is about, and MOVO answers it.

## How it works

1. MOVO's word lists try first, as before.
2. If they do not know the question, the iPhone's model picks one word from each of four fixed lists: whether a shop or person is named, the subject, the time and the category. It gets the question and the language. It does not get records, names or amounts.
3. `understood()` checks the words. A question outside what MOVO can count exactly gets no answer, so a question about one shop is never answered with the total of all shops.
4. MOVO adds up the records and writes the reply in the person's language. Nothing the model writes is shown.

The voice companion does this whenever its lists do not know a question. Chat does it only when NasrinAI cannot be reached: on the Free plan, signed out, with Cloud Sync off, or offline. Chat marks these replies "On this device". Where NasrinAI can answer, nothing changes.

Settings → Security & Privacy → Apple Intelligence (iPhone and iPad app only) says whether it is ready, turned off, still downloading, not available in the chosen language, or not supported by the device.

## Also changed

- The voice companion and chat gained a summary, the newest records and one category's spending or limit.
- Chat's list of renewals converts other currencies to the home currency. It showed the number unconverted.

## Paths

- iPhone: `ios/App/App/QuestionReader.swift`, `MovoNativePlugin.swift`, `App.xcodeproj/project.pbxproj`, `.github/workflows/ios-build.yml`
- App: `src/lib/questionReader.js`, `src/lib/choiceAnswer.js`, `src/companion/voice/answer.js`, `src/companion/voice/VoiceRoom.js`, `src/components/NasrinAIChat.js`, `src/App.js`, `src/screens/Settings.js`
- Text: `src/i18n/catalog/appleIntelligence.js` and the generated language files

## Data and security

- Only `SystemLanguageModel.default` is used, which runs on the device. Private Cloud Compute is never referenced; a test checks this. No question is logged or stored by the native code, and each question starts a new session.
- Questions with one-time codes or passwords, or over 300 characters, are not read.
- The reader stops when the app goes to the background, when the screen closes and after 10 seconds. A late answer is dropped if the person, records or screen changed.
- No account, database, server, permission or entitlement changes. The Privacy Policy already says on-device functions work without AI sharing, so its text and date stay the same.

## Checks

- Unit tests cover the shared word lists, the checks on the model's words, the figures, the voice companion, chat, Settings, and that the web and Android never call it.
- The Swift file passes a syntax check on Linux.
- The Mac workflow checks that FoundationModels is weakly linked, so MOVO still opens on iOS 15 to 18.

## Not checked yet

- The app and its widgets compiled on a Mac on 2026-12-24 (Xcode 27.2, [run 51592012708](https://github.com/nasrinaiv0/movo/actions/runs/51592012708)), for the simulator and as an unsigned Release for a real iPhone, with FoundationModels weakly linked. The screen tests of that run did not start, because of a mistake in the test file (see the system switches note).
- How well the model sorts real questions needs an iPhone with iOS 26 or later and Apple Intelligence turned on. Languages depend on Apple; the app asks the system instead of keeping its own list.

## Rollback

Revert the commit. Nothing is stored in a new format, and the word lists, NasrinAI and older app builds work as before.
