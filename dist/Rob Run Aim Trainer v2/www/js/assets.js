"use strict";
/* ============ assets: models, characters, weapons data (all extracted from Rob Run) ============ */
function b64ToArr(s, T){ const bin=atob(s); const u8=new Uint8Array(bin.length); for(let i=0;i<bin.length;i++)u8[i]=bin.charCodeAt(i); return new T(u8.buffer); }
const _texCache = new Map();
function texFromUri(uri){ if(_texCache.has(uri)) return _texCache.get(uri); const img=new Image(); img.src=uri; const t=new THREE.Texture(img); img.onload=()=>{t.needsUpdate=true;}; t.colorSpace=THREE.SRGBColorSpace; t.flipY=false; t.anisotropy=8; _texCache.set(uri,t); return t; }
const _modelCache = new WeakMap();
function buildModel(data, {shadows=true, fp=false}={}){
  let cached = _modelCache.get(data);
  if (!cached) {
    const texs = data.textures.map(texFromUri);
    cached = data.parts.map(p=>{
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(b64ToArr(p.p, Float32Array),3));
      geo.setAttribute("normal", new THREE.BufferAttribute(b64ToArr(p.n, Float32Array),3));
      const uv = b64ToArr(p.u, Float32Array); for (let i=1;i<uv.length;i+=2) uv[i]=1-uv[i];
      geo.setAttribute("uv", new THREE.BufferAttribute(uv,2));
      geo.setIndex(new THREE.BufferAttribute(b64ToArr(p.i, p.big?Uint32Array:Uint16Array),1));
      geo.computeBoundingBox(); geo.computeBoundingSphere();
      const m=p.mat, c=m.color, isLight=/light/i.test(m.name)&&!/glass/i.test(m.name);
      let mat;
      if (m.glass && !isLight) mat = new THREE.MeshPhysicalMaterial({color:new THREE.Color(c[0],c[1],c[2]).lerp(new THREE.Color(0x1d2733),.6), transparent:true, opacity:0.3, roughness:0.04, metalness:0.1, depthWrite:false});
      else mat = new THREE.MeshStandardMaterial({color:m.tex!=null?0xffffff:new THREE.Color(c[0],c[1],c[2]), map:m.tex!=null?texs[m.tex]:null, roughness:0.48, metalness:0.25, emissive:isLight?0x332200:0});
      return {geo, mat, glass:m.glass&&!isLight, name:m.name, mag:!!m.mag};
    });
    _modelCache.set(data, cached);
  }
  const g=new THREE.Group(), solids=[], glass=[], mag=new THREE.Group();
  for (const c of cached){ const mesh=new THREE.Mesh(c.geo, c.mat); mesh.castShadow=shadows&&!c.glass; mesh.receiveShadow=!fp; mesh.userData.matName=c.name; if(fp) mesh.renderOrder=10; (c.mag?mag:g).add(mesh); (c.glass?glass:solids).push(mesh); }
  g.add(mag); // the magazine is its own group so reloads can move it with Rob Run's Magazine1_jnt
  return {group:g, solids, glass, parts:cached, mag};
}
function modelBox(model){ const b=new THREE.Box3(); model.parts.forEach((p,i)=> i? b.union(p.geo.boundingBox) : b.copy(p.geo.boundingBox)); return b; }

