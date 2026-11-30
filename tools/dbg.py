import UnityPy, sys, zlib
from UnityPy.helpers import TypeTreeHelper
from UnityPy.helpers.MeshHelper import MeshHandler
TypeTreeHelper.read_typetree_boost = False
D=sys.argv[1]
env=UnityPy.load(D+"/character_assets_.bundle", D+"/shared-characters_assets_all.bundle", D+"/character-separeted_assets_assets_scriptableobjects_skincenter_customizercontent_characterheadsviewdescription_head_1.asset.bundle")
for o in env.objects:
    if o.type.name=="Mesh":
        m=o.read()
        if m.m_Name in ("m_head01_lod1","m_head01_eyebrows01_lod1"):
            h=MeshHandler(m); h.process()
            import numpy as np
            I=np.array(h.m_BoneIndices).reshape(-1,4)
            print(o.assets_file.name, m.m_Name, "bind",len(m.m_BindPose),"hash",len(m.m_BoneNameHashes),"maxidx",I.max(),"root",m.m_RootBoneNameHash, "verts",h.m_VertexCount)
for o in env.objects:
    if o.type.name=="SkinnedMeshRenderer":
        r=o.read(); n=r.m_GameObject.read().m_Name
        if n in("m_head_lod1","m_body_lod1"):
            print(n, [b.read().m_GameObject.read().m_Name for b in r.m_Bones][:12], len(r.m_Bones))
for o in env.objects:
    if o.type.name=="AnimationClip" and o.read().m_Name=="Man_Rifle_Jog_R":
        t=o.read_typetree()
        print([ (b['attribute'], b['path']) for b in t['m_ClipBindingConstant']['genericBindings'] if b['attribute']==1][:10])
        break
