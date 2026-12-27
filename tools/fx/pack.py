# pack.py: what the app gets of one filter: ship/NAME.json with ship/NAME-wear.webp, -info.webp, -paint.webp, -shade.webp
import base64,json,numpy as np,cv2
from PIL import Image
from cutfx import PTS,save,load
def points(name,scale=1.0,move=(0,0)): p=np.array(PTS[name])[:468].astype(float); p[:,:2]+=move; return p
def skin(name,pts=None):
    a=load(name); p=np.array(PTS[pts or name]); q=[a[int(p[i][1])-6:int(p[i][1])+7,int(p[i][0])-6:int(p[i][0])+7].mean((0,1)) for i in (50,280,6)]; return (np.mean(q,0)/255).round(4).tolist()
def pack(name,pts,ref,wear=None,info=None,off=(0,0),**more):
    d={'p':base64.b64encode(np.round(np.asarray(pts)*8).astype('<i2').tobytes()).decode(),'ref':ref,'sheets':[],**more}; n=0
    if wear is not None:
        C,A=wear; d.update(wear=1,w=C.shape[1],h=C.shape[0],ox=off[0],oy=off[1]); d['sheets']+=['wear','info']; n+=save(f'ship/{name}-wear.webp',C,A); i=cv2.resize(np.clip(info,0,1).astype(np.float32),(C.shape[1]//4,C.shape[0]//4),interpolation=cv2.INTER_AREA); Image.fromarray((i*255).round().astype(np.uint8)).save(f'ship/{name}-info.webp','WEBP',quality=90,method=6)
    json.dump(d,open(f'ship/{name}.json','w'),separators=(',',':')); print(name,'KB',n//1024,'ref',ref)

def dot(name,C,A,cx,cy,size,ox=0,oy=0):
    """a square out of the sheet for the circle in the row"""
    h=size/2; M=np.float32([[180/size,0,-(cx+ox-h)*180/size],[0,180/size,-(cy+oy-h)*180/size]]); p=np.dstack([C*A[...,None],A*255]).astype(np.float32); p=cv2.resize(p,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA); M[:,:2]*=2; d=cv2.warpAffine(p,M,(180,180),flags=cv2.INTER_AREA); a=np.maximum(d[...,3:],1e-3)/255; Image.fromarray(np.dstack([np.clip(d[...,:3]/a,0,255),d[...,3]]).astype(np.uint8),'RGBA').save(f'ship/{name}-dot.png')
