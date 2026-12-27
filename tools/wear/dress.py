"""clothes out of the pictures: every figure laid exactly on the standing body, and taken apart into top, trousers, shoes and skin"""
import sys, json, os, numpy as np, cv2; sys.path.insert(0,'/home/claude/cut'); from PIL import Image; from scipy import ndimage as nd
CW,CH=512,1024 # one body; the pieces are kept twice as large
def step(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def load(p): a=np.array(Image.open(p).convert('RGB')).astype(np.float32); return a
def key(a): # the green goes, softly at the edges, and leaves no tint
    r,g,b=a[...,0],a[...,1],a[...,2]; o=np.maximum(r,b); d=g-o; bg=np.median(a[:12].reshape(-1,3),0); hi=max(60,(bg[1]-max(bg[0],bg[2]))*.7); al=1-np.clip((d-18)/(hi-18),0,1); al=np.where(al>.985,1,al); A=np.maximum(al,.05)[...,None]; C=(a-(1-A)*bg)/A; C=np.clip(C,0,255); m_=np.maximum(C[...,0],C[...,2]); C[...,1]=np.minimum(C[...,1],m_+3); w=np.clip((1-al)*3,0,1)*(np.abs(C[...,0]-C[...,2])<40); C[...,1]=C[...,1]*(1-w)+np.maximum(C[...,1],np.minimum(C[...,0],C[...,2])-2)*w; return C,al
def grey(C,al): return (C@np.array([.299,.587,.114],np.float32))*al+128*(1-al)
FACE={}
def face(s):
    if s not in FACE: f=np.array(Image.open(f'fig-{s}.png').convert('RGBA')).astype(np.float32); g=grey(f[...,:3],f[...,3]/255); FACE[s]=(g,(196,100,316,232) if s=='m' else (200,100,312,236))
    return FACE[s]
def find(C,al,s,k0=None): # where our own head stands in the picture, and how large; k0: what is to be expected
    g,(x0,y0,x1,y1)=face(s); G=grey(C,al).astype(np.float32); t=g[y0:y1,x0:x1].astype(np.float32); top=int(G.shape[0]*.36)
    def look(ks,up=1):
        best=(-9,)
        for k in ks:
            q=cv2.resize(t,None,fx=k*up,fy=k*up,interpolation=cv2.INTER_AREA if k*up<1 else cv2.INTER_CUBIC); g_=G[:top] if up==1 else cv2.resize(G[:top],None,fx=up,fy=up,interpolation=cv2.INTER_CUBIC)
            if q.shape[0]>=g_.shape[0] or q.shape[1]>=g_.shape[1]: continue
            m=cv2.matchTemplate(g_,q.astype(np.float32),cv2.TM_CCOEFF_NORMED); _,v,_,p=cv2.minMaxLoc(m)
            if v>best[0]: best=(v,k,p[0]/up,p[1]/up)
        return best
    b=look(np.arange(.7,1.5,.03) if k0 is None else np.arange(k0*.9,k0*1.1,.02)); b=look(np.arange(b[1]-.03,b[1]+.031,.004),2); v,k,px,py=b
    return v,np.array([[k,0,px-k*x0],[0,k,py-k*y0]],np.float32) # from the body to the picture
def split(al): # the figures of a sheet, from left to right
    m=(al>.5).astype(np.uint8); m=cv2.dilate(m,np.ones((3,3),np.uint8)); n,l,st,_=cv2.connectedComponentsWithStats(m,connectivity=8); big=[i for i in range(1,n) if st[i,3]>al.shape[0]*.55]; big.sort(key=lambda i:st[i,0]); return [(l==i,st[i]) for i in big]
def upright(C,al,M,k=2,dy=None): # the figure in the body's own measure, k times as large; dy: rows of the body → rows of the picture's figure, once its head fits
    X,Y=np.meshgrid((np.arange(CW*k)+.5)/k-.5,(np.arange(CH*k)+.5)/k-.5); X=X.astype(np.float32); Y=Y.astype(np.float32)
    if dy is not None: Y=np.interp(Y[:,0],[a for a,_ in dy],[b for _,b in dy]).astype(np.float32)[:,None].repeat(CW*k,1)
    x=M[0,0]*X+M[0,1]*Y+M[0,2]; y=M[1,0]*X+M[1,1]*Y+M[1,2]; P=np.dstack([C*al[...,None],al*255]).astype(np.float32); Q=cv2.remap(P,x.astype(np.float32),y.astype(np.float32),cv2.INTER_LANCZOS4,borderMode=cv2.BORDER_CONSTANT); s=1/np.hypot(M[0,0],M[1,0])*k; g=cv2.GaussianBlur(Q,(0,0),max(.6,.5*s)); Q=Q+(Q-g)*.7; A=np.clip(Q[...,3:],0,255); C2=np.clip(Q[...,:3],0,None)/np.maximum(A/255,1e-3); return np.clip(C2,0,255),A[...,0]/255
if __name__=='__main__':
    p,s=sys.argv[1:3]; a=load(p); print(a.shape); C,al=key(a); F=split(al); print(len(F),'figures',[tuple(int(v) for v in f[1][:4]) for f in F]); o=np.zeros((CH,CW*(len(F)+1),3),np.float32)+np.array([150,160,190],np.float32); f0=np.array(Image.open(f'fig-{s}.png').convert('RGBA')).astype(np.float32); A=f0[...,3:]/255; o[:,:CW]=o[:,:CW]*(1-A)+f0[...,:3]*A
    for i,(m,st) in enumerate(F):
        x0=max(0,st[0]-12); x1=min(a.shape[1],st[0]+st[2]+12); q=al*cv2.dilate(m.astype(np.uint8),np.ones((5,5),np.uint8)); v,M=find(C[:,x0:x1],q[:,x0:x1],s); B,Al=upright(C[:,x0:x1],q[:,x0:x1],M,1); r=np.flatnonzero((Al>.5).any(1)); print(i,'match',round(float(v),3),'M',M.round(3).tolist(),'rows',r[0],r[-1]); o[:,CW*(i+1):CW*(i+2)]=o[:,CW*(i+1):CW*(i+2)]*(1-Al[...,None])+B*Al[...,None]
    Image.fromarray(o.clip(0,255).astype(np.uint8)).save('fit.jpg',quality=92)
