"use strict";
/* ============ world: real Rob Run map, BVH collision, nav grid + A* ============ */
const World = {
  map:null, collider:null, raySolids:[], nav:null,
  dynamicSolids:[], // cars etc.
  async load(base, name="salecenter"){ this.mapName=name;
    const M = await loadMap(base, {anisotropy: S.quality==="low"?2:8, clearRects:name!=="salecenter"?null:[[RANGE.spawn.x-22, RANGE.spawn.x+22, RANGE.spawn.z-160, RANGE.spawn.z+6], [SURV.spawn.x-6,SURV.spawn.x+6,SURV.spawn.z-6,SURV.spawn.z+6]]});
    scene.add(M.group); this.map=M; try{ Doors.extract(M); }catch(e){ console.warn('doors',e); } try{ Glass.extract(M); }catch(e){ console.warn('glass',e); }
    // merged collision geometry for BVH (static, world space)
    const pos=[], idx=[]; let off=0;
    for (const m of M.solids){ if (m.userData.kind==="glass") continue;
      const g=m.geometry, p=g.attributes.position.array, ii=g.index.array;
      for (let i=0;i<p.length;i++) pos.push(p[i]); for (let i=0;i<ii.length;i++) idx.push(ii[i]+off); off+=p.length/3; }
    const cg=new THREE.BufferGeometry(); cg.setAttribute("position",new THREE.Float32BufferAttribute(pos,3)); cg.setIndex(idx);
    cg.boundsTree = new MeshBVHLib.MeshBVH(cg, {maxLeafTris:10});
    this.collider = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({visible:false, side:THREE.DoubleSide})); // rays hit walls from both sides
    this.collider.raycast = MeshBVHLib.acceleratedRaycast; scene.add(this.collider); this.collider.updateMatrixWorld();
    this.raySolids=[this.collider];
    // nav grid
    const NJ = await (await fetch(base+"/nav.json?v="+(window.BUILD||0),{cache:"no-store"})).json(); const NB = await (await fetch(base+"/nav.bin?v="+(window.BUILD||0),{cache:"no-store"})).arrayBuffer();
    this.nav = Object.assign(NJ, {ground:new Float32Array(NB,0,NJ.W*NJ.H), walk:new Uint8Array(NB,NJ.W*NJ.H*4,NJ.W*NJ.H)});
    try{ Audio_.stopLoop('city'); Audio_.stopLoop('ocean'); if(name!=="salecenter"){ Audio_.loop('city',0.18); if(name==='stripclub') Audio_.loop('ocean',0.12); } }catch(e){}
    if(name!=="salecenter"){ try{ await this.loadCity(name); }catch(e){ console.warn('city backdrop',e); } this.makeBorder(M.region); this.makeWater(); }
    return this;
  },
  // the rest of Looty Bay, low detail and look-only: you can see the city but only play inside the zone
  ZONEBIT:{bank:1,police:2,hotel:4,gallery:8,stripclub:16},
  async loadCity(name){
    if(!this._city){ const C=await loadMap("maps/city",{anisotropy:2, backdrop:true}); this._city=C.group; }
    const bit=this.ZONEBIT[name]||0; this._city.traverse(o=>{ if(o.isMesh){ o.visible=!(o.userData.zm&bit); o.updateMatrix(); } });
    scene.add(this._city);
    // full-detail ring of the streets around the zone (look-only): the building across the street is really there
    this._rings=this._rings||{}; if(this._ring) scene.remove(this._ring); this._ring=null;
    try{ if(!this._rings[name]){ const R=await loadMap("maps/ring_"+name,{anisotropy:4, backdrop:true}); R.group.traverse(o=>{ if(o.isMesh){ o.castShadow=false; o.receiveShadow=true; o.updateMatrix(); } }); this._rings[name]=R.group; }
      this._ring=this._rings[name]; scene.add(this._ring); }catch(e){ console.warn('ring',e); } },
  // Rob Run's zone border: a see-through striped wall; you can't walk past it
  makeBorder(R){ if(!R) return; const pad=6; const x0=-R[1]+pad, x1=-R[0]-pad, z0=R[2]+pad, z1=R[3]-pad; // region is Unity space (x mirrored)
    this.border={x0,x1,z0,z1}; const y0=-30, y1=70, g=new THREE.BufferGeometry(), P=[], I=[];
    const wall=(ax,az,bx,bz)=>{ const o=P.length/3; P.push(ax,y0,az, bx,y0,bz, bx,y1,bz, ax,y1,az); I.push(o,o+1,o+2, o,o+2,o+3); };
    wall(x0,z0,x1,z0); wall(x1,z0,x1,z1); wall(x1,z1,x0,z1); wall(x0,z1,x0,z0);
    g.setAttribute("position",new THREE.Float32BufferAttribute(P,3)); g.setIndex(I);
    const mat=new THREE.ShaderMaterial({transparent:true, depthWrite:false, side:THREE.DoubleSide, uniforms:{uCam:{value:camera.position}},
      vertexShader:"varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.0); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }",
      fragmentShader:"uniform vec3 uCam; varying vec3 vW; void main(){ float s=(vW.x+vW.z)*0.35+vW.y*0.35; float st=step(0.5,fract(s)); float d=length(vW-uCam); float a=0.32*(1.0-smoothstep(12.0,70.0,d))*st; if(a<0.01) discard; gl_FragColor=vec4(0.55,0.45,0.30,a); }"});
    if(this._border) scene.remove(this._border); this._border=new THREE.Mesh(g,mat); this._border.frustumCulled=false; this._border.renderOrder=5; scene.add(this._border); },
  // Looty Bay's sea (the game draws it with its own water system, so it isn't in the scene data): sea level is y=0
  waterY:null,
  makeWater(){ if(!this._water){ const N=128, d=new Uint8Array(N*N*4); const h=(x,y)=>Math.sin(x*0.39+Math.cos(y*0.21)*2)*0.5+Math.sin(y*0.33+Math.sin(x*0.17)*2)*0.5+Math.sin((x+y)*0.71)*0.25;
      for(let y=0;y<N;y++) for(let x=0;x<N;x++){ const a=2*Math.PI/N, hx=h((x+1)*a*N/6.28*0.5,y*a*N/6.28*0.5)-h((x-1)*a*N/6.28*0.5,y*a*N/6.28*0.5), hy=h(x*a*N/6.28*0.5,(y+1)*a*N/6.28*0.5)-h(x*a*N/6.28*0.5,(y-1)*a*N/6.28*0.5); const i=(y*N+x)*4; d[i]=128+hx*90; d[i+1]=128+hy*90; d[i+2]=255; d[i+3]=255; }
      const nt=new THREE.DataTexture(d,N,N,THREE.RGBAFormat); nt.wrapS=nt.wrapT=THREE.RepeatWrapping; nt.repeat.set(900,900); nt.needsUpdate=true;
      const mat=new THREE.MeshStandardMaterial({color:0x2f7f86, roughness:0.12, metalness:0.15, transparent:true, opacity:0.86, normalMap:nt, normalScale:new THREE.Vector2(0.35,0.35), depthWrite:true});
      this._water=new THREE.Mesh(new THREE.PlaneGeometry(9000,9000),mat); this._water.rotation.x=-Math.PI/2; this._water.position.y=0.0; this._water.receiveShadow=true; this._waterTex=nt; }
    this.waterY=0.0; scene.add(this._water); },
  waterUpdate(dt){ if(this._waterTex&&this._water.parent){ this._waterTex.offset.x+=dt*0.004; this._waterTex.offset.y+=dt*0.0025; } },
  clampBorder(p, r=0.4){ const b=this.border; if(!b||!p) return; if(p.x<b.x0+r) p.x=b.x0+r; if(p.x>b.x1-r) p.x=b.x1-r; if(p.z<b.z0+r) p.z=b.z0+r; if(p.z>b.z1-r) p.z=b.z1-r;
  },
  // top-down picture of the real map for the HUD minimap (rendered once)
  minimapImage(){ if(this._mm) return this._mm; const n=this.nav, sc=this.mapName==='salecenter'||!n; const x0=sc?-220:n.xmin, x1=sc?160:n.xmin+n.W*n.res, z0=sc?-170:n.zmin, z1=sc?160:n.zmin+n.H*n.res, W=1024, H=Math.round(W*(z1-z0)/(x1-x0));
    const cam=new THREE.OrthographicCamera(x0,x1,-z0,-z1,1,900); cam.position.set(0,450,0); cam.up.set(0,0,-1); cam.lookAt(0,0,0); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
    const rt=new THREE.WebGLRenderTarget(W,H); const fog=scene.fog; scene.fog=null; const hidden=[]; scene.traverse(o=>{ if((o.isSkinnedMesh||o.isSprite||o===this._city||o===this._ring||o===this._border)&&o.visible){ hidden.push(o); o.visible=false; } });
    renderer.setRenderTarget(rt); renderer.render(scene,cam); const px=new Uint8Array(W*H*4); renderer.readRenderTargetPixels(rt,0,0,W,H,px); renderer.setRenderTarget(null); scene.fog=fog; hidden.forEach(o=>o.visible=true); rt.dispose();
    const c=document.createElement("canvas"); c.width=W; c.height=H; const g=c.getContext("2d"), id=g.createImageData(W,H);
    for(let y=0;y<H;y++) id.data.set(px.subarray((H-1-y)*W*4,(H-y)*W*4), y*W*4);
    // Rob Run's flat sandy minimap look: luminance mapped onto a beige→brown ramp
    const d=id.data; for(let i=0;i<d.length;i+=4){ const l=(0.3*d[i]+0.59*d[i+1]+0.11*d[i+2])/255, t=Math.pow(1-l,1.2); d[i]=226-110*t; d[i+1]=196-112*t; d[i+2]=150-100*t; d[i+3]=255; }
    g.putImageData(id,0,0);
    return this._mm={canvas:c, x0, z0, ppm:W/(x1-x0)}; },
  unload(){ if(this._city) scene.remove(this._city); if(this._ring){ scene.remove(this._ring); this._ring=null; } if(this._water) scene.remove(this._water); this.waterY=null; if(this._border){ scene.remove(this._border); this._border=null; } this.border=null; if(this.map){ scene.remove(this.map.group); scene.remove(this.collider); this.map.group.traverse(o=>{ if(o.geometry) o.geometry.dispose(); }); if(this.collider) this.collider.geometry.dispose(); }
    this.map=null; this.collider=null; this.nav=null; this._cw=null; this._carved=false; this._df=null; this._mm=null; if(typeof HUD!=="undefined") HUD.mapImg=null;
    for(const px of Doors.proxies){ const i=Combat.dynamicSolids.indexOf(px); if(i>=0) Combat.dynamicSolids.splice(i,1); } Doors.list=[]; Doors.boxes=[]; Doors.proxies=[]; Glass.reset(); },
  groundAt(x,z){ const n=this.nav; if(!n) return 0; const fx=(x-n.xmin)/n.res, fz=(z-n.zmin)/n.res;
    const ix=clamp(Math.floor(fx),0,n.W-2), iz=clamp(Math.floor(fz),0,n.H-2), tx=clamp(fx-ix,0,1), tz=clamp(fz-iz,0,1);
    const g=n.ground, W=n.W; const a=g[iz*W+ix], b=g[iz*W+ix+1], c=g[(iz+1)*W+ix], d=g[(iz+1)*W+ix+1];
    return lerp(lerp(a,b,tx),lerp(c,d,tx),tz); },
  // precise ground via ray (falls back to nav height)
  _ray:new THREE.Raycaster(),
  /* the real floor under a point (building floors sit above the terrain the nav grid samples) */
  // where a person actually stands here: an upward floor with head room, nearest the room's floor level (ref)
  standY(x,z,ref){ if(ref==null) ref=this.groundAt(x,z); if(!this.collider) return ref; const r=this._ray; r.set(V3(x,ref+6,z),V3(0,-1,0)); r.far=12; r.firstHitOnly=false;
    const H=r.intersectObject(this.collider,false).map(h=>({y:h.point.y, up:h.face&&h.face.normal.y>0.5})); r.firstHitOnly=true; H.sort((a,b)=>b.y-a.y);
    let best=null; for(let i=0;i<H.length;i++){ const h=H[i]; if(!h.up) continue; let room=true; for(let j=0;j<i;j++){ const d=H[j].y-h.y; if(d>0.05&&d<1.75){ room=false; break; } } if(!room) continue; if(!best||Math.abs(h.y-ref)<Math.abs(best-ref)) best=h.y; }
    return best!=null?best:this.floorAt(x,z); },
  floorAt(x,z,up=3.0){ const g=this.groundAt(x,z); if(!this.collider) return g; const y=this.groundRay(x,z,g+up); return (y>g-1&&y<g+up)?y:g; },
  groundRay(x,z,fromY=200){ this._ray.set(V3(x,fromY,z),V3(0,-1,0)); this._ray.far=400; this._ray.firstHitOnly=true; const h=this._ray.intersectObject(this.collider,false)[0]; return h?h.point.y:this.groundAt(x,z); },
  walkable(x,z){ const n=this.nav; const ix=Math.floor((x-n.xmin)/n.res), iz=Math.floor((z-n.zmin)/n.res); if(ix<0||iz<0||ix>=n.W||iz>=n.H) return false; return n.walk[iz*n.W+ix]===1; },
  // line of sight (static world only)
  los(a,b){ const d=b.clone().sub(a), L=d.length(); this._ray.set(a,d.divideScalar(L)); this._ray.far=L-0.1; this._ray.firstHitOnly=true; return this._ray.intersectObject(this.collider,false).length===0 && !Doors.blocks(a,b.clone()); },
  // A* on the nav grid (8-neighbour), returns world-space waypoints
  /* cars only drive where there's room for a car: the walk grid shrunk by 2 m on every side (roads, lots, wide gaps) */
  carWalk(){ if(this._cw) return this._cw; const n=this.nav, W=n.W, H=n.H, k=Math.max(1,Math.round(2/n.res)); /* ~2 m clearance whatever the cell size */ const a=n.walk, t=new Uint8Array(W*H), o=new Uint8Array(W*H);
    for(let z=0;z<H;z++) for(let x=0;x<W;x++){ let ok=1; for(let d=-k;d<=k&&ok;d++){ const X=x+d; if(X<0||X>=W||!a[z*W+X]) ok=0; } t[z*W+x]=ok; }
    for(let z=0;z<H;z++) for(let x=0;x<W;x++){ let ok=1; for(let d=-k;d<=k&&ok;d++){ const Z=z+d; if(Z<0||Z>=H||!t[Z*W+x]) ok=0; } o[z*W+x]=ok; }
    /* never under a roof: no driving into the Sale Center hangar or any building */
    if(this.collider){ const r=new THREE.Raycaster(); r.firstHitOnly=true; r.far=40; const up=new THREE.Vector3(0,1,0), p=new THREE.Vector3();
      for(let z=0;z<H;z++) for(let x=0;x<W;x++){ const i=z*W+x; if(!o[i]) continue; const wx=n.xmin+(x+0.5)*n.res, wz=n.zmin+(z+0.5)*n.res; p.set(wx,this.groundAt(wx,wz)+1.2,wz); r.set(p,up); if(r.intersectObject(this.collider,false).length) o[i]=0; } }
    return this._cw=o; },
  carWalkable(x,z){ const n=this.nav, c=this.carWalk(); const ix=Math.floor((x-n.xmin)/n.res), iz=Math.floor((z-n.zmin)/n.res); if(ix<0||iz<0||ix>=n.W||iz>=n.H) return false; return c[iz*n.W+ix]===1; },
  path(from, to, maxIter=250000, grid){ if(!this._carved&&typeof Doors!=="undefined"&&Doors.list.length){ this._carved=true; Doors.carveNav(); }
    const n=Object.assign({},this.nav), W=n.W, H=n.H, res=n.res; if(grid) n.walk=grid;
    const cell=(x,z)=>[clamp(Math.floor((x-n.xmin)/res),0,W-1), clamp(Math.floor((z-n.zmin)/res),0,H-1)];
    let [sx,sz]=cell(from.x,from.z), [tx,tz]=cell(to.x,to.z);
    const nearestWalk=(x,z)=>{ if(n.walk[z*W+x]) return [x,z]; for(let r=1;r<Math.ceil(5/res);r++) for(let dz=-r;dz<=r;dz++) for(let dx=-r;dx<=r;dx++){ const X=x+dx,Z=z+dz; if(X>=0&&Z>=0&&X<W&&Z<H&&n.walk[Z*W+X]) return [X,Z]; } return [x,z]; };
    [sx,sz]=nearestWalk(sx,sz); [tx,tz]=nearestWalk(tx,tz);
    const start=sz*W+sx, goal=tz*W+tx;
    const g=new Float32Array(W*H).fill(Infinity), came=new Int32Array(W*H).fill(-1), closed=new Uint8Array(W*H);
    const heap=[]; const push=(i,f)=>{ heap.push([f,i]); let k=heap.length-1; while(k>0){ const p=(k-1)>>1; if(heap[p][0]<=heap[k][0]) break; [heap[p],heap[k]]=[heap[k],heap[p]]; k=p; } };
    const pop=()=>{ const top=heap[0], last=heap.pop(); if(heap.length){ heap[0]=last; let k=0; for(;;){ const l=2*k+1, r=l+1; let m=k; if(l<heap.length&&heap[l][0]<heap[m][0]) m=l; if(r<heap.length&&heap[r][0]<heap[m][0]) m=r; if(m===k) break; [heap[m],heap[k]]=[heap[k],heap[m]]; k=m; } } return top; };
    const hfun=i=>{ const x=i%W, z=(i/W)|0, dx=Math.abs(x-tx), dz=Math.abs(z-tz); return (dx+dz)+(Math.SQRT2-2)*Math.min(dx,dz); };
    g[start]=0; push(start,hfun(start)); let it=0, found=false;
    while(heap.length && it++<maxIter){
      const [,c]=pop(); if(closed[c]) continue; closed[c]=1; if(c===goal){found=true;break;}
      const cx=c%W, cz=(c/W)|0;
      for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++){ if(!dx&&!dz) continue; const X=cx+dx, Z=cz+dz; if(X<0||Z<0||X>=W||Z>=H) continue; const ni=Z*W+X; if(!n.walk[ni]||closed[ni]) continue; if(!grid&&Math.abs(n.ground[ni]-n.ground[c])>Math.max(0.6,res*0.75)) continue; /* no climbing walls or dropping off ledges: stairs only */
        if(dx&&dz && (!n.walk[cz*W+X]||!n.walk[Z*W+cx])) continue;
        const edge=(!n.walk[ni-1]||!n.walk[ni+1]||!n.walk[ni-W]||!n.walk[ni+W])?0.9:0; /* keep a body's width off walls and rails */ const ng=g[c]+(dx&&dz?Math.SQRT2:1)+edge; if(ng<g[ni]){ g[ni]=ng; came[ni]=c; push(ni,ng+hfun(ni)); } }
    }
    if(!found) return null;
    const cells=[]; for(let c=goal;c!==-1;c=came[c]) cells.push(c); cells.reverse();
    // string-pull: keep only corner points with walkable straight line
    const pts=cells.map(c=>V3(n.xmin+(c%W+0.5)*res, 0, n.zmin+(((c/W)|0)+0.5)*res));
    const out=[pts[0]]; let i=0;
    while(i<pts.length-1){ let j=pts.length-1; for(;j>i+1;j--) if(this._clearLine(pts[i],pts[j],grid)) break; out.push(pts[j]); i=j; }
    out.forEach(p=>p.y=this.groundAt(p.x,p.z)); return out;
  },
  _clearLine(a,b,grid){ const n=this.nav, d=Math.hypot(b.x-a.x,b.z-a.z), steps=Math.ceil(d/(n.res*0.5)); const f=grid?(x,z)=>this.carWalkable(x,z):(x,z)=>this.walkable(x,z);
    const gh=(x,z)=>{ const ix=clamp(Math.floor((x-n.xmin)/n.res),0,n.W-1), iz=clamp(Math.floor((z-n.zmin)/n.res),0,n.H-1); return n.ground[iz*n.W+ix]; }; let ph=gh(a.x,a.z);
    for(let s=1;s<=steps;s++){ const t=s/steps, x=lerp(a.x,b.x,t), z=lerp(a.z,b.z,t); if(s<steps&&!f(x,z)) return false; const h=gh(x,z); if(!grid&&Math.abs(h-ph)>Math.max(0.6,n.res*0.75)) return false; ph=h; } return true; },
  // walking distance (m) from p to every nav cell, through doors and up/down stairs only; cached briefly
  distField(p){ const n=this.nav; if(!n) return null; const W=n.W,H=n.H,res=n.res; const key=Math.floor(p.x/2)+","+Math.floor(p.z/2);
    if(this._df&&this._df.key===key&&performance.now()-this._df.t<8000) return this._df.d;
    if(!this._carved&&typeof Doors!=="undefined"&&Doors.list.length){ this._carved=true; Doors.carveNav(); }
    const d=new Float32Array(W*H).fill(Infinity); let sx=clamp(Math.floor((p.x-n.xmin)/res),0,W-1), sz=clamp(Math.floor((p.z-n.zmin)/res),0,H-1);
    const q=new Int32Array(W*H); let h=0,t=0; d[sz*W+sx]=0; q[t++]=sz*W+sx; const step=Math.max(0.6,res*0.75);
    while(h<t){ const c=q[h++], cx=c%W, cz=(c/W)|0, dc=d[c];
      for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++){ if(!dx&&!dz) continue; const X=cx+dx,Z=cz+dz; if(X<0||Z<0||X>=W||Z>=H) continue; const ni=Z*W+X; if(!n.walk[ni]||d[ni]<Infinity) continue; if(Math.abs(n.ground[ni]-n.ground[c])>step) continue; d[ni]=dc+(dx&&dz?1.414:1)*res; q[t++]=ni; } }
    this._df={key,t:performance.now(),d}; return d; },
  walkDist(field,x,z){ const n=this.nav; if(!field) return Infinity; const ix=Math.floor((x-n.xmin)/n.res), iz=Math.floor((z-n.zmin)/n.res); if(ix<0||iz<0||ix>=n.W||iz>=n.H) return Infinity; return field[iz*n.W+ix]; },
  indoorAt(p){ if(this._inT&&Game.time-this._inT<0.5&&this._inP&&this._inP.distanceTo(p)<1) return this._in; this._inT=Game.time; this._inP=p.clone(); let r=false;
    try{ if(this.collider){ const ray=this._ray; ray.set(V3(p.x,p.y+1.8,p.z),V3(0,1,0)); ray.far=25; ray.firstHitOnly=true; r=!!ray.intersectObject(this.collider,false)[0]; } }catch(e){} return this._in=r; },
  randomWalkable(cx,cz,rMin,rMax){ for(let k=0;k<60;k++){ const a=Math.random()*Math.PI*2, r=rand(rMin,rMax), x=cx+Math.cos(a)*r, z=cz+Math.sin(a)*r; if(this.walkable(x,z)) return V3(x,this.groundAt(x,z),z); } return null; },
};

