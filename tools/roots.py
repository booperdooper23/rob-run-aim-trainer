import UnityPy, sys
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load(sys.argv[1])
for o in env.objects:
    if o.type.name=="Transform":
        t=o.read()
        if not t.m_Father or t.m_Father.path_id==0:
            go=t.m_GameObject.read()
            print(o.path_id, go.m_Name, len(t.m_Children))
