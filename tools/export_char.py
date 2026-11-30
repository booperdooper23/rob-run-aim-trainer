import UnityPy, sys, zlib, json, base64, io, struct, re
import numpy as np
from UnityPy.helpers import TypeTreeHelper
from UnityPy.helpers.MeshHelper import MeshHandler
TypeTreeHelper.read_typetree_boost = False
D=sys.argv[1]; out=sys.argv[2]
BODIES=sys.argv[3].split(",")    # e.g. body_5_type_1_paint_1
HEADS=sys.argv[4].split(",")     # e.g. head_1
CLIPS=sys.argv[5].split(",")
LOD=int(sys.argv[6]) if len(sys.argv)>6 else 1
files=[D+"/character_assets_.bundle", D+"/shared-characters_assets_all.bundle"]
for b in BODIES: files.append(D+f"/character-separeted_assets_assets_scriptableobjects_skincenter_customizercontent_{b}.asset.bundle")
for h in HEADS: files.append(D+f"/character-separeted_assets_assets_scriptableobjects_skincenter_customizercontent_characterheadsviewdescription_{h}.asset.bundle")
env=UnityPy.load(*files)
b64=lambda a,dt: base64.b64encode(np.ascontiguousarray(a,dtype=dt).tobytes()).decode()

# ---------- skeleton under "Man" ----------
man=None
for o in env.objects:
    if o.type.name=="Transform":
        t=o.read(); go=t.m_GameObject.read()
        if go.m_Name=="Man":
            f=t.m_Father.read() if t.m_Father and t.m_Father.path_id else None
            if f and f.m_GameObject.read().m_Name=="Player_Man": man=t
bones=[]; idx_by_path={}
FACE=re.compile(r'eyelid|lips|nose|cheek|eyebrow|forehead|jaw|tongue|_eye_')
def walk(t,path,parent):
    go=t.m_GameObject.read(); i=len(bones)
    p=t.m_LocalPosition; q=t.m_LocalRotation; s=t.m_LocalScale
    bones.append(dict(n=go.m_Name, p=parent, t=[-p.x,p.y,p.z], q=[q.x,-q.y,-q.z,q.w], s=[s.x,s.y,s.z]))
    idx_by_path[path]=i
    for ch in t.m_Children:
        c=ch.read(); nm=c.m_GameObject.read().m_Name
        walk(c,(path+"/" if path else "")+nm,i)
walk(man,"",-1)
hash_to_bone={ (zlib.crc32(p.encode())&0xffffffff):i for p,i in idx_by_path.items() }
RENDERER_HASHES=[]
def tpath(t):
    names=[]
    while t is not None and t.m_GameObject.read().m_Name!="Man":
        names.append(t.m_GameObject.read().m_Name); t=t.m_Father.read() if t.m_Father and t.m_Father.path_id else None
    return "/".join(reversed(names))
for o in env.objects:
    if o.type.name=="SkinnedMeshRenderer":
        r=o.read()
        if r.m_GameObject.read().m_Name=="m_head_lod1":
            RENDERER_HASHES=[zlib.crc32(tpath(b.read()).encode())&0xffffffff for b in r.m_Bones]; break
print("renderer bones",len(RENDERER_HASHES))
print("bones",len(bones))

# ---------- textures ----------
textures=[]; texmap={}
def tex_from_material(mat, size=1024):
    for k,v in mat.m_SavedProperties.m_TexEnvs:
        if k=="_BaseMap" and v.m_Texture.path_id:
            key=(v.m_Texture.file_id, v.m_Texture.path_id)
            if key in texmap: return texmap[key]
            try:
                img=v.m_Texture.read().image.convert("RGB"); img.thumbnail((size,size))
                bb=io.BytesIO(); img.save(bb,"JPEG",quality=85)
                texmap[key]=len(textures); textures.append("data:image/jpeg;base64,"+base64.b64encode(bb.getvalue()).decode()); return texmap[key]
            except Exception as e: print("tex fail",mat.m_Name,e)
    return None

