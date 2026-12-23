'use strict';
/*
 * MOVO's own card pictures, drawn by code. Every picture and Live loop in public/card-art comes from the functions
 * below: no photo, stock file, model or outside picture is read, so the art is MOVO's from the first pixel.
 *
 * Each scene is `vec3 scene(vec2 p, float t)`: p.x runs 0..1.585 and p.y runs 0..1 upwards, t loops 0..1.
 * Keep the left side calm. The bank name, number and balance sit there; the point of interest goes right of centre.
 * Motion only uses whole cycles of t, so a loop ends exactly where it began.
 */
const COMMON = `
precision highp float;
uniform vec2 uRes; uniform float uT; uniform vec2 uOff;
#define TAU 6.2831853
#define A 1.5852
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){float n=h2(p);return vec2(n,h2(p+n+7.7));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);
  return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<7;i++){v+=a*vn(p);p=rot(.62)*p*2.03+11.3;a*=.5;}return v;}
float fb3(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*vn(p);p=rot(.62)*p*2.03+11.3;a*=.5;}return v;}
float sm(vec2 p){return vn(p)*.68+vn(rot(.7)*p*2.1+4.)*.32;}
float ridge(vec2 p){float v=0.,a=.5;for(int i=0;i<7;i++){float n=1.-abs(2.*vn(p)-1.);v+=a*n*n;p=rot(.5)*p*2.07+5.1;a*=.5;}return v;}
vec2 orb(float t,float r){return r*vec2(cos(TAU*t),sin(TAU*t));}
float ss(float a,float b,float x){return smoothstep(a,b,x);}
vec2 ss(float a,float b,vec2 x){return smoothstep(vec2(a),vec2(b),x);}
float seg(vec2 p,vec2 a,vec2 b){vec2 q=p-a,d=b-a;return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.));}
vec3 hex(int c){return pow(vec3(float((c>>16)&255),float((c>>8)&255),float(c&255))/255.,vec3(2.2));}
vec3 ramp(vec3 a,vec3 b,vec3 c,float x){x=clamp(x,0.,1.);return x<.5?mix(a,b,ss(0.,1.,x*2.)):mix(b,c,ss(0.,1.,x*2.-1.));}
float stars(vec2 p,float dens,float t){float s=0.;for(int k=0;k<3;k++){float sc=46.+38.*float(k);vec2 g=p*sc+float(k)*17.,i=floor(g),f=fract(g)-.5;
  float r=h2(i+3.1);vec2 o=(h22(i)-.5)*.7;float b=step(1.-dens,r)*(.35+.65*h2(i+9.));b*=.72+.28*sin(TAU*(t*floor(1.+3.*h2(i+2.))+r*9.));
  s+=b*exp(-dot(f-o,f-o)*(170.-46.*float(k)));}return s;}
float bump(float x,float c,float w){x=(x-c)/w;return exp(-x*x);}
/* A treeline of pointed firs, as height above the ground line. */
float firs(float x,float sc,float seed){float m=0.;for(int k=0;k<5;k++){float s=sc*(1.+.27*float(k)),c=x*s+float(k)*3.7+seed,i=floor(c);
  float hgt=(.35+.65*h1(i+seed*7.+float(k)*31.)),w=.40-.10*h1(i+4.),d=abs(fract(c)-.5)/w;float cone=max(0.,1.-d);
  cone*=1.-.17*abs(fract(cone*7.)-.5)*2.;m=max(m,hgt*cone/s*3.2);}return m;}
/* Engraved height map to metal, silk or glass. */
vec3 envGold(vec3 n,vec3 lo,vec3 mid,vec3 hi){float e=.5+.5*n.y,band=ss(.0,1.,.5+.5*sin(n.x*5.+n.y*7.+1.2));vec3 c=ramp(lo,mid,hi,mix(e,band,.55));
  float sp=pow(max(dot(n,normalize(vec3(-.35,.65,.7))),0.),38.);return c+hi*sp*1.1;}
`;

const S = {};

/* ---------- Scenery ---------- */
const ranges = (sky, sun, layers, extra = '') => `
vec3 scene(vec2 p,float t){vec3 col;${sky}
  ${sun}
  ${layers.map(([y, amp, freq, seed, color, haze]) => `{float r=${y}+${amp}*(ridge(vec2(p.x*${freq}+${seed},${seed}))-.42);float m=ss(.0018,-.0018,p.y-r);
    vec3 c=mix(${haze},${color},1.-.85*ss(-.10,.24,${y}-p.y));c*=.93+.14*fbm(p*vec2(18.,30.)+${seed});col=mix(col,c,m);}`).join('\n  ')}
  ${extra}
  return col;}`;
S['scenery-01'] = { ink: 'light', code: ranges(
  'col=ramp(hex(0xffc48a),hex(0xe97a72),hex(0x3b3a78),p.y*1.05-.18);col+=hex(0xffb070)*.35*bump(p.y,.42,.12)*(.4+fbm(vec2(p.x*2.,p.y*14.)));',
  'vec2 s=p-vec2(1.06,.60);float d=length(s);col+=hex(0xffd9a0)*(.55*exp(-d*5.)+.35*exp(-d*14.));col=mix(col,hex(0xfff1d2),ss(.0785,.0765,d));',
  [['.52', '.36', '1.5', '3.1', 'hex(0x9a5a86)', 'hex(0xe38c86)'], ['.40', '.34', '1.9', '8.4', 'hex(0x63447f)', 'hex(0xb56a86)'], ['.28', '.30', '2.4', '1.7', 'hex(0x3b3166)', 'hex(0x7d5080)'], ['.15', '.24', '3.1', '5.9', 'hex(0x1c1b44)', 'hex(0x453a6b)']],
  'float tr=.045+firs(p.x,15.,2.)*.55;col=mix(col,hex(0x0c0d29),ss(.002,-.002,p.y-tr));') };
S['scenery-02'] = { ink: 'light', code: ranges(
  'col=ramp(hex(0x2f5f8f),hex(0x173463),hex(0x070f2c),p.y*1.1-.2);col+=stars(p,.1,t)*vec3(.9,.95,1.)*ss(.42,.8,p.y);',
  'vec2 s=p-vec2(1.12,.74);float d=length(s);float moon=ss(.088,.0865,d);col+=hex(0xbcd6ff)*(.34*exp(-d*6.)+.2*exp(-d*16.));vec3 mc=hex(0xf3f1e6)*(.86+.2*fb3(s*26.+3.));mc*=.78+.32*ss(-.1,.09,s.x*.6+s.y);col=mix(col,mc,moon);',
  [['.54', '.40', '1.4', '12.2', 'hex(0x3a5f92)', 'hex(0x5d86b4)'], ['.43', '.32', '1.8', '4.6', 'hex(0x27477a)', 'hex(0x47709f)']],
  `float w=.33;if(p.y<w){float dy=w-p.y;vec2 q=vec2(p.x+(vn(vec2(p.x*9.,dy*160.))-.5)*.05*dy*4.,w+dy*1.12);vec3 r=ramp(hex(0x2f5f8f),hex(0x173463),hex(0x070f2c),q.y*1.1-.2);
    float rr=.43+.32*(ridge(vec2(q.x*1.8+4.6,4.6))-.42);r=mix(r,hex(0x223f6e),ss(.004,-.004,q.y-rr));
    float gl=bump(p.x,1.12,.05+dy*.22)*ss(.52,.86,vn(vec2(p.x*30.,dy*230.)));col=r*.82+hex(0xe8efff)*gl*.75;col*=1.-.3*ss(0.,.33,dy);}
  float tr=.02+.05*bump(p.x,1.6,.34)+.045*bump(p.x,0.,.3)+firs(p.x,17.,7.)*.62*(.35+bump(p.x,1.6,.4)+bump(p.x,0.,.34));col=mix(col,hex(0x050b1f),ss(.002,-.002,p.y-tr));`) };
