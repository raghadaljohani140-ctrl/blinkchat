# a place of their own for what was only a sheet over the camera's picture: the room behind, soft as behind a portrait, and the sheet standing in it (web/src/app/mask.js, place)
import sys, json, os, base64
import numpy as np, cv2
from PIL import Image
S='/home/claude/fx/ship/'; OW,OH=972,1728; LUM=np.array([.299,.587,.114],np.float32)
def step(x,a,b): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def blur(a,s): return cv2.GaussianBlur(a,(0,0),s) if s>0 else a
# ---- the room
def disc(a,r,gain=1.):
    """out of focus: every light becomes a small disc"""
    a=a.astype(np.float32)/255; a=a**(2.2*gain); n=int(np.ceil(r))*2+1; y,x=np.mgrid[0:n,0:n].astype(np.float32)-n//2; k=np.clip(r+.5-np.hypot(x,y),0,1); k/=k.sum(); b=cv2.filter2D(a,-1,k,borderType=cv2.BORDER_REFLECT); return np.clip(b,0,1)**(1/(2.2*gain))*255
def view(src,cx,cy,w,flip=False):
    """a part of a picture, w of its pixels wide, as large as the screen; cx, cy: its middle"""
    a=src if isinstance(src,np.ndarray) else cv2.imread(src)[:,:,::-1]; k=OW/w; M=np.float32([[1/k,0,cx-w/2],[0,1/k,cy-w*8/9]]); b=cv2.warpAffine(a,M,(OW,OH),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REFLECT_101); return b[:,::-1] if flip else b
def grade(a,mul=(1,1,1),lift=0,sat=1.,gamma=1.,vig=.3,floor=0.):
    a=np.clip(a,0,255)/255; l=(a@LUM)[...,None]; a=l+(a-l)*sat; a=np.clip(a,0,1)**gamma*np.array(mul)+lift; y,x=np.mgrid[0:OH,0:OW].astype(np.float32); d=np.hypot((x-OW/2)/(OW*.75),(y-OH*.46)/(OH*.62)); a=a*(1-vig*step(d,.45,1.25))[...,None]; a=a*(1-floor*step(y,OH*.55,OH))[...,None]; g=np.random.default_rng(3).normal(0,.007,(OH,OW,1)); return np.clip((a+g)*255,0,255)
