'use strict';
// Deterministic dependency-free raster fallback for the canonical MOVO wallet.
const PATHS = [
  ['#0b7a54','M26 10H94Q116 10 116 32V78Q116 100 94 100H26Q4 100 4 78V32Q4 10 26 10Z'],
  ['#3dba78','M4 32Q4 10 26 10H34L60 46V56H10Q4 56 4 50Z'],
  ['#10a866','M60 46L86 10H94Q116 10 116 32V50Q116 56 110 56H60Z'],
  ['#10a866','M92 64H108Q120 64 120 76Q120 88 108 88H92Q80 88 80 76Q80 64 92 64Z'],
];
function polygon(d) {
  const t = d.match(/[MHVLQZ]|-?\d+(?:\.\d+)?/g); let i=0,x=0,y=0; const p=[];
  const n=()=>Number(t[i++]); const put=(a,b)=>{x=a;y=b;p.push([x,y]);};
  while(i<t.length){const c=t[i++]; if(c==='M'||c==='L')put(n(),n());else if(c==='H')put(n(),y);else if(c==='V')put(x,n());else if(c==='Q'){const a=n(),b=n(),u=n(),v=n(),sx=x,sy=y;for(let j=1;j<=16;j++){const f=j/16,g=1-f;put(g*g*sx+2*g*f*a+f*f*u,g*g*sy+2*g*f*b+f*f*v);}}else if(c!=='Z')throw Error('Unexpected path command');}
  return p;
}
const shapes=PATHS.map(([hex,d])=>({rgb:[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)),p:polygon(d)}));
function inside(p,x,y){let hit=false;for(let i=0,j=p.length-1;i<p.length;j=i++){const [a,b]=p[i],[c,d]=p[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)hit=!hit;}return hit;}
function rgbaAt(x,y,round){const dx=x-54,dy=y-54;const insideBg=round?dx*dx+dy*dy<=52*52:(Math.max(Math.abs(dx)-32,0)**2+Math.max(Math.abs(dy)-32,0)**2<=20*20);if(!insideBg)return [0,0,0,0];const u=dx/.6+62,v=dy/.6+55;if((u-94)**2+(v-76)**2<=25)return [61,186,120,255];for(let i=shapes.length-1;i>=0;i--)if(inside(shapes[i].p,u,v))return [...shapes[i].rgb,255];return [255,255,255,255];}
const be=n=>[(n>>>24)&255,(n>>>16)&255,(n>>>8)&255,n&255];
function crc(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);}return (c^0xffffffff)>>>0;}
function chunk(name,data){const body=[...name].map(c=>c.charCodeAt(0)).concat(data);return [...be(data.length),...body,...be(crc(body))];}
// Valid zlib stream using fixed-size stored blocks (no compression dependency).
function stored(raw){let a=1,b=0;for(const v of raw){a=(a+v)%65521;b=(b+a)%65521;}const out=[0x78,0x01];for(let i=0;i<raw.length;i+=32768){const part=raw.slice(i,i+32768),n=part.length;out.push(i+n===raw.length?1:0,n&255,n>>>8,(~n)&255,((~n)>>>8)&255,...part);}return out.concat(be((b<<16)|a));}
function render(n,round=false){const raw=[],palette=[],alpha=[],map=new Map();for(let y=0;y<n;y++){raw.push(0);for(let x=0;x<n;x++){const sum=[0,0,0];let count=0;for(let j=0;j<4;j++)for(let i=0;i<4;i++){const c=rgbaAt((x+(i+.5)/4)*108/n,(y+(j+.5)/4)*108/n,round);if(c[3]){count++;for(let k=0;k<3;k++)sum[k]+=c[k];}}const rgb=sum.map(v=>count?Math.round(v/count):0),opacity=Math.round(count*255/16),key=[...rgb,opacity].join(',');let index=map.get(key);if(index===undefined){index=map.size;if(index>=256)throw Error('Palette overflow');map.set(key,index);palette.push(...rgb);alpha.push(opacity);}raw.push(index);}}
  return Uint8Array.from([137,80,78,71,13,10,26,10,...chunk('IHDR',[...be(n),...be(n),8,3,0,0,0]),...chunk('PLTE',palette),...chunk('tRNS',alpha),...chunk('IDAT',stored(raw)),...chunk('IEND',[])]);
}
const DENSITIES={mdpi:48,hdpi:72,xhdpi:96,xxhdpi:144,xxxhdpi:192};
module.exports={PATHS,DENSITIES,render};
if(require.main===module){const fs=require('node:fs'),path=require('node:path');const dir=process.argv[2];if(!dir)throw Error('Pass Android res directory');for(const [density,n] of Object.entries(DENSITIES))for(const round of [false,true]){const dst=path.join(dir,'mipmap-'+density,'ic_launcher'+(round?'_round':'')+'.png');fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,render(n,round));}}
