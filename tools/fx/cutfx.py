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
NET=np.array(json.load(open('/home/claude/fx/net.json'))).reshape(-1,3); HOLES=[[33,7,163,144,145,153,154,155,133,173,157,158,159,160,161,246],[263,249,390,373,374,380,381,382,362,398,384,385,386,387,388,466],[78,95,88,178,87,14,317,402,318,324,308,415,310,311,312,13,82,81,80,191]]; FULL=np.vstack([NET]+[[[r[0],r[i],r[i+1]] for i in range(1,len(r)-1)] for r in HOLES])
def xy(name): return np.array(PTS[name])[:468,:2].astype(np.float32)
def wrap(img, src, dst, shape):
    """the face of one picture laid on that of another, triangle by triangle"""
    H,W=shape[:2]; mx=np.full((H,W),-1,np.float32); my=mx.copy()
    for t in FULL:
        d=dst[t]; s=src[t]; x0,y0=np.floor(d.min(0)-1).astype(int); x1,y1=np.ceil(d.max(0)+2).astype(int); x0,y0=max(0,x0),max(0,y0); x1,y1=min(W,x1),min(H,y1)
        if x1<=x0 or y1<=y0: continue
        gx,gy=np.meshgrid(np.arange(x0,x1,dtype=np.float32),np.arange(y0,y1,dtype=np.float32)); A=np.array([[d[0,0],d[1,0],d[2,0]],[d[0,1],d[1,1],d[2,1]],[1,1,1]],np.float64); de=np.linalg.det(A)
        if abs(de)<1e-3: continue
        B=np.linalg.inv(A); l=[B[i,0]*gx+B[i,1]*gy+B[i,2] for i in range(3)]; ok=(l[0]>=-.02)&(l[1]>=-.02)&(l[2]>=-.02); mx[y0:y1,x0:x1][ok]=(l[0]*s[0,0]+l[1]*s[1,0]+l[2]*s[2,0])[ok]; my[y0:y1,x0:x1][ok]=(l[0]*s[0,1]+l[1]*s[1,1]+l[2]*s[2,1])[ok]
    out=cv2.remap(img.astype(np.float32),mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE); return out,(mx>=0).astype(np.float32)
BROW=[[70,63,105,66,107,55,65,52,53,46],[300,293,334,296,336,285,295,282,283,276]]; LIP=[61,146,91,181,84,17,314,405,321,375,291,409,270,269,267,0,37,39,40,185]
def hull(name, ids, grow=1.0, soft=0, shape=(1536,1024), up=0):
    p=xy(name)[ids]; m=p.mean(0); q=m+(p-m)*grow; q[:,1]-=up; h=cv2.convexHull(q.astype(np.float32))[:,0]; return poly(shape,h,soft)
def strands(c, much=1.0, s=5):
    """where single hairs stand out, brighter or darker than what is round about: −1…1"""
    l=(c@np.array([.299,.587,.114],np.float32)).astype(np.float32); h=l-blur(l,s); return np.clip(h/(2.2*np.sqrt(blur(h*h,24))+2)*much,-1,1)
def furry(soft, c, much=.55, lo=.32, hi=.68, s=5): return step(soft+strands(c,1,s)*much*.5*(soft>.004)*(soft<.996),lo,hi)
def longer(c, al, PAD, LOW, left, right, y0, gap=None, B=128, stp=80, keep=24, front=None, first=1000, fur=0):
    """the picture carried on at both sides and below. left, right: its outline there, from the edge of the picture down; y0: where the outline leaves it"""
    H,W=al.shape; h,w=H+LOW,W+2*PAD; C=np.zeros((h,w,3),np.float32); A=np.zeros((h,w),np.float32); C[:H,PAD:PAD+W]=c; A[:H,PAD:PAD+W]=al; sh=lambda l:[(x+PAD,y) for x,y in l]
    full=poly((h,w),sh([(6,y0[0]-90)])+sh(curve(left))+sh(curve(right))[::-1]+sh([(W-6,y0[1]-90)]),.9); g=0 if gap is None else poly((h,w),sh(gap),.9); yy=np.arange(h)[:,None]; xx=np.arange(w)[None]
    know=np.zeros((h,w),np.float32); know[:H-2,PAD+2:PAD+W-2]=al[:H-2,2:W-2]>.985; know*=(yy>first); src=know.copy(); src[:first+60]=0; go_on.src=C.copy(); side=(xx<PAD)|(xx>=PAD+W); want=full*(1-g)*(yy>min(y0)-60)*(side|(yy>H-3)|(xx<PAD+3)|(xx>PAD+W-4)); C2,n=go_on(C,np.where(want>.02,0,np.where(know>0,1,0)).astype(np.float32),want,src,B=B,stp=stp,keep=keep,front=front(h,w,xx,yy) if front else None)
    wr=blur(cv2.dilate((want>.02).astype(np.float32),np.ones((13,13),np.uint8)),3)*np.where(yy<H,np.pad((al>.98).astype(np.float32),((0,LOW),(PAD,PAD)),constant_values=1),1); C2=C*(1-wr[...,None])+C2*wr[...,None]; out=full*(1-g)
    if fur: out=furry(blur(np.ascontiguousarray(out),fur),C2)
    A2=np.where(yy<H,A,0); A2=np.where(side&(yy>=np.where(xx<PAD,y0[0],y0[1])-40),out,np.where(side,0,A2)); A2=np.where(yy>=H-3,out,A2); C2=C2*(1-.35*step(np.where(xx<PAD,PAD-xx,xx-PAD-W),0,PAD)*side)[...,None]; print('pieces',n); return C2,A2.astype(np.float32)
def key2(a, reach=60, chroma=1.0):
    """for fur and hair: at the edge the colour of what is behind it is taken from the coat itself, a little further in"""
    bg=np.median(a[5:60,5:60].reshape(-1,3),0); hi=np.maximum(a[...,0],a[...,2]); e=a[...,1]-hi; green=(e>150).astype(np.uint8); solid=((e<3)&(cv2.dilate((e>14).astype(np.uint8),np.ones((9,9),np.uint8))==0)).astype(np.float32)
    F=fill(a,solid,8); v=F-bg; al=np.clip(((a-bg)*v).sum(2)/np.maximum((v*v).sum(2),1),0,1); al=step(al,.03,.97); near=cv2.dilate(green,np.ones((3,3),np.uint8)); d=cv2.distanceTransform((near==0).astype(np.uint8),cv2.DIST_L2,5); band=(1-step(d,reach*.6,reach)); spill=np.clip(e/22,0,1)*band
    f=(a-(1-al)[...,None]*bg)/np.maximum(al,.08)[...,None]; lum=lambda q: q@np.array([.299,.587,.114],np.float32); k=np.clip(lum(f)/np.maximum(lum(F),1),.55,1.5); g=F*k[...,None]; f=f*(1-spill[...,None])+g*spill[...,None]; hi=np.maximum(f[...,0],f[...,2]); f[...,1]=np.minimum(f[...,1],hi); q=F[...,1]/np.maximum(np.maximum(F[...,0],F[...,2]),1); far=(d>90)&(e<3)&(a.sum(2)>60); q=np.minimum(q,np.median((a[...,1]/np.maximum(np.maximum(a[...,0],a[...,2]),1))[far])*1.12); f[...,1]=f[...,1]*(1-band)+np.minimum(f[...,1],hi*q*1.03)*band; al=np.where(band>0,1-(1-al)*np.maximum(band,.0),1); al=np.where(e<3,1,al); return np.clip(f,0,255).astype(np.float32),al.astype(np.float32)
