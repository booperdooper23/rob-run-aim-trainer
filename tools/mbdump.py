import UnityPy, sys, json
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load(*sys.argv[1:])
for o in env.objects:
    if o.type.name in("MonoBehaviour","Material") and o.assets_file.name.lower()==env.files and False: pass
for f in env.files.values():
    pass
for o in env.objects:
    if o.type.name=="MonoBehaviour":
        try: print(json.dumps(o.read_typetree(),default=str)[:2500]); break
        except Exception as e: print(e)
for o in env.objects:
    if o.type.name=="Material":
        m=o.read(); print("MAT", m.m_Name, [(k, v.m_Texture.path_id, v.m_Texture.file_id) for k,v in m.m_SavedProperties.m_TexEnvs if v.m_Texture.path_id][:6])
