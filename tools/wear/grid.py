"""grid.py SHEET SEX FIGURE x0 y0 x1 y1 ZOOM: a part of a figure, near, with the measures of the body"""
import sys, numpy as np; from PIL import Image, ImageDraw; from dress import *
def fig(p,s,i,k=1,cache={}):
    if (p,s,i,k) in cache: return cache[p,s,i,k]
    a=load(p); C,al=key(a); f=split(al); m,st=f[i]; x0=max(0,st[0]-12); x1=min(a.shape[1],st[0]+st[2]+12); q=al*cv2.dilate(m.astype(np.uint8),np.ones((5,5),np.uint8)); v,M=find(C[:,x0:x1],q[:,x0:x1],s,a.shape[0]/1024); r=upright(C[:,x0:x1],q[:,x0:x1],M,k); cache[p,s,i,k]=r; return r
if __name__=='__main__':
    p,s=sys.argv[1:3]; i,x0,y0,x1,y1,z=map(int,sys.argv[3:9]); B,A=fig(p,s,i,2); B=B*A[...,None]+np.array([150,160,190])*(1-A[...,None]); im=Image.fromarray(B.clip(0,255).astype(np.uint8)).crop((x0*2,y0*2,x1*2,y1*2)).resize(((x1-x0)*z,(y1-y0)*z),Image.LANCZOS); d=ImageDraw.Draw(im)
    st=10 if z>=5 else 20
    for x in range((x0//st+1)*st,x1,st): d.line(((x-x0)*z,0,(x-x0)*z,im.size[1]),fill=(255,0,255) if x%50==0 else (255,170,255)); d.text(((x-x0)*z+2,0),str(x),fill=(0,0,0))
    for y in range((y0//st+1)*st,y1,st): d.line((0,(y-y0)*z,im.size[0],(y-y0)*z),fill=(0,90,255) if y%50==0 else (150,190,255)); d.text((0,(y-y0)*z+1),str(y),fill=(0,0,0))
    im.save(sys.argv[9] if len(sys.argv)>9 else 'h.jpg',quality=92); print(im.size)
