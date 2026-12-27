# every piece of his sheet, laid ready on a head: out/<sex>-<kind>-<n>.webp and where it goes
import numpy as np, cv2, sys, os, json; sys.path.insert(0,'/home/claude/cut'); from green import *; from PIL import Image
W,H=1200,1204; OUT='/home/claude/cut/out'; os.makedirs(OUT,exist_ok=True); [os.remove(f'{OUT}/{x}') for x in os.listdir(OUT)]
AT={'m':dict(line=392,brow=530,eye=617,tash=829,mouth=871,chin=1066,wide=588),'f':dict(line=457,brow=560,eye=640,tash=829,mouth=850,chin=990,wide=481)} # on the canvas, 1200 wide; the middle is 600
def crisp(P,s):
    a=P[...,3:]/255; Q=np.dstack([P[...,:3]*a,P[...,3:]]); h,w=P.shape[:2]; n=(max(1,round(w*s)),max(1,round(h*s))); 
    if s>2.4: # in two steps, sharpened after each
        m=np.sqrt(s); Q=cv2.resize(Q,(round(w*m),round(h*m)),interpolation=cv2.INTER_CUBIC); g=cv2.GaussianBlur(Q,(0,0),1.1); Q=np.clip(Q+(Q-g)*.8,0,255)
    Q=cv2.resize(Q,n,interpolation=cv2.INTER_CUBIC); g=cv2.GaussianBlur(Q,(0,0),max(.7,.42*s)); Q=Q+(Q-g)*.7; A=np.clip(Q[...,3:],0,255); C=np.clip(Q[...,:3],0,None)/np.maximum(A/255,1e-3); k=np.clip(.55*s,1.3,3.2); A2=np.clip((A/255-.5)*k+.5,0,1); return np.dstack([np.clip(C,0,255),A2*255])
def haironly(P,skin=(135,170,235),dark=(28,40,58),lo=.2,hi=.62): # the hair of a piece that has skin round it
    s=np.array(skin,np.float32); d=np.array(dark,np.float32); q=P[...,:3]; t=((s-q)*(s-d)).sum(-1)/((s-d)**2).sum(); a=np.clip((t-lo)/(hi-lo),0,1); b,g,r=q[...,0],q[...,1],q[...,2]; lip=np.clip((r-g-62)/22,0,1)*np.clip((r-140)/40,0,1); a=a*(1-lip); k=np.maximum(a,.15)[...,None]; C=np.clip((q-(1-k)*s)/k,8,150); return np.dstack([C,P[...,3]*a])
items=[]; 
def put(sex,kind,P,s,ax,ay,bx,by,sy=None,c=0,o=None): # the spot (ax, ay) of the piece lies on (bx, by) of the canvas; s: how much larger
    if sy: P=cv2.resize(P,None,fx=1,fy=sy/s,interpolation=cv2.INTER_CUBIC); ay=ay*sy/s
    Q=crisp(P,s) if s>1.01 else np.dstack([P[...,:3],P[...,3:]]) if s==1 else cv2.resize(P,None,fx=s,fy=s,interpolation=cv2.INTER_AREA); x=bx-ax*s; y=by-ay*s; a=Q[...,3]>3; ys=np.where(a.any(1))[0]; xs=np.where(a.any(0))[0]; Q=Q[ys[0]:ys[-1]+1,xs[0]:xs[-1]+1]; x+=xs[0]; y+=ys[0]; x,y=round(x),round(y); x0,y0,x1,y1=max(0,-x),max(0,-y),min(Q.shape[1],W-x),min(Q.shape[0],H-y); Q=Q[y0:y1,x0:x1]; x+=x0; y+=y0
    n=1+max([i['n'] for i in items if i['s']==sex and i['k']==kind],default=0); name=f'{sex}-{kind}-{n}'; Image.fromarray(np.clip(Q[...,[2,1,0,3]],0,255).astype(np.uint8),'RGBA').save(f'{OUT}/{name}.webp',quality=88,alpha_quality=92,method=4); items.append(dict(s=sex,k=kind,n=n,x=x,y=y,w=Q.shape[1],h=Q.shape[0],**({'c':c} if c else {}),**({'o':o} if o else {}))); return name
