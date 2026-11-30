# Export a Unity prefab hierarchy (static meshes) into a compact JSON model for three.js.
import UnityPy, sys, json, base64, io, re, math
import numpy as np
from UnityPy.helpers import TypeTreeHelper
from UnityPy.helpers.MeshHelper import MeshHandler
TypeTreeHelper.read_typetree_boost = False

def quat_mat(q):
    x,y,z,w=q.x,q.y,q.z,q.w
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def trs(t):
    m=np.eye(4); R=quat_mat(t.m_LocalRotation); S=np.diag([t.m_LocalScale.x,t.m_LocalScale.y,t.m_LocalScale.z])
    m[:3,:3]=R@S; m[:3,3]=[t.m_LocalPosition.x,t.m_LocalPosition.y,t.m_LocalPosition.z]; return m

_ENV={}
def export(env_files, root_name, lod_pref, tex_size, skip=r'(?i)collider|shadow|blob|skincenter', name_skip=None):
    key=tuple(env_files)
    if key not in _ENV: _ENV.clear(); _ENV[key]=UnityPy.load(*env_files)
    env=_ENV[key]
    tr_by_go={}
    root=None
    for o in env.objects:
        if o.type.name=="Transform":
            t=o.read(); go=t.m_GameObject.read()
            if go.m_Name==root_name and (not t.m_Father or t.m_Father.path_id==0): root=t
    assert root, root_name
    groups={}  # material key -> lists
    mats={}; textures=[]; texidx={}
    def tex_of(mat):
        try:
            for k,v in mat.m_SavedProperties.m_TexEnvs:
                if k in ("_BaseMap","_MainTex","_BaseColorMap") and v.m_Texture.path_id:
                    tx=v.m_Texture.read()
                    if tx.m_PathID if hasattr(tx,'m_PathID') else False: pass
                    key=v.m_Texture.path_id
                    if key not in texidx:
                        img=tx.image.convert("RGBA")
                        has_alpha = np.array(img)[:,:,3].min()<250
                        img.thumbnail((tex_size,tex_size))
                        b=io.BytesIO()
                        if has_alpha: img.save(b,"PNG"); uri="data:image/png;base64,"
                        else: img.convert("RGB").save(b,"JPEG",quality=82); uri="data:image/jpeg;base64,"
                        texidx[key]=len(textures); textures.append(uri+base64.b64encode(b.getvalue()).decode())
                    return texidx[key]
        except Exception as e: print("tex err",e, file=sys.stderr)
        return None
    def color_of(mat):
        try:
            for k,v in mat.m_SavedProperties.m_Colors:
                if k in ("_BaseColor","_Color"): return [v.r,v.g,v.b,v.a]
        except Exception: pass
        return [1,1,1,1]
    def walk(t, parent, mag=False):
        go=t.m_GameObject.read()
        mag = mag or go.m_Name=="Magazine"
        if not go.m_IsActive: return
        if re.search(skip, go.m_Name): return
        M=parent@trs(t)
        lod=re.search(r'_LOD(\d)$',go.m_Name)
        ok = (lod is None) or int(lod.group(1))==lod_pref
        if name_skip and re.search(name_skip, go.m_Name): ok=False
        mf=mr=None
        for c in go.m_Components:
            ptr=c.component if hasattr(c,'component') else c
            try:
                tn=ptr.type.name
            except Exception:
                try: tn=ptr.read().__class__.__name__
                except Exception: continue
            if tn=="MeshFilter": mf=ptr.read()
            elif tn=="MeshRenderer": mr=ptr.read()
        if ok and mf and mr and mf.m_Mesh.path_id and getattr(mr,'m_Enabled',1):
            try: mesh=mf.m_Mesh.read()
            except Exception as e:
                print("  skip mesh on",go.m_Name,str(e)[:60], file=sys.stderr); mesh=None
        if ok and mf and mr and mf.m_Mesh.path_id and getattr(mr,'m_Enabled',1) and mesh is not None:
            h=MeshHandler(mesh); h.process()
            def arr(a,nv):
                a=np.array(a,dtype=np.float64)
                if a.ndim==2: return a
                return a.reshape(nv,-1)
            V=arr(h.m_Vertices, h.m_VertexCount)[:,:3]
            nv=len(V)
            N=arr(h.m_Normals,nv)[:,:3] if h.m_Normals is not None and len(h.m_Normals) else None
            UV=arr(h.m_UV0,nv)[:,:2] if h.m_UV0 is not None and len(h.m_UV0) else np.zeros((nv,2))
            Vw=(M@np.c_[V,np.ones(len(V))].T).T[:,:3]
            Nw=(np.linalg.inv(M[:3,:3]).T@N.T).T if N is not None else None
            if Nw is not None: Nw/=np.linalg.norm(Nw,axis=1,keepdims=True)+1e-9
            tris=h.get_triangles()
            for si,sub in enumerate(tris):
                if si>=len(mr.m_Materials): break
                mp=mr.m_Materials[si]
                if not mp.path_id: continue
                try: mat=mp.read()
                except Exception as e:
                    print("  skip mat",str(e)[:60], file=sys.stderr); continue
                key=mp.path_id
                if key not in mats:
                    nm=mat.m_Name.lower()
                    mats[key]=dict(name=mat.m_Name, tex=tex_of(mat), color=color_of(mat), glass=bool(re.search(r'glass|window|light',nm)))
                idx=np.array(sub,dtype=np.int64).reshape(-1,3)
                if np.linalg.det(M[:3,:3])<0: idx=idx[:,[0,2,1]] # mirrored parts (e.g. right-hand doors) keep outward faces
                g=groups.setdefault((key,mag),{"p":[],"n":[],"u":[],"i":[],"off":0})
                g["p"].append(Vw); g["n"].append(Nw if Nw is not None else np.zeros_like(Vw)); g["u"].append(UV); g["i"].append(idx+g["off"]); g["off"]+=len(Vw)
        for ch in t.m_Children: walk(ch.read(), M, mag)
    walk(root, np.eye(4))
    out={"textures":textures,"parts":[]}
    b64=lambda a,dt: base64.b64encode(np.ascontiguousarray(a,dtype=dt).tobytes()).decode()
    allp=np.concatenate([np.concatenate(g["p"]) for g in groups.values()])
    for key,g in groups.items():
        P=np.concatenate(g["p"]); Nn=np.concatenate(g["n"]); U=np.concatenate(g["u"]); I=np.concatenate(g["i"])
        P[:,0]*=-1; Nn[:,0]*=-1; I=I[:,[0,2,1]]   # Unity LH -> three RH
        U=U.copy(); U[:,1]=U[:,1]
        m=dict(mats[key[0]]); m["mag"]=key[1]
        out["parts"].append(dict(mat=m, p=b64(P,np.float32), n=b64(Nn,np.float32), u=b64(U,np.float32), i=b64(I.ravel(),np.uint32 if len(P)>65535 else np.uint16), big=len(P)>65535, tris=len(I)))
    mn=allp.min(0); mx=allp.max(0); mn[0],mx[0]=-mx[0],-mn[0]
    out["bbox"]=[mn.tolist(),mx.tolist()]
    return out

if __name__=="__main__":
    files=sys.argv[1].split("|"); lod=int(sys.argv[3]); ts=int(sys.argv[4])
    for root,dst in zip(sys.argv[2].split(","), sys.argv[5].split(",")):
        try:
            o=export(files, root, lod, ts)
            json.dump(o, open(dst,"w"))
            print(dst, "parts",len(o["parts"]), "tris",sum(p["tris"] for p in o["parts"]), "bbox",[[round(x,2) for x in v] for v in o["bbox"]], "mats",[p["mat"]["name"] for p in o["parts"]], flush=True)
        except Exception as e: print("FAIL",root,e, flush=True)
