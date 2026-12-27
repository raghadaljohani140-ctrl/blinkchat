from cuts import *
s='m'
def sets(p,L):
    for i,o in enumerate(L):
        if o is None: continue
        B,A,M=takeapart(p,s,i,o['hem'],o['foot'],skin=o.get('skin',True),bare=o.get('bare',False),shorts=o.get('shorts')); n=o['n']; h=line(o['hem'],X1)
        S,Sa=part(B,A,((M==2)&(Y1<640))|neckskin(M,B,A,s),trust=2.4); S=skinned(S,Sa,s); T,Ta=part(B,A,M==3); add(s,'top',n[0],T,Ta,(S,Sa*(Y1<640)))
        L_,La=part(B,A,M==4); L_,La=upwards(L_,La,h,o.get('up',34),wide=o.get('wide',80),gap=o.get('gap',0)); add(s,'low',n[1],L_,La)
        if n[2]: shoes(B,A,M,o['foot'],s,n[2],o.get('toes'),o.get('shoe_up',9))
        if o.get('leg'): S,Sa=part(B,A,(M==2)&(Y1>640),trust=2.6); S=skinned(S,Sa,s); f=line([(0,694),(512,694)],X1); f=line(o['shorts'],X1)+6; S,Sa=upwards(S,Sa*(Y1>f),f,60); S,Sa=downwards(S,Sa,line(o['foot'],X1)-1,26); add(s,'leg',1,S,Sa)
def flip(v,c): return np.roll(v[:, ::-1],int(round((2*c-512)*Z)),1)
def thobes():
    lid=[(0,300),(140,293),(150,285.5),(160,278.5),(170,274),(180,271),(190,267),(200,262.5),(210.5,258),(211.5,254),(213.5,246),(216,237),(222,241),(230,245.5),(240,249),(250,250.5),(262,250.5),(272,249),(281,245.5),(289,241),(295,237),(297.5,246),(299.5,254),(300.5,258),(310,262),(320,266),(330,270),(340,274),(350,277.5),(360,284.5),(370,292),(512,300)]
    foot=[(130,915),(143,918),(160,925),(175,931),(183,933.5),(200,934.5),(215,936),(230,938.5),(256,940),(281,938.5),(297,936),(312,934.5),(328,933.5),(338,931),(352,925),(368,917),(385,915)]
    for i in (0,1):
        B,A,M=takeapart('m1.jpg',s,i,None,foot,lid=lid)
        if i==1: # his scarf lies over the chest there: the other half of the thobe, mirrored
            w=poly([(300.5,215),(330,215),(400,280),(400,330),(362,440),(300,440),(288,400),(284,330),(289,290),(300.5,262)]); q=blur(w,2.2*Z)[...,None]; B2,A2,M2=[flip(v,255.25) for v in (B,A,M)]; B=B*(1-q)+B2*q; A=np.where(w,A2,A); M=np.where(w,M2,M)
        S,Sa=part(B,A,((M==2)&(Y1<640))|neckskin(M,B,A,s),trust=2.4); S=skinned(S,Sa,s); T,Ta=part(B,A,M==3); add(s,'full',i+1,T,Ta,(S,Sa*(Y1<640))); shoes(B,A,M,foot,s,4+i)
