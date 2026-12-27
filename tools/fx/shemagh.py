from cutfx import *
PAD=140; LOW=430 # the picture goes on at the sides and below: a face that is far away shows more of the shoulders than was drawn
def lines():
    edge=[(306,557),(325,558.5),(340,562),(350,565),(362,568),(375,572),(388,577),(400,580),(412,584),(425,588),(437,592),(450,595.5),(462,598),(475,600.5),(490,602),(505,602.5),(520,602),(535,600.5),(550,598),(562,595),(575,590.5),(587,585),(600,579),(612,574),(625,568),(637,563),(650,558),(662,553),(672,549.5),(680,548),(686,549)]
    fold=[(690,555),(695,565),(700,580),(704,592),(708,605),(711,618),(714,630),(717,640),(722,648),(730,655),(738,660)]
    right=[(741,664),(743,680),(745,700),(747,725),(748,750),(748,780),(747,800),(743,825),(735,850),(728,875),(724,900),(720,925),(714,950),(706,975),(696,1000),(685,1016)]; rneck=[(682,1030),(681,1050),(681,1080),(683,1100),(688,1115),(697,1130),(706,1142)]
    rcloth=[(707,1150),(703,1175),(700,1195),(698,1215),(695,1240),(691,1260),(687,1280),(682,1300),(675,1325),(667,1350),(660,1372),(652,1395),(645,1415),(637,1435),(631,1455),(626,1475),(622,1495),(619,1515),(617,1536)]
    lcloth=[(481,1536),(478,1510),(474,1495),(469,1480),(463,1465),(457,1445),(450,1425),(443,1405),(436,1385),(428,1365),(418,1345),(408,1325),(400,1307),(391,1285),(383,1265),(375,1245),(367,1225),(360,1207),(355,1190),(351,1170),(347,1150),(343,1135)]
    lneck=[(340,1120),(341,1100),(341,1060),(342,1032)]; left=[(335,1010),(325,993),(318,975),(312,955),(306,935),(302,915),(298,895),(294,870),(290,845),(285,820),(280,795),(276,775),(274,750),(273,725),(272.5,700),(276,685)]; lfold=[(280,668),(283,655),(286,640),(290,625),(294,610),(299,597),(303,583),(306,570)]
    return dict(edge=edge,fold=fold,right=right,rneck=rneck,rcloth=rcloth,lcloth=lcloth,lneck=lneck,left=left,lfold=lfold)
def cut(name='shemagh',L=None,thin=13):
    a=load(name); H,W=a.shape[:2]; c,al=key(a); L=L or lines(); edge,fold,right,rneck,rcloth,lcloth,lneck,left,lfold=[L[k] for k in ('edge','fold','right','rneck','rcloth','lcloth','lneck','left','lfold')]
    hole=edge+fold+right+rneck+rcloth+[(617,1580),(481,1580)]+lcloth+lneck+left+lfold
    open_=poly(a.shape,hole,.9); cloth=np.clip(al*(1-open_),0,1)
    # the shade between the cheeks and the cloth lies behind the face: it reaches a little under it, so that no light stands at the edge of a narrower one
    dark=poly(a.shape,right+[(655,1016),(655,1100),(690,1142),(706,1142),(760,1100),(765,664)],0)+poly(a.shape,left+[(225,700),(300,1000),(335,1135),(365,1120),(365,1032)],0)
    rim_=np.zeros((H,W),np.float32)
    for ring in (left+lneck[::-1],right+rneck): cv2.polylines(rim_,[np.round(np.array(curve(ring,6))*16).astype(np.int32)],False,1.0,thin,cv2.LINE_AA,4)
    know=(cloth>.98)&(rim_<.05); col=fill(c,know.astype(np.float32),7); c=np.where(((cloth>.5)&(rim_<.05))[...,None],c,col)
    under=np.zeros((H,W),np.float32)
    for ring in (left,right): cv2.polylines(under,[np.round(np.array(curve(ring,6))*16).astype(np.int32)],False,1.0,56,cv2.LINE_AA,4)
    for ring in (left[:3][::-1]+lneck[::-1],right[-3:]+rneck): cv2.polylines(under,[np.round(np.array(curve(ring,6))*16).astype(np.int32)],False,1.0,16,cv2.LINE_AA,4)
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32); under=blur(under,5)*step(yy,712,760)*(1-step(yy,1060,1140))*open_; back=col*.55
    c,al2=over((c,cloth),(back,np.clip(under*1.2,0,1)))
    # its shadow on the forehead and down the temples
    s=shade(cloth*(1-step(yy,690,820)),open_,(0,16),15,.62); s=(s[0],s[1]*(1-step(yy,690,860))); s2=shade(cloth*step(yy,1040,1160),open_,(0,6),20,.5); s2=(s2[0],s2[1]*step(yy,1080,1180)); sh=np.maximum(s[1],s2[1]); c,al2=over((c,al2),(s[0],sh))
    behind=np.maximum(step(yy,690,770),(np.clip(under*1.2,0,1)>.02)*(cloth<.5)*1.0); behind=np.maximum(blur(behind.astype(np.float32),1.5),0) # in front of the face: only what hangs over the forehead and the temples
    return c,al2,behind,open_
