import { automationSource } from './automationInputs/payment';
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
 * settings. Recipes never receive a credential. MOVO returns `message` for interactive replies and omits
 * `notice` for duplicates and ignored non-payments, so a
 * background shortcut shows something only when it matters and never claims a save MOVO did not confirm.
 * The text is English on purpose: it is read by Shortcuts, not shown as interface text.
 *
 * Modes: notifications-automatic / notifications (bank and e-wallet app notifications, iOS 27+), automatic /
 * interactive (Transaction trigger), voice / voice-interactive (dictation).
 */
export const SHORTCUT_MODES = ['notifications-automatic', 'notifications', 'wallet-automatic', 'wallet', 'sms-automatic', 'sms', 'applepay-alerts-automatic', 'applepay-alerts', 'automatic', 'interactive', 'voice', 'voice-interactive'];

const AUTH_PLACEHOLDER = '[MOVO AUTHORIZATION]';

export function androidAlertRecipe(origin, source) {
  const wallet = source === 'googlepay';
  const sms = source === 'sms';
  return {
    name: wallet ? `MOVO Google Pay connector` : sms ? `MOVO Bank SMS` : `MOVO Bank Notifications`,
    trigger: wallet ? `Notification received from Google Wallet. Select Google Wallet only and forward the title and body so MOVO can read the issuer or card details when shown.`
      : sms ? `Incoming message from a known bank sender. Select that sender only, or filter its alerts from your messaging app.`
        : `Notification received from one selected bank or e-wallet app. Set up a separate rule for each app.`,
    steps: [
      `Filter — Only forward completed payment, refund or transfer alerts. Exclude verification codes, login alerts, promotions and failed payments.`,
      `HTTP request — URL: ${origin}/api/log · POST · Authorization: ${AUTH_PLACEHOLDER} · Content-Type: application/json.`,
      `JSON body — text: the alert text · app: ${wallet ? `Google Wallet` : `the known institution name`} · source: ${wallet ? 'googlepay' : sms ? 'bank' : 'notification'}.`,
      `Result — Show the returned notice only when present. Use the response from MOVO as the record of whether it saved.`,
    ],
  };
}

