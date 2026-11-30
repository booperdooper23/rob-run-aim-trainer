import UnityPy, sys, json
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load(sys.argv[1])
n=0
for o in env.objects:
    if o.type.name=="AnimationClip":
        t=o.read_typetree()
        if t['m_Name'] in sys.argv[2:]:
            mc=t['m_MuscleClip']; cl=mc['m_Clip']['data']
            gb=t['m_ClipBindingConstant']['genericBindings']
            print(t['m_Name'], 'legacy',t['m_Legacy'], 'compressed',t['m_Compressed'], 'nbind',len(gb), 'types',sorted(set((b['typeID'],b['attribute'],b['customType']) for b in gb))[:12])
            print(' streamed',len(cl['m_StreamedClip']['data']),'dense',cl['m_DenseClip']['m_FrameCount'],cl['m_DenseClip']['m_CurveCount'],'const',len(cl['m_ConstantClip']['data']))
            print(' keys', list(mc.keys()))
    if o.type.name=="Avatar":
        a=o.read_typetree(); print("AVATAR",a['m_Name'], list(a['m_Avatar'].keys()), len(a['m_TOS']))
