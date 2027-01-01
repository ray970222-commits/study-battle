/**
 * BattleStageBG - 七大戰場動態背景引擎 v10
 * 場地：'volcano'（火山）、'stadium'（雷雨競技場）、'cosmic'（宇宙遺跡）、'forest'（水晶森林）、'canal'（水都廣場）、'snow'（極光冰湖）、'desert'（沙漠神殿）
 *
 * 用法：
 *   const bg = new BattleStageBG(stageEl);            // 圖片預設從這個檔案旁邊的 assets 資料夾讀
 *   const bg = new BattleStageBG(stageEl, { assets: '/別的位置/assets/' });
 *   bg.setArena('volcano');
 *   bg.setCameraFocus(-0.6, 0.1);   // x, y 範圍 -1 ~ 1
 *   bg.destroy();
 *
 *   bg.burst();        // 立刻大爆發：火山噴發／落雷／法陣衝擊波／水晶共鳴加強風／水面巨浪，可以配合大招或命中
 *   角色要跟著鏡頭移動，腳才不會滑：
 *   .monster { transform: translate(var(--bg-floor-x, 0px), var(--bg-floor-y, 0px)); }
 */
const HERE = import.meta.url;

/** 每個場地的名稱、burst() 是什麼、兩隻角色該站在哪裡（給 position: absolute 的角色用，數字都是相對戰場的比例） */
export const ARENAS = {
  volcano: { name: '火山', burst: '火山大噴發', side: '15%', bottom: '17%', width: '19%' },
  stadium: { name: '雷雨競技場', burst: '落雷', side: '15%', bottom: '17%', width: '19%' },
  cosmic: { name: '宇宙遺跡', burst: '法陣衝擊波', side: '15%', bottom: '17%', width: '19%' },
  forest: { name: '水晶森林', burst: '水晶共鳴', side: '15%', bottom: '17%', width: '19%' },
  canal: { name: '水都廣場', burst: '水面巨浪', side: '19%', bottom: '24.5%', width: '16.5%' },
  snow: { name: '極光冰湖', burst: '冰裂共鳴', side: '15%', bottom: '17%', width: '19%' },
  desert: { name: '沙漠神殿', burst: '沙暴', side: '15%', bottom: '17%', width: '19%' },
};

const TAU = Math.PI * 2;
const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

const FILES = {
  volcano: { sky: 'volcano-sky.jpg', ground: 'volcano-ground.webp', map: 'volcano-map.png', a: 'volcano-smoke.webp', b: 'volcano-fountain.jpg', c: 'volcano-path.png' },
  stadium: { sky: 'stadium-sky.jpg', ground: 'stadium-ground.webp', map: 'stadium-map.png', a: 'stadium-flash.jpg', b: 'stadium-bolts.jpg' },
  cosmic: { sky: 'cosmic-sky.jpg', ground: 'cosmic-ground.webp', map: 'cosmic-map.png' },
  forest: { sky: 'forest-sky.jpg', ground: 'forest-ground.webp', map: 'forest-map.png', c: 'forest-path.png', waves: 'sim-canal.json', fall: 'sim-fall.webp', motion: 'sim-motion.json', img: { leaf: 'forest-leaf.webp', splash: 'forest-splash.webp' } },
  canal: { sky: 'canal-sky.jpg', ground: 'canal-ground.webp', map: 'canal-map.png', a: 'canal-boats.webp', b: 'canal-poles.webp', waves: 'sim-canal.json', img: { gull: 'canal-gull.webp', splash: 'forest-splash.webp', fountain: 'sim-fountain.webp', spouts: 'sim-spouts.webp' } },
  snow: { sky: 'snow-sky.jpg', ground: 'snow-ground.webp', map: 'snow-map.png' },
  desert: { sky: 'desert-sky.jpg', ground: 'desert-ground.webp', a: 'desert-flags.webp', vol: { uFall: ['sim-fire.webp', 54, 72, 8, 6], uFlag: ['sim-flags.webp', 80, 56, 8, 9] } },      // vol：Blender 模擬的連續圖，每格寬、高、欄、列
};
const SLOTS = ['sky', 'ground', 'map', 'a', 'b', 'c'];
const FALLBACK = {
  volcano: 'linear-gradient(180deg, #3b130a 0%, #8c2d12 45%, #1c100d 100%)',
  stadium: 'linear-gradient(180deg, #0d1629 0%, #24334a 52%, #3a3128 100%)',
  cosmic: 'linear-gradient(180deg, #0b061d 0%, #2a124c 50%, #120d26 100%)',
  forest: 'linear-gradient(180deg, #1d3a2c 0%, #2f6f6c 48%, #4b4d33 100%)',
  canal: 'linear-gradient(180deg, #3d95d6 0%, #a9d3e6 42%, #2a94a8 60%, #cfc3a8 100%)',
  snow: 'linear-gradient(180deg, #10264a 0%, #2f7d78 38%, #a9c4d6 62%, #5a93a8 100%)',
  desert: 'linear-gradient(180deg, #5a5fa0 0%, #f0a35a 46%, #d9a860 66%, #a87850 100%)',
};
const OVERSCAN = 1.045;        // 畫面放大一點，鏡頭移動時才不會露邊
const PAN = [0.017, 0.011];    // 地面最大位移（佔畫面比例）
const CRATER = [0.6165, 0.238]; // 火山口在原圖的位置
const FOUNTAIN_POWER = [0.2, 0.45, 0.78, 1, 0.82, 0.45, 0.22, 0.18]; // 8 格岩漿噴泉各自的亮度
const FOUNTAIN_TIME = 2.6;
const FLOW = 2.6;                // 岩漿河的流量，越大流得越快（v4 是 9）
const FALL_SPEED = 0.36;         // 瀑布和前景裂縫的速度（v4 是 1）
const POOL = [0.5, 0.3];         // 流體模擬涵蓋的範圍：從畫面高度 50% 開始，高 30%

// 水面的透視：hz 水平線、h 鏡頭高度（公尺）、F 焦距，v0 v1 是模擬涵蓋的畫面範圍，c 是水波速度（公尺／秒）
const WATER = {
  forest: { hz: 0.42, h: 2.2, F: 1.2, v0: 0.54, v1: 0.69, rows: 64, c: 0.9, wake: 0.22, wind: 0.5, far: 0.1 },
  canal: { hz: 0.44, h: 7.8, F: 1.2, v0: 0.455, v1: 1, rows: 150, c: 1.5, wake: 1, wind: 1, far: 0.9 },
};
// 瀑布落點：u, v, 半寬, 強度
const FEET = [[0.275, 0.538, 0.0165, 0.85], [0.341, 0.633, 0.0175, 1], [0.757, 0.523, 0.011, 0.75], [0.706, 0.634, 0.022, 1.05]];
// 三艘貢多拉：中心 u、船底 v、寬度，後面是吃水線在船圖（640×400）上的兩端 x1 y1 x2 y2 和中間往外凸多少。
// 真的貢多拉長約 11 公尺、船底兩頭翹起來，只有六成左右的長度碰到水，中間吃水約 15 公分
const BOATS = [[0.2245, 0.571, 0.067, 105, 385, 465, 330, 6], [0.787, 0.577, 0.083, 175, 345.5, 535, 384, 6], [0.4295, 0.4975, 0.050, 128, 378, 512, 377, 4]];
// 船的物理：載人後 500 公斤，水線長 6.6 公尺、最寬 1.15 公尺；切成 7 段各自算浮力
const HULL = { mass: 500, length: 6.6, beam: 1.15, draft: 0.14, rho: 1000, g: 9.81, xi: 0.32, roll: 5.2, rollXi: 0.12 };

// 海鷗的飛行力學。質量、翼面積、展弦比是銀鷗的常見數值，阻力係數讓最佳滑翔比落在 12:1 左右；wind 是往右吹的風
const GULL = { m: 0.95, S: 0.20, AR: 9.5, cd0: 0.045, k: 1.1, clMax: 1.4, rho: 1.225, power: 20, g: 9.81, wind: 4.5, beat: 3, cell: 216, metre: 1.03 };

const VERT = `#version 300 es
in vec2 p; out vec2 q;
void main(){ q = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`;

const COMMON = `#version 300 es
precision highp float;
in vec2 q; out vec4 frag;
uniform sampler2D uSky, uGround, uMap, uA, uB, uC;
uniform float uT, uPulse, uBurst; uniform vec2 uCam, uFit;
uniform sampler2D uFluid, uPlates, uStream;
uniform vec4 uBolt[3]; uniform vec4 uBoltI[3]; uniform vec3 uFlash; uniform vec4 uBoat[3], uTrim[3], uLine[3]; uniform sampler2D uWakes, uWinds;   // 這一刻的水面：斜率 xy、高度（船浪、風浪）
precision highp sampler3D; uniform sampler3D uFall;   // Blender 模擬：瀑布（第三軸是時間）
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ns(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*ns(p); p=p*2.03+17.; a*=.5; } return s; }
float lum(vec3 c){ return dot(c,vec3(.3,.59,.11)); }
vec3 screen(vec3 a, vec3 b){ return 1.-(1.-a)*(1.-clamp(b,0.,1.)); }
// 兩個相位輪流推進再交疊，讓靜態的畫無限往同一方向流動
vec4 flow(sampler2D s, vec2 uv, vec2 v, float T){
  float a=fract(uT/T), b=fract(uT/T+.5), w=abs(a*2.-1.);
  return mix(texture(s,uv-v*(a-.5)*T), texture(s,uv-v*(b-.5)*T), w);
}
vec2 view(){ return (q-.5)*uFit+.5; }
`;

// 水面：把每一條波（方向、波長、振幅）加起來。每條波用自己的真實速度連續前進，畫面更新多快就有多順
const WAVE_FRAG = `#version 300 es
precision highp float; in vec2 q; layout(location=0) out vec4 a; layout(location=1) out vec4 b; uniform vec4 uW[64]; uniform vec3 uSize;
void main(){
  vec3 A=vec3(0.), B=vec3(0.); vec2 m=vec2(q.x,1.-q.y);
  for(int i=0;i<64;i++){ vec4 w=uW[i]; if(w.z==0.) continue; float t=6.2831853*dot(w.xy,m)+w.w, s=sin(t); vec3 r=vec3(-w.z*s*6.2831853*w.xy,w.z*cos(t)); if(float(i)<uSize.z) A+=r/vec3(uSize.xx,1.); else B+=r/vec3(uSize.yy,1.); }
  a=vec4(A+.5,1.); b=vec4(B+.5,1.);
}`;

// 漂在河面上的硬殼：每塊是不規則多邊形，位置和轉動由 LavaSim 算
const PLATE_VERT = `#version 300 es
layout(location=0) in vec4 a; layout(location=1) in vec4 b; out vec2 p; flat out vec4 k;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; p=c*1.45; k=b;
  vec2 r=mat2(cos(a.z),sin(a.z),-sin(a.z),cos(a.z))*p*a.w;
  vec2 u=vec2(a.x+r.x*.5625,(a.y+r.y*.36-${POOL[0]})/${POOL[1]}); gl_Position=vec4(u*2.-1.,0.,1.); }`;
const PLATE_FRAG = `#version 300 es
precision highp float; in vec2 p; flat in vec4 k; out vec4 o;
float h(float n){ return fract(sin(n*91.7+k.x*47.3)*4375.85); }
void main(){
  float d=-9.; for(int i=0;i<7;i++){ float f=float(i), t=(f+.75*h(f))*.8976; d=max(d,dot(p,vec2(cos(t),sin(t)))-(.58+.40*h(f+20.))); }
  d+=.05*sin(p.x*9.+k.x*30.)*sin(p.y*8.+k.x*17.);
  float s=-d-(1.-k.y)*.95;                            // 變熱時從邊緣往內融掉
  float t1=h(3.)*6.28, crack=abs(dot(p,vec2(cos(t1),sin(t1)))+.13*sin(p.x*6.+k.x*9.)-.1);
  float on=step(0.,s); o=vec4(clamp(.5+s*(s>0.?.9:1.5),0.,1.), on*(.30+.45*h(8.)+.30*smoothstep(.15,.5,s)-.35*step(.45,h(12.))*step(dot(p,vec2(sin(t1),cos(t1))),0.)), on*smoothstep(.06,.0,crack)*step(.55,h(5.)), 1.);
}`;


// 水：Blender 海洋模擬的波浪（大小兩層，小的那層依物理跑得比較快）加上即時算的漣漪，合成水面斜率，再用斜率去折射畫好的水
const waterGLSL = (w) => { const f = (x) => Number(x).toFixed(5); return `
vec2 ground(vec2 g){ float D=max(g.y-${f(w.hz)},.012); return vec2((g.x-.5)*1.7778*${f(w.h)}/D,${f(w.h * w.F)}/D); }      // 畫面上的點 → 水面上的公尺
vec4 wave(sampler2D s, vec2 P, float size, float D){ return textureGrad(s,P/size,vec2(${f(1.7778 * w.h / 1920)}/D,0.)/size,vec2(0.,${f(w.h * w.F / 1080 * 2.6)}/(D*D))/size)-.5; }      // 遠處小於約 5 個像素的碎浪平均掉，不然只會閃
float level(vec2 g){ float D=max(g.y-${f(w.hz)},.012); vec2 P=ground(g); return wave(uWakes,P,30.,D).z*${f(w.wake)}+wave(uWinds,P,12.,D).z*${f(w.wind)}; }
vec2 slope(vec2 g){
  float D=max(g.y-${f(w.hz)},.012); g.y+=level(g)*D/${f(w.h)}; D=max(g.y-${f(w.hz)},.012);                                   // 浪頭高、浪谷低，看到的位置要跟著修正
  vec2 P=ground(g); float puff=.72+.56*ns(P*vec2(.11,.07)-vec2(uT*.16,0.));                                                 // 一陣一陣的風
  vec2 S=wave(uWakes,P,30.,D).xy*${f(w.wake)}+wave(uWinds,P,12.,D).xy*${f(w.wind)}*puff; S*=1.+${f(w.far)}*smoothstep(.34,.10,D);
  if(g.y>${f(w.v0)}) S+=(texture(uFluid,vec2(g.x,(g.y-${f(w.v0)})/${f(w.v1 - w.v0)})).xy-.50196)*.85;
  return S;
}
vec3 water(vec2 g, vec2 S, vec3 sky, float still){
  float D=max(g.y-${f(w.hz)},.012); vec2 o=S*vec2(.030,.060)*(.30+1.8*D); o*=smoothstep(.80,.98,min(texture(uMap,g+o).r,texture(uMap,g+o*1.8).r));      // 折射不要取到岸上的石頭
  vec4 T=texture(uGround,g+o); vec3 c=mix(texture(uGround,g).rgb,T.rgb,smoothstep(.6,1.,T.a)); float s=.35*S.x-S.y;
  // 朝鏡頭的浪面看得到水裡的顏色，比較深；背面斜斜看過去，反射天空，成為沿著浪頭的細亮線（菲涅耳反射）
  c*=1.-.24*smoothstep(.02,.20,-s);
  float e=.012+fwidth(s)*.6; c=mix(c,sky,.26*still*smoothstep(.072-e,.072+e,s)+.36*still*smoothstep(.150-e,.150+e,s));   // 分兩階，像賽璐璐上色
  return c;
}`; };

