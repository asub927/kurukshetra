"""Builds skinned characters from CC0 MakeHuman data plus procedurally made garments and regalia.
Output: public/data/<name>.json with base64 quantised geometry."""
import numpy as np, json, base64, sys, os
from scipy.spatial import cKDTree
import mh
OUT=os.path.join(os.path.dirname(__file__),'../public/data');os.makedirs(OUT,exist_ok=True)
MA='macrodetails/';UN=MA+'universal-male-young-'
def body_spec(kind):
    s={MA+'caucasian-male-young':.62,MA+'african-male-young':.16,MA+'asian-male-young':.22}
    def mw(avgw,maxw,h,ideal,mus=1.0):
        for w,n in((avgw,'averageweight'),(maxw,'maxweight')):
            for m,mn in((mus,'maxmuscle'),(1-mus,'averagemuscle')):
                k=w*m
                if k<=0: continue
                s[UN+f'{mn}-{n}']=k
                s[MA+f'height/male-young-{mn}-{n}-maxheight']=k*h
                s[MA+f'proportions/male-young-{mn}-{n}-idealproportions']=k*ideal
    if kind=='bhima':
        mw(.62,.38,.55,.55)
        s.update({'torso/torso-scale-horiz-incr':.45,'torso/torso-muscle-pectoral-incr':.5,'torso/torso-muscle-dorsi-incr':.6,
          'torso/torso-vshape-incr':.35,'neck/neck-scale-horiz-incr':.55,'neck/neck-scale-depth-incr':.4,'head/head-square':.45,'head/head-fat-incr':.15,
          'chin/chin-width-incr':.55,'chin/chin-prominent-incr':.4,'chin/chin-bones-incr':.5,'nose/nose-scale-horiz-incr':.35,'nose/nose-hump-incr':.35,'nose/nose-width3-incr':.3,
          'forehead/forehead-nubian-decr':.2,'eyes/l-eye-height2-decr':.3,'eyes/r-eye-height2-decr':.3,'mouth/mouth-angles-down':.3,'head/head-age-incr':.35})
        for a in 'lr': s.update({f'arms/{a}-upperarm-muscle-incr':.6,f'arms/{a}-lowerarm-muscle-incr':.6,f'arms/{a}-upperarm-shoulder-muscle-incr':.7,f'eyes/{a}-eye-trans-in':.1,f'cheek/{a}-cheek-bones-incr':.3})
    elif kind=='duryodhana':
        mw(.85,.15,.42,.9)
        s.update({'torso/torso-vshape-incr':.6,'torso/torso-muscle-pectoral-incr':.45,'torso/torso-muscle-dorsi-incr':.5,'stomach/stomach-tone-incr':.8,
          'neck/neck-scale-horiz-incr':.3,'head/head-rectangular':.45,'chin/chin-prominent-incr':.5,'chin/chin-height-incr':.25,'chin/chin-triangle':.15,
          'nose/nose-curve-convex':.5,'nose/nose-hump-incr':.4,'nose/nose-scale-vert-incr':.3,'nose/nose-width2-decr':.3,'nose/nose-point-down':.35,
          'mouth/mouth-angles-down':.4,'head/head-age-incr':.25})
        for a in 'lr': s.update({f'arms/{a}-upperarm-muscle-incr':.35,f'arms/{a}-upperarm-shoulder-muscle-incr':.6,f'cheek/{a}-cheek-bones-incr':.7,f'cheek/{a}-cheek-volume-decr':.3,f'eyes/{a}-eye-corner2-up':.3})
    else: # onlookers
        g=dict(krishna=(.9,.1,.2,1,.65),arjuna=(.95,.05,.3,1,.85),yudhishthira=(.9,.1,.3,.8,.5),balarama=(.8,.2,.5,.9,.95))[kind]
        mw(*g[:4],mus=g[4]); s['head/head-oval']=.4
        if kind=='krishna': s.update({'head/head-oval':.7,'mouth/mouth-angles-up':.4,'cheek/l-cheek-volume-incr':.3,'cheek/r-cheek-volume-incr':.3})
        if kind=='yudhishthira': s['head/head-age-incr']=.5
        s['nose/nose-hump-incr']=.25
    return s
CFG={
 'bhima':dict(h=1.99,hem=.40,skin='middleage_caucasian_male'),
 'duryodhana':dict(h=1.92,hem=.22,skin='young_caucasian_male2'),
 'krishna':dict(h=1.78,hem=.12),'arjuna':dict(h=1.86,hem=.16),'yudhishthira':dict(h=1.84,hem=.10),'balarama':dict(h=1.93,hem=.14)}
