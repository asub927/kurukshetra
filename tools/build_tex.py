"""Textures: recoloured skin with painted markings, hair cards, ornament normals, sky environment."""
import numpy as np, cv2, os, json, base64, mh, build_char as B
from scipy.ndimage import gaussian_filter as G
OUT=os.path.join(os.path.dirname(__file__),'../public/tex');os.makedirs(OUT,exist_ok=True);S3=mh.SRC;GEN='/home/user/workspace/gen'
def rd(p): return cv2.imread(p,cv2.IMREAD_UNCHANGED).astype(np.float32)/255
def wr(n,a,q=88): cv2.imwrite(f'{OUT}/{n}',np.clip(a*255,0,255).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,q] if n.endswith('jpg') else [cv2.IMWRITE_PNG_COMPRESSION,9])
def hexc(h): return np.array([int(h[i:i+2],16)/255 for i in(5,3,1)],np.float32)
def nrm(h,s):
    gx=cv2.Sobel(h,cv2.CV_32F,1,0,ksize=3)/8;gy=cv2.Sobel(h,cv2.CV_32F,0,1,ksize=3)/8
    n=np.stack([-gx*s,gy*s,np.ones_like(h)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True);return (n*.5+.5)[...,::-1]
def posmap(c,sz=1024):
    """3D position and normal rasterised into UV space"""
    M=np.zeros((sz,sz,3),np.float32);U=mh.BASE_VT*[sz,-sz]+[0,sz]
    for vi,ti in c.bf:
        for t in((0,1,2),(0,2,3)):
            a,b,d=(U[ti[k]] for k in t);x0,y0=np.floor(np.minimum(np.minimum(a,b),d)).astype(int)-1;x1,y1=np.ceil(np.maximum(np.maximum(a,b),d)).astype(int)+1
            x0,y0=max(x0,0),max(y0,0);x1,y1=min(x1,sz-1),min(y1,sz-1);X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5);D=(b[1]-d[1])*(a[0]-d[0])+(d[0]-b[0])*(a[1]-d[1])
            if abs(D)<1e-9: continue
            l=((b[1]-d[1])*(X-d[0])+(d[0]-b[0])*(Y-d[1]))/D;m=((d[1]-a[1])*(X-d[0])+(a[0]-d[0])*(Y-d[1]))/D;k=1-l-m;ok=(l>-.08)&(m>-.08)&(k>-.08)
            P=l[...,None]*c.v[vi[t[0]]]+m[...,None]*c.v[vi[t[1]]]+k[...,None]*c.v[vi[t[2]]];M[y0:y1+1,x0:x1+1][ok]=P[ok]
    return cv2.resize(M,(2048,2048),interpolation=cv2.INTER_LINEAR)
