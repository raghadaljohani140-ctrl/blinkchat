# small things out of the owner's sheets: hearts, butterflies, blossoms, petals. All on one plate, bits.webp, and where they are on it (bits.json)
import cv2, json, numpy as np
from PIL import Image
from cutfx import key, step, blur, fill
U='/mnt/user-data/uploads/'; SH=lambda n: np.asarray(Image.open(U+n+'-image.png').convert('RGB')).astype(np.float32)
W=[('heart0','b430a1ba',12,(56,744,102,790)),('heart1','3877bcfb',12,(838,22,898,82)),('heart2','b430a1ba',12,(220,666,268,710)),('heart3','3877bcfb',4,(934,6,984,48)),('heart4','3877bcfb',12,(832,106,878,150)),
   ('fly0','10d08687',4,(838,690,886,740)),('fly1','10d08687',3,(862,540,911,594)),('fly2','10d08687',4,(618,600,656,646)),
   ('bloom0','905ab5fa',12,(34,664,106,734)),('bloom1','905ab5fa',12,(40,1016,110,1086)),('bloom2','905ab5fa',12,(324,980,384,1040)),('leaf0','905ab5fa',12,(356,718,386,756)),('leaf1','905ab5fa',12,(372,914,410,944)),('leaf2','905ab5fa',12,(360,1074,402,1104))]
S=160; P=np.zeros((4*S,4*S,4),np.uint8); at={}
for i,(k,n,m,b) in enumerate(W):
    a=SH(n); x0,y0,x1,y1=b; q=a[y0-m:y1+m,x0-m:x1+m]
    f=3; q=cv2.resize(q,None,fx=f,fy=f,interpolation=cv2.INTER_CUBIC); q=np.clip(q,0,255)
    if k.startswith('fly'):
        # they glow: what is light and blue is the wing, the rest a shine that fades
        g=q[...,1]-np.maximum(q[...,0],0); r,gg,bb=q[...,0],q[...,1],q[...,2]; al=np.clip(np.maximum(bb/235,r/200),0,1); al=step(al,.1,.95); c=np.dstack([np.minimum(r*1.0+30,255),np.maximum(gg*.92,150),np.full_like(bb,255)])
        yy,xx=np.mgrid[0:q.shape[0],0:q.shape[1]]; e=1-np.hypot((xx/(q.shape[1]-1)-.5)*2,(yy/(q.shape[0]-1)-.5)*2)**2.2; wing=step(r,120,190); al=np.maximum(al*step(e,0,.5),al*wing*step(e+.35,0,.1))
    else:
        c,al=key(q,np.array([0,254,1],np.float32)); al=step(blur(al.astype(np.float32),1.1),.32,.72); know=((al>.97)&(cv2.erode((al>.9).astype(np.uint8),np.ones((5,5),np.uint8))>0)).astype(np.float32); c=np.where((know>0)[...,None],c,fill(c,know,5)); n_,l,st,_=cv2.connectedComponentsWithStats((al>.3).astype(np.uint8)); big=1+int(np.argmax(st[1:,4])); al=al*(cv2.dilate((l==big).astype(np.uint8),np.ones((5,5),np.uint8)))
    if k[:4] in ('bloo','leaf'): c=c.copy(); c[...,1]=np.minimum(c[...,1],(c[...,0]+c[...,2])/2-(3 if k[0]=='l' else 0)+(np.maximum(0,150-c[...,2])*.55)); al=step(al,.25,1)
    c=np.clip(c+(c-blur(np.ascontiguousarray(c.astype(np.float32)),1.6))*.7,0,255)
    ys,xs=np.where(al>.03); a0,b0,a1,b1=xs.min(),ys.min(),xs.max()+1,ys.max()+1; c,al=c[b0:b1,a0:a1],al[b0:b1,a0:a1]; h,w=al.shape; s=(S-8)/max(h,w); c=cv2.resize(c.astype(np.float32),(max(1,round(w*s)),max(1,round(h*s))),interpolation=cv2.INTER_AREA); al=cv2.resize(al.astype(np.float32),c.shape[1::-1],interpolation=cv2.INTER_AREA); h,w=al.shape; X,Y=(i%4)*S+4,(i//4)*S+4; P[Y:Y+h,X:X+w]=np.dstack([np.clip(c,0,255),np.clip(al*255,0,255)]).round().astype(np.uint8); at[k]=[round(v/(4*S),5) for v in (X,Y,w,h)]
Image.fromarray(P,'RGBA').save('ship/bits.webp','WEBP',quality=92,method=6); json.dump(at,open('ship/bits.json','w'),separators=(',',':')); v=P[...,:3]*(P[...,3:]/255.)+np.array([120,110,100])*(1-P[...,3:]/255.); Image.fromarray(v.astype(np.uint8)).save('/tmp/z/bits.jpg',quality=93); print(at)