S['scenery-03'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0xffd29a),hex(0xf08a5d),hex(0x5b3a78),(p.y-.42)*1.75);vec2 s=p-vec2(1.02,.585);float d=length(s);
  col+=hex(0xffc27a)*(.6*exp(-d*4.5)+.4*exp(-d*13.));col=mix(col,hex(0xfff3d6),ss(.098,.0965,d));
  float cl=fbm(vec2(p.x*1.6+3.,p.y*8.));col=mix(col,hex(0xffb98f),.55*ss(.52,.8,cl)*ss(.5,.72,p.y));
  float w=.46;if(p.y<w){float dy=w-p.y,z=1./(dy+.012);float wv=fbm(vec2(p.x*z*.55,z*1.4))*.6+vn(vec2(p.x*z*2.2,z*5.))*.4;
    vec3 sea=mix(hex(0xe98a63),hex(0x2a2659),ss(0.,.30,dy));sea+=(wv-.5)*.18*mix(hex(0xffc27a),hex(0x6f5aa6),ss(0.,.4,dy));
    float path=bump(p.x,1.02,.055+dy*.42);sea+=hex(0xffdfa6)*path*ss(.46,.72,wv)*(1.25-dy*1.6);col=sea;}
  float hd=.46+.12*ss(1.15,1.62,p.x)*(.6+.7*ridge(vec2(p.x*4.,2.)));col=mix(col,hex(0x3a2550),ss(.002,-.002,p.y-hd)*step(.459,p.y)*step(1.15,p.x));
  return col;}` };
S['scenery-04'] = { ink: 'dark', code: ranges(
  'col=ramp(hex(0xf6f3ee),hex(0xd9e6ef),hex(0x9cc0dc),p.y*1.05-.12);col=mix(col,vec3(1.),.6*ss(.5,.78,fbm(vec2(p.x*1.7+7.,p.y*4.5)))*ss(.45,.75,p.y));',
  'vec2 s=p-vec2(1.1,.7);float d=length(s);col+=vec3(1.,.96,.86)*.32*exp(-d*6.);',
  [['.56', '.46', '1.5', '7.7', 'hex(0xa9c3d6)', 'hex(0xdfeaf1)'], ['.42', '.36', '2.0', '2.2', 'hex(0x86a7c0)', 'hex(0xcfdfe9)'], ['.27', '.26', '2.7', '9.3', 'hex(0x6a8fab)', 'hex(0xbfd3e0)']],
  'float g=.10+.05*sin(p.x*2.6+.8);float tr=g+firs(p.x,13.,4.)*.75*(.25+ss(.75,1.3,p.x));col=mix(col,hex(0x3f6076),ss(.002,-.002,p.y-tr));col=mix(col,hex(0xfafcfd),ss(.004,-.004,p.y-g-.01*vn(vec2(p.x*22.,1.))));') };
S['scenery-05'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0xffcf8e),hex(0xf3a05a),hex(0x4d7fa5),(p.y-.5)*2.1);vec2 s=p-vec2(1.2,.70);col+=hex(0xffe2ae)*(.5*exp(-length(s)*6.));col=mix(col,hex(0xfff5dc),ss(.056,.0545,length(s)));
  for(int k=0;k<6;k++){float f=float(k),y=.60-.115*f+.10*sin(p.x*(1.5+.35*f)+f*2.1)+.03*sin(p.x*(4.1-.3*f)+f*5.);float m=ss(.0015,-.0015,p.y-y),q=y-p.y;
    vec3 lit=mix(hex(0xf0b069),hex(0xa84d2a),f/5.),sh=mix(hex(0xb9704f),hex(0x44192a),f/5.);float sl=cos(p.x*(1.5+.35*f)+f*2.1);
    float rip=.5+.5*sin((q*150.+sin(p.x*13.+f)*1.6+vn(p*9.)*4.)*(1.2-.1*f));vec3 c=mix(sh,lit,ss(-.7,.7,sl+q*2.2));c*=.94+.08*rip*ss(0.,.05,q);c+=hex(0xffd9a0)*.32*exp(-q*70.);col=mix(col,c,m);}
  return col;}` };
S['scenery-06'] = { ink: 'light', code: ranges(
  'col=ramp(hex(0xdfe9dd),hex(0x8fb8a8),hex(0x3d7472),p.y*1.0-.12);',
  'vec2 s=p-vec2(1.08,.76);col+=hex(0xfff3cf)*.42*exp(-length(s)*4.6);',
  [['.60', '.30', '1.7', '2.9', 'hex(0x5f9488)', 'hex(0xc4d9cc)'], ['.45', '.26', '2.1', '6.1', 'hex(0x3b7469)', 'hex(0xa3c4b4)']],
  `for(int k=0;k<4;k++){float f=float(k),b=.40-.125*f+.03*sin(p.x*3.+f*2.);float tr=b+firs(p.x+f*.31,8.5-1.1*f,f*3.+1.)*.62;vec3 c=mix(hex(0x2f6358),hex(0x0b2624),f/3.);
    float q=b+.07-p.y;c=mix(c,hex(0xb4d0c1),(.55-.14*f)*ss(.0,.22,q));c*=.86+.2*fb3(vec2(p.x*46.,p.y*20.)+f*7.);col=mix(col,c,ss(.002,-.002,p.y-tr));}`) };

/* ---------- Nature & Space ---------- */
const nebula = (a, b, c, seed) => `
vec3 scene(vec2 p,float t){vec2 q=p*1.5+${seed};vec2 o=orb(t,.12);vec2 w=vec2(fbm(q+o),fbm(q+vec2(5.2,1.3)-o));float n=fbm(q+2.2*w),m=fbm(q*1.3+1.7*w+4.);
  float foc=.20+1.05*bump(length((p-vec2(1.12,.55))*vec2(1.,.9)),0.,.60);foc*=mix(.34,1.,ss(.30,.95,p.x));vec3 col=hex(0x04050f);col+=${a}*pow(n,2.4)*2.6*foc;col+=${b}*pow(m,3.2)*4.2*foc;col+=${c}*pow(max(0.,n*m*2.6-.28),2.)*2.4*foc;
  col*=.55+.75*ss(.28,.7,fbm(q*2.4-w));col+=stars(p,.13,t)*mix(vec3(1.),vec3(.8,.9,1.),h1(floor(p.x*30.)))*1.15;
  for(int k=0;k<5;k++){vec2 s=vec2(.55+.98*h1(float(k)*3.+${seed}),.12+.8*h1(float(k)*7.+${seed}));vec2 d=p-s;float r=length(d);col+=vec3(.9,.95,1.)*(.0009/(r*r+.0004))*(.16+.1*sin(TAU*(t+h1(float(k)))));}
  return col;}`;
