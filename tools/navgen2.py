# nav grid v2 for city zones: 0.5 m cells; a cell is walkable where there is a floor with a clear body column (0.3-1.75 m) above it
import json, numpy as np, re, sys
from scipy.ndimage import binary_dilation
src=sys.argv[1]; out=sys.argv[2]; res=0.5; BIN=0.1
J=json.load(open(src+"/scene.json")); B=open(src+"/scene.bin","rb").read()
SKIP=re.compile(r'(?i)lighting|glow|beam|bush|grass|shrub|weed|wire|decal|cracks|patch|cable|rope|leaf|leaves|blob|foliage|ivy|fern|lightbeam|vfx|fake|shadow')
FURN=re.compile(r'(?i)table|desk|counter|chair|sofa|couch|bench|bed|shelf|box|crate|car_|vehicle|pallet|cabinet|plant|pot|lamp|stool|seat|props|trash|barrel|locker|fridge|tv|monitor|computer|bin|bar_|register|planter|vase|statue|sculpt|piano|machine|atm')
parts=[]
for p in J["parts"]:
    m=p["mat"]
    if p.get("door") is not None: continue  # openable doors are carved open at runtime
    if m.get("transparent") and not re.search(r'(?i)glass',m["name"]): continue
    if SKIP.search(m["name"]) or (m.get("cutout") and re.search(r'(?i)leaf|tree|grass|bush|fence|wire',m["name"])): continue
    P=np.frombuffer(B,np.float32,p["p"][1],p["p"][0]).reshape(-1,3); I=np.frombuffer(B,np.uint32,p["i"][1],p["i"][0]).reshape(-1,3)
    parts.append((P[I], bool(FURN.search(m["name"]))))
allP=np.concatenate([t.reshape(-1,3) for t,_ in parts])
R=J.get("region"); xmin,xmax,zmin,zmax=(-R[1],-R[0],R[2],R[3]) if R else (allP[:,0].min(),allP[:,0].max(),allP[:,2].min(),allP[:,2].max())
W=int(np.ceil((xmax-xmin)/res))+1; H=int(np.ceil((zmax-zmin)/res))+1
def samples(T):
    ext=np.max(np.linalg.norm(T-T[:,[1,2,0]],axis=2),axis=1); n=np.clip(np.ceil(ext/(res*0.7)),1,800).astype(int)
    for k in np.unique(n):
        sel=T[n==k]; u=[];v=[]
        for i in range(k+1):
            for j in range(k+1-i): u.append(i/k); v.append(j/k)
        u=np.array(u); v=np.array(v); w=1-u-v
        CH=max(1,int(3e6//len(u)))
        for c in range(0,len(sel),CH):
            ss=sel[c:c+CH]; S=(ss[:,0,None,:]*w[None,:,None]+ss[:,1,None,:]*u[None,:,None]+ss[:,2,None,:]*v[None,:,None]).reshape(-1,3)
            ix=np.floor((S[:,0]-xmin)/res).astype(int); iz=np.floor((S[:,2]-zmin)/res).astype(int); ok=(ix>=0)&(iz>=0)&(ix<W)&(iz<H)
            yield S[ok],ix[ok],iz[ok]
# reference level: median of up-facing non-furniture surfaces
ys=[]
for T,f in parts:
    if f: continue
    nrm=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); up=(nrm[:,1]/(np.linalg.norm(nrm,axis=1)+1e-9))>0.75; ys.append(T[up][:,:,1].ravel())
ref=float(np.median(np.concatenate(ys))); y0=ref-4.0; NB=int(10.0/BIN)
occ=np.zeros((H,W,NB),bool); upf=np.zeros((H,W,NB),bool)
for T,f in parts:
    nrm=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); up=(nrm[:,1]/(np.linalg.norm(nrm,axis=1)+1e-9))>0.75
    for S,ix,iz in samples(T):
        b=np.floor((S[:,1]-y0)/BIN).astype(int); k=(b>=0)&(b<NB); occ[iz[k],ix[k],b[k]]=True
    if not f:
        for S,ix,iz in samples(T[up]):
            b=np.floor((S[:,1]-y0)/BIN).astype(int); k=(b>=0)&(b<NB); upf[iz[k],ix[k],b[k]]=True
