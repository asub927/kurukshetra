"""MakeHuman (CC0) helpers: base mesh, morph targets, .mhclo fitting."""
import numpy as np, gzip, json, os
SRC=os.environ.get('SRC3D','/home/user/workspace/src3d')
D=f'{SRC}/mpfb2/src/mpfb/data'
def load_obj(path):
    v=[];vt=[];g=None;faces=[]
    for l in open(path,errors='ignore'):
        if l.startswith('v '): v.append([float(x) for x in l.split()[1:4]])
        elif l.startswith('vt '): vt.append([float(x) for x in l.split()[1:3]])
        elif l.startswith('g '): g=l[2:].strip()
        elif l.startswith('f '):
            c=[p.split('/') for p in l.split()[1:]]
            faces.append((g,[int(p[0])-1 for p in c],[int(p[1])-1 if len(p)>1 and p[1] else 0 for p in c]))
    return np.array(v),np.array(vt) if vt else np.zeros((1,2)),faces
BASE_V,BASE_VT,BASE_F=load_obj(f'{D}/3dobjs/base.obj')
def target(v,rel,w):
    if abs(w)<1e-6: return
    with gzip.open(f'{D}/targets/{rel}.target.gz','rt') as f:
        for l in f:
            if l[0] in '#\n': continue
            i,x,y,z=l.split(); v[int(i)]+=w*np.array([float(x),float(y),float(z)])
def morph(spec):
    v=BASE_V.copy()
    for k,w in spec.items(): target(v,k,w)
    return v
def cubes():
    c={}
    for g,vi,_ in BASE_F:
        if g and g.startswith('joint-'): c.setdefault(g,set()).update(vi)
    return {k:np.array(sorted(s)) for k,s in c.items()}
CUBES=cubes()
RIG=json.load(open(f'{D}/rigs/standard/rig.game_engine.json'))
WEI=json.load(open(f'{D}/rigs/standard/weights.game_engine.json'))['weights']
BONES=['pelvis']+[]
def order():
    out=[];todo=['pelvis']
    while todo:
        b=todo.pop(0);out.append(b)
        todo+= [k for k,x in RIG.items() if x['parent']==b]
    return out
BONES=order()
PAR=[-1 if b=='pelvis' else BONES.index(RIG[b]['parent']) for b in BONES]
def joint(v,b,end='head'):
    h=RIG[b][end]
    if h['strategy']=='CUBE': return v[CUBES[h['cube_name']]].mean(0)
    return v[h['vertex_indices']].mean(0)
def weights():
    W=np.zeros((len(BASE_V),len(BONES)))
    for b,l in WEI.items():
        if b in BONES:
            j=BONES.index(b)
            for i,w in l: W[i,j]=w
    return W
W0=weights()
def mhclo(path,v):
    """returns fitted verts, uv, faces, and per-vertex (idx,weights) binding to base."""
    sc=[1,1,1];rows=[];obj=None;on=False;dele=False
    for l in open(path,errors='ignore'):
        t=l.split()
        if not t or t[0].startswith('#'): continue
        if t[0]=='obj_file': obj=t[1]
        elif t[0] in('x_scale','y_scale','z_scale'):
            ax='xyz'.index(t[0][0]); sc[ax]=abs(v[int(t[1])][ax]-v[int(t[2])][ax])/float(t[3])
        elif t[0]=='verts': on=True
        elif on:
            if not t[0].lstrip('-').isdigit():
                if rows: on=False
                continue
            if len(t)==1: rows.append((int(t[0]),0,1,1,0,0,0,0,0))
            else: rows.append(tuple(int(x) for x in t[:3])+tuple(float(x) for x in t[3:9]))
    ov,ovt,of=load_obj(os.path.join(os.path.dirname(path),obj))
    r=np.array(rows);idx=r[:,:3].astype(int);w=r[:,3:6];o=r[:,6:9]*np.array(sc)
    # MH offset order is x,y,z
    P=(v[idx]*w[:,:,None]).sum(1)+o
    return P,ovt,of,idx,w
