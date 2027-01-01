// 檢查題庫：node tools/check.js
require('../idioms.js');require('../math.js');
const e=new Set,{list,by,alike}=CY,seen={};
for(const x of list){const b=(c,m)=>c&&e.add(x.w+'：'+m);b(seen[x.w],'重複');seen[x.w]=1;b([...x.w].length!=4,'不是四個字');b(x.s.length<2||new Set(x.s).size!=x.s.length,'例句不到兩句或重複');b(x.s.some(s=>s.split('＿＿').length!=2),'空格');b(new Set(x.d).size!=3,'選項數');
  for(const d of x.d){b(!by[d],'沒有收 '+d);b(d==x.w||alike[x.w]?.has(d),'選項太接近 '+d)}b(!x.w.includes(x.c)||new Set([...x.x,x.c]).size!=4,'錯字');b(x.s.some(s=>s.includes(x.w))||x.m.includes(x.w),'洩題')}
for(const a in alike)if(!by[a])e.add('相近群組沒有收 '+a);
// 除法：大量出題，把題目裡的算式重新算一次
const sets={};let n=0;
for(const [t,,,L] of MATH.KIND)for(const lv of L.split(' '))for(let i=0;i<40000;i++){const q=MATH.make(t,lv),b=(c,m)=>c&&e.add(t+' '+lv+' '+m+'：'+q.k+' → '+q.o.join(' / '));n++;(sets[t]??=new Set).add(q.k);
  b(q.o.length!=4||new Set(q.o).size!=4,'選項');b(/NaN|undefined|null|\{/.test(JSON.stringify(q.o)+q.body+q.why+q.hint),'壞字');b(q.o.some(o=>/(^|[^\d])-\d/.test(o)),'負數');
  const w=(q.why+q.body).replace(/<svg.*?<\/svg>/g,'').replace(/<[^>]+>/g,' ');
  for(const m of w.matchAll(/(\d+) ?([×÷＋－]) ?(\d+) ?＝ *(\d+)(?:…(\d+))?/g)){const [,A,op,B,C,r]=m,a=+A,c=+B;b(op=='÷'?Math.floor(a/c)!=+C||a%c!=(+r||0):({'×':a*c,'＋':a+c,'－':a-c})[op]!=+C,'算式錯 '+m[0])}
  const k=/^(\d+)\/(\d+)$/.exec(q.k);if(k){const a=+k[1],d=+k[2],s=a%d?Math.floor(a/d)+'…'+a%d:''+a/d;b(q.o[0]!=s,'答案');b(t=='fact'&&a>100||t=='rem'&&a>89||t=='two'&&(a<20||a>99)||t=='three'&&(a<100||a>999)||d>10,'超出範圍')}
  if(t=='word'||t=='step')b(+q.o[0].split(' ')[0]<1||q.k.match(/\d+/g).some(x=>+x>999),'數字不合理')}
console.log(`成語 ${list.length} 個、例句 ${list.reduce((a,x)=>a+x.s.length,0)} 句，除法檢查 ${n} 題`);console.log(Object.entries(sets).map(([k,s])=>k+' '+s.size).join('，'));
if(e.size){console.log([...e].slice(0,40).join('\n'));process.exit(1)}console.log('都沒有問題');
