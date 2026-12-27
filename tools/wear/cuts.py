"""every figure of a sheet taken apart: skin, what is worn above, below, on the feet, over it all. The measures are those of the body, 512 × 1024; everything is kept twice as large"""
import sys, json, os, numpy as np, cv2; from PIL import Image; from scipy import ndimage as nd
from dress import *; from grid import fig
Z=2; OY=112; W2,H2=CW*Z,CH*Z; YY,XX=np.mgrid[0:H2,0:W2].astype(np.float32); X1,Y1=(XX+.5)/Z,(YY+.5)/Z; OUT='out/'
blur=lambda v,s: cv2.GaussianBlur(v.astype(np.float32),(0,0),s)
def ell(r): r=max(1,int(round(r*Z))); return cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,)*2)
def ero(m,r): return cv2.erode(m.astype(np.uint8),ell(r),borderValue=0)>0
def dil(m,r): return cv2.dilate(m.astype(np.uint8),ell(r))>0
def line(p,x): p=sorted(p); return np.interp(x,[a for a,_ in p],[b for _,b in p]).astype(np.float32)
def poly(p,s=0): m=np.zeros((H2,W2),np.uint8); cv2.fillPoly(m,[np.round(np.array(p,np.float32)*Z*16).astype(np.int32)],1,shift=4); return blur(m,s*Z) if s else m>0
def both(p): return [(512-x,y) for x,y in p]
SKIN=lambda B: (lambda r,g,b,l: ((r-g)>.13*r)&((r-g)<.40*r)&((g-b)>.02*r)&((g-b)<.24*r)&(r>92))(B[...,0],B[...,1],B[...,2],0)
HAND={}
def hands(s): # where the hands are, as the body itself has them
    if s not in HAND: a=np.array(Image.open(f'{s}.png').convert('RGBA')).astype(np.float32); m=((a[...,0]-a[...,2])>.12*a[...,0])&(a[...,3]>60)&(np.arange(CH)[:,None]>500); HAND[s]=cv2.resize(cv2.dilate(m.astype(np.uint8),np.ones((9,9),np.uint8)),(W2,H2))>0
    return HAND[s]
def fill(C,ok,reach): # colours from the nearest place that is trusted
    i=nd.distance_transform_edt(~ok,return_distances=False,return_indices=True); return np.where(ok[...,None],C,C[i[0],i[1]])
def part(C,A,m,soft=.55,trust=1.1): # one label: soft at its edge, its colours from inside
    k=blur(m,soft*Z); k=step(k,.22,.78); al=np.minimum(A,k); ok=ero(m&(A>.96),trust); 
    if ok.sum()<50: ok=m&(A>.9)
    C=nogreen(C,A,m); near=dil(m,3); F=fill(C,ok,8); F=np.where(near[...,None],F,C); F2=np.dstack([blur(F[...,e],.5*Z) for e in range(3)]); w=np.clip(nd.distance_transform_edt(m)/(trust*Z+.01),0,1)[...,None]; return np.where(ok[...,None],C,F*w+F2*(1-w)).astype(np.float32),al.astype(np.float32)
def nogreen(C,A,m,deep=4.2): # the green sheet shines a little way into every edge: there the colour keeps its light, but no more green than the cloth further in has
    ok=ero(m&(A>.96),deep)
    if ok.sum()<200: return C
    i,d=None,None; d,i=nd.distance_transform_edt(~ok,return_indices=True); q=(m|dil(m,2))&~ok&(d<14*Z); S=np.dstack([blur(np.where(ok,C[...,e],0),1.6*Z) for e in range(3)])/np.maximum(blur(ok.astype(np.float32),1.6*Z),1e-3)[...,None]; R=S[i[0],i[1]]
    L=np.array([.299,.587,.114],np.float32); k=np.clip((C@L)/np.maximum(R@L,1),0,1.6); over=(C[...,1]-.5*(C[...,0]+C[...,2]))-(R[...,1]-.5*(R[...,0]+R[...,2]))*k; over=np.where(q,np.clip(over,0,None),0); C=C.copy(); C[...,1]-=over; C+=over[...,None]*.25*np.array([1,0,1],np.float32); w=step(over,12,42)[...,None]; C=C*(1-w)+R*np.minimum(k,1)[...,None]*w; return np.clip(C,0,255)