S['nature-01'] = { ink: 'light', code: nebula('hex(0x4a2ea8)', 'hex(0xf0508e)', 'hex(0xffd2a0)', '3.7') };
S['nature-02'] = { ink: 'light', code: nebula('hex(0x0f6f8f)', 'hex(0x3ff0c0)', 'hex(0xf6f3c8)', '9.2') };
S['nature-03'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){vec3 col=hex(0x05060f)+hex(0x1a2350)*.35*fbm(p*2.+3.);col+=stars(p,.12,t);vec2 c=vec2(1.10,.56);vec2 s=p-c;float R=.265,d=length(s);
  vec3 L=normalize(vec3(-.62,.5,.5));vec2 rs=rot(.36)*s;float e=length(rs*vec2(1.,3.6));float ringm=ss(.335,.345,e)*ss(.545,.535,e);float bands=.45+.55*vn(vec2(e*95.,2.))*(.55+.45*sin(e*230.));bands*=1.-.85*bump(e,.452,.008);
  vec3 rc=mix(hex(0xc9a27c),hex(0xf3dcb8),vn(vec2(e*40.,1.)))*bands;float shadow=1.-.86*ss(R*1.02,R*.9,length(s-dot(s,normalize(-L.xy))*normalize(-L.xy)))*step(0.,dot(s,-L.xy));
  if(rs.y>0.)col=mix(col,rc*shadow,ringm*.86);
  if(d<R){vec3 n=vec3(s/R,sqrt(max(0.,1.-d*d/R/R)));vec2 q=rot(.36)*n.xy;float lat=q.y+.03*fbm(vec2(q.x*3.+t*0.,q.y*9.));vec3 b=ramp(hex(0xb8693f),hex(0xe9b27e),hex(0xf7e2c0),.5+.5*sin(lat*17.+2.*fbm(vec2(q.x*2.4,lat*13.))));
    float dif=max(0.,dot(n,L));b*=.03+1.15*dif;float rsh=length(rot(.36)*(s+vec2(.05,-.07))*vec2(1.,3.6));b*=1.-.42*ss(.33,.36,rsh)*ss(.55,.5,rsh)*step(0.,-rs.y+.06);b+=hex(0xffc58a)*.32*pow(1.-n.z,3.)*dif;col=mix(col,b,ss(R,R-.0025,d));}
  if(rs.y<=0.)col=mix(col,rc,ringm*.92);
  vec2 m=p-vec2(.70,.79);float md=length(m);if(md<.036){vec3 n=vec3(m/.036,sqrt(max(0.,1.-md*md/.0013)));col=mix(col,hex(0xc8cbd6)*(.05+max(0.,dot(n,L)))*(.8+.35*fbm(m*60.)),ss(.036,.0345,md));}
  return col;}` };
const aurora = `
vec3 aur(vec2 p,float t){vec3 c=vec3(0.);for(int k=0;k<3;k++){float f=float(k);float x=p.x*1.5+f*1.9;vec2 o=orb(t+f*.33,.22);float base=.52+.07*f+.10*sin(x*1.7+f*2.+o.x*2.4)+.05*sin(x*4.3+o.y*3.);
  float y=p.y-base;float ray=.35+.65*fb3(vec2(x*13.+3.*sin(x*2.+o.y*3.)+o.x*2.,f*3.+o.y));float cur=ss(-.012,.018,y)*exp(-max(0.,y)*(6.2-1.1*f))*ray;
  c+=cur*mix(hex(0x35f0a0),mix(hex(0x33b8e8),hex(0xb04cf0),ss(.12,.42,y)),ss(.02,.26,y))*(1.05-.25*f);}return c;}`;
S['nature-04'] = { ink: 'light', code: `${aurora}
vec3 sky(vec2 p,float t){vec3 c=ramp(hex(0x12385a),hex(0x0a1a3a),hex(0x04081c),(p.y-.3)*1.3);c+=stars(p,.11,t)*.9;return c+aur(p,t)*.95;}
vec3 scene(vec2 p,float t){float w=.30;vec3 col=sky(p,t);float r=.36+.26*(ridge(vec2(p.x*1.7+21.,3.))-.42);col=mix(col,hex(0x0b1c34)+aur(vec2(p.x,.62),t)*.03,ss(.002,-.002,p.y-r));
  if(p.y<w){float dy=w-p.y;vec2 q=vec2(p.x+(vn(vec2(p.x*7.,dy*110.))-.5)*.10*(dy+.03),w+dy*1.25);vec3 c=sky(q,t)*.66;float rr=.36+.26*(ridge(vec2(q.x*1.7+21.,3.))-.42);c=mix(c,hex(0x08152a),ss(.006,-.006,q.y-rr));col=c;}
  float g=.03+.06*bump(p.x,1.6,.5)+.02*bump(p.x,.0,.4)+firs(p.x,16.,5.)*.6*(.15+bump(p.x,1.55,.42)+.6*bump(p.x,0.,.25));col=mix(col,hex(0x030811),ss(.002,-.002,p.y-g));return col;}` };
S['nature-05'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0x031d3a),hex(0x07598a),hex(0x4cc9d6),p.y*1.06-.05);vec2 s=p-vec2(1.05,1.12);float a=atan(s.x,-s.y);vec2 o=orb(t,.35);
  float ray=pow(fb3(vec2(a*7.+o.x,2.+o.y)),2.2)*2.6*exp(-length(s)*1.25);col+=hex(0x9af0ea)*ray*.75;float ca=pow(1.-abs(2.*fb3(vec2(p.x*7.,p.y*19.)+o)-1.),7.)*ss(.62,1.,p.y);col+=hex(0xd8fff5)*ca*.55;
  for(int k=0;k<34;k++){float f=float(k),r=.004+.021*pow(h1(f+3.),3.);float cy=fract(h1(f*5.)+t*floor(1.+h1(f)*1.6))*1.2-.1;vec2 c=vec2(.62+.92*h1(f*3.+1.)+.012*sin(TAU*(t*2.+h1(f))),cy);vec2 d=p-c;float l=length(d);
    float rim=ss(r*.62,r,l)*ss(r*1.06,r*.97,l);col+=vec3(.75,.97,1.)*(rim*.5+.8*ss(r*.3,0.,length(d-vec2(-.35,.4)*r)));}
  for(int k=0;k<3;k++){float f=float(k),b=.02+.055*(2.-f)*bump(p.x,1.3,.6)+.10*(ridge(vec2(p.x*(3.+f)+f*4.,f))-.35);col=mix(col,mix(hex(0x07426a),hex(0x02101f),f/2.),ss(.004,-.004,p.y-b+.05*f));}
  return col;}` };
S['nature-06'] = { ink: 'light', code: `
float leaf(vec2 p){float x=clamp(p.x,0.,1.);float w=.205*pow(sin(3.14159*pow(x,.72)),.86)*(1.-.18*x);return max(abs(p.y)-w,max(-p.x,p.x-1.));}
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0x02110d),hex(0x06281e),hex(0x0f4a37),p.y*.7+p.x*.3);col+=hex(0x6fd6a4)*.20*bump(length(p-vec2(1.05,.95)),0.,.5);
  for(int k=0;k<22;k++){float f=float(k),z=f/21.;float right=step(.5,h1(f*2.3));vec2 b=vec2(1.66+.06*h1(f*3.),-.10+1.2*h1(f*7.+1.));float an=2.62+1.25*(b.y-.5)*-1.+.9*(h1(f*11.)-.5)+.025*sin(TAU*(t+h1(f)));float sc=.46+.34*h1(f*13.);
    vec2 q=p-b;q=vec2(dot(q,vec2(cos(an),sin(an))),dot(q,vec2(-sin(an),cos(an))))/sc;q.y+=(h1(f*5.)-.5)*.7*q.x*q.x;float d=leaf(q)*sc;float m=ss(.0016,-.0016,d);
    vec3 base=ramp(hex(0x05382a),hex(0x157053),hex(0x63c795),z*.75+.3*h1(f*17.)-.1);float side=ss(-.01,.01,q.y);vec3 c=base*(.70+.42*side);float v=abs(fract(q.x*8.5-abs(q.y)*5.5)-.5);c*=1.-.10*ss(.44,.5,v);c+=hex(0xd8ffe9)*.20*ss(.0075,.002,abs(q.y));c*=.72+.42*ss(0.,.9,q.x);
    col=mix(col,col*.38,ss(.05,-.03,d+.012)*.8);col=mix(col,c,m);}
  return col;}` };

/* ---------- Dark ---------- */
const silk = (lo, mid, hi, spec, seed, k = '1.') => `
float ht(vec2 p,float t){vec2 o=orb(t,.12);vec2 q=rot(-.52)*p+${seed};float w=sm(q*vec2(.9,1.25)+o);float f=q.y*7.2*${k}+w*6.4+.9*sin(q.x*1.7+w*3.);return .62*(.5+.5*sin(f))+.38*pow(.5+.5*sin(f*1.9+q.x*1.1),2.);}
vec3 scene(vec2 p,float t){vec2 e=vec2(.003,0.);float h=ht(p,t);vec3 n=normalize(vec3(ht(p-e.xy,t)-ht(p+e.xy,t),ht(p-e.yx,t)-ht(p+e.yx,t),.052));float d=.5+.5*dot(n,normalize(vec3(-.45,.7,.55)));
  vec3 c=ramp(${lo},${mid},${hi},pow(d,1.25)*1.02);c*=.45+.6*h;c+=${spec}*pow(max(0.,dot(n,normalize(vec3(-.2,.5,.85)))),30.)*.42*h;return c*mix(.60,1.08,ss(.25,1.2,p.x));}`;
