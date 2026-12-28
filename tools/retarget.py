"""Retargets CMU motion capture to the game skeleton. Clip space faces +Z, Y up; +X is the character's left."""
import numpy as np, json, base64, os
from scipy.spatial.transform import Rotation as R, Slerp
from scipy.ndimage import gaussian_filter1d as gf, minimum_filter1d
from bvh import load
S3=os.environ.get('SRC3D','/home/user/workspace/src3d');HERE=os.path.dirname(os.path.abspath(__file__))
C=json.load(open(f'{HERE}/../public/data/bhima.json'));BN=[b[0] for b in C['bones']];PAR=[b[1] for b in C['bones']];HD=np.array([b[2:] for b in C['bones']]);TL=np.array(C['tails'])
ix=BN.index;norm=lambda a:a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
MAP=dict(pelvis='Hips',spine_01='LowerBack',spine_02='Spine',spine_03='Spine1',neck_01='Neck1',head='Head')
for a,A in(('l','Left'),('r','Right')): MAP.update({f'clavicle_{a}':A+'Shoulder',f'upperarm_{a}':A+'Arm',f'lowerarm_{a}':A+'ForeArm',f'hand_{a}':A+'Hand',f'thigh_{a}':A+'UpLeg',f'calf_{a}':A+'Leg',f'foot_{a}':A+'Foot',f'ball_{a}':A+'ToeBase'})
EXP=[b for b in BN if b in MAP]+['weapon']
across=np.array(C['grip']['across'])
def minrot(a,b):
    a=norm(a);b=norm(b);v=np.cross(a,b);c=a@b
    return R.from_rotvec(v/max(np.linalg.norm(v),1e-9)*np.arctan2(np.linalg.norm(v),c)).as_matrix()
cache={}
def src(n):
    if n not in cache: cache[n]=load(f'{S3}/bvh/{n}.bvh')
    return cache[n]
