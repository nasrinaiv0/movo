import { thirdPartyArtworkAllowed } from './assetRights';
import { getInstitutionFaviconEntry, getInstitutionFaviconUrl } from './institutionFavicons';

export const INSTITUTION_COUNTRIES = ['PH', 'US', 'GB', 'CA', 'AU', 'SG', 'IN', 'MY', 'NZ'];

export const INSTITUTIONS = [
  { id: 'ph-bdo', country: 'PH', name: 'BDO Unibank', aliases: ['BDO'], kind: 'bank' },
  { id: 'ph-bpi', country: 'PH', name: 'BPI', aliases: ['Bank of the Philippine Islands'], kind: 'bank' },
  { id: 'ph-metrobank', country: 'PH', name: 'Metrobank', aliases: ['Metropolitan Bank and Trust Company'], kind: 'bank' },
  { id: 'ph-landbank', country: 'PH', name: 'Land Bank of the Philippines', aliases: ['LandBank', 'LANDBANK'], kind: 'bank' },
  { id: 'ph-pnb', country: 'PH', name: 'Philippine National Bank', aliases: ['PNB'], kind: 'bank' },
  { id: 'ph-unionbank', country: 'PH', name: 'UnionBank', aliases: ['Union Bank of the Philippines'], kind: 'bank' },
  { id: 'ph-security-bank', country: 'PH', name: 'Security Bank', aliases: [], kind: 'bank' },
  { id: 'ph-chinabank', country: 'PH', name: 'China Banking Corporation (Chinabank)', aliases: ['Chinabank', 'China Bank'], kind: 'bank' },
  { id: 'ph-rcbc', country: 'PH', name: 'RCBC', aliases: ['Rizal Commercial Banking Corporation'], kind: 'bank' },
  { id: 'ph-dbp', country: 'PH', name: 'Development Bank of the Philippines', aliases: ['DBP'], kind: 'bank' },
  { id: 'ph-gcash', country: 'PH', name: 'GCash', aliases: ['G-Xchange'], kind: 'ewallet' },
  { id: 'ph-maya', country: 'PH', name: 'Maya', aliases: ['PayMaya'], kind: 'ewallet' },
  { id: 'us-chase', country: 'US', name: 'Chase', aliases: ['JPMorgan Chase'], kind: 'bank' },
  { id: 'us-bofa', country: 'US', name: 'Bank of America', aliases: ['BofA'], kind: 'bank' },
  { id: 'us-wells', country: 'US', name: 'Wells Fargo', aliases: [], kind: 'bank' },
  { id: 'us-citi', country: 'US', name: 'Citibank', aliases: ['Citi'], kind: 'bank' },
  { id: 'us-capital-one', country: 'US', name: 'Capital One', aliases: [], kind: 'bank' },
  { id: 'gb-barclays', country: 'GB', name: 'Barclays', aliases: [], kind: 'bank' },
  { id: 'gb-hsbc', country: 'GB', name: 'HSBC UK', aliases: ['HSBC'], kind: 'bank' },
  { id: 'gb-lloyds', country: 'GB', name: 'Lloyds Bank', aliases: ['Lloyds'], kind: 'bank' },
  { id: 'gb-natwest', country: 'GB', name: 'NatWest', aliases: [], kind: 'bank' },
  { id: 'gb-monzo', country: 'GB', name: 'Monzo', aliases: [], kind: 'bank' },
  { id: 'gb-starling', country: 'GB', name: 'Starling Bank', aliases: ['Starling'], kind: 'bank' },
  { id: 'ca-rbc', country: 'CA', name: 'RBC Royal Bank', aliases: ['RBC'], kind: 'bank' },
  { id: 'ca-td', country: 'CA', name: 'TD Canada Trust', aliases: ['TD'], kind: 'bank' },
  { id: 'ca-scotia', country: 'CA', name: 'Scotiabank', aliases: [], kind: 'bank' },
  { id: 'ca-bmo', country: 'CA', name: 'BMO Bank of Montreal', aliases: ['BMO'], kind: 'bank' },
  { id: 'ca-cibc', country: 'CA', name: 'CIBC', aliases: [], kind: 'bank' },
  { id: 'au-cba', country: 'AU', name: 'Commonwealth Bank', aliases: ['CommBank', 'CBA'], kind: 'bank' },
  { id: 'au-westpac', country: 'AU', name: 'Westpac', aliases: [], kind: 'bank' },
  { id: 'au-nab', country: 'AU', name: 'NAB', aliases: ['National Australia Bank'], kind: 'bank' },
  { id: 'au-anz', country: 'AU', name: 'ANZ', aliases: [], kind: 'bank' },
  { id: 'sg-dbs', country: 'SG', name: 'DBS / POSB', aliases: ['DBS', 'POSB'], kind: 'bank' },
  { id: 'sg-ocbc', country: 'SG', name: 'OCBC', aliases: [], kind: 'bank' },
  { id: 'sg-uob', country: 'SG', name: 'UOB', aliases: ['United Overseas Bank'], kind: 'bank' },
  { id: 'in-sbi', country: 'IN', name: 'State Bank of India', aliases: ['SBI'], kind: 'bank' },
  { id: 'in-hdfc', country: 'IN', name: 'HDFC Bank', aliases: ['HDFC'], kind: 'bank' },
  { id: 'in-icici', country: 'IN', name: 'ICICI Bank', aliases: ['ICICI'], kind: 'bank' },
  { id: 'in-axis', country: 'IN', name: 'Axis Bank', aliases: ['Axis'], kind: 'bank' },
  { id: 'ph-eastwest-bank', country: 'PH', name: "EastWest Bank", aliases: ["East West", "EastWest"], kind: 'bank' },
  { id: 'ph-asia-united-bank-aub', country: 'PH', name: "Asia United Bank (AUB)", aliases: ["AUB", "Asia United Bank"], kind: 'bank' },
  { id: 'ph-psbank', country: 'PH', name: "PSBank", aliases: ["Philippine Savings Bank"], kind: 'bank' },
  { id: 'ph-bank-of-commerce', country: 'PH', name: "Bank of Commerce", aliases: ["BankCom"], kind: 'bank' },
  { id: 'ph-pbcom', country: 'PH', name: "PBCOM", aliases: ["Philippine Bank of Communications"], kind: 'bank' },
  { id: 'ph-maybank-philippines', country: 'PH', name: "Maybank Philippines", aliases: ["Maybank PH"], kind: 'bank' },
  { id: 'ph-ctbc-bank-philippines', country: 'PH', name: "CTBC Bank Philippines", aliases: ["CTBC"], kind: 'bank' },
  { id: 'ph-hsbc-philippines', country: 'PH', name: "HSBC Philippines", aliases: ["HSBC PH"], kind: 'bank' },
  { id: 'ph-sterling-bank-of-asia', country: 'PH', name: "Sterling Bank of Asia", aliases: ["Sterling Bank"], kind: 'bank' },
  { id: 'ph-philippine-veterans-bank', country: 'PH', name: "Philippine Veterans Bank", aliases: ["Veterans Bank"], kind: 'bank' },
  { id: 'ph-cimb-bank-philippines', country: 'PH', name: "CIMB Bank Philippines", aliases: ["CIMB", "CIMB PH"], kind: 'bank' },
  { id: 'ph-producers-bank', country: 'PH', name: "Producers Bank", aliases: ["Producers Savings Bank"], kind: 'bank' },
  { id: 'ph-overseas-filipino-bank', country: 'PH', name: "Overseas Filipino Bank", aliases: ["OFBank"], kind: 'bank' },
  { id: 'ph-card-bank', country: 'PH', name: "CARD Bank", aliases: ["CARD Bank Inc"], kind: 'bank' },
  { id: 'ph-gotyme-bank', country: 'PH', name: "GoTyme Bank", aliases: ["GoTyme"], kind: 'bank' },
  { id: 'ph-maya-bank', country: 'PH', name: "Maya Bank", aliases: [], kind: 'bank' },
  { id: 'ph-seabank-philippines', country: 'PH', name: "SeaBank Philippines", aliases: ["SeaBank"], kind: 'bank' },
  { id: 'ph-tonik', country: 'PH', name: "Tonik", aliases: ["Tonik Bank", "Tonik Digital Bank"], kind: 'bank' },
  { id: 'ph-unobank', country: 'PH', name: "UNObank", aliases: ["UNO Digital Bank"], kind: 'bank' },
  { id: 'ph-uniondigital-bank', country: 'PH', name: "UnionDigital Bank", aliases: ["UnionDigital"], kind: 'bank' },
  { id: 'ph-netbank', country: 'PH', name: "Netbank", aliases: ["Netbank PH"], kind: 'bank' },
  { id: 'ph-komo', country: 'PH', name: "Komo", aliases: ["Komo by EastWest"], kind: 'bank' },
  { id: 'ph-shopeepay', country: 'PH', name: "ShopeePay", aliases: [], kind: 'ewallet' },
  { id: 'ph-grabpay', country: 'PH', name: "GrabPay", aliases: [], kind: 'ewallet' },
  { id: 'ph-coins-ph', country: 'PH', name: "Coins.ph", aliases: ["Coins"], kind: 'ewallet' },
  { id: 'ph-paypal', country: 'PH', name: "PayPal", aliases: [], kind: 'ewallet' },
  { id: 'ph-lazada-wallet', country: 'PH', name: "Lazada Wallet", aliases: ["LazWallet"], kind: 'ewallet' },
  { id: 'ph-palawanpay', country: 'PH', name: "PalawanPay", aliases: ["Palawan Pay"], kind: 'ewallet' },
  { id: 'ph-diskartech', country: 'PH', name: "DiskarTech", aliases: [], kind: 'ewallet' },
  { id: 'ph-tayocash', country: 'PH', name: "TayoCash", aliases: [], kind: 'ewallet' },
  { id: 'ph-atome', country: 'PH', name: "Atome", aliases: [], kind: 'lender' },
  { id: 'ph-home-credit', country: 'PH', name: "Home Credit", aliases: ["Home Credit Philippines"], kind: 'lender' },
  { id: 'ph-billease', country: 'PH', name: "BillEase", aliases: [], kind: 'lender' },
  { id: 'us-u-s-bank', country: 'US', name: "U.S. Bank", aliases: ["US Bank"], kind: 'bank' },
  { id: 'us-pnc-bank', country: 'US', name: "PNC Bank", aliases: ["PNC"], kind: 'bank' },
  { id: 'us-truist', country: 'US', name: "Truist", aliases: [], kind: 'bank' },
  { id: 'us-ally-bank', country: 'US', name: "Ally Bank", aliases: ["Ally"], kind: 'bank' },
  { id: 'us-discover-bank', country: 'US', name: "Discover Bank", aliases: ["Discover"], kind: 'bank' },
  { id: 'us-american-express', country: 'US', name: "American Express", aliases: ["Amex"], kind: 'lender' },
  { id: 'us-chime', country: 'US', name: "Chime", aliases: [], kind: 'bank' },
  { id: 'us-charles-schwab', country: 'US', name: "Charles Schwab", aliases: ["Schwab"], kind: 'bank' },
  { id: 'us-paypal', country: 'US', name: "PayPal", aliases: [], kind: 'ewallet' },
  { id: 'us-venmo', country: 'US', name: "Venmo", aliases: [], kind: 'ewallet' },
  { id: 'us-cash-app', country: 'US', name: "Cash App", aliases: [], kind: 'ewallet' },
  { id: 'gb-santander-uk', country: 'GB', name: "Santander UK", aliases: ["Santander"], kind: 'bank' },
  { id: 'gb-nationwide', country: 'GB', name: "Nationwide", aliases: ["Nationwide Building Society"], kind: 'bank' },
  { id: 'gb-halifax', country: 'GB', name: "Halifax", aliases: [], kind: 'bank' },
  { id: 'gb-tsb', country: 'GB', name: "TSB", aliases: [], kind: 'bank' },
  { id: 'gb-revolut', country: 'GB', name: "Revolut", aliases: [], kind: 'ewallet' },
  { id: 'gb-wise', country: 'GB', name: "Wise", aliases: ["TransferWise"], kind: 'ewallet' },
  { id: 'gb-paypal', country: 'GB', name: "PayPal", aliases: [], kind: 'ewallet' },
  { id: 'ca-desjardins', country: 'CA', name: "Desjardins", aliases: [], kind: 'bank' },
  { id: 'ca-tangerine', country: 'CA', name: "Tangerine", aliases: [], kind: 'bank' },
  { id: 'ca-national-bank-of-canada', country: 'CA', name: "National Bank of Canada", aliases: ["National Bank"], kind: 'bank' },
  { id: 'ca-paypal', country: 'CA', name: "PayPal", aliases: [], kind: 'ewallet' },
  { id: 'au-macquarie-bank', country: 'AU', name: "Macquarie Bank", aliases: ["Macquarie"], kind: 'bank' },
  { id: 'au-ing-australia', country: 'AU', name: "ING Australia", aliases: ["ING"], kind: 'bank' },
  { id: 'au-bendigo-bank', country: 'AU', name: "Bendigo Bank", aliases: ["Bendigo"], kind: 'bank' },
  { id: 'au-paypal', country: 'AU', name: "PayPal", aliases: [], kind: 'ewallet' },
  { id: 'sg-standard-chartered', country: 'SG', name: "Standard Chartered", aliases: ["StanChart"], kind: 'bank' },
  { id: 'sg-citibank-singapore', country: 'SG', name: "Citibank Singapore", aliases: ["Citi Singapore"], kind: 'bank' },
  { id: 'sg-trust-bank', country: 'SG', name: "Trust Bank", aliases: [], kind: 'bank' },
  { id: 'sg-gxs-bank', country: 'SG', name: "GXS Bank", aliases: ["GXS"], kind: 'bank' },
  { id: 'sg-maribank', country: 'SG', name: "MariBank", aliases: [], kind: 'bank' },
  { id: 'sg-grabpay', country: 'SG', name: "GrabPay", aliases: [], kind: 'ewallet' },
  { id: 'in-kotak-mahindra-bank', country: 'IN', name: "Kotak Mahindra Bank", aliases: ["Kotak"], kind: 'bank' },
  { id: 'in-bank-of-baroda', country: 'IN', name: "Bank of Baroda", aliases: [], kind: 'bank' },
  { id: 'in-punjab-national-bank', country: 'IN', name: "Punjab National Bank", aliases: ["PNB India"], kind: 'bank' },
  { id: 'in-yes-bank', country: 'IN', name: "Yes Bank", aliases: [], kind: 'bank' },
  { id: 'in-indusind-bank', country: 'IN', name: "IndusInd Bank", aliases: ["IndusInd"], kind: 'bank' },
  { id: 'in-canara-bank', country: 'IN', name: "Canara Bank", aliases: [], kind: 'bank' },
  { id: 'in-union-bank-of-india', country: 'IN', name: "Union Bank of India", aliases: [], kind: 'bank' },
  { id: 'in-paytm', country: 'IN', name: "Paytm", aliases: ["Paytm Payments Bank"], kind: 'ewallet' },
  { id: 'in-phonepe', country: 'IN', name: "PhonePe", aliases: [], kind: 'ewallet' },
  { id: 'my-maybank', country: 'MY', name: "Maybank", aliases: ["Malayan Banking"], kind: 'bank' },
  { id: 'my-cimb-bank', country: 'MY', name: "CIMB Bank", aliases: ["CIMB"], kind: 'bank' },
  { id: 'my-public-bank', country: 'MY', name: "Public Bank", aliases: [], kind: 'bank' },
  { id: 'my-rhb-bank', country: 'MY', name: "RHB Bank", aliases: ["RHB"], kind: 'bank' },
  { id: 'my-touch-n-go-ewallet', country: 'MY', name: "Touch 'n Go eWallet", aliases: ["TNG", "Touch n Go"], kind: 'ewallet' },
  { id: 'nz-anz-new-zealand', country: 'NZ', name: "ANZ New Zealand", aliases: ["ANZ NZ"], kind: 'bank' },
  { id: 'nz-asb-bank', country: 'NZ', name: "ASB Bank", aliases: ["ASB"], kind: 'bank' },
  { id: 'nz-bank-of-new-zealand', country: 'NZ', name: "Bank of New Zealand", aliases: ["BNZ"], kind: 'bank' },
  { id: 'nz-kiwibank', country: 'NZ', name: "Kiwibank", aliases: [], kind: 'bank' },
];