def grow(c,al,behind):
    H,W=al.shape; h,w=H+LOW,W+2*PAD; C=np.zeros((h,w,3),np.float32); A=np.zeros((h,w),np.float32); C[:H,PAD:PAD+W]=c; A[:H,PAD:PAD+W]=al
    # its outline there: the shoulders, and the two edges in front that hang straight down
    line=curve([(1024,1207),(1062,1330),(1102,1455),(1134,1590),(1152,1740),(1158,1966)]); lft=curve([(0,1205),(-40,1330),(-80,1460),(-110,1590),(-128,1740),(-134,1966)])
    full=poly((h,w),[(x+PAD,y) for x,y in [(0,1100)]+lft]+[(PAD+w,h),(PAD+1158,h)]+[(x+PAD,y) for x,y in line[::-1]]+[(PAD+1024,1100)],.9); gap=poly((h,w),[(x+PAD,y) for x,y in curve([(481,1530),(489,1575),(496,1650),(499,1760),(500,1980)])+curve([(598,1980),(599,1760),(602,1650),(609,1575),(617,1530)])],.9)
    yy=np.arange(h)[:,None]; xx=np.arange(w)[None]; know=np.zeros((h,w),np.float32); know[:H-2,PAD+2:PAD+W-2]=(al[:H-2,2:W-2]>.985); know[:H]*=(yy[:H]>1000); src=know.copy(); src[:1060]=0; low=(yy>1150); go_on.src=C.copy(); want=full*(1-gap)*low*((xx<PAD+3)|(xx>PAD+W-4)|(yy>H-3)); fr=poly((h,w),[(x+PAD,y) for x,y in [(240,1060),(328,1100),(367,1225),(418,1345),(457,1445),(481,1536),(370,1536),(330,1440),(290,1330),(230,1190)]],0)+poly((h,w),[(x+PAD,y) for x,y in [(720,1060),(700,1195),(675,1325),(637,1435),(617,1536),(800,1536),(830,1400),(850,1250),(870,1060)]],0); C2,n=go_on(C,np.where(want>.02,0,np.where(know>0,1,0)).astype(np.float32),want,src,B=128,stp=80,front=(np.clip(fr,0,1),((xx>PAD+300)&(xx<PAD+810))*np.ones((h,1)))); print('pieces',n); wr=blur(cv2.dilate((want>.02).astype(np.float32),np.ones((13,13),np.uint8)),3)*np.where(yy<H,np.pad((al>.98).astype(np.float32),((0,LOW),(PAD,PAD)),constant_values=1),1); C2=C*(1-wr[...,None])+C2*wr[...,None]
    A2=A.copy(); A2=np.where(yy<H,A,0); out=full*(1-gap); side=(xx<PAD)|(xx>=PAD+W); A2=np.where(side&(yy>1204),full,np.where(side,0,A2)); A2=np.where(yy>=H-3,out,A2)
    # the shoulders fall away from the light
    C2=C2*(1-.35*step(np.where(xx<PAD,PAD-xx,xx-PAD-W),0,130)*side)[...,None]; B=np.zeros((h,w),np.float32); B[:H,PAD:PAD+W]=behind; B[:H,:PAD]=behind[:,:1]; B[:H,PAD+W:]=behind[:,-1:]; B[H:]=1; return C2,A2,B
def make(name='shemagh',L=None,thin=13):
    c,al,behind,o=cut(name,L,thin); C,A,B=grow(c,al,behind); info=np.dstack([B,B*0,B*0]); return C,A,info
if __name__=='__main__':
    from pack import *
    C,A,I=make(); pack('shemagh',points('shemagh'),skin('shemagh'),(C,A),I,(PAD,0),deep={'high':270,'wide':385,'deep':.6}); dot('shemagh',C,A,516,700,800,PAD)
    for g,n in (((120,150,190),'a'),): v=C*A[...,None]+np.array(g,np.float32)*(1-A[...,None]); cv2.imwrite(f'/tmp/z/s{n}.jpg',cv2.resize(v[:,:,::-1],None,fx=.5,fy=.5,interpolation=cv2.INTER_AREA).astype(np.uint8))
