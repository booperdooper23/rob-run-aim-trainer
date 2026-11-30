import UnityPy, sys, re
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
for p in sys.argv[1:]:
    env=UnityPy.load(p)
    for o in env.objects:
        t=o.type.name
        if t=="TextAsset":
            d=o.read(); s=d.m_Script if isinstance(d.m_Script,str) else d.m_Script.decode('utf8','ignore')
            if re.search(r'rc.?556|fire.?rate|rpm|recoil',s,re.I): print("TEXT",d.m_Name,len(s),s[:300].replace('\n',' '))
        elif t=="MonoBehaviour":
            try:
                tt=o.read_typetree(); s=str(tt)
            except Exception: continue
            if re.search(r'rc.?556|FireRate|ShotsPerMinute|RoundsPerMinute|ShotInterval',s,re.I): print("MB",tt.get('m_Name'),len(s),s[:300])
