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
    n=sum(1 for i in items if i['s']==sex and i['k']==kind)+1; name=f'{sex}-{kind}-{n}'; Image.fromarray(np.clip(Q[...,[2,1,0,3]],0,255).astype(np.uint8),'RGBA').save(f'{OUT}/{name}.webp',quality=88,alpha_quality=92,method=4); items.append(dict(s=sex,k=kind,n=n,x=x,y=y,w=Q.shape[1],h=Q.shape[0],**({'c':c} if c else {}),**({'o':o} if o else {}))); return name
P,(x0,y0)=grab(258,14,1022,1010,src='man.png'); put('m','base',P,1,765-x0,436-y0,600,AT['m']['eye'])
P,(x0,y0)=grab(0,103,1024,1433,src='woman.png'); put('f','base',P,.72,512-x0,598-y0,600,AT['f']['eye'])
HM=[('hair1.png',(137,15,573,433)),('hair1.png',(852,17,545,431)),('hair1.png',(145,520,553,451)),('hair1.png',(844,518,572,453)),('hair2.png',(103,10,628,446)),('hair2.png',(843,8,612,448)),('hair2.png',(90,503,664,500)),('hair2.png',(920,434,487,546))]
FIT={'m-hair-7':[1.42,0,0]}
def f(name,d): return FIT.get(name,d)
def clean(P): o=np.maximum(P[...,0],P[...,2]); P[...,1]=np.minimum(P[...,1],np.minimum(o,P[...,2]*.84+6)); return P # brown has no green in it
for i,(src,b) in enumerate(HM):
    P,_=grab(*b,src=src); P=clean(P); l,q,hl,yb,yt=opening(P); s,dx,dy=f(f'm-hair-{i+1}',[1.3,0,0]); put('m','hair',P,s,(l+q)/2,hl,600+dx,AT['m']['line']+dy)
def longer(P,cx,by,upto,extra,ly,wider=.2): # the sides of a beard run up to the hair: their top is drawn out, and outwards along the face
    h,w=P.shape[:2]; pad=70; P=cv2.copyMakeBorder(P,0,0,pad,pad,cv2.BORDER_CONSTANT,value=0); cx+=pad; w+=2*pad; Q=np.zeros((h+extra,w,4),np.float32); Q[extra:]=P; T=upto; side=np.vstack([cv2.resize(P[:T],(w,T+extra),interpolation=cv2.INTER_CUBIC),P[T:]]); H=h+extra; Y,X=np.mgrid[0:H,0:w].astype(np.float32); t=np.clip((ly+extra-Y)/(ly+extra),0,1); k=1+wider*t; a=side[...,3:]/255; side=np.dstack([side[...,:3]*a,side[...,3:]]); side=cv2.remap(side,cx+(X-cx)/k,Y,cv2.INTER_CUBIC,borderMode=cv2.BORDER_CONSTANT); A=np.clip(side[...,3:],0,255); side=np.dstack([np.clip(side[...,:3]/np.maximum(A/255,1e-3),0,255),A]); m=np.clip((np.abs(X-cx)-by*k)/8,0,1)[...,None]*(t[...,None]>0); return Q*(1-m)+side*m,pad
for i,(b,cx,ly,s_) in enumerate([((18,120,470,357),258,228,1.0),((542,120,453,330),769,228,1.02),((1052,119,457,321),1281,228,1.02),((206,544,511,363),463,653,.93),((831,546,489,364),1078,653,.95)]):
    P,(x0,y0)=grab(*b,src='beard1.png'); P=clean(haironly(P,skin=(125,160,228),dark=(26,36,54),lo=.3,hi=.66)); e=round(112/s_); P,pad=longer(P,cx-x0,168/s_,round(64/s_),e,ly-y0); put('m','beard',P,s_,cx-x0+pad,ly-y0+e,600,AT['m']['mouth'])
