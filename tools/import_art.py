# 收插圖：python3 tools/import_art.py
# 把 art/incoming/ 的 001.jpg 或 001_001.jpg… 縮成 640×480 的 webp 放進 art/img/，再更新 art.js。之後再跑 node tools/check.js
import json,os,glob
from PIL import Image,ImageOps
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..'))
L={r['id']:r['word'] for r in json.load(open('art/list.json',encoding='utf-8'))}
for f in sorted(glob.glob('art/incoming/*')):
    i,e=os.path.splitext(os.path.basename(f))
    i=i.split('_')[-1] # Antigravity 交回的檔名是「問題編號_圖號」，例如 001_007.jpg
    if e.lower() not in('.jpg','.jpeg','.png','.webp'):continue
    if i not in L:print('不在清單裡，跳過',f);continue
    im=ImageOps.fit(ImageOps.exif_transpose(Image.open(f)).convert('RGB'),(640,480),Image.LANCZOS);im.save(f'art/img/{i}.webp',quality=80,method=6)
H={w:i for i,w in L.items() if os.path.exists(f'art/img/{i}.webp')}
open('art.js','w',encoding='utf-8').write('/* 由 tools/import_art.py 產生：成語 → 插圖編號 */\nconst ART='+json.dumps(H,ensure_ascii=False)+';\n');print(len(H),'張插圖')