def norm(a): return a/np.maximum(np.linalg.norm(a,axis=-1,keepdims=True),1e-9)
class Char:
    def __init__(s,name):
        s.name=name;c=CFG[name];v=mh.morph(body_spec(name));s.raw=v
        body=np.arange(13380);y0=v[mh.CUBES['joint-ground']].mean(0)[1];k=c['h']/(v[body][:,1].max()-y0)
        s.k=k;s.off=np.array([0,-y0,0]);s.v=(v+s.off)*k
        s.bones=list(mh.BONES);s.par=list(mh.PAR);s.head=np.array([(mh.joint(v,b)+s.off)*k for b in s.bones]);s.tail=np.array([(mh.joint(v,b,'tail')+s.off)*k for b in s.bones])
        s.W=mh.W0.copy();s.parts=[]
        s.bf=[(vi,ti) for g,vi,ti in mh.BASE_F if g=='body']
        s.tri=np.array([t for vi,_ in s.bf for t in ([vi[0],vi[1],vi[2]],[vi[0],vi[2],vi[3]])])
        s.tree=cKDTree(s.v[body]);s.bn=s.vnorm(s.v,s.tri)
        # weapon bone at right palm; hair chain
        kn=[s.H(f'{f}_01_r') for f in('index','middle','ring','pinky')];palm=np.mean(kn,0)*.62+s.H('hand_r')*.38
        across=norm(kn[0]-kn[3]);fd=norm(np.mean(kn,0)-s.H('hand_r'));
        tip=np.mean([s.T(f'{f}_03_r') for f in('index','middle','ring','pinky')],0)-np.mean(kn,0)
        pn=tip-fd*tip.dot(fd);pn-=across*pn.dot(across);pn=norm(pn)
        s.add('weapon','hand_r',palm+pn*.034,palm+pn*.034+across*.2)
        nape=s.H('head')+[0,-.01,-.07]
        s.add('hair1','head',nape,nape-[0,.16,0]);s.add('hair2','hair1',nape-[0,.16,0],nape-[0,.32,0]);s.add('hair3','hair2',nape-[0,.32,0],nape-[0,.5,0])
        s.grip=dict(across=across.tolist(),palm=pn.tolist(),finger=fd.tolist())
    def H(s,b): return s.head[s.bones.index(b)]
    def T(s,b): return s.tail[s.bones.index(b)]
    def add(s,n,p,h,t):
        s.bones.append(n);s.par.append(s.bones.index(p));s.head=np.vstack([s.head,h]);s.tail=np.vstack([s.tail,t]);s.W=np.hstack([s.W,np.zeros((len(s.W),1))])
    @staticmethod
    def vnorm(v,tri):
        n=np.zeros_like(v);f=np.cross(v[tri[:,1]]-v[tri[:,0]],v[tri[:,2]]-v[tri[:,0]])
        for i in range(3): np.add.at(n,tri[:,i],f)
        return norm(n)
    def ray(s,o,d,far=False,maxd=.6):
        """distance from o along d to body; vectorised over rays."""
        A=s.v[s.tri[:,0]];E1=s.v[s.tri[:,1]]-A;E2=s.v[s.tri[:,2]]-A;res=np.full(len(o),np.nan)
        for i in range(len(o)):
            h=np.cross(d[i],E2);a=(E1*h).sum(1);ok=np.abs(a)>1e-12;f=np.where(ok,1/np.where(ok,a,1),0)
            S=o[i]-A;u=f*(S*h).sum(1);q=np.cross(S,E1);w=f*(q@d[i]);t=f*(E2*q).sum(1)
            m=ok&(u>=-1e-6)&(w>=-1e-6)&(u+w<=1+1e-6)&(t>1e-4)&(t<maxd)
            if m.any(): res[i]=t[m].max() if far else t[m].min()
        bad=np.isnan(res)
        if bad.all(): return np.full(len(o),.05)
        if bad.any(): 
            x=np.arange(len(o));res[bad]=np.interp(x[bad],x[~bad],res[~bad])
        return res
    def bw(s,bone,n):
        w=np.zeros((n,len(s.bones)));
        if isinstance(bone,str): bone={bone:1}
        for b,x in bone.items(): w[:,s.bones.index(b)]=x
        return w
    def nearw(s,P,k=8):
        d,i=s.tree.query(P,k=k);w=1/(d+.004)**2;w/=w.sum(1,keepdims=True);return (s.W[i]*w[:,:,None]).sum(1)
    def part(s,mat,P,UV,F,W,N=None,shade=None):
        F=np.asarray(F,int);P=np.asarray(P,float);s.parts.append(dict(mat=mat,P=P,UV=np.asarray(UV,float),F=F,W=W,N=s.vnorm(P,F) if N is None else N))
    # -- meshes from polygon soup with separate uv indices
    def poly(s,P,uvs,faces,N):
        key={};pi=[];ui=[];F=[]
        for vi,ti in faces:
            c=[]
            for a,b in zip(vi,ti):
                k=(a,b)
                if k not in key: key[k]=len(pi);pi.append(a);ui.append(b)
                c.append(key[k])
            for j in range(1,len(c)-1): F.append([c[0],c[j],c[j+1]])
        return np.array(pi),uvs[np.array(ui)],np.array(F)
    def body(s):
        i,uv,F=s.poly(s.v,mh.BASE_VT,s.bf,None)
        s.part('skin',s.v[i],uv,F,s.W[i],s.bn[i])
    def clo(s,mat,path,tweak=None,bind=None):
        P,vt,f,idx,w=mh.mhclo(f'{mh.SRC}/mh/{path}',s.raw);P=(P+s.off)*s.k
        W=(s.W[idx]*w[:,:,None]).sum(1);W=np.maximum(W,0);W/=np.maximum(W.sum(1,keepdims=True),1e-6)
        if bind: W=s.bw(bind,len(P))
        if tweak: P,W=tweak(P,W)
        i,uv,F=s.poly(P,vt,[(a,b) for _,a,b in f],None);
        t=np.array([[q[0],q[j],q[j+1]] for _,q,_ in f for j in range(1,len(q)-1)])
        s.part(mat,P[i],uv,F,W[i],s.vnorm(P,t)[i]);return P
    def grid(s,mat,P,UV,W,closed=False,flip=False,N=None):
        """P [r,c,3]"""
        r,c=P.shape[:2];F=[]
        for a in range(r-1):
            for b in range(c-1):
                q=[a*c+b,a*c+b+1,(a+1)*c+b+1,(a+1)*c+b]
                if flip:q=q[::-1]
                F+=[[q[0],q[1],q[2]],[q[0],q[2],q[3]]]
        Q=P.reshape(-1,3);N=s.vnorm(Q,np.array(F))
        if closed:
            N=N.reshape(r,c,3);m=norm(N[:,0]+N[:,-1]);N[:,0]=m;N[:,-1]=m;N=N.reshape(-1,3)
        s.part(mat,Q,UV.reshape(-1,2),F,W,N)
    def smooth(s,r,sig=2.0):
        from scipy.ndimage import gaussian_filter1d as g
        a=g(r,sig,mode='wrap');return np.maximum(a,r*.97)
    ROW=dict(lotus=(.0,.245),fili=(.25,.545),gem=(.55,.79),rope=(.795,1.0))
    def ring(s,mat,c,ax,ref,half,lift,row,bone,rep=None,n=56,prof=None,sig=2,tilt=None,maxd=.5):
        ax=norm(np.array(ax,float));ref=np.array(ref,float);u=norm(ref-ax*ref.dot(ax));w=np.cross(ax,u)
        th=np.linspace(0,2*np.pi,n+1);D=np.cos(th)[:,None]*u+np.sin(th)[:,None]*w
        rs=[]
        for o in(-half,0,half):
            rs.append(s.smooth(s.ray(np.repeat([c+ax*o],n,0),D[:n],maxd=maxd),sig))
        rs=np.array(rs);
        prof=prof or [(-1,-.006),(-1,.7),(-.86,1),(-.45,.86),(0,.95),(.45,.86),(.86,1),(1,.7),(1,-.006)]
        P=[];UV=[];per=2*np.pi*rs[1].mean();rep=rep or max(1,round(per/(half*2*7)))
        v0,v1=s.ROW[row]
        for q,(a,l) in enumerate(prof):
            r=np.array([np.interp(a,[-1,0,1],rs[:,i]) for i in range(n)]);r=np.append(r,r[0])+(lift*l if l>0 else l)
            yoff=0 if tilt is None else tilt(th)
            P.append(c+ax*(a*half)+D*r[:,None]+(ax*np.reshape(yoff,(-1,1)) if tilt is not None else 0));vv=v0+(v1-v0)*(1-(q/(len(prof)-1)))
            UV.append(np.stack([th/(2*np.pi)*rep,np.full(n+1,1-vv)],1))
        P=np.array(P);W=s.bw(bone,P.shape[0]*P.shape[1]) if not isinstance(bone,np.ndarray) else bone
        if bone=='near': W=s.nearw(P.reshape(-1,3))
        s.grid(mat,P,np.array(UV),W,True,flip=False)
        return rs,D
    def neckpt(s,th,y0,drop,p=1.6,lift=.006,cz=None):
        f=(.5+.5*np.cos(th))**p;y=y0-drop*f;c=np.array([0,0,s.H('spine_03')[2]*0+s.H('neck_01')[2] if cz is None else cz])
        o=np.stack([np.zeros_like(th),y,np.full_like(th,c[2])],1);D=np.stack([np.sin(th),np.zeros_like(th),np.cos(th)],1)
        r=s.ray(o,D,maxd=.34);r=np.clip(r,0,.30);from scipy.ndimage import gaussian_filter1d as g
        r=np.maximum(g(r,1.4,mode='wrap'),r*.985)
        return o+D*(r+lift)[:,None],D
    def collar(s,mat,y0,d0,d1,rows,n=96,span=None):
        """conformed breast collar made from stacked ornament rows."""
        th=np.linspace(-np.pi,np.pi,n+1);
        for k,(row,a,b,lift) in enumerate(rows):
            m=7;P=[];UV=[];v0,v1=s.ROW[row]
            for i in range(m):
                t=i/(m-1);tt=a+(b-a)*t;bul=np.sin(np.pi*t)*.004+lift
                if i in(0,m-1): bul=lift*.1
                back=.30+.70*(.5+.5*np.cos(th))
                q,D=s.neckpt(th,y0-.012*tt,0,1);f=(.5+.5*np.cos(th))**1.35
                y=y0-(d0+(d1-d0)*tt)*(.22+.78*f)
                o=np.stack([0*th,y,np.full_like(th,s.H('neck_01')[2]+.005)],1);r=np.clip(s.ray(o,D,maxd=.30),0,.24)
                from scipy.ndimage import gaussian_filter1d as g
                r=np.maximum(g(r,2,mode='wrap'),r*.985);P.append(o+D*(r+bul)[:,None]);UV.append(np.stack([th/(2*np.pi)*(5+k*2),np.full(n+1,1-(v0+(v1-v0)*t))],1))
            P=np.array(P);s.grid(mat,P,np.array(UV),s.nearw(P.reshape(-1,3),16),True,flip=True)
    SPH=None
    def sphere(s,seg=8,rng=6):
        P=[];F=[];UV=[]
        for i in range(rng+1):
            for j in range(seg+1):
                a=np.pi*i/rng;b=2*np.pi*j/seg;P.append([np.sin(a)*np.cos(b),np.cos(a),np.sin(a)*np.sin(b)]);UV.append([j/seg,i/rng])
        c=seg+1
        for i in range(rng):
            for j in range(seg): q=i*c+j;F+=[[q,q+1,q+c],[q+1,q+c+1,q+c]]
        return np.array(P),np.array(F),np.array(UV)
    def beads(s,mat,pts,rad,W=None,bone=None,squash=1,seg=8,rng=6,mat2=None,every=0):
        S,F,UV=s.sphere(seg,rng);
        for m2 in ([0,1] if every else [0]):
            idx=[i for i in range(len(pts)) if not every or ((i%every==0)==(m2==1))]
            if not idx: continue
            p=np.concatenate([pts[i]+S*np.array([1,squash,1])*(rad if np.isscalar(rad) else rad[i])*(1.25 if m2 else 1) for i in idx]);f=np.concatenate([F+k*len(S) for k in range(len(idx))])
            w=np.repeat(s.nearw(pts[idx],16),len(S),0) if bone is None else s.bw(bone,len(p))
            s.part(mat2 if m2 else mat,p,np.tile(UV,(len(idx),1))*[1,.2]+[0,.02],f,w,np.tile(norm(S/np.array([1,squash,1])),(len(idx),1)))
    def resample(s,P,step):
        d=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))];n=max(2,int(d[-1]/step));t=np.linspace(0,d[-1],n,endpoint=False);return np.stack([np.interp(t,d,P[:,i]) for i in range(3)],1)
    def tube(s,mat,P,rad,bone=None,seg=7,closed=False,uvs=8,flat=1):
        T=np.gradient(P,axis=0);T=norm(T);up=np.array([0,0,1.]);R=[]
        rad=np.broadcast_to(rad,(len(P),))
        for i in range(len(P)):
            a=np.cross(T[i],up);a=np.cross(T[i],[1,0,0]) if np.linalg.norm(a)<.1 else a;a=norm(a);b=np.cross(T[i],a);th=np.linspace(0,2*np.pi,seg+1)
            R.append(P[i]+rad[i]*(np.cos(th)[:,None]*a*flat+np.sin(th)[:,None]*b))
        R=np.array(R);UV=np.stack(np.meshgrid(np.linspace(0,uvs,len(P)),np.linspace(.02,.18,seg+1),indexing='ij'),-1)
        W=s.nearw(R.reshape(-1,3),16) if bone is None else s.bw(bone,R.shape[0]*R.shape[1]);s.grid(mat,R,UV,W,flip=True)
    def lathe(s,mat,prof,o,ax,ref,bone,n=40,rep=6,flute=None,scale=(1,1),sharp=False):
        """prof: list of (radius, height, v, row?)"""
        ax=norm(np.array(ax,float));u=norm(np.array(ref,float)-ax*np.dot(ref,ax));w=np.cross(ax,u);th=np.linspace(0,2*np.pi,n+1);P=[];UV=[]
        for r,h,v in prof:
            rr=np.full(n+1,r) if flute is None else r*flute(th,h)
            P.append(o+ax*h+(np.cos(th)*rr)[:,None]*u*scale[0]+(np.sin(th)*rr)[:,None]*w*scale[1]);UV.append(np.stack([th/(2*np.pi)*rep,np.full(n+1,1-v)],1))
        P=np.array(P);s.grid(mat,P,np.array(UV),s.bw(bone,P.shape[0]*P.shape[1]),True,flip=False)
    def dhoti(s,mat,waist,hem,bag=.03,folds=.010):
        T=[vi for g,vi,_ in mh.BASE_F if g=='helper-tights'];ok=[s.bones.index(b) for b in('pelvis','spine_01','spine_02','thigh_l','thigh_r','calf_l','calf_r')]
        lim=s.W[:,ok].sum(1);sel=[q for q in T if all(lim[i]>.6 for i in q) and any(hem<s.v[i][1]<waist+.02 for i in q) and min(s.v[i][1] for i in q)>hem-.1 and max(s.v[i][1] for i in q)<waist+.1]
        used=sorted({i for q in sel for i in q});m={a:b for b,a in enumerate(used)};P=s.v[used].copy();W=s.W[used].copy();Q=[[m[i] for i in q] for q in sel]
        for _ in range(2): # quad subdivision with light smoothing
            e={};n=len(P);NP=list(P);NW=list(W);NQ=[]
            def mid(a,b):
                k=(min(a,b),max(a,b))
                if k not in e: e[k]=len(NP);NP.append((P[a]+P[b])/2);NW.append((W[a]+W[b])/2)
                return e[k]
            for q in Q:
                c=len(NP);NP.append(P[q].mean(0));NW.append(W[q].mean(0));ms=[mid(q[i],q[(i+1)%4]) for i in range(4)]
                for i in range(4): NQ.append([q[i],ms[i],c,ms[i-1]])
            P=np.array(NP);W=np.array(NW);Q=NQ
            adj=np.zeros_like(P);cnt=np.zeros(len(P))
            for q in Q:
                for i in range(4): adj[q[i]]+=P[q[(i+1)%4]];cnt[q[i]]+=1
            bd=np.zeros(len(P),bool);ec={}
            for q in Q:
                for i in range(4): k=tuple(sorted((q[i],q[(i+1)%4])));ec[k]=ec.get(k,0)+1
            for k,c in ec.items():
                if c==1: bd[list(k)]=True
            A=adj/cnt[:,None];P=np.where(bd[:,None],P,P*.55+A*.45)
        F=np.array([t for q in Q for t in([q[0],q[1],q[2]],[q[0],q[2],q[3]])])
        N=s.vnorm(P,F);y=P[:,1];crotch=s.H('thigh_l')[1]-.09;hipx=s.H('thigh_l')[0]
        side=np.where(P[:,0]>=0,1,-1);kn=s.H('calf_l');hp=s.H('thigh_l');an=s.H('foot_l')
        t=np.clip((hp[1]-y)/(hp[1]-kn[1]),0,1);t2=np.clip((kn[1]-y)/(kn[1]-an[1]),0,1);cx=side*(hp[0]+(kn[0]-hp[0])*t+(an[0]-kn[0])*t2);cz=hp[2]+(kn[2]-hp[2])*t+(an[2]-kn[2])*t2
        ang=np.arctan2((P[:,0]-cx)*side,P[:,2]-cz) # 0 front, + outer
        angB=np.arctan2(P[:,0],P[:,2]-hp[2])
        L=(waist-y)/(waist-hem);up=1-np.clip((waist-y)/.16,0,1)
        inner=np.clip(-np.sin(ang),0,1)*np.clip((crotch+.05-y)/.05,0,1);b=bag*(.25+.75*np.sin(np.clip(L*1.05,0,1)*np.pi*.62))*(1-.72*inner)
        b*=1-np.exp(-((L)/.08)) *0
        # drape folds: swags falling from outer hip to inner knee, sharpened
        def fold(x): a=np.abs(np.sin(x));return 1-np.power(a,.7)*1.35
        ph=ang*4.2+y*13*1.0;ph=ang*2.6+y*11+.7*np.sin(ang*2+y*5);f=fold(ph)*.75+fold(ang*4.3-y*7+1.3)*.35+fold(ang*9+y*3)*.16
        fa=folds*(.35+.9*np.clip(L*1.6,0,1))*(1-.55*inner)
        cin=np.clip(L/.13,0,1);cin=cin*cin*(3-2*cin);off=.0065+(b+fa*(f+.25))*cin+.0022*np.sin(angB*46)*(1-cin)
        seat=np.clip(1-np.abs(y-(crotch+.02))/.12,0,1)*np.clip(np.cos(angB),0,1)*np.clip(1-np.abs(P[:,0])/.1,0,1)
        P=P+N*off[:,None];P[:,2]+=seat*.028
        P[:,1]-=np.clip(L-.2,0,1)*.012*f
        lo=y<hem;P[:,1]=np.where(lo,hem+(np.sin(ang*3)*.008),P[:,1])
        W/=W.sum(1,keepdims=True)
        # soften knee weight so cloth trails the bend
        UV=np.stack([(ang/(2*np.pi)+.5)*3+(side<0)*.37,np.clip(1-L,0,1)],1)
        s.part(mat,P,UV,F,W);s.dh=dict(waist=waist,hem=hem)
    def armpos(s,b,t): return s.H(b)*(1-t)+s.T(b)*t
    def limb(s,mat,b,t,half,lift,row,**k):
        for a in'lr':
            c=s.armpos(f'{b}_{a}',t);ax=s.H(f'{b}_{a}')-s.T(f'{b}_{a}');s.ring(mat,c,ax,[0,0,1],half,lift,row,f'{b}_{a}',**k)
    def cards(s,mat,roots,dirs,L,w,curl,seg=3,bone='head',lift=.001,seed=0,layers=8):
        rng=np.random.default_rng(seed);P=[];UV=[];F=[];Nn=[]
        for i in range(len(roots)):
            _,j=s.tree.query(roots[i]);n=s.bn[j];d=norm(dirs[i]);sidev=norm(np.cross(d,n)+rng.normal(0,.18,3));p=roots[i]+n*lift-d*L[i]*.12;b0=len(P);col=rng.integers(0,layers);l=L[i]
            for k in range(seg+1):
                t=k/seg;ww=w[i]*(1-.55*t)
                P+= [p-sidev*ww/2,p+sidev*ww/2];UV+=[[col/layers+.004,1-t],[(col+1)/layers-.004,1-t]];nn=norm(n*.8+d*.2);Nn+=[nn,nn]
                p=p+d*l/seg;d=norm(d+curl[i]/seg)
            for k in range(seg): q=b0+k*2;F+=[[q,q+1,q+3],[q,q+3,q+2]]
        P=np.array(P);W=s.bw(bone,len(P)) if bone!='near' else s.nearw(P);s.part(mat,P,np.array(UV),F,W,np.array(Nn))
    def face(s):
        """landmarks in metres"""
        eye=(s.raw[mh.CUBES['joint-l-eye']].mean(0)+s.off)*s.k
        return s.v[5054],s.v[474],eye,s.v[780][1]  # nose tip, lip line, eye, underside of chin
    def surf(s,x,y):
        """front face surface z at x,y"""
        o=np.stack([x,y,np.full_like(x,s.H('head')[2]+.0)],1);d=np.tile([0,0,1.],(len(x),1));r=s.ray(o,d,far=True,maxd=.3);o[:,2]+=r;return o
    def moustache(s,style):
        nose,mouth,eye,chin=s.face();rng=np.random.default_rng(4);n={'bhima':520,'dury':420}[style];
        x=rng.uniform(-1,1,n);hw=.031 if style=='bhima' else .028;top=mouth[1]+.0165;bot=mouth[1]+.0095
        X=x*hw;Y=bot+(top-bot)*rng.uniform(0,1,n)*(1-.55*np.abs(x))-np.abs(x)**2*.004;R=s.surf(X,Y);sg=np.sign(X)
        D=np.stack([sg*(.55+.7*np.abs(x)),-.75+.55*np.abs(x),np.full(n,.22)],1)
        cur=np.stack([sg*.5,(.9 if style=='dury' else .35)*np.abs(x)**1.5*1.6,-.35+0*x],1)
        L=rng.uniform(.013,.02,n)+.016*np.abs(x)**2;s.cards('beard',R,D,L,np.full(n,.0075),cur,seg=4,lift=.0012,seed=1)
        # swept tips
        k=300;t=rng.uniform(0,1,k);sg=np.where(rng.uniform(size=k)>.5,1,-1);X=sg*(hw*(.72+.3*t));Y=bot-.001+rng.uniform(-.002,.004,k);R=s.surf(X,Y)
        up=1.5 if style=='dury' else .85
        D=np.stack([sg*1.0,-.2+0*t,.10+0*t],1);cur=np.stack([sg*.1,np.full(k,up),-.42+0*t],1);s.cards('beard',R,D,rng.uniform(.028,.042,k)*(1 if style=='dury' else .9),np.full(k,.0068),cur,seg=6,lift=.002,seed=2)
    def beard(s,length,n=1500,full=True):
        nose,mouth,eye,chin=s.face();rng=np.random.default_rng(9);R=[];Dd=[];Ll=[]
        f=s.tri;A=s.v[f];c=A.mean(1);m=(np.abs(s.W[f[:,0]][:,s.bones.index('head')])>.3)&(c[:,1]>chin-.012)&(c[:,1]<nose[1]+.012)&(c[:,2]>s.H('head')[2]+.012)
        ft=norm(np.cross(A[:,1]-A[:,0],A[:,2]-A[:,0]));m&=(ft[:,1]<.35)
        # jaw mask: distance below a line from sideburn to mouth corner
        yl=mouth[1]+.004+np.clip((np.abs(c[:,0])-.028)/.04,0,1)**1.3*.045
        m&=c[:,1]<yl;lip=(np.abs(c[:,0])<.033)&(np.abs(c[:,1]-mouth[1])<.0125);m&=~lip;ex=np.linalg.norm(A.max(1)-A.min(1),axis=1);m&=ex<.05
        idx=np.where(m)[0];ar=np.linalg.norm(np.cross(A[idx,1]-A[idx,0],A[idx,2]-A[idx,0]),axis=1);pick=rng.choice(idx,n,p=ar/ar.sum());r=np.sqrt(rng.uniform(size=n));q=rng.uniform(size=n)
        a=A[pick];R=a[:,0]*(1-r)[:,None]+a[:,1]*(r*(1-q))[:,None]+a[:,2]*(r*q)[:,None]
        front=np.clip((R[:,2]-s.H('head')[2]-.05)/.05,0,1)*np.clip(1-np.abs(R[:,0])/.055,0,1);nn=ft[pick]
        D=nn*.42+np.array([0,-1,.12])+np.stack([-R[:,0]*2,0*front,.25*front],1);L=length*(.35+.85*front)*rng.uniform(.75,1.2,n)
        cur=np.stack([-R[:,0]*9,-.6+0*front,-.15+0*front],1)+rng.normal(0,.12,(n,3));s.cards('beard',R,D,L,np.full(n,.013),cur,seg=4,lift=.0006,seed=3)
    def finish(s,meta={}):
        # ambient occlusion by point splatting
        allP=np.concatenate([p['P'] for p in s.parts]);allT=[];b=0
        for p in s.parts:
            if p['mat'] in('beard','lash','brow'): b+=len(p['P']);continue
            allT.append(p['P'][p['F']].mean(1));allT.append(p['P']);b+=len(p['P'])
        S=np.concatenate(allT);rng=np.random.default_rng(1);n=72;i=np.arange(n)+.5;ph=np.arccos(1-2*i/n);th=np.pi*(1+5**.5)*i;D=np.stack([np.cos(th)*np.sin(ph),np.cos(ph),np.sin(th)*np.sin(ph)],1)
        allN=np.concatenate([p['N'] for p in s.parts]);occ=np.zeros(len(allP));tot=np.zeros(len(allP));cell=.011
        for d in D:
            a=norm(np.cross(d,[.3,.9,.1]));b2=np.cross(d,a);u=S@a;v=S@b2;z=S@d;gx=((u+2)/cell).astype(int);gy=((v+2)/cell).astype(int);g=np.full((int(4.5/cell),)*2,-9.);np.maximum.at(g,(gx,gy),z)
            Q=allP+allN*.004;h=g[((Q@a+2)/cell).astype(int),((Q@b2+2)/cell).astype(int)];c=np.clip(allN@d,0,1);oc=np.clip((h-Q@d-.014)/.02,0,1)*np.clip(1.25-(h-Q@d)/.5,.15,1);occ+=c*oc;tot+=c
        ao=1-occ/np.maximum(tot,1e-6);off=0;out=[];mats={}
        for p in s.parts:
            n=len(p['P']);p['ao']=ao[off:off+n];off+=n;mats.setdefault(p['mat'],[]).append(p)
        lo=allP.min(0)-.01;hi=allP.max(0)+.01;blob=b''
        def put(a):
            nonlocal blob
            while len(blob)%4: blob+=b'\0'
            o=len(blob);blob+=a.tobytes();return o
        nv=0;nt=0
        for m,ps in mats.items():
            P=np.concatenate([p['P'] for p in ps]);N=np.concatenate([p['N'] for p in ps]);UV=np.concatenate([p['UV'] for p in ps]);W=np.concatenate([p['W'] for p in ps]);A=np.concatenate([p['ao'] for p in ps]);F=[];b=0
            for p in ps: F.append(p['F']+b);b+=len(p['P'])
            F=np.concatenate(F);j=np.argsort(-W,axis=1)[:,:4];w=np.take_along_axis(W,j,1);w/=np.maximum(w.sum(1,keepdims=True),1e-9);wq=np.round(w*255).astype(int);wq[:,0]+=255-wq.sum(1)
            e=dict(mat=m,n=len(P),i=F.size,pos=put(np.round((P-lo)/(hi-lo)*65535).astype('<u2')),nor=put(np.round(np.c_[N,np.zeros(len(N))]*127).astype('i1')),uv=put(UV.astype('<f4')),ji=put(j.astype('u1')),wt=put(wq.astype('u1')),ao=put(np.round(np.clip(A,0,1)*255).astype('u1')),idx=put(F.astype('<u4')));out.append(e);nv+=len(P);nt+=len(F)
        nose,mouth,eye,chin=s.face()
        d=dict(name=s.name,height=CFG[s.name]['h'],lo=lo.tolist(),hi=hi.tolist(),bones=[[b,p,*np.round(h,5).tolist()] for b,p,h in zip(s.bones,s.par,s.head)],tails=np.round(s.tail,5).tolist(),grip=s.grip,parts=out,meta={**meta,'eye':eye.tolist(),'mouth':mouth.tolist(),'chin':float(chin)},data=base64.b64encode(blob).decode())
        json.dump(d,open(f'{OUT}/{s.name}.json','w'));print(s.name,'verts',nv,'tris',nt,'MB',round(len(d['data'])/1e6,2),{m:sum(len(p['F']) for p in ps) for m,ps in mats.items()})