const FRAG = {
  volcano: `${COMMON}
// 6 格濃煙：前一格繼續往上滾並膨脹，同時淡入下一格
vec4 cell(float i, vec2 p){ if(p.x<.004||p.x>.996||p.y<.002||p.y>.998) return vec4(0.); return texture(uA, vec2((mod(i,6.)+p.x)/6., p.y)); }
vec4 smoke(vec2 uv, vec2 base, float size, float lean, float wide, float ph, float speed){
  float h=(base.y-uv.y)/size; if(h<0.||h>1.) return vec4(0.);
  float x=(uv.x-base.x-lean*h*h*size)/(size*.2195*(1.+wide*h));
  x+=(fbm(vec2(h*5.-uT*.35+ph,ph))-.48)*.22*h;
  float f=uT*speed+ph, i=floor(f), k=fract(f), rise=.085;
  float s0=1.+rise*k, s1=1.+rise*(k-1.);
  vec4 a=cell(i, vec2(x/mix(1.,s0,.5)+.5, 1.-h/s0)), b=cell(i+1., vec2(x/mix(1.,s1,.5)+.5, 1.-h/s1));
  return mix(a,b,smoothstep(.25,.75,k))*smoothstep(1.,.72,h);
}
// 8 格岩漿噴泉，同樣用推進加淡入補間
vec3 fountain(vec2 m, float F, float fs){
  float i=floor(F), k=fract(F); vec2 p=vec2((m.x-${CRATER[0]})/(fs*.5625)+.5, 1.-(.274-m.y)/fs);
  if(p.x<.01||p.x>.99||p.y<0.||p.y>1.) return vec3(0.);
  vec3 a=texture(uB,vec2((i+p.x)/8.,clamp(p.y+.035*k,0.,.995))).rgb, b=texture(uB,vec2((mod(i+1.,8.)+p.x)/8.,clamp(p.y-.035*(1.-k),0.,.995))).rgb;
  return mix(a,b,smoothstep(.1,.9,k));
}
// 動畫式上色：溫度分成幾個色階，每階邊界清楚，階內只留一點漸層
// 河面的寬緩亮帶：沿著模擬出來的流向拉長
float band(vec2 p, vec2 v){ v*=.0045/max(length(v*vec2(1.,2.8)),.012); float n=0.; for(int j=0;j<9;j++) n+=ns((p+v*(float(j)-4.))*vec2(58.,100.)); return n/9.; }
float ribbon(vec2 p, vec2 v){
  const float T=4.2; float a=fract(uT/T), b=fract(uT/T+.5), w=abs(a*2.-1.);
  return clamp((mix(band(p-v*(a-.5)*T,v),band(p-v*(b-.5)*T+5.3,v),w)-.5)/sqrt(w*w+(1.-w)*(1.-w))*2.1+.5,0.,1.);
}
vec3 heat(float h){
  float w=.022+fwidth(h)*.7;
  vec3 c=mix(vec3(.17,.045,.035),vec3(.50,.060,.022),smoothstep(.17-w,.17+w,h));
  c=mix(c,vec3(.86,.185,.028),smoothstep(.33-w,.33+w,h));
  c=mix(c,vec3(1.,.40,.055),smoothstep(.50-w,.50+w,h));
  c=mix(c,vec3(1.,.66,.17),smoothstep(.68-w,.68+w,h));
  c=mix(c,vec3(1.,.90,.52),smoothstep(.86-w,.86+w,h));
  return c*(.90+.16*h);
}
vec3 blaze(vec3 col, vec3 f){ float l=max(f.r,max(f.g,f.b)); return mix(col,heat(.30+.40*f.r+.42*f.g),smoothstep(.10,.42,l)); }
// 順著流向拉長的亮紋：兩個相位輪流推進，永遠往下游跑
float streak(vec2 p, vec2 v){ v*=.0021/max(length(v),.12); float n=0.; for(int j=0;j<13;j++) n+=ns((p+v*(float(j)-6.))*vec2(200.,235.)); return n/13.; }
float current(vec2 p, vec2 v, float sp, float T){
  float a=fract(uT/T), b=fract(uT/T+.5), w=abs(a*2.-1.);
  float x=streak(p-v*sp*(a-.5)*T,v), y=streak(p-v*sp*(b-.5)*T+3.7,v);
  return clamp((mix(x,y,w)-.5)/sqrt(w*w+(1.-w)*(1.-w))*2.7+.5,0.,1.);
}
void main(){
  vec2 uv=view(), g=uv+uCam, s=uv+uCam*.30, m=uv+uCam*.45, e=g;   // e：噴發和山同一個深度，才不會和火山口錯開
  float hot=smoothstep(.34,.46,g.y)*smoothstep(.70,.56,g.y);
  g+=(vec2(ns(vec2(g.x*42.,g.y*60.+uT*2.6)),ns(vec2(g.x*46.+9.,g.y*52.+uT*2.2)))-.5)*.0022*hot;   // 熱浪
  vec3 col=flow(uSky,s,vec2(.0045,0.),16.).rgb;
  float P=uPulse;
  float d=length((e-vec2(${CRATER[0]},${CRATER[1]}))*vec2(1.78,1.));
  col+=vec3(1.,.34,.08)*exp(-d*7.5)*(.16+.42*P);
  // 遠處的煙柱
  vec4 k=smoke(m,vec2(.205,.45),.62,.42,1.1,2.3,.85)*(.20+.34*fbm(m*7.+vec2(0.,uT*.12))); col=col*(1.-k.a)+k.rgb*vec3(1.18,.90,.78);
  k=smoke(m,vec2(.392,.37),.24,.36,.9,4.1,.75)*(.14+.30*fbm(m*9.+vec2(0.,uT*.10)));       col=col*(1.-k.a)+k.rgb*vec3(1.25,.92,.78);
  k=smoke(m,vec2(.815,.40),.60,.30,1.0,1.2,.80)*(.28+.46*fbm(m*7.+vec2(3.,uT*.12)));       col=col*(1.-k.a)+k.rgb*vec3(1.05,.88,.84);
  // 火山口裡面：先填滿發亮的岩漿，濃煙和火再從洞裡往上冒
  float bx=(e.x-${CRATER[0]})/.036, bowl=smoothstep(1.15,.85,abs(bx))*smoothstep(.219,.232,e.y)*step(e.y,.30);
  float boil=fbm(vec2(e.x*70.,e.y*90.+uT*1.3));
  col=mix(col,mix(vec3(.80,.13,.02),vec3(1.,.72,.20),smoothstep(.30,.75,boil+.22*P-.25*abs(bx))),bowl);
  k=smoke(e,vec2(${CRATER[0]}-.006,.365),.88,.42,.95,0.,.95); k.rgb*=vec3(.84,.74,.71);
  k*=1.-.75*smoothstep(.215,.262,e.y);
  float ember=exp(-max(.262-e.y,0.)*13.)*(.35+.95*P);
  vec3 kc=k.rgb*(1.+.5*ember)+vec3(1.,.27,.05)*k.a*ember*.42*(.35+lum(k.rgb)*2.);
  col=col*(1.-k.a)+kc;
  // 洞口的火舌，像原圖那樣塞滿缺口
  float up=(.268-e.y)/(.085+.055*P);
  if(up>-.2&&up<1.3){
    float fl=fbm(vec2(e.x*46.,e.y*34.+uT*2.1)), wd=.031*(1.-.45*up)+.010*(fl-.5);
    float body=smoothstep(wd,wd*.35,abs(e.x-${CRATER[0]}+.006*sin(uT*1.9+up*4.)*up))*smoothstep(1.15,.1,up+(fl-.5)*1.5);
    vec3 fc=mix(vec3(.95,.20,.03),vec3(1.,.80,.26),smoothstep(.35,.95,body*(1.1-.55*up)+(fl-.5)*.5));
    col=mix(col,fc,clamp(body*1.15,0.,.95));
  }
  // 兩道錯開半拍的噴泉，火山口不會熄火；burst() 時再從第 1 格噴一道大的
  float F=uT/${FOUNTAIN_TIME.toFixed(1)};
  col=blaze(col, fountain(e,fract(F)*8.,.27));
  col=blaze(col, fountain(vec2(2.*${CRATER[0]}-e.x,e.y),fract(F+.5)*8.,.21));
  if(uBurst>.03){ float A=-log(uBurst)/1.7/1.5*8.; if(A<7.) col=blaze(col, fountain(e,A,.44)); }
  // 地面：岩漿沿著紋路流動
  vec4 G=texture(uGround,g); vec3 M=texture(uMap,g).rgb; vec3 D=texture(uC,g).rgb;
  vec3 gc=G.rgb; float run=D.r*.3;
  if(M.r>.02){
    vec3 L; float edge=smoothstep(.30,.62,M.r);
    if(g.y<.385){                                    // 山坡：一維熔岩流模擬算出每一段的厚度和溫度
      vec2 S=texture(uStream,vec2(run/.26+.035*(ns(vec2(D.g*40.,2.))-.5),.5)).rg;
      float rough=ns(vec2(D.g*90.,run*120.-uT*1.1));
      float wide=smoothstep(0.,.55,S.x); edge=smoothstep(.62-.50*wide,.86-.50*wide,M.r+.16*(rough-.5));
      L=heat(.02+.72*S.y*(.60+.40*M.r)+.34*(rough-.5)+.16*S.x);
      edge=max(edge,smoothstep(.062,.045,run)*step(.25,M.r));
      gc=mix(gc,vec3(.20,.075,.055)*(.5+1.1*lum(gc)),smoothstep(.12,.6,M.r)*.88);   // 沒有岩漿的地方是冷掉的舊河道
    } else {
      vec2 r=vec2(g.x,(g.y-${POOL[0]})/${POOL[1]}); vec4 S=texture(uFluid,r);
      vec2 vel=(S.xy-.5)*.5*vec2(.5625,.3); float near=mix(.45,1.,smoothstep(.52,.72,g.y));
      float c=ribbon(g/near,vel/near), vein=1.-abs(c*2.-1.);
      vec4 K=texture(uPlates,r); float lift=texture(uPlates,r-vec2(0.,.020*near)).r;
      float h=.20+.52*S.z+(c-.5)*.50+.16*smoothstep(.12,.48,K.r);
      vec3 pool=heat(h);
      float aa=clamp(fwidth(K.r)*.75,.02,.16), on=smoothstep(.5-aa,.5+aa,K.r), wall=smoothstep(.5-aa,.5+aa,lift)*(1.-on);
      pool=mix(pool,vec3(.27,.040,.022),wall);       // 硬殼的厚度
      vec3 rock=mix(vec3(.115,.055,.052),vec3(.33,.165,.130),K.g);
      rock=mix(rock,vec3(.62,.115,.025),smoothstep(.60,.52,K.r)*.75)+vec3(.45,.07,.01)*smoothstep(.80,.95,K.b)*(.5+.5*c);
      pool=mix(pool,rock,on);
      pool=mix(pool,vec3(.88,.36,.17),.34*smoothstep(.60,.51,g.y));      // 遠處的熱霾
      // 瀑布：時間 = 從頂端落到這裡花的時間，所以越往下拉得越長、跑得越快
      float slow=g.y>.8?.20:1., gr=.62*slow, v0=.075*slow, fall=(sqrt(v0*v0+2.*gr*run)-v0)/gr, tt=uT*${FALL_SPEED}*(g.y>.8?.5:1.)-fall, x=D.g*2.-1.;
      float a=ns(vec2(x*3.6+4.,tt*2.6)), b=ns(vec2(x*8.+.5*a,tt*4.6+9.)), d=ns(vec2(x*17.+a,tt*6.5+3.));
      float skin=ns(vec2(x*5.+20.,tt*3.4)); float f=.30+.42*a+.30*b+.18*(d-.5)-.10*x*x-.16*smoothstep(.0,.25,run);
      f=max(f+.08-.40*smoothstep(.72,.82,skin)*smoothstep(.02,.06,run),.19);           // 被帶下來的碎硬殼
      vec3 F=heat(f+.10*uBurst); F=mix(F,vec3(.88,.36,.17),.22*smoothstep(.52,.42,g.y));
      float foot=smoothstep(.80,.92,D.b+.16*(b-.5));                     // 落進河面的地方，邊界參差不齊
      F=mix(F,heat(.80+.35*(b-.4)),smoothstep(.62,.9,D.b)*.8);
      L=mix(F,pool,M.b>.4?max(foot,step(M.g,.45)):0.);
      if(M.g<.3) edge*=smoothstep(.519,.545,g.y+.012*(ns(vec2(g.x*40.,uT*.3))-.5));   // 遠端消失在熱霾裡
    }
    L*=1.+.05*P+.12*uBurst;
    gc=mix(gc,L*G.a,edge);
  }
  // 岩漿照亮旁邊的岩石，跟著流體的溫度變化
  if(g.y>.5&&g.y<.8) gc+=G.rgb*vec3(1.,.32,.08)*texture(uFluid,vec2(g.x,(g.y-${POOL[0]})/${POOL[1]})).a*(1.-smoothstep(.1,.5,M.r))*(.25+.30*P);
  // 火山口的火光照亮附近的山坡
  float dg=length((g-vec2(${CRATER[0]},.245))*vec2(1.78,1.));
  gc+=G.rgb*vec3(.95,.30,.08)*exp(-dg*13.)*(.10+.75*P);
  gc*=1.+vec3(.10,.03,.0)*P*smoothstep(.95,.35,g.y);
  col=col*(1.-G.a)+gc;
  // 貼地飄動的蒸氣
  float mist=smoothstep(.46,.86,fbm(vec2(g.x*3.2-uT*.035,g.y*5.+uT*.05))+.16*fbm(vec2(g.x*9.,g.y*11.+uT*.16)));
  float zone=max(smoothstep(.36,.50,g.y)*smoothstep(.70,.55,g.y), smoothstep(.76,.95,g.y)*smoothstep(.18,.42,abs(g.x-.5)));
  col=mix(col,vec3(.58,.40,.34),mist*zone*.30);
  frag=vec4(col,1.);
}`,

  stadium: `${COMMON}
void main(){
  vec2 uv=view(), g=uv+uCam, s=uv+uCam*.35;
  vec3 M=texture(uMap,g).rgb; float still=texture(uMap,s).r;
  vec3 col=flow(uSky,s,vec2(.0068,-.0008)*(1.-.93*still),13.).rgb;
  float cl=lum(col), roll=fbm(s*vec2(5.,8.)+vec2(-uT*.05,uT*.02)); col*=.88+.24*roll;
  vec3 amb=vec3(0.), refl=vec3(0.);
  for(int i=0;i<3;i++){
    float I=uBoltI[i].w; if(I<.003) continue;
    vec4 b=uBolt[i]; vec3 tint=uBoltI[i].rgb; float id=b.w; bool vert=id<4.;
    // 雲被從裡面照亮
    vec2 c=b.xy+vec2(0.,vert?.04:.0); float d=length((s-c)*vec2(1.5,2.2));
    col=screen(col, tint*I*exp(-d*3.4)*(.16+1.7*cl)*(.6+.8*roll));
    vec2 sz=vec2(b.z,b.z*(vert?1.:.8)); vec2 p=(s-b.xy)/sz+vec2(.5,vert?.12:.5);
    if(p.x>.01&&p.x<.99&&p.y>.01&&p.y<.99) col=screen(col, texture(uB,vec2((mod(id,4.)+p.x)/4.,(floor(id/4.)+p.y)/2.)).rgb*mix(tint,vec3(1.),smoothstep(.2,.75,I))*min(I*1.5,1.35));
    amb+=tint*I; float rx=(g.x-mix(.5,b.x,1.05))+.012*(ns(vec2(g.y*60.,uT*5.))-.5);
    refl+=tint*I*exp(-rx*rx*900.)*smoothstep(.70,.95,g.y);
  }
  // 使用者原圖裡的三道閃電
  vec3 z=vec3(smoothstep(.36,.30,s.x),smoothstep(.30,.36,s.x)*smoothstep(.70,.64,s.x),smoothstep(.64,.70,s.x));
  float fl=dot(z,uFlash);
  if(fl>.003){ col=screen(col,texture(uA,s).rgb*fl*1.9); amb+=vec3(.55,.62,1.)*dot(uFlash,vec3(.5)); }
  // 探照燈光束裡飄動的水氣
  col*=1.+still*.42*(fbm(vec2(s.x*7.-uT*.10,s.y*9.+uT*.22))-.5);
  vec4 G=texture(uGround,g); vec3 gc=G.rgb;
  gc*=1.+M.r*step(.24,g.y)*.30*(fbm(vec2(g.x*7.-uT*.10,g.y*9.+uT*.22))-.5);
  float wet=M.g;
  amb=mix(amb,vec3(lum(amb)),.35); gc+=G.rgb*(1.-.6*G.rgb)*amb*(.24+.22*smoothstep(.40,.95,g.y));
  gc=screen(gc,(refl*(.18+.8*wet)*.85+amb*wet*.06)*G.a);
  if(fl>.003) gc=screen(gc,texture(uA,g+vec2(.004*(ns(vec2(g.y*70.,uT*6.))-.5),0.)).rgb*step(.8,g.y)*fl*2.0);
  // 雨打在積水上的細碎反光
  vec2 cell=floor(g*vec2(230.,170.)/mix(.45,1.,smoothstep(.66,1.,g.y))); float tk=h21(cell+floor(uT*9.+h21(cell)*9.));
  gc+=vec3(.75,.85,1.)*smoothstep(.985,1.,tk)*wet*.16*smoothstep(.67,.80,g.y);
  col=col*(1.-G.a)+gc;
  float mist=smoothstep(.42,.80,fbm(vec2(g.x*3.5-uT*.05,g.y*9.+uT*.015)));
  col=mix(col,vec3(.50,.58,.68)+amb*.25,mist*.30*smoothstep(.57,.665,g.y)*smoothstep(.80,.69,g.y));
  frag=vec4(col,1.);
}`,

  cosmic: `${COMMON}
const vec2 C=vec2(.508,.236);
vec3 spin(vec2 uv, float ph, float T){
  vec2 p=(uv-C)*vec2(1.7778,1.); float ca=cos(.14),sa=sin(.14); p=mat2(ca,-sa,sa,ca)*p; p.y/=.50;
  float r=length(p), w=.062*exp(-r*2.2)*smoothstep(.0,.05,r)+.004, a=-w*(ph-.5)*T;
  p=mat2(cos(a),-sin(a),sin(a),cos(a))*p; p.y*=.50; p=mat2(ca,sa,-sa,ca)*p;
  return texture(uSky,p/vec2(1.7778,1.)+C).rgb;
}
void main(){
  vec2 uv=view(), s=uv+uCam*.18; const float T=11.;
  float a=fract(uT/T), b=fract(uT/T+.5);
  vec3 col=mix(spin(s,a,T),spin(s,b,T),abs(a*2.-1.));
  float r=length((s-C)*vec2(1.7778,2.)); float L=lum(col);
  col*=1.+(.20*sin(uT*.8-r*9.)+.55*uBurst)*exp(-r*2.6)*L*1.6;
  col+=col*smoothstep(.55,.95,L)*step(.45,r)*1.1*sin(uT*2.2+h21(floor(s*vec2(150.,84.)))*40.);   // 星光閃爍
  float f1=fbm(vec2(uv.x*2.6+uT*.022,uv.y*4.2-uT*.012)), f2=fbm(vec2(uv.x*4.4-uT*.03,uv.y*6.+uT*.01+f1));
  vec3 fog=mix(vec3(.30,.20,.62),vec3(.16,.42,.62),smoothstep(.35,.65,f2));
  col=mix(col,fog,smoothstep(.34,.80,f1*.55+f2*.55)*smoothstep(.42,.70,uv.y)*.62);
  // 每座浮空島有自己的上下漂浮節奏和遠近。由遠到近逐層試，只採用真的屬於那座島的像素，鏡頭移動時才不會有碎片
  vec4 G=vec4(0.); vec3 M=vec3(0.), last=vec3(-1.); vec2 g=uv+uCam;
  for(int i=0;i<6;i++){
    vec3 N=texture(uMap,uv+uCam*(i<5?.2+.16*float(i):1.)).rgb;
    if(distance(N,last)<.002) continue; last=N;
    float t=uT*(.55+.35*fract(N.r*7.3))+N.r*6.2832;
    vec2 k=uv+uCam*N.b+vec2(cos(t*.7)*.0016,sin(t)*.0072)*N.g;
    if(distance(texture(uMap,k).rgb,N)>.002) continue;
    vec4 S=texture(uGround,k); G=S+G*(1.-S.a); if(S.a>.02){ M=N; g=k; }
  }
  vec3 gc=G.rgb; float gl=lum(gc), sat=max(gc.r,max(gc.g,gc.b))-min(gc.r,min(gc.g,gc.b));
  float isle=step(.01,M.g);
  float cr=isle*smoothstep(.30,.55,sat)*smoothstep(.25,.6,gl);
  gc+=gc*cr*(.35+.45*sin(uT*1.9+M.r*20.)+.8*uBurst);
  // 法陣：呼吸發光，能量從中心往外擴散
  float rune=(1.-isle)*smoothstep(.36,.68,gl)*smoothstep(.10,.22,sat)*step(.64,g.y);
  float e=length((g-vec2(.5,.795))*vec2(1.,2.75));
  float w1=fract(uT/3.8)*1.0, w=exp(-pow((e-w1)/.05,2.))*(1.-w1);
  gc+=gc*rune*(-.10+.12*sin(uT*1.6)+.75*w+.9*uBurst);
  gc+=vec3(.30,.24,.62)*(1.-isle)*step(.67,g.y)*G.a*(w*.12+uBurst*exp(-e*3.)*.55);
  col=col*(1.-G.a)+gc;
  float low=smoothstep(.40,.72,f2)*smoothstep(.62,.70,uv.y)*smoothstep(.82,.72,uv.y);
  col=mix(col,fog*1.15,low*.30);
  frag=vec4(col,1.);
}`,

  forest: `${COMMON}${waterGLSL(WATER.forest)}
float ray(float a){ return smoothstep(.42,.80,ns(vec2(a*13.+3.,uT*.07)))*.65+smoothstep(.50,.85,ns(vec2(a*29.-uT*.05,uT*.11+7.)))*.35; }
void main(){
  vec2 uv=view(), g=uv+uCam, s=uv+uCam*.35;
  float gust=1.+2.2*uBurst;
  // 遠處的霧林：霧一層一層慢慢飄
  vec3 col=texture(uSky,s).rgb;
  float f1=fbm(vec2(s.x*3.2-uT*.022,s.y*4.5+uT*.006)), f2=fbm(vec2(s.x*6.-uT*.045,s.y*8.+f1*1.5));
  col=mix(col,vec3(.52,.86,.82),smoothstep(.38,.78,f1*.6+f2*.4)*.42*smoothstep(.05,.45,s.y));
  // 樹葉和蕨類：整片慢慢擺，葉尖再抖一點
  float sw=texture(uMap,g).g; vec2 k=g;
  if(sw>.01){ float w=ns(vec2(g.x*3.-uT*.35,uT*.22)); k+=sw*gust*vec2((sin(uT*1.15+g.x*11.+g.y*7.)*.55+w*1.1-.55)*.0052+sin(uT*3.1+g.x*60.+g.y*45.)*.0007, sin(uT*1.4+g.x*17.)*.0014); }
  vec4 G=texture(uGround,k); vec3 M=texture(uMap,g).rgb, Q=texture(uC,g).rgb, gc=G.rgb;
  if(M.r>.02){ vec2 S=slope(g); gc=mix(gc,water(g,S,vec3(.70,1.,.93),1.)*G.a,M.r*smoothstep(.5,1.,textureLod(uGround,g,2.).a)); }
  // 樹葉間漏下來的光斑，跟著樹葉輕輕晃
  float floorz=smoothstep(.655,.70,g.y); vec2 fp=vec2((g.x-.5)/(g.y-.30),1.4/(g.y-.30)); fp+=vec2(sin(uT*.6),cos(uT*.47))*.05;
  gc*=1.+floorz*(smoothstep(.46,.66,fbm(fp*3.1+uT*.015))-.42)*.24;
  // 瀑布：Blender 流體模擬，用「落下的時間」當座標。前後兩格各自順著水流推到現在的位置再交疊，所以水紋會一路加速往下掉
  float SF=uT*16.65; const float DT=.0658;
  if(Q.b>.02){
    float run=Q.r*.3, gr=.44, v0=.06, x=Q.g*2.-1., id=floor(g.x*2.)*17.+step(.54,g.y)*9.;
    float tau=(sqrt(v0*v0+2.*gr*run)-v0)/gr*1.095, f=SF+id, i=floor(f), k=f-i, X=.5+.52*x*(mod(id,2.)<.5?1.:-1.);
    vec3 A=texture(uFall,vec3(X,tau-k*DT,(i+.5)/48.)).rgb, B=texture(uFall,vec3(X,tau+(1.-k)*DT,(i+1.5)/48.)).rgb, W=mix(A,B,k);
    float tt=uT-tau/1.095, st=ns(vec2(x*15.+id,tt*4.5))*.6+ns(vec2(x*33.,tt*8.+3.))*.4, n=(.46*W.r+.36*W.g+.36*st-.59)*1.7+.5, ed=smoothstep(.30,.80,Q.b);
    vec3 F=mix(vec3(.23,.47,.50),vec3(.50,.77,.79),smoothstep(.24,.40,n)); F=mix(F,vec3(.74,.93,.93),smoothstep(.50,.62,n)); F=mix(F,vec3(.97,1.,1.),smoothstep(.72,.84,n));
    F=mix(F,vec3(.86,.98,.97),.55*smoothstep(.0,.03,run)*smoothstep(.07,.03,run));      // 翻過岩石邊緣的亮邊
    gc=mix(gc,F,ed*(.70+.30*smoothstep(.26,.46,n)));
  }
  // 水晶呼吸發光，每一叢節奏不同；石縫裡的光一起亮
  float ph=ns(g*vec2(9.,6.))*14., beat=.5+.5*sin(uT*1.25+ph); vec3 soft=textureLod(uGround,g,6.).rgb;
  gc+=gc*M.b*(.42*beat-.10+1.0*uBurst)+soft*M.b*(.38*beat+1.3*uBurst);
  float e=length((g-vec2(.5,.77))*vec2(1.,2.3)), ring=exp(-pow((e-(1.-uBurst)*.75)/.05,2.))*uBurst; gc+=vec3(.18,.70,.62)*ring*.55*floorz*G.a;
  col=col*(1.-G.a)+gc;
  // 光束從樹冠的洞灑下來
  vec2 r=(uv-vec2(.505,-.20))*vec2(1.7778,1.); float an=atan(r.x,r.y), L=length(r);
  float beam=ray(an)*smoothstep(.62,.20,abs(an))*smoothstep(1.15,.25,L); col=screen(col,vec3(.78,1.,.72)*beam*(.13+.17*(1.-G.a))*(.75+.5*f1));
  // 瀑布底下的水氣往上飄
  float mist=0., spray=0.; { float i=floor(SF), k=SF-i;
  ${FEET.map(([u, v, w, q], n) => `{ vec2 d=(g-vec2(${u},${v - 0.012}))*vec2(1.7778,1.)/vec2(${(w * 3.6).toFixed(4)},${(0.055 * q).toFixed(4)}); mist+=exp(-dot(d,d))*${q.toFixed(2)};
    vec2 e=vec2(.5+(g.x-${u})/${(w * 4.8).toFixed(4)}*${n % 2 ? '-1.' : '1.'},1.+(g.y-${(v + 0.004).toFixed(4)}-.008*sqrt(max(0.,1.-pow((g.x-${u})/${(w * 2.4).toFixed(4)},2.))))/${(w * 2.95).toFixed(4)}); if(e.x>.0&&e.x<1.&&e.y>.0&&e.y<1.) spray=max(spray,mix(texture(uFall,vec3(e,(i+${n * 11}.5)/48.)).b,texture(uFall,vec3(e,(i+${n * 11 + 1}.5)/48.)).b,k)*smoothstep(0.,.22,min(e.x,1.-e.x))*smoothstep(1.,.86,e.y)*smoothstep(.0,.35,e.y)); }`).join('\n  ')} }
  col=mix(col,vec3(.62,.87,.88),smoothstep(.10,.34,spray)*.50); col=mix(col,vec3(.80,.96,.96),smoothstep(.34,.56,spray)*.70); col=mix(col,vec3(.98,1.,1.),smoothstep(.62,.84,spray)*.85);
  col=mix(col,vec3(.78,.95,.94),clamp(mist,0.,1.)*(.12+.46*smoothstep(.30,.75,fbm(vec2(g.x*22.,g.y*18.+uT*.55)))));
  float low=smoothstep(.45,.80,fbm(vec2(g.x*4.-uT*.03,g.y*11.+uT*.01)))*smoothstep(.50,.59,g.y)*smoothstep(.70,.62,g.y); col=mix(col,vec3(.55,.85,.80),low*.26);
  frag=vec4(col,1.);
}`,

  canal: `${COMMON}${waterGLSL(WATER.canal)}
const vec4 EDGE[3]=vec4[3](${BOATS.map((b) => `vec4(${b.slice(3, 7).map((x) => x.toFixed(1)).join(',')})`).join(',')}); const vec3 BULGE=vec3(${BOATS.map((b) => b[7].toFixed(1)).join(',')});
vec2 place(int i, vec2 g){ return vec2(320.,392.)+624.*(g-uBoat[i].xy)*vec2(1.,.5625)/uBoat[i].z; }                          // 畫面 → 船圖的像素
// 這一刻水面碰到船身的高度：靜水線加上當地的波浪
float edge(int i, float x){ vec4 e=EDGE[i], w=uLine[i]; float s=(x-e.x)/(e.z-e.x), k=clamp(s,-.25,1.25)*3., a=1.-abs(s*2.-1.), n=clamp(floor(k),0.,2.), r=clamp(k-n,0.,1.); r=r*r*(3.-2.*r);
  float h=n<.5?mix(w.x,w.y,r):n<1.5?mix(w.y,w.z,r):mix(w.z,w.w,r); return mix(e.y,e.w,s)+BULGE[i]*max(0.,a*(2.-a))-h; }
// 船身在 t 這個位置的顏色。船跟著浮力上下、前後俯仰、左右搖
vec4 hull(int i, vec2 t, float line){
  vec4 e=EDGE[i], m=uTrim[i]; t.y+=m.x+m.y*(t.x-.5*(e.x+e.z))+m.z; t.x-=uBoat[i].w*(line-t.y);
  if(t.x<2.||t.x>638.||t.y<2.||t.y>398.) return vec4(0.); return texture(uA,vec2((float(i)+t.x/640.)/3.,t.y/400.),-.4);
}
vec4 boat(int i, vec2 g){
  vec2 t=place(i,g); if(t.x<-20.||t.x>660.||t.y<-30.||t.y>430.) return vec4(0.);
  float y=edge(i,t.x), px=624./(uBoat[i].z*1920.), d=y-t.y; vec4 b=hull(i,t,y);
  b.rgb*=mix(.50,1.,smoothstep(0.,13.,d));                                                                                    // 剛被水打濕的船身比較深
  return b*smoothstep(-px*.55,px*.55,d);                                                                                      // 水面以下的船身被水蓋住
}
// 水面上看到的船：倒影（以吃水線為鏡面，一欄一欄對稱）、水下隱約的船底、貼著船身的暗影和小波紋
vec3 around(int i, vec2 g, vec2 S, vec3 w){
  vec2 t=place(i,g); if(t.x<-60.||t.x>700.||t.y<120.||t.y>780.) return w;
  vec4 e=EDGE[i]; float y=edge(i,t.x), d=t.y-y, s=(t.x-e.x)/(e.z-e.x), on=smoothstep(-.10,.03,s)*smoothstep(1.10,.97,s); if(d<-6.) return w;
  float far=clamp(d/200.,0.,1.); vec2 o=S*vec2(150.,420.)*(.10+far); float x=t.x+o.x, yy=edge(i,x); vec4 r=hull(i,vec2(x,yy-max(0.,d+o.y)*.94),yy);
  w=mix(w,r.rgb/max(r.a,.01)*.62+vec3(.01,.075,.09),r.a*mix(.80,.50,far));
  w*=1.-on*.50*exp(-max(d,0.)/9.);
  float rip=(d-7.-3.*sin(t.x*.045-uT*1.1))/2.6; w+=vec3(.42,.50,.50)*on*exp(-rip*rip)*smoothstep(.42,.72,ns(vec2(t.x*.045-uT*.35,uT*.45+float(i)*9.)));
  return w;
}
void main(){
  vec2 uv=view(), g=uv+uCam, s=uv+uCam*.25;
  vec3 col=flow(uSky,s,vec2(.0026,0.),26.).rgb;
  vec3 M=texture(uMap,g).rgb; vec2 k=g, e=g;
  if(M.b>.01){ e.y+=M.b*(level(g)+(texture(uFluid,vec2(g.x,(g.y-${WATER.canal.v0.toFixed(4)})/${(WATER.canal.v1 - WATER.canal.v0).toFixed(4)})).z-.50196)*.8)*(g.y-.44)/${WATER.canal.h.toFixed(3)}*1.6; }      // 水位升降，石階邊的水線跟著動
  float dry=M.r; M.r=texture(uMap,e).r; dry=clamp(dry-M.r,0.,1.);
  if(M.g>.01){ float w=ns(vec2(g.x*4.-uT*.4,uT*.3)); k+=M.g*(1.+2.*uBurst)*vec2((sin(uT*1.3+g.x*23.+g.y*13.)*.5+w-.5)*.0034+sin(uT*3.4+g.x*80.+g.y*70.)*.0005,sin(uT*1.7+g.x*31.)*.0008); }
  vec4 G=texture(uGround,k); vec3 gc=G.rgb; gc=mix(gc,texture(uGround,e).rgb*.62,dry);                                      // 水退下去露出來的濕石頭
  float shade=.90+.15*smoothstep(.36,.60,fbm(vec2(g.x*1.5-uT*.010,g.y*1.2+uT*.002)));                 // 雲的影子慢慢移過去
  vec2 S=vec2(0.);
  if(M.r>.02){
    S=slope(e); vec3 w=water(e,S,vec3(.80,.97,1.),smoothstep(.02,.10,g.y-.44)*.8+.2);
    // 近處的水比較清，看得到水下的光網
    float D=g.y-.44; vec2 P=ground(g)*.64+S*1.6; float net=1.-abs(ns(P*1.1+uT*.22)*2.-1.), net2=1.-abs(ns(P*1.5-uT*.18+7.)*2.-1.);
    w+=vec3(.20,.42,.38)*pow(net*net2,5.)*smoothstep(.20,.45,D)*.75;
    for(int i=0;i<3;i++) w=around(i,g,S,w);
    gc=mix(gc,w,M.r);
  }
  gc*=shade;
  for(int j=0;j<3;j++){ int i=2-j; vec4 b=boat(i,g); gc=gc*(1.-b.a)+b.rgb*(shade+.04); }
  // 水面反射到船身和橋洞上的晃動光紋
  float glow=smoothstep(.62,.80,ns(vec2(g.x*60.+S.x,g.y*46.-uT*.8))*.5+ns(vec2(g.x*34.-uT*.5,g.y*70.+uT*.3))*.5); gc+=gc*glow*.30*(1.-M.r)*smoothstep(.40,.46,g.y)*smoothstep(.60,.55,g.y);
  vec2 pl=(g-vec2(.745,.465))/vec2(.075,.13); if(pl.x>0.&&pl.x<1.&&pl.y>0.&&pl.y<1.){ vec4 b=texture(uB,pl); gc=mix(gc,b.rgb*shade,b.a); }      // 船前面的木樁
  col=col*(1.-G.a)+gc;
  // 右上方的陽光
  vec2 r=(uv-vec2(.80,-.18))*vec2(1.7778,1.); float an=atan(r.x,r.y); col=screen(col,vec3(1.,.96,.80)*smoothstep(.45,.85,ns(vec2(an*9.,uT*.06)))*smoothstep(1.15,.1,length(r))*smoothstep(.95,.2,abs(an+.35))*.16);
  frag=vec4(col,1.);
}`,

  // 極光冰湖：極光簾幕飄動、冰面倒影、松樹隨風、炊煙、貼著冰面吹的雪粉
  snow: `${COMMON}
uniform float uBlow, uSince;                                       // 風吹過的距離、大招觸發後幾秒
// 一片極光簾幕：下緣亮、往上慢慢變淡，直條紋沿著簾幕流動
vec3 curtain(vec2 p, float ph, float hz, float len){
  float t=uT*.055+ph, bend=(ns(vec2(p.x*2.6+t,ph))-.5)*.20+(ns(vec2(p.x*7.-t*1.6,ph+4.))-.5)*.055, h=(hz+bend-p.y)/len; if(h<-.12||h>1.) return vec3(0.);
  float x=p.x+(ns(vec2(p.x*3.+t*1.3,ph+9.))-.5)*.12, ray=.45+.55*ns(vec2(x*46.+uT*.22,ph))*(.55+.9*ns(vec2(x*130.-uT*.35,ph+2.)));
  float body=smoothstep(-.12,.05,h)*pow(1.-max(h,0.),1.7), on=smoothstep(.30,.72,ns(vec2(p.x*3.4-t*2.,ph+17.)));
  return mix(vec3(.30,1.,.62),vec3(.46,.36,.95),smoothstep(.10,.85,h))*body*ray*on;
}
vec3 aurora(vec2 p){ return curtain(p,1.7,.30,.30)+curtain(p,6.3,.25,.26)*.8; }
void main(){
  vec2 uv=view(), g=uv+uCam, s=uv+uCam*.22, a=s; float P=.55+.12*sin(uT*.35)+1.0*uBurst;
  float open=texture(uMap,s).g;                                                        // 只有天空會動，山不動
  a.x+=open*((ns(vec2(s.x*5.-uT*.05,uT*.10))-.5)*.030+(ns(vec2(s.x*17.+uT*.09,s.y*3.+uT*.13))-.5)*.008);
  vec3 col=texture(uSky,a).rgb; float green=clamp((col.g-max(col.r,col.b*.92))*4.,0.,1.);
  col*=1.+open*green*(.30*sin(uT*.8+s.x*14.+ns(vec2(s.x*20.,uT*.3))*4.)+.6*uBurst);
  col=screen(col,aurora(s)*open*P*.62);
  vec2 c=floor(s*vec2(150.,84.)); float r=h21(c); vec2 o=(fract(s*vec2(150.,84.))-.5)-(vec2(h21(c+3.),h21(c+7.))-.5)*.6;
  col+=vec3(.85,.94,1.)*step(.972,r)*open*exp(-dot(o,o)*60.)*(.35+.65*pow(.5+.5*sin(uT*(1.+3.*h21(c+11.))+r*90.),3.))*(1.-green);
  // 近處的大松樹：越高擺得越多，樹幹底部不動
  float gust=.55+.9*ns(vec2(uT*.35,g.x*2.))+2.2*uBurst; vec2 k=g;
  float tree=(smoothstep(.215,.165,g.x)+smoothstep(.795,.835,g.x))*pow(clamp((.475-g.y)/.44,0.,1.),1.35);
  k.x+=tree*gust*(.0030*sin(uT*1.25+g.x*9.)+.0011*sin(uT*2.9+g.x*40.)-.0022*uBurst); k.y+=tree*gust*.0009*sin(uT*2.3+g.x*60.+g.y*25.);
  vec4 T=texture(uGround,k); vec3 gc=T.rgb; float ice=texture(uMap,g).r;
  if(ice>.01){
    float D=max(g.y-.56,.02); vec2 w=vec2((g.x-.5)/D,1./D);                              // 冰面的透視
    float rough=ns(w*vec2(5.,2.6))-.5; vec2 m=vec2(g.x+rough*.020,.86-g.y*.80+rough*.05);
    vec3 re=aurora(vec2(m.x,m.y))*(.40+.75*P); gc=screen(gc,re*ice*.20*smoothstep(.62,.84,g.y));                                   // 極光倒影跟著天空變化
    float glint=smoothstep(.93,1.,ns(w*vec2(60.,26.)))*pow(.5+.5*sin(uT*1.7+h21(floor(w*vec2(60.,26.)))*40.),6.); gc+=vec3(.75,.95,1.)*glint*ice*.55;
    // burst：光沿著冰裂紋往外擴散
    if(uBurst>.02){ float A=uSince, R=length((g-vec2(.5,.84))*vec2(1.78,3.2)), ring=exp(-pow((R-A*1.5)/.22,2.)); float line=smoothstep(.02,.12,lum(T.rgb)-lum(texture(uGround,k,3.).rgb)); gc+=vec3(.40,.95,1.)*ice*(line*1.6+.10)*ring*min(1.,uBurst*2.2); }
  }
  // 貼著地面被風吹走的雪粉
  float D=max(g.y-.52,.04); vec2 q=vec2((g.x-.5)/D*1.3-uBlow*.55,1./D*3.2); float dust=smoothstep(.52,.86,ns(q*vec2(.8,3.))*.6+ns(q*vec2(2.7,7.)+5.)*.4)*smoothstep(.66,.78,g.y);
  gc=mix(gc,vec3(.86,.95,1.),dust*(.17+.30*uBurst)*T.a);
  // 小木屋：窗光微微閃動，照在雪上和冰上
  vec2 e=(g-vec2(.4335,.559))*vec2(1.78,1.); float lamp=.82+.18*ns(vec2(uT*3.1,2.)); gc+=vec3(1.,.55,.16)*(exp(-dot(e,e)*2600.)*.30+exp(-dot((e-vec2(0.,.045))*vec2(1.,.5),(e-vec2(0.,.045))*vec2(1.,.5))*1800.)*.14*ice)*lamp*T.a;
  col=col*(1.-T.a)+gc;
  // 炊煙：從煙囪口往上，越高越寬、越淡
  float up=(.523-g.y)/.17; if(up>0.&&up<1.){ float x=(g.x-.4256-.030*up*up-(ns(vec2(up*3.-uT*.30,3.))-.5)*.016*up)/(.0022+.013*up); float n=fbm(vec2(x*.9,up*5.-uT*.42)); col=mix(col,vec3(.66,.75,.84),exp(-x*x*1.6)*smoothstep(.20,.62,n)*(1.-up)*smoothstep(0.,.05,up)*.95); }
  // 湖面遠處的薄霧
  float fog=smoothstep(.40,.75,fbm(vec2(g.x*3.5-uT*.022,g.y*12.+uT*.01)))*smoothstep(.50,.58,g.y)*smoothstep(.72,.63,g.y); col=mix(col,vec3(.70,.86,.90),fog*.24);
  frag=vec4(col,1.);
}`,

  // 沙漠神殿：布旗（布料模擬）、火盆（燃燒流體模擬）、夕陽熱浪、貼地流沙
  desert: `${COMMON}
uniform sampler3D uFlag; uniform float uBlow;
// 布旗：模擬告訴我們「這一點是布上的哪裡」，再去原圖拿顏色，所以放多大都清楚
void flag(inout vec3 gc, inout float ga, vec2 g, vec3 at, float id, float ph, float light){
  vec2 p=vec2((g.x-at.x)/(at.z*1.8)+.5,(g.y-at.y)/(at.z*1.7778*2.05)+.0585); if(p.x<=0.||p.x>=1.||p.y<=.0585||p.y>=1.) return;
  float hang=p.y-.0585; p.x-=uBurst*hang*hang*(.17+.05*sin(uT*9.+ph*20.-hang*5.)); if(p.x<=0.||p.x>=1.) return;
  float z=fract(uPulse/6.+ph); vec2 c=vec2((clamp(p.x*40.,.5,39.5)+id*40.)/80.,p.y);
  vec3 S=texture(uFlag,vec3(c,z)).rgb; vec2 t=S.rg*1.5-.25; float px=fwidth(g.x)/at.z*1.8, in_=clamp(min(t.x,1.-t.x)/px+.5,0.,1.)*step(0.,t.y)*step(t.y,1.); if(in_<=0.) return;
  float lod=log2(192./max(1.,at.z/fwidth(g.x)))-.35; vec4 F=textureLod(uA,vec2((clamp(t.x,.012,.988)+id)*.5,t.y),max(0.,lod))*in_;
  vec3 col=F.rgb*clamp(.42+1.12*S.b,.35,1.5)*light; gc=gc*(1.-F.a)+col; ga=ga*(1.-F.a)+F.a;
}
// 掛旗子的銅桿：兩個吊環接到上面的石樑
void rod(inout vec3 gc, inout float ga, vec2 g, vec3 at){
  vec2 r=(g-at.xy)/at.z/vec2(1.,1.7778); if(abs(r.x)>.72||r.y<-.30||r.y>.12) return; float px=fwidth(g.x)/at.z;
  vec2 q=vec2(max(abs(r.x)-.565,0.),r.y); float d=length(q)-.034, knob=length(vec2(abs(r.x)-.60,r.y))-.056; vec2 h=vec2(abs(abs(r.x)-.36),r.y+.10); float ring=max(h.x-.018,abs(h.y)-.13); d=min(min(d,knob),ring);
  float line=1.-smoothstep(-px,px,d-.016), body=1.-smoothstep(-px,px,d); vec3 c=mix(vec3(.20,.10,.07),mix(vec3(.93,.66,.30),vec3(.50,.27,.12),smoothstep(-.035,.035,r.y)),body);
  gc=mix(gc,c,line); ga=mix(ga,1.,line);
}
// 火焰：模擬出來的火量分成幾個色階，像手繪動畫
vec4 fire(vec2 g, vec3 at, float ph){
  float big=1.+(at.z>.07?.50:.30)*uBurst; vec2 p=vec2((g.x-at.x)/(at.z*big)+.5,.948-(at.y-g.y)/(at.z*big*1.7778*1.3333)); if(p.x<.02||p.x>.98||p.y<.01||p.y>.985) return vec4(0.);
  vec2 S=texture(uFall,vec3(p,fract(uT/3.+ph))).rg; float up=1.-p.y, f=S.r*(1.+.5*up)*(1.-.35*up), w=.03+fwidth(f)*.6;
  float a=smoothstep(.105-w,.105+w,f); vec3 c=mix(vec3(.80,.17,.03),vec3(1.,.42,.06),smoothstep(.20-w,.20+w,f)); c=mix(c,vec3(1.,.70,.18),smoothstep(.38-w,.38+w,f)); c=mix(c,vec3(1.,.93,.62),smoothstep(.66-w,.66+w,f));
  return vec4(c,a*smoothstep(.985,.955,p.y));
}
const vec3 BOWL[4]=vec3[4](vec3(.0856,.6135,.088),vec3(.2288,.6015,.062),vec3(.7755,.6015,.062),vec3(.9145,.6135,.088));
void main(){
  vec2 uv=view(), g=uv+uCam, s=uv+uCam*.25; vec2 sun=vec2(.4975,.468);
  // 地平線附近的熱浪
  float heat=smoothstep(.40,.50,s.y)*smoothstep(.72,.55,s.y); vec2 a=s+(vec2(ns(vec2(s.x*38.,s.y*70.+uT*1.9)),ns(vec2(s.x*44.+7.,s.y*60.+uT*1.6)))-.5)*vec2(.0030,.0022)*heat;
  float high=smoothstep(.43,.33,s.y); vec3 col=high>.99?flow(uSky,a,vec2(.0030,0.),24.).rgb:high>.01?mix(texture(uSky,a).rgb,flow(uSky,a,vec2(.0030,0.),24.).rgb,high):texture(uSky,a).rgb;
  vec2 d=(s-sun)*vec2(1.7778,1.); float l=length(d), an=atan(d.y,d.x);
  col=screen(col,vec3(1.,.62,.22)*(exp(-l*5.5)*(.17+.05*sin(uT*.7))+exp(-l*2.4)*smoothstep(.42,.80,ns(vec2(an*5.,uT*.07)))*.15*step(s.y,.56)));
  // 沙丘上一縷一縷被風帶走的沙
  float D=max(s.y-.49,.02); vec2 q=vec2((s.x-.5)/D*.5-uBlow*.30,2.2/D); float blow=smoothstep(.56,.88,ns(q*vec2(1.2,1.6))*.62+ns(q*vec2(4.,4.3)+3.)*.38)*smoothstep(.53,.60,s.y); col=mix(col,vec3(1.,.80,.50),blow*(.26+.35*uBurst));
  vec4 T=texture(uGround,g); vec3 gc=T.rgb; float ga=T.a;
  // 四盆火的光：各自跳動，照亮旁邊的石柱和地板
  float glow=0.; for(int i=0;i<4;i++){ vec3 b=BOWL[i]; vec2 e=(g-b.xy+vec2(0.,.05))*vec2(1.7778,1.); float f=.72+.42*ns(vec2(uT*5.2,float(i)*7.3))+.8*uBurst; glow+=f*exp(-dot(e,e)*(b.z>.07?26.:44.)); }
  gc+=gc*vec3(1.,.50,.16)*glow*.40;
  flag(gc,ga,g,vec3(.2080,.3005,.0600),0.,0.,.98); flag(gc,ga,g,vec3(.7925,.3005,.0600),0.,.37,.98);
  flag(gc,ga,g,vec3(.2960,.3505,.0375),1.,.18,1.02); flag(gc,ga,g,vec3(.7040,.3505,.0375),1.,.61,1.02);
  rod(gc,ga,g,vec3(.2080,.3005,.0600)); rod(gc,ga,g,vec3(.7925,.3005,.0600)); rod(gc,ga,g,vec3(.2960,.3505,.0375)); rod(gc,ga,g,vec3(.7040,.3505,.0375));
  // 地板上蛇行的流沙
  float E=max(g.y-.52,.05); vec2 w=vec2((g.x-.5)/E-uBlow*.42,1./E*2.4); w.y+=.35*sin(w.x*1.4+uT*.5); float snake=smoothstep(.55,.90,ns(w*vec2(.7,3.2))*.6+ns(w*vec2(2.4,8.)+9.)*.4)*smoothstep(.70,.78,g.y); gc=mix(gc,vec3(1.,.82,.54),snake*(.24+.36*uBurst)*T.a);
  col=col*(1.-ga)+gc;
  for(int i=0;i<4;i++){ vec4 f=fire(g,BOWL[i],float(i)*.27); col=mix(col,f.rgb,f.a*.96); vec2 e=(g-BOWL[i].xy+vec2(0.,.035))*vec2(1.7778,1.); col+=vec3(1.,.42,.10)*exp(-dot(e,e)/(BOWL[i].z*BOWL[i].z*.9))*(.20+.10*ns(vec2(uT*6.,float(i)*3.))+.25*uBurst); }
  // 風沙：burst 時整片掃過
  float storm=smoothstep(.40,.80,fbm(vec2(uv.x*3.-uT*.9,uv.y*5.+uT*.12)))*uBurst; col=mix(col,vec3(.96,.72,.42),storm*.60);
  frag=vec4(col,1.);
}`,
};

