import UnityPy, json
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load("/home/claude/b/character_assets_.bundle")
def path(t):
    n=[]
    while t:
        n.append(t.m_GameObject.read().m_Name); t=t.m_Father.read() if t.m_Father and t.m_Father.path_id else None
    return "/".join(reversed(n))
out=[]
for o in env.objects:
    if o.type.name in("CapsuleCollider","SphereCollider","BoxCollider"):
        tt=o.read_typetree(); c=o.read(); go=c.m_GameObject.read(); t=go.m_Transform.read() if hasattr(go,'m_Transform') else None
        if t is None:
            for comp in go.m_Components:
                try:
                    if comp.type.name=="Transform": t=comp.read()
                except Exception: pass
        p=path(t)
        d={k:v for k,v in tt.items() if k not in('m_GameObject','m_Material','m_IncludeLayers','m_ExcludeLayers')}
        d['type']=o.type.name; d['path']=p; d['layer']=go.m_Layer
        out.append(d); print(o.type.name, p, {k:d[k] for k in d if k in('m_Center','m_Radius','m_Height','m_Size','m_Direction','m_IsTrigger','m_Enabled','layer')})
json.dump(out,open('/home/claude/models/colliders.json','w'),default=str)
