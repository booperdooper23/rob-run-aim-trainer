import UnityPy, sys, collections
env=UnityPy.load(sys.argv[1]); c=collections.Counter(); names=collections.defaultdict(list)
for o in env.objects:
    c[o.type.name]+=1
    if o.type.name in ("TextAsset","MonoBehaviour","AudioClip") and len(names[o.type.name])<40:
        try: names[o.type.name].append(o.read().m_Name)
        except Exception: pass
print(dict(c)); [print(k, v) for k,v in names.items()]
