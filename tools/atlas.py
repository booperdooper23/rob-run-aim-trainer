import UnityPy, sys, os
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load(sys.argv[1]); out=sys.argv[2]; os.makedirs(out,exist_ok=True)
texs={}
for o in env.objects:
    if o.type.name=="Texture2D": texs[o.path_id]=o.read().image
for o in env.objects:
    if o.type.name=="SpriteAtlas":
        t=o.read_typetree()
        names=t['m_PackedSpriteNamesToIndex']; rd=t['m_RenderDataMap']
        print(len(names), len(rd), names[:20])
        for i,(key,data) in enumerate(rd):
            if i>=len(names): break
            img=texs[data['texture']['m_PathID']]; r=data['textureRect']
            H=img.height
            crop=img.crop((int(r['x']), int(H-r['y']-r['height']), int(r['x']+r['width']), int(H-r['y'])))
            crop.save(f"{out}/{names[i]}.png")
