import re
import UnityPy, json
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load("/home/claude/b/character_assets_.bundle")
for o in env.objects:
    if o.type.name=="Transform":
        t=o.read(); go=t.m_GameObject.read()
        if go.m_Name in("PlayerCameraRoot","LookRotationTarget","PlayerCameraRootCloseToGround","WeaponParent","Player_Man"):
            p=t.m_LocalPosition; print(go.m_Name, round(p.x,3),round(p.y,3),round(p.z,3))
    if o.type.name=="MonoBehaviour":
        try: tt=o.read_typetree()
        except Exception: continue
        s=json.dumps(tt)
        if re.search(r'(?i)shoulder|cameradistance|CameraSide|VerticalArmLength',s): print("MB", tt.get('m_Name'), s[:600])
import re
