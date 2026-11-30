import UnityPy, json, re, sys
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
for p in sys.argv[1:]:
    env=UnityPy.load(p)
    for o in env.objects:
        if o.type.name=="MonoBehaviour":
            try: tt=o.read_typetree()
            except Exception: continue
            s=json.dumps(tt)
            if re.search(r'CameraDistance|VerticalArmLength|m_Lens|FieldOfView',s):
                try: gname=o.read().m_GameObject.read().m_Name
                except Exception: gname='?'
                print(p.split('/')[-1], gname, re.sub(r'\s+',' ',s)[:900]); print()
