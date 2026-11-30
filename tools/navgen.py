# nav grid: ground from the existing terrain grid, obstacles from all solid scene geometry at body height
import json, numpy as np, re, sys
src=sys.argv[1]; old=sys.argv[2]; out=sys.argv[3]
J=json.load(open(src+"/scene.json")); B=open(src+"/scene.bin","rb").read()
NJ=json.load(open(old+"/nav.json")); W,H,xmin,zmin,res=NJ["W"],NJ["H"],NJ["xmin"],NJ["zmin"],NJ["res"]
NB=open(old+"/nav.bin","rb").read(); ground=np.frombuffer(NB,np.float32,W*H).reshape(H,W).copy()
obst=np.zeros((H,W),bool)
VEG=re.compile(r'(?i)door|bush|grass|shrub|plant|weed|wire|decal|cracks|patch|cable|rope|leaf|leaves|terrain|sand_|dune')
for p in J["parts"]:
    m=p["mat"]
    if m.get("kind") in ("terrain",) or m.get("transparent") or VEG.search(m["name"]) or re.match(r'(?i)terrainLOD',m["name"]): continue
    P=np.frombuffer(B,np.float32,p["p"][1],p["p"][0]).reshape(-1,3); I=np.frombuffer(B,np.uint32,p["i"][1],p["i"][0]).reshape(-1,3)
    T=P[I]  # (n,3,3)
    # sample each triangle on a barycentric grid fine enough for 0.5 m
    ext=np.max(np.linalg.norm(T-T[:,[1,2,0]],axis=2),axis=1); n=np.clip(np.ceil(ext/0.5),1,40).astype(int)
    for k in np.unique(n):
        sel=T[n==k]; u=[];v=[]
        for i in range(k+1):
            for j in range(k+1-i): u.append(i/k); v.append(j/k)
        u=np.array(u); v=np.array(v); w=1-u-v
        S=sel[:,0,None,:]*w[None,:,None]+sel[:,1,None,:]*u[None,:,None]+sel[:,2,None,:]*v[None,:,None]
        S=S.reshape(-1,3); ix=np.floor((S[:,0]-xmin)/res).astype(int); iz=np.floor((S[:,2]-zmin)/res).astype(int)
        ok=(ix>=0)&(iz>=0)&(ix<W)&(iz<H); S,ix,iz=S[ok],ix[ok],iz[ok]
        rel=S[:,1]-ground[iz,ix]; band=(rel>0.3)&(rel<1.7)
        obst[iz[band],ix[band]]=True
# slope
gz,gx=np.gradient(ground,res); slope=np.hypot(gx,gz)
walk=(~obst)&(slope<0.75)
# keep 1 cell clearance around obstacles
from scipy.ndimage import binary_dilation
walk&=~binary_dilation(obst,iterations=1)
open(out+"/nav.bin","wb").write(ground.astype(np.float32).tobytes()+walk.astype(np.uint8).tobytes()); json.dump(NJ,open(out+"/nav.json","w"))
oldwalk=np.frombuffer(NB,np.uint8,W*H,W*H*4)
print("walkable", walk.mean().round(3), "old", (oldwalk==1).mean().round(3))
