from cuts import *
s='f'
def full(p,i,n,foot,shoe,tint=None,skin='toes',only=None):
    B,A,M=takeapart(p,s,i,None,foot,skin=skin,only=only); S,Sa=part(B,A,((M==2)&(Y1<640))|neckskin(M,B,A,s),trust=2.2); S=skinned(S,Sa,s); T,Ta=part(B,A,M==3); it=add(s,'full',n,T,Ta,(S,Sa*(Y1<640)))
    if tint: mask(s,'full',n,it,blur(tint(B).astype(np.float32),.5*Z))
    if shoe: shoes(B,A,M,foot,s,shoe,True)
def sets(p,L):
    for i,o in enumerate(L):
        if o is None: continue
        B,A,M=takeapart(p,s,i,o['hem'],o['foot'],skin=o.get('skin','toes'),only=o.get('only')); n=o['n']; h=line(o['hem'],X1); S,Sa=part(B,A,((M==2)&(Y1<640))|neckskin(M,B,A,s),trust=2.2); S=skinned(S,Sa,s); T,Ta=part(B,A,M==3)
        if 'after' in o: T,Ta=o['after'](T,Ta,B,A,M)
        it=add(s,'top',n[0],T,Ta,(S,Sa*(Y1<640)))
        if 'tint' in o: mask(s,'top',n[0],it,blur(o['tint'](T).astype(np.float32),.5*Z))
        L_,La=part(B,A,M==4); L_,La=upwards(L_,La,h,o.get('up',34),wide=o.get('wide',80),gap=o.get('gap',0)); add(s,'low',n[1],L_,La)
        if n[2]: shoes(B,A,M,o['foot'],s,n[2],o.get('skin','toes')=='toes',o.get('shoe_up',9))
        if o.get('leg'): S,Sa=part(B,A,(M==2)&(Y1>640),trust=2.4); S=skinned(S,Sa,s); f=line(o['foot'],X1)+3; S,Sa=upwards(S,Sa*(Y1>f),f,44); add(s,'leg',1,S,Sa)
def hemmed(T,Ta,y): # a hem: the cloth ends along y, with a thin line of shade
    e=y-Y1; Ta=Ta*step(e,-.4,.6); return T*(1-.13*np.exp(-((e-5.2)/.7)**2)-.10*step(3-e,0,3))[...,None],Ta
def blouse(T,Ta,B,A,M): # it is tucked in on the picture: let out, down to the hip
    y0,y1,yn=412.,463.,534.; body=np.abs(X1-256)<np.interp(Y1,[400,470,540],[80,88,92]); t=np.clip((Y1-y0)/(yn-y0),0,1); src=np.where(Y1>y0,y0+(y1-y0)*t,Y1); half=np.interp(src,[412,430,445,456,463],[71,72,70,65,62]); want=np.interp(Y1,[412,450,534],[71,77,84]); k=np.where(Y1>y0,half/want,1); mx=((256+(X1-256)*k)*Z-.5).astype(np.float32); my=(src*Z-.5).astype(np.float32); arm=arms_of(A,88); A0=np.where((np.abs(X1-256)<90)&~arm,Ta,0); C=np.dstack([cv2.remap(T[...,e],mx,my,cv2.INTER_LINEAR) for e in range(3)]); A2=cv2.remap(A0.astype(np.float32),mx,my,cv2.INTER_LINEAR); A2=A2*(Y1<yn+6); C,A2=hemmed(C,A2,530+5*(1-((X1-256)/84)**2)); q=body&(Y1>y0)&~(arm&(np.abs(X1-256)>np.interp(Y1,[412,450,534],[74,80,87]))); return np.where(q[...,None],C,T),np.where(q,A2,np.where((Y1>y0)&(np.abs(X1-256)<90)&~arm,0,Ta)).astype(np.float32)
def blazer(T,Ta,B,A,M): # the white shirt goes on down in the opening
    l=np.interp(Y1,[440,460,480,500,530,556],[242,239.8,238,236,234.5,232]); r=np.interp(Y1,[440,460,480,500,530,556],[271,271.8,273.2,275.2,278.8,281.5]); q=(Y1>452)&(Y1<556)&(X1>l-1.5)&(X1<r+1.5); u=(X1-l)/(r-l); sy=448+np.abs((Y1-448+7)%14-7)*.9; sl=np.interp(sy,[440,460],[242,239.8]); sr=np.interp(sy,[440,460],[271,271.8]); mx=((sl+np.clip(u,.07,.93)*(sr-sl))*Z-.5).astype(np.float32); my=(sy*Z-.5).astype(np.float32); C=np.dstack([blur(cv2.remap(B[...,e].astype(np.float32),mx,my,cv2.INTER_LINEAR),1.4) for e in range(3)]); sh=1-.2*np.exp(-np.minimum(u*(r-l),(1-u)*(r-l)).clip(0,99)/2.6); C=C*sh[...,None]; a=step((X1-l),-1,.4)*step((r-X1),-1,.4); C,a=hemmed(C,a.astype(np.float32),547+3*(1-((X1-256)/24)**2)); keep=Ta*(1-((X1>l)&(X1<r)&(Y1>452))); a=np.where(q,a,0); o=np.clip(keep+a*(1-keep),0,1); return np.where((keep>.5)[...,None],T,np.where(q[...,None],C,T)),o.astype(np.float32)
