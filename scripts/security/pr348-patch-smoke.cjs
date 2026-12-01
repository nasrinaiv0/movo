'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createRequire}=require('node:module');
const req=createRequire(path.join(process.cwd(),'package.json'));
(async()=>{
 const spawn=req('cross-spawn');
 assert.equal(req('cross-spawn/package.json').version,'7.1.0');
 const result=spawn.sync(process.execPath,['-e','process.stdout.write("MOVO compatibility")'],{encoding:'utf8',shell:false,timeout:10000});
 assert.equal(result.status,0);assert.equal(result.stdout,'MOVO compatibility');
 const rimrafRequire=createRequire(req.resolve('rimraf'));
 const glob=rimrafRequire('glob');
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'movo-dependency-'));
 try {
  fs.writeFileSync(path.join(tmp,'keep.txt'),'fictional');
  fs.writeFileSync(path.join(tmp,'ignore.txt'),'fictional');
  assert.deepEqual(glob.globSync('*.txt',{cwd:tmp,ignore:['ignore.txt']}).sort(),['keep.txt']);
  const child=path.join(tmp,'delete-only-this');fs.mkdirSync(child);
  fs.writeFileSync(path.join(child,'synthetic.txt'),'fixture');
  await req('rimraf').rimraf(child);assert.equal(fs.existsSync(child),false);assert.equal(fs.existsSync(path.join(tmp,'keep.txt')),true);
 } finally {fs.rmSync(tmp,{recursive:true,force:true});}
 console.log('PASS: cross-spawn benign execution, scoped glob ignore, rimraf scratch removal');
})().catch(e=>{console.error(e);process.exitCode=1});