S['dark-01'] = { ink: 'light', code: silk('hex(0x050507)', 'hex(0x1c1d24)', 'hex(0x5a5d6b)', 'hex(0xc6cad8)', '2.3') };
S['dark-02'] = { ink: 'light', code: silk('hex(0x120206)', 'hex(0x4d0915)', 'hex(0xb3263a)', 'hex(0xff9aa0)', '7.9') };
S['dark-03'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){vec3 col=mix(hex(0x07090d),hex(0x10161d),p.y);vec2 o=orb(t,.08);float n=.72*sm(p*1.9+2.+o)+.34*bump(length(p-vec2(1.15,.52)),0.,.46)+.10*vn(p*6.+3.);float v=n*22.;float w=fwidth(v),f=abs(fract(v+.5)-.5);float line=1.-ss(w*.5,w*1.6,f);float g=abs(fract(v*.2+.5)-.5)*5.;float major=1.-ss(w*1.,w*2.4,g);
  vec3 lc=ramp(hex(0x155a50),hex(0x2fae8f),hex(0xc9ffe9),ss(.35,1.05,n));float vis=mix(.18,1.,ss(.25,1.05,p.x));col+=lc*(line*.42+major*.55)*vis;col+=hex(0x2bd6a6)*.10*ss(.6,1.05,n);return col;}` };
S['dark-04'] = { ink: 'light', code: `
vec2 hx(vec2 p,out vec2 id){vec2 s=vec2(1.,1.7320508);vec4 c=floor(vec4(p,p-vec2(.5,1.))/s.xyxy)+.5;vec4 h=vec4(p-c.xy*s,p-(c.zw+.5)*s);if(dot(h.xy,h.xy)<dot(h.zw,h.zw)){id=c.xy;return h.xy;}id=c.zw+.5;return h.zw;}
float hd(vec2 p){p=abs(p);return max(dot(p,vec2(.5,.8660254)),p.x);}
vec3 scene(vec2 p,float t){vec2 id;vec2 q=rot(.14)*p*8.6;vec2 g=hx(q,id);float d=hd(g),r=h2(id+3.);float lift=r;vec3 col=mix(hex(0x0b0d12),hex(0x1f232d),lift);float edge=ss(.5,.40,d);
  vec2 n=g/max(d,.01);float bev=ss(.40,.47,d);col+=bev*edge*0.;col*=1.+.9*bev*dot(normalize(n+1e-4),normalize(vec2(-.5,.8)));col*=ss(.497,.468,d);
  float lit=step(.9,h2(id+9.))*(.55+.45*sin(TAU*(t+r*3.)));vec3 gl=mix(hex(0xff7a2f),hex(0xffc15a),r);col+=gl*lit*(.65*ss(.47,.2,d)+.25)*ss(.45,1.1,p.x)*ss(.5,.46,d);
  col+=hex(0x9fb2d8)*.05*bump(length(p-vec2(.95,1.)),0.,.6);return col*(.72+.4*ss(.2,1.3,p.x));}` };
S['dark-05'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){float c=fbm(p*vec2(1.5,2.6)+4.),c2=fbm(p*vec2(2.7,4.2)+c*1.6+9.);vec3 col=ramp(hex(0x0a0c18),hex(0x232a48),hex(0x5b6591),c2*1.25-.18+.12*p.y);col*=.5+.8*c;
  float x=1.10,g=0.,y=p.y;float px=x+.16*(fb3(vec2(y*3.4,1.))-.5)+.055*(fb3(vec2(y*14.,5.))-.5)+.016*(vn(vec2(y*70.,2.))-.5);float d=abs(p.x-px);float on=ss(.14,.2,y);g+=on*(.0021/(d+.0012));
  for(int k=0;k<5;k++){float f=float(k),y0=.86-.14*f,dir=mod(f,2.)<1.?1.:-1.;float xx=x+.16*(fb3(vec2(y0*3.4,1.))-.5)+.055*(fb3(vec2(y0*14.,5.))-.5);float q=y0-y;float bx=xx+dir*q*(.55+.4*h1(f+3.))+.06*(fb3(vec2(y*9.,f*7.))-.5)*ss(0.,.1,q)+.014*(vn(vec2(y*60.,f))-.5);
    float len=.16+.16*h1(f+9.);g+=ss(-.004,.006,q)*ss(len,len*.25,q)*(.0009/(abs(p.x-bx)+.0013));}
  col+=hex(0xc9d3ff)*min(g,2.4);col+=hex(0x7a8cff)*.55*exp(-d*7.)*ss(.0,.3,y)*(.45+c);
  float gr=.17+.09*(ridge(vec2(p.x*2.6,6.))-.4);col=mix(col,hex(0x05060d),ss(.003,-.003,p.y-gr));return col;}` };

/* ---------- Minimal ---------- */
S['minimal-01'] = { ink: 'dark', code: `
vec3 scene(vec2 p,float t){vec3 col=mix(hex(0xf4ece1),hex(0xefe1d2),p.x*.6);vec2 c=vec2(1.16,.56);
  for(int k=0;k<5;k++){float f=float(k),r=.62-.115*f;float d=length(p-c)-r;vec3 b=k==0?hex(0xf0d3bd):k==1?hex(0xeab69a):k==2?hex(0xe09376):k==3?hex(0xcf6d56):hex(0xb84d40);col*=1.-.24*exp(-max(0.,length(p-c-vec2(.008,-.014))-r)*34.)*step(0.,d);col=mix(col,b*(.97+.05*p.y),ss(.0012,-.0012,d));}
  return col*(.985+.03*h2(p*900.));}` };
S['minimal-02'] = { ink: 'dark', code: `
vec3 scene(vec2 p,float t){vec3 col=hex(0xeef2f6);for(int k=0;k<7;k++){float f=float(k),x=.62+.15*f+.10*sin(p.y*2.4+f*.55)+.03*sin(p.y*5.+f);float d=p.x-x;vec3 b=mix(hex(0xdfe9f3),hex(0x5b86c9),pow(f/6.,1.15));b=mix(b,b*1.08,ss(0.,.14,d));col*=1.-.30*exp(-max(0.,-d)*26.)*step(d,0.);col=mix(col,b,ss(-.0012,.0012,d));}return col*(.988+.024*h2(p*900.));}` };
S['minimal-03'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){vec2 o=orb(t,.18);vec2 q=p+.22*vec2(sin(p.y*2.6+o.x*2.),cos(p.x*2.1+o.y*2.));float a=ss(.0,1.,q.x*.62+q.y*.25-.05),b=ss(.2,1.05,q.y+.2*sin(q.x*2.3));vec3 c=mix(mix(hex(0x1b1f5e),hex(0xd4497e),a),mix(hex(0x3b2aa0),hex(0xff9f6b),a),b);c+=hex(0xffe0c0)*.22*bump(length(q-vec2(1.3,.8)),0.,.34);return c*(.985+.03*h2(p*900.));}` };
S['minimal-04'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){vec3 bg=ramp(hex(0x0b332f),hex(0x0f4a43),hex(0x176358),p.y*.7+.3*p.x),col=bg;for(int k=0;k<30;k++){float f=float(k),y=.93-.033*f;float e=bump(p.x,1.10+.05*sin(f*.5),.26);float ly=y+e*(.05+.20*vn(vec2(p.x*7.,f*.55))*(.6+.4*sin(f*.7))+.06*vn(vec2(p.x*17.,f*.9)));
    col=mix(col,bg*(.90+.1*ss(.0,.2,ly-p.y)),ss(.0012,-.0012,p.y-ly));float l=1.-ss(.0009,.0026,abs(p.y-ly));col=mix(col,ramp(hex(0x8a7a48),hex(0xe6d3a0),hex(0xfff6dc),e),l*mix(.16,.95,ss(.45,.95,p.x)));}return col;}` };