def common(c,hair,brow='eyebrow009'):
    c.body();c.clo('eye','eyes/high-poly/high-poly.mhclo',bind='head');c.clo('brow',f'eyebrows/{brow}/{brow}.mhclo');c.clo('lash','eyelashes/eyelashes01/eyelashes01.mhclo')
    if hair:
        def tw(P,W):
            ny=c.H('hair1')[1];d=ny-P[:,1];W=W.copy();hd=c.bones.index('head');back=np.clip((.02-(P[:,2]-c.H('head')[2]))/.03,0,1)
            seg=.16;chain=[hd]+[c.bones.index(f'hair{i}') for i in(1,2,3)];x=np.clip(d/seg+.4,0,3);nw=np.zeros_like(W);i=np.floor(x).astype(int).clip(0,2);f=x-i
            f=f*f*(3-2*f);r=np.arange(len(P));nw[r,np.array(chain)[i]]=1-f;nw[r,np.array(chain)[i+1]]+=f
            return P,nw
        c.clo('hair',f'hair/{hair}/{hair}.mhclo',tw)
def waistline(c,f=.62): return c.H('spine_01')[1]*(1-f)+c.H('pelvis')[1]*f
def belt(c,mat,y,half,lift,row,bone={'pelvis':.75,'spine_01':.25},rep=4):
    lift+=.011
    o=np.array([0,y,c.H('pelvis')[2]]);return c.ring(mat,o,[0,1,0],[0,0,1],half,lift,row,bone,n=84,rep=rep,sig=3)