from hers import rimless,his
P,(x0,y0)=grab(258,14,1022,1010,src='man.png'); P=rimless(P); put('m','base',P,1,765-x0,436-y0,600,AT['m']['eye'])
P,(x0,y0)=grab(0,103,1024,1433,src='woman.png')
def shoulders(P,n=130,fall=.62): # her picture ends at the shoulders: their line goes on
    h,w=P.shape[:2]; Q=np.zeros((h,w+2*n,4),np.float32); Q[:,n:n+w]=P
    for d in range(1,n+1): k=round(d*fall); Q[k:,n-d]=P[:h-k,3]; Q[k:,n+w-1+d]=P[:h-k,w-4]
    return Q
P=rimless(shoulders(P),4); put('f','base',P,.72,512-x0+130,598-y0,600,AT['f']['eye'])
HM=[('hair1.png',(137,15,573,433)),('hair1.png',(852,17,545,431)),('hair1.png',(145,520,553,451)),('hair1.png',(844,518,572,453)),('hair2.png',(103,10,628,446)),('hair2.png',(843,8,612,448)),('hair2.png',(90,503,664,500)),('hair2.png',(920,434,487,546))]
FIT={'m-hair-7':[1.42,0,0]}
def f(name,d): return FIT.get(name,d)
def clean(P): o=np.maximum(P[...,0],P[...,2]); P[...,1]=np.minimum(P[...,1],np.minimum(o,P[...,2]*.84+6)); return P # brown has no green in it
for i,(src,b) in enumerate(HM):
    P,_=grab(*b,src=src); P=clean(P); l,q,hl,yb,yt=opening(P); s,dx,dy=f(f'm-hair-{i+1}',[1.3,0,0]); put('m','hair',P,s,(l+q)/2,hl,600+dx,AT['m']['line']+dy)
def longer(P,cx,by,upto,extra,ly,wider=.2): # the sides of a beard run up to the hair: their top is drawn out, and outwards along the face
    h,w=P.shape[:2]; pad=70; P=cv2.copyMakeBorder(P,0,0,pad,pad,cv2.BORDER_CONSTANT,value=0); cx+=pad; w+=2*pad; Q=np.zeros((h+extra,w,4),np.float32); Q[extra:]=P; T=upto; side=np.vstack([cv2.resize(P[:T],(w,T+extra),interpolation=cv2.INTER_CUBIC),P[T:]]); H=h+extra; Y,X=np.mgrid[0:H,0:w].astype(np.float32); t=np.clip((ly+extra-Y)/(ly+extra),0,1); k=1+wider*t; a=side[...,3:]/255; side=np.dstack([side[...,:3]*a,side[...,3:]]); side=cv2.remap(side,cx+(X-cx)/k,Y,cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT); A=np.clip(side[...,3:],0,255); side=np.dstack([np.clip(side[...,:3]/np.maximum(A/255,1e-3),0,255),A]); m=np.clip((np.abs(X-cx)-by*k)/8,0,1)[...,None]*(t[...,None]>0); return Q*(1-m)+side*m,pad