for b,s_,ay in [((70,79,654,199),.39,0),((811,69,660,212),.4,0),((64,400,668,136),.36,0),((834,416,629,155),.42,0),((55,659,686,283),.4,0),((815,689,662,147),.36,0)]:
    P,_=grab(*b,src='tash1.png'); P=clean(P); h,w=P.shape[:2]; top=np.where((P[:,w//2-6:w//2+6,3]>128).any(1))[0][0]; put('m','tash',P,s_,w/2,top,600,816)
BR=[(957,503,105,29),(1101,501,116,32),(1245,498,117,34),(1398,497,117,36),(945,558,117,36),(1101,556,116,38),(1244,559,119,35),(1397,556,118,39)]; BF=[(952,642,108,23),(1103,639,111,26),(1245,639,113,25),(1400,639,114,25),(948,695,111,27),(1104,694,112,29),(1246,696,112,27),(1401,696,112,27)]
def pair(sex,b,s,cx,gap,y): P,_=grab(*b); h,w=P.shape[:2]; f=P[...,3]>128; left=f[:, :w//3].sum(); right=f[:, -w//3:].sum(); P=P if left>=right else P[:,::-1]; g=round(gap/s); Q=np.zeros((h,2*w+g,4),np.float32); Q[:,w+g:]=P; Q[:,:w]=P[:,::-1]; put(sex,'brow',Q,s,w+g/2,h/2,cx,y)
for b in BR: pair('m',b,1.95,600,100,AT['m']['brow'])
for b in BF: pair('f',b,1.62,600,78,AT['f']['brow'])
# glasses: the eyes of the canvas stand 268 apart
GL=[(947,759,109,40),(1090,757,115,42),(1241,758,116,42),(1395,757,117,41),(946,824,110,39),(1090,823,114,42),(1242,821,113,44),(1401,822,110,42)]
for sex in 'mf':
    for i,b in enumerate(GL): P,_=grab(*b,only=False); h,w=P.shape[:2]; s_=(AT[sex]['wide']-(26 if sex=='m' else 6))/b[2]; put(sex,'glass',P,s_,w/2,h*.5,600,AT[sex]['eye']+12)
# what is worn on the head. The inside of a cloth would hide the forehead: it is cut away, by its outline or as an oval
def without(P,pts): m=np.zeros(P.shape[:2],np.uint8); cv2.fillPoly(m,[np.round((np.array(pts)+4)*16).astype(np.int32)],255,cv2.LINE_AA,4); P[...,3]*=1-m/255.; return P
def oval(P,cx,cy,rx,ry): m=np.zeros(P.shape[:2],np.uint8); cv2.ellipse(m,(round((cx+4)*16),round((cy+4)*16)),(round(rx*16),round(ry*16)),0,0,360,255,-1,cv2.LINE_AA,4); P[...,3]*=1-m/255.; return P
def main(b): P,_=grab(*b); return P
P=without(main((22,477,170,129)),[(45,97),(45,47),(60,44),(89,53.5),(112,44),(134,50),(134,97)]); put('m','hat',P,6.4,93,54,600,408,c=300)
P=without(main((208,479,157,118)),[(35,94),(35,48),(56,44),(77,50),(98,44),(119,49),(120,94)]); put('m','hat',P,6.7,81.5,53,600,408,c=300)
P=without(main((380,477,134,119)),[(27,78),(29,62),(43,50),(70,45),(97,50),(111,62),(113,78)]); put('m','hat',P,6.75,74,50,600,402,c=300)
P=main((532,489,109,73)); put('m','hat',P,5.6,61,68,600,376,sy=4.1,c=280)
P=main((656,484,125,93)); put('m','hat',P,5.5,74,94,600,478,sy=4.5,c=300)
P=main((800,486,112,87)); put('m','hat',P,5.6,60,88,600,446,sy=4.5,c=300)
for b,s_,cx,ay,by,sy,c in [((22,601,154,146),7.3,86,31,457,8,340),((190,609,137,133),8.3,75.5,28,457,8.3,340),((350,611,138,122),7.8,83,30,457,8,340),((508,605,142,134),8.2,79,42,457,8.2,340),((662,616,125,125),7.1,69,69,578,7.1,340),((815,592,95,122),5.6,57.5,70,464,6.1,350)]: P=main(b); put('f','hair',P,s_,cx,ay,600,by,sy=sy,c=c)
for b,(cx,cy,rx,ry) in [((19,745,134,119),(73,47.5,28.5,30.5)),((181,745,125,122),(71,50,27,32.5)),((340,745,120,127),(68,49.5,28.5,32)),((518,743,112,130),(59.7,53.5,30,36.5)),((667,748,112,119),(64.3,48,24.3,32)),((804,743,115,125),(61,52,26,32))]: P=oval(main(b),cx,cy,rx,ry); put('f','hat',P,205/rx,cx+4,cy+4,600,752,sy=272/ry,o=[600,752,222,292])
json.dump(items,open('items.json','w')); print(len(items),sum(os.path.getsize(f'{OUT}/{x}') for x in os.listdir(OUT))>>10,'KB')
def show(sex,parts,bg=(217,194,248)): # as the app will lay them
    from PIL import Image; D=Image.new('RGBA',(W,H),(0,0,0,0)); top=max([next(i for i in items if i['s']==sex and i['k']==k and i['n']==n).get('c',0) for k,n in parts])
    for k,n in parts:
        if k!='base' and D.info.get('cut') is None and top: D.paste((0,0,0,0),(0,0,W,top)); D.info['cut']=1
        it=next(i for i in items if i['s']==sex and i['k']==k and i['n']==n); D.alpha_composite(Image.open(f'{OUT}/{sex}-{k}-{n}.webp').convert('RGBA'),(it['x'],it['y']))
    G=Image.new('RGBA',(W,H),bg+(255,)); G.alpha_composite(D); return G.convert('RGB').resize((400,401),Image.LANCZOS)
if __name__=='__main__':
    T=[show('m',[('base',1),('brow',i+1),('beard',i%5+1)]+([('glass',i-3)] if i>3 else [])+[('hat',i+1)]) for i in range(5)]+[show('f',[('base',1),('brow',i+1)]+([('glass',i+1)] if i in(1,3) else [])+[('hair',i+1)]) for i in range(5)]+[show('f',[('base',1),('brow',i+3),('hat',i+1)]) for i in range(5)]; O=Image.new('RGB',(2000,1203)); [O.paste(t,((i%5)*400,(i//5)*401)) for i,t in enumerate(T)]; O.save('check-w.jpg',quality=90)
    T=[show('m',[('base',1),('brow',i%8+1)]+([('beard',i%5+1)] if i<8 else [])+[('hair',i%8+1)]) for i in range(8)]+[show('m',[('base',1),('brow',i+1),('tash',i+1),('hair',i+2)]) for i in range(6)]+[show('f',[('base',1),('brow',1)])]; O=Image.new('RGB',(2000,1203)); [O.paste(t,((i%5)*400,(i//5)*401)) for i,t in enumerate(T)]; O.save('check-m.jpg',quality=90)
