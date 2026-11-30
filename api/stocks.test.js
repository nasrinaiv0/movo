/** @jest-environment node */
const handler=require('./stocks');
function response(){return{headers:{},statusCode:200,body:null,setHeader(n,v){this.headers[n]=v;},end(b){this.body=b;}};}
function request(query={}){return{method:'GET',query,headers:{}};}
const originalFetch=global.fetch;
const original=process.env.TWELVE_DATA_API_KEY;
const approval=process.env.MOVO_TWELVE_DATA_DISPLAY_APPROVED;
beforeEach(()=>{process.env.MOVO_TWELVE_DATA_DISPLAY_APPROVED='true';});
afterEach(()=>{if(original===undefined)delete process.env.TWELVE_DATA_API_KEY;else process.env.TWELVE_DATA_API_KEY=original;if(approval===undefined)delete process.env.MOVO_TWELVE_DATA_DISPLAY_APPROVED;else process.env.MOVO_TWELVE_DATA_DISPLAY_APPROVED=approval;global.fetch=originalFetch;jest.restoreAllMocks();});
test('returns public company matches without a paid key and coalesces directory reads', async () => {
 delete process.env.TWELVE_DATA_API_KEY;
 const fixture = { fields: ['cik', 'name', 'ticker', 'exchange'], data: [
  [320193, 'Apple Inc.', 'AAPL', 'Nasdaq'], [789019, 'Microsoft Corp.', 'MSFT', 'Nasdaq'],
  [1, 'Invalid', 'BAD/&', 'Nasdaq'],
 ] };
 global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => fixture });
 const byName = response(), byTicker = response();
 await Promise.all([handler(request({ action: 'search', query: 'Apple' }), byName),
  handler(request({ action: 'search', query: 'MSFT' }), byTicker)]);
 expect(byName.statusCode).toBe(200);
 expect(JSON.parse(byName.body)).toMatchObject({ provider: 'SEC EDGAR', results: [{ symbol: 'AAPL', id: 'AAPL', name: 'Apple Inc.' }] });
 expect(JSON.parse(byTicker.body).results[0].symbol).toBe('MSFT');
 expect(global.fetch).toHaveBeenCalledTimes(1);
 expect(global.fetch.mock.calls[0][0]).toBe('https://www.sec.gov/files/company_tickers_exchange.json');
 expect(global.fetch.mock.calls[0][1]).toMatchObject({redirect:'error',headers:{Accept:'application/json','User-Agent':'MOVO (support@nasrinai.com)'}});
 expect(global.fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
});

test('company search does not imply that a licensed quote is available',async()=>{delete process.env.TWELVE_DATA_API_KEY;global.fetch=jest.fn();const res=response();await handler(request({action:'quote',symbol:'AAPL'}),res);expect(res.statusCode).toBe(503);expect(JSON.parse(res.body).error).toBe('stocks_provider_not_configured');expect(global.fetch).not.toHaveBeenCalled();});
test('rejects unsafe ticker symbols before calling the provider',async()=>{process.env.TWELVE_DATA_API_KEY='secret';global.fetch=jest.fn();const res=response();await handler(request({action:'quote',symbol:'AAPL&apikey=leak',quote:'USD'}),res);expect(res.statusCode).toBe(400);expect(global.fetch).not.toHaveBeenCalled();});
test('normalizes a stock quote and never returns the API key',async()=>{process.env.TWELVE_DATA_API_KEY='server-secret';global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({symbol:'AAPL',name:'Apple Inc',exchange:'NASDAQ',currency:'USD',close:'225.50',percent_change:'1.25',previous_close:'222.72',datetime:'2026-11-04'})});const res=response();await handler(request({action:'quote',symbol:'AAPL',quote:'USD'}),res);expect(res.statusCode).toBe(200);expect(JSON.parse(res.body).quote).toMatchObject({symbol:'AAPL',price:225.5,changePercent:1.25});expect(res.body).not.toContain('server-secret');expect(global.fetch.mock.calls[0][0]).toContain('apikey=server-secret');});
test('returns validated search results',async()=>{process.env.TWELVE_DATA_API_KEY='server-secret';global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({data:[{symbol:'AAPL',instrument_name:'Apple Inc',exchange:'NASDAQ',country:'United States',currency:'USD',instrument_type:'Common Stock'}]})});const res=response();await handler(request({action:'search',query:'Apple'}),res);expect(JSON.parse(res.body).results[0]).toMatchObject({symbol:'AAPL',name:'Apple Inc',exchange:'NASDAQ'});});

test('absent percentage is null rather than a fabricated zero percent', async () => {
 process.env.TWELVE_DATA_API_KEY='server-secret';
 global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({symbol:'AAPL',close:'225.50',percent_change:null,previous_close:'',datetime:'2026-11-06'})});
 const res=response();
 await handler(request({action:'quote',symbol:'AAPL'}),res);
 expect(res.statusCode).toBe(200);
 expect(JSON.parse(res.body).quote).toMatchObject({price:225.5,changePercent:null,previousClose:null});
});

test('shared provider fails closed when a key exists without explicit commercial display approval',async()=>{
 process.env.TWELVE_DATA_API_KEY='unapproved-personal-key';delete process.env.MOVO_TWELVE_DATA_DISPLAY_APPROVED;
 global.fetch=jest.fn();
 for(const action of ['quote','history']){const res=response();await handler(request({action,symbol:'AAPL'}),res);expect(res.statusCode).toBe(503);expect(JSON.parse(res.body).error).toBe('stocks_provider_not_configured');}
 expect(global.fetch).not.toHaveBeenCalled();
});
test('unapproved shared key uses only the public company directory for search',async()=>{
 process.env.TWELVE_DATA_API_KEY='unapproved-personal-key';process.env.MOVO_TWELVE_DATA_DISPLAY_APPROVED='false';
 global.fetch=jest.fn().mockResolvedValue({ok:true,json:async()=>({fields:['cik','name','ticker','exchange'],data:[[320193,'Apple Inc.','AAPL','Nasdaq']]})});
 const res=response();await handler(request({action:'search',query:'AAPL'}),res);
 expect(JSON.parse(res.body).provider).toBe('SEC EDGAR');
 expect(global.fetch.mock.calls.every(([url])=>url==='https://www.sec.gov/files/company_tickers_exchange.json')).toBe(true);
});

test('server test runtime provides real bounded abort signals',()=>{
 expect(typeof AbortSignal.timeout).toBe('function');
 expect(AbortSignal.timeout(1000)).toBeInstanceOf(AbortSignal);
});