/**
 * 岩漿物理：
 *   河面  不可壓縮流體（平流 → 黏滯 → 壓力投影），瀑布是源頭、前緣是出口；溫度會冷卻，越冷越黏
 *   硬殼  會漂、會轉、互相碰撞、碰到岸會被擋住；流到熱的地方就融掉
 *   山坡  一維熔岩流：流量 = 厚度³ ÷ 黏度，太冷太薄就停住，所以會一波一波往下湧
 */
class LavaSim {
  constructor(map) {
    const W = this.W = 240, H = this.H = 72, N = W * H, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(map, 0, map.naturalHeight * POOL[0], map.naturalWidth, map.naturalHeight * POOL[1], 0, 0, W, H);
    const px = x.getImageData(0, 0, W, H).data, f = () => new Float32Array(N);
    this.hx = 16 / 9 / W; this.hy = POOL[1] / H / 0.36;      // 河面是斜著看的，前後方向的實際距離比較長
    this.wet = new Uint8Array(N); this.src = f(); this.out = new Uint8Array(N); this.glow = f();
    for (let i = 0; i < N; i++) { const y = (i / W) | 0, xx = i % W; this.wet[i] = px[i * 4 + 2] > 110 && xx > 0 && y > 0 && y < H - 1 ? 1 : 0; }
    this.u = f(); this.v = f(); this.u2 = f(); this.v2 = f(); this.T = f().fill(0.55); this.T2 = f(); this.p = f(); this.div = f();
    // 瀑布落點：[u, v, 半徑, 流量]
    this.feet = [[0.150, 0.692, 0.020, 1], [0.223, 0.572, 0.010, 0.35], [0.548, 0.532, 0.013, 0.6], [0.800, 0.580, 0.015, 0.55], [0.910, 0.708, 0.011, 0.4]];
    this.eachFoot((i, w, q) => { this.src[i] += w * q; });
    // 出口只在下游：中間河道的右前緣，和畫面右邊
    for (let y = 1; y < H - 1; y++) for (let xx = 1; xx < W; xx++) { const i = y * W + xx; if (this.wet[i] && (xx >= W - 2 || (!this.wet[i + W] && y / H * POOL[1] + POOL[0] > 0.60 && xx / W > 0.53 && xx / W < 0.63))) this.out[i] = 1; }
    this.cells = []; for (let i = 0; i < N; i++) if (this.wet[i]) this.cells.push(i);
    this.shore = f(); let a = Float32Array.from(this.wet), b = f();
    for (let k = 0; k < 6; k++) { this.blur(a, b); [a, b] = [b, a]; if (k === 1) this.shore.set(a); } this.wide = a;
    this.pix = new Uint8Array(N * 4); this.n = 128; this.h = new Float32Array(this.n).fill(0.25); this.Ts = new Float32Array(this.n).fill(0.6); this.spix = new Uint8Array(this.n * 4);
    this.plates = Array.from({ length: 150 }, () => this.spawn({}, true)); this.inst = new Float32Array(this.plates.length * 8);
    this.t = 0; for (const i of this.cells) this.div[i] = -this.src[i] * FLOW * 0.68; this.solve(300); for (let k = 0; k < 110; k++) this.step(1 / 20, 0.5, 0);
  }

