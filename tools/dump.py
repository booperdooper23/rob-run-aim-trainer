import UnityPy, sys, json, re
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env = UnityPy.load(sys.argv[1])
out={}
for o in env.objects:
    if o.type.name!="MonoBehaviour": continue
    try:
        d=o.read(check_read=False); n=d.m_Name
    except: continue
    if re.search(sys.argv[2], n):
        try:
            t=o.read_typetree()
            out[n]=t
        except Exception as e:
            out[n]="ERR "+str(e)
json.dump(out, open(sys.argv[3],"w"), indent=1, default=str)
print(len(out))