EDGE=[(600,296),(660,294),(700,290),(740,284),(780,276),(810,269),(840,260),(870,249),(900,234),(930,215),(960,193),(985,168),(1010,136),(1035,96)] # where the face ends, from its middle, without the ears
def reach(it): # drawn out sideways, row by row, until no skin is left outside
    f_=f"{OUT}/m-{it['k']}-{it['n']}.webp"; q=np.array(Image.open(f_).convert('RGBA')).astype(np.float32); D=np.zeros((H,W,4),np.float32); D[it['y']:it['y']+it['h'],it['x']:it['x']+it['w']]=q; a=D[...,3:]/255; D[...,:3]*=a; A=D[...,3]>90; T=np.interp(np.arange(H),[e[0] for e in EDGE],[e[1]+3 for e in EDGE],left=0,right=0); X=np.arange(W,dtype=np.float32)-600; M=np.tile(np.arange(W,dtype=np.float32),(H,1)); L=np.zeros(H); R=np.zeros(H)
    for y in range(600,1000): r=np.where(A[y])[0]; L[y],R[y]=(600-r[0],r[-1]-600) if len(r) else (0,0)
    ys_=np.where(L[600:1000]>0)[0]+600; L[:ys_[0]]=L[ys_[0]+6]; R[:ys_[0]]=R[ys_[0]+6]; ks=np.ones(31)/31; L=np.convolve(L,ks,'same'); R=np.convolve(R,ks,'same'); IN=150.; ramp=np.clip((np.arange(H)-it['y']-14)/90,0,1); ramp=ramp*ramp*(3-2*ramp); kg=np.exp(-.5*(np.arange(-40,41)/15.)**2); kg/=kg.sum(); goal={}
    for side,C_ in ((-1,L),(1,R)): g_=np.where(T>C_,(T-C_)*np.clip((985-np.arange(H))/60,0,1)*ramp,0); goal[side]=np.convolve(g_,kg,'same')
    for y in range(600,975):
        fade=np.clip((975-y)/30,0,1)
        for side,C in ((-1,L[y]),(1,R[y])):
            t=T[y]; 
            if C<170 or t<=C: continue
            t=C+goal[side][y]; v=np.where((X*side>IN),IN+(X*side-IN)*(C-IN)/(t-IN),X*side); M[y]=np.where(X*side>0,600+side*v,M[y])
    D=cv2.remap(D,M,np.tile(np.arange(H,dtype=np.float32)[:,None],(1,W)),cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT); D[np.abs(np.tile(X,(H,1)))>330]=0; al=np.clip(D[...,3:],0,255); D=np.dstack([np.clip(D[...,:3]/np.maximum(al/255,1e-3),0,255),al]); m=al[...,0]>3; ys=np.where(m.any(1))[0]; xs=np.where(m.any(0))[0]; D=D[ys[0]:ys[-1]+1,xs[0]:xs[-1]+1]; it.update(x=int(xs[0]),y=int(ys[0]),w=D.shape[1],h=D.shape[0]); Image.fromarray(D.astype(np.uint8),'RGBA').save(f_,quality=88,alpha_quality=92,method=4)
for i,(b,cx,ly,s_) in enumerate([((18,120,470,357),258,228,1.0),((542,120,453,330),769,228,1.02),((1052,119,457,321),1281,228,1.02),((206,544,511,363),463,653,.93),((831,546,489,364),1078,653,.95)]):
    P,(x0,y0)=grab(*b,src='beard1.png'); P=clean(haironly(P,skin=(125,160,228),dark=(26,36,54),lo=.3,hi=.66)); e=round(112/s_); P,pad=longer(P,cx-x0,168/s_,round(64/s_),e,ly-y0); put('m','beard',P,s_,cx-x0+pad,ly-y0+e,600,AT['m']['mouth']); reach(items[-1])
