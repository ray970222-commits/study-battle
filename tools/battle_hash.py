# 換過 battle_assets 裡的檔案後執行：python3 tools/battle_hash.py，會更新 sw.js 的檔案指紋
import hashlib,json,os,re
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
H={p:hashlib.md5(open(p,'rb').read()).hexdigest()[:10] for d,_,f in sorted(os.walk('battle_assets')) for p in sorted(os.path.join(d,x).replace(os.sep,'/') for x in f)}
s=open('sw.js',encoding='utf-8').read();s,n=re.subn(r'const H=\{.*?\};',lambda m:'const H='+json.dumps(H,separators=(',',':'))+';',s,count=1);assert n==1
open('sw.js','w',encoding='utf-8').write(s);print(len(H),'個對戰檔案')
