import UnityPy, sys, json
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env = UnityPy.load(sys.argv[1])
out={}
for o in env.objects:
    if o.type.name!="MonoBehaviour": continue
    try:
        t=o.read_typetree()
        out[str(o.path_id)]=t
    except Exception as e:
        out[str(o.path_id)]={"ERR":str(e)[:100]}
json.dump(out, open(sys.argv[2],"w"), default=str)
print(len(out))
