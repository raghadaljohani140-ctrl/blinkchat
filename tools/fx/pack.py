# pack.py: what the app gets of one filter: ship/NAME.json with ship/NAME-wear.webp, -info.webp, -paint.webp, -shade.webp
import base64,json,numpy as np,cv2
from PIL import Image
from cutfx import PTS,save,load
def points(name,scale=1.0,move=(0,0)): p=np.array(PTS[name])[:468].astype(float); p[:,:2]+=move; return p
def skin(name,pts=None):
    a=load(name); p=np.array(PTS[pts or name]); q=[a[int(p[i][1])-6:int(p[i][1])+7,int(p[i][0])-6:int(p[i][0])+7].mean((0,1)) for i in (50,280,6)]; return (np.mean(q,0)/255).round(4).tolist()
def flat(name,kind,c,al=None,q=90):
    c=np.clip(c,0,255)
    if al is not None: return save(f'ship/{name}-{kind}.webp',c,al,q)
    Image.fromarray(c.round().astype(np.uint8)).save(f'ship/{name}-{kind}.webp','WEBP',quality=q,method=6); import os; return os.path.getsize(f'ship/{name}-{kind}.webp')
def pack(name,pts,ref,wear=None,body=None,shade=None,paint=None,own=None,**more):
    """wear, body: colours, alpha, info (or None), where the picture begins on the sheet, and how the engine shall lay it. own: points for what lies on the skin, if they are others"""
    code=lambda p: base64.b64encode(np.round(np.asarray(p)*8).astype('<i2').tobytes()).decode(); d={'p':code(pts),'ref':ref,'sheets':[],**more}; n=0
    if own is not None: d['own']=code(own)
    for kind,x in (('body',body),('wear',wear)):
        if x is None: continue
        if isinstance(x,dict): d[kind]=x; d['sheets']+=[kind]+(['info'] if kind=='wear' else []); continue # another filter's sheet: {..., 'from': its name}
        C,A,I,ox,oy,k=x; d[kind]=dict(w=C.shape[1],h=C.shape[0],ox=ox,oy=oy,**k); d['sheets'].append(kind); n+=save(f'ship/{name}-{kind}.webp',C,A)
        if I is not None: d['sheets'].append('info'); i=cv2.resize(np.clip(I,0,1).astype(np.float32),(C.shape[1]//4,C.shape[0]//4),interpolation=cv2.INTER_AREA); Image.fromarray((i*255).round().astype(np.uint8)).save(f'ship/{name}-info.webp','WEBP',quality=90,method=6)
    if shade is not None: img,box=shade; d['shade']=box; d['sheets'].append('shade'); n+=flat(name,'shade',img)
    if paint is not None: img,al,box=paint; al=al.astype(np.float32).copy(); e=np.minimum(np.minimum(np.arange(al.shape[0])[:,None],np.arange(al.shape[0])[::-1][:,None]),np.minimum(np.arange(al.shape[1])[None],np.arange(al.shape[1])[::-1][None])); al*=np.clip((e-2)/8,0,1); d['paint']=box; d['sheets'].append('paint'); n+=flat(name,'paint',img,al)
    json.dump(d,open(f'ship/{name}.json','w'),separators=(',',':')); print(name,'KB',n//1024,'ref',ref); return d
def dot(name,C,A,cx,cy,size,ox=0,oy=0):
    """a square out of the sheet for the circle in the row"""
    h=size/2; M=np.float32([[180/size,0,-(cx+ox-h)*180/size],[0,180/size,-(cy+oy-h)*180/size]]); p=np.dstack([C*A[...,None],A*255]).astype(np.float32); p=cv2.resize(p,None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA); M[:,:2]*=2; d=cv2.warpAffine(p,M,(180,180),flags=cv2.INTER_AREA); a=np.maximum(d[...,3:],1e-3)/255; Image.fromarray(np.dstack([np.clip(d[...,:3]/a,0,255),d[...,3]]).astype(np.uint8),'RGBA').save(f'ship/{name}-dot.png')
