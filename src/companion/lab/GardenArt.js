import React, {useId} from 'react';

const seasons={
  spring:['#ffd9be','#ec8178','#b36760','#cedd83','#77ae60'],
  summer:['#cadd65','#579e54','#25674e','#d8ea89','#76b563'],
  autumn:['#ffd272','#df6c37','#974a35','#f3d783','#bca558'],
  winter:['#faffff','#a7d0d0','#337578','#eff8f5','#a7cfce'],
};
const sites=[[93,189,.86],[396,191,1],[53,225,1.18],[436,235,.87],[330,175,.76],[147,163,.59],[369,277,.88],[130,285,.84],[65,262,.73]];
const beds=[[55,284],[150,232],[309,255],[410,261],[170,290],[229,264],[383,214],[439,300],[85,208],[210,308],[316,319],[155,197]];
const homes=[[330,211,.95],[145,190,.72],[263,160,.52]];
function Tree({point:[x,y,k],leaf,i}){
  return <g transform={'translate('+x+' '+y+') scale('+k+')'}>
    <ellipse cy="2" rx="28" ry="8" fill="#104633" opacity=".23"/>
    <path fill="#895435" d="M-7 4L-4-33L-17-52L-13-54L-3-44L3-75L6-39L19-51L21-47L6-28L8 4Z"/>
    <path fill="#c98e4b" d="M-5 1L-3-26L0-29L-1 3Z"/>
    <g className="branch" style={{animationDelay:-i*.73+'s'}}>
      <ellipse cx="-2" cy="-60" rx="31" ry="25" fill={leaf}/>
      <circle cx="-16" cy="-57" r="20" fill={leaf}/><circle cx="16" cy="-56" r="20" fill={leaf}/>
      <circle cx="0" cy="-74" r="24" fill={leaf}/>
      <path fill="none" d="M-15-79Q-11-90 1-90" stroke="#fff" strokeWidth="5" opacity=".22" strokeLinecap="round"/>
      <circle cx="-20" cy="-54" r="4" fill="#fff299"/><circle cx="7" cy="-62" r="4" fill="#faa643"/>
    </g>
  </g>;
}
function House({point:[x,y,k],night,roof,shelter}){
  return <g transform={'translate('+x+' '+y+') scale('+k+')'}>
    <ellipse cx="4" rx="46" ry="10" fill="#264738" opacity=".25"/>
    <path fill="#ffd997" d="M-33-37L-6-63L20-37V0H-33Z"/>
    <path fill="#c48451" d="M20-37H36V-6L20 0Z"/>
    <path fill="#814a39" d="M10-68H21V-43H10Z"/>
    <path fill={roof} d="M-42-38L-6-73H11L46-39L39-32H20L-6-58L-35-31Z"/>
    <path fill="#fff9ca" opacity=".53" d="M-42-38L-6-73H11L-6-68L-39-34Z"/>
    <path fill="#785137" d="M-17 0V-15A9 9 0 0 1 1-15V0Z"/>
    <circle cx="-7" cy="-38" r="9" fill="#855637"/><circle cx="-7" cy="-38" r="6" fill={night?'#ffef86':'#bde4df'}/>
    {shelter===2&&<path d="M-5-49V-27M-16-38H6" stroke="#fff" strokeWidth="4" strokeLinecap="round"/>}
  </g>;
}

function Decorations({show,glow}){
  return <>
    {show('bench')&&<g transform="translate(140 240)" strokeLinecap="round">
      <path d="M-17-6V16M17-6V16" stroke="#774735" strokeWidth="5"/>
      <path d="M-22-9H22M-24 5H24" stroke="#cf834b" strokeWidth="8"/>
    </g>}
    {show('lantern')&&<g transform="translate(368 250)">
      <path d="M0 0V-47" stroke="#6c4937" strokeWidth="5"/><circle cy="-42" r="25" fill={glow}/>
      <rect x="-7" y="-50" width="14" height="17" rx="4" fill="#ffe682" stroke="#915837" strokeWidth="2"/>
      <path d="M-12-50L0-59L12-50Z" fill="#855335"/>
    </g>}
    {show('bridge')&&<g strokeLinecap="round" fill="none">
      <path d="M235 290Q281 258 326 286" stroke="#91512d" strokeWidth="20"/>
      <path d="M235 286Q281 254 326 282" stroke="#f1b86e" strokeWidth="12"/>
      <path d="M238 279V266M324 277V264M238 265Q284 235 324 264" stroke="#713c2d" strokeWidth="4"/>
    </g>}
    {show('arch')&&<g transform="translate(197 149)" fill="none" strokeLinecap="round">
      <path d="M-17 0V-26A17 17 0 1 1 17-26V0" stroke="#937451" strokeWidth="7"/>
      <path d="M-17-12V-26A17 17 0 1 1 17-26V-12" stroke="#d7507d" strokeDasharray="2 6" strokeWidth="10"/>
    </g>}
    {show('kite')&&<g transform="translate(145 57)" className="kite">
      <path d="M0 16Q14 23 4 31T8 46" stroke="#fff5c2" strokeWidth="2" fill="none"/>
      <path d="M0-19L17-3L0 20L-16-3Z" fill="#ff7653"/><path d="M0-19L17-3H0V20L-16-3H0Z" fill="#ffd568"/>
    </g>}
    {show('monument')&&<g transform="translate(397 317)">
      <path d="M-20 0H20L12-28H-12Z" fill="#748e8c"/><path d="M-6-9H12L7-22H-8Z" fill="#ffca58"/>
      <path d="M0-62L7-49L23-47L12-35L15-20L0-27L-15-20L-12-35L-23-47L-7-49Z" fill="#ffdd72" stroke="#cb7936" strokeWidth="3"/>
    </g>}
  </>;
}