  eachFoot(fn) {
    const { W, H } = this;
    for (const [fu, fv, r, q] of this.feet) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (!this.wet[i]) continue;
      const dx = ((x + 0.5) / W - fu) * 16 / 9, dy = ((y + 0.5) / H * POOL[1] + POOL[0] - fv) / 0.5, w = Math.exp(-(dx * dx + dy * dy) / (r * r)); if (w > 0.03) fn(i, w, q, dx, dy, r);
    }
  }

  blur(a, b) { const { W, H } = this; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; b[i] = (a[i] * 4 + (a[i - 1] + a[i + 1] + a[i - W] + a[i + W]) * 2 + a[i - W - 1] + a[i - W + 1] + a[i + W - 1] + a[i + W + 1]) / 16; } }

  at(f, x, y) {      // 雙線性取樣，x y 是格子座標
    const { W, H } = this; x = clamp(x - 0.5, 0, W - 1.001); y = clamp(y - 0.5, 0, H - 1.001);
    const i = x | 0, j = y | 0, a = x - i, b = y - j, k = j * W + i;
    return (f[k] * (1 - a) + f[k + 1] * a) * (1 - b) + (f[k + W] * (1 - a) + f[k + W + 1] * a) * b;
  }

  /** 解壓力，讓流體不能被壓縮：岩漿從瀑布進來多少，就得往出口流走多少 */
  solve(iter) {
    const { W, wet, out, p, div, cells } = this, ax = 1 / (this.hx * this.hx), ay = 1 / (this.hy * this.hy);
    for (let k = 0; k < iter; k++) for (const i of cells) {
      if (out[i]) { p[i] = 0; continue; }
      let s = -div[i], d = 0; const x = i % W;
      if (wet[i - 1]) { s += p[i - 1] * ax; d += ax; } if (x < W - 1 && wet[i + 1]) { s += p[i + 1] * ax; d += ax; }
      if (wet[i - W]) { s += p[i - W] * ay; d += ay; } if (wet[i + W]) { s += p[i + W] * ay; d += ay; }
      if (d) p[i] += (s / d - p[i]) * 1.6;           // 超鬆弛，收斂比較快
    }
  }

  /** 有東西掉進來或氣泡破掉：往外推，並帶來熱 */
  splash(u, v, r, power, heat = 0.3) {
    const { W, H } = this, cx = u * W, cy = (v - POOL[0]) / POOL[1] * H, R = Math.ceil(r / this.hx * 2);
    for (let y = Math.max(1, cy - R | 0); y < Math.min(H - 1, cy + R); y++) for (let x = Math.max(1, cx - R | 0); x < Math.min(W - 1, cx + R); x++) {
      const i = y * W + x; if (!this.wet[i]) continue;
      const dx = (x + 0.5 - cx) * this.hx, dy = (y + 0.5 - cy) * this.hy, w = Math.exp(-(dx * dx + dy * dy) / (r * r)) * power;
      this.u[i] += dx / r * w; this.v[i] += dy / r * w; this.T[i] = Math.min(1, this.T[i] + heat * w * 4);
    }
    for (const q of this.plates) { const dx = (q.x - u) * 16 / 9, dy = (q.y - v) / 0.36, d = Math.hypot(dx, dy) + 1e-4, w = Math.exp(-d * d / (r * r * 4)) * power; q.vx += dx / d * w; q.vy += dy / d * w; q.spin += w * rand(-14, 14); }
  }

  spawn(q, any = false) {
    for (let k = 0; k < 30; k++) {
      const i = this.cells[(Math.random() * this.cells.length) | 0]; if (this.shore[i] < 0.8 || (this.T[i] > 0.66 && k < 28)) continue;
      const x = (i % this.W + Math.random()) / this.W, y = (((i / this.W) | 0) + Math.random()) / this.H * POOL[1] + POOL[0], near = 0.42 + 0.58 * clamp((y - 0.52) / 0.2, 0, 1);
      return Object.assign(q, { x, y, vx: 0, vy: 0, a: rand(0, TAU), spin: 0, size: 0.012 + 0.036 * Math.random() ** 2.2, near, seed: Math.random(), crust: any ? rand(0.4, 1) : 0, life: rand(16, 42) });
    }
    return Object.assign(q, { x: -1, y: 0.6, vx: 0, vy: 0, a: 0, spin: 0, size: 0.01, near: 1, seed: 0, crust: 0, life: 1 });
  }

  step(dt, pulse, burst) {
    const { W, H, u, v, u2, v2, T, T2, p, div, wet, cells, hx, hy } = this; this.t += dt;
    const surge = (0.8 + 0.2 * Math.sin(this.t * 0.7) + 0.3 * burst) * 0.85;
    // 平流
    for (const i of cells) {
      const x = i % W + 0.5, y = ((i / W) | 0) + 0.5, bx = x - u[i] * dt / hx, by = y - v[i] * dt / hy;
      u2[i] = this.at(u, bx, by); v2[i] = this.at(v, bx, by); T2[i] = this.at(T, bx, by);
    }
    // 黏滯：溫度越低越黏，靠岸的地方幾乎不動；溫度用輻射冷卻，底下有熱對流補回來
    for (const i of cells) {
      const x = i % W, y = (i / W) | 0, th = T2[i], mu = Math.exp(3 * (0.75 - th)), k = Math.min(0.24, 1.6 * mu * dt), up = 0.40 + 0.20 * Math.sin(x * 0.19 + this.t * 0.23) * Math.sin(y * 0.33 - this.t * 0.17);
      const L = wet[i - 1] ? i - 1 : -1, R = x < W - 1 && wet[i + 1] ? i + 1 : -1, U = wet[i - W] ? i - W : -1, D = wet[i + W] ? i + W : -1;
      const nb = (f, o) => (o < 0 ? 0 : f[o]), drag = Math.exp(-0.55 * mu * dt);
      u[i] = (u2[i] + k * (nb(u2, L) + nb(u2, R) + nb(u2, U) + nb(u2, D) - 4 * u2[i])) * drag;
      v[i] = (v2[i] + k * (nb(v2, L) + nb(v2, R) + nb(v2, U) + nb(v2, D) - 4 * v2[i])) * drag;
      const nt = (o) => (o < 0 ? th : T2[o]);
      T[i] = clamp(th + 0.05 * (nt(L) + nt(R) + nt(U) + nt(D) - 4 * th) * dt * 30 + (up - 0.30 * th ** 4 - 0.75 * th + 0.0) * 0.42 * dt, 0, 1);
    }
    this.eachFootCached(dt, surge);
    // 投影
    for (const i of cells) {
      const x = i % W, l = wet[i - 1] ? u[i - 1] : -u[i], r = x < W - 1 ? (wet[i + 1] ? u[i + 1] : -u[i]) : u[i], a = wet[i - W] ? v[i - W] : -v[i], b = wet[i + W] ? v[i + W] : -v[i];
      div[i] = (r - l) / (2 * hx) + (b - a) / (2 * hy) - this.src[i] * surge * FLOW;
    }
    this.solve(8);
    for (const i of cells) {
      const x = i % W, c = p[i], l = wet[i - 1] ? p[i - 1] : c, r = x < W - 1 && wet[i + 1] ? p[i + 1] : c, a = wet[i - W] ? p[i - W] : c, b = wet[i + W] ? p[i + W] : c;
      u[i] = clamp(u[i] - (r - l) / (2 * hx), -0.45, 0.45); v[i] = clamp(v[i] - (b - a) / (2 * hy), -0.45, 0.45);
    }
    this.stepPlates(dt); this.stepStream(dt, pulse, burst);
  }

  eachFootCached(dt, surge) {
    this.hot ??= (() => { const a = []; this.eachFoot((i, w, q, dx, dy, r) => a.push([i, w, dx / r, dy / r, q])); return a; })();
    for (const [i, w, dx, dy, q] of this.hot) { this.T[i] += (1 - this.T[i]) * w * Math.min(1, dt * 5); const f = w * q * surge * dt * 0.5 * (0.6 + 0.4 * Math.sin(this.t * 5 + dx * 3)); this.u[i] += dx * f; this.v[i] += dy * f; }
  }

  stepPlates(dt) {
    const { W, H, plates } = this, follow = 1 - Math.exp(-dt * 4);
    for (const q of plates) {
      const x = q.x * W, y = (q.y - POOL[0]) / POOL[1] * H, i = clamp(y | 0, 1, H - 2) * W + clamp(x | 0, 1, W - 2);
      const th = this.at(this.T, x, y); q.life -= dt;
      q.crust = clamp(q.crust + dt * (q.life < 0 || th > 0.74 ? -0.55 : (0.80 - th) * 1.1), 0, 1);
      if (!this.wet[i] || (q.crust <= 0 && (q.life < 0 || th > 0.74))) { this.spawn(q); continue; }
      const fu = this.at(this.u, x, y) * q.near, fv = this.at(this.v, x, y) * q.near;
      q.vx += (fu - q.vx) * follow; q.vy += (fv - q.vy) * follow;                       // 大塊有慣性，不會瞬間跟上
      const curl = (this.at(this.v, x + 1.5, y) - this.at(this.v, x - 1.5, y)) / (3 * this.hx) - (this.at(this.u, x, y + 1.5) - this.at(this.u, x, y - 1.5)) / (3 * this.hy);
      q.spin += (curl * 0.5 - q.spin) * follow; q.a += clamp(q.spin, -1.5, 1.5) * dt;
      const s = this.at(this.shore, x, y);                                               // 靠岸時被擋住
      if (s < 0.86) { const gx = this.at(this.wide, x + 1.5, y) - this.at(this.wide, x - 1.5, y), gy = this.at(this.wide, x, y + 1.5) - this.at(this.wide, x, y - 1.5), g = Math.hypot(gx, gy) + 1e-4, push = (0.86 - s) * 0.16; q.vx += gx / g * push * dt * 20; q.vy += gy / g * push * dt * 20; }
      q.near = 0.42 + 0.58 * clamp((q.y - 0.52) / 0.2, 0, 1);
      q.x += q.vx * dt * 0.5625; q.y += q.vy * dt * 0.36;
    }
    // 硬殼互相碰撞：重疊就依重量推開，並交換一點速度
    for (let a = 0; a < plates.length; a++) { const A = plates[a], ra = A.size * A.near * 0.80 * (0.35 + 0.65 * A.crust);
      for (let b = a + 1; b < plates.length; b++) { const B = plates[b], dx = (B.x - A.x) * 16 / 9; if (dx > 0.1 || dx < -0.1) continue;
        const dy = (B.y - A.y) / 0.36, r = ra + B.size * B.near * 0.80 * (0.35 + 0.65 * B.crust), d2 = dx * dx + dy * dy; if (d2 >= r * r || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, ma = A.size ** 2, mb = B.size ** 2, wa = mb / (ma + mb), o = (r - d) * 0.35, vn = Math.min(0, (B.vx - A.vx) * nx + (B.vy - A.vy) * ny) * 0.6;
        A.x -= nx * o * wa * 0.5625; A.y -= ny * o * wa * 0.36; B.x += nx * o * (1 - wa) * 0.5625; B.y += ny * o * (1 - wa) * 0.36;
        A.vx += nx * vn * wa; A.vy += ny * vn * wa; B.vx -= nx * vn * (1 - wa); B.vy -= ny * vn * (1 - wa);
        const tw = ((B.vx - A.vx) * -ny + (B.vy - A.vy) * nx) * 3; A.spin += tw * wa; B.spin += tw * (1 - wa);
      } }
  }

  /** 山坡：噴得越強，火山口溢出越多，湧浪往下跑，邊走邊冷 */
  stepStream(dt, pulse, burst) {
    const { n, h, Ts } = this, dx = 0.26 / n, sub = 3, d = dt / sub; this.q ??= new Float32Array(n + 1);
    for (let k = 0; k < sub; k++) {
      const q = this.q; q[0] = 0.004 + 0.021 * Math.max(0, pulse - 0.25) ** 1.4 + 0.03 * burst;
      for (let i = 0; i < n; i++) { const mu = Math.exp(3.4 * (1 - Ts[i])), y = 0.05 + 0.16 * (1 - Ts[i]), e = Math.max(0, h[i] - y); q[i + 1] = Math.min(0.30 * e ** 3 / mu + 0.045 * e / mu, h[i] * dx / d * 0.45); }
      for (let i = n - 1; i >= 0; i--) {
        const nh = h[i] + (q[i] - q[i + 1]) * d / dx, Tin = i ? Ts[i - 1] : 1, keep = Math.max(1e-4, h[i] - q[i + 1] * d / dx);
        Ts[i] = clamp((Ts[i] * keep + Tin * q[i] * d / dx) / (keep + q[i] * d / dx) - d * 0.085 * Ts[i] ** 3 / (0.25 + nh), 0.05, 1); h[i] = clamp(nh, 0.01, 1.4);
      }
    }
  }

  pack() {
    const { pix, W, H, inst, plates, n } = this;
    this.blur(this.T, this.T2);
    this.g1 ??= new Float32Array(W * H); this.g2 ??= new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) this.g1[i] = this.wet[i] ? this.T[i] : 0;
    for (let k = 0; k < 3; k++) { this.blur(this.g1, this.g2); this.blur(this.g2, this.g1); }
    for (let i = 0, o = 0; i < W * H; i++, o += 4) { pix[o] = 127.5 + this.u[i] * 510; pix[o + 1] = 127.5 + this.v[i] * 510; pix[o + 2] = (this.wet[i] ? this.T[i] : this.T2[i] + 0.4) * 255; pix[o + 3] = Math.min(255, this.g1[i] * 330); }
    plates.forEach((q, k) => inst.set([q.x, q.y, q.a, q.size * q.near, q.seed, q.crust, 0, 0], k * 8));
    for (let i = 0; i < n; i++) { this.spix[i * 4] = Math.min(255, this.h[i] * 255); this.spix[i * 4 + 1] = this.Ts[i] * 255; }
  }
}

