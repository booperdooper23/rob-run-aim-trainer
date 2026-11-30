# Export a rectangular region of a Rob Run scene (static meshes) to a binary + JSON for three.js.
# usage: scene_export.py "bundle1|bundle2|..." xmin xmax zmin zmax out_dir [lod] [texsize]
import UnityPy, sys, json, re, os, io, struct, collections
import numpy as np
from UnityPy.helpers import TypeTreeHelper
from UnityPy.helpers.MeshHelper import MeshHandler
TypeTreeHelper.read_typetree_boost = False

files=sys.argv[1].split("|"); xmin,xmax,zmin,zmax=map(float,sys.argv[2:6]); out=sys.argv[6]
LOD=int(sys.argv[7]) if len(sys.argv)>7 else 1; TEX=int(sys.argv[8]) if len(sys.argv)>8 else 1024
os.makedirs(out+"/tex",exist_ok=True)
env=UnityPy.load(*files)
SKIP=re.compile(r'(?i)collider|shadowcaster|shadow_proxy|occluder|navmesh|_trigger|decal_proj|blocker_invis|_VFX|GodRays|lightprobe|reflectionprobe|camera')

def quat_mat(q):
    x,y,z,w=q.x,q.y,q.z,q.w
    return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def trs(t):
    m=np.eye(4); m[:3,:3]=quat_mat(t.m_LocalRotation)@np.diag([t.m_LocalScale.x,t.m_LocalScale.y,t.m_LocalScale.z]); m[:3,3]=[t.m_LocalPosition.x,t.m_LocalPosition.y,t.m_LocalPosition.z]; return m

meshcache={}
def get_mesh(ptr):
    key=(id(ptr.assetsfile) if hasattr(ptr,'assetsfile') else 0, ptr.file_id, ptr.path_id)
    if key in meshcache: return meshcache[key]
    try:
        mesh=ptr.read(); h=MeshHandler(mesh); h.process()
        nv=h.m_VertexCount
        def arr(a,k):
            if a is None or len(a)==0: return None
            a=np.array(a,dtype=np.float32); return a.reshape(nv,-1)[:,:k] if a.ndim==1 else a[:,:k]
        V=arr(h.m_Vertices,3); N=arr(h.m_Normals,3); U=arr(h.m_UV0,2); U1=arr(getattr(h,'m_UV1',None),2)
        subs=[np.array(s,dtype=np.int64).reshape(-1,3) for s in h.get_triangles()]
        r=(V,N,U,U1,subs,mesh.m_Name)
    except Exception as e:
        missing[str(e)[:80]]+=1; r=None
    meshcache[key]=r; return r
missing=collections.Counter()

textures={}; mats={}
def save_tex(texptr, alpha):
    key=(texptr.file_id,texptr.path_id, alpha)
    if key in textures: return textures[key]
    try:
        tx=texptr.read(); img=tx.image
        img=img.convert("RGBA" if alpha else "RGB")
        if max(img.size)>TEX: img.thumbnail((TEX,TEX))
        fn=f"t{len(textures)}."+("png" if alpha else "jpg")
        if alpha: img.save(out+"/tex/"+fn,"PNG",optimize=True)
        else: img.save(out+"/tex/"+fn,"JPEG",quality=85)
        textures[key]=fn
    except Exception as e:
        missing["tex:"+str(e)[:60]]+=1; textures[key]=None
    return textures[key]
