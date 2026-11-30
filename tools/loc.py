import UnityPy, sys, json
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
out={}
for p in sys.argv[1:-1]:
    env=UnityPy.load(p)
    for o in env.objects:
        if o.type.name=="MonoBehaviour":
            try: t=o.read_typetree(); out[str(o.path_id)]=t
            except Exception as e: pass
json.dump(out,open(sys.argv[-1],'w'),default=str)
print(len(out))