def parted(B,A,marks): # the picture's own edges decide between the marked places
    m=np.zeros((H2,W2),np.int32); 
    for v,q in marks.items(): m[q]=v
    im=B*A[...,None]+np.array([0,255,0],np.float32)*(1-A[...,None]); im=np.dstack([blur(im[...,e],.6) for e in range(3)]).clip(0,255).astype(np.uint8); m[(A<.04)&(m==0)]=99; cv2.watershed(im[:,:,::-1].copy(),m); e=m==-1
    if e.any(): i=nd.distance_transform_edt(e,return_distances=False,return_indices=True); m=m[i[0],i[1]]
    return m
items=[]
def save(s,k,n,C,A,suffix='',**o):
    al=A>.012; ys=np.flatnonzero(al.any(1)); xs=np.flatnonzero(al.any(0))
    if len(ys)==0: return None
    y0,y1,x0,x1=ys[0],ys[-1]+1,xs[0],xs[-1]+1; q=np.dstack([C,A*255])[y0:y1,x0:x1]; Image.fromarray(np.clip(q,0,255).round().astype(np.uint8),'RGBA').save(f'{OUT}{s}-{k}-{n}{suffix}.webp',quality=90,alpha_quality=92,method=5); return dict(s=s,k=k,n=n,x=int(x0),y=int(y0)+OY,w=int(x1-x0),h=int(y1-y0),**o)
def lum(C): return C@np.array([.299,.587,.114],np.float32)
def shade_of(C,A): m=A>.9; return [round(float(v)) for v in np.median(C[m],0)]
def add(s,k,n,C,A,skin=None,**o):
    q,l,st,_=cv2.connectedComponentsWithStats((A>.08).astype(np.uint8),connectivity=8) # no crumbs
    if q>2: big=st[1:,4].max(); A=np.where(np.isin(l,[i for i in range(1,q) if st[i,4]<.02*big]),0,A).astype(np.float32)
    it=save(s,k,n,C,A,**o); 
    if skin is not None and (skin[1]>.3).sum()>60: j=save(s,k,n,skin[0],skin[1],suffix='-s'); it['skin']=[j['x'],j['y'],j['w'],j['h']]
    it['c']='#%02x%02x%02x'%tuple(shade_of(C,A)); items.append(it); return it
HEADM={}
def headmask(s): # our own head as it stands on the template
    if s not in HEADM: import tmpl; sc,y0,L=tmpl.HEAD[s]; h=tmpl.head(s,L); w=round(1200*sc*Z); h=h.resize((w,round(1204*sc*Z)),Image.LANCZOS); o=np.zeros((H2,W2),np.float32); a=np.array(h)[...,3]/255.; x=W2//2-w//2; o[y0*Z:y0*Z+a.shape[0],x:x+w]=a; HEADM[s]=o>.4
    return HEADM[s]
JAW={'m':[(200,170),(203.3,187),(209.7,200.6),(213.6,212.2),(216.8,217.5),(222.1,222.8),(228.4,228.1),(234.8,233),(241.2,237),(247.5,239.2),(256,240.2)],'f':[(200,170),(214,212),(227.7,225.8),(232.5,229.5),(238.4,233.1),(244.3,236.1),(250.1,238.5),(256,239.9)]}
def jaw(s): p=JAW[s]; return p+both(p[:-1][::-1])
def arms_of(A,side): # below the armpits a strip of the green stands between arm and body
    n,l,st,_=cv2.connectedComponentsWithStats(((A>.5)&(Y1>408)&(Y1<645)).astype(np.uint8),connectivity=4); o=np.zeros_like(A,bool)
    for i in range(1,n):
        if st[i,4]>400 and st[i,1]<=411*Z and (st[i,0]+st[i,2]<(256-24)*Z or st[i,0]>(256+24)*Z): o|=l==i
    return dil(o,1.2) if o.sum()>4000 else (np.abs(X1-256)>side)&(Y1<660)