def get_mat(ptr):
    key=(ptr.file_id,ptr.path_id)
    if key in mats: return mats[key]
    try:
        m=ptr.read()
        floats=dict(m.m_SavedProperties.m_Floats); cols=dict(m.m_SavedProperties.m_Colors)
        kw=" ".join(getattr(m,'m_ValidKeywords',[]) or []) + " " + str(getattr(m,'m_ShaderKeywords',''))
        cutout = floats.get("_AlphaClip",0)>0.5 or "ALPHATEST" in kw or "_ALPHATEST_ON" in kw or getattr(m,'m_CustomRenderQueue',-1) in range(2450,2500)
        transparent = floats.get("_Surface",0)>0.5 or getattr(m,'m_CustomRenderQueue',-1)>=3000
        tex=None
        for k,v in m.m_SavedProperties.m_TexEnvs:
            if k in ("_BaseMap","_MainTex","_BaseColorMap","_Albedo") and v.m_Texture.path_id:
                tex=save_tex(v.m_Texture, cutout or transparent);
                if tex:
                    tiling=[v.m_Scale.x,v.m_Scale.y]; break
        else: tiling=[1,1]
        c=cols.get("_BaseColor") or cols.get("_Color")
        color=[c.r,c.g,c.b,c.a] if c else [1,1,1,1]
        try: shader=m.m_Shader.read().m_ParsedForm.m_Name
        except Exception: shader=""
        r=dict(name=m.m_Name, tex=tex, color=color, cutout=bool(cutout), transparent=bool(transparent), tiling=tiling if tex else [1,1],
               glass=bool(re.search(r'(?i)glass|window',m.m_Name)), shader=shader)
        te=dict(m.m_SavedProperties.m_TexEnvs)
        if "Terrain" in shader:
            r["kind"]="rock" if "Rocks" in shader else "terrain"
            def T(k,alpha=False,size=None):
                v=te.get(k)
                if not v or not v.m_Texture.path_id: return None
                global TEX
                old=TEX; TEX=size or TEX; fn=save_tex(v.m_Texture, alpha); TEX=old; return fn
            r["splat"]=T("_SplatMap",True,2048)
            r["layers"]=[T(f"_Layer{i}BaseMap") for i in range(5)]
            r["layerTiling"]=[ (lambda c:[c.r,c.g])(cols[f"_Layer{i}TilingOffset"]) if f"_Layer{i}TilingOffset" in cols else [384,384] for i in range(5)]
            r["contrast"]=[floats.get(f"_Layer{i}Contrast",1.0) for i in range(5)]
            so=cols.get("_SplatMapWorldOffset"); ss=cols.get("_SplatMapWorldSize")
            r["splatOffset"]=[so.r,so.g] if so else [640,640]; r["splatSize"]=[ss.r,ss.g] if ss else [1280,1280]
            if r["kind"]=="rock": r["side"]=T("_Side1BaseMap"); r["side2"]=T("_Side2BaseMap")
        nm=te.get("_BumpMap")
        if nm and nm.m_Texture.path_id and r["tex"]:
            r["normal"]=save_tex(nm.m_Texture, False)
    except Exception as e:
        missing["mat:"+str(e)[:60]]+=1; r=dict(name="missing", tex=None, color=[0.6,0.6,0.6,1], cutout=False, transparent=False, tiling=[1,1], glass=False)
    mats[key]=r; return r

groups=collections.OrderedDict()   # matkey -> lists
nrend=0
def comp(go, name):
    for c in go.m_Components:
        try:
            if c.type.name==name: return c.read()
        except Exception: pass
    return None