def jacket(T,Ta,B,A,M): # the white inside ends in a hem of its own
    q=(X1>230.5)&(X1<282.5)&(Y1>440); C,a=hemmed(T,Ta,515+3*(1-((X1-256)/27)**2)); return np.where(q[...,None],C,T),np.where(q,a,Ta).astype(np.float32)
if __name__=='__main__':
    full('w5.jpg',0,1,[(150,911),(165,915),(175,924),(190,929),(205,930.5),(215,931),(225,929),(240,930),(258,931),(259.5,925.5),(280,929),(300,930.5),(320,929),(335,924),(345,914),(362,911)],1)
    full('w5.jpg',1,2,[(130,905),(148,914),(160,922),(175,927),(195,930),(210,931),(211.5,918),(225,918.5),(240,921.5),(256,923),(275,921),(296,917),(299,918),(300.5,931),(320,930),(340,926),(352,920),(364,913),(384,905)],2,tint=lambda B: (sat(B)>.1)&~(SKIN(B)&(Y1<330)&(np.abs(X1-256)<44)),only=lambda B: ((B[...,0]-B[...,1])>.165*B[...,0])&(Y1<955))
    full('w5.jpg',2,3,[(130,905),(150,913),(160,916),(170,924),(180,929),(195,932),(215,933),(235,930.5),(255,929),(275,930),(295,933),(315,932),(330,928),(340,921),(350,915),(382,905)],3,tint=lambda B: B[...,1]<.52*B[...,0])
    full('w7.jpg',0,4,[(110,890),(130,905),(150,922),(160,923.5),(175,924),(190,922.5),(200,922),(215,924.5),(235,930),(255,932.5),(275,930),(290,925),(305,921),(320,923),(340,925),(355,922),(380,905),(402,890)],4)
    sets('w6.jpg',[
        dict(n=(1,1,5),hem=[(160,462),(194,462),(210,466),(225,469),(245,471),(265,471),(280,468),(300,466),(317,463),(352,462)],foot=[(130,870),(140,881),(155,887),(167,889.5),(170,897),(180,903),(195,905),(210,904),(225,903.5),(238,907),(256,911.5),(262,912),(275,910.5),(288,906),(300,904),(315,903.5),(330,902.5),(341,898),(344,890),(358,887),(371,881),(380,870)],after=blouse,leg=1,up=0),
        dict(n=(2,2,6),hem=[(168,520),(175,527),(190,532),(210,535),(235,537.5),(256,538),(280,537.5),(305,534.5),(325,530.5),(337,527),(344,520)],foot=[(160,930),(171,933.5),(187,930.5),(200,929),(213,931),(228,935),(243,935.5),(256,940),(268,935.5),(283,935),(298,931),(311,929),(324,930.5),(340,933),(352,930)],skin='ankles'),
        dict(n=(3,3,7),hem=[(150,560),(162,567),(175,575),(190,578.5),(205,580),(217,580),(226,570),(231,555),(234,530),(235.5,500),(237.5,480),(239.5,464),(272,464),(273.5,480),(276,510),(279,535),(282,555),(287,570),(296,579),(310,580),(330,576),(347,568),(360,560)],foot=[(160,915),(166,919),(175,924),(190,929),(200,932),(215,930),(230,926),(246,920),(256,935),(264,920),(280,926),(295,930),(310,932.5),(325,929),(340,922),(346,918),(352,915)],after=blazer,tint=lambda T: sat(T)>.1,up=70,wide=84,gap=9,only=lambda B: ((B[...,0]-B[...,1])>.165*B[...,0])&(Y1<942))])
    sets('w7.jpg',[None,
        dict(n=(4,4,0),hem=[(160,503),(169,508),(180,512),(200,518),(215,520),(228,520.5),(230,519.5),(256,520.5),(281,519.5),(284,520.5),(300,519),(320,514.5),(335,509),(342,505),(350,503)],foot=[(112,862),(122,872),(135,877),(150,880),(153,888),(165,893),(180,896),(192,896),(205,894.5),(215,895),(225,898),(240,902),(256,903.5),(272,902.5),(288,899),(298,895.5),(310,894),(322,895),(335,895.5),(350,892.5),(356,884),(358,880),(372,878),(385,873),(394,862)],tint=lambda T: sat(T)>.2,after=jacket),
        dict(n=(5,5,8),hem=[(166,519),(172,522.5),(190,528),(210,532),(235,534),(256,534.5),(280,533.5),(305,530),(325,526),(337,522.5),(344,519)],foot=[(116,850),(126,855),(140,862),(155,864),(157,872),(170,877.5),(185,880),(195,880),(205,879),(215,879.5),(225,882),(240,886),(256,887.5),(272,886),(288,882),(298,879.5),(310,878.5),(320,879.5),(335,878),(350,874),(353,865),(365,862),(380,857),(390,850)],skin='boots',shoe_up=0)])
    json.dump(items,open('women.json','w')); print([(i['k'],i['n'],i['c'],'m' in i) for i in items])
