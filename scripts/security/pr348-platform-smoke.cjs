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
 console.log(JSON.stringify({platform:process.platform,benignArgumentRoundTrip:true,windowsCmdShim:process.platform==='win32',globIgnore:true,rimrafScope:true}));
})().catch(e=>{console.error(e);process.exitCode=1});