# clear column above each floor bin: no geometry from +0.3 m to +1.75 m
cs=np.concatenate([np.zeros((H,W,1),np.int32),np.cumsum(occ,axis=2,dtype=np.int32)],axis=2)
lo,hi=3,18
cnt=np.zeros((H,W,NB),np.int32); idx=np.arange(NB)
a=np.clip(idx+lo,0,NB); b2=np.clip(idx+hi,0,NB); cnt=cs[:,:,b2]-cs[:,:,a]
cand=upf&(cnt==0)
rb=int((ref-y0)/BIN)
import os
if os.environ.get('DBG'):
    dx,dz=[float(v) for v in os.environ['DBG'].split(',')]; ix=int((dx-xmin)/res); iz=int((dz-zmin)/res)
    print('DBG cell',ix,iz,'occ bins',[round(y0+b*BIN,2) for b in np.nonzero(occ[iz,ix])[0]],'up',[round(y0+b*BIN,2) for b in np.nonzero(upf[iz,ix])[0]],'cand',[round(y0+b*BIN,2) for b in np.nonzero(cand[iz,ix])[0]])
# one connected walking surface grown from the spawn: steps of at most 0.5 m between neighbouring cells
from collections import deque
seed=[float(v) for v in sys.argv[3].split(',')] if len(sys.argv)>3 else None
sx=int((seed[0]-xmin)/res) if seed else W//2; sz=int((seed[1]-zmin)/res) if seed else H//2
cb={}
nz=np.nonzero(cand)
for z_,x_,b_ in zip(*nz): cb.setdefault(z_*W+x_,[]).append(b_)
def grow(c0,b0):
    best=np.full(H*W,-1,np.int32); best[c0]=b0; q=deque([c0])
    while q:
        c=q.popleft(); z_,x_=divmod(c,W); bc=best[c]
        for dz in (-1,0,1):
            for dx in (-1,0,1):
                if not dz and not dx: continue
                Z=z_+dz; X=x_+dx
                if Z<0 or X<0 or Z>=H or X>=W: continue
                n=Z*W+X
                if best[n]>=0 or n not in cb: continue
                opts=[v for v in cb[n] if abs(v-bc)<=STEP]
                if not opts: continue
                best[n]=min(opts,key=lambda v:abs(v-bc)); q.append(n)
    return best
STEP=5
best=np.full(H*W,-1,np.int32); q=deque()
for c,bl in cb.items():
    near=[v for v in bl if abs(v-rb)<=6]
    if near: best[c]=min(near,key=lambda v:abs(v-rb)); q.append(c)
while q:
    c=q.popleft(); z_,x_=divmod(c,W); bc=best[c]
    for dz in (-1,0,1):
        for dx in (-1,0,1):
            if not dz and not dx: continue
            Z=z_+dz; X=x_+dx
            if Z<0 or X<0 or Z>=H or X>=W: continue
            n=Z*W+X
            if best[n]>=0 or n not in cb: continue
            opts=[v for v in cb[n] if abs(v-bc)<=STEP]
            if not opts: continue
            best[n]=min(opts,key=lambda v:abs(v-bc)); q.append(n)
best=best.reshape(H,W); walk=best>=0
ground=np.where(walk, y0+(best+0.5)*BIN, np.nan).astype(np.float32)
# non-walkable cells: lowest non-furniture floor near ref (so feet/ground lookups stay sane)
d2=np.abs(idx-rb)[None,None,:]+np.where(upf,0,10**6); b3=np.argmin(d2,axis=2); g3=np.where(upf[np.arange(H)[:,None],np.arange(W)[None,:],b3], y0+(b3+0.5)*BIN, np.nan)
ground=np.where(np.isnan(ground),g3,ground); fill=float(np.nanmedian(ground)); ground=np.where(np.isnan(ground),fill,ground).astype(np.float32)
# body radius ~0.35 m: pad blocked cells by one cell
# no extra padding: any cell touched by geometry is already blocked, and bodies collide for real
#walk&=~binary_dilation(~walk,iterations=1)
open(out+"/nav.bin","wb").write(ground.tobytes()+walk.astype(np.uint8).tobytes()); json.dump({"xmin":float(xmin),"zmin":float(zmin),"res":res,"W":W,"H":H},open(out+"/nav.json","w"))
print(src,"grid",W,H,"ref",round(ref,2),"walkable",round(float(walk.mean()),3))
