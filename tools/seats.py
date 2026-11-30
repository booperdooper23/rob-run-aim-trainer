import UnityPy, sys, re, json
import numpy as np
from UnityPy.helpers import TypeTreeHelper
TypeTreeHelper.read_typetree_boost = False
sys.path.insert(0,'/home/claude/scripts')
def quat_mat(q):
    x,y,z,w=q.x,q.y,q.z,q.w
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def trs(t):
    m=np.eye(4); m[:3,:3]=quat_mat(t.m_LocalRotation)@np.diag([t.m_LocalScale.x,t.m_LocalScale.y,t.m_LocalScale.z]); m[:3,3]=[t.m_LocalPosition.x,t.m_LocalPosition.y,t.m_LocalPosition.z]; return m
out={}
for spec in sys.argv[1:]:
    f,root=spec.split(":")
    env=UnityPy.load("/home/claude/b/"+f)
    r=None
    for o in env.objects:
        if o.type.name=="Transform":
            t=o.read(); go=t.m_GameObject.read()
            if go.m_Name==root and (not t.m_Father or t.m_Father.path_id==0): r=t
    seats=[]
    def walk(t,M,path):
        go=t.m_GameObject.read(); M=M@trs(t)
        if re.search(r'(?i)seat|driver|passenger|sit',go.m_Name): seats.append((path+"/"+go.m_Name, [round(-M[0,3],3),round(M[1,3],3),round(M[2,3],3)]))
        for c in t.m_Children: walk(c.read(),M,path+"/"+go.m_Name)
    walk(r,np.eye(4),"")
    feet={}
    for pth,pos in seats:
        m=re.search(r'Seat(\d)_(Left|Right)FootIKTarget$',pth)
        if m: feet.setdefault(int(m.group(1)),[]).append([float(v) for v in pos])
    out[root]={k:np.mean(v,axis=0).round(3).tolist() for k,v in sorted(feet.items())}
    print(root, out[root])
json.dump(out,open('/home/claude/models/seats.json','w'))