def front(c,y,x=0.): 
    o=np.array([[x,y,c.H('pelvis')[2]]]);r=c.ray(o,np.array([[0,0,1.]]),far=True,maxd=.4);return o[0]+[0,0,r[0]]
def medallion(c,mat,p,ax,r,bone,row='lotus'):
    v0,v1=c.ROW[row];c.lathe(mat,[(r,0,v1),(r,.006,v1-.02),(r*.9,.013,v1-.05),(r*.45,.013,v0+.02),(r*.42,.02,v0+.01),(0.001,.028,v0+.005)],p,ax,[0,1,0],bone,n=36,rep=2)
def kundala(c,mat,r=.02):
    b=c.v[:13380];h=c.H('head');m=[i for i in range(13380) if b[i][1]>h[1]-.05 and b[i][1]<h[1]+.12]
    for sg in(1,-1):
        ears=np.array([b[i] for i in m if b[i][0]*sg>np.max(b[m][:,0])*.86]);lob=ears[np.argmin(ears[:,1])]
        o=lob+[0,-r*.75,0];th=np.linspace(0,2*np.pi,25);c.tube(mat,o+np.stack([np.zeros(25)+sg*.004,np.cos(th)*r,np.sin(th)*r],1),.0042+.0025*(1-np.cos(th-np.pi))/2,'head');c.beads('gem',np.array([o+[sg*.004,-r*1.35,0]]),.006,bone='head')
