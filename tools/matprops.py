import UnityPy, sys
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load(*sys.argv[1].split("|"))
want=set(sys.argv[2].split(","))
for o in env.objects:
    if o.type.name=="Material":
        try: m=o.read()
        except Exception: continue
        if m.m_Name in want:
            want.discard(m.m_Name)
            print("==",m.m_Name, "shader:", m.m_Shader.read().m_ParsedForm.m_Name if m.m_Shader.path_id else None)
            print("  tex:",[(k, v.m_Texture.path_id!=0, (v.m_Scale.x,v.m_Scale.y)) for k,v in m.m_SavedProperties.m_TexEnvs if v.m_Texture.path_id])
            print("  kw:", getattr(m,'m_ValidKeywords',None))
for o in env.objects:
    if o.type.name=="Material":
        try: m=o.read()
        except Exception: continue
        if m.m_Name in ("DesertTerrain","SettlementTerrainBlend_03","DesertRocksSandstone"):
            print("##",m.m_Name); print(" floats", [(k,round(v,3)) for k,v in m.m_SavedProperties.m_Floats if 'Layer' in k or 'Tiling' in k or 'Scale' in k or 'Height' in k or 'Blend' in k][:60])
            print(" colors", [(k,(round(v.r,3),round(v.g,3),round(v.b,3),round(v.a,3))) for k,v in m.m_SavedProperties.m_Colors][:40])
