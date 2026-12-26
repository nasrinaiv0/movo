import fs from 'fs';
import path from 'path';
import { shortcutPages } from './shortcutPages';
import { INPUTS, SAMPLES, shortcutAction } from './shortcutSamples';

const read = file => fs.readFileSync(path.join(__dirname, '../..', file), 'utf8');
const swift = read('ios/App/App/MOVOAppIntents.swift');
const bridge = read('ios/App/App/MovoNativePlugin.swift');
const project = read('ios/App/App.xcodeproj/project.pbxproj');

test('the six local examples refer to actual Shortcuts names and source options', () => {
  for (const source of Object.keys(SAMPLES)) {
    expect(swift).toContain(`title: LocalizedStringResource = "${shortcutAction(source)}"`);
    if (INPUTS[source]) expect(swift).toContain(`"${INPUTS[source]}"`);
  }
  expect(swift).toMatch(/struct ReviewMOVOExpenseIntent: AppIntent[\s\S]*var amount: Double[\s\S]*var merchant: String/);
  expect(swift).toContain('case issuer = "applepay-alerts"');
  expect(swift).toContain('case scanner, scheduled, setup');
});

test('the wallet action retains its installed identity and uses the reviewed intent description', () => {
  const wallet = swift.split('struct ReviewMOVOApplePayIntent: AppIntent {')[1].split('\n}')[0];
  expect(wallet).toContain('IntentDescription("Use the transaction’s amount, merchant and card to prepare a payment record for review.")');
  expect(wallet).toContain('"kind": "applepay"');
  expect(wallet).toContain('"account": optionalField(card)');
});

test('all ten actions authenticate locally, open MOVO and use the expiring in-process inbox', () => {
  const actions = swift.split(/struct \w+: AppIntent \{/).slice(1);
  expect(actions).toHaveLength(10);
  expect(swift).toContain('fields["requestID"] = request.id.uuidString.lowercased()');
  expect(swift).toContain('intent: AskMOVOIntent()');
  expect(swift).toContain('intent: OpenMOVOCompanionIntent()');
  for (const block of actions) {
    const body = block.split('\n}')[0];
    expect(body).toContain('.requiresLocalDeviceAuthentication');
    expect(body).toContain('openAppWhenRun: Bool = true');
    expect(body).toContain('supportedModes: IntentModes { .foreground }');
    expect(body).toContain('try await MOVOShortcutInbox.enqueue');
  }
  expect(swift).not.toMatch(/URLComponents|URLSession|UIApplication|UIPasteboard|UserDefaults|print\(|NSLog|deviceKey|\/api\/log/);
  expect(swift).toContain('guard remaining > 0, remaining <= lifetime');
  expect(swift).toContain('defer { pending = nil }');
  expect(swift).toContain('pending?.id == id');
  expect(bridge).toContain('CAPPluginMethod(name: "consumeShortcutRequest"');
  expect(bridge).toContain('notifyListeners("shortcutReady", data: [:])');
  expect(bridge).toContain('call.getBool("discard") != true');
});

test('only structured transaction reviews opt in to Siri tools on the iOS 27.3 toolchain', () => {
  const tools = swift.split('#if MOVO_SIRI_TOOLS')[1].split('#endif')[0];
  expect([...tools.matchAll(/@available\(iOS 27\.3, \*\)\s*extension (\w+): ToolIntent/g)].map(m => m[1])).toEqual([
    'ReviewMOVOExpenseIntent', 'ReviewMOVOIncomeIntent', 'ReviewMOVOTransferIntent',
  ]);
  expect(project.match(/MOVO_SIRI_TOOLS_SDK\[sdk=iphone\*27\.3\*\]/g)).toHaveLength(2);
  expect(project.match(/SWIFT_ACTIVE_COMPILATION_CONDITIONS.*\$\(MOVO_SIRI_TOOLS_SDK\)/g)).toHaveLength(2);
});

test('every page Siri offers has a name to say and a place to open', () => {
  const pages = swift.split('enum MOVOCompanionDestination: String, AppEnum {')[1].split('\n}')[0];
  const kinds = [...pages.matchAll(/^ {4}case (.+)$/gm)].flatMap(m => m[1].split(', '));
  expect([...pages.matchAll(/\.(\w+): "([A-Z][^"]+)"/g)].map(m => m[1])).toEqual(kinds);
  // The first tools answer in the voice room, and Accounts opens the account switcher.
  const elsewhere = ['spending', 'allowance', 'bills', 'accounts', 'voiceRoom'];
  expect(kinds.filter(kind => !elsewhere.includes(kind)).sort()).toEqual(shortcutPages.filter(kind => kind !== 'hideBalances').sort());
  expect(swift).toContain('enqueue(["kind": "hideBalances"])');
  // The gallery tells people what to say.
  const spoken = [...read('src/companion/widgets/Gallery.js').matchAll(/'(Show my|Hide my) ([a-z ]+) in MOVO'/g)].map(m => m.slice(1));
  expect(spoken).toHaveLength(6);
  for (const [verb, name] of spoken) {
    if (verb === 'Hide my') expect(swift).toContain(`"Hide my ${name} in \\(.applicationName)"`);
    else expect(pages.toLowerCase()).toContain(`: "${name}"`);
  }
  // Apple allows ten App Shortcuts in an app, and each phrase must name the app.
  const provider = swift.split('struct MOVOAppShortcuts: AppShortcutsProvider {')[1];
  expect(provider.match(/AppShortcut\(\n/g).length).toBeLessThanOrEqual(10);
  for (const [phrase] of provider.matchAll(/"[^"]*\\\([^"]*"/g)) expect(phrase).toContain('\\(.applicationName)');
});
