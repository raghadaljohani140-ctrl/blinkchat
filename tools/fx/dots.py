# the small pictures on the circles of the row: what is worn, by itself
import numpy as np,cv2,os
from PIL import Image
N=['shemagh','shayeb','falcon','lion','burqa','faris','cat','gold','henna','roses','frost','cyber']; BOX={'shemagh':(516,700,760)}; G=[((255,196,140),(255,106,19)),((214,190,250),(110,60,170))]
S=180; o=Image.new('RGB',(S*4,S*3),(59,32,84))
def ground(i): a,b=[np.array(c,float) for c in G[i%2]]; y,x=np.mgrid[0:S,0:S]/S; t=np.clip(np.hypot(x-.35,y-.25)/1.05,0,1)[...,None]; return a*(1-t)+b*t
for i,n in enumerate(N):
    f=f'/home/claude/fx/ship/{n}-dot.png'; g=ground(i); 
    if os.path.exists(f): d=np.asarray(Image.open(f).convert('RGBA').resize((S,S),Image.LANCZOS)).astype(float); a=d[...,3:]/255; g=d[...,:3]*a+g*(1-a)
    o.paste(Image.fromarray(np.clip(g,0,255).astype(np.uint8)),((i%4)*S,(i//4)*S))
o.save('/home/claude/fx/ship/dots.jpg',quality=88); print(o.size)
