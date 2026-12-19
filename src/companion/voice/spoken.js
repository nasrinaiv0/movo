import { parseVoice } from '../../lib/automationInputs/voice';
import { cleanText } from '../../lib/automationInputs/payment';
import { categoryId } from '../../lib/categories';
import { KNOWN_CURRENCIES } from '../../lib/fx';
import { civilDay, digits, minor } from '../units';

const invalid = { ok:false };
const languages = [
  [/^(?:gasté|pagué|compré) /i,/^(?:recibí|cobré) /i,'por|para|en|de'],
  [/^(?:ho speso|ho pagato) /i,/^ho ricevuto /i,'per|da'],
  [/^(?:ich habe bezahlt|ich zahlte|ich bezahlte) /i,/^ich erhielt /i,'für|von'],
  [/^(?:j’ai payé|j'ai payé|j’ai dépensé|j'ai dépensé) /i,/^j['’]ai reçu /i,'pour|chez|de'],
  [/^(?:gastei|paguei) /i,/^recebi /i,'por|em|para|de'],
  [/^(?:دفعت|أنفقت) /,/^(?:تلقيت|استلمت) /,'في|لـ|من'],
  [/^(?:花了|支付|支出)\s*/,/^(?:收到了|收入|收到)\s*/,'买|在|从|用于'],
  [/^(?:支出|支払い)\s*/,/^(?:収入|受取)\s*/,'に|で|から'],
  [/^(?:지출|결제)\s*/,/^(?:수입|받음)\s*/,'에서|으로'],
  [/^(?:खर्च|भुगतान)\s*/,/^(?:आय|प्राप्त)\s*/,'के लिए|से'],
];
const moneyWords={eur:'EUR',euro:'EUR',euros:'EUR','€':'EUR',usd:'USD',php:'PHP','₱':'PHP',
  '元':'CNY','円':'JPY','원':'KRW','₹':'INR',rupees:'INR','रुपये':'INR',jpy:'JPY',krw:'KRW',inr:'INR',cny:'CNY'};
function international(text,now) {
  for(const [spent,received,join] of languages) {
    const income=received.test(text);
    if(!income&&!spent.test(text)) continue;
    const rest=text.replace(income?received:spent,'');
    const match=/^([€₱₹])?\s*(\d+(?:[.,]\d{1,2})?)\s*([A-Za-z]{3}\b|euros?\b|rupees\b|रुपये|[€₱₹元円원])?\s*(.+)$/iu.exec(rest);
    if(!match || (match[1]&&match[3]) || /\d|[?<>]/.test(match[4]) || /^[.,]/.test(match[4])) return invalid;
    const token=(match[1]||match[3]||'').toLowerCase();
    const currency=moneyWords[token]||token.toUpperCase();
    if(currency && !KNOWN_CURRENCIES.includes(currency)) return invalid;
    const merchant=cleanText(match[4].replace(new RegExp('^(?:'+join+')(?:\\s+|(?=[^a-z]))','iu'),''),160);
    if(!merchant) return invalid;
    return {ok:true,merchant,amount:Number(match[2].replace(',','.')),currency,
      occurredAt:now.toISOString(),type:income?'income':'expense'};
  }
  return null;
}

// Review-only grammar. It cannot schedule bills, authorize a save or send a payment.
export function spokenEntry(input, now = new Date()) {
  if(typeof input!=='string'||input.length>300||/[\p{Cc}<>\u202a-\u202e\u2066-\u2069]/u.test(input)) return invalid;
  let text=input.normalize('NFC').replace(/\s+/g,' ').trim().replace(/[.!]$/,'')
    .replace(/^(?:hey siri,? |movo,? )/i,'').replace(/\s+(?:in|sa) movo$/i,'');
  if (/\b(?:OTP|passcode|password|security code|verification code|pin code|CVV)\b/i.test(text)) return invalid;
  const noteMatch=/[, ]+(?:note|notes|tala|paalala)\s*[:,-]?\s+(.+)$/i.exec(text);
  if(noteMatch) text=text.slice(0,noteMatch.index).trim();
  const categoryMatch=/[, ]+(?:category|kategorya)\s*[:,-]?\s+([\p{L} :&_-]{1,50})$/iu.exec(text);
  if(categoryMatch) text=text.slice(0,categoryMatch.index).trim();
  const repeat=/\b(?:every (?:day|week|month|year)|monthly|weekly|yearly|daily|buwan-buwan|linggo-linggo|araw-araw)\b/i.exec(text);
  if (repeat) text=text.replace(repeat[0],'').replace(/\s+/g,' ').trim();
  const time=/(?:^|\s)(?:at |noong |alas )?([0-2]?\d):([0-5]\d)(?:\s*(am|pm))?(?=\s|$)/i.exec(text);
  if(time) text=text.replace(time[0],'').trim();
  const day=/(?:^|\s)(?:on |noong )?(\d{4}-\d\d-\d\d)(?=\s|$)/i.exec(text);
  if(day) {
    if(/\b(?:yesterday|today|kahapon|ngayon)\b/i.test(text)) return invalid;
    try { civilDay(day[1]); } catch { return invalid; }
    text=text.replace(day[0],'').trim();
  }
  if (/\d:\d|\d[-/]\d{2}[-/]\d|\d+\s*(?:am|pm)\b/i.test(text)) return invalid;
  const words=[...text.matchAll(/\b(PHP|EUR|USD|JPY|INR|GBP|CNY|pesos?|piso|dollars?|euros?|pounds?|yen|yuan|rupees?)\b|[₱$€£₹]/gi)];
  const named=words.map(m=>{
    const s=m[0].toLowerCase();
    if (/^(?:peso|piso|₱)/.test(s)) return 'PHP';
    if (/^(?:dollar|\$)/.test(s)) return 'USD';
    if (/^(?:pound|£)/.test(s)) return 'GBP';
    if (/^rupee/.test(s)) return 'INR';
    return moneyWords[s]||({yen:'JPY',yuan:'CNY'})[s]||s.toUpperCase();
  });
  if(new Set(named).size>1) return invalid;
  const other=international(text,now);
  if (!other && /^(?:how|what|can|could|should|would|is|if|show|magkano|paano|puwede|pwede|kung|bakit|did|do|does|when|tell|check|what if)\b/i.test(text)) return invalid;
  const result=other ?? parseVoice(text,now);
  if (!other && result.ok) {
    const code=text.match(/(?:^|\s)([A-Z]{3})\s*(?=\d)|\d\s*([A-Z]{3})\b/);
    const currency=code && (code[1]||code[2]);
    if (currency && currency!=='FOR' && !result.currency) {
      if (!KNOWN_CURRENCIES.includes(currency)) return invalid;
      result.currency=currency;
    }
    if (currency && KNOWN_CURRENCIES.includes(currency) && result.currency!==currency) return invalid;
  }
  if(!result.ok || !result.merchant || !(result.amount>0 && result.amount<1e8)) return invalid;
  if (result.currency) {
    try { if(digits(result.currency)>2) return invalid; minor(result.amount,result.currency); }
    catch {return invalid;}
  }
  const stamp = new Date(result.occurredAt);
  if(day) {
    const [y,m,d]=day[1].split('-').map(Number);
    stamp.setFullYear(y,m-1,d);
  }
  if(time) {
    const meridiem=time[3]?.toLowerCase();
    let hour=Number(time[1]);
    if(hour>23 || (meridiem && !(hour>=1&&hour<=12))) return invalid;
    if(meridiem) hour=hour%12+(meridiem==='pm'?12:0);
    stamp.setHours(hour,Number(time[2]),0,0);
    if(stamp.getHours()!==hour || stamp.getMinutes()!==Number(time[2])) return invalid;
  }
  if(!Number.isFinite(+stamp)||+stamp>+now+86400000||+stamp<+now-366*86400000) return invalid;
  const category = categoryMatch && categoryId(categoryMatch[1].trim());
  const note=[noteMatch?.[1],repeat?.[0],categoryMatch&&!category?categoryMatch[0].trim():''].filter(Boolean).join(' · ');
  return {...result,occurredAt:stamp.toISOString(),note:cleanText(note,250),category:category||''};
}
