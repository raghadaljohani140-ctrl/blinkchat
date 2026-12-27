# the owner's pictures as they are, with their rooms; only the face is open. What is before the face (helmet, cloth, hair, crown) is a sheet that turns with the living head; all the rest stands still.
# Everything is mirrored at the end: the camera's picture is shown as in a mirror, and then these stand as they were sent.
import os
from dress import *
X0,X1=108,756; CW=X1-X0 # what fits a phone's screen
def cheeks(n): a=pic(n).astype(np.float32); p=np.array(PTS[n]); return np.mean([a[int(p[i][1])-7:int(p[i][1])+8,int(p[i][0])-7:int(p[i][0])+8].mean((0,1)) for i in (50,280)],0)/255
def empty(c,far):
    """the room without the one who stood in it: what is around him carried on, soft as the rooms are"""
    q=cv2.resize(np.dstack([c*far[...,None],far]).astype(np.float32),(W//4,H//4),interpolation=cv2.INTER_AREA); k=q[...,3]; r=fill(q[...,:3]/np.maximum(k,1e-3)[...,None],(k>.97).astype(np.float32),10); r=cv2.resize(r.astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC); near=fill(c,(far>.98).astype(np.float32),5); m=blur(far.astype(np.float32),10)[...,None]; ok=np.isfinite(near).all(2,keepdims=True)&(near.sum(2,keepdims=True)>1); return np.where(ok,near*np.clip(m*2.2,0,1)+r*(1-np.clip(m*2.2,0,1)),r)
def finish(name,src,man,d,Hm,chin,wide,air,wear,own=None,keep=None):
    """d: parts of the costume; Hm: all that belongs to the drawn head and is taken out of the room; chin: where the face ends; wide: its half width"""
    c=d['raw']; w2,m2=d['body']; ref=cheeks(src); Hm=np.maximum(Hm,cv2.resize(cv2.morphologyEx((cv2.resize(Hm,(W//8,H//8),interpolation=cv2.INTER_AREA)>.3).astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13))).astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR)); person=np.maximum(Hm,m2); far=1-dil(person,7); room=empty(c,far); g=np.random.default_rng(4).normal(0,2.2,(H//2,W//2,1)).astype(np.float32); room=np.clip(room+cv2.resize(g,(W,H))[...,None],0,255); nk=d.get('neck'); base=w2*m2[...,None]+room*(1-m2[...,None]); fl=np.zeros((H,W),np.float32)
    if nk is not None:
        cx=float(np.array(PTS[src])[152][0]); y=(yy/Z-chin)/(wide*2); x=(xx/Z-cx)/wide; sh=(.5+.42*step(y,-.05,.42))*(1-.3*np.clip(np.abs(x)/.82,0,1.2)**2.4); neck=ref[None,None]*255*sh[...,None]; fl=np.clip(nk,0,1)*step(yy,(chin-wide*.75)*Z,(chin-wide*.45)*Z)*step(.98-np.abs(x),0,.16)*(1-m2); base=base*(1-fl[...,None])+neck*fl[...,None]
    zone=dil(np.maximum(Hm,nk if nk is not None else 0),7); sc=c*(1-zone[...,None])+base*zone[...,None]
    f=lambda v: v[:, ::-1]; q=f(sc[:,X0*Z:X1*Z]); q=cv2.resize(np.ascontiguousarray(q),(972,1728),interpolation=cv2.INTER_AREA); Image.fromarray(np.clip(q,0,255).round().astype(np.uint8)).save(f'ship/{name}-scene.webp','WEBP',quality=84,method=6); q=cv2.resize(np.ascontiguousarray(f(fl[:,X0*Z:X1*Z])),(324,576),interpolation=cv2.INTER_AREA); Image.fromarray((np.repeat(q[...,None],3,2)*255).round().astype(np.uint8)).save(f'ship/{name}-flesh.webp','WEBP',quality=88,method=6)
    (kx,tx),(ky,ty)=fit(man,src+'F'); p=MAN(man); k=(kx+ky)/2; p=np.stack([(p[:,0]-tx)/kx,(p[:,1]-ty)/ky,p[:,2]/k],1); C,A,I,b,lay=wear; x0,y0,x1,y1=b; q=[f(v) for v in crop(C,A,b,I)]; dd,n=sheet(name,'wear',np.ascontiguousarray(q[0]),np.ascontiguousarray(q[1]),((1,0),(1,0)),(W0-x1,y0,W0-x0,y1),np.ascontiguousarray(q[2]),1.0,**lay)
    code=lambda p: base64.b64encode(np.round(np.asarray(p)*8).astype('<i2').tobytes()).decode(); o=dict(p=code(p),ref=ref.round(4).tolist(),sheets=['scene','flesh','wear','info'],wear=dd,place=dict(k=1/CW,x=-X0/CW,y=0,air=air,lum=round(float(ref@np.array([.299,.587,.114])),4)))
    if own is not None: o['own']=code(own)
    for key_,v in (keep or {}).items(): o[key_]=v; o['sheets']+=[key_] if key_ in ('shade','paint') else []
    json.dump(o,open(f'ship/{name}.json','w'),separators=(',',':')); 
    if os.path.exists(f'ship/{name}-body.webp'): os.remove(f'ship/{name}-body.webp')
    print(name,'scene',os.path.getsize(f'ship/{name}-scene.webp')//1024,'wear',n//1024); v=cv2.resize(sc[:,X0*Z:X1*Z],(486,864),interpolation=cv2.INTER_AREA); cv2.imwrite(f'/tmp/z/s-{name}.jpg',v[:,:,::-1]); u=sc*(1-A[...,None])+C*A[...,None]; cv2.imwrite(f'/tmp/z/u-{name}.jpg',cv2.resize(u[:,X0*Z:X1*Z],(486,864),interpolation=cv2.INTER_AREA)[:,:,::-1])
def brow(d,src,pts_,low):
    """skin under the edge of a helmet or a cloth, where the living forehead fades out"""
    m=area(pts_,2.5,0)*(1-step(yy,(low-14)*Z,low*Z)); ref=cheeks(src)*255; A=d['a']; C,A2=over((d['w'],A),(np.ones((H,W,3),np.float32)*(ref*.95),m)); I=d['i'].copy(); own_=m*(1-A); I[...,0]=np.maximum(I[...,0],step(own_,.2,.6)); I[...,2]=np.maximum(I[...,2],own_); d.update(w=C,a=A2,i=I)
def head(src,man,d,hat,line,ears,beard,more,chin,wide,y_ear,ring,curl=(58,112)):
    """hair, ears and what is worn on them; the forehead begins where the hair ends"""
    a=pic(src); c=d['raw']; out=snap(a,area(hat,1,0),4); e=np.maximum(*[snap(a,area(v,1,0),3) for v in ears]); out=np.maximum(out,e)
    for h in more: out=out*(1-area(h,1.2,0))
    op=area(line,1.5,0); lum=blur(c@np.array([.299,.587,.114],np.float32),1); near=cv2.distanceTransform((op>.5).astype(np.uint8),cv2.DIST_L2,5)/Z; locks=op*(1-step(lum,*curl))*(1-step(near,9,22))*(yy<y_ear*Z); al=np.maximum(out*(1-op),locks); w=inner(c,np.maximum(al,op*(near<3)*(yy<y_ear*Z)*al),2); w=np.where((locks>.02)[...,None],c,w); ref=cheeks(src)*255
    face=area([tuple(v) for v in np.array(PTS[src])[RIM][:,:2]],2,0); under=np.maximum(op,face)*(1-step(yy,(chin-26)*Z,(chin-6)*Z)); s=shade(np.where(yy<y_ear*Z,al,0).astype(np.float32),op,(0,5),9,.4,(40,22,14)); C,A=over((w,al),(np.ones((H,W,3),np.float32)*(ref*.93),under)); sk=np.maximum(e*(1-op)*step(yy,(y_ear-6)*Z,(y_ear+4)*Z)*step(c[...,0]-c[...,2],16,40),under*(1-al)); front=blur((((al>.35)&(yy<(y_ear+6)*Z))).astype(np.float32),1.5); front=front*(1-step(yy,(y_ear)*Z,(y_ear+16)*Z)); I=np.dstack([1-front,front*0,sk]); xs=[p[0] for p in hat]+[p[0] for v in ears for p in v]; ys=[p[1] for p in hat]; b=(int(min(xs))-14,max(0,int(min(ys))-12),int(max(xs))+14,int(chin)+16)
    Hm=np.maximum(np.maximum(out,op),area(beard,2,0)); mid=float(np.array(PTS[src+'F'])[[234,454],0].mean()); top=float(np.array(PTS[src+'F'])[10][1]); return Hm,(C,A,I,b,dict(stiff=[dict(box=[-99,-99,2000,2000],at=[mid,top],z=.12,ring=ring,deep=.95)]))
def do(name):
    old=json.load(open('ship/'+name+'.json')) if name!='king' else {}
    if name=='cyber':
        cyber(); d=PART[name]; brow(d,'armor',[(318,238),(556,238),(560,330),(308,330)],326); finish(name,'armor','cyber',d,np.maximum(d['m'],area([(318,250),(556,250),(556,470),(500,560),(371,560),(320,470)],2,0)),532,124,[.97,1,1.04],(d['w'],d['a'],d['i'],d['b'],dict(high=140,cover=1)))
    if name=='shayeb':
        shayeb(); d=PART[name]; brow(d,'bisht',[(336,222),(545,222),(556,300),(556,350),(314,350),(314,292),(334,270)],345); Hm=np.maximum(d['m'],area([(330,240),(545,240),(550,420),(530,500),(432,536),(345,500),(320,400)],2,0)); keep={k:old[k] for k in ('shade','silver','much') if k in old}; finish(name,'bisht','shayeb',d,Hm,480,109,[1,1,.98],(d['w'],d['a'],d['i'],d['b'],dict(high=125)),own=MAN('shayeb'),keep=keep)
    if name=='faris':
        faris(); d=PART[name]; brow(d,'knight',[(320,330),(542,330),(542,410),(320,410)],404); Hm=np.maximum(d['m'],area([(324,340),(538,340),(536,560),(500,600),(432,612),(350,600),(326,560)],2,0)); finish(name,'knight','faris',d,Hm,555,105,[1.02,1,.97],(d['w'],d['a'],d['i'],d['b'],dict(high=165)))
if __name__=='__main__':
    for n in sys.argv[1:]: do(n)
