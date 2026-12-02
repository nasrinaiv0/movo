'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {createRequire}=require('node:module');
const app=createRequire(path.resolve('package.json')),cli=createRequire(app.resolve('@capacitor/cli/package.json'));
const tar=cli('tar');
(async()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'movo-tar-'));
 try{
  const src=path.join(tmp,'source');fs.mkdirSync(src);
  fs.writeFileSync(path.join(src,'fixture.txt'),'Synthetic MOVO archive');
  for(const sync of [true,false]){
   const file=path.join(tmp,sync?'sync.tar':'async.tar'),dest=path.join(tmp,sync?'sync':'async');
   fs.mkdirSync(dest);
   await tar.c({file,cwd:src,sync},['fixture.txt']);
   const names=[];await tar.t({file,sync,onReadEntry:e=>names.push(e.path)});
   assert.deepEqual(names,['fixture.txt']);
   await tar.x({file,cwd:dest,sync});
   assert.equal(fs.readFileSync(path.join(dest,'fixture.txt'),'utf8'),'Synthetic MOVO archive');
  }
  console.log('PASS: Capacitor-resolved tar sync and async archive create/list/extract');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
})().catch(e=>{console.error(e);process.exitCode=1});
