// Keep the report in its own blank document. Even if the app navigates or
// locks during print preview, a browser can never fall back to the app root.
const style = `
  @page { margin:14mm }
  body { color:#1a2925; margin:0; padding:4mm; font:11pt/1.4 system-ui,sans-serif;
    font-variant-numeric:tabular-nums; overflow-wrap:anywhere; text-align:start; }
  h1 { color:#134e3d; font:700 21pt/1.2 system-ui,sans-serif; margin:0 0 3mm; }
  h2 { font:650 12.5pt/1.3 system-ui,sans-serif; color:#1f654e; margin:6mm 0 1mm; }
  h1,h2,h2 + p { break-after:avoid; }
  p { font-size:9.5pt; color:#42504b; margin:1mm 0 2mm; }
  div { display:flex; justify-content:space-between; gap:4mm; border-bottom:.25mm solid #dde6e2;
    padding:1.3mm 0; break-inside:avoid; }
  bdi { min-width:0; }
  bdi:last-child { font-weight:600; text-align:end; }
`;
export function printDocument(rows,lang,valid){
  const frame=document.createElement('iframe');
  frame.setAttribute('aria-hidden','true');
  frame.setAttribute('sandbox','allow-same-origin allow-modals');
  frame.setAttribute('title','MOVO');
  frame.tabIndex=-1;
  frame.className='movo-month-print';
  frame.style.cssText='position:fixed;left:-10000px;top:0;width:1px;height:1px;border:0;pointer-events:none';
  document.body.appendChild(frame);
  let deadline;
  const close=()=>{
    clearTimeout(deadline);
    frame.remove();
  };
  try{
    const page=frame.contentDocument;
    const printer=frame.contentWindow;
    const insert=(root,type,text)=>{
      const element=page.createElement(type);
      if(text!=null)element.textContent=text;
      root.appendChild(element);
      return element;
    };
    page.title='MOVO';
    page.documentElement.dir=lang?.dir==='rtl'?'rtl':'ltr';
    page.documentElement.lang=lang?.code||'en';
    insert(page.head,'style',style);
    const article=insert(page.body,'article');
    for(const [type,label,value] of rows){
      if(type==='title')insert(article,'h1','MOVO · '+label);
      else if(type==='heading')insert(article,'h2',label);
      else if(type==='note')insert(article,'p',label);
      else{
        const pair=insert(article,'div');
        insert(pair,'bdi',label);
        insert(pair,'bdi',value);
      }
    }
    printer.addEventListener('afterprint',close,{once:true});
    deadline=setTimeout(close,60000);
    if(document.hidden||!valid())throw Error('stale_report');
    printer.print();
    return close;
  }catch(err){
    close();
    throw err;
  }
}
