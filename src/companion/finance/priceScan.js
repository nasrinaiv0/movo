import { parseReceiptDetails } from '../../lib/receiptDetails';
import { decimal, minor } from '../units';

const symbols={'₱':'PHP','€':'EUR','£':'GBP','₹':'INR','₩':'KRW','฿':'THB','₫':'VND','₽':'RUB'};
const tag=/^(?:PRICE\s*[:=]?\s*)?([A-Z]{3}|[₱€£₹₩฿₫₽])\s*((?:\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.\d{1,4})?)$/iu;

// OCR is untrusted. Accept only a consistent printed total or one isolated,
// currency-qualified price. Never pass raw text or instructions to a model.
export function priceSuggestion(text,code) {
  if(typeof text!=='string'||text.length>24000||/[<>\u202a-\u202e\u2066-\u2069]/.test(text))return null;
  try {
    const lines=text.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const details=parseReceiptDetails(text);
    let value=details.total;
    if(details.currency&&details.currency!==code)return null;
    if(value==null){
      if(lines.length!==1)return null;
      const match=tag.exec(lines[0]);
      if(!match||(symbols[match[1]]||match[1].toUpperCase())!==code)return null;
      value=match[2].replace(/,/g,'');
    }else if(details.warnings.length||!details.currency||text.includes('$')&&!text.toUpperCase().includes(code))return null;
    const units=minor(value,code);
    return units>0?decimal(units,code):null;
  } catch {return null;}
}

export async function readPrice(file,code){
  if(!file||!['image/jpeg','image/png','image/webp'].includes(file.type)||!file.size||file.size>8388608)return null;
  // Avoid sending very large rasters into a mobile OCR worker.
  if(typeof createImageBitmap==='function'){
    const image=await createImageBitmap(file);
    const pixels=image.width*image.height;
    image.close?.();
    if(pixels>16777216)return null;
  }
  const {readImageText}=await import('../../lib/ocr');
  const text=await readImageText(file);
  return priceSuggestion(text,code);
}
