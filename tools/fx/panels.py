# single faces out of the sheets, made as large as the other pictures: 1024 x 1536
import cv2,numpy as np
from PIL import Image
U='/mnt/user-data/uploads/'
for k,n,(x0,y0,x1,y1) in [('shades','b430a1ba',(812,662,1204,1200)),('cateye','3877bcfb',(412,6,800,372)),('fire','24f2566f',(6,858,410,1210)),('bloom','905ab5fa',(4,656,418,1160)),('round','35b4524e',None or (0,0,1,1))]:
    if k=='round': continue
    a=np.asarray(Image.open(U+n+'-image.png').convert('RGB'))[y0:y1,x0:x1]; f=1024/a.shape[1]; b=cv2.resize(a,(1024,round(a.shape[0]*f)),interpolation=cv2.INTER_LANCZOS4); h=b.shape[0]; o=np.zeros((1536,1024,3),np.uint8); o[:]=(0,254,1); t=max(0,(1536-h)//2+(120 if k!='bloom' else 0)); t=min(t,1536-h) if h<1536 else 0; o[t:t+min(h,1536)]=b[:1536]
    if t+h<1536: o[t+h:]=o[t+h-1]
    b=o.astype(np.float32); b=np.clip(b+(b-cv2.GaussianBlur(b,(0,0),2.2))*.6,0,255).astype(np.uint8); Image.fromarray(b).save(f'/home/claude/fx/{k}.png'); print(k,f,t,h)
