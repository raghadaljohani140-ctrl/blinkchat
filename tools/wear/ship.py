"""ship.py N: the clothes and the places into the app, in a folder with a new number"""
import sys, os, json, shutil, numpy as np, cv2; from PIL import Image, ImageFilter
N=sys.argv[1]; R='/home/claude/blinkchat/web/'; D=f'{R}static/wear/{N}/'; shutil.rmtree(R+'static/wear',ignore_errors=True); os.makedirs(D+'s')
I=[]
def outline(i): # how wide an open coat is, row by row: what is worn below it must not look out at its sides. [first row, rows between, left, right, left, right …]
    O=np.zeros((2160,1024),np.float32)
    for e,(x,y) in (('',(i['x'],i['y'])),('-s',tuple(i['skin'][:2]) if i.get('skin') else (0,0))):
        if e and not i.get('skin'): continue
        a=np.array(Image.open(f"out/{i['s']}-{i['k']}-{i['n']}{e}.webp").convert('RGBA'))[...,3]/255.; h,w=a.shape; O[y:y+h,x:x+w]=np.maximum(O[y:y+h,x:x+w],a)
    r=np.flatnonzero((O>.5).any(1)); d=12; o=[int(r[0]),d]
    for y in range(r[0],r[-1]-26,d):
        q=np.flatnonzero((O[y:y+d]>.5).any(0)) if y<r[0]+3*d else np.flatnonzero((O[y:y+d]>.5).sum(0)>=d*.5); o+=[int(min(q[0]+2,410)),int(max(q[-1]-1,612))]
    for j in range(4,len(o),2): # below the hands it only gets wider: the hem is round, and what is below it goes on from its widest
        if o[0]+d*(j//2-1)>1400: o[j]=min(o[j],o[j-2]); o[j+1]=max(o[j+1],o[j-1])
    return o
for f in ('men.json','women.json','new-m.json','shemagh.json','hats.json'): # hats.py must run before shemagh.py: both write m-hat-1 and m-hat-2, the scarf of the second is the right one
    if os.path.exists(f):
        for i in json.load(open(f)):
            if not any(j['s']==i['s'] and j['k']==i['k'] and j['n']==i['n'] for j in I): I.append(i)
for i in I:
    if i['k']=='over': i['cut']=outline(i)
    b=f"{i['s']}-{i['k']}-{i['n']}"
    for e in ('','-s' if i.get('skin') else None,'-m' if i.get('m') else None):
        if e is not None: shutil.copy(f'out/{b}{e}.webp',D)
    if i['k'] in ('full','top','low','over','shoe'):
        a=Image.open(f'out/{b}.webp').convert('RGBA'); 
        if i['k']=='shoe' and i.get('skin'): k=Image.new('RGBA',a.size); q=Image.open(f'out/{b}-s.webp').convert('RGBA'); k.alpha_composite(q.crop((max(0,i['x']-i['skin'][0]),max(0,i['y']-i['skin'][1]),max(0,i['x']-i['skin'][0])+a.size[0],max(0,i['y']-i['skin'][1])+a.size[1]))); k.alpha_composite(a); a=k
        a.thumbnail((230,230),Image.LANCZOS); a.save(f'{D}s/{b}.webp','WEBP',quality=84,method=6)
for s in 'mf':
    for m in ('chin','jaw'): shutil.copy(f'out/{s}-{m}.webp',D)
B=[]
for n in range(1,20):
    f=f'back/{n}.jpg'
    if not os.path.exists(f): continue
    a=Image.open(f).convert('RGB'); a.save(f'{D}back-{n}.webp','WEBP',quality=82,method=6); q=a.copy(); w,h=q.size; q=q.crop((0,int(h*.12),w,int(h*.12)+int(w*1.15))); q.thumbnail((240,280),Image.LANCZOS); q.save(f'{D}s/back-{n}.webp','WEBP',quality=80,method=6); B.append(n)
keep=lambda i: {k:v for k,v in i.items() if k in ('s','k','n','x','y','w','h','skin','c','m','cut')}
open(R+'src/app/wears.json','w').write('{"backs":'+json.dumps(B)+',"list":[\n'+',\n'.join(json.dumps(keep(i),separators=(',',':')) for i in I)+'\n]}\n'); print(len(I),'pieces',sum(os.path.getsize(os.path.join(p,f)) for p,_,F in os.walk(D) for f in F)//1024,'KB')

import re; f=R+'src/app/wear.js'; s=open(f).read(); s=re.sub(r"HOME = '/wear/\d+/'",f"HOME = '/wear/{N}/'",s); open(f,'w').write(s)