/* ---------- skinned characters ---------- */
function makeCharFactory(C){
  const texs = C.textures.map(texFromUri);
  const geos = C.meshes.map(m=>{
    const g=new THREE.BufferGeometry();
    g.setAttribute("position",new THREE.BufferAttribute(b64ToArr(m.p,Float32Array),3));
    g.setAttribute("normal",new THREE.BufferAttribute(b64ToArr(m.n,Float32Array),3));
    const uv=b64ToArr(m.u,Float32Array); for(let i=1;i<uv.length;i+=2) uv[i]=1-uv[i];
    g.setAttribute("uv",new THREE.BufferAttribute(uv,2));
    g.setAttribute("skinIndex",new THREE.BufferAttribute(b64ToArr(m.si,Uint16Array),4));
    g.setAttribute("skinWeight",new THREE.BufferAttribute(b64ToArr(m.sw,Float32Array),4));
    g.setIndex(new THREE.BufferAttribute(b64ToArr(m.i,m.big?Uint32Array:Uint16Array),1));
    return g;
  });
  const meshInverses = C.meshes.map(mm => C.bones.map((b,i)=> mm.bind[i] ? new THREE.Matrix4().fromArray(mm.bind[i]) : null));
  const clips = {};
  for (const [name,cd] of Object.entries(C.clips)) {
    const tracks=[], times=new Float32Array(cd.n); for(let i=0;i<cd.n;i++) times[i]=i/cd.fps;
    for (const [bi,tr] of Object.entries(cd.tracks)) {
      if (tr.q) tracks.push(new THREE.QuaternionKeyframeTrack("b"+bi+".quaternion", times, b64ToArr(tr.q,Float32Array)));
      if (tr.t) tracks.push(new THREE.VectorKeyframeTrack("b"+bi+".position", times, b64ToArr(tr.t,Float32Array)));
    }
    clips[name] = new THREE.AnimationClip(name, cd.dur, tracks);
  }
  const mats = C.meshes.map(m=> new THREE.MeshStandardMaterial({map:m.tex!=null?texs[m.tex]:null, color:m.tex!=null?0xffffff:0xb08a6e, roughness:.78, transparent:m.kind.startsWith("brow"), alphaTest:m.kind.startsWith("brow")?0.4:0}));
  const boneIndex = {}; C.bones.forEach((b,i)=>{ if(!(b.n in boneIndex)) boneIndex[b.n]=i; });
  const bodies=[...new Set(C.meshes.filter(m=>m.kind.startsWith("body:")).map(m=>m.kind))];
  const heads=[...new Set(C.meshes.filter(m=>m.kind.startsWith("head:")).map(m=>m.kind.slice(5)))];
  const civilian = bodies.filter(b=>!b.includes("police")), police = bodies.filter(b=>b.includes("police"));
  function create(opts={}){
    const root=new THREE.Group();
    const bones=C.bones.map((b,i)=>{ const bo=new THREE.Bone(); bo.name="b"+i; bo.position.fromArray(b.t); bo.quaternion.fromArray(b.q); bo.scale.fromArray(b.s); return bo; });
    C.bones.forEach((b,i)=>{ if(b.p>=0) bones[b.p].add(bones[i]); else root.add(bones[i]); });
    root.updateMatrixWorld(true);
    const restInv=bones.map(b=>new THREE.Matrix4().copy(b.matrixWorld).invert());
    let bodyKind = opts.police ? pick(police) : (typeof opts.body==="number" ? civilian[opts.body%civilian.length] : pick(civilian));
    const headId = typeof opts.head==="number" ? heads[opts.head%heads.length] : pick(heads);
    const meshes=[];
    C.meshes.forEach((m,k)=>{
      if (m.kind.startsWith("body:") && m.kind!==bodyKind) return;
      if ((m.kind.startsWith("head:")||m.kind.startsWith("brow:")) && m.kind.slice(5)!==headId) return;
      const sm=new THREE.SkinnedMesh(geos[k], mats[k]);
      sm.bind(new THREE.Skeleton(bones, meshInverses[k].map((mm,i)=>mm||restInv[i])), new THREE.Matrix4());
      sm.castShadow=true; sm.receiveShadow=true; root.add(sm); meshes.push(sm); /* culled off-screen (padded bind-pose bounds) so cops behind you cost nothing */ sm.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,0.9,0),1.7); sm.frustumCulled=true;
    });
    const mixer=new THREE.AnimationMixer(root);
    let cur=null, curName="";
    return {root, bones, meshes, mixer, police:!!opts.police,
      bone:n=>bones[boneIndex[n]],
      play(name,{fade=0.18,loop=true,timeScale=1,restart=false,time=null}={}){
        const clip=clips[name]; if(!clip) return null;
        const a=mixer.clipAction(clip);
        if (cur===a && !restart){ a.timeScale=timeScale; return a; }
        a.reset(); a.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce); a.clampWhenFinished=!loop; a.timeScale=timeScale; a.enabled=true; a.setEffectiveWeight(1);
        if (time!=null) a.time=time;
        if (cur && cur!==a && fade>0) a.crossFadeFrom(cur,fade,false); else if (cur && cur!==a) cur.stop();
        a.play(); cur=a; curName=name; return a;
      },
      get clipName(){ return curName; }, get action(){ return cur; }};
  }
  return {create, clips, bodies, heads};
}

