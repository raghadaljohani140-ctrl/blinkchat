# the small pictures on the circles of the row: what is worn, by itself; and for the questions a piece of the owner's own sketches
import numpy as np,cv2,os
from PIL import Image
N=['shemagh','shayeb','falcon','lion','burqa','faris','cat','gold','henna','roses','frost','cyber']+['nation','song','age','soul','skill','tint','suit','beauty','today','queen','hijab','bunny','dog','devil','angel']+['hearts','bfly','fire','flower','shades','cateye','winter','cute','mono','shine','neon','frame','king']; COLS,ROWS,S=6,8,120
U='/mnt/user-data/uploads/'; A,B,F=U+'905ab5fa-image.png',U+'2dd8214c-image.png',U+'3877bcfb-image.png'
FROM={'nation':(A,20,125,390),'age':(B,10,930,360),'soul':(B,436,505,360),'skill':(B,436,935,340),'tint':(B,826,505,370),'suit':(B,812,75,380),'beauty':(B,824,905,376),'today':(F,40,880,350),'hearts':(F,822,2,372),'bfly':(U+'10d08687-image.png',616,470,294),'fire':(U+'24f2566f-image.png',10,858,392),'flower':(A,4,656,410),'shades':(U+'b430a1ba-image.png',812,690,390),'cateye':(F,412,6,386),'winter':(U+'10d08687-image.png',4,960,292),'cute':(U+'10d08687-image.png',612,866,300),'mono':(U+'24f2566f-image.png',822,852,376),'shine':(U+'b4a64e6e-image.png',418,866,376),'neon':(F,4,440,390),'frame':(F,4,874,390)}
G=[((255,196,140),(255,106,19)),((214,190,250),(110,60,170))]; o=Image.new('RGB',(S*COLS,S*ROWS),(59,32,84)); y,x=np.mgrid[0:S,0:S]/S
def ground(i): a,b=[np.array(c,float) for c in G[i%2]]; t=np.clip(np.hypot(x-.35,y-.25)/1.05,0,1)[...,None]; return a*(1-t)+b*t
for i,n in enumerate(N):
    f=f'/home/claude/fx/ship/{n}-dot.png'; g=ground(i)
    if n in FROM: p,X,Y,Z=FROM[n]; from cutfx import key; a=np.asarray(Image.open(p).convert('RGB')).astype(np.float32); c,al=key(a,np.array([0,254,1],np.float32)); d=np.dstack([c*al[...,None],al*255])[Y:Y+Z,X:X+Z]; d=cv2.resize(d,(S,S),interpolation=cv2.INTER_AREA); g=d[...,:3]+g*(1-d[...,3:]/255)
    elif n=='song': g=np.asarray(Image.open('/home/claude/fx/song-dot.png').convert('RGB').resize((S,S),Image.LANCZOS)).astype(float)
    elif os.path.exists(f): d=np.asarray(Image.open(f).convert('RGBA').resize((S,S),Image.LANCZOS)).astype(float); a=d[...,3:]/255; g=d[...,:3]*a+g*(1-a)
    o.paste(Image.fromarray(np.clip(g,0,255).astype(np.uint8)),((i%COLS)*S,(i//COLS)*S))
o.save('/home/claude/fx/ship/dots.jpg',quality=88); o.save('/tmp/z/dots.jpg',quality=90); print(o.size)
