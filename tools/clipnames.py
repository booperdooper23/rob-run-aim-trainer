import UnityPy, sys, re
env=UnityPy.load(sys.argv[1])
names=[]
for o in env.objects:
    if o.type.name=="AnimationClip":
        names.append(o.read().m_Name)
print(len(names)); print([n for n in names if re.search(sys.argv[2],n)])