def takeapart(p,s,i,hem=None,foot=None,lid=None,side=100,skin=True,extra=None,knee=692,bare=False,shorts=None,only=None,neck=True,cuff=None):
    """hem: where what is worn above ends; foot: where the shoes begin; lid: what lies above it is head or scarf"""
    B,A=fig(p,s,i,Z); sk=SKIN(B)&(A>.9); full=A>.95; marks={}; chin=line(jaw(s),X1); arm=arms_of(A,side)
    if lid is None: hd=headmask(s)|((Y1<chin)&(np.abs(X1-256)<58)); headzone=ero(hd,2); nohead=~dil(hd,1.5)&(Y1>225)
    else: l=line(lid,X1); headzone=Y1<l-2.5; nohead=Y1>l+2.5
    marks[1]=headzone&(A>.5); hz=hands(s); zone=(poly(neck) if isinstance(neck,list) else (np.abs(X1-256)<62)&(Y1<330) if neck else np.zeros_like(arm))|((arm|((np.abs(X1-256)>86)&(Y1>350)&(Y1<=414))) if bare else hz&(Y1<640))|((Y1>knee) if skin=='legs' else (Y1>line(foot,X1)+1.5)&(Y1<line(foot,X1)+(60 if skin=='toes' else 9 if skin=='ankles' else 18)) if skin in ('ankles','toes','boots') else np.zeros_like(arm)); sk=sk&~((Y1>640)&~only(B)) if only else sk; sk=sk&~((np.abs(X1-256)>80)&(Y1<line(cuff,X1)+.8)) if cuff else sk; m=ero(sk&zone,1.2)&nohead; marks[2]=m if skin else np.zeros_like(m)
    cloth=full&~dil(sk&zone,1.6)&nohead if skin else full&nohead; h=line(hem,X1) if hem else np.full_like(X1,2000); f=line(foot,X1) if foot else np.full_like(X1,2000)
    marks[3]=ero(cloth,.6)&((Y1<np.minimum(h,f)-3.2)|arm); marks[4]=ero(cloth,.6)&(Y1>h+3.2)&(Y1<f-3.2)&~arm; marks[5]=ero(cloth,.6)&(Y1>f+3.2)
    if isinstance(neck,list): P=poly(neck); near_=(np.abs(X1-256)<62)&(Y1>244)&(Y1<334); marks[2]=marks[2]|(ero(P,1.1)&near_&(A>.9)); marks[3]=(marks[3]&~dil(P,.4))|(near_&~dil(P,1.1)&(A>.95)); marks[1]=marks[1]&~marks[3]
    if shorts: j=line(shorts,X1); marks[2]=(marks[2]&~((Y1>600)&(Y1<j+3.2)))|((Y1>j+3.2)&(Y1<knee+16)&full); marks[4]=(marks[4]&~((Y1>j-3.2)&(Y1<knee+22)))|((Y1>j-24)&(Y1<j-3.2)&full&~arm)
    if extra: extra(marks,B,A)
    M=tidy(parted(B,A,marks),A,s); return B,A,M
def tidy(M,A,s): # thin strips and crumbs of cloth along arms and hands belong to what lies beside them
    z=(np.abs(X1-256)>80)&(Y1<660); L=M==3; op=dil(ero(L&z,1.7),2.2)&L; M=M.copy(); M[L&z&~op]=0; hz=hands(s)&(Y1>572)&(np.abs(X1-256)>(118 if s=='m' else 92)); M[hz&np.isin(M,(3,4,5))]=0
    for v in (2,3,4,5,6):
        n,l,st,_=cv2.connectedComponentsWithStats((M==v).astype(np.uint8),connectivity=4)
        if n>2: big=st[1:,4].max(); bad=[i for i in range(1,n) if st[i,4]<max(90,.004*big)]; M[np.isin(l,bad)]=0
    e=(M==0)&(A>.03)
    if e.any(): i=nd.distance_transform_edt((M==0)|(M==99),return_distances=False,return_indices=True); q=M[i[0],i[1]]; M=np.where(e,q,M)
    return M
def view(s,parts,name='h.jpg',head=True,ground=(217,194,248)):
    o=np.zeros((H2+OY,W2,3),np.float32)+np.array(ground,np.float32)
    for C,Al in parts: a=Al[...,None]; o[OY:]=o[OY:]*(1-a)+C*a
    return o

TONE={'m':(236,178,152),'f':(238,178,152)} # hands and arms, in the tone of our heads
CHEST={'m':(240,182,156),'f':(243,185,158)}
NECK={'m':(224,152,120),'f':(238,165,133)} # and the neck right below the chin
def skinned(C,A,s): # the skin of the picture in the tone of our own heads
    C=C.copy(); 
    for m,t in (((np.abs(X1-256)>80)&(Y1<660),TONE[s]),((Y1>=660),TONE[s])):
        q=m&(A>.9)&(lum(C)>120)
        if q.sum()>400: g=np.array(t,np.float32)/np.median(C[q],0); C=np.where(m[...,None],C*g,C)
    ys=np.arange(238,322); g=np.full((len(ys),3),np.nan,np.float32) # row by row down the neck, from our own tone under the chin to that of the chest
    for a_,y in enumerate(ys):
        r=C[int(y*Z)][(A[int(y*Z)]>.92)&(np.abs(X1[0]-256)<22)]
        if len(r)>20: t=step(float(y),246,284); g[a_]=(np.array(NECK[s],np.float32)*(1-t)+np.array(CHEST[s],np.float32)*t)/np.median(r,0)
    if np.isfinite(g[:,0]).sum()>4:
        ok=np.isfinite(g[:,0]); g=np.stack([np.interp(ys,ys[ok],g[ok,e]) for e in range(3)],1); g=cv2.GaussianBlur(g.astype(np.float32),(1,0),0,sigmaX=.1,sigmaY=2.2) if False else np.stack([nd.gaussian_filter1d(g[:,e],2.2,mode='nearest') for e in range(3)],1); w=((np.abs(X1-256)<70)&(Y1<345)).astype(np.float32); C=C*(1+(np.dstack([np.interp(Y1,ys,g[:,e]) for e in range(3)])-1)*w[...,None])
    return np.clip(C,0,255)