# ---------- meshes ----------
def export_mesh(mesh, tex, kind):
    h=MeshHandler(mesh); h.process()
    nv=h.m_VertexCount
    V=np.array(h.m_Vertices,dtype=np.float32).reshape(nv,-1)[:,:3].copy()
    N=np.array(h.m_Normals,dtype=np.float32).reshape(nv,-1)[:,:3].copy()
    U=np.array(h.m_UV0,dtype=np.float32).reshape(nv,-1)[:,:2].copy()
    W=np.array(h.m_BoneWeights,dtype=np.float32).reshape(nv,4)
    I=np.array(h.m_BoneIndices,dtype=np.int64).reshape(nv,4)
    hashes=list(mesh.m_BoneNameHashes) or RENDERER_HASHES
    mb=[hash_to_bone[hh] for hh in hashes]
    I=np.array(mb)[I]   # remap to global skeleton indices
    tris=np.concatenate([np.array(s,dtype=np.int64).reshape(-1,3) for s in h.get_triangles()])
    V[:,0]*=-1; N[:,0]*=-1; tris=tris[:,[0,2,1]]
    S=np.diag([-1,1,1,1]).astype(np.float64)
    bind={}
    for k,hh in enumerate(hashes):
        bp=mesh.m_BindPose[k]
        M=np.array([[bp.e00,bp.e01,bp.e02,bp.e03],[bp.e10,bp.e11,bp.e12,bp.e13],[bp.e20,bp.e21,bp.e22,bp.e23],[bp.e30,bp.e31,bp.e32,bp.e33]])
        bind[hash_to_bone[hh]]=(S@M@S).T.ravel().tolist()   # column-major for three
    return dict(name=mesh.m_Name, kind=kind, tex=tex, p=b64(V,np.float32), n=b64(N,np.float32), u=b64(U,np.float32),
                i=b64(tris.ravel(), np.uint32 if nv>65535 else np.uint16), big=nv>65535, si=b64(I,np.uint16), sw=b64(W,np.float32),
                bind={str(k):v for k,v in bind.items()})
meshes=[]
mesh_by_name={}
for o in env.objects:
    if o.type.name=="Mesh":
        try:
            mm=o.read()
            if mm.m_Name not in mesh_by_name or (len(mm.m_BoneNameHashes)>0 and len(mesh_by_name[mm.m_Name].read().m_BoneNameHashes)==0): mesh_by_name[mm.m_Name]=o
        except Exception: pass
mats_by_name={}
for o in env.objects:
    if o.type.name=="Material":
        try: m=o.read(); mats_by_name.setdefault(m.m_Name,m)
        except Exception: pass
print("materials", [n for n in mats_by_name if re.search(r'body|head|skin',n)][:30])
def resolve(asset_file, fid, pid):
    af = asset_file
    if fid:
        ext = asset_file.externals[fid-1].name.lower().split("/")[-1]
        af = None
        for f in env.files.values():
            for k,v in getattr(f,'files',{}).items():
                if k.lower()==ext: af=v
        if af is None: return None
    return af.objects.get(pid)
for b in BODIES:
    bundle = [f for k,f in env.files.items() if b in k][0]
    mbobj = [o for o in bundle.files[list(bundle.files)[0]].objects.values() if o.type.name=="MonoBehaviour"][0]
    t = mbobj.read_typetree()
    mp = t['Materials'][0]; lp = t['Lods'][min(LOD,len(t['Lods'])-1)]
    mat = resolve(mbobj.assets_file, mp['m_FileID'], mp['m_PathID'])
    mesh = resolve(mbobj.assets_file, lp['m_FileID'], lp['m_PathID'])
    tex = tex_from_material(mat.read()) if mat else None
    print(b, mesh.read().m_Name if mesh else None, mat.read().m_Name if mat else None, tex)
    meshes.append(export_mesh(mesh.read(), tex, "body:"+b))
for hname in HEADS:
    n=int(hname.split("_")[1])
    for part in (f"m_head{n:02d}_lod{LOD}", f"m_head{n:02d}_eyebrows01_lod{LOD}"):
        if part in mesh_by_name:
            cand=[mats_by_name[k] for k in ([f'm_head{n:02d}_eyebrow01'] if 'eyebrow' in part else [f'm_head{n:02d}']) if k in mats_by_name]
            tex=tex_from_material(cand[0]) if cand else None
            print(part, [c.m_Name for c in cand][:3], tex)
            meshes.append(export_mesh(mesh_by_name[part].read(), tex, ("head:" if "eyebrow" not in part else "brow:")+hname))

