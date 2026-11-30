import UnityPy, sys, zlib
from UnityPy.helpers import TypeTreeHelper
from UnityPy.helpers.MeshHelper import MeshHandler
TypeTreeHelper.read_typetree_boost = False
D=sys.argv[1]
env=UnityPy.load(D+"/character_assets_.bundle", D+"/character-separeted_assets_assets_scriptableobjects_skincenter_customizercontent_characterbodiesviewdescription_body_5_type_1_paint_1.asset.bundle", D+"/character-separeted_assets_assets_scriptableobjects_skincenter_customizercontent_characterheadsviewdescription_head_1.asset.bundle")
root=None; anim=None
for o in env.objects:
    if o.type.name=="Transform":
        t=o.read(); go=t.m_GameObject.read()
        if go.m_Name=="Player_Man" and (not t.m_Father or t.m_Father.path_id==0): root=t
print("root",root is not None)
trs=[]
def walk(t,path,parent):
    i=len(trs); go=t.m_GameObject.read(); trs.append((path,t,parent,go))
    for c in go.m_Components:
        try:
            if c.type.name=="Animator": print("ANIMATOR at", path)
        except Exception: pass
    for ch in t.m_Children:
        c=ch.read(); walk(c, (path+"/" if path else "")+c.m_GameObject.read().m_Name, i)
walk(root,"",-1)
print("transforms",len(trs))
for p,_,_,_ in trs[:12]: print(" ",p)
meshes={}
for o in env.objects:
    if o.type.name=="Mesh":
        n=o.read().m_Name
        if n in("m_body05_type01_lod1","m_head01_lod1","m_body02_type01_lod1"): meshes[n]=o.read()
print(list(meshes))
m=meshes.get("m_body05_type01_lod1")
hashes=m.m_BoneNameHashes
print("nhash",len(hashes), hashes[:5])
cands={}
for p,_,_,go in trs:
    for variant in (p, p.split("/",1)[1] if "/" in p else p, go.m_Name):
        cands.setdefault(zlib.crc32(variant.encode())&0xffffffff,[]).append(variant)
hit=sum(1 for h in hashes if h in cands); print("matched",hit,"of",len(hashes)); print([cands.get(h,['?'])[0] for h in hashes[:6]])
h=MeshHandler(m); h.process()
print([a for a in dir(h) if not a.startswith('_')])
print("bw", type(h.m_BoneWeights), (h.m_BoneWeights[:2] if h.m_BoneWeights is not None else None), "bind", len(m.m_BindPose))