def bisht():
    foot=[(100,915),(120,919),(133,935),(150,940),(180,940.5),(200,944),(208,946),(219,946),(220,936),(256,937),(290,936),(291,946),(302,946),(312,944),(330,940.5),(360,940),(378,935),(392,919),(412,915)]
    lid=[(0,320),(120,320),(140,296),(150,283),(160,274),(166,268),(176,266),(177,268),(188,295),(198,318),(199.5,325),(200,330),(310,330),(310.5,325),(312,318),(322,295),(333,268),(334,266),(344,268),(350,274),(360,283),(370,296),(390,320),(512,320)]
    B,A,_=[*fig('m1.jpg',s,2,Z),0]; a=sat(B); l=lum(B); white=(a<.09)&(l>130)
    def more(m,B_,A_): # the white thobe within, and the scarf, go
        inn=(np.abs(X1-255)<70)&(Y1<946); sc=(np.abs(X1-255)<59)&(Y1<436)&(a>.2)&(B[...,0]>B[...,1]*1.16)&(B[...,2]>B[...,1]*.8); m[3][white&inn]=False; m[3][dil(sc,1.5)&inn]=False; m[6]=ero(white&inn,1.2)|ero(sc,1); m[3]&=~m[6]
    B,A,M=takeapart('m1.jpg',s,2,None,foot,lid=lid,skin='toes',extra=more); O=(M==3); O&=~((np.abs(X1-255)<np.interp(Y1,[268,300,325,350,380,400,418,440],[79,60,56,54,50,48,47,44]))&(Y1<440)&(Y1>200))
    k=line([(0,0),(512,0)],X1)*0; ys=[250,268,280,300,325,350,380,418,440]; 
    # the gold goes on up to the neck where the scarf lay
    o=[(176.5,350),(173.5,325),(170.5,300),(167.8,280),(166,268),(171,263),(184,257.5),(201,251)]; q=[(201,350),(198.5,325),(196,302),(195.5,288),(197,276),(201,267),(206,259),(211,252)]
    def along(p,t): p=np.array(p,np.float32); d=np.r_[0,np.cumsum(np.hypot(*np.diff(p,axis=0).T))]; d/=d[-1]; return np.interp(t,d,p[:,0]),np.interp(t,d,p[:,1])
    n=360; u=np.linspace(0,1,60); t=np.linspace(0,1,n); ox,oy=along(o,t); ix,iy=along(q,t); src=np.zeros((n,60,3),np.float32); yb=350+np.abs(((t*110)+56)%112-56)*1. # down the clean part and back again
    ex=lambda y: np.interp(y,[350,380,400,430,460],[176.5,179.2,181.2,184,187]); fx=lambda y: np.interp(y,[350,380,400,418,440,460],[201,204.6,206.8,208.6,211,213])
    for j in range(n): x_=ex(yb[j])+(fx(yb[j])-ex(yb[j]))*u; src[j]=cv2.remap(B.astype(np.float32),(x_*Z-.5).astype(np.float32)[None],np.full((1,60),yb[j]*Z-.5,np.float32),cv2.INTER_LINEAR)[0]
    X_=ox[:,None]*(1-u)+ix[:,None]*u; Y_=oy[:,None]*(1-u)+iy[:,None]*u; from scipy.interpolate import griddata
    reg=poly(o+q[::-1]); py,px=np.where(dil(reg,1)); near=griddata(np.c_[X_.ravel(),Y_.ravel()],np.c_[np.repeat(np.arange(n),60),np.tile(np.arange(60),n)].astype(np.float32),np.c_[X1[py,px],Y1[py,px]],method='nearest'); col=src[near[:,0].astype(int),near[:,1].astype(int)]*(1-.42*step(near[:,0]/n,.55,1))[:,None]
    G=np.zeros_like(B); G[py,px]=col; G2=G+flip(G,255.25)*(G.sum(2,keepdims=True)==0); g=blur(reg,.4*Z)*1.; g=np.maximum(g,flip(g,255.25)); T,Ta=part(B,A,O); vis=((Y1>268)&O&(Ta>.5)); g=np.where(dil(vis,.5)&(Y1<352),g*(1-Ta),np.where(Y1<350,g,0)); a2=np.clip(Ta+g*(1-Ta),0,1); T=(T*Ta[...,None]+G2*(g*(1-Ta))[...,None])/np.maximum(a2,1e-3)[...,None]
    # its soft shadow on what is worn below
    sh=blur(a2,3.2*Z)*(1-a2)*(np.abs(X1-255)<62)*(Y1>262)*.5; a3=np.clip(a2+sh,0,1); T=T*(a2/np.maximum(a3,1e-3))[...,None]
    S,Sa=part(B,A,(M==2)&(Y1<640),trust=2.4); S=skinned(S,Sa,s); it=add(s,'over',1,T,a3,(S,Sa)); gold=(sat(T)>.3)&(lum(T)>62); mask(s,'over',1,it,1-blur(dil(gold,.8),.7*Z)); shoes(B,A,M,foot,s,6,True)