S['minimal-05'] = { ink: 'dark', code: `
float sp(vec3 p){float d=p.y;d=min(d,length(p-vec3(1.05,.42,0.))-.42);d=min(d,length(p-vec3(.42,.17,.62))-.17);d=min(d,length(p-vec3(1.72,.22,.50))-.22);vec3 q=p-vec3(1.55,.6,-.75);d=min(d,length(vec2(length(q.xy)-.52,q.z))-.085);return d;}
vec3 scene(vec2 p,float t){vec2 u=(p-vec2(A*.5,.5))*vec2(1.,1.);vec3 ro=vec3(.55,.95,4.2),rd=normalize(vec3(u.x*.98-.02,u.y*.98-.13,-1.9));float s=0.;for(int i=0;i<110;i++){float d=sp(ro+rd*s);if(d<.0004||s>14.)break;s+=d;}
  vec3 bg=mix(hex(0xf3ddd0),hex(0xf7ebe2),p.y);if(s>14.)return bg;vec3 q=ro+rd*s;vec2 e=vec2(.0008,0.);vec3 n=normalize(vec3(sp(q+e.xyy)-sp(q-e.xyy),sp(q+e.yxy)-sp(q-e.yxy),sp(q+e.yyx)-sp(q-e.yyx)));
  vec3 L=normalize(vec3(-.55,.9,.55));float sh=1.,k=.02;for(int i=0;i<60;i++){float d=sp(q+n*.002+L*k);sh=min(sh,7.*d/k);k+=clamp(d,.012,.16);if(sh<.001||k>4.)break;}sh=clamp(sh,0.,1.);sh=sh*sh*(3.-2.*sh);
  float ao=1.;for(int i=1;i<6;i++){float h=.05*float(i);ao-=(h-sp(q+n*h))*.9/exp2(float(i));}ao=clamp(ao,0.,1.);
  vec3 al=q.y<.001?hex(0xf3ddd0):length(q-vec3(1.05,.42,0.))<.43?hex(0xe8836a):length(q-vec3(.42,.17,.62))<.18?hex(0xf4c27c):length(q-vec3(1.72,.22,.5))<.23?hex(0x6fa7b8):hex(0x33566e);
  vec3 c=al*(vec3(1.02,.96,.9)*max(0.,dot(n,L))*sh*.78+vec3(.62,.60,.64)*ao*(.62+.38*n.y)+al*.1*ao);float fog=ss(3.4,9.5,s);if(q.y<.001)c=mix(c,bg,fog);return c;}` };

/* ---------- Gaming ---------- */
const grid = (top, mid, low, line, sunA, sunB) => `
vec3 scene(vec2 p,float t){float hz=.40;vec3 col=ramp(${low},${mid},${top},(p.y-hz)*1.75);col+=stars(p,.08,t)*ss(.55,.9,p.y);vec2 s=p-vec2(1.08,.60);float d=length(s);col+=${sunA}*.42*exp(-max(0.,d-.2)*7.);
  float cut=step(.0,s.y+.02)+step(.5,fract((s.y+.02)*22.+0.)-(-s.y)*1.1);float sun=ss(.216,.2145,d)*clamp(cut,0.,1.);col=mix(col,mix(${sunA},${sunB},ss(-.2,.2,s.y)),sun);
  float mt=hz+.17*(ridge(vec2(p.x*2.1+3.,2.))-.30)*(.35+.9*abs(p.x-1.0));float mm=ss(.002,-.002,p.y-mt);col=mix(col,mix(${low}*.12,${top}*.7,ss(hz,mt,p.y)*.4),mm);col+=${line}*.5*exp(-abs(p.y-mt)*260.)*step(hz,p.y);
  if(p.y<hz){float dy=hz-p.y,z=.17/(dy+.003);float gx=(p.x-1.02)*z*3.1,gz=z*2.2+t*4.;vec2 f=abs(fract(vec2(gx,gz))-.5);vec2 w=vec2(3.1*z/uRes.y*1.3+.004,2.2*.17/pow(dy+.003,2.)/uRes.y*1.3+.004);
    vec2 l=ss(0.,1.,(f-(.5-w*1.4))/w);vec2 gw=pow(f*2.,vec2(16.));float fade=exp(-z*.23);vec3 b=mix(${low}*.10,${top}*.25,dy*2.);col=b+${line}*(max(l.x,l.y)*1.05+.22*max(gw.x,gw.y))*fade;col+=${sunA}*.34*exp(-dy*15.)*bump(p.x,1.08,.42);}
  col+=${line}*.65*exp(-abs(p.y-hz)*190.);return col;}`;
S['gaming-01'] = { ink: 'light', code: grid('hex(0x120a3a)', 'hex(0x5a1c86)', 'hex(0xff4f9a)', 'hex(0x38e8ff)', 'hex(0xff5a8e)', 'hex(0xffd45e)') };
S['gaming-02'] = { ink: 'light', code: grid('hex(0x03131f)', 'hex(0x07485a)', 'hex(0x1fd6a8)', 'hex(0x7dff9a)', 'hex(0x1fe0c0)', 'hex(0xe8ff9a)') };
S['gaming-03'] = { ink: 'light', code: `
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0xff6fa8),hex(0x5b2a8c),hex(0x0c0f35),p.y*1.1-.1);col+=stars(p,.07,t)*ss(.6,.95,p.y);vec2 s=p-vec2(1.2,.72);col=mix(col+hex(0xffd6f0)*.3*exp(-length(s)*6.),hex(0xffeef8),ss(.085,.0835,length(s)));
  for(int k=0;k<4;k++){float f=float(k),sc=7.+3.5*(3.-f);float i=floor(p.x*sc+f*3.3),x=fract(p.x*sc+f*3.3);float hh=(.60-.13*f)*(.38+.62*h1(i+f*17.))*(.45+.6*ss(.2,1.2,p.x))+.02;float gap=ss(0.,.02*sc*.12,x)*ss(1.,1.-.02*sc*.12,x);
    float ant=step(.72,h1(i*3.+f))*step(abs(x-.5),.012*sc*.10+.008)*step(p.y,hh+.055);float m=max(step(p.y,hh)*gap,ant);vec3 b=mix(hex(0x6d3a95),hex(0x080a22),f/3.);b=mix(b,b*1.5+hex(0xff6fa8)*.06,ss(hh-.3,hh,p.y)*(1.-f/4.));
    vec2 wg=vec2(x*floor(4.+2.*h1(i)),p.y*sc*floor(4.+1.*f)*.8),wi=floor(wg),wf=fract(wg);float on=step(.62,h2(wi+i*7.+f*31.));float win=step(.26,wf.x)*step(wf.x,.74)*step(.28,wf.y)*step(wf.y,.70)*on*step(p.y,hh-.02);
    vec3 wc=h2(wi+i)>.72?hex(0x4ff0ff):h2(wi+i+2.)>.5?hex(0xffc46b):hex(0xff7ab8);col=mix(col,b,m);col+=wc*win*m*(.10+.30*f)*(.75+.25*sin(TAU*(t+h2(wi))));}
  col*=1.-.35*ss(.25,0.,p.y);return col;}` };