STAT=collections.Counter(); SKIPN=collections.Counter(); FAILN=collections.Counter()
def walk(t, M, want=None):
    global nrend
    try: go=t.m_GameObject.read()
    except Exception: STAT['goerr']+=1; return
    if not go.m_IsActive: STAT['inactive']+=1; return
    if SKIP.search(go.m_Name): STAT['skipname']+=1; SKIPN[re.sub(r'[\d_ ()]+$','',go.m_Name)]+=1; return
    M=M@trs(t)
    lod=re.search(r'(?i)_LOD(\d)$',go.m_Name)
    ok=(lod is None) or int(lod.group(1))==(want if want is not None else LOD)
    if not ok: STAT['lodskip']+=1
    mr=comp(go,"MeshRenderer")
    sb=getattr(mr,'m_StaticBatchInfo',None) if mr is not None else None
    if sb is not None and getattr(sb,'subMeshCount',0)>0: STAT['staticbatch']+=1
    if mr is not None and ok and getattr(mr,'m_Enabled',1):
        mf=comp(go,"MeshFilter")
        if mf is not None and mf.m_Mesh.path_id:
            px,pz=M[0,3],M[2,3]
            Mm=M; mesh=get_mesh(mf.m_Mesh)
            if not mesh: STAT['meshfail']+=1; FAILN[go.m_Name]+=1
            if mesh and sb is not None and getattr(sb,'subMeshCount',0)>0:
                V,N,U,U1,subs,mname=mesh; f0=sb.firstSubMesh; subs=subs[f0:f0+sb.subMeshCount]; mesh=(V,N,U,U1,subs,mname); Mm=np.eye(4)
            if mesh:
                V,N,U,U1,subs,mname=mesh
                Vw=(Mm[:3,:3]@V.T).T+Mm[:3,3]
                if Vw[:,0].max()>=xmin and Vw[:,0].min()<=xmax and Vw[:,2].max()>=zmin and Vw[:,2].min()<=zmax:
                    Nw=None
                    if N is not None:
                        Nw=(np.linalg.inv(Mm[:3,:3]).T@N.T).T; Nw/=np.linalg.norm(Nw,axis=1,keepdims=True)+1e-9
                    flip=np.linalg.det(Mm[:3,:3])<0
                    for si,sub in enumerate(subs):
                        if si>=len(mr.m_Materials) or not mr.m_Materials[si].path_id: continue
                        mat=get_mat(mr.m_Materials[si]); key=(mr.m_Materials[si].file_id, mr.m_Materials[si].path_id)
                        used=np.unique(sub); remap=np.full(len(V),-1); remap[used]=np.arange(len(used))
                        g=groups.setdefault(key,{"mat":mat,"p":[],"n":[],"u":[],"i":[],"off":0})
                        tri=remap[sub]
                        if flip: tri=tri[:,[0,2,1]]
                        g["p"].append(Vw[used]); g["n"].append(Nw[used] if Nw is not None else np.tile([0,1,0],(len(used),1)))
                        g["u"].append(U[used] if U is not None else np.zeros((len(used),2))); g["i"].append(tri+g["off"]); g["off"]+=len(used)
                    nrend+=1
    kids=[]
    for ch in t.m_Children:
        try: k=ch.read(); kids.append((k, k.m_GameObject.read().m_Name))
        except Exception: STAT['kiderr']+=1
    lods=collections.defaultdict(set)
    for k,n in kids:
        m=re.search(r'(?i)^(.*)_LOD(\d)$',n)
        if m: lods[m.group(1)].add(int(m.group(2)))
    for k,n in kids:
        m=re.search(r'(?i)^(.*)_LOD(\d)$',n); w=None
        if m: av=sorted(lods[m.group(1)]); w=LOD if LOD in av else min(av,key=lambda a:(abs(a-LOD),a))
        try: walk(k, M, w)
        except Exception as e: STAT['walkerr']+=1
LOD_FALLBACK={}
_sf=[v for k,v in env.files[files[0]].files.items() if "." not in k]
print("scene files",len(_sf), [k for k in env.files[files[0]].files]); SCENEFILES=set(map(id,_sf))
roots=[]
for o in env.objects:
    if o.type.name=="Transform" and o.assets_file.name.lower().startswith("buildplayer") or (o.type.name=="Transform" and "scene" in str(o.assets_file.parent.name).lower()):
        pass
for o in env.objects:
    if o.type.name=="Transform":
        try:
            t=o.read()
            if (not t.m_Father or t.m_Father.path_id==0) and id(o.assets_file) in SCENEFILES: roots.append(t)
        except Exception: pass
print("scene roots",len(roots), flush=True)
for r in roots: walk(r, np.eye(4))
print("renderers in region",nrend,"materials",len(groups),"textures",len([t for t in textures.values() if t]), flush=True)
print("missing", missing.most_common(10)); print("STAT",dict(STAT)); print("SKIPN",SKIPN.most_common(40)); print("FAILN",FAILN.most_common(40), flush=True)
# write binary
bin_=io.BytesIO(); parts=[]
def put(a,dt):
    a=np.ascontiguousarray(a,dtype=dt); off=bin_.tell(); bin_.write(a.tobytes()); pad=(-bin_.tell())%4; bin_.write(b"\0"*pad); return [off,a.size]
for key,g in groups.items():
    P=np.concatenate(g["p"]).astype(np.float32); Nn=np.concatenate(g["n"]).astype(np.float32); Uu=np.concatenate(g["u"]).astype(np.float32); I=np.concatenate(g["i"])
    P[:,0]*=-1; Nn[:,0]*=-1; I=I[:,[0,2,1]]
    # split huge groups to keep index buffers manageable
    parts.append(dict(mat=g["mat"], p=put(P,np.float32), n=put(Nn,np.float32), u=put(Uu,np.float32), i=put(I.ravel(),np.uint32), tris=len(I)))
open(out+"/scene.bin","wb").write(bin_.getvalue())
json.dump(dict(parts=parts, region=[xmin,xmax,zmin,zmax]), open(out+"/scene.json","w"))
print("tris", sum(p["tris"] for p in parts), "bin MB", round(len(bin_.getvalue())/1e6,1))