/* capsule vs BVH collision (from three-mesh-bvh character controller approach) */
const Collide = (()=>{
  const seg=new THREE.Line3(), box=new THREE.Box3(), tv=V3(), tv2=V3();
  return function(pos, radius, height, vel){ // pos = feet position; modifies pos, returns {grounded}
    const bt=World.collider?.geometry.boundsTree; if(!bt) return {grounded:false};
    seg.start.set(pos.x, pos.y+radius, pos.z); seg.end.set(pos.x, pos.y+height-radius, pos.z);
    const before=seg.start.clone();
    box.makeEmpty(); box.expandByPoint(seg.start); box.expandByPoint(seg.end); box.min.addScalar(-radius); box.max.addScalar(radius);
    bt.shapecast({ intersectsBounds:b=>b.intersectsBox(box),
      intersectsTriangle:tri=>{ const d=tri.closestPointToSegment(seg, tv, tv2); if(d<radius){ const depth=radius-d, dir=tv2.sub(tv).normalize(); seg.start.addScaledVector(dir,depth); seg.end.addScaledVector(dir,depth); } } });
    const delta=seg.start.clone().sub(before);
    const grounded = delta.y > Math.abs(delta.length()*0.25) && vel.y<=0.5;
    if (grounded && delta.y>1e-5){ // standing on a slope: resolve straight up so you don't slide sideways down hills
      pos.y += Math.min(delta.lengthSq()/delta.y, radius); if(vel.y<0) vel.y=0; }
    else { pos.add(delta);
      if (delta.lengthSq()>1e-8){ const n=delta.clone().normalize(); const vn=vel.dot(n); if(vn<0) vel.addScaledVector(n,-vn); } }
    return {grounded};
  };
})();