export default function GardenArt({season,night,earned:e,chosen}) {
  const id=useId().replace(/:/g,'');
  const fill=name=>'url(#'+id+name+')';
  const [a,b,d,top,base]=seasons[season];
  const grad=(name,from,to)=><linearGradient id={id+name} x2="0" y2="1">
    <stop stopColor={from}/><stop offset="1" stopColor={to}/></linearGradient>;
  const peak=night?'#476c88':'#9bc5b0';
  return <svg viewBox="0 0 480 344" aria-hidden="true" focusable="false">
    <defs>
      {grad('sky',night?'#162546':'#87d3e0',night?'#776a91':'#ffedbf')}
      <linearGradient id={id+'night'} x2="0" y2="1"><stop stopColor="#192b5b" stopOpacity="0"/>
        <stop offset=".45" stopColor="#182654" stopOpacity=".36"/><stop offset="1" stopColor="#181b51" stopOpacity=".44"/></linearGradient>
      {grad('grass',top,base)}{grad('water','#62c6cd','#328cac')}
      {grad('roof','#ffbc72','#bb533c')}
      <radialGradient id={id+'leaf'} cx=".32" cy=".19" r=".86">
        <stop stopColor={a}/><stop offset=".58" stopColor={b}/><stop offset="1" stopColor={d}/>
      </radialGradient>
      <radialGradient id={id+'glow'}><stop stopColor="#fff9b3"/><stop offset="1" stopColor="#ffefa1" stopOpacity="0"/></radialGradient>
    </defs>
    <rect width="480" height="180" fill={fill('sky')}/>
    <circle cx="351" cy="60" r="64" fill={fill('glow')}/><circle cx="351" cy="60" r="26" fill={night?'#fffde6':'#fff1a0'}/>
    {night&&Array.from({length:20},(_,i)=><circle key={i} cx={10+(i*79)%456} cy={12+(i*37)%83} r={i%3===0?1.8:1} fill="#fbf8dc"/>)}
    <path fill={peak} d="M0 111L58 62L108 111L202 32L300 109L335 86L376 123L438 63L480 100V195H0Z"/>
    <path fill="#fdf5da" opacity=".79" d="M155 71L202 32L248 68L217 59L203 73L184 61ZM413 88L438 63L463 85L441 80L427 89Z"/>
    <path fill={night?'#365a70':'#70aa92'} d="M0 137Q54 77 164 125T354 126T480 110V202H0Z"/>
    <path fill={fill('grass')} d="M0 157Q136 123 263 152Q395 113 480 157V344H0Z"/>
    <g opacity=".23" fill="#3c673a">
      <path d="M0 215Q123 157 207 194Q314 226 480 166V206Q331 256 214 214Q101 186 0 241Z"/>
      <path d="M0 338Q142 250 262 308Q372 346 480 268V344H0Z"/>
    </g>
    <path d="M228 143C342 165 319 228 285 260S245 305 345 351H239Q214 303 260 249C299 215 311 168 228 143Z" fill="#ffe5a2"/>
    <path d="M228 143C330 163 316 227 282 257S251 305 337 351H248Q219 300 265 250C304 214 309 166 228 143Z" fill={fill('water')}/>
    <g className="water" stroke="#e1fffa" opacity=".68" strokeWidth="3" strokeLinecap="round">
      <path d="M296 195H301M274 248H281M249 303H268M263 321H299M275 334H315"/>
    </g>
    {sites.slice(0,e.trees).map((pt,i)=><Tree point={pt} key={i} i={i} leaf={fill('leaf')}/>)}
    {homes.slice(0,e.houses).map((pt,i)=><House key={i} point={pt} night={night} roof={fill('roof')}/>)}
    {e.shelter>0&&<House point={[72,260,.78]} night={night} roof="#388582" shelter={e.shelter}/>}
    {Array.from({length:e.restored},(_,i)=><g key={i} transform={'translate('+(22+52*i)+' '+(322-i%2*12)+')'}>
      <ellipse rx="38" ry="15" fill={fill('leaf')}/><ellipse cx="4" cy="-6" rx="23" ry="15" fill={fill('leaf')}/>
    </g>)}
    {beds.slice(0,e.flowers).map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
      <path d="M0 1V-20M0-5L7-12M0-9L-8-14" stroke="#477343" strokeWidth="3" strokeLinecap="round"/>
      {[0,72,144,216,288].map(a=><ellipse key={a} transform={'translate(0 -20) rotate('+a+')'}
        cy="-6" rx="4.2" ry="5.6" fill={['#fffbea','#ff9377','#f5aada'][i%3]}/>)}
      <circle cy="-20" r="4.5" fill="#f3a735"/>
    </g>)}
    <Decorations show={name=>chosen.includes(name)} glow={fill('glow')}/>
    {night&&<rect y="70" width="480" height="274" fill={fill('night')}/>}
  </svg>;
}