SK=dict(bhima=('middleage_caucasian_male/middleage_lightskinned_male_diffuse.png','#83563a',1.2),duryodhana=('young_caucasian_male2/young_lightskinned_male_diffuse2.png','#7c5236',1.12))
rng=np.random.default_rng(3)
def skin(name):
    f,tint,con=SK[name];a=rd(f'{S3}/mh/skins/{f}')[...,:3];c=B.Char(name);P=posmap(c);nose,lip,eye,chin=c.face()
    mean=np.median(a[P[...,1]>.3],axis=0);lum=a.mean(-1);hi=lum-G(lum,5);rat=a/mean;rat=np.clip(rat,.02,1.5)**con
    out=rat*hexc(tint);noise=G(rng.normal(size=(2048,2048)).astype(np.float32),1.5);noise/=noise.std()
    big=cv2.resize(G(rng.normal(size=(128,128)).astype(np.float32),2.5),(2048,2048),interpolation=cv2.INTER_CUBIC);big/=big.std();out*=(1+big*.035)[...,None]
    x,y,z=P[...,0],P[...,1],P[...,2];H=c.H('head');ss=lambda e0,e1,v:(lambda t:t*t*(3-2*t))(np.clip((v-e0)/(e1-e0),0,1))
    # flush: knuckles, elbows, knees slightly darker; sun-darkened shoulders
    # beard shadow
    yl=lip[1]+.006+np.clip((np.abs(x)-.028)/.04,0,1)**1.3*.045;bs=ss(yl+.004,yl-.004,y)*ss(chin-.03,chin-.002,y)*ss(H[2]+.0,H[2]+.03,z)
    lp=np.exp(-(((x/.030)**2+((y-lip[1])/.0105)**2)**2));bs*=1-lp;mu=np.exp(-((y-lip[1]-.013)/.005)**4)*ss(.036,.028,np.abs(x))*(z>H[2]+.06)
    st=(.5+.5*np.clip(noise,-1,1));sh=np.clip(bs*(.8+.15*st)+mu*.7,0,1)*(.95 if name=='bhima' else .72);out=out*(1-sh[...,None]*.86)+hexc('#0f0a08')*sh[...,None]*.6
    # scalp under hair
    hl=ss(eye[1]+.060,eye[1]+.075,y+np.clip(-(z-H[2]-.06),0,.1)*.95-np.clip(np.abs(x)-.05,0,.03)*.3)*(y>eye[1]-.05);nape=ss(H[2]-.02,H[2]-.05,z)*ss(H[1]-.02,H[1]+.01,y);sc=np.maximum(hl,nape)[...,None];out=out*(1-sc*.93)+hexc('#0b0807')*sc*.8
    # lips warmth
    out*=1-lp[...,None]*(z>H[2]+.06)[...,None]*np.array([.42,.45,.22])*.8
    # eye socket kohl
    for s in(1,-1): k=np.exp(-((np.hypot((x-s*eye[0])/1.5,y-eye[1])/.0125)**4))*(z>H[2]+.04);out*=1-k[...,None]*.42
    fx=(z>H[2]+.06)
    if name=='bhima':
        # vermilion tilak, saffron ash strokes on brow, chest hair, scars
        t=np.exp(-(np.abs(x)/(.0045+.002*np.clip((y-eye[1]-.012)/.04,0,1)))**6)*ss(eye[1]+.006,eye[1]+.012,y)*ss(eye[1]+.05,eye[1]+.044,y)*fx;out=out*(1-t[...,None]*.92)+hexc('#a3140c')*t[...,None]*.92
        ch=np.exp(-((x/.13)**2+((y-c.H('spine_03')[1]-.17)/.10)**2)**1.3)*(z>.03);hair=np.clip(noise*1.2-.1,0,1)*ch*.42;out*=1-hair[...,None]
        be=np.exp(-(x/.018)**2)*ss(c.H('pelvis')[1]+.02,c.H('pelvis')[1]+.06,y)*ss(c.H('spine_03')[1]+.1,c.H('spine_03')[1],y)*(z>.03);out*=1-(np.clip(noise+.2,0,1)*be*.4)[...,None]
    else:
        # sandal paste tripundra and red bindu
        for q in range(3): t=np.exp(-(np.abs(y-(eye[1]+.026+q*.0065)-.8*x*x*3)/.0019)**4)*ss(.032,.026,np.abs(x))*fx;out=out*(1-t[...,None]*.7)+hexc('#d9b06a')*t[...,None]*.7
        t=np.exp(-(np.hypot(x,y-eye[1]-.0325)/.0062)**6)*fx;out=out*(1-t[...,None]*.95)+hexc('#9c0f12')*t[...,None]*.95
    # scars
    scar=np.zeros_like(x);segs=[((.05,1.42),(.12,1.33)),((-.10,1.38),(-.04,1.30)),((.02,1.2),(.09,1.24))] if name=='bhima' else [((-.05,1.2),(-.11,1.13))]
    for (x0,y0),(x1,y1) in segs:
        d=np.array([x1-x0,y1-y0]);L=np.hypot(*d);d/=L;u=(x-x0)*d[0]+(y-y0)*d[1];v=-(x-x0)*d[1]+(y-y0)*d[0]+.003*np.sin(u*90);scar+=np.exp(-(v/.0022)**2)*ss(0,.012,u)*ss(L,L-.012,u)*(z>.05)
    out=out*(1-scar[...,None]*.45)+hexc('#b57a62')*scar[...,None]*.45
    wr(f'skin_{name}.jpg',out,90)
    h=hi*3.2+noise*.05+G(rng.normal(size=lum.shape).astype(np.float32),1.1)*.16+scar*.4;wr(f'skin_{name}_n.jpg',nrm(h,2.6),88)
    if name=='duryodhana':
        g=rat.mean(-1);g=np.clip(g,0,1.4)/1.4;wr('skin_crowd.jpg',cv2.resize(np.clip(rat/1.4,0,1),(1024,1024)),86)