# name: (file, t0, t1, hit times, facing spec, options)
#  facing: ('feet',t) line from trail to lead foot; ('hands',t) hips to hands; ('hips',t); plus yaw offset degrees
CL={
 'idle':('02_07',17.75,18.7,None,('feet',18.2,0),dict(two=1,loop=1,wfix=(-.10,.86,.42))),
 'idleD':('02_08',.72,1.12,None,('feet',2.0,0),dict(loop=1,wfix=(-.35,.8,-.25),wk=.8)),
 'walk':('137_42',2.0,4.6,None,('path',0,0),dict(loop=2,wfix=(-.1,.75,.6),wk=.9)),
 'light1':('02_08',1.35,2.7,2.0,('feet',2.0,0),{}),
 'light2':('02_07',2.75,4.2,3.6,('feet',3.5,0),dict(two=1,flip=1)),
 'light3':('02_08',3.75,5.15,4.5,('feet',4.6,0),{}),
 'back1':('02_09',3.75,4.95,4.30,('hands',4.30,0),{}),
 'heavy':('79_01',.42,1.55,1.13,('hands',1.2,0),dict(two=1)),
 'side':('124_07',2.45,3.75,3.05,('swing',2.98,0),dict(two=1,lead=1)),
 'launch':('64_01',2.2,3.35,2.78,('swing',2.78,0),dict(two=1)),
 'rush':('02_08',6.2,7.75,6.95,('feet',7.1,0),{}),
 'low':('02_08',8.95,10.3,9.65,('feet',9.73,0),{}),
 'thigh':('02_07',15.0,16.7,15.72,('feet',15.7,0),dict(two=1,flip=1)),
 'chop':('02_07',6.95,8.3,7.6,('feet',7.4,0),dict(two=1,flip=1)),
 'block':('02_07',10.45,10.75,None,('feet',10.5,0),dict(two=1,loop=1,flip=1,wfix=(-.35,.9,-.05),wk=.9)),
 'parry':('02_07',10.0,11.1,10.55,('feet',10.5,0),dict(two=1,flip=1)),
 'crouch':('02_07',17.75,18.7,None,('feet',18.2,0),dict(two=1,loop=1,wfix=(-.10,.7,.65),drop=.34,lean=.30)),
 'jump':('16_03',1.1,2.5,None,('hips',1.0,0),dict(air=1,wfix=(-.3,.9,-.1),wk=.7)),
 'kick':('135_04',2.4,3.6,3.03,('path',2.4,0),dict(wfix=(-.5,.7,-.3),wk=.7)),
 'stagger':('139_19',.35,1.5,None,('path',0,0),dict(rev=1)),
 'fall':('90_18',.50,1.75,None,('hips',.4,0),{}),
 'getup':('140_08',2.3,5.5,None,('endhips',5.5,0),{}),
 'propped':('140_08',1.75,2.75,None,('endhips',5.5,0),dict(loop=1)),
 'victory':('79_94',3.4,4.62,None,('hips',1.0,0),{}),
 'stand':('137_41',1.0,5.0,None,('hips',1.0,0),dict(loop=1,wfix=(-.3,-.9,.42))),
 'stumble':('22_12',.2,1.35,None,('path',0,0),{}),
 'hunch':('139_19',.9,2.4,None,('path',0,0),dict(loop=1)),
}
def yaw(v): return np.arctan2(v[0],v[2])
def build(name,spec):
    f,t0,t1,hit,face,o=spec;b=src(f);dt=b['dt'];N=b['names'];g=lambda n:N.index(n);P=b['WP'];W=b['WR'];fr=lambda t:min(b['F']-1,max(24,int(round(t/dt))))
    kind,ft,off=face;F=fr(ft);up=np.array([0,1.,0])
    hipf=lambda F:np.cross(P[F,g('LeftUpLeg')]-P[F,g('RightUpLeg')],up)
    if kind=='feet': 
        a=P[F,g('LeftFoot')]-P[F,g('RightFoot')];h=hipf(F);d=a if a@h>-1e9 and a@(P[F,g('LeftHand')]+P[F,g('RightHand')]-2*P[F,0])>0 else -a
    elif kind=='hands': d=(P[F,g('LeftHand')]+P[F,g('RightHand')])/2*0+P[F,g('RightHand')]-P[F,0]
    elif kind=='hips': d=hipf(F)
    elif kind=='endhips': d=hipf(F)
    elif kind=='path': d=P[fr(t1),0]-P[fr(t0),0]
    elif kind=='swing': d=(P[F,g('LeftHand')]+P[F,g('RightHand')])/2-(P[F,0])
    Y=R.from_euler('y',-yaw(d)+np.radians(off)).as_matrix()
    ts=np.arange(t0,t1+1e-6,1/30);idx=(ts/dt);i0=np.clip(np.floor(idx).astype(int),24,b['F']-2)
    if o.get('rev'): i0=i0[::-1]
    n=len(i0);k=(HD[ix('thigh_l')][1]-HD[ix('foot_l')][1])/np.linalg.norm(b['RP'][g('LeftUpLeg')]-b['RP'][g('LeftLeg')])
    k=(np.linalg.norm(HD[ix('thigh_l')]-HD[ix('calf_l')])+np.linalg.norm(HD[ix('calf_l')]-HD[ix('foot_l')]))/(np.linalg.norm(b['RP'][g('LeftUpLeg')]-b['RP'][g('LeftLeg')])+np.linalg.norm(b['RP'][g('LeftLeg')]-b['RP'][g('LeftFoot')]))
    WR=np.tile(np.eye(3),(n,len(BN),1,1))
    for j,bn in enumerate(BN):
        if bn in MAP:
            s=g(MAP[bn]);D=Y@W[i0,s];A=np.eye(3)
            if any(x in bn for x in('clavicle','upperarm','lowerarm','thigh','calf','hand')):
                ch=N[[q for q in range(len(N)) if b['par'][q]==s][0]] if not bn.startswith('hand') else None
                ds=b['RP'][g(ch)]-b['RP'][s] if ch else (b['RP'][g(N[s].replace('Hand','ForeArm'))]*-1+b['RP'][s])
                if bn.startswith('hand'):
                    kn=np.mean([HD[ix(f'{q}_01{bn[-2:]}')] for q in('index','middle','ring','pinky')],0);dtg=kn-HD[j]
                else: dtg=TL[j]-HD[j]
                A=minrot(dtg,ds)
            WR[:,j]=D@A
        elif PAR[j]>=0: WR[:,j]=WR[:,PAR[j]]
    # positions
    hp=(P[i0,0])@Y.T*k;ro=np.zeros((n,3));
    def fk(WR,hp):
        WP=np.zeros((n,len(BN),3))
        for j in range(len(BN)):
            WP[:,j]=hp if PAR[j]<0 else WP[:,PAR[j]]+np.einsum('fij,j->fi',WR[:,PAR[j]],HD[j]-HD[PAR[j]])
        return WP
    WP=fk(WR,hp)
    # floor: lowest ankle/ball/hip rests on ground
    fl=np.min([WP[:,ix('foot_l')][:,1]-HD[ix('foot_l')][1],WP[:,ix('foot_r')][:,1]-HD[ix('foot_r')][1],WP[:,ix('ball_l')][:,1]-HD[ix('ball_l')][1],WP[:,ix('ball_r')][:,1]-HD[ix('ball_r')][1]]+[WP[:,ix(q)][:,1]-h for q,h in(('pelvis',.115),('spine_03',.13),('head',.10),('hand_l',.03),('hand_r',.03),('calf_l',.055),('calf_r',.055),('lowerarm_l',.04),('lowerarm_r',.04))],axis=0)
    hp[:,1]-=gf(fl,1.2) if not o.get('air') else fl
    # root travel
    z=hp[:,2]-hp[0,2];x=hp[:,0]-hp[0,0]
    if o.get('loop')==2: zz=np.linspace(0,z[-1],n)
    else: zz=gf(z,2,mode='nearest')
    root=zz-zz[0];hp[:,2]-=root+hp[0,2];hp[:,0]-=np.linspace(0,x[-1],n)*.7+hp[0,0]
    # stance offset so root sits between the feet at the first frame
    WP=fk(WR,hp)
    if o.get('drop'):
        L=R.from_rotvec([o['lean'],0,0]).as_matrix()
        for j,bn in enumerate(BN):
            if j and not any(x in bn for x in('thigh','calf','foot','ball')): WR[:,j]=np.einsum('ij,fjk->fik',R.from_rotvec([o['lean']*(.5 if bn=='head' else 1)*(0 if bn=='head' else 1),0,0]).as_matrix(),WR[:,j])
        A0=[WP[:,ix(f'foot_{a}')].copy() for a in 'lr'];hp[:,1]-=o['drop'];hp[:,2]-=.10;WP=fk(WR,hp)
        for a,T in zip('lr',A0):
            th,ca,fo=(ix(f'{q}_{a}') for q in('thigh','calf','foot'));l1=np.linalg.norm(HD[ca]-HD[th]);l2=np.linalg.norm(HD[fo]-HD[ca])
            for t in range(n):
                d=T[t]-WP[t,th];dl=min(np.linalg.norm(d),l1+l2-.005);d=norm(d);aa=(l1*l1-l2*l2+dl*dl)/(2*dl);h_=np.sqrt(max(0,l1*l1-aa*aa))
                po=WR[t,th]@np.array([.12 if a=='l' else -.12,0,1.])+np.array([.25*(1 if a=='l' else -1),0,.2]);po=norm(po-d*(po@d));K=WP[t,th]+d*aa+po*h_;E_=WP[t,th]+d*dl
                WR[t,th]=minrot(WP[t,ca]-WP[t,th],K-WP[t,th])@WR[t,th];WR[t,ca]=minrot(WR[t,ca]@(HD[fo]-HD[ca]),E_-K)@WR[t,ca]
        WP=fk(WR,hp);hr,hl=ix('hand_r'),ix('hand_l')
    # weapon orientation
    hr,hl=ix('hand_r'),ix('hand_l');wj=ix('weapon');pr=WP[:,wj];mir=HD[wj]*[-1,1,1]
    pl=WP[:,hl]+np.einsum('fij,j->fi',WR[:,hl],mir-HD[hl])
    if o.get('two'):
        ax=(pr-pl)*(-1 if o.get('flip') else 1);d=np.linalg.norm(ax,axis=1);nat=np.einsum('fij,j->fi',WR[:,hr],across);w=np.clip((d-.03)/.12,0,1)[:,None]*.85
        ax=norm(ax)*w+nat*(1-w)
        if o.get('lead'):
            h=(hit-t0)*30;u=np.arange(n);k_=np.exp(-((u-h)/3.2)**2)[:,None];out_=(pr+pl)/2-WP[:,ix('spine_03')];out_[:,1]*=.25;ax=norm(ax)*(1-k_)+norm(out_)*k_*1.6
        ax=norm(gf(ax,1.3,axis=0))
        q=np.array([minrot(WR[t,hr]@across,ax[t])@WR[t,hr] for t in range(n)])
    else:
        rv=norm(np.cross(across,np.array(C['grip']['finger'])));tl=np.full(n,o.get('tilt',.4))
        if hit is not None:
            h=(hit-t0)*30;u=np.arange(n);sm=lambda a,b:np.clip((u-a)/(b-a),0,1)**2*(3-2*np.clip((u-a)/(b-a),0,1));tl=.15+1.05*sm(h-7,h+2)-.75*sm(h+5,h+14)
        q=np.array([WR[t,hr]@R.from_rotvec(rv*tl[t]).as_matrix() for t in range(n)])
    if o.get('wfix') is not None:
        a=norm(np.array(o['wfix'],float));k_=o.get('wk',1.)
        for t in range(n):
            a2=norm(a*k_+(q[t]@across)*(1-k_));q[t]=minrot(q[t]@across,a2)@q[t]
    tipz=WP[:,wj]+np.einsum('fij,j->fi',q,across)*.86
    if hit is not None:
        h=int(round((hit-t0)*30));sp=np.linalg.norm(np.gradient(tipz,axis=0),axis=1)*30;lo=max(1,h-5);hi=min(n-2,h+7);sc=[(tipz[t,2]-WP[t,0,2])+.012*sp[t] for t in range(lo,hi)]
        hh=lo+int(np.argmax(sc)) if name!='kick' else h;hit=t0+hh/30;print(f'   {name}: reach {tipz[hh,2]-WP[hh,0,2]:.2f} side {tipz[hh,0]-WP[hh,0,0]:.2f} y {tipz[hh,1]:.2f} speed {sp[hh]:.1f}')
    WR[:,wj]=q
    Q=np.zeros((n,len(EXP),4))
    for e,bn in enumerate(EXP):
        j=ix(bn);L=WR[:,j] if PAR[j]<0 else np.swapaxes(WR[:,PAR[j]],1,2)@WR[:,j];qq=R.from_matrix(L).as_quat()
        for t in range(1,n):
            if qq[t]@qq[t-1]<0: qq[t]*=-1
        qq=gf(qq,.6,axis=0);Q[:,e]=norm(qq)
    if o.get('loop')==2:   # find best cycle
        best=None
        for a in range(0,n-24):
            for c in range(a+22,min(n,a+48)):
                e=(1-np.abs((Q[a]*Q[c]).sum(-1))).sum()+(1-np.abs((Q[min(a+1,n-1)]*Q[min(c+1,n-1)]).sum(-1))).sum()
                if best is None or e<best[0]: best=(e,a,c)
        e,a,c=best;Q=Q[a:c+1];hp=hp[a:c+1];root=root[a:c+1]-root[a];m=len(Q);w=np.linspace(0,1,m)[:,None,None]
        s=np.sign((Q[0]*Q[-1]).sum(-1,keepdims=True));dq=Q[0]*s-Q[-1];Q=norm(Q+dq*w);hp=hp+(hp[0]-hp[-1])*w[:,:,0];n=m
    hf=None if hit is None else float((hit-t0)*30)
    q16=np.round(Q*32767).astype('<i2');
    print(f'{name:9s} n={n:3d} travel={root[-1]:.2f} pelvisY {hp[:,1].min():.2f}-{hp[:,1].max():.2f} hit={hf}')
    return dict(n=n,hit=hf,two=int(o.get('two',0)),back=-.16 if o.get('flip') else .15,loop=int(o.get('loop',0)),root=np.round(root,4).tolist(),hip=np.round(hp/HD[0][1],4).ravel().tolist(),q=base64.b64encode(q16.tobytes()).decode())
if __name__=='__main__':
    out=dict(bones=EXP,fps=30,clips={k:build(k,v) for k,v in CL.items()});p=f'{HERE}/../public/data/anim.json';json.dump(out,open(p,'w'));print(os.path.getsize(p)/1e3,'KB')