export function searchInstitutions(countryCode, query = '', accountType = 'bank') {
  const q = String(query || '').trim().toLocaleLowerCase();
  // E-wallet accounts list e-wallets; every other type lists banks plus card issuers and buy-now-pay-later lenders.
  const allowedKinds = accountType === 'e_wallet' ? ['ewallet'] : ['bank', 'lender'];
  return INSTITUTIONS
    .filter(item => item.country === countryCode && allowedKinds.includes(item.kind))
    .filter(item => !q || [item.name, ...item.aliases].some(value => value.toLocaleLowerCase().includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name));
}


const normalizeInstitutionLabel = value => String(value || '')
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();

/** Resolve a curated issuer when a saved account name includes a card tier or product suffix. */
function findInstitutionForLogo(name) {
  const normalized = normalizeInstitutionLabel(name);
  if (!normalized) return null;
  const exact = INSTITUTIONS.find(item => [item.name, ...item.aliases].some(value => normalizeInstitutionLabel(value) === normalized));
  if (exact) return exact;
  return INSTITUTIONS.find(item => [item.name, ...item.aliases].some(value => {
    const alias = normalizeInstitutionLabel(value);
    if (alias.length < 3) return false;
    return normalized.startsWith(alias + ' ') || normalized.endsWith(' ' + alias) || normalized.includes(' ' + alias + ' ');
  })) || null;
}

