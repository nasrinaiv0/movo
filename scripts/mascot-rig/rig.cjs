'use strict';
// Original procedural concept geometry; not a reconstruction of the approved portraits.
const SIGNS = {
  aries: ['#d3b595','#eee1cf','ram'], taurus: ['#b58c69','#eed3b3','bull'],
  gemini: ['#e2bc79','#fff0d0','twin'], cancer: ['#d97779','#ffe0d6','crab'],
  leo: ['#dba85a','#ffdf9b','lion'], virgo: ['#a9bc91','#eff4da','leaf'],
  libra: ['#bba7d7','#f2e3f9','scale'], scorpio: ['#8a759d','#e5d6ea','scorpion'],
  sagittarius: ['#b9937c','#f3dec7','archer'], capricorn: ['#9d8c78','#e3d9c7','goat'],
  aquarius: ['#82b8d1','#d7eef8','wave'], pisces: ['#8dbeb7','#e1f5ee','fish'],
};
const rad = Math.PI / 180;
function aimPose(x, y, elapsed, previous = {headYaw:0,headPitch:0,eyeYaw:0,eyePitch:0}, reduced = false) {
  if (reduced) return {headYaw:0,headPitch:0,eyeYaw:0,eyePitch:0};
  const clamp = (v, a, b) => Math.max(a, Math.min(b, Number.isFinite(v) ? v : 0));
  x=clamp(x,-1,1); y=clamp(y,-1,1); const dt=clamp(elapsed,0,.05);
  const step=(key,target,speed,limit)=>{const p=clamp(previous?.[key],-limit,limit);return p+(target-p)*(1-Math.exp(-speed*dt));};
  const headYaw=step('headYaw',x*18*rad,8,18*rad), headPitch=step('headPitch',-y*12*rad,8,12*rad);
  return {headYaw,headPitch,eyeYaw:step('eyeYaw',clamp(x*30*rad-headYaw,-20*rad,20*rad),15,20*rad),eyePitch:step('eyePitch',clamp(-y*22*rad-headPitch,-15*rad,15*rad),15,15*rad)};
}
function makeRig(sign) {
  if (!Object.prototype.hasOwnProperty.call(SIGNS,sign)) throw new Error('Unknown zodiac sign');
  const [base,cream,kind]=SIGNS[sign]; const nodes=[];
  const group=(name,parent,translation=[0,0,0])=>{const i=nodes.length;nodes.push({name,translation,children:[]});if(parent!==null)nodes[parent].children.push(i);return i;};
  const part=(name,parent,translation,scale,material)=>{const i=group(name,parent,translation);delete nodes[i].children;nodes[i].scale=scale;nodes[i].mesh=material;return i;};
  const root=group('Root',null), body=group('Body',root), head=group('Head',body,[0,.43,0]);
  part('Torso',body,[0,-.28,0],[.48,.55,.36],0);part('Belly',body,[0,-.30,.23],[.33,.40,.16],1);
  for(const s of [-1,1]) {part('Foot'+s,body,[s*.28,-.72,.13],[.23,.18,.26],0);part('Arm'+s,body,[s*.47,-.22,0],[.17,.29,.18],0);}
  part('HeadShell',head,[0,0,0],[.59,.54,.49],0);part('Face',head,[0,-.05,.32],[.46,.36,.20],1);
  for(const s of [-1,1]) {const side=s<0?'L':'R';part('Ear_'+side,head,[s*.48,.32,0],[.20,.27,.13],0);const eye=group('Eye_'+side,head,[s*.19,.06,.48]);part('White_'+side,eye,[0,0,0],[.12,.15,.075],2);part('Pupil_'+side,eye,[0,0,.065],[.057,.082,.044],3);part('Glint_'+side,eye,[-.018,.028,.105],[.018,.018,.01],2);const brow=group('Brow_'+side,head,[s*.19,.24,.47]);part('BrowMesh_'+side,brow,[0,0,0],[.105,.023,.025],3);}
  part('Nose',head,[0,-.10,.52],[.07,.045,.035],4);const mouth=group('Mouth',head,[0,-.20,.50]);part('MouthMesh',mouth,[0,0,0],[.075,.025,.025],3);
  const detail=(n,x,y,z,sx,sy,sz)=>part(n,head,[x,y,z],[sx,sy,sz],4);
  if(kind==='ram'||kind==='bull'||kind==='goat'){for(const s of [-1,1]){detail('Horn'+s,s*.49,.39,-.02,.17,.25,.18);detail('HornTip'+s,s*(kind==='bull'?.64:.43),.58,-.02,.10,.17,.12);}}
  else if(kind==='lion'){for(let i=0;i<12;i++){const a=i*Math.PI/6;detail('Mane'+i,Math.cos(a)*.53,Math.sin(a)*.48,-.06,.19,.19,.15);}}
  else if(kind==='crab'||kind==='scorpion'){for(const s of [-1,1]){part('Claw'+s,body,[s*.61,-.07,.06],[.25,.22,.16],4);part('ClawTip'+s,body,[s*.74,.07,.07],[.10,.19,.12],4);}if(kind==='scorpion')for(let i=0;i<4;i++)part('Tail'+i,body,[.40+i*.08,-.39+i*.19,-.28],[.16,.17,.16],4);}
  else if(kind==='twin'){detail('TwinStarL',-.30,.45,.18,.14,.14,.13);detail('TwinStarR',.30,.45,.18,.14,.14,.13);}
  else if(kind==='leaf'){detail('LeafL',-.15,.54,.02,.15,.30,.08);detail('LeafR',.15,.54,.02,.15,.24,.08);}
  else if(kind==='scale'){detail('Crown',0,.47,.05,.31,.08,.11);for(const s of [-1,1])part('Pan'+s,body,[s*.65,-.32,.03],[.20,.08,.16],4);}
  else if(kind==='archer'){detail('Crest',.12,.47,.03,.15,.27,.12);for(let i=0;i<7;i++)part('Bow'+i,body,[.57+Math.sin(i*Math.PI/6)*.20,-.43+i*.09,.08],[.055,.07,.05],4);}
  else if(kind==='wave'){for(let i=0;i<3;i++)detail('Wave'+i,-.24+i*.24,.43+i*.035,.05,.15,.16,.12);}
  else if(kind==='fish'){for(const s of [-1,1]){part('Fin'+s,body,[s*.57,-.28,0],[.27,.18,.10],4);detail('FinEar'+s,s*.51,.31,0,.23,.13,.10);}part('Tail',body,[0,-.55,-.38],[.34,.22,.11],4);}
  const color=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).concat(1);
  return {nodes,colors:[color(base),color(cream),color('#fffaf0'),color('#252323'),color(kind==='leaf'?'#537d4b':kind==='wave'?'#3b799a':'#8e6248')]};
}
function makeGLB(sign) {
  const {nodes,colors}=makeRig(sign), pos=[], idx=[]; const rings=10,segs=16;
  for(let r=0;r<=rings;r++)for(let s=0;s<=segs;s++){const p=r*Math.PI/rings,t=s*2*Math.PI/segs;pos.push(Math.sin(p)*Math.cos(t),Math.cos(p),Math.sin(p)*Math.sin(t));}
  for(let r=0;r<rings;r++)for(let s=0;s<segs;s++){const a=r*(segs+1)+s,b=a+segs+1;if(r!==0)idx.push(a,a+1,b);if(r!==rings-1)idx.push(a+1,b+1,b);}
  const nbytes=pos.length*4, ibytes=idx.length*2, len=Math.ceil((nbytes+ibytes)/4)*4, bin=new Uint8Array(len), dv=new DataView(bin.buffer);pos.forEach((v,i)=>dv.setFloat32(i*4,v,true));idx.forEach((v,i)=>dv.setUint16(nbytes+i*2,v,true));
  const json={asset:{version:'2.0',generator:'MOVO original procedural rig concept v1'},scene:0,scenes:[{nodes:[0]}],nodes,materials:colors.map(baseColorFactor=>({pbrMetallicRoughness:{baseColorFactor,metallicFactor:0,roughnessFactor:.9}})),meshes:colors.map((_,material)=>({primitives:[{attributes:{POSITION:0,NORMAL:0},indices:1,material}]})),buffers:[{byteLength:len}],bufferViews:[{buffer:0,byteOffset:0,byteLength:nbytes,target:34962},{buffer:0,byteOffset:nbytes,byteLength:ibytes,target:34963}],accessors:[{bufferView:0,componentType:5126,count:pos.length/3,type:'VEC3',min:[-1,-1,-1],max:[1,1,1]},{bufferView:1,componentType:5123,count:idx.length,type:'SCALAR',min:[Math.min(...idx)],max:[Math.max(...idx)]}]};
  const raw=JSON.stringify(json), jlen=Math.ceil(raw.length/4)*4, out=new Uint8Array(28+jlen+len), view=new DataView(out.buffer);view.setUint32(0,0x46546c67,true);view.setUint32(4,2,true);view.setUint32(8,out.length,true);view.setUint32(12,jlen,true);view.setUint32(16,0x4e4f534a,true);out.fill(32,20,20+jlen);for(let i=0;i<raw.length;i++)out[20+i]=raw.charCodeAt(i);view.setUint32(20+jlen,len,true);view.setUint32(24+jlen,0x004e4942,true);out.set(bin,28+jlen);return out;
}
module.exports={SIGNS,aimPose,makeRig,makeGLB};
