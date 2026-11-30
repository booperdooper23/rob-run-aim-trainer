import UnityPy, sys
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load(sys.argv[1])
def path(t):
    names=[]
    while t:
        names.append(t.m_GameObject.read().m_Name)
        t=t.m_Father.read() if t.m_Father and t.m_Father.path_id else None
    return "/".join(reversed(names))
seen=0
for o in env.objects:
    if o.type.name=="SkinnedMeshRenderer":
        s=o.read(); go=s.m_GameObject.read()
        tr=[c for c in go.m_Components]; 
        t=go.m_Transform.read() if hasattr(go,'m_Transform') else None
        try: mesh=s.m_Mesh.read().m_Name if s.m_Mesh.path_id else None
        except Exception: mesh="EXT"
        print(go.m_Name, mesh, len(s.m_Bones), path(t) if t else '')
        if seen<1 and len(s.m_Bones)>40:
            seen+=1
            for b in s.m_Bones[:80]: print("   ", path(b.read()))
