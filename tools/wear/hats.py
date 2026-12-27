"""what is worn on the head and hangs over the shoulders, whole: for somebody who stands. And the masks that take the collar away from the heads"""
import sys, json, numpy as np, cv2; sys.path.insert(0,'/home/claude/cut'); from green import *; from hers import rimless; from PIL import Image; from scipy import ndimage as nd
HS={'m':(.424,28),'f':(.47,14)}; BW,BH,OY=1024,2160,112 # the head on the standing body: how large, and how far down
def main(b,src): # as in tools/looks/make.py
    x,y,w,h=b; P,(x0,y0)=grab(x,y,w,h,src=src); return P,x0,y0
def lay(P,sx,sy,ax,ay,s,by): # the spot (ax, ay) of the piece at (600, by) of the head, sx, sy: how much larger there; → on the standing body
    k,y0=HS[s]; fx,fy=sx*k,sy*k; h,w=P.shape[:2]; a=P[...,3:]/255; Q=np.dstack([P[...,:3]*a,P[...,3:]]); Q=cv2.resize(Q,(round(w*fx),round(h*fy)),interpolation=cv2.INTER_AREA if fx<1 else cv2.INTER_CUBIC); g=cv2.GaussianBlur(Q,(0,0),.8); Q=Q+(Q-g)*.5; A=np.clip(Q[...,3:],0,255); C=np.clip(Q[...,:3],0,None)/np.maximum(A/255,1e-3); Q=np.dstack([np.clip(C,0,255),A]); x=round(BW/2+0*k-ax*fx); y=round(OY+y0+by*k-ay*fy); return Q,x,y
def save(name,Q,x,y,items,**k):
    a=Q[...,3]>3; ys=np.flatnonzero(a.any(1)); xs=np.flatnonzero(a.any(0)); Q=Q[ys[0]:ys[-1]+1,xs[0]:xs[-1]+1]; x+=int(xs[0]); y+=int(ys[0]); Image.fromarray(np.clip(Q[...,[2,1,0,3]],0,255).astype(np.uint8),'RGBA').save(f'out/{name}.webp',quality=88,alpha_quality=92,method=5); items.append(dict(x=x,y=y,w=Q.shape[1],h=Q.shape[0],**k))
def make():
    items=[]
    for n,(b,(ox,oy,ow,oh)) in enumerate([((25,6,489,502),(170,114,211,230)),((540,6,469,497),(669,115,207,225)),((1047,6,470,496),(1177,114,208,230)),((14,513,503,503),(167,626,220,235)),((541,517,472,500),(670,631,216,233)),((1038,517,485,498),(1175,629,219,235))],1):
        P,x0,y0=main(b,'hijab.png'); P=rimless(P,2); Q,x,y=lay(P,464/ow,508/oh,ox+ow/2-x0,oy-y0,'f',477); save(f'f-hat-{n}',Q,x,y,items,s='f',k='hat',n=n)
    for n,b,ax,ay,sx,by in [(1,(20,20,508,492),281,95,2.62,306),(2,(540,20,480,490),768,95,2.62,310)]: # the middle of the ring lies above the brow
        P,x0,y0=main(b,'hats.png'); P=rimless(P,2); Q,x,y=lay(P,sx,sx*1.04,ax-x0,ay-y0,'m',by); save(f'm-hat-{n}',Q,x,y,items,s='m',k='hat',n=n)
    R='/home/claude/blinkchat/web/'; PC=json.load(open(R+'src/app/looks.json'))
    for s in 'mf': # where the skin of head and neck is in every mood, without the collar
        m=np.zeros((1204,1200),np.float32)
        for p in PC:
            if p['s']!=s or p['k'] not in ('base','mood'): continue
            a=np.array(Image.open(f"{R}static/look/10/{s}-{p['k']}-{p['n']}.webp").convert('RGBA')).astype(np.float32); f=np.zeros((1204,1200,4),np.float32); f[p['y']:p['y']+p['h'],p['x']:p['x']+p['w']]=a; y=np.arange(1204)[:,None]; x=np.abs(np.arange(1200)-600)[None]; q=((y<(955 if s=='m' else 925))&(f[...,3]>40))|((f[...,0]-f[...,2]>30)&(f[...,3]>120)&(y<1100)&((y<(955 if s=='m' else 925))|(x<np.where(y<985,189,172) if s=='m' else x<np.where(y<1000,125,112)))); l,_=nd.label(q); q=nd.binary_opening(nd.binary_fill_holes(l==l[600,600]),iterations=3); m=np.maximum(m,q)
        m=nd.binary_erosion(m>.5,iterations=2).astype(np.float32); g=cv2.GaussianBlur(m,(0,0),2); y=np.arange(1204)[:,None]; g=np.where(y<900,1,g)*np.clip(((1092 if s=='m' else 1062)-y)/30,0,1); g=(g*255).astype(np.uint8); Image.fromarray(np.dstack([g*0+255]*3+[g])).resize((600,602),Image.LANCZOS).save(f'out/{s}-chin.webp',quality=80,alpha_quality=90,method=5)
    J={'m':[(415,958),(440,985),(470,1010),(500,1033),(530,1052),(560,1062),(600,1066)],'f':[(479,931),(500,946),(525,962),(550,976),(575,986),(600,990)]}
    for s in 'mf': # the head without the neck
        q=np.array(Image.open(f'out/{s}-chin.webp').convert('RGBA').resize((1200,1204),Image.LANCZOS))[...,3]; m=np.zeros((1204*4,1200*4),np.uint8); p=J[s]; r=[(1200-x,y) for x,y in p[:-1][::-1]]; cv2.fillPoly(m,[np.round(np.array([(0,0)]+[(0,p[0][1]-60)]+p+r+[(1200,p[0][1]-60),(1200,0)],np.float32)*4).astype(np.int32)],255); m=cv2.resize(m,(1200,1204),interpolation=cv2.INTER_AREA); m=cv2.GaussianBlur(m,(0,0),1.6); m[:p[0][1]-30]=255; Image.fromarray(np.dstack([m*0+255]*3+[m])).resize((600,602),Image.LANCZOS).save(f'out/{s}-jaw.webp',quality=80,alpha_quality=92,method=5)
    return items
if __name__=='__main__': it=make(); json.dump(it,open('hats.json','w')); print(it)
