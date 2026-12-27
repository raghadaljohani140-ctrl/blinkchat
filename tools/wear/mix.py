"""mix.py: people in the pieces, as the app will draw them"""
import json, sys, numpy as np; from PIL import Image
HS={'m':(.424,28),'f':(.47,14)}; BW,BH,OY=1024,2160,112; R='/home/claude/blinkchat/web/'; P=json.load(open(R+'src/app/looks.json'))
import os
def items():
    o=[]
    for f in ('men.json','women.json','new-m.json','new-f.json','shemagh.json','hats.json'):
        if os.path.exists(f): o+=json.load(open(f))
    return o
I=items(); get=lambda s,k,n: next((i for i in I if i['s']==s and i['k']==k and i['n']==n),None)
def put(c,name,x,y,mul=None):
    a=Image.open(f'out/{name}.webp').convert('RGBA'); c.alpha_composite(a,(x,y))
def head(s,parts,mask):
    o=Image.new('RGBA',(1200,1204))
    for k,n in parts:
        p=[p for p in P if p['s']==s and p['k']==k and p['n']==n][0]; a=Image.open(f'{R}static/look/10/{s}-{k}-{n}.webp').convert('RGBA'); f=Image.new('RGBA',(1200,1204)); f.paste(a,(p['x'],p['y']))
        if k in ('base','mood') and mask: m=np.array(Image.open(f'out/{s}-{mask}.webp').convert('RGBA').resize((1200,1204),Image.LANCZOS))[...,3]; q=np.array(f); q[...,3]=(q[...,3].astype(np.float32)*m/255).astype(np.uint8); f=Image.fromarray(q)
        o.alpha_composite(f)
    k,y0=HS[s]; return o.resize((round(1200*k),round(1204*k)),Image.LANCZOS)
def person(s,front,back=[],low=0,shoe=0,top=0,full=0,over=0,hat=0,neck=True):
    c=Image.new('RGBA',(BW,BH)); k,y0=HS[s]; at=(round(BW/2-600*k),OY+y0)
    if back: c.alpha_composite(head(s,back,None),at)
    if hat and get(s,'hatb',hat): i=get(s,'hatb',hat); put(c,f'{s}-hatb-{hat}',i['x'],i['y'])
    if neck: c.alpha_composite(head(s,[('base',1)],'chin'),at)
    def lay(K,n,part=''):
        i=get(s,K,n)
        if part=='-s' and not i.get('skin'): return
        x,y=(i['skin'][:2] if part=='-s' else (i['x'],i['y'])); put(c,f'{s}-{K}-{n}{part}',x,y)
    if get(s,'leg',1): lay('leg',1)
    if shoe: lay('shoe',shoe,'-s'); lay('shoe',shoe)
    if low: lay('low',low)
    for K,n in (('full',full),('top',top),('over',over)):
        if n: lay(K,n,'-s'); lay(K,n)
    c.alpha_composite(head(s,front,'jaw'),at)
    if hat: i=get(s,'hat',hat); put(c,f'{s}-hat-{hat}',i['x'],i['y'])
    return c
def row(L,name='h.jpg',h=1010,ground=(217,194,248),box=None):
    w=round(h*BW/BH) if not box else round(h*(box[2]-box[0])/(box[3]-box[1])); o=Image.new('RGB',(len(L)*w,h),ground)
    for i,c in enumerate(L):
        if box: c=c.crop(box)
        c=c.resize((w,h),Image.LANCZOS); o.paste(c,(i*w,0),c)
    o.save(name,quality=93); return o.size
M1=[('base',1),('beard',6),('brow',9),('hair',2)]; M2=[('base',1),('beard',3),('brow',9),('hair',1)]; M3=[('base',1),('brow',9),('hair',4)]; F1=[('base',1),('brow',21),('hair',6)]
