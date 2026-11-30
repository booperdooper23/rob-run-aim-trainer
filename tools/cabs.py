import UnityPy, sys, os, json
m={}
for p in sys.argv[1:]:
    env=UnityPy.load(p)
    for name,f in env.files.items():
        cabs=[k for k in getattr(f,'files',{}).keys()] if hasattr(f,'files') else []
        for c in cabs: m[c.lower()]=os.path.basename(p)
print(json.dumps(m,indent=0))
