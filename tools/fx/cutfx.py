# What the filters of the camera are cut with: a drawn picture on green becomes a sheet with its own alpha (wear: what stands in front of the head and around it; paint: what lies on the skin).
import cv2, json, numpy as np
PTS=json.load(open('/home/claude/fx/points.json')); RIM=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
load=lambda n: cv2.imread(f'/home/claude/fx/{n}.png').astype(np.float32)[:,:,::-1].copy()
step=lambda x,a,b: (lambda t: t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
blur=lambda a,s: cv2.GaussianBlur(a,(0,0),s) if s>0 else a
def key(a, bg=None):
    """the green taken away: colours without green light on them, and how much of the ground shines through"""
    bg=np.median(a[5:60,5:60].reshape(-1,3),0) if bg is None else bg; hi=np.maximum(a[...,0],a[...,2]); e=a[...,1]-hi; full=bg[1]-max(bg[0],bg[2]); q=np.clip((e-7)/(full-26),0,1); al=1-q; f=(a-q[...,None]*bg)/np.maximum(al,.04)[...,None]; hi=np.maximum(f[...,0],f[...,2]); f[...,1]=np.minimum(f[...,1],hi*1.0+1.5); return np.clip(f,0,255),al
def poly(shape, pts, soft=.8):
    m=np.zeros(shape[:2],np.uint8); cv2.fillPoly(m,[np.round(np.array(pts,np.float64)*16).astype(np.int32)],255,cv2.LINE_AA,4); m=m.astype(np.float32)/255; return blur(m,soft)
def curve(pts, n=8):
    """through all the points, without corners (Catmull-Rom)"""
    p=np.array(pts,float); o=[]
    for i in range(len(p)-1):
        a,b,c,d=p[max(0,i-1)],p[i],p[i+1],p[min(len(p)-1,i+2)]
        for t in np.linspace(0,1,n,endpoint=False): o.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t**3))
    return o+[p[-1]]
def over(a,b):
    """a laid over b, both (colour 0…255, alpha)"""
    (ca,aa),(cb,ab)=a,b; al=aa+ab*(1-aa); return (ca*aa[...,None]+cb*(ab*(1-aa))[...,None])/np.maximum(al,1e-4)[...,None],al
def shade(cloth, room, drop=(0,10), size=14, much=.5, ink=(34,14,8)):
    """the shadow a cloth throws on what is under it, only where room is open"""
    m=np.float32([[1,0,drop[0]],[0,1,drop[1]]]); s=blur(cv2.warpAffine(cloth,m,cloth.shape[::-1]),size); s=np.clip(s*1.6,0,1)*much*room; return np.ones(cloth.shape+(3,),np.float32)*np.array(ink,np.float32),s
def fill(c, know, n=9):
    """colours carried on into what is not known, so that a soft edge never shows a foreign one"""
    c=c*know[...,None]; w=know.astype(np.float32); out=c.copy(); ow=w.copy()
    for i in range(n):
        s=2.0**(i*.75+.6); b=blur(c,s); bw=blur(w,s); k=(1-np.clip(ow,0,1)); g=b/np.maximum(bw,1e-5)[...,None]; ok=(bw>1e-3)*k; out+=g*ok[...,None]; ow+=ok
    return out/np.maximum(ow,1e-5)[...,None]
def quilt(a, al, y0, dy, dx, ov=110, ramp=18):
    """below y0 the picture goes on with a piece of itself, taken dy higher and dx aside, along the seam where both look most alike"""
    H,W=a.shape[:2]; m=np.float32([[1,0,dx],[0,1,dy]]); b=cv2.warpAffine(a,m,(W,H),flags=cv2.INTER_LINEAR); ba=cv2.warpAffine(al,m,(W,H)); top=y0-ov
    e=np.abs(a[top:y0]-b[top:y0]).sum(2)*np.minimum(al,ba)[top:y0]+40*np.abs(al-ba)[top:y0]*255; e=blur(e.astype(np.float32),1.2); c=e.T.copy(); n=c.shape[0]
    for x in range(1,n): p=c[x-1]; q=np.minimum(np.minimum(np.r_[p[1:],1e9],np.r_[1e9,p[:-1]]),p); c[x]+=q
    s=np.zeros(n,int); s[-1]=c[-1].argmin()
    for x in range(n-2,-1,-1): j=s[x+1]; lo=max(0,j-1); s[x]=lo+c[x,lo:j+2].argmin()
    yy=np.arange(H)[:,None]; w=np.clip((yy-(top+s)[None])/ramp*.5+.5,0,1).astype(np.float32); return a*(1-w[...,None])+b*w[...,None],al*(1-w)+ba*w,e
