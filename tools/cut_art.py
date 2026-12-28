"""Cuts the drawn sheets into sprites. usage: cut.py -> art2d/cut/<name>.png + meta"""
import numpy as np, json, os, cv2
from PIL import Image
from scipy import ndimage as nd
os.makedirs('cut',exist_ok=True)
def key(im,bg):
    a=np.asarray(im.convert('RGB')).astype(np.float32); b=np.median(a[np.linalg.norm(a-np.array(bg),axis=2)<110],axis=0)
    # how far the pixel is along the line from ink/colour to background, in the keyed channels
    d=np.linalg.norm(a-b,axis=2); al=np.clip((d-38)/95,0,1)
    # un-mix background from the edge pixels
    c=np.where(al[...,None]>0.02,(a-b*(1-al[...,None]))/np.maximum(al[...,None],0.02),0).clip(0,255)
    return c,al,b
def despill(c,al,kind):
    near=nd.binary_dilation(al<0.98,iterations=3)
    r,g,bl=c[...,0],c[...,1],c[...,2]
    if kind=='cyan':
        m=np.minimum(g,bl); s=np.clip(m-r,0,None)*near; c[...,1]-=s*0.85; c[...,2]-=s
    elif kind=='green':
        s=np.clip(g-np.maximum(r,bl),0,None)*near; c[...,1]-=s
    else:
        m=np.minimum(r,bl); s=np.clip(m-g,0,None)*near; c[...,0]-=s; c[...,2]-=s
    return c
def split(al,n=4):
    H,W=al.shape; lab,k=nd.label(nd.binary_dilation(al>0.35,iterations=2)); idx=np.arange(1,k+1); area=nd.sum(al>0.35,lab,idx); big=np.argsort(-area)[:n]
    cen=nd.center_of_mass(al>0.35,lab,idx); q=lambda c:(c[0]>H/2)*2+(c[1]>W/2)*1
    own={}
    for b in big: own.setdefault(q(cen[b]),[]).append(b+1)
    if len(own)<n: print('   merged', [ (int(area[b]),q(cen[b])) for b in big])
    mask=np.full((H,W),-1)
    for b in range(k):
        # stray parts join the nearest main figure if close
        if area[b]<60: continue
        mask[lab==b+1]=q(cen[b])
    return mask,own
if __name__=='__main__':
    meta={}
    names=[(f'{c}_s{i}','cyan',(0,240,255)) for c in('bhima','dury') for i in range(1,10)]+[('dury_x','cyan',(0,240,255)),('bhima_w','cyan',(0,240,255)),('dury_w','cyan',(0,240,255)),('crowd1','green',(30,220,90)),('crowd2','green',(0,230,0))]
    for n,kind,bg in names:
        c,al,b=key(Image.open(n+'.jpg'),bg); c=despill(c,al,kind); mask,own=split(al); print(n,b.round(),{k:len(v) for k,v in own.items()})
        for q in range(4):
            m=mask==q; a=al*m; ys,xs=np.where(a>0.3); 
            if len(ys)==0: print('  none',q); continue
            y0,y1,x0,x1=max(0,ys.min()-3),ys.max()+4,max(0,xs.min()-3),xs.max()+4
            Image.fromarray(np.dstack([c,a*255]).astype(np.uint8)[y0:y1,x0:x1],'RGBA').save(f'cut/{n}_{q}.png'); meta[f'{n}_{q}']=[int(x1-x0),int(y1-y0),int(x0),int(y0)]
    json.dump(meta,open('cut/meta.json','w')); print(meta)
