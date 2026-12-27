"""shemagh and ghutra as they lie on his new pictures: one part behind neck and shoulders, one before the head"""
from cuts import *; from men import flip
s='m'
LID=[(0,300),(140,293),(150,285.5),(160,278.5),(170,274),(180,270.5),(190,266.5),(200,262),(210,258.5),(212,254),(214,246),(217,236.5),(222,241),(230,245.5),(240,249),(250,250.5),(262,250.5),(272,249),(281,245.5),(289,241),(294.5,236.5),(297.5,246),(299.5,254),(301,258.5),(310,262),(320,266),(330,270),(340,274),(350,277.5),(360,284.5),(370,292),(512,300)]
def cloth(i):
    B,A=fig('m1.jpg',s,i,Z); l=lum(B); q=(np.abs(X1-256)<74); hair=(l<78)&(Y1>104)&(Y1<170)&(B[...,0]>B[...,2]+6)&(B[...,0]<120)&((B[...,0]-B[...,1])<.42*B[...,0]); f=((SKIN(B)|hair)&q&(Y1>100)&(Y1<262)&(A>.9)); f=ero(dil(f,1.2),1.2); n,L,st,_=cv2.connectedComponentsWithStats(ero(f,1.4).astype(np.uint8),connectivity=4); f=dil(L==1+np.argmax(st[1:,4]),1.6); f=nd.binary_fill_holes(f)
    return B,A,f
def opening(B,A,f,below): # between face and cloth the picture's edge decides
    m={1:ero(f,1.8),3:(A>.95)&~dil(f,1.6)&below}; M=parted(B,A,m); L=(M==1); L=cv2.morphologyEx(cv2.morphologyEx(L.astype(np.uint8),cv2.MORPH_CLOSE,ell(1.5)),cv2.MORPH_OPEN,ell(1.5))>0; return L
def pieces(n,B,A,face,keep,front,y_end=(214,230)):
    """keep: all that is cloth; front: what lies before the clothes as well, besides the part round the head"""
    m=keep&~face; T,Ta=part(B,A,m,soft=.5,trust=2); z=dil(face&(Y1>172)&(np.abs(X1-256)>18),15)|((np.abs(X1-256)<62)&(Y1>205)); z=blur(z&(Y1>168),3*Z); fr=Ta*(1-np.clip(z*1.25,0,1)*step(Y1,168,186))*(1-step(Y1,*y_end)); 
    if front is not None: fr=np.maximum(fr,Ta*blur(front,.5*Z))
    ok=m&(A>.97)&(Y1>150); F=fill(T,ero(ok,1),0); hole=(dil(face,3)&(Y1>150)&(Y1<262))|(m); F=np.where((Ta>.6)[...,None],T,np.dstack([blur(F[...,e],3) for e in range(3)])*.86); ba=np.where(m,Ta,step(blur(hole&(np.abs(X1-256)<60),.6*Z),.3,.7)); ba=ba*(Y1>112)
    lo=line(LID,X1); F2,b2=downwards(F,ba.astype(np.float32),lo-1.5,22); b2=np.where((np.abs(X1-256)<41),ba*(Y1<262),b2); items.append(save(s,'hatb',n,F2,np.clip(b2,0,1))); items.append(save(s,'hat',n,T,np.clip(fr,0,1)))
if __name__=='__main__':
    lo=line(LID,X1)
    B,A,f=cloth(0); face=opening(B,A,f,Y1<lo); pieces(2,B,A,face,(A>.5)&(Y1<lo-.6),None)
    B,A,f=cloth(1); face=opening(B,A,f,Y1<lo); L=(X1<255.25); B1,A1,F1=[np.where((L[...,None] if v.ndim==3 else L),v,flip(v,255.25)) for v in (B,A,face)]; pieces(1,B1,A1,F1,(A1>.5)&(Y1<lo-.6),None)
    red=(sat(B)>.16)|(lum(B)>150); end=red&(X1>292)&(Y1>236)&(Y1<416)&(A>.5)&~(face); end=cv2.morphologyEx(end.astype(np.uint8),cv2.MORPH_CLOSE,ell(2))>0; n,l,st,_=cv2.connectedComponentsWithStats(end.astype(np.uint8),connectivity=4); end=l==1+np.argmax(st[1:,4]); end=ero(end,.9)|(end&(Y1<262)); fr=end&((Y1>np.interp(X1,[296,316,330],[300,262,236]))); pieces(7,B,A,face,((A>.5)&(Y1<lo-.6))|end,fr)
    B,A,f=cloth(2); face=opening(B,A,f,Y1<262); a=sat(B); l=lum(B); redd=(a>.16)&(B[...,0]>B[...,1]*1.16)&(B[...,2]>B[...,1]*.8)|((l>190)&(a>.03)); edge=np.interp(Y1,[262,268,295,318,325,350,380,400,418,440],[79.5,79,67,57,55.5,53.5,49.5,48,47,42]); inn=np.interp(Y1,[236,250,258,275,300,330,360,385,400,418,440],[39,42,45,43,41,38,37,38.5,40.5,42.5,43]); body=(Y1>=258)&(np.abs(X1-255.25)<edge)&(np.abs(X1-255.25)>inn)&(Y1<441); side=(Y1<258)&(A>.5)&((Y1<lo-.6)|(np.abs(X1-255.25)>inn)); pieces(8,B,A,face,side|body,(body|side)&(Y1>200)&(np.abs(X1-255.25)>np.interp(Y1,[200,225,240,262,300],[70,60,50,45,38])),y_end=(238,250))
    json.dump(items,open('shemagh.json','w')); print([(i['k'],i['n'],i['x'],i['y'],i['w'],i['h']) for i in items])
