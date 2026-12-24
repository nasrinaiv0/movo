/*
 * Which bank or e-wallet a name or an alert belongs to. Shared by the alert reader and the account matching, so
 * "Landbank" and "Land Bank of the Philippines" are one bank on both sides. The first value is the name MOVO uses.
 */
const BANKS = [
  ['GCash', /\bg-?cash\b|\bg-?xchange\b/i], ['Maya', /\b(?:pay)?maya\b/i], ['GoTyme Bank', /\bgo ?tyme\b/i], ['SeaBank', /\bsea ?bank\b/i],
  ['ShopeePay', /\bshopee ?pay\b/i], ['GrabPay', /\bgrab ?pay\b/i],
  // "Coins" alone names the app. In a sentence it is a reward ("you earned 5 coins").
  ['Coins.ph', /\bcoins\.ph\b|^(?:\w+\.)*coins(?:\.\w+)*$/i],
  ['BPI', /\bbpi\b|\bbank of the philippine islands\b/i], ['BDO', /\bbdo\b/i], ['UnionBank', /\bunion ?bank(?:ph)?\b|\bubp\b/i],
  ['Metrobank', /\bmetro ?bank\b|\bmetropolitan bank\b/i], ['Security Bank', /\bsecurity ?bank\b/i],
  ['RCBC', /\brcbc\b|\brizal commercial\b/i], ['Landbank', /\bland ?bank\b/i], ['PNB', /\bpnb\b|\bphilippine national bank\b/i],
  ['China Bank', /\bchina ?bank(?:ing)?\b/i], ['Komo', /\bkomo\b/i], ['EastWest', /\beast ?west\b/i], ['CIMB', /\bcimb\b/i], ['Tonik', /\btonik\b/i],
  ['Wise', /\bwise\b/i], ['PayPal', /\bpaypal\b/i],
  ['DBP', /\bdbp\b|\bdevelopment bank of the philippines\b/i], ['AUB', /\baub\b|\basia united bank\b/i],
  ['PSBank', /\bps ?bank\b|\bphilippine savings bank\b/i], ['Bank of Commerce', /\bbankcom\b|\bbank of commerce\b/i],
  ['PBCOM', /\bpbcom\b|\bphilippine bank of communications\b/i], ['OFBank', /\bof ?bank\b|\boverseas filipino bank\b/i],
  ['Producers Bank', /\bproducers (?:savings )?bank\b/i], ['UNObank', /\buno ?bank\b|\buno digital bank\b/i], ['PalawanPay', /\bpalawan ?pay\b/i], ['Lazada Wallet', /\blaz(?:ada )?wallet\b/i],
  ['Citibank', /\bciti(?:bank)?\b/i],
];

// "BPI debit card" beats any other bank in the same text.
const cardBank = text => (BANKS.find(([, name]) => new RegExp(String.raw`(?:${name.source})\s+(?:(?:debit|credit)\s+)?card\b`, 'i').test(text)) || [''])[0];
const bankOf = value => (BANKS.find(([, name]) => name.test(String(value || ''))) || [''])[0];

// Values that do not say which app sent the alert: a relay, an unfilled field, a phone number, or the alert itself.
const NOT_AN_APP = /^\W*(?:(?:google |samsung )?messag(?:es?|ing)|[\w.]+\.messaging|sms|e-?mail|gmail|outlook|notifications?|(?:my |your |the )?bank(?: app)?|app|name|shortcuts?(?: input.*)?|unknown|null|undefined)\W*$/i;
const LONGEST_APP_NAME = 45;
const AN_AMOUNT = /(?:₱|\b(?:php|usd|eur|gbp)\b|\bp)\s?\d|\d[.,]\d{2}\b/i;
const namesAnApp = value => {
  const name = String(value || '').trim();
  return /\p{L}/u.test(name) && name.length <= LONGEST_APP_NAME && !AN_AMOUNT.test(name) && !NOT_AN_APP.test(name);
};

/*
 * Without an app name, only wording that says "this is your bank" counts: the alert's heading ("GCash", "BPI: …"),
 * "your BPI account", "via GCash", "BDO card". The payee, the sender and the store are other parties, so
 * "sent to GCash" or "received from BPI" names nothing. Two banks left means no answer.
 */
