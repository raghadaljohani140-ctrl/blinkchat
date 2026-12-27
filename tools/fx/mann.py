# the six pictures on one mannequin: what differs from the bare head is what is worn
from cutfx import *
from pack import *
SIX=['queen','hijab','bunny','dog','devil','angel']
def bare():
    """the head with nothing on it: at every place what most of the pictures show"""
    A=np.stack([load(n) for n in SIX]); green=(A[...,1]-np.maximum(A[...,0],A[...,2])>90); return A,green
def skinlike(a): r,g,b=a[...,0],a[...,1],a[...,2]; return ((r>g+12)&(g>b+4)&(r>120)&(r-b<130)).astype(np.float32)
def base():
    A,G=bare(); w=np.stack([skinlike(a)*(~g) for a,g in zip(A,G)]); n=w.sum(0); B=np.where(w[...,None]>0,A,np.nan); import warnings; warnings.simplefilter('ignore'); m=np.nanmedian(B,0); return np.nan_to_num(m).astype(np.float32),n
if __name__=='__main__':
    m,n=base(); np.savez_compressed('/tmp/bare.npz',m=m.astype(np.uint8),n=n.astype(np.uint8)); cv2.imwrite('/tmp/z/a.jpg',cv2.resize(m[:,:,::-1],None,fx=.5,fy=.5).astype(np.uint8)); v=[]
    for k in SIX:
        a=load(k); d=np.abs(a-m).max(2)*(n>1); v.append(cv2.resize(np.clip(d*3,0,255),None,fx=.33,fy=.33,interpolation=cv2.INTER_AREA))
    cv2.imwrite('/tmp/z/b.jpg',np.hstack(v).astype(np.uint8))
