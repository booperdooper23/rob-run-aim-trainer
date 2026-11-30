# merge city backdrop quadrants into one scene, one part per (material, zone-mask)
import json, numpy as np, sys, os, shutil, io
srcs=sys.argv[1:-1]; out=sys.argv[-1]; os.makedirs(out+"/tex",exist_ok=True)
G={}
def ren(v,T,q):
    if isinstance(v,str): return q+v if v in T else v
    if isinstance(v,list): return [ren(x,T,q) for x in v]
    if isinstance(v,dict): return {k:ren(x,T,q) for k,x in v.items()}
    return v
for qi,s in enumerate(srcs):
    q=f"q{qi}_"; T=set(os.listdir(s+"/tex"))
    J=json.load(open(s+"/scene.json")); B=open(s+"/scene.bin","rb").read()
    for p in J["parts"]:
        p["mat"]=ren(p["mat"],T,q)
        k=(json.dumps(p["mat"],sort_keys=True), p["door"])
        g=G.setdefault(k,{"mat":p["mat"],"door":p["door"],"p":[],"n":[],"u":[],"i":[],"off":0})
        P=np.frombuffer(B,np.float32,p["p"][1],p["p"][0]).reshape(-1,3); N=np.frombuffer(B,np.float32,p["n"][1],p["n"][0]); U=np.frombuffer(B,np.float32,p["u"][1],p["u"][0]); I=np.frombuffer(B,np.uint32,p["i"][1],p["i"][0])
        g["p"].append(P); g["n"].append(N); g["u"].append(U); g["i"].append(I+g["off"]); g["off"]+=len(P)
    for fn in os.listdir(s+"/tex"):
        shutil.copy(s+"/tex/"+fn, out+"/tex/"+q+fn)
bin_=io.BytesIO(); parts=[]
def put(a,dt):
    a=np.ascontiguousarray(a,dtype=dt); off=bin_.tell(); bin_.write(a.tobytes()); bin_.write(b"\0"*((-bin_.tell())%4)); return [off,a.size]
MINT=int(os.environ.get("MINT","0"))
for g in G.values():
    if sum(len(x) for x in g["i"])//3<MINT: continue
    I=np.concatenate(g["i"]); parts.append(dict(door=g["door"],mat=g["mat"],p=put(np.concatenate(g["p"]),np.float32),n=put(np.concatenate(g["n"]),np.float32),u=put(np.concatenate(g["u"]),np.float32),i=put(I,np.uint32),tris=len(I)//3))
open(out+"/scene.bin","wb").write(bin_.getvalue()); json.dump(dict(parts=parts,doors=[],region=[-3000,3000,-3000,3000]),open(out+"/scene.json","w"))
print("parts",len(parts),"tris",sum(p["tris"] for p in parts),"MB",round(bin_.tell()/1e6,1))