def farwa():
    foot=[(100,850),(118,851),(134,866),(150,871),(200,875.5),(215,874),(222,866),(224,940),(287,940),(288,866),(295,874),(310,875.5),(360,871),(376,866),(392,851),(410,850)]; IN=[(216,236),(213.5,250),(213,262),(215.5,282),(218.5,300),(221,320),(224.5,340),(228,360),(230.5,380),(232,400),(233,440),(232.5,470),(231.5,500),(230,600),(228.5,690),(225,780),(222.5,868)]; B,A,_=[*fig('m4.jpg',s,0,Z),0]; a=sat(B); l=lum(B); white=(a<.085)&(l>130)
    def more(m,B_,A_): w_=np.interp(Y1,[y for _,y in IN],[255-x for x,_ in IN]); inn=(np.abs(X1-255)<w_)&(Y1>238)&(Y1<940); m[3]&=~(np.abs(X1-255)<w_+2.6)|(Y1<238); m[6]=((np.abs(X1-255)<w_-2.6)&(Y1>242)&(Y1<880))|((Y1>line(foot,X1)+3)&(Y1<930)&(np.abs(X1-255)<118)&(A_>.9));  m[5]&=~m[6]; m[1]&=~((Y1>236)&(np.abs(X1-255)>41))
    B,A,M=takeapart('m4.jpg',s,0,None,foot,skin=True,extra=more); T,Ta=part(B,A,(M==3)&(Y1<line(foot,X1)+1)); sh=blur(Ta,3.5*Z)*(1-Ta)*(((np.abs(X1-255)<44)&(Y1>262))|(Y1>840))*(np.abs(X1-255)<112)*.45; a3=np.clip(Ta+sh,0,1); T=T*(Ta/np.maximum(a3,1e-3))[...,None]; S,Sa=part(B,A,(M==2)&(Y1<640)&(np.abs(X1-256)>80),trust=2.4); S=skinned(S,Sa,s); it=add(s,'over',2,T,a3,(S,Sa)); fur=(lum(T)>150)&(sat(T)<.34); mask(s,'over',2,it,1-blur(dil(ero(fur,.6),1.2),.7*Z))
if __name__=='__main__':
    sets('m2.jpg',[
        dict(n=(1,1,0),hem=[(170,528),(175,532),(200,536.5),(230,539),(256,539.5),(282,539),(312,536.5),(335,532),(342,528)],foot=[(160,929),(178,929),(190,925.5),(205,926),(222,932),(256,940),(290,932),(307,926),(322,925.5),(334,929),(352,929)],bare=True),
        dict(n=(2,2,2),hem=[(168,536),(180,540),(200,543),(230,545.5),(256,546),(282,545.5),(312,543),(332,540),(344,536)],foot=[(150,919),(182,919),(200,918.5),(222,918.5),(256,930),(290,918.5),(312,918.5),(330,919),(362,919)],skin='ankles'),
        dict(n=(3,3,3),hem=[(166,534),(174,540),(190,549),(210,556),(230,559.5),(247,560),(252,547),(254,538),(257,547),(262,559.5),(282,560),(302,556),(322,549),(337,540),(346,534)],foot=[(160,931),(178,931),(190,927.5),(207,928),(222,932),(256,940),(290,932),(305,928),(322,927.5),(334,931),(352,931)])])
    sets('m4.jpg',[None,
        dict(n=(4,4,7),hem=[(172,530),(175,534),(190,539),(215,543),(240,545),(256,545.5),(280,544.5),(300,542),(320,538.5),(334,535),(340,530)],foot=[(160,925),(183,924),(188,919),(200,918),(207,920),(212,929),(218,929),(222,920),(228,918),(256,940),(284,918),(290,921),(294,929),(301,929),(305,920),(312,918),(324,919),(329,924),(352,925)],skin='legs',bare=True,shoe_up=0,shorts=[(155,686),(165,688),(175,692),(190,696),(205,698),(222,697),(236,694),(247,690),(256,700),(264,690),(275,694),(290,697),(305,698),(320,696),(335,692),(345,688),(357,686)]),
        dict(n=(5,5,1),hem=[(172,526),(176,530),(190,534),(215,537.5),(240,539),(256,539.5),(280,538.5),(300,536.5),(320,533),(335,529.5),(340,526)],foot=[(160,913),(186,913.5),(200,914.5),(220,913),(256,920),(291,913),(312,914.5),(325,913.5),(352,913)],skin='legs',leg=1,bare=True,shoe_up=0,shorts=[(155,688),(167,690),(175,694),(185,698),(200,700),(215,700.5),(230,698.5),(238,697),(246,692),(256,700),(265,692),(273,697),(285,699.5),(300,701),(315,700.5),(328,697.5),(340,691),(357,688)])])
    thobes(); bisht(); farwa()
    json.dump(items,open('men.json','w')); print([(i['k'],i['n'],i['c'],'m' in i) for i in items])