/**
 * 水面物理：在透視的水面上解二維波動方程式。東西掉進水裡會盪出一圈圈漣漪，碰到岸邊會反彈，越遠看起來越扁越小。
 */
class WaterSim {
  constructor(map, cfg) {
    const W = this.W = 288, H = this.H = cfg.rows, N = W * H, c = document.createElement('canvas'); c.width = W; c.height = H; this.cfg = cfg;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(map, 0, map.naturalHeight * cfg.v0, map.naturalWidth, map.naturalHeight * (cfg.v1 - cfg.v0), 0, 0, W, H);
    const px = x.getImageData(0, 0, W, H).data, f = (n = N) => new Float32Array(n);
    this.h = f(); this.v = f(); this.cells = []; this.wet = new Uint8Array(N); this.hx = f(H); this.hz = f(H); this.ax = f(H); this.az = f(H); this.pix = new Uint8Array(N * 4).fill(128);
    for (let y = 0; y < H; y++) {
      const D = Math.max(0.015, cfg.v0 + (y + 0.5) / H * (cfg.v1 - cfg.v0) - cfg.hz), hx = this.hx[y] = 16 / 9 * cfg.h / D / W, hz = this.hz[y] = cfg.h * cfg.F / (D * D) * (cfg.v1 - cfg.v0) / H;
      const ax = (cfg.c / hx) ** 2, az = (cfg.c / hz) ** 2, k = Math.min(1, 0.45 * 3600 / (ax + az)); this.ax[y] = ax * k; this.az[y] = az * k;
    }
    for (let i = 0; i < N; i++) { const X = i % W, y = (i / W) | 0; if (px[i * 4] > 120 && X > 0 && X < W - 1 && y > 0 && y < H - 1) { this.wet[i] = 1; this.cells.push(i); } }
  }

  row(v) { return (v - this.cfg.v0) / (this.cfg.v1 - this.cfg.v0) * this.H; }
  isWet(u, v) { const x = (u * this.W) | 0, y = this.row(v) | 0; return x > 0 && x < this.W && y > 0 && y < this.H && this.wet[y * this.W + x] === 1; }

  /** 在 u v 按下（或推起）水面，r 是半徑、a 是高度，單位公尺 */
  drop(u, v, r, a) {
    const { W, H, h, wet } = this, cx = u * W, cy = this.row(v), j = clamp(cy | 0, 0, H - 1), rx = Math.max(1.3, r / this.hx[j]), ry = Math.max(0.9, r / this.hz[j]);
    for (let y = Math.max(1, (cy - ry * 2) | 0); y < Math.min(H - 1, cy + ry * 2); y++) for (let x = Math.max(1, (cx - rx * 2) | 0); x < Math.min(W - 1, cx + rx * 2); x++) {
      const i = y * W + x; if (!wet[i]) continue; const d = ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2; h[i] += a * (1 - d) * Math.exp(-d);      // 中間凹、旁邊凸，總水量不變
    }
  }

  height(u, v) { const x = clamp((u * this.W) | 0, 0, this.W - 1), y = clamp(this.row(v) | 0, 0, this.H - 1); return this.h[y * this.W + x]; }

  step(dt) {
    const { W, h, v, wet, cells, ax, az } = this, damp = Math.exp(-dt * 0.75);
    for (const i of cells) {
      const y = (i / W) | 0, c = h[i], l = wet[i - 1] ? h[i - 1] : c, r = wet[i + 1] ? h[i + 1] : c, a = wet[i - W] ? h[i - W] : c, b = wet[i + W] ? h[i + W] : c;
      v[i] = (v[i] + dt * (ax[y] * (l + r - 2 * c) + az[y] * (a + b - 2 * c))) * damp;
    }
    for (const i of cells) h[i] = clamp((h[i] + v[i] * dt) * 0.9992, -0.6, 0.6);
  }

  pack() {
    const { W, h, wet, cells, pix, hx, hz } = this;
    for (const i of cells) {
      const y = (i / W) | 0, c = h[i]; pix[i * 4 + 2] = clamp(128 + c * 255, 0, 255); const gx = ((wet[i + 1] ? h[i + 1] : c) - (wet[i - 1] ? h[i - 1] : c)) / (2 * hx[y]), gz = ((wet[i - W] ? h[i - W] : c) - (wet[i + W] ? h[i + W] : c)) / (2 * hz[y]);
      pix[i * 4] = clamp(128 + gx * 300, 0, 255); pix[i * 4 + 1] = clamp(128 + gz * 300, 0, 255);
    }
  }
}

export class BattleStageBG {
  constructor(stageElement, options = {}) {
    this.stage = stageElement;
    let assets = options.assets; if (!assets) { try { assets = new URL('assets/', HERE).href; } catch { assets = './assets/'; } }
    this.assets = typeof assets === 'string' && !assets.endsWith('/') ? assets + '/' : assets;   // 資料夾路徑，或 { 檔名: 網址 }
    const make = (tag, cls) => { const e = document.createElement(tag); e.className = cls; e.setAttribute('aria-hidden', 'true'); return e; };
    this.root = make('div', 'stage-bg-root');
    this.imgLayer = make('div', 'stage-bg-image');
    this.glCanvas = make('canvas', 'stage-bg-scene');
    this.canvas = make('canvas', 'stage-bg-canvas');
    this.vignette = make('div', 'stage-bg-vignette');
    this.front = make('canvas', 'stage-bg-front');   // 畫在角色前面的近景粒子
    this.root.append(this.imgLayer, this.glCanvas, this.canvas, this.vignette);
    this.stage.prepend(this.root);
    this.stage.append(this.front);
    this.ctx = this.canvas.getContext('2d');
    this.fctx = this.front.getContext('2d');

    this.arena = 'volcano';
    this.time = 0;
    this.width = this.height = 0;
    this.dpr = 1;
    this.camTarget = { x: 0, y: 0 };
    this.cam = { x: 0, y: 0 };
    this.particles = [];
    this.sparks = [];
    this.bolts = [];
    this.flash = [0, 0, 0];
    this.flashJobs = [];
    this.nextThunder = 1.2;
    this.nextMeteor = 3;
    this.burstPower = 0;
    this.scenes = {};
    this.programs = {};

    this._motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    this._initGL();
    this._onLost = (e) => { e.preventDefault(); this.scenes = {}; this.programs = {}; this.gl = null; this.glCanvas.style.opacity = 0; this._retry(); };
    this._onBack = () => { clearTimeout(this._redo); this._initGL(); this.setArena(this.arena, this.poster); };
    this.glCanvas.addEventListener('webglcontextlost', this._onLost);
    this.glCanvas.addEventListener('webglcontextrestored', this._onBack);

    for (const c of [this.canvas, this.front]) c.addEventListener('contextrestored', () => { this.dpr = 0; this.resize(); }); // 畫布被系統收回再還來時，比例會被重設

    this._loop = this._loop.bind(this);
    this.resize();
    this._observer = new ResizeObserver(() => this.resize());
    this._observer.observe(this.stage);
    this.seen = true;
    this._view = window.IntersectionObserver && new IntersectionObserver((e) => { this.seen = e[e.length - 1].isIntersecting; });
    this._view?.observe(this.stage); // 滑出畫面就先不畫
    this.lastTime = performance.now();
    this._frame = requestAnimationFrame(this._loop);
  }

  /**
   * 切換場地
   * @param {'volcano'|'stadium'|'cosmic'|'forest'|'canal'} arenaType
   * @param {string|null} imageUrl - 靜態圖（可選）。動態圖層載入前，或瀏覽器不支援 WebGL 時顯示
   */
  setArena(arenaType, imageUrl = null) {
    this.arena = FILES[arenaType] ? arenaType : 'volcano';
    this.poster = imageUrl;
    this.particles = [];
    this.sparks = [];
    this.bubbles = [];
    this.splashes = [];
    this.gulls = null;
    this.gust = 0;
    this.bolts = [];
    this.flashJobs = [];
    this.flash = [0, 0, 0];
    this.nextThunder = 1.2;
    this.burstPower = 0;
    this.imgLayer.style.backgroundImage = imageUrl ? `url("${imageUrl}")` : FALLBACK[this.arena];
    this._seedParticles();
    this.glCanvas.style.opacity = this.scenes[this.arena]?.ready ? 1 : 0;
    return this._load(this.arena);
  }

  setCameraFocus(nx = 0, ny = 0) {
    this.camTarget.x = clamp(nx, -1, 1);
    this.camTarget.y = clamp(ny, -1, 1);
  }

  /** 鏡頭遠近：fn(毫秒) 回傳放大倍率（1 是平常，不能小於 1，會露邊），ms 毫秒後回到平常 */
  zoomBy(fn, ms) { this._zoom = { fn, ms, t0: performance.now() }; }

  /** 立刻觸發一次大動作，x 是落雷的水平位置（0 ~ 1，可省略） */
  burst(x) {
    const soft = this.arena === 'snow' || this.arena === 'desert';
    if (soft) { this.from = [this.burstPower, this.gust]; this.since = 0; }      // 這兩個場景用 0.2 秒升到最強，不會一格就跳到底
    else this.burstPower = 1;
    if (this.arena === 'stadium') this._strike(x, true);
    if (this.arena === 'volcano') { this._lavaBlobs(46, 1.35); if (this.lava) for (const [u, v, r, q] of this.lava.feet) this.lava.splash(u, v, r * 3, 0.07 * q, 0.2); }
    const water = this.scenes[this.arena]?.water;
    if (this.arena === 'forest') {
      this.gust = 1; for (let i = 0; i < 26; i++) this._leaf(true);
      if (water) for (const [u, v, s, d] of [[0.44, 0.625, 0.085, 0], [0.52, 0.640, 0.10, 0.10], [0.58, 0.638, 0.085, 0.18], [0.375, 0.640, 0.075, 0.22]]) this._splash(u, v, s, d, 0.25);
    }
    if (this.arena === 'snow') { for (let i = 0; i < 4; i++) this._clump(14); }
    if (this.arena === 'canal') {
      this._surge = 1;      // 衝擊波從廣場中間往外，近的水先噴、遠的後噴
      this.gust = 1; for (const [u, v, s, d] of [[0.40, 0.625, 0.13, 0.02], [0.52, 0.630, 0.16, 0], [0.63, 0.625, 0.13, 0.05], [0.33, 0.585, 0.09, 0.16], [0.70, 0.580, 0.09, 0.2], [0.030, 0.735, 0.15, 0.22], [0.972, 0.735, 0.15, 0.26], [0.17, 0.955, 0.25, 0.2], [0.38, 0.965, 0.22, 0.12], [0.62, 0.965, 0.22, 0.14], [0.84, 0.955, 0.25, 0.24], [0.03, 0.90, 0.24, 0.34], [0.975, 0.90, 0.24, 0.36]]) { this._splash(u + rand(-0.02, 0.02), v + rand(-0.006, 0.006), s * rand(0.8, 1.25), d + rand(0, 0.07), 0.6); this._splash(u + rand(0.03, 0.055) * (Math.random() < 0.5 ? -1 : 1), v + rand(-0.008, 0.008), s * rand(0.35, 0.6), d + rand(0.05, 0.25), 0.2); }
    }
  }

