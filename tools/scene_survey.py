import UnityPy, sys, json, re, collections
import numpy as np
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
def quat_mat(q):
    x,y,z,w=q.x,q.y,q.z,q.w
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def trs(t):
    m=np.eye(4); m[:3,:3]=quat_mat(t.m_LocalRotation)@np.diag([t.m_LocalScale.x,t.m_LocalScale.y,t.m_LocalScale.z]); m[:3,3]=[t.m_LocalPosition.x,t.m_LocalPosition.y,t.m_LocalPosition.z]; return m
env=UnityPy.load(*sys.argv[1].split("|"))
roots=[]
for o in env.objects:
    if o.type.name=="Transform":
        t=o.read()
        if not t.m_Father or t.m_Father.path_id==0: roots.append(t)
print("roots",len(roots))
pts=[]; names=collections.Counter(); rootnames=[]
def walk(t,M,depth,rootname):
    go=t.m_GameObject.read(); M=M@trs(t)
    if not go.m_IsActive: return
    has=False
    for c in go.m_Components:
        try:
            if c.type.name=="MeshRenderer": has=True
        except Exception: pass
    if has: pts.append((M[0,3],M[1,3],M[2,3],rootname)); names[re.sub(r'[_ ]?\(?\d+\)?$','',go.m_Name)]+=1
    for ch in t.m_Children: walk(ch.read(),M,depth+1,rootname)
for r in roots:
    nm=r.m_GameObject.read().m_Name; rootnames.append(nm); walk(r,np.eye(4),0,nm)
print("renderers",len(pts))
print("root names", collections.Counter(rootnames).most_common(40))
print("top meshes", names.most_common(60))
P=np.array([p[:3] for p in pts]); print("bounds", P.min(0).round(1), P.max(0).round(1))
np.save(sys.argv[2], P)