/* ---------- gameplay data ---------- */
const FAMILIES = [
  {f:"rc_556",   name:"RC 5.56",   cls:"Assault Rifle", gun:"rc556",   rel:["Man_Rc556_Reload","Man_Rc556_M3_Reload"]},
  {f:"kl_545",   name:"KL-545",    cls:"Assault Rifle", gun:"kl545",   rel:["Man_Kl545_Reload","Man_Kl545_M3_Reload"]},
  {f:"star_h",   name:"STAR-H",    cls:"Assault Rifle", gun:"starh",   rel:["Man_StarH_Reload","Man_StarH_M3_Reload"]},
  {f:"sr_reaper",name:"SR Reaper", cls:"Assault Rifle", gun:"srreaper",rel:["Man_Rc556_Reload","Man_Rc556_M3_Reload"]},
  {f:"jp_7",     name:"JP-7",      cls:"SMG", gun:"jp7",      rel:["Man_Jp7_Reload","Man_Jp7_M3_Reload"]},
  {f:"cb_45",    name:"CB45",      cls:"SMG", gun:"cb45",     rel:["Man_Cb45_Reload","Man_Cb45_M3_Reload"]},
  {f:"pdw_90",   name:"PDW90",     cls:"SMG", gun:"pdw90",    rel:["Man_Jp7_Reload","Man_Jp7_M3_Reload"]},
  {f:"ap_scalar",name:"AP Scalar", cls:"SMG", gun:"apscalar", rel:["Man_ApScalar_Reload","Man_ApScalar_M3_Reload"]},
  {f:"mc_10",    name:"MC-10",     cls:"SMG", gun:"mc10",     rel:["Man_Mc10_Reload","Man_Mc10_M3_Reload"]},
  {f:"lmg",      name:"LM 249",    cls:"LMG", gun:"lmg",      rel:["Man_Lmg_Reload","Man_Lmg_Reload"]},
  {f:"drm_14",   name:"DRM-14",    cls:"Marksman", gun:"drm14", rel:["Man_Drm14_Reload","Man_Drm14_M3_Reload"]},
  {f:"dp_9",     name:"DP-9",      cls:"Pistol", gun:"dp9",       anim:"Pistol", rel:["Man_Dp9_Reload","Man_Dp9_Reload"]},
  {f:"lbr_44",   name:"LBR-44",    cls:"Pistol", gun:"lbr44",     anim:"Pistol", rel:["Man_Dp9_Reload","Man_Dp9_Reload"]},
  {f:"vulture_50",name:"Vulture 50",cls:"Pistol", gun:"vulture50", anim:"Pistol", rel:["Man_Vulture50_Reload","Man_Vulture50_Reload"]},
];
const weaponOf=(fam,mk)=>WEAPONS.find(w=>w.id===`${fam}_m_${mk}`);
const mksOf=fam=>[1,2,3].filter(m=>weaponOf(fam,m)); // the LM 249 only exists as Mk2 in Rob Run
/* speed / acceleration / handling come from each car's own CharacteristicSpeed/Acceleration/Handling in Rob Run's CarViewDescriptions */
const VEHICLES = [
  {id:"buletti", name:"Buletti Soltempra", kmh:115, acc:7.7, grip:8.0, bars:[0.9,0.95,0.4], model:"BulettiSoltempra_01", sports:true},
  {id:"wildguard", name:"Longhorn Wild Guard", kmh:109, acc:7.4, grip:7.0, bars:[0.8,0.9,0.2], model:"LonghornWild_Police_01", police:true},
  {id:"wild", name:"Longhorn Wild", kmh:106, acc:7.4, grip:7.0, bars:[0.75,0.9,0.2], model:"LonghornWild_01"},
  {id:"outrider", name:"Longhorn Outrider", kmh:90, acc:5.6, grip:8.5, bars:[0.5,0.6,0.5], model:"LonghornOutrider", police:true},
  {id:"guard", name:"Longhorn Guard", kmh:81, acc:4.4, grip:8.0, bars:[0.35,0.4,0.4], model:"LonghornGuard", police:true},
  {id:"royale", name:"Royal E", kmh:98, acc:6.2, grip:8.5, bars:[0.62,0.7,0.5], model:"RoyalE_01"},
  {id:"royalj", name:"Royal J", kmh:100, acc:7.1, grip:9.0, bars:[0.65,0.85,0.6], model:"RoyalJ_01"},
  // Longhorn Titan disabled: its doors/glass live in a game file not extracted yet
  //  {id:"titan", name:"Longhorn Titan", kmh:88, model:"LonghornTitan_01"},
  {id:"tensa", name:"Fukurou Tensa", kmh:78, acc:4.4, grip:7.5, bars:[0.3,0.4,0.3], model:"FukurouTensa_01"},
  {id:"spark", name:"Fukurou Spark", kmh:75, acc:3.8, grip:6.5, bars:[0.25,0.3,0.1], model:"FukurouSpark_06"},
  {id:"van", name:"Longhorn Van", kmh:78, acc:3.2, grip:7.5, bars:[0.3,0.2,0.3], model:"LonghornVan_01"},
];
// Locomotion speeds measured from the foot-plant of Rob Run's animation clips (m/s); sprint & crouch measured at load.
const SPEED = {walkAim:1.2, jog:2.5, strafe:2.3, sprint:4.5, crouch:1.0};
const MAX_HP = 100;
const DIR8 = ["F","FR","R","BR","B","BL","L","FL"];
function dir8(x,y){ // x = right, y = forward
  const a=Math.atan2(x,y); const i=((Math.round(a/(Math.PI/4))%8)+8)%8; return DIR8[i];
}
