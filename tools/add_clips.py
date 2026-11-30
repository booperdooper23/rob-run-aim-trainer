import UnityPy, sys, zlib, json, base64, io, struct, re
import numpy as np
from UnityPy.helpers import TypeTreeHelper
from UnityPy.helpers.MeshHelper import MeshHandler
TypeTreeHelper.read_typetree_boost = False
D=sys.argv[1]; out=sys.argv[2]
BODIES=[]    # e.g. body_5_type_1_paint_1
HEADS=[]     # e.g. head_1
CLIPS=sys.argv[3].split(",")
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

C=json.load(open(out)); assert [b["n"] for b in C["bones"]]==[b["n"] for b in bones], "bone order mismatch"
C["clips"].update(clips); json.dump(C,open(out,"w")); print("merged",list(clips))
