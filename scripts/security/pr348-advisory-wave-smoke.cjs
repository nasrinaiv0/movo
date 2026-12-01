'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');const os=require('node:os');
const {createRequire}=require('node:module');
const req=createRequire(path.join(process.cwd(),'package.json'));
(async()=>{
 const spawn=req('cross-spawn');assert.equal(req('cross-spawn/package.json').version,'7.1.0');
 const args=['MOVO compatibility','space separated','Unicode café','literal & marker'];
 const result=spawn.sync(process.execPath,['-e','process.stdout.write(JSON.stringify(process.argv.slice(1)))',...args],{encoding:'utf8',shell:false,timeout:10000});
 assert.equal(result.status,0);assert.deepEqual(JSON.parse(result.stdout),args);
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'movo platform '));
 try{
  if(process.platform==='win32'){
   const shim=path.join(tmp,'movo-smoke.cmd');fs.writeFileSync(shim,'@echo off\r\necho MOVO_WINDOWS_SHIM_OK\r\n');
   const r=spawn.sync(shim,[],{cwd:tmp,encoding:'utf8',shell:false,timeout:10000});
   assert.equal(r.status,0);assert.equal(r.stdout.trim(),'MOVO_WINDOWS_SHIM_OK');
  }
  const rr=createRequire(req.resolve('rimraf')),glob=rr('glob');
  fs.writeFileSync(path.join(tmp,'keep.txt'),'fictional');fs.writeFileSync(path.join(tmp,'ignore.txt'),'fictional');
  assert.deepEqual(glob.globSync('*.txt',{cwd:tmp,ignore:['ignore.txt']}).sort(),['keep.txt']);
  const child=path.join(tmp,'delete only this');fs.mkdirSync(child);fs.writeFileSync(path.join(child,'fixture.txt'),'fictional');
  await req('rimraf').rimraf(child);assert.equal(fs.existsSync(child),false);assert.equal(fs.existsSync(path.join(tmp,'keep.txt')),true);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
 if(process.env.VARIANT==='svg'){
  const http=require('node:http');const {once}=require('node:events');
  const {createProxyMiddleware}=req('http-proxy-middleware');
  const W7=req('ws'),W8=createRequire(req.resolve('webpack-dev-server'))('ws');
  const driver=req('websocket-driver');assert.equal(typeof driver.http,'function');
  // Bounded local-only HTTP proxy and ordinary WS roundtrip; no exploit fixtures.
  const target=http.createServer((q,r)=>r.end('MOVO local fixture'));
  const proxy=http.createServer(createProxyMiddleware({target:'http://127.0.0.1:0',logLevel:'silent'}));
  const servers=[];
  try{
   target.listen(0,'127.0.0.1');await once(target,'listening');servers.push(target);
   proxy.removeAllListeners('request');proxy.on('request',createProxyMiddleware({target:'http://127.0.0.1:'+target.address().port,logLevel:'silent'}));
   proxy.listen(0,'127.0.0.1');await once(proxy,'listening');servers.push(proxy);
   const response=await fetch('http://127.0.0.1:'+proxy.address().port,{signal:AbortSignal.timeout(10000)});
   assert.equal(await response.text(),'MOVO local fixture');
   const server=new W8.Server({host:'127.0.0.1',port:0});await once(server,'listening');
   try{
    server.on('connection',s=>s.on('message',m=>s.send(m)));
    const client=new W7('ws://127.0.0.1:'+server.address().port);
    try{await once(client,'open');client.send('MOVO fixture');const [message]=await once(client,'message');assert.equal(message.toString(),'MOVO fixture');}finally{client.terminate();}
   }finally{for(const s of server.clients)s.terminate();await new Promise(r=>server.close(r));}
  }finally{for(const s of servers){s.closeAllConnections?.();await new Promise(r=>s.close(r));}}
  const result=await req('terser').minify('function fixture(){return 42}');assert.ok(result.code.includes('42'));
  const forge=req('node-forge');const key=forge.pki.rsa.generateKeyPair({bits:1024,e:65537});const pem=forge.pki.privateKeyToPem(key.privateKey);
  assert.equal(forge.pki.privateKeyFromPem(pem).n.toString(16),key.privateKey.n.toString(16));
  console.log('PASS: local HTTP proxy, ws 7/8 interoperability, driver API, Terser and fictional RSA key roundtrip');
 }
 console.log(JSON.stringify({platform:process.platform,benignArgumentRoundTrip:true,windowsCmdShim:process.platform==='win32',globIgnore:true,rimrafScope:true}));
})().catch(e=>{console.error(e);process.exitCode=1});
