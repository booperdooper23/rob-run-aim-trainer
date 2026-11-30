import UnityPy, sys, collections
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load(sys.argv[1])
c=collections.Counter(); meshes=[]; tex=[]; sprites=[]
for o in env.objects:
    c[o.type.name]+=1
    try:
        if o.type.name=="Mesh":
            d=o.read(); meshes.append((d.m_Name, getattr(d,'m_VertexCount',0) or len(d.m_Vertices or [])//3))
        elif o.type.name=="Texture2D":
            d=o.read(); tex.append((d.m_Name,d.m_Width,d.m_Height))
        elif o.type.name=="Sprite":
            sprites.append(o.read().m_Name)
    except Exception as e: meshes.append(("ERR",str(e)[:60]))
print(dict(c)); print("MESH",meshes[:60]); print("TEX",tex[:60]); print("SPR",len(sprites),sprites[:80])
