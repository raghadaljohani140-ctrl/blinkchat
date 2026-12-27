from cutfx import *
from pack import *
import json
import shemagh as S
L=dict(edge=[(304,555),(312,554),(325,556),(337,559),(350,563.5),(362,568),(375,572),(387,577),(400,580.5),(412,583.5),(425,586),(437,588),(450,591),(462,593.5),(475,596),(487,598),(500,598.5),(512,598.5),(525,598),(537,597),(550,595),(562,592),(575,588),(587,583),(600,578.5),(612,573),(625,566),(637,559.5),(650,554),(660,549),(668,547),(680,547.5),(690,550)],
 fold=[(698,555),(703,565),(707,580),(711,595),(714,608),(716,620),(720,630),(726,640),(733,649),(742,656)], right=[(743,664),(744,690),(746,720),(747,750),(748,780),(748,800),(747,825),(741,850),(735,875),(729,900),(724,925),(719,950),(711,975),(701,1000),(690,1019)], rneck=[(686,1030),(684,1050),(683,1080),(684,1100),(688,1115),(697,1130),(706,1142)],
 lneck=[(340,1120),(340,1100),(339,1060),(339,1032)], left=[(332,1012),(321,995),(313,975),(307,955),(301,935),(297,915),(293,895),(289,870),(285,845),(281,820),(277,795),(275,775),(275,750),(275,725),(276,700),(277,680)], lfold=[(279,655),(281,642),(284,628),(287,615),(290,602),(294,590),(298,577),(301,565)], rcloth=S.lines()['rcloth'], lcloth=S.lines()['lcloth'])
def wrinkles(name='shayeb', plain='shemagh', box=(228,540,796,1130), fine=1.7, broad=.8):
    """what the old face is darker and lighter in than the young one, laid on it point by point"""
    a=load(name); b=load(plain); H,W=a.shape[:2]; w,ok=wrap(b,xy(plain),xy(name),a.shape); holeb=poly(b.shape,sum([S.lines()[k] for k in ('edge','fold','right','rneck','rcloth')],[])+[(617,1580),(481,1580)]+sum([S.lines()[k] for k in ('lcloth','lneck','left','lfold')],[]),0); hb,_=wrap(np.repeat(holeb[...,None],3,2),xy(plain),xy(name),a.shape); ha=poly(a.shape,sum([L[k] for k in ('edge','fold','right','rneck','rcloth')],[])+[(617,1580),(481,1580)]+sum([L[k] for k in ('lcloth','lneck','left','lfold')],[]),0)
    know=(ha>.99)&(hb[...,0]>.99)&(hull(name,RIM,.985)>.5); know=cv2.erode(know.astype(np.uint8),np.ones((13,13),np.uint8)).astype(np.float32)
    for r in BROW: know*=1-(hull(name,r,1.16,0,up=2)>.02)
    for r in HOLES[:2]: q=xy(name)[r]; m=q.mean(0); h=cv2.convexHull((m+(q-m)*[1.16,1.75]).astype(np.float32))[:,0]; know*=1-(poly(a.shape,h,0)>.02) # the lashes of two faces never lie on each other
    know*=1-(hull(name,[98,97,2,326,327,294,278,455,460,328,2,99,240,235,219,48,64],1.0,0,up=-6)>.02)
    lr=np.log(np.clip((a+7)/(w+7),.35,2.6)); n=blur(know,15)+1e-3; low=np.dstack([blur(lr[...,i]*know,15)/n for i in range(3)]); hi=(lr-low)*know[...,None]; hi[...,:]=hi.mean(2,keepdims=True)*.75+hi*.25; hi=np.dstack([blur(np.ascontiguousarray(hi[...,i]),.7) for i in range(3)]); hi=np.clip(hi,-.5,.13); soft=blur(cv2.erode(know,np.ones((9,9),np.uint8)),6)
    lips=hull(name,LIP,1.05,3); out=np.exp((low*broad*blur(know,9)[...,None]+hi*fine*soft[...,None])*(1-.65*lips[...,None])*blur(hull(name,RIM,.9),16)[...,None]); x0,y0,x1,y1=box; return np.clip(out*127.5,0,255)[y0:y1,x0:x1],list(box)
if __name__=='__main__':
    H=json.load(open('/home/claude/fx/shemagh-lay.json')); d=pack('shayeb',np.array(PTS['shemagh'])[:468],H['ref'],wear={**H['wear'],'from':'shemagh'},body={**H['body'],'from':'shemagh'},shade=wrinkles(),own=points('shayeb'),silver=1); d['p']=H['p']; json.dump(d,open('ship/shayeb.json','w'),separators=(',',':')); C,A,_=S.make('shayeb',L,5); dot('shayeb',C,A,516,700,800,S.PAD)
