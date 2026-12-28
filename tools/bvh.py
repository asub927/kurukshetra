import numpy as np
from scipy.spatial.transform import Rotation as R
def load(path):
    txt=open(path).read().replace('\r','').split('MOTION')
    names=[];par=[];off=[];ch=[];stack=[];cur=-1;end=False;nch=0
    for l in txt[0].split('\n'):
        t=l.split()
        if not t: continue
        if t[0] in('ROOT','JOINT'):
            names.append(t[1]);par.append(stack[-1] if stack else -1);off.append([0,0,0]);ch.append(None);cur=len(names)-1
        elif t[0]=='End': names.append('END_'+names[cur]);par.append(cur);off.append([0,0,0]);ch.append((0,0));cur=len(names)-1
        elif t[0]=='{': stack.append(cur)
        elif t[0]=='}': stack.pop();cur=stack[-1] if stack else -1
        elif t[0]=='OFFSET': off[cur]=[float(x) for x in t[1:]]
        elif t[0]=='CHANNELS': ch[cur]=(nch,int(t[1]));nch+=int(t[1])
    ls=txt[1].strip().split('\n');ft=float(ls[1].split()[-1])
    M=np.array([[float(x) for x in l.split()] for l in ls[2:] if l.strip()])
    off=np.array(off);n=len(names);F=len(M)
    WR=np.zeros((F,n,3,3));WP=np.zeros((F,n,3));I=np.eye(3)
    for j in range(n):
        c,k=ch[j]
        if k==0: r=np.broadcast_to(I,(F,3,3))
        else:
            r=R.from_euler('ZYX',M[:,c+k-3:c+k],degrees=True).as_matrix()
        if par[j]<0: WR[:,j]=r;WP[:,j]=M[:,c:c+3]+off[j]
        else:
            p=par[j];WR[:,j]=WR[:,p]@r;WP[:,j]=WP[:,p]+np.einsum('fij,j->fi',WR[:,p],off[j])
    RP=np.zeros((n,3))
    for j in range(n):
        if par[j]>=0: RP[j]=RP[par[j]]+off[j]
    return dict(names=names,par=par,WR=WR,WP=WP,RP=RP,dt=ft,F=F)
