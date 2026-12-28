# the owner's pictures as they are, with their rooms; only the face is open. What is before the face (helmet, cloth, hair, crown) is a sheet that turns with the living head; all the rest stands still.
# Everything is mirrored at the end: the camera's picture is shown as in a mirror, and then these stand as they were sent.
import os
from dress import *
X0,X1=108,756; CW=X1-X0 # what fits a phone's screen
ROOM=None # another place than the picture's own (rooms.py)
def cheeks(n): a=pic(n).astype(np.float32); p=np.array(PTS[n]); return np.mean([a[int(p[i][1])-7:int(p[i][1])+8,int(p[i][0])-7:int(p[i][0])+8].mean((0,1)) for i in (50,280)],0)/255
def empty(c,far):
    """the room without the one who stood in it: what is around him carried on, soft as the rooms are"""
    q=cv2.resize(np.dstack([c*far[...,None],far]).astype(np.float32),(W//4,H//4),interpolation=cv2.INTER_AREA); k=q[...,3]; r=fill(q[...,:3]/np.maximum(k,1e-3)[...,None],(k>.97).astype(np.float32),10); r=cv2.resize(r.astype(np.float32),(W,H),interpolation=cv2.INTER_CUBIC); near=fill(c,(far>.98).astype(np.float32),5); m=blur(far.astype(np.float32),10)[...,None]; ok=np.isfinite(near).all(2,keepdims=True)&(near.sum(2,keepdims=True)>1); return np.where(ok,near*np.clip(m*2.2,0,1)+r*(1-np.clip(m*2.2,0,1)),r)
def finish(name,src,man,d,Hm,chin,wide,air,wear,own=None,keep=None,slim=.8,fur=None):
    """d: parts of the costume; Hm: all that belongs to the drawn head and is taken out of the room; chin: where the face ends; wide: its half width"""
    c=d['raw']; w2,m2=d['body']; ref=cheeks(src); Hm=np.maximum(Hm,cv2.resize(cv2.morphologyEx((cv2.resize(Hm,(W//8,H//8),interpolation=cv2.INTER_AREA)>.3).astype(np.uint8),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13))).astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR)); person=np.maximum(Hm,m2); far=1-dil(person,7); room=empty(c,far) if ROOM is None else ROOM; g=np.random.default_rng(4).normal(0,2.2,(H//2,W//2,1)).astype(np.float32); room=np.clip(room+cv2.resize(g,(W,H))[...,None],0,255); nk=d.get('neck'); base=w2*m2[...,None]+room*(1-m2[...,None]); fl=np.zeros((H,W),np.float32)
    if fur is not None: # the inner side of a fur collar, in the shadow behind the neck: the fur beside it, mirrored
        hole=dil(np.maximum(Hm,nk),7)>.5; rng=np.random.default_rng(7); cols=np.arange(W)
        for y in range(int(fur*Z),min(H,int((fur+120)*Z))):
            e=np.flatnonzero(hole[y])
            if len(e)<9: continue
            for a,way in ((e[0],1),(e[-1],-1)):
                n=int(74*Z); x=a+way*np.arange(n); ok=(x>=0)&(x<W); x=x[ok]; far_=np.arange(n)[ok]/Z; lift=6*np.sin(x*.19)+4*np.sin(x*.47+2)+3*np.sin(x*.83+1); t_=step((y/Z-fur)-far_*.62-lift/Z,-3,6)*step(76-far_,0,16); src_=np.clip(a-way*(far_*Z).astype(int)-way*9*Z,0,W-1); base[y,x]=base[y,x]*(1-t_[:,None])+c[y,src_]*(.66-.3*step(far_,0,34))[:,None]*t_[:,None]
    if nk is not None:
        cx=float(np.array(PTS[src])[152][0]); y=(yy/Z-chin)/(wide*2); x=(xx/Z-cx)/wide; lim=slim+(1.06-slim)*step(y,.02,.36); sh=(.56+.36*step(y,-.02,.42))*(1-.34*np.clip(np.abs(x)/lim,0,1.1)**3); neck=ref[None,None]*255*sh[...,None]; fl=np.clip(nk,0,1)*step(yy,(chin-wide*.8)*Z,(chin-wide*.3)*Z)*step(lim-np.abs(x),0,.09)*(1-m2); base=base*(1-fl[...,None])+neck*fl[...,None]
    zone=dil(np.maximum(Hm,nk if nk is not None else 0),7); sc=c*(1-zone[...,None])+base*zone[...,None] if ROOM is None else base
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
def head(src,man,d,hat,line,ears,beard,more,chin,wide,y_ear,ring,deep,down,extra=(),curl=(58,112),rings=()):
    """hair, ears and what is worn on them; the forehead begins where the hair ends"""
    a=pic(src); c=d['raw']; out=snap(a,area(hat,1,0),4); e=np.maximum(*[snap(a,area(v,1,0),3) for v in ears]); out=np.maximum(out,e)
    for h in extra: out=np.maximum(out,area(h,1.2,0))
    for h in more: out=out*(1-area(h,1.2,0))
    op=area(line,1.5,0); lum=blur(c@np.array([.299,.587,.114],np.float32),1); near=cv2.distanceTransform((op>.5).astype(np.uint8),cv2.DIST_L2,5)/Z; locks=op*(1-step(lum,*curl))*(1-step(near,9,22))*(1-step(yy,(y_ear-46)*Z,(y_ear-8)*Z)); al=np.maximum(out*(1-op),locks); w=inner(c,np.maximum(al,op*(near<3)*(yy<y_ear*Z)*al),2); w=np.where((locks>.02)[...,None],c,w); ref=cheeks(src)*255
    (kx,tx),(ky,ty)=fit(man,src); mp=MAN(man); q_=np.array([((mp[i][0]-tx)/kx,(mp[i][1]-ty)/ky) for i in RIM]); mid_=q_[[8,28],0].mean(); low_=np.array([np.clip((v-(y_ear+8))/(chin-y_ear-8),0,1) for v in q_[:,1]]); q_[:,0]=mid_+(q_[:,0]-mid_)*(1-.3*low_**1.15); q_[:,1]-=np.where(low_>0,42*low_,down); face=area([tuple(v) for v in q_],2.5,0); under=np.maximum(face,dil(op,4)*(1-step(yy,(y_ear-14)*Z,(y_ear+6)*Z))); in_=cv2.distanceTransform((under>.5).astype(np.uint8),cv2.DIST_L2,5)/Z; dim=.74+.21*step(in_,0,17); g_=(c@np.array([.299,.587,.114],np.float32))/float(ref@np.array([.299,.587,.114])); ez=(e*step(yy,(y_ear-6)*Z,(y_ear+4)*Z))[...,None]*.6; w=w*(1-ez)+(ref*np.clip(g_,0,1.12)[...,None]*.97)*ez; s=shade(np.where(yy<y_ear*Z,al,0).astype(np.float32),op,(0,5),9,.4,(40,22,14)); C,A=over((w,al),(ref[None,None]*dim[...,None],under)); sk=np.maximum(e*(1-op)*step(yy,(y_ear-6)*Z,(y_ear+4)*Z)*step(c[...,0]-c[...,2],16,40),under*(1-al)); front=blur((((al>.35)&(yy<(y_ear+6)*Z))).astype(np.float32),1.5); front=front*(1-step(yy,(y_ear)*Z,(y_ear+16)*Z)); I=np.dstack([1-front,front*0,sk]); xs=[p[0] for p in hat]+[p[0] for v in ears for p in v]; ys=[p[1] for p in hat]; b=(int(min(xs))-14,max(0,int(min(ys))-12),int(max(xs))+14,int(chin)+16)
    Hm=np.maximum(np.maximum(out,op),area(beard,2,0)); mid=float(np.array(PTS[src+'F'])[[234,454],0].mean()); top=float(np.array(PTS[src+'F'])[10][1]); flat=[dict(box=q,at=[mid,top],z=.75,by=[0,down,1]) for q in rings]; return Hm,(C,A,I,b,dict(stiff=flat+[dict(box=[-99,-99,2000,2000],at=[mid,top],z=.12,ring=ring,deep=deep,by=[0,down,1])]))
def do(name):
    old=json.load(open('ship/'+name+'.json')) if name!='king' else {}
    if name=='cyber':
        cyber(); d=PART[name]; brow(d,'armor',[(318,238),(556,238),(560,330),(308,330)],326); finish(name,'armor','cyber',d,np.maximum(d['m'],area([(318,250),(556,250),(556,470),(500,560),(371,560),(320,470)],2,0)),532,124,[.97,1,1.04],(d['w'],d['a'],d['i'],d['b'],dict(high=140,cover=1)))
    if name=='shayeb':
        shayeb(); d=PART[name]; brow(d,'bisht',[(336,222),(545,222),(556,300),(556,350),(314,350),(314,292),(334,270)],345); Hm=np.maximum(d['m'],area([(330,240),(545,240),(550,420),(530,500),(432,536),(345,500),(320,400)],2,0)); keep={k:old[k] for k in ('shade','silver','much') if k in old}; finish(name,'bisht','shayeb',d,Hm,480,109,[1,1,.98],(d['w'],d['a'],d['i'],d['b'],dict(high=125)),own=MAN('shayeb'),keep=keep)
    if name=='faris':
        faris(); d=PART[name]; brow(d,'knight',[(320,330),(542,330),(542,410),(320,410)],404); Hm=np.maximum(d['m'],area([(324,340),(538,340),(536,560),(500,600),(432,612),(350,600),(326,560)],2,0)); finish(name,'knight','faris',d,Hm,555,105,[1.02,1,.97],(d['w'],d['a'],d['i'],d['b'],dict(high=165)))
def king_():
    king(); d=PART['king']
    hat=[(301,300),(306,313),(311,318),(310,332),(311,357),(315,377),(319,395),(326,392),(541,384),(549,405),(560,388),(563,370),(567,346),(566,322),(568,319),(575,301),(582,281),(587,253),(592,222),(593,190),(584,196),(573,198),(571,163),(562,162),(553,168),(546,187),(539,174),(534,160),(530,138),(523,125),(510,132),(503,140),(499,152),(493,162),(485,150),(480,138),(472,123),(460,128),(458,112),(449,104),(446,93),(438,84),(429,75),(422,84),(415,93),(413,104),(403,112),(400,126),(389,124),(384,138),(376,146),(368,158),(363,163),(360,150),(356,140),(349,132),(342,127),(338,142),(331,162),(325,179),(318,170),(303,167),(302,184),(296,198),(287,195),(289,222),(291,246),(298,270)]
    ears=[[(322,392),(314,389),(303,393),(300,405),(303,425),(309,446),(315,460),(323,466),(326,440),(326,410)],[(549,404),(556,392),(570,384),(580,394),(580,415),(575,436),(567,452),(558,463),(551,466),(550,440)]]
    line=[(322,467),(323,439),(325,408),(329,388),(335,362),(342,340),(346,322),(353,304),(367,292),(387,284),(418,284),(449,283),(477,284),(494,292),(508,306),(518,325),(526,346),(534,363),(541,381),(547,405),(550,425),(551,446),(550,467),(545,500),(530,548),(505,584),(465,612),(432,622),(400,618),(365,594),(342,548),(327,500)]
    beard=[(322,455),(552,455),(554,480),(545,530),(530,556),(511,580),(491,598),(463,614),(435,626),(408,626),(384,614),(363,598),(346,575),(334,548),(324,500)]
    Hm,w=head('king','queen',d,hat,line,ears,beard,[],575,112,384,176,1.9,11); Hm=np.maximum(Hm,np.maximum(area([(312,455),(334,455),(336,556),(312,556)],2,0),area([(545,455),(570,455),(570,556),(543,556)],2,0))); finish('king','king','queen',d,Hm,575,112,[1.03,1,.95],w)
def angel_():
    angel(); d=PART['angel']
    hat=[(282,162),(287,145),(306,130),(340,113),(376,106),(420,103),(426,95),(433,92),(440,97),(446,103),(482,107),(518,115),(549,125),(570,136),(581,150),(585,168),(578,186),(567,200),(543,213),(518,223),(526,238),(532,262),(535,286),(534,313),(531,338),(522,346),(332,346),(331,338),(328,310),(327,283),(329,259),(332,238),(341,220),(315,209),(294,195),(285,180)]
    hole=[(299,168),(315,154),(349,145),(391,139),(421,138),(440,141),(476,141),(512,147),(543,157),(561,168),(564,172),(552,185),(531,194),(500,200),(494,199),(482,192),(464,185),(434,179),(400,181),(376,189),(361,198),(331,186),(309,177)]
    ears=[[(334,340),(322,337),(318,353),(321,374),(327,392),(333,409),(335,380)],[(520,346),(531,337),(540,335),(546,344),(544,362),(538,383),(531,404),(522,411),(520,380)]]
    line=[(334,407),(333,371),(335,347),(339,322),(344,301),(347,280),(353,271),(367,261),(391,260),(412,259),(434,251),(458,250),(482,258),(495,267),(499,286),(506,306),(514,325),(518,347),(521,377),(521,409),(515,440),(500,478),(470,512),(428,524),(388,516),(356,484),(340,445)]
    beard=[(334,400),(521,400),(523,430),(516,460),(500,492),(478,512),(450,526),(415,530),(385,520),(362,500),(345,470),(334,435)]
    Hm,w=head('seraph','angel',d,hat,line,ears,beard,[hole],489,92,338,152,1.6,9,[[(494,197),(531,191),(552,183),(570,196),(543,214),(516,225),(500,214)],[(341,222),(313,211),(292,196),(299,176),(331,187),(362,199),(352,214)]],rings=[[-99,-99,2000,174],[-99,174,350,232],[524,174,2000,232]]); finish('angel','seraph','angel',d,np.maximum(Hm,area(hole,1,0)),489,92,[1.03,1,.95],w)
def frost_():
    old=json.load(open('winter-old.json')) if not os.path.exists('frost-skin.json') else json.load(open('frost-skin.json')); keep={'paint':old['paint']}; frost(); d=PART['frost']
    hat=[(278,294),(269,270),(259,238),(260,206),(258,186),(267,188),(274,198),(277,179),(286,174),(281,146),(283,137),(292,150),(304,172),(314,176),(320,156),(318,132),(326,110),(338,118),(344,130),(352,94),(360,96),(370,124),(378,138),(389,142),(390,126),(398,110),(402,98),(412,80),(432,43),(450,80),(460,96),(468,112),(472,126),(470,142),(481,138),(494,122),(510,92),(516,124),(536,110),(546,134),(542,154),(558,170),(572,150),(584,136),(586,154),(592,178),(600,200),(611,184),(613,206),(610,242),(602,278),(592,296),(590,302),(589,334),(584,370),(582,388),(566,398),(302,400),(294,390),(287,362),(282,326),(280,296)]
    ears=[[(300,404),(290,388),(279,389),(271,400),(272,426),(282,458),(291,485),(300,496),(302,460)],[(566,400),(582,390),(592,386),(600,398),(597,426),(588,458),(578,487),(570,495),(567,460)]]
    line=[(300,494),(300,454),(301,414),(305,382),(315,346),(322,322),(330,302),(346,281),(372,268),(408,268),(440,271),(480,264),(500,275),(522,302),(538,318),(549,342),(558,366),(564,398),(567,434),(567,470),(565,500),(555,560),(525,610),(480,645),(430,660),(385,650),(345,612),(312,560)]
    beard=[(299,490),(568,490),(570,530),(560,570),(540,604),(508,634),(470,655),(430,664),(395,655),(360,632),(330,600),(308,560),(300,520)]
    Hm,w=head('iceking','frost',d,hat,line,ears,beard,[],617,138,388,206,1.7,13); finish('frost','iceking','frost',d,Hm,617,138,[.95,1,1.06],w,own=squeeze_(MAN('frost'),690,1.32),keep=keep,fur=497)
def squeeze_(p,yb,k): q=p.copy(); up=q[:,1]<yb; q[up,1]=yb-(yb-q[up,1])*k; return q
if __name__=='__main__':
    for n in sys.argv[1:]: {'king':king_,'angel':angel_,'frost':frost_}[n]() if n in ('king','angel','frost') else do(n)