def put(name,room,x0,y0,cw,air,ref=None,flesh=None,**more):
    """room: what stands behind (and what stands still of the costume); x0, y0, cw: the part of the sheet's own field that the screen shows"""
    Image.fromarray(np.clip(room,0,255).round().astype(np.uint8)).save(f'{S}{name}-scene.webp','WEBP',quality=84,method=6); f=np.zeros((OH//3,OW//3),np.float32) if flesh is None else cv2.resize(flesh.astype(np.float32),(OW//3,OH//3),interpolation=cv2.INTER_AREA); Image.fromarray((np.repeat(f[...,None],3,2)*255).round().astype(np.uint8)).save(f'{S}{name}-flesh.webp','WEBP',quality=88,method=6)
    o=json.load(open(f'{S}{name}.json')); o['sheets']=['scene','flesh']+[s for s in o['sheets'] if s not in('scene','flesh')]; r=np.array(ref or o['ref']); o['place']=dict(k=1/cw,x=-x0/cw,y=-y0/cw,air=list(air),lum=round(float(r@LUM),4)); o.update(more); json.dump(o,open(f'{S}{name}.json','w'),separators=(',',':')); print(name,'scene',os.path.getsize(f'{S}{name}-scene.webp')//1024)
BACK='/home/claude/body/back/%d.jpg'
# ---- the sheet: what was made for the camera's picture (cutfx.py, nine.py, lion.py, sixpics.py), taken as it was before it was packed
def caught(run,*mods):
    """what a maker hands to pack()"""
    got={}
    def grab(name,pts,ref,**k): got.update(name=name,pts=pts,ref=ref,**k)
    was=[(m,m.pack) for m in mods if hasattr(m,'pack')]
    for m,_ in was: m.pack=grab
    try: run()
    finally:
        for m,f in was: m.pack=f
    return got
def goes_on(C,A,seams,ramp=26,ov=150):
    """the lower part of a coat once more, without the straight line where the picture ended: each time a piece of itself, dy higher and dx aside, along the seam where both look most alike"""
    from cutfx import quilt
    C=np.ascontiguousarray(C.astype(np.float32)); A=np.ascontiguousarray(A.astype(np.float32))
    for y0,dy,dx in seams: b,_,_=quilt(C,A,y0,dy,dx,ov=ov,ramp=ramp); M=np.float32([[1,0,dx],[0,1,dy]]); ok=(cv2.warpAffine(A,M,A.shape[::-1])>.99).astype(np.float32); ok=blur(cv2.erode(ok,np.ones((31,31),np.uint8)),8)[...,None]; C=C*(1-ok)+b*ok
    return C,A
def whole(A,y=1690):
    """it does not end in the picture: what is above goes on to the lower edge"""
    A=A.copy(); A[y:]=A[y][None]; return A
def skin(C,A,I,open_,ref,dim=(.62,.97),d0=6,d1=60,shape=None):
    """behind the face a face without features, in the colour of the living one: so nothing of the room is seen between the face and what is round it. It lies in the shade of what is worn"""
    d=cv2.distanceTransform((open_>.5).astype(np.uint8),cv2.DIST_L2,5); g=dim[0]+(dim[1]-dim[0])*step(d,d0,d1); under=cv2.dilate((open_>.02).astype(np.uint8),np.ones((9,9),np.uint8)).astype(np.float32) if shape is None else shape; own=under*(1-A); a=A+own; C2=(C*A[...,None]+np.array(ref,np.float32)*255*g[...,None]*own[...,None])/np.maximum(a,1e-3)[...,None]; I=I.copy(); hid=blur(cv2.dilate((own>.004).astype(np.uint8),np.ones((17,17),np.uint8)).astype(np.float32),3)*(1-step(A,.7,.98)); I[...,0]=np.maximum(I[...,0],hid); I[...,2]=np.maximum(I[...,2],step(own,.15,.6)); return C2,a,I
def ship(name,g,C,A,I,ox,oy,k,crop,**more):
    """crop: the part of the sheet that the screen can ever show (its own pixels)"""
    from pack import pack
    x0,y0,x1,y1=crop; x0,x1=max(0,x0+ox),min(C.shape[1],x1+ox); y0,y1=max(0,y0+oy),min(C.shape[0],y1+oy); f=lambda v: np.ascontiguousarray(v[y0:y1,x0:x1]); m={e:v for e,v in g.items() if e not in('name','pts','ref','wear','body')}; m.update(more); pack(name,g['pts'],g['ref'],wear=(f(C),f(A),f(I),ox-x0,oy-y0,k),**m)
def lion():
    import lion as L; from pack import points, skin as tone; from cutfx import poly, curve
    C,A,I,sh,pt=L.make(); a_=L.load('lion').shape; o=[(518,618),(560,588),(610,574),(655,590),(695,636),(728,690),(752,740),(762,800),(758,860),(744,920),(724,980),(698,1032),(662,1080),(610,1125),(560,1150),(515,1157),(470,1150),(420,1125),(368,1080),(332,1032),(306,980),(286,920),(272,860),(266,800),(272,740),(296,690),(330,636),(372,592),(420,574),(470,588)]
    op=np.zeros(A.shape,np.float32); op[:a_[0],140:140+a_[1]]=poly(a_,curve(o+[o[0]],5),0); C,A=goes_on(C,whole(A),[(1510,330,96),(1830,350,-120)]); ref=tone('shemagh'); C,A,I=skin(C,A,I,op,ref,(.5,.95),4,70)
    ship('lion',dict(pts=points('lion'),ref=ref),C,A,I,140,0,dict(high=330,wide=430),(-90,0,1114,1966),shade=sh,paint=pt,taken=.25,much=dict(paint=1.3))
    a=view(BACK%3,430,560,560); a=disc(a,13,1.5); a=grade(a,(1.02,.97,.9),0,1.05,1.12,.35,.25); put('lion',a,-48,-88,1120,(1.05,1,.93))
def falcon():
    import nine; from cutfx import HOLES
    g=caught(nine.falcon,nine); C,A,I,ox,oy,k=g['wear']; H,W=A.shape; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); op=np.zeros((H,W),np.float32)
    for cx,cy in ((402,750),(630,750)): op=np.maximum(op,1-step(np.hypot((xx-ox-cx)/80,(yy-cy)/41),.74,1.1))
    C,A=goes_on(C,whole(A),[(1516,196,46),(1700,190,-64),(1880,186,80)],ov=56); C,A,I=skin(C,A,I,op,g['ref'],(.55,.95),2,26); ship('falcon',g,C,A,I,ox,oy,k,(-90,0,1114,1966)); a=view(BACK%1,610,470,430); a=disc(a,12,1.5); a=grade(a,(1,.97,.95),0,1.,1.15,.35,.3); put('falcon',a,-48,-60,1120,(1.03,1,.96))
def mirrored(C,A,I,ox,cx,side=1):
    """one half of it, and the same half turned round for the other side. cx: its middle; side: 1 the right half is the good one"""
    w=C.shape[1]; m=int(round(cx+ox)); x=np.arange(w); src=np.where((x-m)*side>=0,x,2*m-x); ok=(src>=0)&(src<w); src=np.clip(src,0,w-1); f=lambda v: np.where((ok[None,:,None] if v.ndim==3 else ok[None]),v[:,src],0 if v.ndim==2 else v[:,src]); return f(C),f(A),f(I)
def burqa():
    import nine; from cutfx import curve, poly, fill
    g=caught(nine.burqa,nine); C,A,I,ox,oy,k=g['wear']; H,W=A.shape; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); A=whole(A,1800)
    bad=poly((H,W),[(1130,1080),(1190,1060),(1310,1160),(1310,1990),(1236,1990),(1215,1450),(1130,1430)],6); lum=(C@LUM); cloth=((lum<34)&(A>.98)).astype(np.float32); cloth=cv2.erode(cloth,np.ones((9,9),np.uint8)); near=fill(C,cloth*(bad>.01)+cloth*0,9); grain=C-np.dstack([blur(C[...,i],3) for i in range(3)]); grain=np.roll(grain,-330,1); C=C*(1-bad[...,None])+(np.minimum(near,22)+np.clip(grain,-4,4))*bad[...,None]
    C,A,I=mirrored(C,A,I,ox,515); o=[(284,712),(292,692),(330,674),(377,663),(430,656),(502,652),(570,654),(627,659),(680,668),(720,678),(738,690),(743,712),(742,748),(737,780),(690,788),(640,794),(590,799),(512,801),(430,800),(377,797),(330,792),(289,784),(283,750)]; op=poly((H,W),[(x+ox,y) for x,y in curve(o+[o[0]],5)],1.1); op=np.maximum(op,op[:,np.clip(2*(515+ox)-np.arange(W),0,W-1)]); C,A,I=skin(C,A,I,op,g['ref'],(.6,.96),2,24)
    ship('burqa',g,C,A,I,ox,oy,k,(-90,0,1114,1966)); a=view(BACK%2,418,624,700); a=disc(a,8,1.7); a=grade(a,(1.0,.90,.80),0,1.05,1.22,.42,.35); put('burqa',a,-48,-70,1120,(1.02,1,.95))
def hijab():
    import sixpics; g=caught(sixpics.hijab,sixpics); C,A,I,ox,oy,k=g['wear']; A=whole(A,1800)
    ship('hijab',g,C,A,I,ox,oy,k,(-90,0,1114,1966)); a=view(BACK%4,470,560,520); a=disc(a,12,1.9); a=grade(a,(.98,.94,.9),0,.95,1.12,.4,.35); put('hijab',a,-48,-120,1120,(1.02,1,.97))
def shemagh():
    """the sheikh's cloth and cloak, out in the desert as the sun goes down"""
    import scene as N; W0,H0,Z=N.W0,N.H0,N.Z; N.shayeb(); d=N.PART['shayeb']; N.brow(d,'bisht',[(336,222),(545,222),(556,300),(556,350),(314,350),(314,292),(334,270)],345); Hm=np.maximum(d['m'],N.area([(330,240),(545,240),(550,420),(530,500),(432,536),(345,500),(320,400)],2,0))
    a=view(BACK%1,430,590,640); a=disc(a,9,1.7); a=grade(a,(1.,.95,.93),0,1.,1.12,.35,.2); r=np.zeros((N.H,N.W,3),np.float32); s=(N.X1-N.X0)*Z; b=cv2.resize(a,(s,N.H),interpolation=cv2.INTER_CUBIC); r[:,N.X0*Z:N.X1*Z]=b[:,::-1]; r[:,:N.X0*Z]=r[:,N.X0*Z][:,None]; r[:,N.X1*Z:]=r[:,N.X1*Z-1][:,None]; N.ROOM=r
    N.finish('shemagh','bisht','shayeb',d,Hm,480,109,[1.03,1,.95],(d['w'],d['a'],d['i'],d['b'],dict(high=125))); N.ROOM=None
def tresses(ref):
    """long hair out of the picture of the cat: without its ears and their band. On the queen's head: her picture's own pixels, with a border of 140. Also where the forehead and the ears are seen in it: they take on the living skin"""
    from cutfx import load,key2,poly,curve,furry; from pack import skin as tone
    a=load('cat'); c,al=key2(a); H,W=al.shape; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); cx,cy=515.,640.
    inn=[(150,700),(168,640),(186,600),(198,552),(212,524),(236,486),(268,446),(306,408),(352,380),(392,357),(440,341),(515,343),(600,340),(650,356),(698,389),(748,430),(796,484),(824,526),(840,566),(850,610),(858,650),(880,700)]
    top=[(96,700),(108,650),(130,590),(150,545),(170,498),(198,443),(238,384),(290,330),(345,288),(400,263),(455,251),(515,257),(575,251),(630,262),(685,288),(740,330),(792,384),(832,440),(860,497),(880,543),(902,588),(926,650),(938,700)]
    ray=lambda l: (lambda p: (np.arctan2(p[:,0]-cx,cy-p[:,1]),np.hypot(p[:,0]-cx,p[:,1]-cy)))(np.array(curve(l,8))); th=np.arctan2(xx-cx,cy-yy); r=np.hypot(xx-cx,yy-cy); ti,ri=ray(inn); to,ro=ray(top); Ri=np.interp(th,ti,ri).astype(np.float32); Ro=np.interp(th,to,ro).astype(np.float32); R0=Ri*.70; up=np.abs(th)<1.70
    fade=step(1.70-np.abs(th),0,.18); q=np.clip((r-R0)/np.maximum(Ro-R0,1),0,1.15); rs=R0+(Ri-R0)*np.where(q<1,q,1-(q-1)); rs=np.where((r>R0)&up,r+(rs-r)*fade,r); mx=(cx+(xx-cx)*rs/np.maximum(r,1)).astype(np.float32); my=(cy+(yy-cy)*rs/np.maximum(r,1)).astype(np.float32)
    c2=cv2.remap(c.astype(np.float32),mx,my,cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT); dome=poly((H,W),curve(top,8)+[(938,900),(96,900)],0); dome=furry(blur(dome,5),c2,.9,.3,.7,4); al2=np.where(up&(yy<600),dome,np.where(up&(yy<700),al*step(yy,600,690)+dome*(1-step(yy,600,690)),al)).astype(np.float32)
    # open for the face; at the sides it hangs before the neck, and it ends in tips
    o=[(515,505),(472,503),(430,503),(395,511),(362,526),(336,545),(314,572),(302,604),(297,645),(288,690),(274,735),(264,780),(262,830),(268,880),(276,930),(290,985),(312,1036),(330,1062),(337,1110),(334,1160),(318,1200),(306,1250),(297,1300),(282,1340),(262,1380),(250,1536),(800,1536),(790,1390),(772,1350),(752,1300),(746,1250),(738,1205),(706,1180),(697,1130),(695,1066),(712,1036),(738,985),(752,930),(757,880),(766,830),(768,780),(757,735),(744,690),(730,645),(714,604),(700,572),(678,545),(650,526),(616,511),(580,503),(545,503)]
    op=poly((H,W),curve(o+[o[0]],5),0); lum=(c2@LUM); lock=np.clip(1-step(blur(lum,1.1),58,112),0,1); near=cv2.distanceTransform((op>.5).astype(np.uint8),cv2.DIST_L2,5); brow=poly((H,W),[(278,640),(752,640),(752,730),(278,730)],3); hair_=np.maximum(1-op,op*lock*(1-step(near,16,46))*(yy<720)*(1-brow)); hair_=blur(hair_.astype(np.float32),.8)
    sk=step(blur(c2[...,0]-c2[...,2],1),26,58)*step(blur(lum,1),62,96)*(yy>470)*(yy<1040)*(1-step(near*0+cv2.distanceTransform((op<.5).astype(np.uint8),cv2.DIST_L2,5),58,70)); c2=c2*(1+(np.array(ref)/np.array(tone('cat'))-1)*sk[...,None])
    fur_=np.maximum(poly((H,W),[(-9,1318),(120,1326),(220,1340),(300,1380),(420,1536),(-9,1536)],10),poly((H,W),[(1033,1318),(900,1336),(820,1376),(740,1440),(690,1536),(1033,1536)],10)); tip=furry(blur((1-step(yy,1206+26*np.sin(xx*.043)+18*np.sin(xx*.017+1),1330+22*np.sin(xx*.031))).astype(np.float32),2),c2,1.4,.25,.75,3); al2=al2*hair_*(1-fur_)*tip
    k=1.04; E=110; M=np.float32([[k,0,516-517*k+140-E*k],[0,k,680.5-752.5*k]]); f=lambda v: cv2.warpAffine(cv2.copyMakeBorder(v.astype(np.float32),0,0,E,E,cv2.BORDER_REFLECT_101),M,(W+280,H+430),flags=cv2.INTER_CUBIC); return np.clip(f(c2),0,255),np.clip(f(al2),0,1),np.clip(f(sk.astype(np.float32)),0,1)