def neckskin(M,B,A,s): # the neck of the picture belongs to the skin from the chin downwards
    return ((M==1)|(M==2))&(Y1>line(jaw(s),X1)-5)&(np.abs(X1-256)<np.where(Y1<250,39 if s=='m' else 28.5,60))&(Y1<330)&(A>.5)&SKIN(B)
def downwards(C,A,h,dn): # and downwards
    src=np.clip(2*(h-3)-Y1,0,CH-1); m=(Y1>h-3)&(Y1<h-3+dn); mx=(X1*Z-.5).astype(np.float32); my=(src*Z-.5).astype(np.float32); C2=np.dstack([cv2.remap(C[...,e],mx,my,cv2.INTER_LINEAR) for e in range(3)]); A2=cv2.remap(A,mx,my,cv2.INTER_LINEAR); return np.where(m[...,None],C2,C),np.where(m,A2,np.where(Y1>=h-3+dn,0,A)).astype(np.float32)
def upwards(C,A,h,up,wide=0,gap=0): # gap: how much below the line is still in the shade of what lies above
    if gap: C2=C.copy(); src=np.clip(2*(h+4.5+gap)-Y1,0,CH-1); mx=(X1*Z-.5).astype(np.float32); my=(src*Z-.5).astype(np.float32); M2=np.dstack([cv2.remap(C[...,e],mx,my,cv2.INTER_LINEAR) for e in range(3)]); t=step(Y1,h+1+gap,h+4.5+gap)[...,None]; C=np.where((Y1>h)[...,None],M2*(1-t)+C*t,C) # what is covered in the picture goes on upwards, mirrored at the line h
    src=np.clip(2*(h+4.5)-Y1,0,CH-1); m=(Y1<h+4.5)&(Y1>h+4.5-up); mx=(X1*Z-.5).astype(np.float32); my=(src*Z-.5).astype(np.float32); C2=np.dstack([cv2.remap(C[...,e],mx,my,cv2.INTER_LINEAR) for e in range(3)]); A2=cv2.remap(A,mx,my,cv2.INTER_LINEAR); t=step(Y1,h+2.5,h+4.5); A2=A2*step(wide-np.abs(X1-256),0,2) if wide else A2; return np.where(m[...,None],C2*(1-t[...,None])+C*t[...,None],C),np.where(m,A2*(1-t)+A*t,np.where(Y1<=h+4.5-up,0,A)).astype(np.float32)
def shoes(B,A,M,foot,s,n,toes=False,up=9): # the shoes, a little of them under the hem, and the skin that shows in them
    F,Fa=part(B,A,M==5); f=line(foot,X1); F,Fa=upwards(F,Fa,f,up) if up else (F,Fa); d=np.minimum(np.abs(X1-202),np.abs(X1-309 if s=='m' else X1-309)); Fa=Fa*np.where(Y1<f+2,step(24-d,0,3),1); sk=None
    if toes: S,Sa=part(B,A,(M==2)&(Y1>f-1),trust=2); S=skinned(S,Sa,s); S,Sa=upwards(S,Sa,f,9); sk=(S,Sa)
    add(s,'shoe',n,F,Fa,sk)
def mask(s,k,n,it,w): # what takes on another colour
    y,x,h,w_=it['y']-OY,it['x'],it['h'],it['w']; q=(np.clip(w[y:y+h,x:x+w_],0,1)*255).round().astype(np.uint8); im=Image.fromarray(np.dstack([q*0+255]*3+[q])).resize((max(1,w_//2),max(1,h//2)),Image.LANCZOS); im.save(f'{OUT}{s}-{k}-{n}-m.webp',quality=70,alpha_quality=80,method=5); it['m']=1
def sat(B): return (B.max(2)-B.min(2))/np.maximum(B.max(2),1)