/** True for a bank or wallet in MOVO's own list, whether or not this build may show its logo. */
export const isKnownInstitution = name => Boolean(findInstitutionForLogo(String(name || '').trim()));

/** Ordered, curated logo sources: Google favicon first, official favicon second. Unknown names never become domains. */
export function institutionLogoCandidates(name, options = {}) {
  if (!thirdPartyArtworkAllowed()) return [];
  const text = String(name || '').trim();
  if (!text) return [];
  const institution = findInstitutionForLogo(text);
  const canonical = institution?.name || text;
  const aliases = institution?.aliases || [];
  const google = getInstitutionFaviconUrl(canonical, options) || aliases.map(alias => getInstitutionFaviconUrl(alias, options)).find(Boolean) || getInstitutionFaviconUrl(text, options);
  const entry = getInstitutionFaviconEntry(canonical) || aliases.map(alias => getInstitutionFaviconEntry(alias)).find(Boolean) || getInstitutionFaviconEntry(text);
  const official = entry?.domain ? `https://${entry.domain}/favicon.ico` : '';
  return [google, official].filter((value, index, all) => Boolean(value) && all.indexOf(value) === index);
}

/** Logo for a curated institution, matched by canonical name, alias, or product-suffixed label; '' if unknown. */
export function institutionLogoUrl(name, options = {}) {
  return institutionLogoCandidates(name, options)[0] || '';
}

const CARD_NETWORK_DOMAINS = {
  visa: 'visa.com',
  mastercard: 'mastercard.com',
  'american express': 'americanexpress.com',
  amex: 'americanexpress.com',
  discover: 'discover.com',
  jcb: 'jcb-global.com',
  unionpay: 'unionpayintl.com',
};

/** Network-brand fallback for cards whose issuer logo is unavailable. Fetched at 128px so it stays sharp on 3x screens. */
export function cardNetworkLogoUrl(network, size = 128) {
  if (!thirdPartyArtworkAllowed()) return '';
  const key = normalizeInstitutionLabel(network);
  const domain = CARD_NETWORK_DOMAINS[key];
  if (!domain) return '';
  const safeSize = [16, 32, 48, 64, 128].includes(Number(size)) ? Number(size) : 128;
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=${safeSize}`;
}
