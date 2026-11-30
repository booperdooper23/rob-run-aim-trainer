import UnityPy, sys, collections
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env = UnityPy.load(sys.argv[1])
c = collections.Counter()
names=[]
for o in env.objects:
    c[o.type.name]+=1
    if o.type.name=="MonoBehaviour":
        try:
            d=o.read(check_read=False)
            names.append(d.m_Name)
        except Exception as e:
            names.append("ERR "+str(e)[:50])
print(c)
import re
w=[n for n in names if re.search(r'weap|recoil|gun|rifle|pistol|smg|shotgun|sniper|ammo|spread|sens|setting', n, re.I)]
print(len(names), len(w))
print("\n".join(sorted(set(w))[:400]))
