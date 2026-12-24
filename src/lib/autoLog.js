import { automationSource } from './automationInputs/payment';
import { accountsForBank, holdsName } from './automationInputs/banks';
import { findReference } from './ocr';

/*
 * Payment links from phone automations, e.g. an iOS Shortcuts "Transaction" automation or an Android
 * automation reading Google Wallet / bank notifications. They open:
 *   https://movo.nasrinai.com/#log?src=wallet_payment&k=<device key>&amount=<Amount>&merchant=<Merchant>&card=<Card>
 * A link only logs automatically when its key matches the secret generated on this device and auto-log is on;
 * anything else is shown as a prompt, so a link from a website or message can never add records by itself.
 */
const SOURCES = { applepay: 'Wallet payment', googlepay: 'Google Pay', notification: 'Notification', bank: 'Bank alert', siri_shortcut: 'Voice shortcut' };
let recentLinks = [];

export const newKey = () => {
  const bytes = new Uint8Array(16); window.crypto.getRandomValues(bytes);
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
};

// Review links must always ask, even if the recipient enabled automatic logging.
// Continue accepting existing keyed automations in readLogLink.
export const linkTemplate = (origin, mode) => {
  const source = { applepay: 'wallet_payment', googlepay: 'googlepay', voice: 'voice_shortcut', sms: 'bank' }[mode] || 'notification';
  return `${origin}/#log?src=${source}&amount=AMOUNT&merchant=MERCHANT&card=CARD`;
};

/*
 * iPhone Shortcuts setup. One recipe drives both the prompt copied for “Describe a shortcut” and
 * the step-by-step list shown in MOVO, so the two never drift apart. Each step names the exact Shortcuts action and its
 * settings, and every condition and value is one Shortcuts can use as written. Recipes never receive a credential. MOVO returns `message` for interactive replies and omits
 * `notice` for duplicates and ignored non-payments, so a
 * background shortcut shows something only when it matters and never claims a save MOVO did not confirm.
 * The text is English on purpose: it is read by Shortcuts, not shown as interface text.
 *
 * Modes: notifications-automatic / notifications (bank and e-wallet app notifications, iOS 27+), automatic /
 * interactive (Transaction trigger), voice / voice-interactive (dictation).
 */
export const SHORTCUT_MODES = ['notifications-automatic', 'notifications', 'wallet-automatic', 'wallet', 'sms-automatic', 'sms', 'applepay-alerts-automatic', 'applepay-alerts', 'automatic', 'interactive', 'voice', 'voice-interactive'];

const AUTH_PLACEHOLDER = '[MOVO AUTHORIZATION]';

export function androidAlertRecipe(origin, source, banks = []) {
  const wallet = source === 'googlepay';
  const sms = source === 'sms';
  return {
    name: wallet ? `MOVO Google Pay connector` : sms ? `MOVO Bank SMS` : `MOVO Bank Notifications`,
    trigger: wallet ? `Notification received from Google Wallet. Select Google Wallet only and forward the title and body so MOVO can read the issuer or card details when shown.`
      : sms ? `Incoming message from a known bank sender. Select that sender only, or filter its alerts from your messaging app.`
        : `Notification received from ${bankApps(banks, `your`)}. One rule can watch all of them.`,
    steps: [
      `Filter — Only forward completed payment, refund or transfer alerts. Exclude verification codes, login alerts, promotions and failed payments.`,
      `HTTP request — URL: ${origin}/api/log · POST · Authorization: ${AUTH_PLACEHOLDER} · Content-Type: application/json.`,
      `JSON body — text: the alert text · app: ${wallet ? `Google Wallet` : sms ? oneBank(banks) : `the name of the app that sent the alert`} · source: ${wallet ? 'googlepay' : sms ? 'bank' : 'notification'}.`,
      `Result — Show the returned notice only when present. Use the response from MOVO as the record of whether it saved.`,
    ],
  };
}

