import UnityPy, sys, json
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
env=UnityPy.load(sys.argv[1])
for o in env.objects:
    if o.type.name=="MonoBehaviour":
        raw=o.get_raw_data() if hasattr(o,'get_raw_data') else o.raw_data
        print("raw", len(raw))
        i=raw.find(b"BKHD"); print("BKHD at", i)
        open(sys.argv[2],"wb").write(raw[i:])