# ---------- clips ----------
def as_u32(arr): return np.array(arr,dtype=np.uint32)
def sample_clip(t):
    mc=t['m_MuscleClip']; cl=mc['m_Clip']['data']
    sc=cl['m_StreamedClip']; dc=cl['m_DenseClip']; cc=cl['m_ConstantClip']
    nstream=sc['curveCount']; ndense=dc['m_CurveCount']; 
    data=as_u32(sc['data']); f=data.view(np.float32)
    frames=[]; i=0
    while i<len(data):
        time=f[i]; cnt=int(data[i+1]); i+=2
        keys=[]
        for k in range(cnt):
            ci=int(data[i]); co=f[i+1:i+5].copy(); keys.append((ci,co)); i+=5
        frames.append((time,keys))
    start=mc['m_StartTime']; stop=min(mc['m_StopTime'], start+6.0); dur=max(1/30, stop-start)
    fps=30; nf=max(2,int(round(dur*fps))+1)
    times=np.linspace(start,stop,nf)
    ncurves=nstream+ndense+len(cc['data'])
    vals=np.zeros((nf,ncurves),dtype=np.float64)
    # streamed: per curve list of (time, coeffs)
    per=[[] for _ in range(nstream)]
    for time,keys in frames:
        for ci,co in keys:
            if ci<nstream: per[ci].append((time,co))
    for ci in range(nstream):
        ks=per[ci]
        if not ks: continue
        kt=np.array([k[0] for k in ks])
        for fi,tt in enumerate(times):
            j=max(0,np.searchsorted(kt,tt,side='right')-1)
            t0,co=ks[j]; dt=tt-t0 if np.isfinite(t0) else 0.0
            vals[fi,ci]=((co[0]*dt+co[1])*dt+co[2])*dt+co[3]
    if ndense:
        sa=np.array(dc['m_SampleArray'],dtype=np.float64).reshape(dc['m_FrameCount'],ndense)
        for fi,tt in enumerate(times):
            x=(tt-dc['m_BeginTime'])*dc['m_SampleRate']; x=min(max(x,0),dc['m_FrameCount']-1)
            a=int(np.floor(x)); b=min(a+1,dc['m_FrameCount']-1); w=x-a
            vals[fi,nstream:nstream+ndense]=sa[a]*(1-w)+sa[b]*w
    if len(cc['data']): vals[:,nstream+ndense:]=np.array(cc['data'],dtype=np.float64)[None,:]
    tracks={}
    ci=0
    for bnd in t['m_ClipBindingConstant']['genericBindings']:
        attr=bnd['attribute']; n=(4 if attr==2 else 3) if bnd['typeID']==4 else 1
        if bnd['typeID']==4 and bnd['customType']==0:
            bi=hash_to_bone.get(bnd['path'])
            if bi is not None and not FACE.search(bones[bi]['n']):
                v=vals[:,ci:ci+n].copy()
                tr=tracks.setdefault(str(bi),{})
                if attr==2:
                    v[:,1]*=-1; v[:,2]*=-1; v/=np.linalg.norm(v,axis=1,keepdims=True)+1e-9
                    tr['q']=b64(v,np.float32)
                elif attr==1:
                    v[:,0]*=-1; tr['t']=b64(v,np.float32)
        ci+=n
    return dict(dur=float(dur), fps=fps, n=nf, speed=float(mc.get('m_AverageSpeed',{}).get('z',0) if isinstance(mc.get('m_AverageSpeed'),dict) else 0),
                avg=[float(x) for x in (mc['m_AverageSpeed'].values() if isinstance(mc['m_AverageSpeed'],dict) else [])], tracks=tracks)
clips={}
want=set(CLIPS)
for o in env.objects:
    if o.type.name=="AnimationClip":
        try: nm=o.read().m_Name
        except Exception: continue
        if nm in want and nm not in clips:
            t=o.read_typetree()
            try: clips[nm]=sample_clip(t); print("clip",nm,round(clips[nm]['dur'],2),"avgSpeed",[round(x,2) for x in clips[nm]['avg']],"tracks",len(clips[nm]['tracks']))
            except Exception as e: print("clip fail",nm,e)
print("missing clips", want-set(clips))
json.dump(dict(bones=bones, meshes=meshes, textures=textures, clips=clips), open(out,"w"))