const HEADING_WORDS = /\b(?:alerts?|notifications?|advisory|transactions?|online|mobile|app|bank|unibank|philippines|debit|credit|card|visa|mastercard|savings|account)\b|[\W\d_]+/gi;
const THANKS = /\b(?:thank you|thanks|salamat) for (?:using|choosing|banking with) (?:your )?$/i;
const PAID_FROM = /(?:\b(?:via|using|with|through|thru) (?:your )?|\bfrom your |\d of )$/i;
const PAID_INTO = /(?:\b(?:to|into|in) your |\d of )$/i;
const YOURS = /\byour $/i;
const OTHER_WAY = { expense: /\b(?:to|into|for|at|pay|paid)(?: (?:an?|the|my|your))? $/i, income: /\b(?:from|via|using|with|through|thru|by)(?: (?:an?|the|my|your))? $/i };
const CARD = /^ (?:(?:visa|mastercard|debit|credit|prepaid) ){0,2}card\b/i;
const EVERY = BANKS.map(([name, words]) => [name, new RegExp(words.source, 'gi')]);

const headingBank = line => {
  const heading = line.split(/[:|\]]|\s[-–—]\s/)[0];
  const found = EVERY.filter(([, words]) => heading.search(words) >= 0);
  if (found.length !== 1) return '';
  const [name, words] = found[0];
  const cardName = heading.search(words) === 0 && /\bcard$/i.test(heading.trim()); // "BPI Amore Cashback Card"
  return cardName || !heading.replace(words, ' ').replace(HEADING_WORDS, '') ? name : '';
};

function ownBank(message, type) {
  const lines = String(message || '').split(/\r?\n/).map(line => line.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // The first line is the title. Further down only "BPI: …" is a heading: a bare name there can be the payee.
  const titled = lines.filter((line, index) => !index || /^[^:|\]]{2,30}[:|\]] ?\S/.test(line)).map(headingBank).find(Boolean);
  if (titled) return titled;
  const text = lines.join(' ');
  const direct = type === 'income' ? PAID_INTO : PAID_FROM;
  const named = EVERY.filter(([, words]) => [...text.matchAll(words)].some(match => {
    const before = text.slice(0, match.index); const after = text.slice(match.index + match[0].length);
    if (THANKS.test(before) || direct.test(before)) return true;
    if (/[-–—] ?$/.test(before) && !/\w/.test(after)) return true; // a signature: "… Ref 123 - BPI"
    return !OTHER_WAY[type === 'income' ? 'income' : 'expense'].test(before) && (YOURS.test(before) || CARD.test(after));
  }));
  return named.length === 1 ? named[0][0] : '';
}

// A whole name inside a longer one: "GCash 1234" holds "GCash" but not "Cash". Only Latin letters and digits need a
// gap, so names written without spaces are still found. With `begins`, the start of a word is enough ("grab" in "GrabPay").
const JOINS = /[\p{Script=Latin}\p{N}]/u;
function holdsName(text, name, begins = false) {
  for (let at = name ? text.indexOf(name) : -1; at >= 0; at = text.indexOf(name, at + 1)) {
    const end = at + name.length;
    const joined = (left, right) => JOINS.test(left || '') && JOINS.test(right || '');
    if (!joined(text[at - 1], name[0]) && (begins || !joined(name[name.length - 1], text[end]))) return true;
  }
  return false;
}

// When the hint names a bank, only that bank's accounts can answer. With none, accounts of other banks still cannot.
function accountsForBank(accounts, hint) {
  const bank = bankOf(hint);
  if (!bank) return { bank, list: accounts };
  const banks = accounts.map(account => [bankOf(account.name), bankOf(account.institution_name)]);
  const same = accounts.filter((_, index) => banks[index].includes(bank));
  return { bank, same: same.length > 0, list: same.length ? same : accounts.filter((_, index) => !banks[index].some(Boolean)) };
}

module.exports = { bankOf, cardBank, namesAnApp, ownBank, holdsName, accountsForBank };
