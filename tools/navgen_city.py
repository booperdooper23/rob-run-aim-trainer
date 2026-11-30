# nav grid for a city zone export: ground = lowest upward-facing surface per 1 m cell, obstacles = solid geometry at body height
import json, numpy as np, re, sys
from scipy.ndimage import binary_dilation
src=sys.argv[1]; out=sys.argv[2]; res=1.0
J=json.load(open(src+"/scene.json")); B=open(src+"/scene.bin","rb").read()
VEG=re.compile(r'(?i)door|bush|grass|shrub|plant|weed|wire|decal|cracks|patch|cable|rope|leaf|leaves|sand_|dune|glass|blob')
tris=[]; mname={}
for p in J["parts"]:
    m=p["mat"]
    P=np.frombuffer(B,np.float32,p["p"][1],p["p"][0]).reshape(-1,3); I=np.frombuffer(B,np.uint32,p["i"][1],p["i"][0]).reshape(-1,3)
    T=P[I]; tris.append((T, bool(m.get("transparent") or VEG.search(m["name"])))); mname[id(T)]=m["name"]
allP=np.concatenate([t[0].reshape(-1,3) for t in tris])
xmin=float(np.floor(allP[:,0].min())); zmin=float(np.floor(allP[:,2].min())); W=int(np.ceil(allP[:,0].max()-xmin))+1; H=int(np.ceil(allP[:,2].max()-zmin))+1
ground=np.full((H,W),np.inf,np.float32)
def samples(T):
    ext=np.max(np.linalg.norm(T-T[:,[1,2,0]],axis=2),axis=1); n=np.clip(np.ceil(ext/0.5),1,60).astype(int)
    for k in np.unique(n):
        sel=T[n==k]; u=[];v=[]
        for i in range(k+1):
            for j in range(k+1-i): u.append(i/k); v.append(j/k)
        u=np.array(u); v=np.array(v); w=1-u-v
        S=(sel[:,0,None,:]*w[None,:,None]+sel[:,1,None,:]*u[None,:,None]+sel[:,2,None,:]*v[None,:,None]).reshape(-1,3)
        ix=np.floor((S[:,0]-xmin)/res).astype(int); iz=np.floor((S[:,2]-zmin)/res).astype(int); ok=(ix>=0)&(iz>=0)&(ix<W)&(iz<H)
        yield S[ok],ix[ok],iz[ok]
for T,veg in tris:
    if veg: continue
    nrm=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ln=np.linalg.norm(nrm,axis=1)+1e-9; up=np.abs(nrm[:,1]/ln)>0.75
    for S,ix,iz in samples(T[up]): np.minimum.at(ground,(iz,ix),S[:,1].astype(np.float32))
# ignore basements/vaults below street level: lowest surface no more than 1.5 m under the typical street height
ref=float(np.median(ground[np.isfinite(ground)])); gmax=np.full((H,W),-np.inf,np.float32)
FURN=re.compile(r'(?i)table|desk|counter|chair|sofa|couch|bench|bed|shelf|box|crate|car_|vehicle|pallet|cabinet|plant|pot|lamp|glass|stool|seat|props|trash|barrel|locker|fridge|tv|monitor|computer|bin')
for T,veg in tris:
    if veg: continue
    nrm=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ln=np.linalg.norm(nrm,axis=1)+1e-9; up=(nrm[:,1]/ln)>0.75
    if FURN.search(mname[id(T)]): continue
    for S,ix,iz in samples(T[up]):
        k=(S[:,1]>ref-1.5)&(S[:,1]<ref+2.5); np.maximum.at(gmax,(iz[k],ix[k]),S[k,1].astype(np.float32))
ground=np.where(np.isfinite(gmax),gmax,np.inf).astype(np.float32); has=np.isfinite(ground); g2=ground.copy(); g2[~has]=np.nanmin(np.where(has,ground,np.nan)) if has.any() else 0
obst=np.zeros((H,W),bool)
for T,veg in tris:
    if veg: continue
    nrm=np.cross(T[:,1]-T[:,0],T[:,2]-T[:,0]); ln=np.linalg.norm(nrm,axis=1)+1e-9; wall=np.abs(nrm[:,1]/ln)<0.6
    for S,ix,iz in samples(T[wall]):
        rel=S[:,1]-g2[iz,ix]; band=(rel>0.3)&(rel<1.7); obst[iz[band],ix[band]]=True
walk=has&(~obst); walk&=~binary_dilation(obst,iterations=1)
open(out+"/nav.bin","wb").write(g2.astype(np.float32).tobytes()+walk.astype(np.uint8).tobytes()); json.dump({"xmin":xmin,"zmin":zmin,"res":res,"W":W,"H":H},open(out+"/nav.json","w"))
print("grid",W,H,"walkable",walk.mean().round(3))
