from cutfx import *
from pack import *
PAD,LOW=140,430
def make():
    a=load('lion'); H,W=a.shape[:2]; c,al=key2(a); yy,xx=np.mgrid[0:H,0:W].astype(np.float32); al=al*np.where(yy<1235,step(np.minimum(xx,W-1-xx),1,34),1)
    o=[(518,618),(560,588),(610,574),(655,590),(695,636),(728,690),(752,740),(762,800),(758,860),(744,920),(724,980),(698,1032),(662,1080),(610,1125),(560,1150),(515,1157),(470,1150),(420,1125),(368,1080),(332,1032),(306,980),(286,920),(272,860),(266,800),(272,740),(296,690),(330,636),(372,592),(420,574),(470,588)]
    open_=poly(a.shape,curve(o+[o[0]],5),0); mane=furry(blur(1-open_,11),c,.75,.34,.7,4)*al; mane=np.where(open_<.01,al*np.maximum(mane,step(blur(1-open_,11),.45,.8)),mane)
    know=(cv2.dilate((open_>.02).astype(np.uint8),np.ones((9,9),np.uint8))==0).astype(np.float32); col=fill(c,know*(al>.98),7); q=(blur(open_,6)*.8)[...,None]; c0=c; c=c*(1-q)+col*q
    s=shade(1-open_,open_,(0,6),20,.55,(38,18,8)); C,A=over((c,mane),(s[0],s[1]*al)); d=cv2.distanceTransform((open_<.5).astype(np.uint8),cv2.DIST_L2,5); behind=step(d,14,46)
    C,A=longer(C,A,PAD,LOW,[(0,1262),(-55,1400),(-104,1560),(-130,1750),(-136,H+LOW)],[(1023,1262),(1080,1400),(1128,1560),(1154,1750),(1160,H+LOW)],(1262,1262),fur=9,first=1100); B=np.ones(A.shape,np.float32); B[:H,PAD:PAD+W]=behind; I=np.dstack([B,B*0,B*0])
    h=A.shape[0]; Y=np.arange(h,dtype=np.float32)[:,None]*np.ones((1,A.shape[1]),np.float32); A=np.where(Y>h-190,A*furry(1-step(Y,h-170,h-16),C,1.1,.3,.7,6),A).astype(np.float32) # it ends in hair
    # on the skin: its nose, its muzzle and the fur of its chin; the rest of the face keeps its own features and takes on the colour and the down
    box=(248,560,786,1172); core=poly(a.shape,curve([(462,800),(482,752),(516,732),(550,752),(570,800),(596,838),(640,868),(700,890),(728,930),(724,990),(700,1040),(664,1086),(612,1132),(515,1164),(418,1132),(366,1086),(330,1040),(306,990),(302,930),(330,890),(390,868),(436,838),(462,800)]),0); core=blur(core,13)*step(yy,715,800)
    lips=hull('lion',LIP,1.0,0); q=lips*(1-0); core=core*(1-blur(q,2.6)); x0,y0,x1,y1=box
    b=load('shemagh'); w,_=wrap(b,xy('shemagh'),xy('lion'),a.shape); import shemagh as S; L=S.lines(); hb=poly(b.shape,sum([L[k] for k in ('edge','fold','right','rneck','rcloth')],[])+[(617,1580),(481,1580)]+sum([L[k] for k in ('lcloth','lneck','left','lfold')],[]),0); hb,_=wrap(np.repeat(hb[...,None],3,2),xy('shemagh'),xy('lion'),a.shape); know=((hb[...,0]>.99)&(open_>.5)).astype(np.uint8); know=cv2.erode(know,np.ones((9,9),np.uint8)).astype(np.float32)
    for r in BROW: know*=1-(hull('lion',r,1.2,0,up=2)>.02)
    for r in HOLES[:2]: p=xy('lion')[r]; m=p.mean(0); know*=1-(poly(a.shape,cv2.convexHull((m+(p-m)*[1.2,1.9]).astype(np.float32))[:,0],0)>.02)
    lr=np.log(np.clip((a+7)/(w+7),.4,2.2)); n=blur(know,15)+1e-3; low=np.dstack([blur(lr[...,i]*know,15)/n for i in range(3)]); low=fill(low,(n>.35).astype(np.float32),8); hi=np.clip((lr-low)*know[...,None],-.4,.25); sh=np.exp((low*.9+hi*1.2*blur(know,4)[...,None])*blur(hull('lion',RIM,.97),8)[...,None])*127.5
    return C,A,I,(np.clip(sh,0,255)[y0:y1,x0:x1],list(box)),(c0[y0:y1,x0:x1],core[y0:y1,x0:x1],list(box))
if __name__=='__main__':
    C,A,I,sh,pt=make(); pack('lion',points('lion'),skin('shemagh'),wear=(C,A,I,PAD,0,dict(high=330,wide=430)),shade=sh,paint=pt); D,E=C.copy(),A.copy(); x0,y0,x1,y1=pt[2]; D[y0:y1,PAD+x0:PAD+x1],E[y0:y1,PAD+x0:PAD+x1]=over((C[y0:y1,PAD+x0:PAD+x1],A[y0:y1,PAD+x0:PAD+x1]),(pt[0],pt[1])); dot('lion',D,E,516,760,900,PAD)
    v=D*E[...,None]+np.array((120,150,190),np.float32)*(1-E[...,None]); cv2.imwrite('/tmp/z/sa.jpg',cv2.resize(v[:,:,::-1],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA).astype(np.uint8))