  resize() {
    const w = this.stage.clientWidth, h = this.stage.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, this.maxScale || 2.25); // 2.25 倍肉眼看不出差別，比 3 倍少畫四成多
    if (!w || !h || (w === this.width && h === this.height && dpr === this.dpr)) return;
    this.width = w; this.height = h; this.dpr = dpr;
    for (const c of [this.canvas, this.front]) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0); c.getContext('2d').imageSmoothingQuality = 'high'; }
    const k = Math.min(dpr, 1920 / w, w > 700 ? 1.5 : 3); // 手機畫面小，用滿螢幕解析度才不會糊；電腦大畫面維持 1.5 省效能
    // Safari 核心的 3D 畫布一改大小就可能整個不見（降解析度、轉方向時）。所以大小只定一次，之後只改畫在左下角多大一塊，再用 CSS 放大到滿
    if (!this.buf) {
      const W = Math.max(w, Math.min(880, Math.max(innerWidth, innerHeight))), H = Math.max(h, innerWidth > 700 ? 340 : 250);
      this.buf = [Math.round(W * k), Math.round(H * k)]; [this.glCanvas.width, this.glCanvas.height] = this.buf; this.glCanvas.style.transformOrigin = '0 100%';
    }
    this.view = [Math.min(this.buf[0], Math.round(w * k)), Math.min(this.buf[1], Math.round(h * k))];
    this.glCanvas.style.transform = `scale(${this.buf[0] / this.view[0]}, ${this.buf[1] / this.view[1]})`;
    const a = w / h / (16 / 9);
    this.wide = this.fit = [Math.min(1, a) / OVERSCAN, Math.min(1, 1 / a) / OVERSCAN];
    this._seedParticles();
    if (this.gl && this.scenes[this.arena]?.ready) this._draw(); // 馬上用新的大小補畫一次
  }

  _retry() { // 恢復失敗時隔 3、6、9… 秒再試，最多 6 次；成功載好場景就重新計算
    if (this.dead || (this.fails = (this.fails || 0) + 1) > 6) return;
    clearTimeout(this._redo); this._redo = setTimeout(() => this._remakeGL(), 3000 * this.fails);
  }

  _remakeGL() { // 顯示中斷後，瀏覽器一直沒有把場景還回來：換一張新畫布重建
    if (this.dead || this.gl) return;
    const old = this.glCanvas, c = this.glCanvas = old.cloneNode(false);
    old.removeEventListener('webglcontextlost', this._onLost); old.removeEventListener('webglcontextrestored', this._onBack);
    c.addEventListener('webglcontextlost', this._onLost); c.addEventListener('webglcontextrestored', this._onBack);
    old.replaceWith(c); this._onBack();
    if (!this.gl) this._retry(); // 瀏覽器還不給新的 3D 畫面
  }

  destroy() {
    this.dead = true; clearTimeout(this._redo);
    cancelAnimationFrame(this._frame);
    this._observer.disconnect();
    this._view?.disconnect();
    this.glCanvas.removeEventListener('webglcontextlost', this._onLost);
    this.glCanvas.removeEventListener('webglcontextrestored', this._onBack);
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    this.root.remove();
    this.front.remove();
    this.stage.style.removeProperty('--bg-floor-x');
    this.stage.style.removeProperty('--bg-floor-y');
  }

  /* ==================== WebGL ==================== */
  _initGL() {
    this.volumes = {}; this.sea = null;
    const gl = this.gl = this.glCanvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!gl) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  _program(arena) {
    if (this.programs[arena]) return this.programs[arena];
    const gl = this.gl, prog = gl.createProgram();
    for (const [type, src] of arena === 'plates' ? [[gl.VERTEX_SHADER, PLATE_VERT], [gl.FRAGMENT_SHADER, PLATE_FRAG]] : arena === 'waves' ? [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, WAVE_FRAG]] : [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG[arena]]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`${arena}: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(prog, s);
    }
    if (arena !== 'plates') gl.bindAttribLocation(prog, 0, 'p');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    const u = {};
    for (const n of ['uSky', 'uGround', 'uMap', 'uA', 'uB', 'uC', 'uT', 'uPulse', 'uBurst', 'uCam', 'uFit', 'uBolt', 'uBoltI', 'uFlash', 'uFluid', 'uPlates', 'uStream', 'uBoat', 'uTrim', 'uLine', 'uWakes', 'uWinds', 'uFall', 'uFlag', 'uBlow', 'uSince', 'uW', 'uSize']) u[n] = gl.getUniformLocation(prog, n);
    return (this.programs[arena] = { prog, u });
  }

  async _load(arena) {
    if (!this.gl || this.scenes[arena]) return;
    const scene = this.scenes[arena] = { tex: {}, ready: false };
    const url = (f) => (typeof this.assets === 'string' ? this.assets + f : this.assets[f]);
    const pic = async (f) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = url(f); try { await im.decode(); } catch { throw new Error(`讀不到圖片 ${String(url(f)).slice(0, 200)}`); } return im; };
    const data = async (f) => { const r = await fetch(url(f)); if (!r.ok) throw new Error(`讀不到資料 ${String(url(f)).slice(0, 200)}（${r.status}）`); return r.json(); };
    try {
      const images = await Promise.all(SLOTS.map(async (slot) => {
        const f = FILES[arena][slot]; return f ? pic(f) : null;
      }));
      scene.img = Object.fromEntries(await Promise.all(Object.entries(FILES[arena].img ?? {}).map(async ([k, f]) => [k, await pic(f)])));
      const { waves, fall, motion, vol = {} } = FILES[arena], [wv, fl, ...vols] = await Promise.all([waves && data(waves), fall && pic(fall), ...Object.values(vol).map(([f]) => pic(f))]);
      if (motion) this.motion ??= await data(motion);
      if (this.dead || !this.gl || this.scenes[arena] !== scene) return;
      if (wv) this.sea ??= this._initSea(wv);
      if (fl) scene.fall = this.volumes[fall] ??= this._volume(fl, 128, 96, 8, 6, false);
      scene.vol = Object.entries(vol).map(([k, [f, ...size]], i) => [k, this.volumes[f] ??= this._volume(vols[i], ...size, false)]);
      const gl = this.gl;
      this._program(arena);
      images.forEach((im, i) => {
        const slot = SLOTS[i]; if (!im) return;
        const ids = slot === 'map' && arena === 'cosmic';   // 浮空島編號圖不能內插
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, scene.tex[slot] = gl.createTexture());
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, slot === 'ground' || (slot === 'a' && (arena === 'volcano' || arena === 'canal' || arena === 'desert')));
        gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const strip = (slot === 'a' && arena !== 'canal' && arena !== 'desert') || slot === 'b';          // 連續圖不用 mipmap，格子之間才不會互相滲色
        if (!ids && !strip) gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, ids ? gl.NEAREST : strip ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, ids ? gl.NEAREST : gl.LINEAR);
      });
      if (arena === 'volcano') { this.lava ??= new LavaSim(images[SLOTS.indexOf('map')]); this._initLava(scene); }
      if (WATER[arena]) {
        const w = scene.water = new WaterSim(images[SLOTS.indexOf('map')], WATER[arena]);
        gl.bindTexture(gl.TEXTURE_2D, scene.ripple = gl.createTexture()); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w.W, w.H, 0, gl.RGBA, gl.UNSIGNED_BYTE, w.pix);
        for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        if (arena === 'canal') scene.boats = BOATS.map((b, i) => this._newBoat(b, i));
      }
      if (gl.isContextLost()) throw new Error('載入途中顯示中斷');
      scene.ready = true; this.fails = 0;
      if (this.arena === arena) { this._draw(); this.glCanvas.style.opacity = 1; }
    } catch (err) {
      if (this.scenes[arena] === scene) delete this.scenes[arena];
      if (this.arena === arena && (!this.gl || this.gl.isContextLost())) { this.gl = null; this._retry(); }
      console.error(`[BattleStageBG] ${arena} 載入失敗，先用漸層底色代替。請確認 assets 資料夾的位置：目前是 ${typeof this.assets === 'string' ? this.assets : '自訂對照表'}`, err);
    }
  }

  /** 水面的波：資料來自 Blender 海洋模擬（風浪）和船波公式（船浪） */
  _initSea(d) {
    const gl = this.gl, N = 256, float = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    const list = [[d.A, d.sizeA], [d.B, d.sizeB]].flatMap(([w, size]) => w.map(([x, y, a, p]) => { const kx = TAU * x / size, ky = TAU * y / size, k = Math.hypot(kx, ky); return { x, y, a, p, kx, ky, w: Math.sqrt(9.81 * k * Math.tanh(k * d.depth)) }; }));      // 每條波的頻率：ω² = g·k·tanh(k·水深)
    const tex = [0, 1].map(() => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 9, float ? gl.RGBA16F : gl.RGBA8, N, N);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.REPEAT], [gl.TEXTURE_WRAP_T, gl.REPEAT], [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return t;
    });
    const fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); tex.forEach((t, i) => gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0));
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.bindFramebuffer(gl.FRAMEBUFFER, null); this._program('waves');
    return { tex, fbo, N, list, split: d.A.length, size: [d.sizeA, d.sizeB], data: new Float32Array(256) };
  }

  /** 每一幀重算整片水面，所以沒有「一秒幾格」的跳動 */
  _drawSea() {
    const gl = this.gl, s = this.sea, { prog, u } = this._program('waves');
    const big = this._swellGain(); s.list.forEach((w, i) => s.data.set([w.x, w.y, i < s.split ? w.a * big : w.a, (w.p - w.w * this.time) % TAU], i * 4));
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo); gl.viewport(0, 0, s.N, s.N); gl.useProgram(prog); gl.uniform4fv(u.uW, s.data); gl.uniform3f(u.uSize, ...s.size, s.split); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0); for (const t of s.tex) { gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D); }
  }

  /** burst() 之後長浪變高，再慢慢平息 */
  _swellGain() { return this.arena === 'canal' ? 1 + (this.swell || 0) : 1; }

  /** 水面某一點現在的高度（公尺），和畫面用的是同一組波 */
  _seaLevel(x, z, feel, out = {}) {
    const big = this._swellGain(), split = this.sea.split; let h = 0, push = 0, tip = 0; this.sea.list.forEach((w, i) => { const a = i < split ? w.a * big : w.a, t = w.kx * x + w.ky * z - w.w * this.time + w.p, c = a * Math.cos(t); h += c; if (feel) { push += c * feel[i][0]; tip -= a * Math.sin(t) * feel[i][1]; } });
    out.push = push; out.tip = tip; return h;
  }

  /** 把排成格子的連續圖疊成立體貼圖，第三軸是時間。pair：左半張放 R、右半張放 G */
  _volume(im, w, h, cols, rows, pair) {
    const gl = this.gl, n = cols * rows, c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0); const src = x.getImageData(0, 0, c.width, c.height).data, ch = pair ? 2 : 4, out = new Uint8Array(w * h * n * ch), W = c.width;
    for (let f = 0, o = 0; f < n; f++) { const ox = (f % cols) * w, oy = ((f / cols) | 0) * h; for (let y = 0; y < h; y++) for (let i = 0; i < w; i++) { const a = ((oy + y) * W + ox + i) * 4; out[o++] = src[a]; if (pair) out[o++] = src[a + W * 2]; else { out[o++] = src[a + 1]; out[o++] = src[a + 2]; out[o++] = 255; } } }
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_3D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage3D(gl.TEXTURE_3D, 0, pair ? gl.RG8 : gl.RGBA8, w, h, n, 0, pair ? gl.RG : gl.RGBA, gl.UNSIGNED_BYTE, out); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    if (pair) gl.generateMipmap(gl.TEXTURE_3D); const edge = pair ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, edge], [gl.TEXTURE_WRAP_T, edge], [gl.TEXTURE_WRAP_R, gl.REPEAT], [gl.TEXTURE_MIN_FILTER, pair ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    return t;
  }

  /** 模擬結果要用的貼圖：流速和溫度、硬殼、山坡 */
  _initLava(scene) {
    const gl = this.gl, L = this.lava, tex = (w, h, linear = true) => {
      const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    };
    const s = scene.sim = { fluid: tex(L.W, L.H), stream: tex(L.n, 1), size: [1920, 324] };
    s.plates = tex(...s.size); s.fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, s.plates, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    s.vao = gl.createVertexArray(); gl.bindVertexArray(s.vao); s.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
    gl.bufferData(gl.ARRAY_BUFFER, L.inst.byteLength, gl.DYNAMIC_DRAW);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16); gl.vertexAttribDivisor(i, 1); }
    gl.bindVertexArray(null); this._program('plates');
  }

  _drawLava(scene, u) {
    const gl = this.gl, L = this.lava, s = scene.sim; L.pack();
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    [[s.fluid, L.W, L.H, L.pix, u.uFluid], [s.stream, L.n, 1, L.spix, u.uStream], [s.plates, 0, 0, null, u.uPlates]].forEach(([t, w, h, data, loc], i) => {
      gl.activeTexture(gl.TEXTURE6 + i); gl.bindTexture(gl.TEXTURE_2D, data ? t : null);
      if (data) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, data);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, s.fbo); gl.viewport(0, 0, ...s.size); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this._program('plates').prog); gl.bindVertexArray(s.vao); gl.bindBuffer(gl.ARRAY_BUFFER, s.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, L.inst);
    gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, L.plates.length);
    gl.disable(gl.BLEND); gl.bindVertexArray(null); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(this._program('volcano').prog); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, s.plates);
    gl.uniform1i(u.uFluid, 6); gl.uniform1i(u.uStream, 7); gl.uniform1i(u.uPlates, 8);
  }

  _draw() {
    const gl = this.gl, scene = this.scenes[this.arena];
    if (!gl || !scene?.ready || !this.fit) return;
    const { prog, u } = this._program(this.arena);
    if (scene.sim) this._drawLava(scene, u);
    if (scene.water) this._drawSea();
    gl.viewport(0, 0, ...this.view);
    gl.useProgram(prog);
    SLOTS.forEach((slot, i) => {
      if (!scene.tex[slot]) return;
      gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, scene.tex[slot]);
      gl.uniform1i(u['u' + slot[0].toUpperCase() + slot.slice(1)], i);
    });
    if (scene.water) {
      const w = scene.water; w.pack(); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, scene.ripple); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w.W, w.H, gl.RGBA, gl.UNSIGNED_BYTE, w.pix); gl.uniform1i(u.uFluid, 6);
      [[gl.TEXTURE_2D, this.sea.tex[0], u.uWakes], [gl.TEXTURE_2D, this.sea.tex[1], u.uWinds], [gl.TEXTURE_3D, scene.fall, u.uFall]].forEach(([kind, t, loc], i) => { if (!t || !loc) return; gl.activeTexture(gl.TEXTURE9 + i); gl.bindTexture(kind, t); gl.uniform1i(loc, 9 + i); });
      if (scene.boats) for (const [k, loc] of [['at', u.uBoat], ['trim', u.uTrim], ['line', u.uLine]]) gl.uniform4fv(loc, scene.boats.flatMap((b) => b[k]));
    }
    scene.vol?.forEach(([k, t], i) => { gl.activeTexture(gl.TEXTURE12 + i); gl.bindTexture(gl.TEXTURE_3D, t); gl.uniform1i(u[k], 12 + i); });
    gl.uniform1f(u.uT, this.time + 40);
    gl.uniform1f(u.uPulse, this.arena === 'desert' ? this.flagTime || 0 : this.pulse || 0);
    gl.uniform1f(u.uBurst, this.burstPower);
    if (u.uBlow) gl.uniform1f(u.uBlow, this.blow || 0);
    if (u.uSince) gl.uniform1f(u.uSince, this.since ?? 99);
    gl.uniform2f(u.uCam, this.cam.x * PAN[0], this.cam.y * PAN[1]);
    gl.uniform2f(u.uFit, this.fit[0], this.fit[1]);
    if (this.arena === 'stadium') {
      const b = new Float32Array(12), c = new Float32Array(12);
      this.bolts.slice(0, 3).forEach((o, i) => { b.set([o.x, o.y, o.size, o.id], i * 4); c.set([...o.color, o.power], i * 4); });
      gl.uniform4fv(u.uBolt, b); gl.uniform4fv(u.uBoltI, c); gl.uniform3fv(u.uFlash, this.flash);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  /** 原圖座標（0~1）換算成舞台像素，depth 0 = 不受鏡頭影響，1 = 地面 */
  _toStage(u, v, depth = 1) {
    return [((u - this.cam.x * PAN[0] * depth - 0.5) / this.fit[0] + 0.5) * this.width, ((v - this.cam.y * PAN[1] * depth - 0.5) / this.fit[1] + 0.5) * this.height];
  }

  /* ==================== 主迴圈 ==================== */
  _loop(now) {
    this._frame = requestAnimationFrame(this._loop);
    if (!this.seen || now - this.lastTime < 1000 / (this.fps || 60) - 5) return;
    const calm = this._motion.matches;
    const dt = clamp((now - this.lastTime) / 1000, 0, 0.05) * (calm ? 0.35 : 1);
    this.lastTime = now;
    if (this.fit) this._update(dt, calm);
  }

  _update(dt, calm = false) {
    this.time += dt;
    const t = this.time, ease = 1 - Math.exp(-dt * 3.5);
    this.cam.x += (this.camTarget.x + Math.sin(t * 0.45) * 0.18 - this.cam.x) * ease;
    this.cam.y += (this.camTarget.y + Math.cos(t * 0.35) * 0.12 - this.cam.y) * ease;
    if (this._zoom) { const o = this._zoom, a = performance.now() - o.t0, z = a < o.ms ? Math.max(1, o.fn(a)) : 1; this.fit = this.wide.map((v) => v / z); if (z === 1 && a >= o.ms) this._zoom = null; }
    this.burstPower *= Math.exp(-dt * 1.7);
    if (this.burstPower < 0.004) this.burstPower = 0;
    const soft = (this.arena === 'snow' || this.arena === 'desert') && this.since < 6;
    if (soft) { const a = this.since += dt, k = clamp(a / 0.2, 0, 1), s = k * k * (3 - 2 * k), p = Math.exp(-1.7 * a); this.burstPower = p < 0.004 ? 0 : p * (this.from[0] * (1 - s) + s); }
    const px = (-this.cam.x * PAN[0] / this.fit[0]) * this.width, py = (-this.cam.y * PAN[1] / this.fit[1]) * this.height;
    this.stage.style.setProperty('--bg-floor-x', `${px.toFixed(2)}px`);
    this.stage.style.setProperty('--bg-floor-y', `${py.toFixed(2)}px`);
    this.imgLayer.style.transform = `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(1.04)`;

    // 岩漿噴泉的 8 格亮度，帶動整個場景的火光
    const f = ((t + 40) / FOUNTAIN_TIME % 1) * 8, i = Math.floor(f), k = f - i;
    this.pulse = FOUNTAIN_POWER[i] * (1 - k) + FOUNTAIN_POWER[(i + 1) % 8] * k + this.burstPower * 0.7;
    if (this.arena === 'volcano' && i === 3 && this._lastStep !== 3) this._lavaBlobs(14, 1);
    this._lastStep = i;
    if (this.arena === 'volcano' && this.lava) { this._lavaClock = Math.min((this._lavaClock || 0) + dt, 0.07); while (this._lavaClock >= 1 / 60) { this.lava.step(1 / 60, this.pulse, this.burstPower); this._lavaClock -= 1 / 60; } }
    if (this.arena === 'stadium') this._thunder(dt, calm);
    this.gust *= Math.exp(-dt * 0.9); if (soft) { const a = this.since, k = clamp(a / 0.3, 0, 1), s = k * k * (3 - 2 * k); this.gust = Math.exp(-0.9 * a) * (this.from[1] * (1 - s) + s); }
    this.blow = (this.blow || 0) + dt * (1 + 2.6 * this.burstPower);
    this.flagTime = ((this.flagTime || 0) + dt * (1 + 1.6 * this.gust)) % 6;      // 風大時布旗甩得比較快
    const scene = this.scenes[this.arena];
    if (scene?.water) { this._waterClock = Math.min((this._waterClock || 0) + dt, 0.07); while (this._waterClock >= 1 / 60) { scene.water.step(1 / 60); this._waterClock -= 1 / 60; } }
    this._surge = (this._surge || 0) * Math.exp(-dt / 4); this.swell = (this.swell || 0) + (this._surge * 1.5 - (this.swell || 0)) * (1 - Math.exp(-dt * 1.4));
    if (scene?.boats && dt > 1e-4) this._stepBoats(scene, Math.min(dt, 0.05));      // 每一幀都算，高更新率螢幕上才一樣順
    this._draw();

    this.ctx.clearRect(0, 0, this.width, this.height);
    this.fctx.clearRect(0, 0, this.width, this.height);
    if (calm) return;
    if (this.arena === 'volcano') this._embers(dt, px, py);
    else if (this.arena === 'stadium') this._rain(dt, px, py);
    else if (this.arena === 'forest') this._forest(dt, px, py);
    else if (this.arena === 'canal') this._canal(dt, px, py);
    else if (this.arena === 'snow') this._snow(dt, px, py);
    else if (this.arena === 'desert') this._sand(dt, px, py);
    else this._stardust(dt, px, py);
  }

  /* ==================== 閃電 ==================== */
  _strike(x, big = false) {
    const down = big || Math.random() < 0.55, id = down ? Math.floor(rand(0, 4)) : 4 + Math.floor(rand(0, 4));
    const purple = id % 4 > 1;
    this.bolts.unshift({
      id, x: x ?? rand(0.26, 0.74), y: down ? rand(-0.01, 0.05) : rand(0.09, 0.2), size: down ? (big ? 0.42 : rand(0.26, 0.36)) : rand(0.24, 0.34),
      color: purple ? [0.62, 0.38, 1] : [0.28, 0.6, 1], age: 0, power: 0, gain: big ? 1.15 : down ? 0.85 : 0.6,
    });
    this.bolts.length = Math.min(this.bolts.length, 3);
  }

  _thunder(dt, calm) {
    this.nextThunder -= dt;
    if (this.nextThunder <= 0) {
      this.nextThunder = rand(1.6, 4.2);
      if (Math.random() < 0.5) this.flashJobs.push({ zone: Math.floor(rand(0, 3)), age: 0 });   // 原圖的閃電
      else this._strike();
    }
    // 先亮一下、暗掉、再亮一次後慢慢消失；每秒最多閃兩次，避免太刺眼
    const curve = (a) => (a < 0.05 ? a / 0.05 : a < 0.15 ? 1 - (a - 0.05) * 6.5 : a < 0.22 ? 0.35 + (a - 0.15) * 8.5 : 0.95 * Math.exp(-(a - 0.22) * 5.5));
    const soft = calm ? 0.25 : 1;
    for (const b of this.bolts) { b.age += dt; b.power = curve(b.age) * b.gain * soft; }
    this.bolts = this.bolts.filter((b) => b.age < 1.2);
    this.flash = [0, 0, 0];
    for (const j of this.flashJobs) { j.age += dt; this.flash[j.zone] = Math.max(this.flash[j.zone], curve(j.age) * soft); }
    this.flashJobs = this.flashJobs.filter((j) => j.age < 1.2);
  }

  /* ==================== 冰湖：雪花 ==================== */
  /** 雪花受的力：重力和空氣阻力平衡後等速落下，風和小渦流帶著它左右飄。近的大、快、清楚 */
  _snow(dt, px, py) {
    const { width: w, height: h, time: t } = this, S = Math.sqrt(h / 250), wind = 16 + 12 * Math.sin(t * 0.31) + 8 * Math.sin(t * 0.83 + 1) + this.gust * 330;
    for (const p of this.particles) {
      const d = p.depth, vt = (16 + 40 * d * d) * p.rate * S, sway = Math.sin(t * 1.3 * p.rate + p.phase) * 11 + Math.sin(t * 2.9 * p.rate + p.phase * 2.3) * 4;
      p.vx = (p.vx ?? 0) + ((wind * (0.35 + 0.65 * d) + sway * d) * S - (p.vx ?? 0)) * Math.min(1, dt * (3.2 - 1.6 * d));       // 大片的慣性大，跟風比較慢
      p.x += p.vx * dt; p.y += (vt + this.gust * 26 * Math.sin(t * 4 + p.phase)) * dt;
      if (p.y > h + 8) { p.y = -8; p.x = rand(-0.1, 1) * w; } if (p.x > w + 10) p.x -= w + 20; else if (p.x < -10) p.x += w + 20;
      const x = p.x + px * d, y = p.y + py * d, r = (0.55 + 1.75 * d * d) * S * (p.big ? 1.5 : 1), c = p.big ? this.fctx : this.ctx, a = (0.35 + 0.55 * d) * (p.big ? 0.62 : 1);
      const go = Math.hypot(p.vx, vt), long = clamp(go * 0.012 / S, 1, 4.5);      // 快的時候沿著行進方向拉長
      c.save(); c.translate(x, y); c.rotate(Math.atan2(vt, p.vx)); c.globalAlpha = a; c.drawImage(this._flake(), -r * long * 1.9, -r * 1.9, r * long * 3.8, r * 3.8); c.restore();
    }
    // 樹枝上的積雪太重就滑下來，散成雪粉
    this._nextClump = (this._nextClump ?? 2.5) - dt; if (this._nextClump <= 0) { this._nextClump = rand(4, 8); this._clump(); }
    const H = h / this.fit[1], c = this.ctx;
    for (const s of this.sparks) {
      s.age += dt; if (s.age < 0) continue; const k = Math.exp(-dt * (0.7 + 0.0032 / s.r)); s.vy = (s.vy + 0.62 * dt) * k; s.vx += (wind * 0.0016 - s.vx) * (1 - k); s.u += s.vx * dt * 0.5625; s.v += s.vy * dt;
      if (s.v > s.floor) { s.v = s.floor; s.vy *= -0.12; s.vx *= 0.4; s.age = Math.max(s.age, s.life - 0.35); }
      const [x, y] = this._toStage(s.u, s.v), f = clamp((s.life - s.age) / 0.6, 0, 1); c.globalAlpha = f * s.a; const r = s.r * H * (1 + (1 - f) * 0.8) * 1.7; c.drawImage(this._flake(), x - r, y - r, r * 2, r * 2);
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life); c.globalAlpha = 1; this.fctx.globalAlpha = 1;
  }

  /** 一片雪：中間實、邊緣柔，只畫一次 */
  _flake(rgb = '244,251,255') {
    this._flakes ??= {}; if (this._flakes[rgb]) return this._flakes[rgb]; const c = this._flakes[rgb] = document.createElement('canvas'); c.width = c.height = 48; const x = c.getContext('2d'), g = x.createRadialGradient(24, 24, 0, 24, 24, 24);
    for (const [at, a] of [[0, 1], [0.38, 0.95], [0.58, 0.5], [0.8, 0.13], [1, 0]]) g.addColorStop(at, `rgba(${rgb},${a})`); x.fillStyle = g; x.fillRect(0, 0, 48, 48); return c;
  }

  _clump(n = 18) {
    const [u, v] = [[0.075, 0.245], [0.118, 0.30], [0.040, 0.30], [0.150, 0.27], [0.835, 0.26], [0.885, 0.33], [0.862, 0.21]][Math.floor(rand(0, 7))];
    for (let i = 0; i < n; i++) this.sparks.push({ u: u + rand(-0.016, 0.016), v: v + rand(-0.006, 0.006), vx: rand(-0.02, 0.02), vy: rand(0, 0.05), r: 0.0012 + 0.0038 * Math.random() ** 2, a: rand(0.55, 0.95), age: -rand(0, 0.22), life: rand(1.6, 2.6), floor: 0.485 + rand(0, 0.03) });
  }

  /* ==================== 沙漠神殿：火星和風沙 ==================== */
  _sand(dt, px, py) {
    const { width: w, height: h, time: t } = this, S = Math.sqrt(h / 250), c = this.ctx, H = h / this.fit[1], wind = 34 + 16 * Math.sin(t * 0.37) + 10 * Math.sin(t * 0.97 + 2) + this.gust * 520;
    // 火星：熱空氣把它往上帶，離開火以後變冷、變暗，被風吹走
    const BOWL = [[0.0856, 0.60, 1], [0.2288, 0.592, 0.7], [0.7755, 0.592, 0.7], [0.9145, 0.60, 1]];
    for (const [u, v, k] of BOWL) if (Math.random() < dt * 5 * k * (1 + this.gust * 6)) this.sparks.push({ u: u + rand(-0.012, 0.012) * k, v: v - 0.03, vx: rand(-0.02, 0.02), vy: -rand(0.12, 0.24) * k, r: rand(0.0010, 0.0022) * k, age: 0, life: rand(0.9, 1.9), ph: rand(0, TAU) });
    c.globalCompositeOperation = 'lighter';
    for (const s of this.sparks) {
      s.age += dt; const f = s.age / s.life, T = 1 - f; s.vy += (-0.10 * T + 0.05 * f) * dt; s.vx += ((wind * 0.0011 * f + Math.sin(t * 7 + s.ph) * 0.035) - s.vx) * Math.min(1, dt * 2.4); s.u += s.vx * dt; s.v += s.vy * dt;
      const [x, y] = this._toStage(s.u, s.v), r = s.r * H; c.globalAlpha = T * (0.7 + 0.3 * Math.sin(t * 23 + s.ph)); c.fillStyle = T > 0.6 ? '#ffd98a' : T > 0.3 ? '#ff9a3c' : '#d2451a'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.globalAlpha *= 0.25; c.beginPath(); c.arc(x, y, r * 2.8, 0, TAU); c.fill();
    }
    this.sparks = this.sparks.filter((s) => s.age < s.life); c.globalCompositeOperation = 'source-over';
    // 空氣中的沙塵，在夕陽裡發亮
    for (const p of this.particles) {
      const d = p.depth, goal = wind * (0.3 + 0.9 * d) * p.rate * S; p.vx = (p.vx ?? goal) + (goal - (p.vx ?? goal)) * Math.min(1, dt * 2.6);
      p.x += p.vx * dt; p.y += (Math.sin(t * 1.1 * p.rate + p.phase) * 7 + Math.sin(t * 2.7 + p.phase * 3) * 3 - 1.5) * S * dt; if (p.x > w + 14) { p.x = -14; p.y = rand(0.15, 1) * h; } if (p.y < -5) p.y += h + 10; else if (p.y > h + 5) p.y -= h + 10;
      const x = p.x + px * d, y = p.y + py * d, r = (0.45 + 0.95 * d * d) * S, long = clamp(p.vx * 0.016 / S, 1, 9), g = p.big ? this.fctx : c; g.globalAlpha = (0.20 + 0.42 * d) * (0.65 + 0.35 * Math.sin(t * 2 * p.rate + p.phase)) * (p.big ? 0.7 : 1); g.drawImage(this._flake('255,220,156'), x - r * long * 2, y - r * 1.5, r * long * 4, r * 3);
    }
    c.globalAlpha = 1; this.fctx.globalAlpha = 1;
  }

  /* ==================== 粒子：depth 0.2（遠）~ 1（近），近的畫在角色前面 ==================== */
  _seedParticles() {
    const { width: w, height: h } = this;
    if (!w || !h) return;
    const area = clamp((w * h) / (1280 * 720), 0.35, 1.6), n = { volcano: 80, stadium: 230, cosmic: 85, forest: 52, canal: 0, snow: 420, desert: 170 }[this.arena] * area;
    this.particles = Array.from({ length: Math.round(n) }, () => {
      const depth = rand(0.2, 1);
      const p = { x: rand(0, w), y: rand(0, h), depth, phase: rand(0, TAU), rate: rand(0.7, 1.4) };
      if (this.arena === 'volcano') p.ash = Math.random() < 0.3;
      if (this.arena === 'stadium') p.x = rand(0, w * 1.2);
      if (this.arena === 'snow' || this.arena === 'desert') p.big = depth > 0.9 && Math.random() < 0.35;      // 少數飄在角色前面
      if (this.arena === 'cosmic') p.color = Math.random() > 0.45 ? '199,125,255' : '100,233,255';
      return p;
    });
  }

  /** 從火山口噴出熔岩塊。單位是畫面高度，x 左右、y 往上、z 往鏡頭 */
  _lavaBlobs(n, power) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU), out = Math.sqrt(Math.random()) * 0.115 * power, r = 0.0011 + 0.0026 * Math.random() ** 2;
      this.sparks.push({ x: rand(-0.018, 0.018), y: -0.012, z: 0, vx: Math.cos(a) * out, vz: Math.sin(a) * out, vy: rand(0.17, 0.33) * power, r, T: 1, age: rand(-0.45, 0), g: 0.34, far: true });
    }
  }

  /** 河面濺起的熔岩滴，u v 是原圖座標 */
  _splatter(u, v, n, power) {
    for (let i = 0; i < n; i++) { const near = 0.42 + 0.58 * clamp((v - 0.52) / 0.2, 0, 1); this.sparks.push({ u, v, x: 0, y: 0, z: 0, vx: rand(-0.10, 0.10) * power * near, vy: rand(0.10, 0.26) * power * near, vz: rand(-0.05, 0.05) * near, r: rand(0.0010, 0.0030) * near, T: 1, age: 0, g: 0.62 * near }); }
  }

  _stepBlobs(dt) {
    const c = this.ctx, H = this.height / this.fit[1], S = this.sparks, L = this.lava;
    // 瀑布落點持續濺起、河面冒泡
    if (L) {
      for (const [u, v, r, q] of L.feet) if (Math.random() < dt * 4 * q) this._splatter(u + rand(-r, r) * 0.5, v - 0.004, 1, 0.75 + 0.5 * q);
      if (Math.random() < dt * 1.5 && (this.bubbles ??= []).length < 7) { const i = L.cells[(Math.random() * L.cells.length) | 0], y = ((i / L.W) | 0) / L.H * POOL[1] + POOL[0]; if (L.shore[i] > 0.97) this.bubbles.push({ u: (i % L.W + 0.5) / L.W, v: y, r: rand(0.006, 0.013) * (0.42 + 0.58 * clamp((y - 0.52) / 0.2, 0, 1)), age: 0, life: rand(0.7, 1.2) }); }
      for (const b of this.bubbles ?? []) {
        b.age += dt; const f = b.age / b.life, [x, y] = this._toStage(b.u, b.v), r = b.r * H * Math.min(1, f) ** 0.6; c.globalCompositeOperation = 'source-over';
        if (f < 1) {      // 被氣體撐起來的薄膜
          c.fillStyle = '#7a1408'; c.beginPath(); c.ellipse(x, y, r * 1.12, r * 0.42, 0, 0, TAU); c.fill();
          c.fillStyle = f > 0.8 ? '#ff9a2e' : '#e8480f'; c.beginPath(); c.ellipse(x, y, r, r * 0.95, 0, Math.PI, TAU); c.ellipse(x, y, r, r * 0.34, 0, 0, Math.PI); c.fill();
          c.fillStyle = '#ffd873'; c.beginPath(); c.ellipse(x - r * 0.3, y - r * 0.5, r * 0.28, r * 0.16, -0.5, 0, TAU); c.fill();
        } else {
          if (!b.pop) { b.pop = true; L.splash(b.u, b.v, b.r * 2.2, 0.16, 0.8); this._splatter(b.u, b.v, 5, 0.62); }
          const k = (b.age - b.life) / 0.45; c.strokeStyle = `rgba(255,196,92,${Math.max(0, 1 - k)})`; c.lineWidth = r * 0.22 * Math.max(0, 1 - k); c.beginPath(); c.ellipse(x, y, r * (1 + k * 1.6), r * 0.36 * (1 + k * 1.6), 0, 0, TAU); c.stroke();
        }
      }
      this.bubbles = (this.bubbles ?? []).filter((b) => b.age < b.life + 0.45);
    }
    c.globalCompositeOperation = 'source-over'; c.lineCap = 'round';
    for (const s of S) {
      s.age += dt; if (s.age < 0) continue;
      const drag = Math.exp(-dt * 0.0011 / s.r);                      // 小塊受空氣阻力大，也冷得快
      s.T -= dt * (s.down ? 0.42 : 0.16 + 0.0006 / s.r);
      if (!s.stuck) {
        s.vy -= s.g * dt; s.vx *= drag; s.vz *= drag; s.vy *= drag;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        if (s.far) {
          // 火山當成圓錐：碰到坡面會彈一下，再沿著坡滾，慢下來就黏住冷卻
          const R = Math.hypot(s.x, s.z) + 1e-4, k = 0.56, ground = R > 0.056 ? -(R - 0.056) * k : -0.03;
          if (s.y < ground && s.vy < 0.02) {
            if (R <= 0.056) { s.T = -1; continue; }                   // 掉回火山口
            const l = Math.hypot(k, 1), nx = s.x / R * k / l, ny = 1 / l, nz = s.z / R * k / l, vn = s.vx * nx + s.vy * ny + s.vz * nz; s.y = ground;
            if (vn < 0) { const e = s.down ? 1 : 1.28; s.vx -= nx * vn * e; s.vy -= ny * vn * e; s.vz -= nz * vn * e; }
            const f = Math.exp(-dt * (s.down ? 2.6 : 30)); s.vx *= f; s.vy *= f; s.vz *= f; s.down = true;
            if (s.T < 0.25) s.stuck = true;
          }
          if (R > 0.27) s.T = -1;
        } else if (s.y < -s.z * 0.36 && s.vy < 0) { if (L && Math.random() < 0.4) L.splash(s.u + s.x * 0.5625, s.v + s.z * 0.36, 0.012, 0.05, 0.6); s.T = -1; continue; }
      }
      if (s.T <= 0) continue;
      if (s.far && s.z < -0.02 && s.y < 0.01) continue;                // 落在山的背面，看不到
      const [ox, oy] = s.far ? this._toStage(CRATER[0], CRATER[1] + 0.004) : this._toStage(s.u, s.v), x = ox + s.x * H, y = oy - s.y * H + s.z * H * (s.far ? 0.22 : 0.36);
      const T = clamp(s.T, 0, 1), w = s.r * H * 2, tail = s.down ? 0.02 : 0.045, tx = x - s.vx * H * tail, ty = y + s.vy * H * tail, fade = Math.min(1, T * 5);
      c.globalAlpha = fade; c.lineWidth = w * 1.25; c.strokeStyle = T > 0.72 ? '#ff9a2e' : T > 0.55 ? '#d63a0a' : T > 0.3 ? '#8c1c08' : '#3a1410'; c.beginPath(); c.moveTo(tx, ty); c.lineTo(x + 0.01, y); c.stroke();
      if (T > 0.3) { c.lineWidth = w * 0.72; c.strokeStyle = T > 0.72 ? '#ffe08a' : T > 0.5 ? '#ff9a2e' : '#e8480f'; c.beginPath(); c.moveTo(x + (tx - x) * 0.45, y + (ty - y) * 0.45); c.lineTo(x + 0.01, y); c.stroke(); }
    }
    c.globalAlpha = 1; this.sparks = S.filter((s) => s.T > 0); if (this.sparks.length > 260) this.sparks.splice(0, this.sparks.length - 260);
  }
  _embers(dt, px, py) {
    const { width: w, height: h, time: t } = this, k = h / 720;
    this._stepBlobs(dt);
    const c = this.ctx;
    for (const p of this.particles) {
      const d = p.depth, gust = Math.sin(t * 0.5 + p.y * 0.004) * 14;
      const vx = (Math.sin(t * 1.8 * p.rate + p.phase) * 22 + 8 + gust) * d * k, vy = -(p.ash ? 16 : 42) * p.rate * (0.4 + d) * k * (1 + this.burstPower);
      p.x += vx * dt; p.y += vy * dt;
      if (p.y < -12) { p.y = h + 12; p.x = rand(0, w); }
      if (p.x > w + 12) p.x = -12; else if (p.x < -12) p.x = w + 12;
      const g = d > 0.78 ? this.fctx : c, x = p.x + px * d, y = p.y + py * d, r = (p.ash ? 1.7 : 1.35) * (0.35 + d) * k;
      const flick = 0.55 + 0.45 * Math.sin(t * 5 * p.rate + p.phase * 3);
      if (p.ash) {
        g.globalCompositeOperation = 'source-over'; g.fillStyle = `rgba(38,27,25,${0.5 * d})`;
        g.beginPath(); g.ellipse(x, y, r * 1.5, r * 0.8, t * p.rate + p.phase, 0, TAU); g.fill(); continue;
      }
      g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
      g.strokeStyle = `rgba(255,70,10,${0.28 * flick * d})`; g.lineWidth = r * 4.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 0.01, y); g.stroke();
      g.strokeStyle = `rgba(255,${d > 0.6 ? 205 : 140},${d > 0.6 ? 96 : 40},${flick})`; g.lineWidth = r * 1.5;
      g.beginPath(); g.moveTo(x - vx * 0.05, y - vy * 0.05); g.lineTo(x, y); g.stroke();
    }
  }

  _rain(dt, px, py) {
    const { width: w, height: h, time: t } = this, k = h / 720, lit = Math.min(1, this.flash[0] + this.flash[1] + this.flash[2] + this.bolts.reduce((s, b) => s + b.power, 0));
    const wind = -0.2 - 0.05 * Math.sin(t * 0.4), c = this.ctx;
    for (const p of this.particles) {
      const d = p.depth, v = (620 + 900 * d) * p.rate ** 0.3 * k, land = h * (0.70 + 0.32 * d);
      p.y += v * dt; p.x += v * wind * dt;
      if (p.y > land) {
        if (d < 0.8) this.sparks.push({ x: p.x + px * d, y: land, d, age: 0 });
        p.y = rand(-0.25, -0.02) * h; p.x = rand(0, w * 1.25); continue;
      }
      const g = d > 0.8 ? this.fctx : c, len = v * 0.026, x = p.x + px * d, y = p.y + py * d;
      g.lineCap = 'round'; g.lineWidth = (0.45 + 1.15 * d * d) * k;
      g.strokeStyle = `rgba(200,224,255,${(0.10 + 0.24 * d) * (1 + lit)})`;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - len * wind, y - len); g.stroke();
    }
    // 雨滴落地的漣漪
    for (const s of this.sparks) {
      s.age += dt; const a = 1 - s.age / 0.3; if (a <= 0) continue;
      const r = (2 + 11 * s.age / 0.3) * (0.35 + s.d) * k;
      c.strokeStyle = `rgba(205,228,255,${0.36 * a * (1 + lit)})`; c.lineWidth = 0.9 * k;
      c.beginPath(); c.ellipse(s.x, s.y, r, r * 0.3, 0, 0, TAU); c.stroke();
    }
    this.sparks = this.sparks.filter((s) => s.age < 0.3);
  }

  _stardust(dt, px, py) {
    const { width: w, height: h, time: t } = this, k = h / 720;
    for (const p of this.particles) {
      const d = p.depth;
      p.x += Math.sin(t * 0.6 * p.rate + p.phase) * 9 * d * k * dt; p.y -= (8 + 20 * d) * p.rate * k * dt * (1 + 3 * this.burstPower);
      if (p.y < -12) { p.y = h + 12; p.x = rand(0, w); }
      const g = d > 0.8 ? this.fctx : this.ctx, a = (0.25 + 0.75 * Math.abs(Math.sin(t * 1.3 * p.rate + p.phase))) * d, r = (0.5 + 1.5 * d) * k;
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(${p.color},${a * 0.2})`; g.beginPath(); g.arc(p.x + px * d, p.y + py * d, r * 3, 0, TAU); g.fill();
      g.fillStyle = `rgba(235,240,255,${a})`; g.beginPath(); g.arc(p.x + px * d, p.y + py * d, r * 0.75, 0, TAU); g.fill();
    }
    // 偶爾劃過的流星
    this.nextMeteor -= dt;
    if (this.nextMeteor <= 0) { this.nextMeteor = rand(4, 9); this.sparks.push({ x: rand(0.38, 0.58) * w, y: rand(0.01, 0.07) * h, s: Math.random() < 0.5 ? -1 : 1, age: 0 }); }
    const c = this.ctx; c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
    for (const s of this.sparks) {
      s.age += dt; const f = s.age / 0.8; if (f >= 1) continue;
      const x = s.x + s.s * f * w * 0.2, y = s.y + f * h * 0.13, tx = x - s.s * w * 0.07, ty = y - h * 0.0455, g = c.createLinearGradient(tx, ty, x, y);
      g.addColorStop(0, 'rgba(140,170,255,0)'); g.addColorStop(1, `rgba(235,242,255,${Math.sin(f * Math.PI) * 0.9})`);
      c.strokeStyle = g; c.lineWidth = 1.7 * k; c.beginPath(); c.moveTo(tx, ty); c.lineTo(x, y); c.stroke();
    }
    this.sparks = this.sparks.filter((s) => s.age < 0.8);
  }

  /* ==================== 水花、落葉、噴泉、海鷗 ==================== */
  /** 一朵水花：Gemini 畫的 8 格，前後兩格交疊補間。落水時同時把水面壓下去，盪出漣漪 */
  _splash(u, v, size, delay = 0, ripple = 0.06) { if (this.arena === 'canal' && this.scenes.canal?.water?.isWet(u, v) === false) return; this.splashes.push({ u, v, size, age: -delay, life: 0.42 + size * 2.4, ripple, flip: Math.random() < 0.5 ? -1 : 1 }); }

  _drawSplashes(dt) {
    const sc = this.scenes[this.arena], im = sc?.img?.splash, H = this.height / this.fit[1]; if (!sc?.ready) return;
    for (const s of this.splashes) {
      s.age += dt; if (s.age < 0) continue;
      if (s.ripple) { const near = clamp((s.v - sc.water.cfg.hz) * 3, 0.2, 1); sc.water.drop(s.u, s.v, 0.10 + s.ripple * 0.9, -s.ripple * (0.5 + 0.5 * near)); s.ripple = 0; }
      const f = s.age / s.life * 8, i = Math.floor(f); if (i > 7) continue;
      const k = f - i, m = k * k * (3 - 2 * k), [x, y] = this._toStage(s.u, s.v), w = s.size * H, c = s.v > 0.86 ? this.fctx : this.ctx, fade = Math.min(1, (8 - f) * 0.9) * 0.9;
      c.save(); c.translate(x, y); c.scale(s.flip, 1); c.globalCompositeOperation = 'source-over';
      c.globalAlpha = fade * Math.min(1, (1 - m) * 1.5); c.drawImage(im, i * 256, 0, 256, 256, -w / 2, -w * 0.895, w, w);
      if (i < 7) { c.globalAlpha = fade * Math.min(1, m * 1.5); c.drawImage(im, (i + 1) * 256, 0, 256, 256, -w / 2, -w * 0.895, w, w); }
      c.restore();
    }
    this.splashes = this.splashes.filter((s) => s.age < s.life);
  }

  /** 樹葉：軌跡來自 Blender 的布料加風場模擬。land 是它最後會落在的畫面高度，也決定它離鏡頭多遠 */
  _leaf(gust = false) {
    const land = rand(0.59, 0.98), near = clamp((land - 0.40) / 0.5, 0.35, 1.1);
    this.sparks.push(this._fly({ leaf: true, land, near, size: rand(0.026, 0.040) * near, rest: 0 }, gust ? rand(-0.25, 0.75) : rand(-0.05, 1), gust ? rand(-0.15, 0.30) : rand(-0.12, -0.03), gust ? 0.12 : 0));
  }

  _fly(s, u, v, lift) { return Object.assign(s, { path: this.motion?.leaves[Math.floor(rand(0, this.motion.leaves.length))], u0: u, v0: v, wx: 0, wy: 0, lift, t: lift ? rand(0, 4) : 0, from: null, dir: Math.random() < 0.5 ? -1 : 1, rate: rand(0.75, 1), spin: rand(-0.3, 0.3) }); }

  /** 在模擬軌跡上取樣：左右位移、下降距離、平面旋轉、翻面角度、前後傾斜造成的縮短 */
  _pose(s) {
    const p = s.path, f = clamp(s.t * this.motion.leafFps, 0, p.length / 5 - 1.001), i = (f | 0) * 5, k = f % 1, g = (j) => p[i + j] + (p[i + 5 + j] - p[i + j]) * k, x = g(0) / 1000, y = g(1) / 1000; s.from ??= [x, y];
    return { x: (x - s.from[0]) * s.dir, y: y - s.from[1], rot: g(2) / 100 * s.dir, face: g(3) / 100, fore: g(4) / 100 };
  }

  _forest(dt, px, py) {
    const { ctx: c, time: t } = this, sc = this.scenes.forest, H = this.height / this.fit[1], im = sc?.img?.leaf; if (!sc?.ready) return;
    // 瀑布砸在水面上，不停盪出漣漪（水花本身在著色器裡，來自流體模擬）
    for (const [u, v, w, q] of FEET) if (v > 0.6 && Math.random() < dt * 9 * q) sc.water.drop(u + rand(-w, w), v + rand(0.004, 0.010), rand(0.10, 0.2), -rand(0.010, 0.028) * q);
    this._drawSplashes(dt);
    // 落葉：Blender 模擬的飄落軌跡（葉面阻力大、側面阻力小，所以會左右滑著掉），再加上現場的風
    if (Math.random() < dt * 0.9 && this.sparks.length < 60) this._leaf();
    for (const s of this.sparks) {
      if (!s.path) { s.dead = true; continue; }
      if (!s.rest) {
        s.t += dt * s.rate; s.wx += (0.010 + 0.010 * Math.sin(t * 0.5) + this.gust * 0.42) * s.near * dt; s.lift *= Math.exp(-dt * 1.6); s.wy -= (s.lift + this.gust * 0.05) * dt;
        const q = s.pose = this._pose(s), m = 0.17 * s.near; s.u = s.u0 + (q.x * m + s.wx) / 1.7778; s.v = s.v0 + q.y * m + s.wy; s.rot = q.rot;
        if (s.v >= s.land) { s.rest = 0.001; s.v = s.land; s.float = sc.water.isWet(s.u, s.v); if (s.float) sc.water.drop(s.u, s.v, 0.10, -0.03); }
      } else {
        s.rest += dt;
        if (s.float) { s.u += (0.006 * Math.sin(t * 0.3 + s.near * 9) + 0.004) * dt; s.rot += s.spin * dt; }                                   // 漂在水上慢慢轉
        else if (this.gust > 0.45) { s.rest = 0; this._fly(s, s.u, s.v - 0.006, rand(0.25, 0.75)); s.land = Math.min(0.99, s.land + 0.01); continue; }   // 強風把地上的葉子再吹起來
      }
      const a = s.rest ? clamp(6 - s.rest, 0, 1) : 1; if (a <= 0 || s.u > 1.15 || s.u < -0.4) { s.dead = true; continue; }
      const g = s.land > 0.84 ? this.fctx : c, [x, y] = this._toStage(s.u, s.v, s.rest ? 1 : s.near), z = s.size * H, q = s.pose; let i = 0, sx = 1, sy = q.fore;
      g.save(); g.translate(x, y); g.globalAlpha = a * (s.land < 0.66 ? 0.8 : 1); g.globalCompositeOperation = 'source-over';
      if (s.rest) { const f = Math.min(1, s.rest * 6); i = Math.cos(q.face) < 0 ? 4 : 0; g.scale(1, 1 - 0.62 * f); sy += (1 - sy) * f; }              // 落地後攤平
      else { i = ((Math.round(q.face / (Math.PI / 4)) % 8) + 8) % 8; sx = clamp(Math.max(0.3, Math.abs(Math.cos(q.face))) / [1, 0.95, 0.44, 0.95][i % 4], 0.5, 1.15) * s.dir; }
      g.rotate(s.rot); g.scale(sx, Math.max(0.35, sy)); g.drawImage(im, i * 128, 0, 128, 128, -z / 2, -z / 2, z, z); g.restore();
    }
    this.sparks = this.sparks.filter((s) => !s.dead);
    // 螢火蟲：慢慢繞圈飛，亮一下、暗一陣子
    const { width: w, height: h } = this, k = h / 720;
    for (const p of this.particles) {
      const d = p.depth, a = p.phase; p.x += (Math.sin(t * 0.7 * p.rate + a) * 13 + Math.sin(t * 1.9 * p.rate + a * 3) * 9 + this.gust * 120) * d * k * dt; p.y += (Math.cos(t * 0.6 * p.rate + a * 2) * 10 + Math.sin(t * 2.3 * p.rate + a) * 7 - 1.5) * d * k * dt;
      if (p.x > w + 20) p.x = -20; else if (p.x < -20) p.x = w + 20; if (p.y < h * 0.12) p.y = h * 0.95; else if (p.y > h) p.y = h * 0.2;
      const cyc = (t * 0.28 * p.rate + a) % 1, lit = Math.min(1, 0.10 + 1.1 * Math.exp(-(((cyc - 0.25) / 0.13) ** 2)) + this.burstPower * 0.7), g = d > 0.82 ? this.fctx : c, x = p.x + px * d, y = p.y + py * d, r = (0.9 + 1.7 * d) * k, col = a > 5 ? '120,255,225' : '232,255,140';
      g.globalCompositeOperation = 'lighter'; const gr = g.createRadialGradient(x, y, 0, x, y, r * 6.5); gr.addColorStop(0, `rgba(${col},${0.62 * lit})`); gr.addColorStop(0.3, `rgba(${col},${0.20 * lit})`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r * 6.5, 0, TAU); g.fill(); g.fillStyle = `rgba(255,255,225,${lit})`; g.beginPath(); g.arc(x, y, r * 0.75, 0, TAU); g.fill();
    }
    c.globalCompositeOperation = this.fctx.globalCompositeOperation = 'source-over'; c.globalAlpha = this.fctx.globalAlpha = 1;
  }

  /** 一艘船：先算出吃水線上 7 個點在水面上的真實位置 */
  _newBoat([u, v, w, x1, y1, x2, y2], i) {
    const cam = WATER.canal, H = HULL, N = 7, b = { i, u, v, w, z: 0, vz: 0, tilt: 0, vt: 0, roll: 0, vr: 0, last: null, at: [u, v, w, 0], trim: [0, 0, 0, 0], line: [0, 0, 0, 0] }, dx = H.length / N;
    b.points = Array.from({ length: N }, (_, j) => { const s = (j + 0.5) / N * 2 - 1, k = (s + 1) / 2, x = x1 + (x2 - x1) * k, y = y1 + (y2 - y1) * k, pu = u + (x - 320) / 624 * w, pv = v + (y - 392) / 624 * w * 16 / 9, D = pv - cam.hz; return { s, u: pu, v: pv, x: (pu - 0.5) * 16 / 9 * cam.h / D, z: cam.h * cam.F / D, lift: H.rho * H.g * H.beam * (1 - 0.55 * s * s) * dx, arm: s * H.length / 2 }; });
    const a = b.points[0], c = b.points[N - 1], len = Math.hypot(c.x - a.x, c.z - a.z); b.side = [(c.z - a.z) / len, -(c.x - a.x) / len]; if (b.side[1] > 0) b.side = b.side.map((q) => -q);      // 船身側面朝鏡頭的方向
    const added = H.rho * Math.PI / 8 * H.beam ** 2 * 0.69 * H.length; b.k = b.points.reduce((q, p) => q + p.lift, 0); b.kt = b.points.reduce((q, p) => q + p.lift * p.arm ** 2, 0);      // 船動的時候會帶著下面的水一起動
    b.m = H.mass + added; b.mt = b.m * H.length ** 2 / 12 * 0.8; b.ppm = (v - cam.hz) / cam.h / (w * 16 / 9) * 624; b.half = (x2 - x1) / 2;
    b.feel = this.sea.list.map((q) => { const k = Math.hypot(q.kx, q.ky), n = q.kx * b.side[0] + q.ky * b.side[1], x = Math.abs(n) * H.beam / 2 + 1e-4, deep = Math.exp(-k * H.draft); return [deep * Math.sin(x) / x, deep * n * 3 * (Math.sin(x) - x * Math.cos(x)) / (x * x * x)]; });      // 每條波真正推得動船的比例：[上下, 左右搖]
    return b;
  }

  /** 浮力：每一段船身照當地的水位算，水高就往上推、水低就往下沉。船身比小浪長，所以會自己把小浪平均掉 */
  _stepBoats(scene, dt) {
    const w = scene.water, H = HULL;
    for (const b of scene.boats) {
      let F = 0, T = 0, mean = 0, cross = 0; const o = {}; for (const p of b.points) { const r = w.height(p.u, p.v + 0.002) * 0.8; p.h = this._seaLevel(p.x, p.z, b.feel, o) + r; o.push += r; const f = p.lift * (o.push - b.z - b.tilt * p.arm); F += f; T += f * p.arm; mean += o.push * p.lift / b.k; cross += o.tip * p.lift / b.k; }
      const rise = b.last === null ? 0 : (mean - b.last) / dt; b.last = mean; const [nx] = b.side;
      b.vz += (F / b.m - 2 * H.xi * Math.sqrt(b.k / b.m) * (b.vz - rise)) * dt; b.z += b.vz * dt;
      b.vt += (T / b.mt - 2 * H.xi * Math.sqrt(b.kt / b.mt) * b.vt) * dt; b.tilt += b.vt * dt;
      b.vr += (H.roll ** 2 * (-cross - b.roll) - 2 * H.rollXi * H.roll * b.vr) * dt; b.roll += b.vr * dt;
      const P = b.points, m = b.ppm, at = (k) => { const f = k * 6, j = Math.min(5, f | 0); return P[j].h + (P[j + 1].h - P[j].h) * (f - j); };
      b.at[3] = b.roll * nx; b.trim = [b.z * m, b.tilt * H.length / 2 / b.half * m, -b.roll * 0.6 * m, 0]; b.line = [0, 1 / 3, 2 / 3, 1].map((k) => at(k) * m);
      for (const j of [1, 5]) { const p = P[j]; w.drop(p.u, p.v + 0.003, 0.55, clamp((b.vz + b.vt * p.arm - rise) * dt * 0.9 + b.vr * dt * 0.35, -0.004, 0.004)); }      // 船自己晃動時往外推出的水波
    }
  }

  /** 噴泉：Blender 粒子模擬，48 格循環 */
  _fountains(dt) {
    const sc = this.scenes.canal, im = sc.img, c = this.ctx, H = this.height / this.fit[1], f = Math.floor(this.time * 30) % 48, k = H / 1367;
    c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.86;
    let [x, y] = this._toStage(0.652, 0.5085); c.drawImage(im.fountain, (f % 8) * 256, ((f / 8) | 0) * 164, 256, 164, x - 128 * k, y - 160 * k, 256 * k, 164 * k);
    c.globalAlpha = 0.78; [x, y] = this._toStage(0.2925, 0.421); c.drawImage(im.spouts, (f % 8) * 160, ((f / 8) | 0) * 88, 80, 88, x - 42 * k, y - 70 * k, 80 * k, 88 * k);
    [x, y] = this._toStage(0.4235, 0.5085); c.drawImage(im.spouts, (f % 8) * 160 + 88, ((f / 8) | 0) * 88, 72, 88, x - 8 * k, y - 130 * k, 72 * k, 88 * k);
    c.globalAlpha = 1;
    for (const [u, v] of [[0.6065, 0.5095], [0.6245, 0.5115], [0.6568, 0.5135], [0.6822, 0.5115], [0.4365, 0.4775]]) if (Math.random() < dt * 5) sc.water.drop(u + rand(-0.002, 0.002), v + 0.002, 0.2, -0.022);
  }

  _canal(dt) {
    const c = this.ctx, sc = this.scenes.canal, t = this.time, H = this.height / this.fit[1]; if (!sc?.ready) return;
    this._fountains(dt);
    // 陽光在波峰上的閃光
    this.nextGlint = (this.nextGlint ?? 0) - dt;
    while (this.nextGlint <= 0) { this.nextGlint += 0.055; const z = Math.random(), [u, v] = z < 0.55 ? [rand(0.53, 0.72), rand(0.525, 0.64)] : z < 0.72 ? [rand(0.33, 0.50), rand(0.52, 0.60)] : [rand(0.02, 0.98), rand(0.90, 0.99)]; if (sc.water.isWet(u, v)) this.sparks.push({ u, v, age: 0, life: rand(0.35, 0.9), r: rand(0.003, 0.0085) * (0.6 + (v - 0.44)) }); }
    c.globalCompositeOperation = 'lighter'; c.fillStyle = '#fff';
    for (const s of this.sparks) { s.age += dt; const f = s.age / s.life; if (f >= 1) continue; const [x, y] = this._toStage(s.u, s.v), r = s.r * H * Math.sin(f * Math.PI), q = r * 0.16; c.globalAlpha = 0.9 * Math.sin(f * Math.PI); c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + q, y - q); c.lineTo(x + r, y); c.lineTo(x + q, y + q); c.lineTo(x, y + r); c.lineTo(x - q, y + q); c.lineTo(x - r, y); c.lineTo(x - q, y - q); c.fill(); }
    this.sparks = this.sparks.filter((s) => s.age < s.life); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    this._drawSplashes(dt);
    this._gulls(dt);
  }

  /** 放一隻海鷗進場。單位都是公尺和秒：x 往右、y 往上、z 離鏡頭的距離。逆風的飛得近，順風的（地面速度快）飛得遠 */
  _newGull(any) {
    const cam = WATER.canal, dir = Math.random() < 0.78 ? -1 : 1, z = dir < 0 ? rand(15, 31) : rand(30, 42), edge = 0.98 * z / cam.F, V = dir < 0 ? rand(10, 12.5) : rand(9.5, 11);
    const top = rand(0.09, 0.17), high = cam.h + (cam.hz - top) * z / cam.F, drop = rand(1.3, 2.6) / 24, low = high - drop * z, b = { dir, z, z0: z, V0: V, V, top, drop, x: any ? rand(-0.8, 0.8) * edge : -dir * (edge + 0.4), y: rand(low + 0.4, high), climb: -0.07, yaw: 0, want: rand(-0.1, 0.1), turn: rand(0.2, 1.5), roll: 0, spin: 0, bump: 0, pitch: 0, flap: Math.random() < 0.35, ph: rand(0, 1), wind: 0, hold: rand(0, 2), wait: any ? 0 : rand(0.3, 4), a: rand(0, 9) };
    return b;
  }

  /** 上升氣流：風吹過房子被擠上去，每個位置不一樣（實測海鷗會挑約每秒 0.67 公尺的地方飛） */
  _lift(b) { return 0.60 + 0.26 * Math.sin(b.x * 0.17 + b.z * 0.11 + this.time * 0.10) + 0.16 * Math.sin(b.x * 0.41 - this.time * 0.23 + b.a) + this.gust * 1.4; }

  /** 一小步飛行：升力、阻力、推力、重力決定速度和方向；鳥只能控制翅膀角度、傾斜和要不要拍翅 */
  _flyGull(b, dt) {
    const { m, S, AR, cd0, k, clMax, rho, power, g, wind, beat } = GULL, W = m * g, q = 0.5 * rho * b.V * b.V * S, up = this._lift(b), cam = WATER.canal, high = cam.h + (cam.hz - b.top) * b.z / cam.F, low = high - b.drop * b.z, drag = (cl) => q * (cd0 + k * cl * cl / (Math.PI * AR));
    b.hold += dt;
    // 太低就拍翅爬升，夠高夠快就滑翔。一定在翅膀攤平的那一格接上滑翔
    if (!b.flap && (b.y < low || b.V < 7.5 || this.gust > 0.6) && b.hold > 1) { b.flap = true; b.wind = 1; b.ph = 0.27; b.hold = 0; }
    const enough = b.flap && !b.wind && b.y > high && b.V > b.V0 - 0.8 && b.hold > 1.2 && this.gust < 0.5;
    if (b.flap) {
      const last = b.ph;
      if (b.wind) { b.ph -= dt * 1.5; if (b.ph < 0.03) b.wind = 0; }                                             // 起拍前先把翅膀舉起來
      else { b.ph += dt * beat * (1 + 0.25 * this.gust) * (enough ? 0.7 : 1); if (enough && last % 1 < 0.27 && b.ph % 1 >= 0.27) { b.flap = false; b.hold = 0; b.drop = rand(1.3, 2.6) / 24; } }
    }
    // 想飛的速度：有上升氣流就飛慢一點多待一下，沒有就飛快一點穿過去
    const V = b.V0 - 1.6 * (up - 0.6) + clamp(b.y - high, 0, 3) * 1.1 + this.gust * 2, sink = drag(W / q) / W;
    const aim = b.flap ? clamp((high + 0.4 - b.y) * 0.16, -0.05, 0.10) : clamp(-sink - (V - b.V) / (g * 2.4), -0.30, 0.10);
    if ((b.turn -= dt) < 0) { b.turn = rand(1.6, 3.2); b.want = clamp((b.want > 0 ? -1 : 1) * rand(0.10, 0.36) * b.z / 24 + (b.z - b.z0) * 0.07, -0.42, 0.42); }
    b.bump += (-b.bump * 1.3 + (Math.random() - 0.5) * (0.5 + this.gust * 3) / Math.sqrt(dt)) * dt;                // 亂流讓身體輕輕晃
    const bank = clamp(Math.atan(b.V * (b.want - b.yaw) * 0.9 / g), -0.40, 0.40) + b.bump * 0.22;
    b.spin += ((bank - b.roll) * 14 - b.spin * 6) * dt; b.roll += b.spin * dt;
    const need = (b.V * (aim - b.climb) / 0.5 / g + Math.cos(b.climb)) / Math.cos(b.roll), cl = clamp(need * W / q, 0.05, clMax), pulse = b.flap && !b.wind ? Math.cos((b.ph - 0.29) * TAU) : 0;
    const L = q * cl * (1 + 0.75 * pulse), D = drag(cl), T = b.flap && !b.wind ? clamp(D + W * Math.sin(b.climb) + m * (V - b.V) / 0.8, 0, power / b.V) * (1 + 0.8 * pulse) : 0;
    b.V += ((T - D) / m - g * Math.sin(b.climb)) * dt;
    b.climb += (L * Math.cos(b.roll) / m - g * Math.cos(b.climb)) / b.V * dt;
    b.yaw += L * Math.sin(b.roll) / (m * b.V * Math.cos(b.climb)) * dt;
    b.x += (b.dir * b.V * Math.cos(b.climb) * Math.cos(b.yaw) + wind) * dt; b.y += (b.V * Math.sin(b.climb) + up) * dt; b.z -= b.V * Math.cos(b.climb) * Math.sin(b.yaw) * dt;
    b.pitch += (b.climb + (cl - 0.6) * 0.16 - b.pitch) * Math.min(1, dt * 3.5);
  }

  _gulls(dt) {
    const c = this.ctx, im = this.scenes.canal.img.gull, H = this.height / this.fit[1], cam = WATER.canal, G = GULL, C = G.cell; if (!im) return;
    this.gulls ??= Array.from({ length: 6 }, () => this._newGull(true));
    this.gulls.forEach((b, i) => {
      if (b.wait > 0) { b.wait -= dt; return; }
      for (let n = Math.max(1, Math.ceil(dt * 120)), k = 0; k < n; k++) this._flyGull(b, dt / n);
      if (b.x * b.dir > 0.98 * b.z / cam.F + 0.8 || b.z < 8) this.gulls[i] = this._newGull(false);
    });
    c.globalCompositeOperation = 'source-over';
    for (const b of [...this.gulls].sort((p, q) => q.z - p.z)) {
      if (b.wait > 0) continue;
      const [x, y] = this._toStage(0.5 + b.x * cam.F / b.z / 1.7778, cam.hz - (b.y - cam.h) * cam.F / b.z, 0.3), z = G.metre * cam.F / b.z * H;
      const i = b.flap ? Math.floor((((b.ph % 1) + 1) % 1) * 12) : 22 + Math.round(clamp(b.roll * 77.3, -25, 25) / 2.5);     // 滑翔：照傾斜角挑姿勢
      c.save(); c.translate(x, y); c.scale(b.dir, 1); c.rotate(clamp(-b.pitch, -0.25, 0.25)); c.globalAlpha = clamp(1.12 - b.z * 0.009, 0.7, 1); c.drawImage(im, (i % 12) * C, ((i / 12) | 0) * C, C, C, -z * 111 / C, -z * 104 / C, z, z); c.restore();
    }
    c.globalAlpha = 1;
  }
}