def hair():
    a=rd(f'{S3}/mh/hair/long01/long01_diffuse.png');l=a[...,:3].mean(-1);l=l/np.percentile(l[a[...,3]>.5],90);c=hexc('#2a1c15')*np.clip(l,.12,1.6)[...,None]
    wr('hair.png',cv2.resize(np.dstack([c,a[...,3]]),(1024,1024),interpolation=cv2.INTER_AREA))
    # beard strand cards: 8 columns of tapering strands
    W,Hh=1024,256;al=np.zeros((Hh,W),np.float32);co=np.zeros((Hh,W),np.float32)
    for k in range(8):
        for i in range(26):
            x0=k*128+64+rng.normal(0,24);x1=x0+rng.normal(0,14)+(x0-k*128-64)*-.35;le=rng.uniform(.6,1);tone=rng.uniform(.35,1);n=60;t=np.linspace(0,1,n);xs=np.clip(x0+(x1-x0)*t+np.sin(t*4+i)*4,k*128+6,k*128+122);ys=Hh-1-t*le*(Hh-4)
            for j in range(n-1):
                p=(int(xs[j]*16),int(ys[j]*16));q=(int(xs[j+1]*16),int(ys[j+1]*16));w=2 if t[j]<.55 else 1;cv2.line(al,p,q,float(1-.35*t[j]),w,cv2.LINE_AA,4);cv2.line(co,p,q,float(tone),w+1,cv2.LINE_AA,4)
    co=np.maximum(co,.3);wr('beard.png',np.dstack([hexc('#241710')*(co*1.5)[...,None],al]))
    for n in('eyebrows/eyebrow009/eyebrow009','eyebrows/eyebrow002/eyebrow002','eyelashes/eyelashes01/eyelashes01'):
        a=rd(f'{S3}/mh/{n}.png');a[...,:3]=a[...,:3]*.35;wr(n.split('/')[-1]+'.png',a)
    a=rd(f'{S3}/mh/eyes/materials/brown_eye.png')[...,:3];wr('eye.png',cv2.resize(rd(f'{S3}/mh/eyes/materials/brown_eye.png'),(512,512),interpolation=cv2.INTER_AREA))
def tile(a,ax=1,b=60):
    """blend edges so it wraps"""
    n=a.shape[ax];r=np.roll(a,n//2,ax);w=np.clip((np.abs(np.arange(n)-n/2)-0)/b,0,1);w=w.reshape([-1 if i==ax else 1 for i in range(a.ndim)]);return r*w+a*(1-w) if False else r
def orn():
    a=cv2.cvtColor(rd(f'{GEN}/goldband.png')[...,:3],cv2.COLOR_BGR2GRAY);a=cv2.resize(a,(1024,1024),interpolation=cv2.INTER_AREA)
    # crossfade the wrap seam
    b=40;w=np.linspace(0,1,b)[None];e=a[:,-b:]*(1-w)+a[:,:b][:, ::-1][:, ::-1]*w;a[:,-b:]=e
    h=a*.7+G(a,2)*.3;n=nrm(h,9.0);wr('orn_n.jpg',n,90)
    cav=np.clip((a-G(a,10))*1.6+.62+(a-.5)*.35,0,1);gem=np.zeros_like(a);th=((a>.80)).astype(np.uint8);y0,y1=int(.56*1024),int(.77*1024);r=np.zeros_like(th);r[y0:y1]=th[y0:y1];r=cv2.morphologyEx(r,cv2.MORPH_OPEN,np.ones((9,9)));N,lab,st,_=cv2.connectedComponentsWithStats(r)
    for i in range(1,N):
        if st[i,4]>350 and st[i,2]<140: gem[lab==i]=1
    gem=G(cv2.dilate(gem,np.ones((5,5))),1.2);print('gems',N,gem.mean());wr('orn_m.jpg',np.dstack([np.zeros_like(a),gem,cav]),90)
    b=cv2.cvtColor(rd(f'{GEN}/brocade.png')[...,:3],cv2.COLOR_BGR2GRAY);wr('brocade.jpg',np.dstack([b]*3),84)
    bd=cv2.resize(rd(f'{GEN}/backdrop.png')[...,:3],(2048,1152),interpolation=cv2.INTER_CUBIC);wr('backdrop.jpg',bd,88)
def env():
    h=cv2.imread(f'{S3}/ph/the_sky_is_on_fire_1k.hdr',cv2.IMREAD_UNCHANGED);h=cv2.resize(h,(512,256),interpolation=cv2.INTER_AREA)[...,::-1];print('hdr',h.max(),h.mean((0,1)))
    m=h.max(-1);e=np.ceil(np.log2(np.maximum(m,1e-9)));q=np.clip(h/(2.0**e)[...,None]*255,0,255).astype(np.uint8);o=np.dstack([q,(e+128).astype(np.uint8)]);json.dump(dict(w=512,h=256,data=base64.b64encode(o.tobytes()).decode()),open(os.path.join(OUT,'../data/env.json'),'w'))
    for s,d in(('brown_mud_03','ground'),('dirt_aerial_03','dirt')):
        for t,o in(('diff','d'),('nor_gl','n'),('rough','r')): wr(f'{d}_{o}.jpg',cv2.resize(rd(f'{S3}/ph/{s}_{t}_1k.jpg'),(1024,1024)),84)
if __name__=='__main__':
    import sys
    for f in sys.argv[1:] or ['skin','hair','orn','env']:
        if f=='skin': skin('bhima');skin('duryodhana')
        else: globals()[f]()