S['gaming-04'] = { ink: 'light', code: `
vec3 scene(vec2 pp,float t){float px=108.;vec2 p=(floor(pp*px)+.5)/px;vec3 col=ramp(hex(0xffc36b),hex(0xf26d7a),hex(0x3a2f7a),floor((p.y-.3)*11.)/11.*1.6);vec2 s=p-vec2(1.06,.60);col=mix(col,hex(0xfff0b8),step(length(s),.13));
  for(int k=0;k<4;k++){float f=float(k);vec2 c=vec2(.35+.42*f+.1*h1(f),.80-.07*h1(f*3.));vec2 q=(p-c)*vec2(1.,2.2);if(max(abs(q.x)-.07-.03*h1(f),abs(q.y)-.012)<0.||max(abs(q.x-.01)-.04,abs(q.y-.035)-.022)<0.)col=mix(col,vec3(1.),.75);}
  float m1=.42+.02*floor(12.*vn(vec2(p.x*3.4,1.)))-.08,m2=.30+.02*floor(11.*vn(vec2(p.x*4.6,5.)))-.05;col=mix(col,hex(0x8a4a8a),step(p.y,m1));col=mix(col,hex(0x51347a),step(p.y,m2));
  float g=.155;if(p.y<g){float r=h2(floor(p*px/4.));col=p.y>g-.022?hex(0x57c26a):mix(hex(0x7a4632),hex(0x5e3327),step(.5,r));if(p.y>g-.034&&p.y<=g-.022)col=hex(0x3b9a55);}
  for(int k=0;k<6;k++){float f=float(k);float x=.70+.165*f,b=g;float hh=.05+.05*h1(f+2.);vec2 q=p-vec2(x,b);if(abs(q.x)<.011&&q.y>0.&&q.y<hh)col=hex(0x5e3327);vec2 l=abs(q-vec2(0.,hh+.035));if(max(l.x-.045,l.y-.028)<0.||max(l.x-.028,l.y-.046)<0.)col=q.y>hh+.04?hex(0x7fdc7a):hex(0x3fa35c);}
  for(int k=0;k<5;k++){float f=float(k);vec2 c=floor(vec2(.80+.13*f,.37+.05*sin(f*.785+TAU*t))*px);vec2 q=abs(floor(pp*px)-c);if(q.x<=2.&&q.y<=3.&&!(q.x==2.&&q.y==3.))col=q.x<=0.&&q.y<=1.?hex(0xe8902a):q.x==2.||q.y==3.?hex(0xffb93f):hex(0xffe98a);}
  return col;}` };

/* ---------- Premium ---------- */
const facets = (lo, mid, hi, glow, seed) => `
vec3 scene(vec2 p,float t){vec2 q=p*3.1+${seed};vec3 col=vec3(0.);float md=9.,sd=9.;vec2 id=vec2(0.),id2=vec2(0.);vec2 g=floor(q);for(int j=-2;j<=2;j++)for(int i=-2;i<=2;i++){vec2 c=g+vec2(i,j);vec2 o=c+.5+.46*(h22(c)*2.-1.);float d=length(q-o);if(d<md){sd=md;id2=id;md=d;id=c;}else if(d<sd){sd=d;id2=c;}}
  vec2 a=id+.5+.46*(h22(id)*2.-1.),b=id2+.5+.46*(h22(id2)*2.-1.);float e=dot(q-(a+b)*.5,normalize(a-b));vec2 r=q-a;float ang=atan(r.y,r.x);float k=floor((ang/TAU+.5)*6.+h2(id)*6.);float s1=h2(id+k*3.1),s2=h2(id*1.7+k);
  vec3 n=normalize(vec3((s1-.5)*1.7,(s2-.5)*1.7,.9));float li=pow(max(0.,dot(n,normalize(vec3(-.4,.75,.62)))),1.8)*.95+.05;float tw=.5+.5*sin(TAU*(t+s1));vec3 c=ramp(${lo},${mid},${hi},li*1.05+.12*(s2-.5));c+=${glow}*pow(max(0.,dot(n,normalize(vec3(.35,.45,.8)))),18.)*(.55+.45*tw);
  float inner=ss(.0,.5,md);c*=1.12-.38*inner;c+=${glow}*.16*exp(-e*90.);c*=.93+.12*vn(q*9.);c=mix(${mid}*.34,c,mix(.30,1.,ss(.30,1.05,p.x+.10*p.y)));return c*mix(.72,1.10,ss(.15,1.15,p.x));}`;
S['premium-01'] = { ink: 'light', premium: true, code: `
float fl(vec2 p,float t,float s){vec2 o=vec2(0.,0.);float n=fbm(vec2(p.x*3.2+s,p.y*1.9-t*2.+s))*.5+fbm(vec2(p.x*3.2+s,p.y*1.9-(t-1.)*2.+s))*.0;return n;}
vec3 scene(vec2 p,float t){vec2 q=p-vec2(1.12,0.);float wob=(fb3(vec2(p.y*2.6-0.,p.x*2.)+orb(t,.5))-.5)*.34*ss(.0,.8,p.y);q.x+=wob;float n=fbm(vec2(q.x*4.6,p.y*2.6)+vec2(0.,-1.3)+orb(t,.55));float w=.46*(1.-.72*ss(0.,1.05,p.y));float body=1.-abs(q.x)/w;float f=body*1.15+(n-.5)*1.75-p.y*.62;
  float fine=ridge(vec2(q.x*5.,p.y*2.1)+orb(t,.4));f+=(fine-.45)*.55;vec3 col=mix(hex(0x090306),hex(0x1c0508),ss(0.,1.3,p.x));col+=hex(0x7a1206)*.55*exp(-abs(q.x)*2.6)*(1.-.5*p.y);
  col+=hex(0xb01c06)*ss(-.12,.30,f)*1.1;col+=hex(0xff6a10)*ss(.16,.62,f)*1.15;col+=hex(0xffc84a)*ss(.48,1.02,f)*1.05;col+=hex(0xfff2c8)*ss(.86,1.4,f)*.7;
  for(int k=0;k<36;k++){float i=float(k);float y=fract(h1(i*3.)+t*floor(1.+2.*h1(i)));vec2 c=vec2(.62+.95*h1(i*5.)+.05*sin(TAU*(t+h1(i))),y);float r=.0011+.0022*h1(i*7.);col+=hex(0xffa040)*exp(-dot(p-c,p-c)/(r*r))*1.6*(1.-y);}
  return col;}` };
S['premium-02'] = { ink: 'light', premium: true, code: `
float bolt(vec2 p,vec2 a,vec2 b,float s,float w){vec2 d=b-a;float L=length(d);d/=L;vec2 q=p-a;float u=dot(q,d)/L,v=dot(q,vec2(-d.y,d.x));float k=ss(-.02,.04,u)*ss(1.02,.94,u);float o=(fb3(vec2(u*5.*L+s,s))-.5)*.30*L*.55+(vn(vec2(u*34.*L+s,s*2.))-.5)*.052+(vn(vec2(u*96.*L,s))-.5)*.016;o*=ss(0.,.08,u)*ss(1.,.9,u)*.0+1.;return k*w/(abs(v-o)+w*.55);}
vec3 scene(vec2 p,float t){float c=fbm(p*vec2(1.7,2.3)+3.);vec3 col=ramp(hex(0x05030f),hex(0x1f1150),hex(0x5b35b8),c*1.2-.22+.18*ss(.5,1.4,p.x));float g=0.;g+=bolt(p,vec2(1.46,1.05),vec2(.80,-.05),2.,.0026);g+=bolt(p,vec2(1.18,.66),vec2(1.58,.18),7.,.0014);g+=bolt(p,vec2(1.03,.42),vec2(.62,.24),11.,.0011);g+=bolt(p,vec2(1.32,.84),vec2(.98,.93),15.,.0010);
  g*=.86+.14*sin(TAU*t*3.);col+=hex(0xffd84a)*min(g,1.3)*.95+hex(0xfff8dc)*ss(.7,1.7,g);float hl=bolt(p,vec2(1.46,1.05),vec2(.80,-.05),2.,.05);col+=hex(0x9a62ff)*hl*.34;
  for(int k=0;k<26;k++){float i=float(k);vec2 s=vec2(.7+.86*h1(i*3.+2.),h1(i*7.+1.));vec2 d=rot(h1(i)*6.)*(p-s);col+=hex(0xffe07a)*.7*ss(.0016,.0002,abs(d.y))*ss(.012+.012*h1(i*2.),0.,abs(d.x))*(.5+.5*sin(TAU*(t+h1(i))));}
  return col;}` };
