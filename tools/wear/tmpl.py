"""the template for the picture maker: three of him, three of her, with our own heads"""
import json, numpy as np, cv2
from PIL import Image
from scipy import ndimage as nd
R='/home/claude/blinkchat/web/'; P=json.load(open(R+'src/app/looks.json')); one=lambda s,k,n:[p for p in P if p['s']==s and p['k']==k and p['n']==n][0]
def piece(s,k,n):
    p=one(s,k,n); a=Image.open(f'{R}static/look/10/{s}-{k}-{n}.webp').convert('RGBA'); o=Image.new('RGBA',(1200,1204)); o.paste(a,(p['x'],p['y'])); return o
def head(s,L):
    b=np.array(piece(s,'base',1)).astype(np.float32); y=np.arange(1204)[:,None]; sk=(b[...,0]-b[...,2]>22)&(b[...,3]>120); m=((y<(955 if s=='m' else 985))&(b[...,3]>40))|(sk&(y<(1100 if s=='m' else 1075))); x=np.abs(np.arange(1200)-600)[None,:]; m&=(y<(975 if s=='m' else 990))|(x<(172 if s=='m' else 112)); l,_=nd.label(m); m=nd.binary_fill_holes(l==l[600,600]); m=nd.binary_opening(m,iterations=4); a=cv2.GaussianBlur(m.astype(np.float32),(0,0),2.2); fade=np.clip(((1096 if s=='m' else 1072)-y)/40,0,1); b[...,3]=np.minimum(b[...,3],a*255)*fade; o=Image.fromarray(b.clip(0,255).astype(np.uint8),'RGBA')
    out=Image.new('RGBA',(1200,1204))
    for k,n in L['back']: out.alpha_composite(piece(s,k,n))
    out.alpha_composite(o)
    for k,n in L['front']: out.alpha_composite(piece(s,k,n))
    return out
HEAD={'m':(.212,14,dict(back=[],front=[('brow',9),('hair',2)])),'f':(.235,7,dict(back=[('back',6)],front=[('brow',21),('hair',6)]))}
def figure(s,k=1):
    a=Image.frombytes('RGBA',(512,1024),open(s+'.raw','rb').read()); sc,y0,L=HEAD[s]; h=head(s,L); w=round(1200*sc); h=h.resize((w,round(1204*sc)),Image.LANCZOS); o=Image.new('RGBA',(512,1024)); o.alpha_composite(a); o.alpha_composite(h,(256-w//2,y0)); return o
if __name__=='__main__':
    for s,n in (('m','men'),('f','women')):
        f=figure(s); f.save(f'fig-{s}.png'); o=Image.new('RGB',(1536,1024),(0,255,0))
        for i in range(3): o.paste(f,(i*512,0),f)
        o.save(f'blink-template-{n}.png')
    o=Image.new('RGB',(1536,2048)); o.paste(Image.open('blink-template-men.png'),(0,0)); o.paste(Image.open('blink-template-women.png'),(0,1024)); o.save('h.jpg',quality=92)
