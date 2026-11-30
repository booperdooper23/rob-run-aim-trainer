// Loads an exported Rob Run scene region (scene.json + scene.bin + tex/) into three.js.
// Recreates Kefir_Terrain (world-space splat map blending 5 layers) and Kefir_Terrain_Rocks (triplanar side layers).
async function loadMap(base, opts={}){
  const J = await (await fetch(base+"/scene.json?v="+(window.BUILD||0),{cache:"no-store"})).json();
  const chk=(bufs,sizes,nm)=>{ if(sizes) bufs.forEach((b,i)=>{ if(b.byteLength!==sizes[i]) throw new Error(`Damaged file ${nm}.${i} (${b.byteLength} bytes, expected ${sizes[i]}). Re-copy the www folder.`); }); };
  let B;
  if (J.binParts) { const bufs=await Promise.all(Array.from({length:J.binParts},(_,i)=>fetch(base+"/"+(J.binName||"scene.bin")+"."+i).then(r=>r.arrayBuffer())));
    chk(bufs,J.binSizes,"scene.bin"); const total=bufs.reduce((n,b)=>n+b.byteLength,0); const u=new Uint8Array(total); let o=0; for(const b of bufs){ u.set(new Uint8Array(b),o); o+=b.byteLength; } B=u.buffer; }
  else B = await (await fetch(base+"/scene.bin")).arrayBuffer();
  const TL = new THREE.TextureLoader(); const cache = {};
  let packURL = null;
  if (J.texPack) { const bufs=await Promise.all(Array.from({length:J.texPackParts||1},(_,i)=>fetch(base+"/"+(J.texName||"tex.pack")+"."+i).then(r=>r.arrayBuffer())));
    if(J.texName) for(let i=0;i<bufs.length;i++) bufs[i]=bufs[i].slice(8); chk(bufs,J.texSizes,"tex.pack"); const PB=new Uint8Array(bufs.reduce((n,b)=>n+b.byteLength,0)); { let o=0; for(const b of bufs){ PB.set(new Uint8Array(b),o); o+=b.byteLength; } } packURL = {};
    for (const [fn,[o,l]] of Object.entries(J.texPack)) packURL[fn] = URL.createObjectURL(new Blob([PB.subarray(o,o+l)], {type: fn.endsWith(".png")?"image/png":"image/jpeg"})); }
  const tex = (fn, srgb=true) => { if(!fn) return null; const k=fn+srgb; if(cache[k]) return cache[k]; const t=TL.load(packURL?packURL[fn]:base+"/tex/"+fn); t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace; t.flipY=false; t.wrapS=t.wrapT=THREE.RepeatWrapping; t.anisotropy=opts.anisotropy||8; cache[k]=t; return t; };
  const group = new THREE.Group(); const solids = [], panes=[]; let triCount=0;
  // the game's own door objects: each gets a group at its real pivot (hinge) so it can swing like in Rob Run
  const doors=opts.backdrop?[]:(J.doors||[]).map(d=>{ const g=new THREE.Group(); const m=new THREE.Matrix4().fromArray(d.m); m.decompose(g.position,g.quaternion,g.scale); group.add(g); return {name:d.name, group:g, inv:m.clone().invert()}; });
  const hasTerrain = J.parts.some(p=>p.mat.kind==='terrain' && p.mat.splat);
  for (const p of J.parts){
    if (hasTerrain && /^terrainLOD/i.test(p.mat.name)) continue; // distant terrain LOD overlaps the real terrain
    const g = new THREE.BufferGeometry();
    let idxArr = new Uint32Array(B, p.i[0], p.i[1]);
    if (opts.clearRects && /bush|grass|shrub|plant|weed/i.test(p.mat.name)) { // keep firing lanes clear of vegetation
      const P=new Float32Array(B, p.p[0], p.p[1]); const keep=[];
      for (let t=0;t<idxArr.length;t+=3){ const a=idxArr[t]*3; const x=P[a], z=P[a+2]; if(!opts.clearRects.some(r=>x>r[0]&&x<r[1]&&z>r[2]&&z<r[3])) keep.push(idxArr[t],idxArr[t+1],idxArr[t+2]); }
      idxArr=new Uint32Array(keep);
    }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(B, p.p[0], p.p[1]), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(B, p.n[0], p.n[1]), 3));
    const uv = new Float32Array(B, p.u[0], p.u[1]).slice(); for (let i=1;i<uv.length;i+=2) uv[i]=1-uv[i];
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    g.setIndex(new THREE.BufferAttribute(idxArr, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    const m = p.mat; let mat;
    if ((m.kind === "terrain" || m.kind === "rock") && m.splat) mat = terrainMaterial(m, tex);
    else {
      const map = tex(m.tex);
      if (map && m.tiling && (m.tiling[0]!==1 || m.tiling[1]!==1)) { map.repeat.set(m.tiling[0], m.tiling[1]); }
      const glass = m.glass && !m.cutout && /glass/i.test(m.name) && !/tile|paint|frame|vfx|lightbox|fake/i.test(m.name) && (m.color||[1,1,1,1])[3]<0.95; // 'glass' authored fully opaque (door/table textures, facade panels) renders solid, like in Rob Run
      if (glass && !map) { mat = glassMaterial(m); } else
      mat = new THREE.MeshStandardMaterial({
        map, color: map ? 0xffffff : new THREE.Color(m.color[0], m.color[1], m.color[2]),
        roughness: glass ? 0.05 : 0.82, metalness: glass ? 0.3 : 0.05,
        alphaTest: m.cutout ? 0.5 : 0, transparent: glass || m.transparent, opacity: glass ? 0.55 : (m.transparent ? Math.max(0.15,m.color[3]) : 1),
        depthWrite: !(glass||m.transparent), side: m.cutout ? THREE.DoubleSide : THREE.FrontSide });
    }
    if (p.door!=null && doors[p.door]) { g.applyMatrix4(doors[p.door].inv); g.computeBoundingBox(); g.computeBoundingSphere(); }
    const mesh = new THREE.Mesh(g, mat);
    if (opts.backdrop){ mesh.userData.zm=p.door|0; mesh.castShadow=false; mesh.receiveShadow=false; mesh.matrixAutoUpdate=false; group.add(mesh); triCount+=p.tris; continue; }
    mesh.castShadow = !(m.transparent || m.glass) && m.kind!=="terrain"; mesh.receiveShadow = true;
    mesh.userData.matName = m.name; mesh.userData.kind = m.kind || "solid";
    if (p.door!=null && doors[p.door]) { doors[p.door].group.add(mesh); triCount+=p.tris; continue; }
    if (p.pane!=null && mat.transparent) { mesh.userData.kind='glass'; mesh.castShadow=false; panes.push(mesh); group.add(mesh); triCount+=p.tris; continue; } // breakable pane
    group.add(mesh); triCount += p.tris;
    if (!(m.transparent) && !(m.cutout && /wire|grass|bush|leaf|leaves|foliage|hedge|fern|ivy|tree/i.test(m.name)) && !/^(bush|leaves|foliage)/i.test(m.name)) solids.push(mesh); // you can walk through bushes like in Rob Run
  }
  return {group, solids, triCount, region:J.region, doors, panes};
}
// window glass: tinted, more opaque and brighter at grazing angles (reads as glass, not as a hole)
function glassMaterial(m){
  const c=m.color||[0.7,0.75,0.8,0.35], a=c[3]<0.95?Math.min(0.5,Math.max(0.22,c[3])):0.5; // opaque-authored facade glass stays visibly glass
  const mat=new THREE.MeshStandardMaterial({color:new THREE.Color(c[0],c[1],c[2]), roughness:0.08, metalness:0.1, transparent:true, opacity:a, depthWrite:false, side:THREE.DoubleSide});
  mat.onBeforeCompile=sh=>{ sh.fragmentShader=sh.fragmentShader.replace('#include <dithering_fragment>',
    'float fr=pow(1.0-abs(dot(normalize(vViewPosition),normal)),2.5); gl_FragColor.rgb=mix(gl_FragColor.rgb+vec3(0.06,0.07,0.08),vec3(0.86,0.9,0.95),fr*0.55); gl_FragColor.a=mix(gl_FragColor.a,0.8,fr);\n#include <dithering_fragment>'); };
  return mat;
}
function terrainMaterial(m, tex){
  const mat = new THREE.MeshStandardMaterial({roughness:0.95, metalness:0});
  const layers = (m.layers||[]).map(fn=>tex(fn));
  const fallback = layers.find(Boolean) || null;
  const L = layers.map(t=>t||fallback);
  const splat = tex(m.splat, false);
  const uni = {
    uSplat:{value:splat}, uHasSplat:{value:splat?1:0},
    uL0:{value:L[0]}, uL1:{value:L[1]}, uL2:{value:L[2]}, uL3:{value:L[3]}, uL4:{value:L[4]},
    uTil:{value:(m.layerTiling||[]).map(t=>new THREE.Vector2(t[0],t[1]))},
    uSplatOff:{value:new THREE.Vector2(...(m.splatOffset||[640,640]))}, uSplatSize:{value:new THREE.Vector2(...(m.splatSize||[1280,1280]))},
    uSide:{value:tex(m.side)||L[0]}, uIsRock:{value:m.kind==="rock"?1:0},
  };
  while (uni.uTil.value.length<5) uni.uTil.value.push(new THREE.Vector2(384,384));
  mat.onBeforeCompile = (sh)=>{
    Object.assign(sh.uniforms, uni);
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWPos; varying vec3 vWNrm;")
      .replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWPos = (modelMatrix*vec4(transformed,1.0)).xyz; vWNrm = normalize(mat3(modelMatrix)*objectNormal);");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 vWPos; varying vec3 vWNrm;
      uniform sampler2D uSplat,uL0,uL1,uL2,uL3,uL4,uSide; uniform int uHasSplat,uIsRock; uniform vec2 uTil[5]; uniform vec2 uSplatOff,uSplatSize;
      vec3 sampleL(sampler2D t, vec2 uv){ return texture2D(t, vec2(uv.x, 1.0-uv.y)).rgb; }`)
      .replace("#include <map_fragment>", `
        // Unity space: x is mirrored relative to three.js
        vec2 wxz = vec2(-vWPos.x, vWPos.z);
        vec2 suv = (wxz + uSplatOff) / uSplatSize;
        vec4 sp = uHasSplat==1 ? texture2D(uSplat, vec2(suv.x, 1.0-suv.y)) : vec4(0.0);
        vec3 c = sampleL(uL0, suv*uTil[0]);
        c = mix(c, sampleL(uL1, suv*uTil[1]), clamp(sp.r,0.0,1.0));
        c = mix(c, sampleL(uL2, suv*uTil[2]), clamp(sp.g,0.0,1.0));
        c = mix(c, sampleL(uL3, suv*uTil[3]), clamp(sp.b,0.0,1.0));
        c = mix(c, sampleL(uL4, suv*uTil[4]), clamp(sp.a,0.0,1.0));
        if (uIsRock==1) { // steep faces get the rock side texture (triplanar)
          vec3 n = abs(normalize(vWNrm)); vec3 w = pow(n, vec3(4.0)); w /= (w.x+w.y+w.z);
          vec3 sx = sampleL(uSide, vWPos.zy*0.12), sz = sampleL(uSide, vWPos.xy*0.12);
          vec3 side = sx*w.x + sz*w.z;
          c = mix(side, c, smoothstep(0.55, 0.85, n.y));
        }
        diffuseColor.rgb *= c;`);
  };
  mat.customProgramCacheKey = ()=> "kefirTerrain"+(m.kind==="rock"?"R":"T");
  return mat;
}