def crown(c,mat,tall,plaque,y=None,extra=.012):
    nose,mouth,eye,_=c.face();y=y or eye[1]+.052;ctr=np.array([0,y,c.H('head')[2]+.012]);n=72
    ax=norm(np.array([0,1,-.16]));th=np.linspace(0,2*np.pi,n+1);u=np.array([0,0,1.])-ax*ax[2];u=norm(u);w=np.cross(ax,u);D=np.cos(th)[:,None]*u+np.sin(th)[:,None]*w
    rr=[c.smooth(c.ray(np.repeat([ctr+ax*h],n,0),D[:n],far=True,maxd=.2),4) for h in(0,.03)];r0=np.append(np.maximum(*rr),0);r0[-1]=r0[0];r0+=extra
    bands=[];VS=.76
    if tall:
        prof=[(1.0,-.004,'gem',0),(1.05,.004,'gem',.1),(1.06,.036,'gem',.9),(1.02,.042,'gem',1),(1.0,.046,'lotus',1),(1.03,.055,'lotus',.95),(.97,.105,'lotus',.05),(.93,.112,'lotus',0),(.86,.116,'rope',0),(.88,.124,'rope',.5),(.82,.134,'rope',1),(.80,.136,'fili',1),(.72,.175,'fili',.5),(.58,.212,'fili',0),(.52,.214,'rope',0),(.55,.224,'rope',.5),(.48,.234,'rope',1),(.42,.236,'lotus',1),(.34,.27,'lotus',.5),(.2,.292,'lotus',.1),(.14,.294,'rope',.1),(.18,.304,'rope',.5),(.10,.316,'rope',.9),(.07,.32,'rope',.5),(.10,.332,'rope',.4),(.05,.35,'rope',.2),(.004,.372,'rope',.1)]
    else:
        prof=[(1.0,-.012,'gem',1),(1.045,-.008,'gem',.95),(1.05,.026,'gem',.05),(1.0,.03,'gem',0)]
    P=[];UV=[]
    rm=r0.mean()
    for f,h,row,t in prof:
        bl=np.clip(h/.2,0,1);r=(r0*(1-bl)+rm*bl)*f;h=h if h<.06 else .06+(h-.06)*VS;P.append(ctr+ax*h+D*r[:,None]);v0,v1=c.ROW[row];UV.append(np.stack([th/(2*np.pi)*(2 if h<.2 else 1),np.full(n+1,1-(v0+(v1-v0)*(1-t)))],1))
    P=np.array(P);c.grid(mat,P,np.array(UV),c.bw('head',P.shape[0]*P.shape[1]),True)
    # raised plaques
    def plq(a,hh,ww,base):
        m=11;k=7;G=[];U=[]
        for i in range(m):
            t=i/(m-1);wd=ww*np.sqrt(max(0,1-t**2.2))*(1+.25*np.sin(t*np.pi*2.5))
            row=[]
            for j in range(k):
                sx=(j/(k-1)*2-1)*wd;an=a+sx/rm;q=np.interp(an%(2*np.pi),th,r0);bl=np.clip((base+hh*t)/.25,0,1)*.4
                row.append(ctr+ax*(base+hh*t)+(np.cos(an)*u+np.sin(an)*w)*(q*1.075*(1-bl*.35)+.010*(1-(sx/max(wd,1e-4))**2)))
            G.append(row);U.append([[j/(k-1)*.14+.0,1-(.25*(1-t))] for j in range(k)])
        G=np.array(G);c.grid(mat,G,np.array(U,float),c.bw('head',m*k),flip=False)
        g=G[int(m*.4),k//2];_,D0=0,norm(g-ctr);c.beads('gem',np.array([g+D0*.002]),.0105,bone='head',squash=1.35,seg=14,rng=10)
    if tall:
        plq(0,.15,.042,.0);[plq(sg*.62,.125,.034,.0) for sg in(1,-1)];[plq(sg*1.25,.10,.03,.0) for sg in(1,-1)];[plq(sg*1.9,.09,.03,.0) for sg in(1,-1)];plq(np.pi,.12,.04,0)
        a=np.linspace(0,2*np.pi,44,endpoint=False);pp=[ctr+ax*.0415+(np.cos(x)*u+np.sin(x)*w)*np.interp(x,th,r0)*1.06 for x in a];c.beads('pearl',np.array(pp),.0044,bone='head')
    elif plaque: plq(0,.075,.03,-.012)
    return ctr
def gada(c,style):
    """mace built along weapon bone's own axis, exported in bone space as rigid part"""
    o=c.H('weapon');ax=norm(c.T('weapon')-o);ref=np.array([0,0,1.])
    H='iron' if style=='bhima' else 'gold2';G='gold'
    ro=lambda r,t:c.ROW[r][0]+(c.ROW[r][1]-c.ROW[r][0])*t
    L=.86 if style=='bhima' else .84;R=.150 if style=='bhima' else .132
    c.lathe('leather',[(.0165,-.21,ro('rope',.02)),(.0185,-.1,ro('rope',.1)),(.0175,.12,ro('rope',.18)),(.0165,.20,ro('rope',.25))],o,ax,ref,'weapon',n=20,rep=3)
    for h in(-.21,.2): c.lathe(G,[(.012,h-.014,ro('rope',0)),(.026,h-.012,ro('rope',.1)),(.031,h,ro('rope',.5)),(.026,h+.012,ro('rope',.9)),(.012,h+.014,ro('rope',1))],o,ax,ref,'weapon',n=24,rep=1)
    c.lathe(G,[(.012,-.224,.02),(.024,-.24,.05),(.03,-.262,.12),(.02,-.285,.2),(.002,-.30,.22)],o,ax,ref,'weapon',n=24,rep=1)
    c.lathe(H,[(.0165,.21,ro('fili',0)),(.019,.34,ro('fili',.4)),(.021,.5,ro('fili',.8)),(.024,L-.18,ro('fili',1))],o,ax,ref,'weapon',n=24,rep=1)
    for h in(.36,.5): c.lathe(G,[(.018,h-.02,ro('rope',0)),(.028,h-.015,ro('rope',.2)),(.028,h+.015,ro('rope',.8)),(.018,h+.02,ro('rope',1))],o,ax,ref,'weapon',n=24,rep=1)
    # collar lotus
    b=L-.2;c.lathe(G,[(.02,b,ro('lotus',1)),(.04,b+.012,ro('lotus',.9)),(.075,b+.04,ro('lotus',.4)),(.088,b+.06,ro('lotus',.05)),(.07,b+.065,ro('lotus',0))],o,ax,ref,'weapon',n=40,rep=.75)
    # head: fluted globe
    k=8 if style=='bhima' else 14;am=.13 if style=='bhima' else .075
    fl=lambda th,h:1-am*(1-np.abs(np.cos(th*k/2))**.8)*np.clip(np.sin(np.clip((h-(L-.15))/(.33),0,1)*np.pi)*1.6,0,1)
    m=22;pr=[]
    for i in range(m+1):
        a=np.pi*(.10+.82*i/m);pr.append((R*np.sin(a)**(.82),L+.02-R*1.08*np.cos(a),ro('fili',i/m) if style!='bhima' else .02+.2*i/m))
    c.lathe(H,pr,o,ax,ref,'weapon',n=128,rep=4 if style!='bhima' else 3,flute=fl)
    c.ring_free(G,o+ax*(L+.02),ax,R*1.015,.018,.007,'gem' if style!='bhima' else 'rope','weapon',rep=2 if style!='bhima' else 2)
    t=L+.02+R*1.0;c.lathe(G,[(R*.42,t-.03,ro('lotus',1)),(R*.5,t-.015,ro('lotus',.8)),(R*.36,t+.012,ro('lotus',.3)),(R*.18,t+.022,ro('rope',0)),(R*.22,t+.036,ro('rope',.5)),(R*.1,t+.05,ro('rope',.9)),(.002,t+(.10 if style=='bhima' else .085),ro('rope',.5))],o,ax,ref,'weapon',n=40,rep=1)
    if style=='bhima':
        pts=[]
        for i in range(8):
            a=2*np.pi*(i+.0)/8;u=np.array(ref)-ax*ref.dot(ax);u=norm(u);w=np.cross(ax,u)
            for h in(-.055,.055): c.lathe(G,[(.017,-.006,.02),(.016,.004,.05),(.009,.012,.1),(.001,.024,.15)],o+ax*(L+.02+h)+(np.cos(a)*u+np.sin(a)*w)*R*.93,np.cos(a)*u+np.sin(a)*w,ax,'weapon',n=12,rep=.3)
    c.weaponLen=dict(head=L+.02,r=R,tip=t+.09)
def ring_free(s,mat,c,ax,r,half,lift,row,bone,rep=3,n=72):
    ax=norm(ax);u=norm(np.array([0,0,1.])-ax*ax[2]);w=np.cross(ax,u);th=np.linspace(0,2*np.pi,n+1);D=np.cos(th)[:,None]*u+np.sin(th)[:,None]*w;P=[];UV=[];pr=[(-1,-.01),(-1,1),(0,1.2),(1,1),(1,-.01)];v0,v1=s.ROW[row]
    for i,(a,l) in enumerate(pr): P.append(c+ax*a*half+D*(r+l*lift if l>0 else r+l));UV.append(np.stack([th/(2*np.pi)*rep,np.full(n+1,1-(v0+(v1-v0)*(1-i/4)))],1))
    P=np.array(P);s.grid(mat,P,np.array(UV),s.bw(bone,P.shape[0]*P.shape[1]),True)
Char.ring_free=ring_free
def thread(c,mat,rad,y0=None):
    """yajnopavita: left shoulder to right hip"""
    n=90;th=np.linspace(0,2*np.pi,n+1);L=c.H('upperarm_l')*.55+c.H('neck_01')*.45;hip=np.array([-(.13),waistline(c,.0)+.03,c.H('pelvis')[2]])
    top=np.array([L[0],L[1]+.0,L[2]]);ctr=(top+hip)/2;ax=norm(top-hip);z=np.array([0,0,1.]);D=np.cos(th)[:,None]*ax+np.sin(th)[:,None]*z
    half=np.linalg.norm(top-hip)/2;o=np.repeat([ctr],n,0);r=c.ray(o,D[:n],far=False,maxd=.6);r=np.minimum(c.smooth(r,3),half*1.35);r=np.append(r,r[0])+rad*.9;P=ctr+D*r[:,None];return P
def strap(c,mat,width,lift):
    P=thread(c,mat,.004);
    T=norm(np.gradient(P,axis=0));_,i=c.tree.query(P);N=c.bn[i];from scipy.ndimage import gaussian_filter1d as g
    N=norm(g(N,4,axis=0,mode='wrap'));S=norm(np.cross(T,N));G=np.array([P+S*a*width+N*b for a,b in((-1,.0),(-1,lift),(-.5,lift*1.2),(.5,lift*1.2),(1,lift),(1,0.))])
    th=np.linspace(0,5,len(P));UV=np.stack([np.stack([th,np.full(len(P),1-(.8+.19*i/5))],1) for i in range(6)]);c.grid(mat,G,UV,c.nearw(G.reshape(-1,3),16),flip=True);return P,N
def build(name):
    c=Char(name)
    if name=='bhima':
        common(c,'long01','eyebrow009');c.moustache('bhima');c.beard(.036,3400)
        wy=waistline(c,.55);c.dhoti('cloth',wy,CFG[name]['hem'],.046,.021)
        belt(c,'leather',wy-.005,.052,.012,'fili',rep=3);belt(c,'gold',wy+.044,.009,.017,'rope',rep=5);belt(c,'gold',wy-.054,.009,.017,'rope',rep=5)
        p=front(c,wy-.005);medallion(c,'gold',p+[0,0,.022],[0,0,1],.062,{'pelvis':.75,'spine_01':.25})
        c.limb('gold','upperarm',.46,.022,.006,'gem',rep=2);c.limb('gold','upperarm',.46+.075,.006,.007,'rope',rep=3)
        c.limb('leather','lowerarm',.70,.055,.005,'fili',rep=1);c.limb('gold','lowerarm',.50,.007,.008,'rope',rep=2);c.limb('gold','lowerarm',.90,.007,.008,'rope',rep=2)
        c.limb('gold','calf',.90,.012,.008,'rope',rep=3)
        P,N=strap(c,'leather',.021,.005);c.beads('gold',P[6:-6:7]+N[6:-6:7]*.007,.0065,squash=.7)
        th=np.linspace(-np.pi,np.pi,120);q,_=c.neckpt(th,c.H('neck_01')[1]-.004,.185,2.1,.009);c.beads('rudra',c.resample(q,.0165),.0098,seg=9,rng=7,mat2='gold',every=9)
        q,_=c.neckpt(th,c.H('neck_01')[1]+.004,.075,1.8,.007);c.tube('gold',q,.0055,seg=8,uvs=60)
        i=np.argmin(np.abs(th));kundala(c,'gold',.017);crown(c,'gold',False,True,extra=.013);gada(c,'bhima')
    elif name=='duryodhana':
        common(c,'long01','eyebrow002');c.moustache('dury');c.beard(.013,2600)
        wy=waistline(c,.5);c.dhoti('cloth',wy,CFG[name]['hem'],.050,.021)
        belt(c,'gold',wy-.004,.046,.013,'gem',rep=3);belt(c,'gold',wy+.05,.010,.018,'rope',rep=5);belt(c,'gold',wy-.055,.010,.018,'lotus',rep=6)
        p=front(c,wy-.004);medallion(c,'gold',p+[0,0,.024],[0,0,1],.066,{'pelvis':.75,'spine_01':.25});c.beads('gem',np.array([p+[0,0,.047]]),.017,bone={'pelvis':.75,'spine_01':.25},seg=16,rng=12)
        # festoons
        for x0 in np.linspace(-.13,.13,5):
            a=np.linspace(0,1,14);X=x0-.03+.06*a;Y=wy-.062-.05*np.sin(np.pi*a);Q=np.array([front(c,y,x)+[0,0,.046] for x,y in zip(X,Y)]);c.beads('pearl',Q,.0045,bone={'pelvis':.85,'spine_01':.15})
        c.collar('gold',c.H('neck_01')[1]+.012,.0,.20,[('rope',0,.12,.008),('gem',.12,.46,.009),('rope',.46,.56,.011),('lotus',.56,.98,.008)])
        c.limb('gold','upperarm',.50,.030,.007,'gem',rep=2);c.limb('gold','upperarm',.39,.007,.010,'rope',rep=3);c.limb('gold','upperarm',.61,.007,.010,'rope',rep=3)
        c.limb('gold','lowerarm',.72,.052,.006,'fili',rep=1);c.limb('gold','lowerarm',.53,.009,.010,'rope',rep=2);c.limb('gold','lowerarm',.91,.009,.010,'rope',rep=2)
        c.limb('gold','calf',.90,.014,.009,'lotus',rep=2)
        th=np.linspace(-np.pi,np.pi,140);q,_=c.neckpt(th,c.H('neck_01')[1]-.01,.29,2.6,.014);c.beads('pearl',c.resample(q,.0125),.0062,mat2='gem',every=8)
        # layered shoulder guards
        for a,sg in(('l',1),('r',-1)):
            sh=c.H(f'upperarm_{a}');out=norm(c.T(f'upperarm_{a}')-sh);up=norm(np.array([sg*.35,1,0]));
            for k,(t0,t1,row,l) in enumerate([(-.55,.10,'fili',.016),(.02,.44,'lotus',.012)]):
                m=8;n=30;G=[];U=[];v0,v1=c.ROW[row]
                for i in range(m):
                    t=t0+(t1-t0)*i/(m-1);o=sh+out*(t*.16+.01);ax=out;uu=norm(up-ax*up.dot(ax));ww=np.cross(ax,uu);an=np.linspace(-1.75,1.75,n);DD=np.cos(an)[:,None]*uu+np.sin(an)[:,None]*ww
                    r=c.ray(np.repeat([o],n,0),DD,maxd=.16);r=np.clip(r,.03,.12);from scipy.ndimage import gaussian_filter1d as g
                    r=g(r,3);G.append(o+DD*(r+l+.006*np.sin(np.pi*i/(m-1)))[:,None]);U.append(np.stack([np.linspace(0,1.0 if row=='fili' else 1.0,n),np.full(n,1-(v1+(v0-v1)*i/(m-1)))],1))
                G=np.array(G);c.grid('gold',G,np.array(U),c.bw({f'clavicle_{a}':.35 if k==0 else .1,f'upperarm_{a}':.65 if k==0 else .9},m*n),flip=(sg<0))
        kundala(c,'gold',.021);crown(c,'gold',True,True,extra=.017);gada(c,'dury')
    else:
        common(c,'long01','eyebrow002' if name!='krishna' else 'eyebrow006')
        if name in('yudhishthira','arjuna'): c.moustache('dury' if name=='arjuna' else 'bhima')
        wy=waistline(c,.5);c.dhoti('cloth',wy,CFG[name]['hem'],.046,.018);belt(c,'gold',wy-.004,.03,.014,'gem',rep=4)
        c.limb('gold','upperarm',.46,.02,.007,'gem',rep=2);c.limb('gold','lowerarm',.8,.018,.007,'lotus',rep=2);c.collar('gold',c.H('neck_01')[1]+.008,0,.11,[('rope',0,.2,.007),('lotus',.2,.95,.008)])
        th=np.linspace(-np.pi,np.pi,120);q,_=c.neckpt(th,c.H('neck_01')[1]-.01,.27,2.6,.012);c.beads('pearl' if name!='krishna' else 'gem',c.resample(q,.016),.0075)
        kundala(c,'gold',.018);crown(c,'gold',name!='arjuna' or True,True,extra=.016)
        c.weaponLen=None
    c.finish(dict(dh=c.dh,weapon=c.weaponLen))
if __name__=='__main__':
    for n in sys.argv[1:] or CFG: build(n)