def go_on(c, known, want, src, B=112, stp=72, keep=10, front=None):
    """image quilting: what is wanted and not known is laid out with pieces of the cloth itself, each the one that fits best to what lies beside it. src: where pieces may be taken from"""
    H,W=known.shape; c=c.copy(); k=(known>.5).astype(np.uint8); h=lambda q: cv2.resize(q,(q.shape[1]//2,q.shape[0]//2),interpolation=cv2.INTER_AREA); S=h(c); ok=h((cv2.erode((src>.5).astype(np.uint8),np.ones((3,3),np.uint8))*255).astype(np.uint8)); b2=B//2
    fit=lambda q: cv2.erode((h((q>.5).astype(np.uint8)*255)>250).astype(np.uint8),np.ones((b2,b2),np.uint8),anchor=(0,0),borderValue=0)[:S.shape[0]-b2+1,:S.shape[1]-b2+1]; ALL=fit(cv2.erode((src>.5).astype(np.uint8),np.ones((3,3),np.uint8)).astype(np.float32)); FR=None if front is None else fit(src*front[0]); n=0; rng=np.random.default_rng(3)
    todo=[]
    for y in range(0,H-B+1,stp):
        for x in range(0,W-B+1,stp): todo.append((y,x))
    for y in range(0,H-B+1,stp): todo.append((y,W-B))
    for x in range(0,W-B+1,stp): todo.append((H-B,x))
    todo.append((H-B,W-B))
    todo=[t for t in dict.fromkeys(todo) if ((want[t[0]:t[0]+B,t[1]:t[1]+B]>.02)&(k[t[0]:t[0]+B,t[1]:t[1]+B]==0)).any()]
    while todo:
        sh=[k[y:y+B,x:x+B].mean() for y,x in todo]; i=int(np.argmax(sh)); y,x=todo.pop(i); m=k[y:y+B,x:x+B]; room=ALL if FR is None or front[1][y:y+B,x:x+B].mean()<.5 else FR; T=h(c[y:y+B,x:x+B].astype(np.float32)); M=(h((m*255).astype(np.uint8))>250).astype(np.float32)
        if M.sum()<20: p=rng.integers(0,room.sum()); yy,xx=np.argwhere(room)[p]
        else:
            e=cv2.matchTemplate(S.astype(np.float32),T,cv2.TM_SQDIFF,mask=np.repeat(M[...,None],3,2)); e=np.where(room>0,e,1e18); j=np.argsort(e.ravel())[:3]; j=j[e.ravel()[j]<=e.ravel()[j[0]]*1.05+1]; yy,xx=np.unravel_index(rng.choice(j),e.shape)
        P=SRC[yy*2:yy*2+B,xx*2:xx*2+B] if (SRC:=go_on.src) is not None else None; d=cv2.distanceTransform(np.pad(m,1,constant_values=1),cv2.DIST_L2,5)[1:-1,1:-1]; w=np.clip(d/keep,0,1)*(m>0)+0; w=w if m.any() else np.zeros_like(d); c[y:y+B,x:x+B]=c[y:y+B,x:x+B]*w[...,None]+P*(1-w[...,None]); k[y:y+B,x:x+B]=1; n+=1
        todo=[t for t in todo if ((want[t[0]:t[0]+B,t[1]:t[1]+B]>.02)&(k[t[0]:t[0]+B,t[1]:t[1]+B]==0)).any()]
    return c,n
go_on.src=None
def save(name, c, al, q=84):
    o=np.dstack([np.clip(c,0,255),np.clip(al,0,1)*255]).round().astype(np.uint8); from PIL import Image; Image.fromarray(o,'RGBA').save(name,'WEBP',quality=q,method=6,alpha_quality=92,exact=False); import os; return os.path.getsize(name)