S['premium-03'] = { ink: 'light', premium: true, code: `
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0x061a3e),hex(0x0d3a78),hex(0x2c74b8),p.y*.9+.1);vec2 mo=p-vec2(1.24,.77);col=mix(col+hex(0xbfe0ff)*.35*exp(-length(mo)*5.5),hex(0xf5f2e4),ss(.082,.0805,length(mo)));
  for(int k=0;k<6;k++){float f=float(k),b=.60-.105*f;float x=p.x*(2.2+.2*f)+f*1.7+.12*sin(TAU*t+f);float cx=fract(x/1.55)*1.55-.78;float crest=b+.085*sin(x*4.05)+.05*sin(x*2.1+f)+.10*bump(p.x,1.12,.42)*(1.-f*.12);float d=crest-p.y;float m=ss(-.0015,.0015,d);
    vec3 deep=mix(hex(0x2f86c4),hex(0x06214f),f/5.),li=mix(hex(0x9fdcf0),hex(0x2f7ab8),f/5.);float st=d*30.-1.4*sin(x*4.05+.6)-.6*vn(vec2(x*3.,d*9.));float band=ss(.34,.40,fract(st))*ss(.98,.92,fract(st));vec3 c=mix(deep,li,band*(.75-.62*ss(0.,.3,d)));
    float fo=.012+.018*vn(vec2(x*7.,f*3.))+.010*vn(vec2(x*26.,f));c=mix(c,hex(0xf4fbff),ss(fo+.002,fo-.002,d));col=mix(col,c,m);
    for(int j=0;j<5;j++){float jj=float(j)+f*5.;vec2 s=vec2(.62+.94*h1(jj*3.1),0.);float sx=s.x*(2.2+.2*f)+f*1.7+.12*sin(TAU*t+f);s.y=b+.085*sin(sx*4.05)+.05*sin(sx*2.1+f)+.10*bump(s.x,1.12,.42)*(1.-f*.12)+.012+.045*h1(jj*5.);float r=.0022+.0055*h1(jj*7.);col=mix(col,hex(0xf4fbff),ss(r,r-.0015,length(p-s))*(.9));}}
  return col;}` };
S['premium-04'] = { ink: 'light', premium: true, code: `
float blade(vec2 p,vec2 a,vec2 d,float L,float w,out float u,out float v){vec2 q=p-a;u=dot(q,d);v=dot(q,vec2(-d.y,d.x))-.10*(u/L)*(u/L)*L;float ww=w*ss(L,L-.09,u);return max(abs(v)-ww,max(-u,u-L));}
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0x16060c),hex(0x3b0b17),hex(0x7a1526),p.y*.7+.25*p.x);vec2 mo=p-vec2(1.12,.55);float md=length(mo);col+=hex(0xff5a4a)*.34*exp(-max(0.,md-.30)*7.);col=mix(col,mix(hex(0xd63a34),hex(0xf46a50),ss(-.3,.3,mo.y))*(.93+.12*fb3(mo*9.)),ss(.302,.3,md));
  float cl=fbm(vec2(p.x*2.2+2.,p.y*7.));col=mix(col,hex(0x2a0a14),.72*ss(.5,.72,cl)*bump(p.y,.38,.16));
  for(int k=0;k<2;k++){vec2 a=k==0?vec2(.62,.06):vec2(1.60,.04);vec2 d=normalize(k==0?vec2(.86,.80):vec2(-.86,.86));float u,v;float s=blade(p,a,d,1.12,.0135,u,v);float us,vs;float sh=blade(p-vec2(.010,-.016),a,d,1.12,.0135,us,vs);col*=1.-.5*ss(.014,-.004,sh);float gr=u;float isB=step(.24,gr);
    vec3 st=mix(hex(0x8d94a3),hex(0xf5f7fb),ss(-.010,.012,v));float ham=.0025*sin(gr*88.)+.0012*sin(gr*211.);st=mix(st,hex(0xffffff),ss(.0012,-.0012,v+.004+ham)*.7);st*=.82+.3*vn(vec2(gr*5.,k==0?1.:4.));
    float wr=abs(fract(gr*30.+v*22.)-.5),wr2=abs(fract(gr*30.-v*22.)-.5);vec3 hd=mix(hex(0x14141c),hex(0x3b3f52),ss(.18,.30,min(wr,wr2)));vec3 c=mix(hd,st,isB);float w2=isB>.5?0.:.004;col=mix(col,c,ss(.0012,-.0012,s-w2));
    float gd=max(abs(gr-.243)-.0105,abs(v)-.040);col=mix(col,mix(hex(0xa8762a),hex(0xffe3a0),ss(-.03,.03,v)),ss(.0015,-.0015,gd));}
  for(int k=0;k<30;k++){float i=float(k);float yy=fract(h1(i*3.)-t*1.);vec2 c=vec2(.55+1.05*h1(i*5.)+.05*sin(TAU*(t+h1(i))),yy);vec2 q=rot(h1(i)*6.+TAU*t)*(p-c);float r=.009+.010*h1(i*9.);float d=length(q*vec2(1.,2.1))-r;col=mix(col,mix(hex(0xff9aa8),hex(0xffd9dc),h1(i*2.)),ss(.0015,-.0015,d)*.92);}
  return col;}` };
S['premium-05'] = { ink: 'dark', premium: true, code: silk('hex(0xa8741f)', 'hex(0xe3b45a)', 'hex(0xfff0c8)', 'hex(0xffffff)', '5.1', '.8').replace('c*=.45+.6*h', 'c*=.86+.2*h').replace('mix(.60,1.08,ss(.25,1.2,p.x))', '1.04') };
S['premium-06'] = { ink: 'light', premium: true, code: facets('hex(0x01140e)', 'hex(0x047a4c)', 'hex(0x7df5c0)', 'hex(0xe8fff4)', '4.4') };
S['premium-07'] = { ink: 'light', premium: true, code: facets('hex(0x020825)', 'hex(0x1238b8)', 'hex(0x8fb8ff)', 'hex(0xf2f6ff)', '8.1') };
S['premium-08'] = { ink: 'light', premium: true, code: `
vec3 scene(vec2 p,float t){vec2 q=rot(.5)*p*1.25+vec2(3.1,1.4);vec2 w=vec2(fbm(q*1.5),fbm(q*1.5+9.))-.5;vec2 z=q+w*1.05;vec3 col=mix(hex(0x07080b),hex(0x262a33),pow(fbm(z*1.7),1.5)*1.3);col+=hex(0x9aa3b5)*.16*pow(1.-abs(2.*fbm(z*1.25+3.)-1.),16.);
  float v=0.;for(int k=0;k<3;k++){float f=float(k);float n=sm(z*(.95+.75*f)+f*7.3+1.7)-.5+.05*(fb3(q*9.+f)-.5);float d=abs(n)/(.95+.75*f);float th=.0018+.0095*pow(vn(q*3.1+f*5.),2.6)*(1.-.28*f);v=max(v,ss(th*1.35,th*.55,d)*(1.-.25*f)*ss(.22,.5,vn(q*1.3+f*11.+2.)));}
  v*=mix(.06,1.,ss(.42,.95,p.x));float sh=.5+.5*sin(p.x*21.+p.y*27.+w.x*30.);vec3 g=ramp(hex(0x8c5a16),hex(0xe6b455),hex(0xfff4cf),sh);col=mix(col,g,v);return col*(.88+.2*ss(.2,1.2,p.x));}` };
S['premium-09'] = { ink: 'dark', premium: true, code: `
vec3 scene(vec2 p,float t){vec2 q=p*1.3+1.4;vec2 o=orb(t,.14);float a=fb3(q+o),b=fb3(q*1.4+2.*a+3.-o);float h=a*1.1+b*.9;vec2 e=vec2(.002,0.);float hx=fb3(q+e.xy+o)*1.1+fb3((q+e.xy)*1.4+2.*a+3.-o)*.9,hy=fb3(q+e.yx+o)*1.1+fb3((q+e.yx)*1.4+2.*a+3.-o)*.9;vec3 n=normalize(vec3((h-hx)/e.x,(h-hy)/e.x,2.1));
  float ph=h*5.+n.x*1.3+n.y*.9;vec3 ir=.5+.5*cos(TAU*(ph*.22+vec3(0.,.33,.67)));vec3 c=mix(hex(0xeae8ee),ir,.30);c=mix(c,vec3(1.),.22);float d=.5+.5*dot(n,normalize(vec3(-.4,.7,.6)));c*=.66+.48*d;c+=vec3(1.)*.32*pow(max(0.,dot(n,normalize(vec3(-.15,.45,.88)))),26.);return c;}` };