from hers import onskin,beard11,BEARD11,TASH11,BROWL11,BROWR11
put('m','beard',beard11(),1.18,763.5,630,600,AT['m']['mouth'],sy=1.12); reach(items[-1])
put('m','bare',beard11(False),1.18,763.5,630,600,AT['m']['mouth'],sy=1.12); reach(items[-1]); items[-1]['n']=6; os.rename(f'{OUT}/m-bare-1.webp',f'{OUT}/m-bare-6.webp') # the same without its moustache: a laughing mouth bends that upwards
for b,s_,ay in [((70,79,654,199),.39,0),((811,69,660,212),.4,0),((64,400,668,136),.36,0),((834,416,629,155),.42,0),((55,659,686,283),.4,0),((815,689,662,147),.36,0)]:
    P,_=grab(*b,src='tash1.png'); P=clean(P); h,w=P.shape[:2]; top=np.where((P[:,w//2-6:w//2+6,3]>128).any(1))[0][0]; put('m','tash',P,s_,w/2,top,600,816)
put('m','tash',onskin('wm11',[TASH11]),1.16,764,630,600,AT['m']['mouth'],sy=1.12)
BR=[(957,503,105,29),(1101,501,116,32),(1245,498,117,34),(1398,497,117,36),(945,558,117,36),(1101,556,116,38),(1244,559,119,35),(1397,556,118,39)]; BF=[(952,642,108,23),(1103,639,111,26),(1245,639,113,25),(1400,639,114,25),(948,695,111,27),(1104,694,112,29),(1246,696,112,27),(1401,696,112,27)]
from hers import brow18
Q_=onskin('wm11',[BROWL11]); R_=onskin('wm11',[BROWR11]); g_=np.zeros((Q_.shape[0],14,4),np.float32); put('m','brow',np.hstack([Q_[:,520:764],g_,R_[:,764:1010]]),1.3,244+7,362,600,AT['m']['brow']); items[-1]['n']=9; os.rename(f'{OUT}/m-brow-1.webp',f'{OUT}/m-brow-9.webp')
def named(sex,i,s,gap): # his eighteen, as pairs: number 21 and on
    P,y=brow18(sex,i); mid_=np.median([brow18(sex,j)[1] for j in range(9*(i//9),9*(i//9)+9)]); g=round((6 if (sex,i)==('m',5) else gap)/s); h,w=P.shape[:2]; Q=np.zeros((h,2*w+g,4),np.float32); Q[:,w+g:]=P; Q[:,:w]=P[:,::-1]; put(sex,'brow',Q,s,w+g/2,h/2,600,AT[sex]['brow']+(y-mid_)*1.1); it=items[-1]; old=f"{OUT}/{sex}-brow-{it['n']}.webp"; it['n']=21+i; os.rename(old,f"{OUT}/{sex}-brow-{21+i}.webp")
for i in range(18): named('m',i,1.52,76)
for i in range(18): named('f',i,1.3,66)
# glasses
from hers import glasses,browless
SHEETS['glass.png']=glasses()
for sex in 'mf':
    for b in [(27,207,364,123),(415,202,337,135),(28,657,361,113),(407,627,351,146),(1153,630,367,140),(774,205,356,130),(777,643,356,130),(1159,178,359,165)]: P,_=grab(*b,only=False,src='glass.png'); h,w=P.shape[:2]; s_=(AT[sex]['wide']-(20 if sex=='m' else 0))/b[2]; put(sex,'glass',P,s_,w/2,h*.5,600,AT[sex]['eye']+(12 if sex=='m' else 10))
def main(b,src): P,(x0,y0)=grab(*b,src=src); return P,x0,y0
P,_=grab(852,17,545,431,src='hair1.png'); P=clean(P); l,q,hl,yb,yt=opening(P); h,w=P.shape[:2]; cx_=(l+q)/2; yy,xx=np.mgrid[0:h,0:w]; cy_=(yy-hl)*1.3+392; dx_=np.abs(xx-cx_)*1.3; lum_=P[...,:3].mean(-1); rough=np.clip((cv2.GaussianBlur(lum_,(0,0),1.2)-cv2.GaussianBlur(lum_,(0,0),7))/14,-1,1)*6; lim=np.interp(cy_[:,0],[330,380,400,412,424,434,442],[170,172,174,176,174,160,135]); edge_=np.clip((dx_-lim[:,None]+rough)/5,0,1); P[...,3]*=(cy_>330)*np.where(cy_<440,edge_,1)*(dx_<np.where(cy_<404,294,303+np.clip(cy_-545,0,None)*.8)); put('m','under',P,1.3,cx_,hl,600,392)
# what is worn on the head: (box, larger by, the spot of the picture that comes to the middle, at which height)
from worn import worn
from hers import his
def cloth(F_,B_,s__,ax_,ay_,by): put('m','back',B_,s__,ax_,ay_,600,by); nb=items[-1]['n']; put('m','hat',F_,s__,ax_,ay_,600,by,c=320); items[-1]['b']=nb
cloth(*his('wm8'),1.167,772,424,AT['m']['eye']); cloth(*his('wm9'),1.0925,772.6,425.4,608.4)
items.append(dict(s='m',k='hat',n=3,gone=1)) # the loose shemagh hung in the air beside the head; its number stays free
for b,s_,ax,ay,by,c in [((25,574,469,315),1.32,259,805,400,300),((531,557,471,352),1.4,767,833,470,300),((1044,559,476,348),1.36,1282,843,440,300)]: P,x0,y0=main(b,'hats.png'); P=rimless(P,2); put('m','hat',P,s_,ax-x0,ay-y0,600,by,c=c)
cloth(*his('wm10'),1.1264,773,427.1,608.4); cloth(*his('wm11'),1.19,763.4,408,600)
for b,(ox,oy,ow,oh) in [((25,6,489,502),(170,114,211,230)),((540,6,469,497),(669,115,207,225)),((1047,6,470,496),(1177,114,208,230)),((14,513,503,503),(167,626,220,235)),((541,517,472,500),(670,631,216,233)),((1038,517,485,498),(1175,629,219,235))]: P,x0,y0=main(b,'hijab.png'); P=rimless(P,2); put('f','hat',P,464/ow,ox+ow/2-x0,oy-y0,600,477,sy=508/oh,o=[600,731,244,266])
def hers():
    I_=cv2.imread('moods-f.png').astype(np.float32); x0,x1,y0,y1=1018,1536,4,511; k=3.0; c=cv2.resize(I_[y0:y1,x0:x1],None,fx=k,fy=k,interpolation=cv2.INTER_CUBIC); g=cv2.GaussianBlur(c,(0,0),2.2); c=np.clip(c+(c-g)*.6,0,255); h,w=c.shape[:2]; pt=lambda l:np.int32([[(1015+x/2.2-x0)*k,(y/2.2-y0)*k] for x,y in l])
    left=[(560,238),(500,236),(452,248),(415,266),(392,288),(372,328),(352,378),(332,418),(312,452),(292,497),(272,524),(255,540),(216,570),(219,612),(234,650),(258,678),(298,694),(308,706),(340,766),(390,826),(446,868),(446,905),(434,950),(410,985),(372,1010),(300,1026),(228,1046),(182,1080),(146,1130)]; right=[(622,236),(668,248),(705,266),(728,296),(752,346),(777,406),(797,451),(822,496),(840,530),(856,542),(886,578),(884,618),(868,655),(845,681),(815,687),(805,710),(775,771),(724,831),(676,868),(676,905),(696,955),(720,985),(760,1008),(832,1026),(902,1046),(954,1080),(992,1130)]
    m=np.zeros((h,w),np.uint8); cv2.fillPoly(m,[np.vstack([pt(left)[::-1],pt(right)])],255,cv2.LINE_AA); b,gr,r=c[...,0],c[...,1],c[...,2]; o=np.maximum(r,b); a=1-np.clip((gr-o-24)/146,0,1); lum=c.mean(-1); d=cv2.distanceTransform((m>128).astype(np.uint8),cv2.DIST_L2,3); ins=np.where(d>0,np.clip((150-lum)/42,0,1)*np.clip((26-d)/8,0,1),1); a=a*cv2.GaussianBlur(ins.astype(np.float32),(0,0),.9); A=np.maximum(a,.05)[...,None]; C=np.clip((c-(1-np.maximum(1-np.clip((gr-o-24)/146,0,1),.05)[...,None])*np.array([4,250,3],np.float32))/np.maximum(1-np.clip((gr-o-24)/146,0,1),.05)[...,None],0,255); C[...,1]=np.minimum(C[...,1],(C[...,0]+C[...,2])/2+2); front=np.dstack([C,a*255]).astype(np.float32)
    r0=round((428-y0)*k); lowr=front[r0:]; q_=lowr[...,3:]/255; lowr=np.dstack([lowr[...,:3]*q_,lowr[...,3:]]); lowr=cv2.resize(lowr,(w,round(lowr.shape[0]*1.62)),interpolation=cv2.INTER_CUBIC); q_=np.clip(lowr[...,3:],0,255); front=np.vstack([front[:r0],np.dstack([np.clip(lowr[...,:3]/np.maximum(q_/255,1e-3),0,255),q_])]) # her picture ends before ours does
    # behind the neck there is hair too
    B=np.zeros((h,w),np.uint8); cv2.fillPoly(B,[np.vstack([pt([(230,560),(300,690),(390,826),(446,868),(446,905),(434,950),(410,985),(300,1030)]),pt([(832,1030),(720,985),(696,955),(676,905),(676,868),(724,831),(805,710),(880,560)])])],255); B=cv2.dilate(B,np.ones((25,25))); back=np.dstack([np.full((h,w),16.),np.full((h,w),20.),np.full((h,w),30.),cv2.GaussianBlur(B.astype(np.float32),(0,0),3)]).astype(np.float32); return front,back,(1270.2-x0)*k,(245.2-y0)*k,1.83/k
from worn import worn
def lower(P,r0,f_): q=P[r0:]; a_=q[...,3:]/255; q=np.dstack([q[...,:3]*a_,q[...,3:]]); q=cv2.resize(q,(q.shape[1],round(q.shape[0]*f_)),interpolation=cv2.INTER_CUBIC); a_=np.clip(q[...,3:],0,255); return np.vstack([P[:r0],np.dstack([np.clip(q[...,:3]/np.maximum(a_/255,1e-3),0,255),a_])]) # his pictures of her end a little early
from hers import hers as drawn, his, crown, onskin, BEARD11, TASH11, BROWL11, BROWR11
# name, middle of the irises, their distance, how much its lower part is drawn out (from row 850), where hair may stand behind the head, the arch on top (from, to, how high, how deep)
HAIRS=[('wf1',772.7,427.2,237.4,1.18,None,None),('wf7',773.5,427.0,240.2,1.22,None,None),('wf6',773.0,428.9,241.3,1,[[(400,0),(1140,0),(1140,880),(400,880)]],None),('wf5',774.0,429.2,243.1,1,[[(400,0),(1140,0),(1140,880),(400,880)]],None),('wf2',522.4,644.6,260.7,1,None,None),('wf3',788.2,534.2,217.5,1,[[(420,0),(1160,0),(1160,470),(420,470)]],([(0,601),(20,590),(40,581),(60,575),(80,573),(120,576)],[(0,932),(20,948),(40,962),(60,973),(80,980),(120,985)],80,146,120)),('wf4',797.9,526.4,207.2,1.3,[[(0,0),(1536,0),(1536,440),(690,470),(690,1024),(0,1024)]],([(0,664),(15,640),(30,618),(45,600),(60,585),(75,572),(90,560)],[(0,882),(15,897),(30,909),(45,919),(60,928),(75,935),(90,941)],150,186,90))]
for nm,ax_,ay_,sp_,f_,bk_,cr_ in HAIRS:
    F_,B_=drawn(nm,backs=bk_)
    if f_>1: F_=lower(F_,850,f_); B_=lower(B_,850,f_)
    if cr_: F_,up_=crown(F_,*cr_); B_=np.vstack([np.zeros((up_,B_.shape[1],4),np.float32),B_]); ay_+=up_
    F_[...,:3]=np.clip(F_[...,:3]*1.2,0,255); B_[...,:3]=np.clip(B_[...,:3]*1.2,0,255); s__=216.9/sp_; put('f','back',B_,s__,ax_,ay_,602,632.9); nb=items[-1]['n']; put('f','hair',F_,s__,ax_,ay_,602,632.9,c=330); items[-1]['b']=nb
# moods: the features of six faces grown into the same head, so that everything else goes on fitting. e: where the eyes are, for their colour
MOOD={'m':dict(k=2.03,mid=[(276.1,198),(774.6,201.9),(1267.3,201),(276.1,720.5),(772,714.8),(1267.7,714.6)],eyes=[[(210.7,198.3),(341.6,197.4)],[(709.3,201.9)],[(1203,201.5),(1331.6,200.6)],[(210.7,720.7),(341.6,720.3)],[(709.3,714.8),(834.8,714.8)],[(1203,714.8),(1332.5,714.4)]],r=23.5,half=[(388,110),(415,208),(450,250),(490,268),(530,276),(560,279),(620,274),(700,266),(780,252),(860,230),(920,202),(980,160),(1030,104),(1052,40)],
    lips=[[(201,287),(238,297),(276,300),(314,297),(352,285),(347,316),(326,348),(300,364),(276,369),(250,364),(226,348),(207,316)],[(704,297),(738,309),(774,311),(810,306),(843,290),(832,318),(804,333),(770,338),(735,328)],[(1213,338),(1236,314),(1268,304),(1300,314),(1325,338),(1296,331),(1268,336),(1242,331)],[(222,848),(248,833),(276,829),(306,833),(332,846),(306,860),(276,864),(248,860)],[(732,850),(744,824),(771,815),(799,824),(811,850),(800,880),(771,891),(742,880)],[(1236,832),(1246,808),(1269,802),(1292,808),(1302,832),(1292,858),(1269,867),(1246,858)]]),
  'f':dict(k=1.83,mid=[(283,238.6),(773,243),(1270,245.2),(279.7,759.4),(771.4,754),(1271.7,753.3)],eyes=[[(223.4,239.3),(342.5,237.9)],[(712.9,244.2)],[(1209.8,245.2),(1330.3,245.2)],[(221,760.3),(338.4,758.5)],[(710.7,754),(832.1,754)],[(1213,752.6),(1330.3,754)]],r=22.5,half=[(462,120),(490,160),(520,184),(550,202),(585,216),(615,226),(660,220),(720,204),(790,178),(812,165),(859,132),(890,100),(912,72),(936,26)])}
RIGHT={('f',0):[(455,50),(480,100),(500,112),(508,120),(514,150),(522,180),(532,200),(552,214),(585,216),(620,400)],('f',1):[(455,50),(480,100),(505,110),(522,116),(532,140),(540,172),(550,196),(570,214),(620,400)],('f',2):[(455,50),(480,100),(500,112),(512,126),(520,155),(530,185),(542,205),(585,216),(620,400)],('f',3):[(455,50),(480,100),(505,112),(522,118),(532,150),(540,180),(552,205),(585,216),(620,400)]} # her old hair stood on the forehead
from hers import strands,paint,poly
HERBROWS={0:((420,560,506,566),(628,784,506,566),538)}
for sex in 'mf':
    M=MOOD[sex]; B=np.array(Image.open(f'{OUT}/{sex}-base-1.webp').convert('RGBA')); it=next(i for i in items if i['s']==sex and i['k']=='base'); C=np.zeros((H,W,4),np.uint8); C[it['y']:it['y']+it['h'],it['x']:it['x']+it['w']]=B; base=C[...,[2,1,0]].copy(); solid=C[...,3]>250; fill=base.copy(); fill[~solid]=(150,180,240); ys=[p[0] for p in M['half']]; hw=[p[1] for p in M['half']]; Y,X=np.mgrid[0:H,0:W]; half=np.interp(Y[:,0],ys,hw,left=0,right=0)[:,None]; mask0=((np.abs(X-600)<half)*255).astype(np.uint8); sheet_=cv2.imread(f'moods-{sex}.png')
    for n,((mx,my),eyes) in enumerate(zip(M['mid'],M['eyes'])):
        mask=mask0.copy(); lim=RIGHT.get((sex,n)); mask=mask if lim is None else (mask*((X-600)<np.interp(Y[:,0],[p[0] for p in lim],[p[1] for p in lim])[:,None])).astype(np.uint8)
        k=M['k']; A=np.float32([[k,0,600-mx*k],[0,k,AT[sex]['eye']-my*k]]); w0=cv2.warpAffine(sheet_,A,(W,H),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE).astype(np.float32); g=cv2.GaussianBlur(w0,(0,0),1.5); w1=np.clip(w0+(w0-g)*.7,0,255).astype(np.uint8)
        yy,xx=np.where(mask>0); cx,cy=(xx.min()+xx.max())//2,(yy.min()+yy.max())//2
        if sex=='m': R=cv2.seamlessClone(w1.copy(),fill.copy(),mask.copy(),(int(cx),int(cy)),cv2.NORMAL_CLONE)
        else: # her hair stands at the edge: laid in softly, the skin matched where it is plain
            f=w1.astype(np.float32); b=fill.astype(np.float32); skin_=(f[...,2]-f[...,0]>40)&(f.mean(-1)>150)&(b[...,2]-b[...,0]>40)&(b.mean(-1)>150)&(mask>0); G=[]
            for q in range(3): r=np.where(skin_,np.log((b[...,q]+1)/(f[...,q]+1)),0).astype(np.float32); G.append(np.exp(np.clip(cv2.GaussianBlur(r,(0,0),46)/np.maximum(cv2.GaussianBlur(skin_.astype(np.float32),(0,0),46),1e-3),-.35,.35)))
            m_=cv2.GaussianBlur(cv2.erode(mask,np.ones((17,17))).astype(np.float32)/255,(0,0),8)[...,None]; R=np.clip(b*(1-m_)+f*np.dstack(G)*m_,0,255).astype(np.uint8)
        R0=R.copy(); R,B_=browless(R,fill,sex,n); put(sex,'mbrow',B_,1,0,0,0,0)
        R[~solid]=base[~solid]; full=np.dstack([R,C[...,3]]).astype(np.float32); e=[[round(600+(x-mx)*k),round(AT[sex]['eye']+(y-my)*k),round(M['r']*k)] for x,y in eyes]
        put(sex,'mood',full,1,0,0,0,0); items[-1]['e']=e
        if sex=='f' and n in HERBROWS: # the brows of this face, for the maker too
            l_,r_,yc=HERBROWS[n]; one=np.ones((H,W),np.float32); I_=R0.astype(np.float32); t_,S_=strands(I_,I_,one,one*0,dark=60); M_=cv2.GaussianBlur(poly((H,W),[[(q[0],q[2]),(q[1],q[2]),(q[1],q[3]),(q[0],q[3])] for q in (l_,r_)]),(0,0),1.5); a_=t_*M_; Q_=np.dstack([np.clip(paint(I_,a_,S_),0,255),a_*255]).astype(np.float32); mid_=((l_[0]+l_[1])/2+(r_[0]+r_[1])/2)/2; put('f','brow',Q_[l_[2]-6:l_[3]+6],1,600,yc-l_[2]+6,600,AT['f']['brow']); old_=f"{OUT}/f-brow-{items[-1]['n']}.webp"; items[-1]['n']=9; os.rename(old_,f'{OUT}/f-brow-9.webp')
        if 'lips' in M: P=np.zeros((H,W),np.uint8); cv2.fillPoly(P,[np.int32([[600+(x-mx)*k,AT[sex]['eye']+(y-my)*k] for x,y in M['lips'][n]])],255,cv2.LINE_AA); P=cv2.GaussianBlur(cv2.erode(P,np.ones((3,3))),(0,0),2.2); q=full.copy(); q[...,3]=P; put(sex,'lips',q,1,0,0,0,0)
items=[i for i in items if 'gone' not in i]
FIRST={('m','hat'):[1,7,8,2,4,5,6],('m','beard'):[1,2,6,3,4,5],('m','brow'):[9]+list(range(21,39)),('f','brow'):list(range(21,39))+[9],('m','tash'):[7,1,2,3,4,5,6]}
items.sort(key=lambda i:(i['s'],i['k'],FIRST[(i['s'],i['k'])].index(i['n']) if (i['s'],i['k']) in FIRST else i['n']))
json.dump(items,open('items.json','w')); print(len(items),sum(os.path.getsize(f'{OUT}/{x}') for x in os.listdir(OUT))>>10,'KB')
def show(sex,parts,bg=(217,194,248)): # as the app will lay them
    D=Image.new('RGBA',(W,H),(0,0,0,0)); find=lambda k,n: next(i for i in items if i['s']==sex and i['k']==k and i['n']==n); L=[find(k,n) for k,n in parts]; top=max(i.get('c',0) for i in L); oval=next((i['o'] for i in L if 'o' in i),None); hat=any(i['k']=='hat' for i in L)
    L=[find('back',i['b']) for i in L if 'b' in i]+L
    if hat and sex=='m': L=[find('under',1) if i['k']=='hair' else i for i in L]
    for it in L:
        G=Image.new('RGBA',(W,H),(0,0,0,0)); G.paste(Image.open(f"{OUT}/{sex}-{it['k']}-{it['n']}.webp").convert('RGBA'),(it['x'],it['y'])); g=np.array(G)
        if it['k'] in('base','mood') and oval: yy,xx=np.mgrid[0:H,0:W]; g[...,3]=np.where((((xx-oval[0])/oval[2])**2+((yy-oval[1])/oval[3])**2<1)|(yy>1075),g[...,3],0)
        elif it['k'] in('base','mood') and top: g[:top]=0
        D.alpha_composite(Image.fromarray(g))
    G=Image.new('RGBA',(W,H),bg+(255,)); G.alpha_composite(D); return G.convert('RGB').resize((400,401),Image.LANCZOS)
if __name__=='__main__':
    def sheet_of(T,name,n=5): O=Image.new('RGB',(n*400,((len(T)+n-1)//n)*401)); [O.paste(t,((i%n)*400,(i//n)*401)) for i,t in enumerate(T)]; O.save(name,quality=91)
    sheet_of([show('f',[('base',1),('brow',21+i),('hair',i+1)]) for i in range(7)]+[show('f',[('mood',2),('hair',5)]),show('f',[('mood',1),('hair',6)]),show('f',[('mood',4),('hair',3)])],'check-f.jpg')
    sheet_of([show('m',[('base',1),('beard',[2,6,1,6,3][i]),('brow',[21,9,23,9,25][i]),('tash',7) if i in(1,3) else ('brow',[21,9,23,9,25][i]),('hair',i+1),('hat',[1,2,7,8,2][i])]) for i in range(5)]+[show('m',[('base',1),('beard',6),('tash',7),('brow',9),('hair',i)]) for i in (1,2,6)]+[show('m',[('mood',1),('beard',6),('lips',1),('tash',7),('brow',9),('hair',2)]),show('m',[('base',1),('brow',24),('hair',1),('hat',2)])],'check-g.jpg')