def hall():
    """the king's hall without the king"""
    import scene as N; got={}; was=N.finish; N.finish=lambda name,src,man,d,Hm,*r,**k: got.update(d=d,Hm=Hm)
    try: N.king_()
    finally: N.finish=was
    far=1-N.dil(np.maximum(got['Hm'],got['d']['body'][1]),7); r=N.empty(got['d']['raw'],far); return cv2.resize(r[:,N.X0*N.Z:N.X1*N.Z],(OW,OH),interpolation=cv2.INTER_AREA)
def queen():
    import sixpics; from cutfx import over,shade,load,poly,curve,RIM,xy; hem=sixpics.hem; sixpics.hem=lambda b:b
    try: g=caught(sixpics.queen,sixpics)
    finally: sixpics.hem=hem
    Cb,Ab=[np.asarray(v,np.float32) for v in g['body'][:2]]; cw_,aw_=g['wear'][:2]; H,W=Ab.shape; ref=g['ref']; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); Ch,Ah,Sk=tresses(ref); P=lambda v: np.pad(v,((0,H-v.shape[0]),(140,W-140-v.shape[1]))+(((0,0),) if v.ndim==3 else ()))
    under=poly((H,W),[(x+140,y) for x,y in curve([(236,500),(247,460),(272,418),(308,382),(358,350),(420,330),(476,320),(496,318),(512,326),(528,318),(548,320),(606,330),(668,350),(718,382),(754,418),(777,460),(788,500)],8)]+[(1000,700),(300,700)],.8); crown=P(aw_)*(yy<520)*(1-under); cc=P(cw_)
    s=shade(crown,Ah,(0,9),9,.62,(10,6,6)); C,A=over((s[0],s[1]),(Ch,Ah)); C=np.where((Ah>.002)[...,None],C,Ch).astype(np.float32); A=(Ah*step(np.minimum(xx-20,1284-xx),0,84)).astype(np.float32); I=np.dstack([np.zeros_like(A),np.zeros_like(A),Sk])
    rim=xy('queen')[RIM].copy(); mid=516.; low=np.clip((rim[:,1]-760)/346,0,1); rim[:,0]=mid+(rim[:,0]-mid)*(1.0-.24*low**1.3); rim[:,1]-=np.where(low>0,46*low,72*np.clip((640-rim[:,1])/150,0,1)); face=poly((H,W),[(x+140,y) for x,y in rim],2.5); C,A,I=skin(C,A,I,face,ref,(.66,.95),2,60,shape=face)
    # the cape goes on below: its folds drawn out, with the hair of the fur itself on them
    y0,a_=1390,86.; t=np.maximum(yy-y0,0); my=np.where(yy>y0,y0+a_*np.log1p(t/a_),yy).astype(np.float32); long_=cv2.remap(Cb,xx,my,cv2.INTER_CUBIC); fine=lambda v: v-blur(v,5); src=Cb.copy(); piece=fine(src)[1270:1520,180:540]; hf=cv2.copyMakeBorder(piece,0,H,0,W,cv2.BORDER_REFLECT_101)[:H,:W]; hf=np.roll(hf,1500,0); w=step(yy,1440,1560)[...,None]; Cb=np.where((yy>y0)[...,None],long_*(1-w)+(blur(long_,5)+hf*1.0)*w,Cb); Ab=np.where(yy>1500,Ab[1500][None],Ab); Cb=Cb*(1-.22*step(yy,1560,1900))[...,None]
    q=np.pad(load('queen'),((0,430),(140,140),(0,0)),mode='edge'); qy=np.where(yy<1118,2*1118-yy,yy).astype(np.float32); neck=cv2.remap(q,xx,qy,cv2.INTER_LINEAR)*(1-.16*(1-step(yy,1020,1130)))[...,None]; nk=poly((H,W),[(x+140,y) for x,y in [(326,960),(326,1100),(318,1150),(330,1536),(700,1536),(712,1150),(702,1100),(702,960)]],2)*(yy<1320)
    x0,y1,cw=-17,-110,1060; k=OW/cw; M=np.float32([[k,0,-(x0+140)*k],[0,k,-y1*k]]); f=lambda v: cv2.warpAffine(np.ascontiguousarray(v.astype(np.float32)),M,(OW,OH),flags=cv2.INTER_AREA if k<1 else cv2.INTER_LINEAR)
    room=grade(disc(cv2.imread('hall.png')[:,:,::-1] if os.path.exists('hall.png') else hall(),7,1.5),(1,.97,.94),0,1.,1.05,.35,0); a2,n2=f(Ab)[...,None],f(nk)[...,None]; pic=room*(1-n2)+f(neck)*n2; pic=pic*(1-a2)+f(Cb)*a2; put_=dict(flesh=(n2*(1-a2))[...,0])
    crop_=(-120,0,1144,1420); ship('queen',dict(pts=g['pts'],ref=ref),C,A,I,140,0,dict(high=330),crop_); from cutfx import save; save(S+'queen-top.webp',cc[:520,140:1164],crown[:520,140:1164],90); d=json.load(open(S+'queen.json')); d['top']=dict(w=1024,h=520,ox=0,oy=0,stiff=[dict(box=[-99,-99,2000,2000],at=[512,483],z=.1,ring=306,deep=1.25)]); d['sheets']+=['top']; json.dump(d,open(S+'queen.json','w'),separators=(',',':')); put('queen',pic,x0,y1,cw,(1.02,1,.97),**put_)
if __name__=='__main__':
    os.chdir('/home/claude/fx')
    for n in sys.argv[1:]: globals()[n]()