S['premium-10'] = { ink: 'light', premium: true, code: `
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0x0f1c46),hex(0x0a1230),hex(0x050818),p.y);col+=stars(p,.10,t)*.9;vec2 c=vec2(1.10,.56);vec2 s=p-c;float d=length(s),R=.30;col+=hex(0xbcd0ff)*.30*exp(-max(0.,d-R)*7.);
  if(d<R){vec3 n=vec3(s/R,sqrt(max(0.,1.-d*d/R/R)));vec2 q=n.xy/(1.+.6*n.z)*2.4;float m=fbm(q*1.5+4.);float cr=0.;for(int k=0;k<16;k++){float f=float(k);vec2 o=vec2(h1(f*3.),h1(f*7.))*1.7-.85;float r=.03+.13*pow(h1(f*11.),2.5);float e=length(n.xy-o);vec2 dv=n.xy-o;cr+=ss(r,r*.55,e)*(dot(dv/r,vec2(.5,-.6))*.55-.10)+.16*bump(e,r,r*.16)*dot(dv/max(e,.01),vec2(-.5,.6));}
    vec3 b=mix(hex(0xf6f1e2),hex(0xb9b8c0),ss(.42,.68,m));b*=1.+cr*.8;b*=.5+.62*max(0.,dot(n,normalize(vec3(-.35,.5,.85))));col=mix(col,b*1.02,ss(R,R-.0022,d));}
  for(int k=0;k<3;k++){float f=float(k);float y=.36-.115*f+.02*sin(p.x*3.+f*2.);vec2 o=orb(t+f*.33,.10);float n=fbm(vec2(p.x*(1.9+.5*f)+f*5.+o.x,p.y*5.2+o.y));float m=ss(y+.10,y-.06,p.y+(n-.5)*.24);vec3 b=mix(hex(0x5a76b8),hex(0x101a3e),f/2.);b*=.72+.75*n;b+=hex(0xdfe8ff)*.18*ss(.10,.0,abs(p.y+(n-.5)*.24-y-.02))*bump(p.x,1.1,.5);col=mix(col,b,m*.94);}
  return col;}` };

/* ---------- Characters: soft studio backdrops. MOVO's own 3D companions are placed on top by characters.cjs ---------- */
const studio = (a, b, kind) => `
vec3 scene(vec2 p,float t){vec2 c=vec2(1.095,.50);float d=length((p-c)*vec2(1.,1.05));vec3 A0=hex(${a}),B0=hex(${b});vec3 col=mix(A0,B0,ss(.05,1.05,d));col=mix(col,B0*.80,.55*ss(.55,-.05,p.x));
  ${['float r=.43;float ring=ss(.003,-.003,abs(length(p-c)-r)-.0045)+.6*ss(.003,-.003,abs(length(p-c)-r-.075)-.0025);col=mix(col,vec3(1.),.34*ring);col=mix(col,vec3(1.),.10*ss(.002,-.002,length(p-c)-r));',
    'for(int k=0;k<3;k++){float f=float(k);float q=length(p-vec2(1.095,-.10))-(.96-.17*f);col=mix(col,vec3(1.),(.085+.02*f)*ss(.002,-.002,q));}',
    'float g=0.;vec2 q=rot(.35)*p*11.;vec2 f=fract(q)-.5;float r=.05+.17*ss(.95,.25,length(p-c));g=ss(r+.02,r-.02,length(f));col=mix(col,vec3(1.),.20*g*ss(.35,1.0,p.x));'][kind]}
  float fl=ss(.115,.0,length((p-vec2(1.095,.055))*vec2(.30,1.)));col*=1.-.30*fl;return col;}`;
S['characters-01'] = { ink: 'light', sign: 'aries', code: studio('0xffb59a', '0xf0644f', 0) };
S['characters-02'] = { ink: 'light', sign: 'taurus', code: studio('0xbfe0b0', '0x4f9b63', 1) };
S['characters-03'] = { ink: 'dark', sign: 'gemini', code: studio('0xffe19a', '0xf2a93b', 2) };
S['characters-04'] = { ink: 'light', sign: 'cancer', code: studio('0xb9d4f5', '0x4d7fc4', 1) };
S['characters-05'] = { ink: 'light', sign: 'leo', code: studio('0xffd08a', '0xe8842c', 0) };
S['characters-06'] = { ink: 'dark', sign: 'virgo', code: studio('0xd7e8c8', '0x86b27a', 2) };
S['characters-07'] = { ink: 'light', sign: 'libra', code: studio('0xf6c9de', '0xd873a4', 1) };
S['characters-08'] = { ink: 'light', sign: 'scorpio', code: studio('0x8b6bd0', '0x2a174f', 0) };
S['characters-09'] = { ink: 'light', sign: 'sagittarius', code: studio('0xa9b4ff', '0x4b46c0', 2) };
S['characters-10'] = { ink: 'light', sign: 'capricorn', code: studio('0xa8d9d2', '0x2f7f80', 1) };
S['characters-11'] = { ink: 'light', sign: 'aquarius', code: studio('0xa5e4f7', '0x2b8fc9', 2) };
S['characters-12'] = { ink: 'light', sign: 'pisces', code: studio('0xc7bdf7', '0x6d5fd0', 0) };

/* ---------- Live loops (each also has a still) ---------- */
S['live-01'] = { ...S['nature-04'], live: true };
S['live-02'] = { ink: 'light', live: true, code: S['gaming-01'].code };
S['live-03'] = { ink: 'light', live: true, code: S['nature-05'].code };
S['live-04'] = { ink: 'light', live: true, code: silk('hex(0x120a38)', 'hex(0x5b2fc0)', 'hex(0xff8fbe)', 'hex(0xffe3f0)', '3.6', '.8') };
S['live-05'] = { ink: 'light', live: true, code: `
vec3 scene(vec2 p,float t){vec3 col=ramp(hex(0x4a6f9c),hex(0x27426f),hex(0x101d3e),p.y*1.05-.05);vec2 s=p-vec2(1.14,.74);col+=hex(0xe8efff)*(.30*exp(-length(s)*5.5));col=mix(col,hex(0xf6f3e8),ss(.07,.0685,length(s)));
  for(int k=0;k<4;k++){float f=float(k),b=.42-.12*f+.03*sin(p.x*2.7+f*2.);float tr=b+.045+firs(p.x+f*.37,9.-1.3*f,f*3.+2.)*.62*(.6+.5*ss(.3,1.1,p.x));vec3 c=mix(hex(0x5a7ca6),hex(0x0b1630),f/3.);float q=tr-p.y;c=mix(c,hex(0xe4edf8),(.34+.14*f)*ss(.030,.0,q)*ss(.3,.6,vn(vec2(p.x*34.,f*3.))));c=mix(c,hex(0xb8cce4),(.5-.13*f)*ss(.0,.24,b+.07-p.y));col=mix(col,c,ss(.002,-.002,p.y-tr));}
  float g=.07+.03*sin(p.x*2.2+1.);col=mix(col,mix(hex(0xc3d3e8),hex(0xeef4fb),ss(0.,g,p.y)),ss(.004,-.004,p.y-g));
  for(int k=0;k<90;k++){float i=float(k),z=h1(i*13.);float y=1.06-fract(h1(i*3.)+t*floor(1.+z*1.99))*1.12;vec2 c=vec2(A*h1(i*5.)+.022*sin(TAU*(t+h1(i)))*(1.+z),y);float r=.0022+.0052*z*z;col=mix(col,vec3(1.),ss(r*1.5,r*.35,length(p-c))*(.45+.5*z));}
  return col;}` };
S['live-06'] = { ink: 'light', live: true, code: S['premium-01'].code };

module.exports = { COMMON, SCENES: S };