export function shortcutRecipe(origin, mode = `notifications-automatic`) {
  const url = `${origin}/api/log`;
  const post = (fields) => `Get Contents of URL — URL: ${url} · Method: POST · Headers: Authorization = ${AUTH_PLACEHOLDER}, Content-Type = application/json · Request Body: JSON · Fields (all Text): ${fields}.`;
  const getKey = (k) => `Get Dictionary Value — Get Value for Key ${k} in Contents of URL.`;
  const showIfAny = `If — Dictionary Value has any value: Show Notification — Title: MOVO · Body: Dictionary Value. End If.`;
  const show = `Show Notification — Title: MOVO · Body: Dictionary Value.`;
  const stopOnSkip = [`Under Skip: no actions (nothing is sent).`, `End Menu.`];

  const bankAlert = /^(notifications|sms|applepay-alerts|wallet)(?:-automatic)?$/.test(mode);
  if (bankAlert) {
    const sms = mode.startsWith('sms');
    const issuerAlert = mode.startsWith('applepay-alerts');
    // Wallet notifications cover online and in-app payments, which the Transaction trigger misses.
    const wallet = mode.startsWith('wallet');
    const interactive = !mode.endsWith('-automatic');
    const notification = sms
      ? `Text — Use the incoming message content from Shortcut Input. Exclude verification codes and messages without a completed transaction.`
      : `Text — Shortcut Input › Title, a new line, Shortcut Input › Subtitle, a new line, Shortcut Input › Body (some iPhones call Body “Message”).`;
    const source = sms ? 'bank' : 'notification';
    const filter = wallet
      ? `If — Stop This Shortcut locally unless Text contains an amount for a completed payment. Exclude sign-in alerts and verification codes. Wallet notices without a payment (card added, order updates, passes, declined or pending payments) send nothing. End If.`
      : `If — Stop This Shortcut locally for verification codes, sign-in alerts, promotions, declined or pending payments. Continue only if Text matches a completed transaction from the chosen sender${issuerAlert ? ` and explicitly identifies a wallet payment` : ""}. End If.`;
    const send = post(`text = Text, app = ${wallet ? `Wallet` : `the selected institution’s name as plain text`}, source = ${source}`);
    return {
      name: sms ? `MOVO Bank SMS` : wallet ? `MOVO Wallet alerts` : issuerAlert ? `MOVO Card issuer alerts` : `MOVO Bank Notifications`,
      trigger: sms
        ? `Shortcuts → Automation → + → Message → Sender: choose the verified bank sender → Run Immediately. Use an iOS version that passes the message content to the shortcut.`
        : wallet
          ? `If available on iOS 27 or later, use Shortcuts → Automation → + → Notification → App: Wallet → Run Immediately → turn off Notify When Run → Next → New Blank Automation. Wallet reports online and in-app payments as well as taps; a tap that the transaction automation already logged is recognised and not added twice.`
          : issuerAlert
          ? `If Shortcuts offers a Notification trigger, select the card issuer and filter for messages that name your wallet service. Forward completed payment alerts, including online and in-app purchases when the issuer reports them. For issuer texts, use Bank SMS.`
          : `If available on iOS 27 or later, use Shortcuts → Automation → + → Notification → App: choose a single bank or wallet app → Run Immediately → turn off Notify When Run → Next → New Blank Automation. Make one automation per app, with that app's name in the app field. If unavailable, use Bank SMS or a voice shortcut.`,
      steps: interactive ? [
        notification, filter,
        `Choose from Menu — Prompt: Text · Options: Log and Skip.`,
        `Under Log: ${send}`,
        `Under Log: ${getKey(`message`)}`,
        `Under Log: ${show}`,
        ...stopOnSkip,
      ] : [notification, filter, send, getKey(`notice`), showIfAny],
    };
  }

  if (mode === `voice` || mode === `voice-interactive`) {
    const interactive = mode === `voice-interactive`;
    const send = post(`text = Dictated Text, source = voice_shortcut`);
    return {
      name: `Log to MOVO`,
      trigger: `Shortcuts → + (new shortcut) → name it “Log to MOVO”. Ask your voice assistant to “Log to MOVO” to run it.`,
      steps: [
        `Dictate Text — Language: the language you speak · Stop Listening: After Pause.`,
        `If — If Dictated Text is empty, Stop This Shortcut. End If.`,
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
  const requireAmount = `If — If Shortcut Input › Amount is missing or zero, Stop This Shortcut. End If.`;
  const payment = post(`amount = Shortcut Input › Amount, merchant = Shortcut Input › Merchant, card = Shortcut Input › Card or Pass, source = wallet_payment, occurredAt = Formatted Date`);
  const trigger = `Shortcuts → Automation → + → Transaction → choose the cards to track → Run Immediately → turn off Notify When Run → Next → New Blank Automation.`;
  if (mode === `automatic`) return { name: `MOVO Wallet payment`, trigger, steps: [date, requireAmount, payment, getKey(`notice`), showIfAny] };
  return {
    name: `MOVO Wallet payment`,
    trigger,
    steps: [
      `Choose from Menu — Prompt: Log Shortcut Input › Amount at Shortcut Input › Merchant in MOVO? · Options: Log and Skip.`,
      `Under Log: ${date}`,
      `Under Log: ${requireAmount}`,
      `Under Log: ${payment}`,
      `Under Log: ${getKey(`message`)}`,
      `Under Log: ${show}`,
      ...stopOnSkip,
    ],
  };
}

export const copyAlertRecipe = recipe => [recipe.name, recipe.trigger, ...recipe.steps.map((step, index) => `${index + 1}. ${step}`)].join('\n');

// This block is safe to paste into a generator. Authorization is completed on-device afterwards.
export function shortcutPrompt(origin, mode = 'notifications-automatic') {
  const selected = SHORTCUT_MODES.includes(mode) ? mode : 'notifications-automatic';
  const recipe = shortcutRecipe(origin, selected);
  const voice = selected === 'voice' || selected === 'voice-interactive';
  const bank = /^(notifications|wallet|sms|applepay-alerts)(?:-automatic)?$/.test(selected);
  const ask = ['notifications', 'wallet', 'sms', 'applepay-alerts', 'interactive', 'voice-interactive'].includes(selected);
  return [
    voice ? `Create an iPhone shortcut named “${recipe.name}”.` : `Build the actions for my iPhone personal automation “${recipe.name}”.`,
    `Setup on my phone: ${recipe.trigger}`,
    'Use these Shortcuts actions in order:',
    ...recipe.steps.map((step, index) => `${index + 1}. ${step}`),
    'Rules:',
    ask ? '- Only Log may send a request. Skip and cancellation send nothing.' : '- No menus, confirmations or additional input.',
    bank ? '- Use the original Text, including line breaks. Do not extract amounts or rewrite the alert. If the local filter cannot be applied, stop.'
      : voice ? '- Send the full dictated sentence. Do not add amount or merchant fields.'
        : '- Use the Transaction variables. Preserve the capital A in occurredAt. Never invent card or merchant details.',
    '- Use exactly one Get Contents of URL request with the field names as written. Never use Open URLs, Safari or a web view.',
    `- Keep ${AUTH_PLACEHOLDER} as the entire Authorization header value. I will replace it privately in Shortcuts. Never ask for my key or read the clipboard.`,
    '- Use only a nonempty response value from MOVO. Never write your own “logged” message. On timeout or invalid response, stop and do not retry.',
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
  const byName = c ? accounts.filter(a => (a.name && c.includes(a.name.toLowerCase())) || (a.institution_name && c.includes(a.institution_name.toLowerCase()))) : [];
  if (byName.length) return prefer(byName);
  // "my savings" finds "BPI Savings": any distinctive word of the hint names the account.
  const byWord = words.length ? accounts.filter(a => `${a.name || ''} ${a.institution_name || ''}`.toLowerCase().split(/[^\p{L}\p{N}]+/u).some(w => words.includes(w))) : [];
  if (byWord.length) return prefer(byWord);
  // No hint matched: a bank account, else a card, else the first account.
  return accounts.find(a => a.account_type === 'bank') || accounts.find(a => a.account_type === 'card') || accounts[0] || null;
}
