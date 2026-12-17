'use strict';
const {createHash,timingSafeEqual}=require('node:crypto');
const {inflateSync,crc32}=require('node:zlib');
const {dispatch,prepare,preflight,dispatchReady}=require('./branding-dispatch');
const {configurationStatus}=require('./play-version');
const BUCKET='movo-release-branding';
const MAX=2500000;
const SHA=/^[a-f0-9]{64}$/;
const hash=b=>createHash('sha256').update(b).digest('hex');
const validSha=s=>typeof s==='string'&&SHA.test(s);
function validatePng(b){
  if(!Buffer.isBuffer(b)||b.length>MAX||b.length<45||!b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))throw Error('invalid_png');
  let p=8,channels=0,ended=false;const idat=[];
  const seen=new Set();
  while(p+12<=b.length){
    const n=b.readUInt32BE(p),type=b.toString('ascii',p+4,p+8);
    if(n>MAX||p+12+n>b.length||crc32(b.subarray(p+4,p+8+n))!==b.readUInt32BE(p+8+n))throw Error('invalid_png');
    const d=b.subarray(p+8,p+8+n);
    if(type==='IHDR'){
      if(p!==8||n!==13||d.readUInt32BE(0)!==1024||d.readUInt32BE(4)!==1024||d[8]!==8||![2,6].includes(d[9])||d[10]||d[11]||d[12])throw Error('invalid_png');
      channels=d[9]===2?3:4;
    }else if(type==='IDAT'&&channels){idat.push(d);}
    else if(type==='IEND'&&n===0&&idat.length){ended=true;p+=12;break;}
    else {
      const lengths={sRGB:1,gAMA:4,cHRM:32,pHYs:9,sBIT:channels};
      if(!Object.hasOwn(lengths,type)||lengths[type]!==n||!channels||idat.length||seen.has(type))throw Error('invalid_png');
      seen.add(type);
    }
    p+=n+12;
  }
  if(!ended||p!==b.length)throw Error('invalid_png');
  const row=1024*channels+1,raw=inflateSync(Buffer.concat(idat),{maxOutputLength:row*1024});
  if(raw.length!==row*1024)throw Error('invalid_png');
  for(let i=0;i<raw.length;i+=row)if(raw[i]>4)throw Error('invalid_png');
  return hash(b);
}
function enabled(){return process.env.MOVO_BRANDING_ENABLED==='true';}
function buildAuthorized(req){
  const expected=process.env.MOVO_BRANDING_READ_TOKEN||'',actual=(/^Bearer ([^\s]+)$/i.exec(req.headers.authorization||'')||[])[1]||'';
  return enabled()&&expected.length>=32&&actual.length===expected.length&&timingSafeEqual(Buffer.from(hash(Buffer.from(expected))),Buffer.from(hash(Buffer.from(actual))));
}
async function privateBucket(admin){
  const {data,error}=await admin.storage.getBucket(BUCKET);
  if(error||!data||data.public!==false)throw Error('branding_bucket_not_private');
  return admin.storage.from(BUCKET);
}
async function read(bucket,stage,sha){
  if(!validSha(sha))throw Error('invalid_sha');
  const {data,error}=await bucket.download(stage+'/'+sha+'.png');
  if(error||!data||data.size>MAX)throw Error('branding_unavailable');
  const b=Buffer.from(await data.arrayBuffer());
  if(validatePng(b)!==sha)throw Error('branding_integrity');
  return b;
}
async function buildRead(req,res,admin,reply){
  if(!buildAuthorized(req))return reply(res,403,{error:'branding_build_denied'});
  if(!validSha(req.query?.sha))return reply(res,400,{error:'invalid_sha'});
  const b=await read(await privateBucket(admin),'approved',req.query.sha);
  res.setHeader('Cache-Control','no-store, private');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Content-Type','image/png');
  return res.status(200).send(b);
}
async function ownerBranding(req,res,admin,reply,body,actor,claims){
  if(!enabled())return reply(res,503,{error:'branding_disabled'});
  const bucket=await privateBucket(admin).catch(error=>{
    if(error.message==='branding_bucket_not_private')return null;
    throw error;
  });
  if(!bucket)return reply(res,503,{error:'branding_storage_unavailable'});
  if(req.method==='GET'){
    if(req.query.sha){
      if(!validSha(req.query.sha)||!['drafts','approved'].includes(req.query.stage))return reply(res,400,{error:'invalid_asset'});
      const b=await read(bucket,req.query.stage,req.query.sha);
      return reply(res,200,{sha:req.query.sha,png:b.toString('base64')});
    }
    const list=async stage=>{
      const {data,error}=await bucket.list(stage,{limit:100,sortBy:{column:'created_at',order:'desc'}});
      if(error)throw error;
      return (data||[]).filter(x=>/^[a-f0-9]{64}\.png$/.test(x.name)).map(x=>({sha:x.name.slice(0,64),createdAt:x.created_at,stage}));
    };
    return reply(res,200,{drafts:await list('drafts'),approved:await list('approved'),dispatchReady:dispatchReady(),playPreflight:configurationStatus()});
  }
  if(body.action==='branding_dispatch'||body.action==='branding_prepare'||body.action==='branding_preflight'){
    const operation=body.action==='branding_preflight'?preflight:body.action==='branding_prepare'?prepare:dispatch;
    const {code,...result}=await operation({body,actor,claims,bucket,readApproved:sha=>read(bucket,'approved',sha)});
    return reply(res,code,result);
  }
  let b,sha,stage;
  if(body.action==='branding_upload'){
    if(typeof body.png!=='string'||body.png.length>Math.ceil(MAX/3)*4||!/^[A-Za-z0-9+/]+={0,2}$/.test(body.png))return reply(res,400,{error:'invalid_png'});
    try{b=Buffer.from(body.png,'base64');sha=validatePng(b);}catch{return reply(res,400,{error:'invalid_png'});}
    stage='drafts';
  }else if(body.action==='branding_approve'){
    if(!validSha(body.sha)||body.confirm!==true)return reply(res,400,{error:'approval_required'});
    sha=body.sha;b=await read(bucket,'drafts',sha);stage='approved';
  }else return reply(res,400,{error:'invalid_action'});
  // No overwrite or delete. Duplicate approval/upload is idempotent only if bytes match.
  const {error}=await bucket.upload(stage+'/'+sha+'.png',b,{contentType:'image/png',upsert:false,metadata:{actor,stage,sha256:sha}});
  if(error){const existing=await read(bucket,stage,sha);if(!existing.equals(b))throw Error('branding_integrity');}
  return reply(res,200,{ok:true,sha,stage});
}
module.exports={validatePng,validSha,buildAuthorized,buildRead,ownerBranding,privateBucket,hash,MAX};