/** A name typed by the person, safe on one line of a prompt: no line breaks, quotes, commas or brackets. */
const plainName = value => String(value || '').replace(/[\p{Cc}<>“”"[\],]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

/* Texts name one bank: its sender. App alerts say which app sent them, so one setup serves every bank. */
const oneBank = banks => plainName(banks[0]) || `[BANK APP]`;
const LISTED_LENGTH = 220;
const bankApps = (banks, whose) => {
  const names = banks.map(plainName).filter(Boolean);
  const shown = names.filter((_, index) => names.slice(0, index + 1).join(', ').length <= LISTED_LENGTH);
  const listed = [...shown, ...(names.length > shown.length ? [`and others`] : [])].join(', ');
  return `any of ${whose} bank and e-wallet apps${listed && ` (${listed})`}`;
};

/** The person's own banks, e-wallets and card issuers, by the name MOVO finds their account with. */
export const bankNames = (accounts = []) => [...new Set(accounts
  .filter(account => !account.is_archived && ['bank', 'e_wallet', 'card'].includes(account.account_type))
  .map(account => plainName(account.institution_name || account.name)).filter(Boolean))];

/* One tap path per line. iOS 27 adds a trigger inside the shortcut. Earlier versions start from the Automation tab. */
const setup = (trigger, older) => [
  `If the new shortcut has no trigger yet: Edit → Automation → ${trigger}.`,
  `To log while the phone is locked: Info → Privacy → Allow Running When Locked.`,
  older && `On iOS 26 or earlier: Automation → + → ${older} → Run Immediately → New Blank Automation.`,
].filter(Boolean).join('\n');

/*
 * An If names words or an empty value that Shortcuts can check. It cannot judge what a message means, and MOVO already
 * ignores codes, promos and declined payments without storing them. Codes also stop on the phone. The words are the ones
 * that give a code: many payment messages end with “Never share your OTP” and must still be sent.
 */
const STOP_CODES = `If — Any are true · Text contains “OTP is” · Text contains “PIN is” · Text contains “is your OTP” · Text contains “verification code” · Then: Stop This Shortcut · End If.`;
const stopIfEmpty = variable => `If — ${variable} does not have any value · Then: Stop This Shortcut · End If.`;

export function shortcutRecipe(origin, mode = `notifications-automatic`, banks = []) {
  const url = `${origin}/api/log`;
  const post = (fields) => `Get Contents of URL — URL: ${url} · Method: POST · Headers: Authorization = ${AUTH_PLACEHOLDER}, Content-Type = application/json · Request Body: JSON · Fields (all Text): ${fields}.`;
  const getKey = (k) => `Get Dictionary Value — Get Value for Key ${k} in Contents of URL.`;
  const showIfAny = `If — Dictionary Value has any value: Show Notification — Title: MOVO · Body: Dictionary Value. End If.`;
  const show = `Show Notification — Title: MOVO · Body: Dictionary Value.`;
  const stopOnSkip = [`Under Skip: no actions (nothing is sent).`, `End Menu.`];
  const interactive = mode === `interactive` || mode === `voice-interactive` || (!mode.endsWith(`-automatic`) && !['automatic', 'voice'].includes(mode));
  const then = what => (interactive ? `let me choose Log or Skip. Log sends ${what} to MOVO and shows MOVO’s reply.` : `send ${what} to MOVO in the background and show MOVO’s notice if there is one.`);

  if (/^(notifications|sms|applepay-alerts|wallet)(?:-automatic)?$/.test(mode)) {
    const sms = mode.startsWith('sms');
    const issuerAlert = mode.startsWith('applepay-alerts');
    // Wallet notifications cover online and in-app payments, which the Transaction trigger misses.
    const wallet = mode.startsWith('wallet');
    // The app that sent the alert names the bank, so the shortcut never has to be told.
    const app = wallet ? `Wallet` : sms ? oneBank(banks) : `Shortcut Input › App`;
    const from = wallet || sms ? app : bankApps(banks, `my`);
    const apps = [
      setup(`Notification → App: one of your bank or e-wallet apps, then tap + beside it to add each of the others`),
      `Leave Filter empty. One shortcut covers all of them. Needs iOS 27 or later.`,
      `If alerts arrive without text while the phone is locked: Settings → Notifications → that app → Show Previews → Always.`,
    ].join('\n');
    const text = sms
      ? `Text — Shortcut Input (the message).`
      : `Text — Shortcut Input › Title, a new line, Shortcut Input › Subtitle, a new line, Shortcut Input › Message.`;
    const send = post(`text = Text, app = ${app}, source = ${sms ? 'bank' : 'notification'}`);
    const first = wallet ? [text] : [text, STOP_CODES];
    return {
      name: sms ? `MOVO Bank SMS` : wallet ? `MOVO Wallet alerts` : issuerAlert ? `MOVO Card issuer alerts` : `MOVO Bank Notifications`,
      goal: `When I receive a ${sms ? 'message' : 'notification'} from ${from}, ${then(wallet || sms ? `its text` : `its text and app name`)}`,
      trigger: sms
        ? `${setup(`Message → Sender: ${app}`, 'Message')}\nChoose the sender your bank texts from.`
        : wallet
          ? `${setup(`Notification → App: Wallet`)}\nNeeds iOS 27 or later. Wallet reports online and in-app payments as well as taps; a tap that was already logged is not added twice.`
          : issuerAlert
            ? `${apps}\nAlerts cover payments including online and in-app purchases when the issuer reports them.`
            : apps,
      steps: interactive ? [
        ...first,
        `Choose from Menu — Prompt: Text · Options: Log and Skip.`,
        `Under Log: ${send}`,
        `Under Log: ${getKey(`message`)}`,
        `Under Log: ${show}`,
        ...stopOnSkip,
      ] : [...first, send, getKey(`notice`), showIfAny],
    };
  }

  if (mode === `voice` || mode === `voice-interactive`) {
    const send = post(`text = Dictated Text, source = voice_shortcut`);
    return {
      name: `Log to MOVO`,
      goal: `Listen to one sentence about money${interactive ? `, let me choose Log or Skip` : ``}, send it to MOVO and speak MOVO’s reply.`,
      trigger: `Shortcuts → + (new shortcut) → name it “Log to MOVO”. Ask your voice assistant to “Log to MOVO” to run it.`,
      steps: [
        `Dictate Text — Language: the language you speak · Stop Listening: After Pause.`,
        stopIfEmpty(`Dictated Text`),
        ...(interactive ? [
          `Choose from Menu — Prompt: Dictated Text · Options: Log and Skip.`,
          `Under Log: ${send}`,
          `Under Log: ${getKey(`message`)}`,
          `Under Log: Speak Text — Dictionary Value.`,
          ...stopOnSkip,
        ] : [send, getKey(`message`), `Speak Text — Dictionary Value.`]),
      ],
    };
  }

  const date = `Format Date — Date: Current Date · Date Format: ISO 8601 · Include ISO 8601 Time: on.`;
  const requireAmount = stopIfEmpty(`Shortcut Input › Amount`);
  const payment = post(`amount = Shortcut Input › Amount, merchant = Shortcut Input › Merchant, card = Shortcut Input › Card or Pass, source = wallet_payment, occurredAt = Formatted Date`);
  const base = {
    name: `MOVO Wallet payment`,
    goal: `When I pay with a card in Wallet, ${then(`the payment`)}`,
    trigger: `${setup(`Transaction → choose the cards to track`, 'Transaction')}`,
  };
  if (!interactive) return { ...base, steps: [date, requireAmount, payment, getKey(`notice`), showIfAny] };
  return {
    ...base,
    steps: [
      requireAmount,
      `Choose from Menu — Prompt: Log Shortcut Input › Amount at Shortcut Input › Merchant in MOVO? · Options: Log and Skip.`,
      `Under Log: ${date}`,
      `Under Log: ${payment}`,
      `Under Log: ${getKey(`message`)}`,
      `Under Log: ${show}`,
      ...stopOnSkip,
    ],
  };
}

export const copyAlertRecipe = recipe => [recipe.name, recipe.trigger, ...recipe.steps.map((step, index) => `${index + 1}. ${step}`)].join('\n');

/*
 * The text for “Describe a shortcut”. It opens with one sentence saying what starts the shortcut and what it does, then
 * the actions in order. Taps in the Shortcuts app stay on MOVO's screen (recipe.trigger). Safe to paste into a
 * generator: Authorization is completed on the device afterwards.
 */
export function shortcutPrompt(origin, mode = 'notifications-automatic', banks = []) {
  const selected = SHORTCUT_MODES.includes(mode) ? mode : 'notifications-automatic';
  const recipe = shortcutRecipe(origin, selected, banks);
  const voice = selected === 'voice' || selected === 'voice-interactive';
  const transaction = selected === 'automatic' || selected === 'interactive';
  const ask = recipe.steps.includes('End Menu.');
  return [
    `Create a shortcut named “${recipe.name}”. ${recipe.goal}`,
    'Use these actions in this order and no others:',
    ...recipe.steps.map((step, index) => `${index + 1}. ${step}`),
    'Rules:',
    voice ? '- Send the full dictated sentence. Do not add amount or merchant fields.'
      : transaction ? '- Use the values from the payment. Preserve the capital A in occurredAt.'
        : '- Use the original Text, including line breaks. Do not extract amounts.',
    ask ? '- Skip sends nothing.' : '- No menus or questions.',
    `- Keep ${AUTH_PLACEHOLDER} exactly as written. I will replace it privately. Never ask for my key.`,
    '- Send one request and do not retry. Never use Open URLs.',
    '- Show only MOVO’s reply. Never write your own “logged” message.',
  ].join('\n');
}

/** Constant-time comparison so the key can't be guessed by timing. */
export function sameKey(a = '', b = '') {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0; for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Parses "₱1,234.50", "PHP 99" or "1.234,50" style amounts from automations. */
export function parseAmount(raw = '') {
  let s = String(raw).replace(/[^\d.,-]/g, '');
  if (/,\d{2}$/.test(s) && !/\.\d{2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  const n = Math.abs(Number(s.replace(/,/g, '')));
  return Number.isFinite(n) && n > 0 && n < 1e9 ? Math.round(n * 100) / 100 : 0;
}

export function readLogLink(hash = '') {
  const m = /^#\/?log\?(.*)$/.exec(hash); if (!m) return null;
  const p = new URLSearchParams(m[1]);
  const amount = parseAmount(p.get('amount'));
  const merchant = (p.get('merchant') || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 160);
  if (!amount) return { invalid: true };
  const channel = automationSource(p.get('src'));
  const src = Object.hasOwn(SOURCES, channel) ? channel : 'notification';
  const text = (p.get('text') || '').slice(0, 1000);
  const ref = ((p.get('ref') || '').replace(/[^\w-]/g, '') || findReference(text)).toUpperCase().slice(0, 40);
  const when = Date.parse(p.get('date') || '');
  return { amount, merchant: merchant || SOURCES[src], card: (p.get('card') || '').trim().slice(0, 100), src, source: SOURCES[src], key: p.get('k') || '', ref, at: Number.isFinite(when) && Math.abs(Date.now() - when) < 7 * 86400000 ? new Date(when).toISOString() : '' };
}

// Short-lived delivery filter only. Never persist payment details or the
// link's secret. On restart the ledger and duplicate review remain authoritative.
export function isRepeat(entry, owner) {
  const id = JSON.stringify([owner, entry.src, entry.amount, entry.merchant.toLowerCase(), entry.card, entry.ref, entry.at]);
  const now = Date.now();
  recentLinks = recentLinks.filter(item => now - item.time < 120000 && item.time <= now);
  if (recentLinks.some(item => item.id === id)) return true;
  recentLinks = [...recentLinks.slice(-49), { id, time: now }];
  return false;
}

const GENERIC = new Set(['account', 'card', 'wallet', 'bank', 'using', 'with', 'from', 'gamit']);
export function matchAccount(card, accounts) {
  const c = String(card || '').toLowerCase();
  const words = c.split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 4 && !GENERIC.has(w));
  // Account names follow the bank ("BPI" card and "BPI" savings), so among several matches the bank account wins.
  const prefer = (list) => list.find(a => a.account_type === 'bank') || list[0];
  const byMask = c ? accounts.filter(a => a.mask && c.includes(a.mask)) : [];
  if (byMask.length) return byMask[0];
  // Kept in step with accountFor: a named bank only finds its own accounts, and "GCash" never finds "Cash".
  const { same, list } = accountsForBank(accounts, c);
  const byName = c ? list.filter(a => [a.name, a.institution_name].some(value => value && holdsName(c, value.toLowerCase()))) : [];
  if (byName.length) return prefer(byName);
  // "my savings" finds "BPI Savings": any distinctive word of the hint names the account.
  const byWord = words.length ? list.filter(a => `${a.name || ''} ${a.institution_name || ''}`.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => words.includes(w))) : [];
  if (byWord.length) return prefer(byWord);
  if (same) return prefer(list);
  // No hint matched: a bank account, else a card, else the first account.
  return accounts.find(a => a.account_type === 'bank') || accounts.find(a => a.account_type === 'card') || accounts[0] || null;
}
