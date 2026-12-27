import numpy as np, cv2
SHEETS={}
def sheet(n):
    if n not in SHEETS: SHEETS[n]=cv2.imread('/home/claude/cut/'+n).astype(np.float32)
    return SHEETS[n]
def grab(x,y,w,h,p=4,only=True,src='sheet.png'): # one piece: the green goes, softly at the edges, and leaves no tint
    I=sheet(src); x0,y0=max(0,x-p),max(0,y-p); q=I[y0:y+h+p,x0:x+w+p]; b,g,r=q[...,0],q[...,1],q[...,2]; o=np.maximum(r,b); d=g-o; a=1-np.clip((d-24)/(170-24),0,1); a=np.where(a>.985,1,a)
    if only: m=(a>.3).astype(np.uint8); n,l,st,_=cv2.connectedComponentsWithStats(m,connectivity=8); k=1+np.argmax(st[1:,4]); keep=[k]+[i for i in range(1,n) if st[i,4]>st[k,4]*.2 and st[i,0]>0 and st[i,0]+st[i,2]<q.shape[1]]; a=a*cv2.dilate(np.isin(l,keep).astype(np.uint8),np.ones((3,3)))
    A=np.maximum(a,.05)[...,None]; C=(q-(1-A)*np.array([4,250,3],np.float32))/A; C[...,1]=np.minimum(C[...,1],np.maximum(C[...,0],C[...,2])+(C[...,1]-np.maximum(C[...,0],C[...,2])>14)*0+4); return np.dstack([np.clip(C,0,255),a*255]).astype(np.float32),(x0,y0)
def up(P,s): # larger, crisp, alpha worked in
    a=P[...,3:]/255; Q=np.dstack([P[...,:3]*a,P[...,3:]]); h,w=P.shape[:2]; Q=cv2.resize(Q,(max(1,round(w*s)),max(1,round(h*s))),interpolation=cv2.INTER_LANCZOS4 if s>1 else cv2.INTER_AREA); g=cv2.GaussianBlur(Q,(0,0),max(.6,.75*s)); Q=Q+(Q-g)*.75; A=np.clip(Q[...,3:],0,255); return np.dstack([np.clip(Q[...,:3],0,A),A])
def lay(D,Q,x,y,k=1.0):
    x,y=round(x),round(y); H,W=D.shape[:2]; h,w=Q.shape[:2]; x0,y0,x1,y1=max(0,x),max(0,y),min(W,x+w),min(H,y+h)
    if x1<=x0 or y1<=y0: return D
    q=Q[y0-y:y1-y,x0-x:x1-x]*k; a=q[...,3:]/255; D[y0:y1,x0:x1,:3]=D[y0:y1,x0:x1,:3]*(1-a)+q[...,:3]; 
    if D.shape[2]==4: D[y0:y1,x0:x1,3:]=D[y0:y1,x0:x1,3:]*(1-a)+q[...,3:]
    return D
def opening(P): # of hair: the inner edges a little above the tips, the lowest hair in the middle
    a=P[...,3]>128; ys=np.where(a.any(1))[0]; xs=np.where(a.any(0))[0]; c=(xs[0]+xs[-1])//2; y=int(ys[0]+(ys[-1]-ys[0])*.82); r=a[y]; l=q=c
    while l>0 and not r[l]: l-=1
    while q<len(r)-1 and not r[q]: q+=1
    col=np.where(a[:,c-5:c+6].sum(1)>=6)[0]; return l,q,col[-1],ys[-1],ys[0]
