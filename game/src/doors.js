"use strict";
/* ============ doors: the game's own door objects, swinging on their real hinge ============ */
const Doors = { list:[], boxes:[], proxies:[],
  extract(M){
    for(const D of (M.doors||[])){ const g=D.group; if(!g.children.length) continue;
      // local bounds of the leaf
      const bb=new THREE.Box3(); g.children.forEach(c=>{ c.geometry.computeBoundingBox(); bb.union(c.geometry.boundingBox); });
      const sz=bb.getSize(V3()); if(sz.y<1.2) continue; const alongX=sz.x>=sz.z, w=alongX?sz.x:sz.z, th=Math.max(0.05,Math.min(0.2,alongX?sz.z:sz.x));
      const lo=alongX?bb.min.x:bb.min.z, hi=alongX?bb.max.x:bb.max.z;
      // hinge: the pivot if it sits at an edge (Rob Run doors are authored that way), otherwise the nearer edge
      let hl=0; if(Math.min(Math.abs(lo),Math.abs(hi))>0.2*w) hl=Math.abs(lo)<Math.abs(hi)?lo:hi; else hl=Math.abs(lo)<Math.abs(hi)?lo:hi;
      const hinge=new THREE.Group(); const hp=alongX?V3(hl,0,(bb.min.z+bb.max.z)/2):V3((bb.min.x+bb.max.x)/2,0,hl); hinge.position.copy(hp); g.add(hinge);
      [...g.children].filter(c=>c!==hinge).forEach(c=>{ c.position.sub(hp); hinge.add(c); });
      const dir=(Math.abs(lo-hl)>Math.abs(hi-hl))?-1:1; // from hinge towards the free edge, local
      const px=new THREE.Mesh(new THREE.BoxGeometry(alongX?w:th, sz.y, alongX?th:w), new THREE.MeshBasicMaterial({visible:false,side:THREE.DoubleSide}));
      px.position.set(alongX?dir*w/2:0,(bb.min.y+bb.max.y)/2,alongX?0:dir*w/2); hinge.add(px); this.proxies.push(px); Combat.dynamicSolids.push(px);
      const roll=D.name==="DynamicView"; /* the keypad garage gate rolls up */
      const d={roll, hp:hp.clone(), h:sz.y, locked:w>4&&!roll, name:D.name, group:g, hinge, px, alongX, w, th, a:0, target:0, open:false, y0:0, box:{c:V3(),yaw:0,half:V3(w/2-0.04,0,th/2+0.02),top:0,y0:0}};
      this.boxes.push(d.box); this.list.push(d); this.sync(d); }
    console.log("doors",this.list.length);
  },
  sync(d){ if(d.roll) d.hinge.position.y=d.hp.y+d.a*(d.h-0.3); else d.hinge.rotation.y=d.a; d.group.updateMatrixWorld(true); const c=d.px.getWorldPosition(V3()); const ax=V3(d.alongX?1:0,0,d.alongX?0:1).transformDirection(d.px.matrixWorld);
    d.box.c.set(c.x,0,c.z); d.box.yaw=Math.atan2(-ax.z,ax.x); const bb=new THREE.Box3().setFromObject(d.px); d.box.top=bb.max.y; d.box.y0=bb.min.y; d.y0=bb.min.y; },
  /* make every usable doorway walkable on the nav grid, so cops route through doors (and open them on the way) */
  carveNav(){ const n=World.nav; if(!n) return; for(const d of this.list){ if(d.locked) continue; const c=d.box.c, yaw=d.box.yaw, ax=V3(Math.cos(yaw),0,-Math.sin(yaw)), nm=V3(ax.z,0,-ax.x), hw=Math.max(0.45,d.w/2);
      for(let s=-3.5;s<=3.5;s+=0.2) for(let t=-hw;t<=hw;t+=0.2){ /* through thick facades too */ const x=c.x+ax.x*t+nm.x*s, z=c.z+ax.z*t+nm.z*s; const ix=Math.floor((x-n.xmin)/n.res), iz=Math.floor((z-n.zmin)/n.res); if(ix>=0&&iz>=0&&ix<n.W&&iz<n.H){ n.walk[iz*n.W+ix]=1; n.ground[iz*n.W+ix]=d.y0; } } } },
  centre(d){ return d.px.getWorldPosition(V3()).setY(d.y0); },
  nearest(p){ let best=null, bd=1e9; for(const d of this.list){ if(d.locked||Math.abs(p.y-d.y0)>1.6) continue; /* the big hangar gate stays shut */ const c=this.centre(d), dd=Math.hypot(p.x-c.x,p.z-c.z); if(dd<(d.roll?d.w/2+1.5:Math.max(1.8,d.w/2+0.6))&&dd<bd){ bd=dd; best=d; } } return best; },
  toggle(d,who){ Audio_.door(d,!d.open); if(d.open){ d.target=0; d.open=false; return; } const P=who||Player.pos; if(d.roll){ d.target=1; d.open=true; return; }
    // swing away from whoever opens it: try both directions, keep the one that moves the leaf away
    const test=a=>{ const k=d.a; d.a=a; this.sync(d); const q=d.px.getWorldPosition(V3()); d.a=k; this.sync(d); return Math.hypot(q.x-P.x,q.z-P.z); };
    d.target=test(Math.PI/2)>test(-Math.PI/2)?Math.PI/2:-Math.PI/2; d.open=true; },
  update(dt){ for(const d of this.list){ if(Math.abs(d.a-d.target)>1e-3){ const sp=d.roll?0.7:3.2; d.a+=clamp(d.target-d.a,-dt*sp,dt*sp); this.sync(d); } }
    if(!Game.inMatch||!Player.alive||Inv.shown) return; if(Mode.id==="survival"&&(Van.near||Loot.near)) return;
    const d=this.nearest(Player.pos), el=$("vanPrompt"); if(!d){ el.style.display="none"; return; }
    el.style.display="flex"; el.querySelector("span").textContent=d.open?"CLOSE":"OPEN"; el.querySelector("kbd").textContent=Menu.keyName(S.keys.interact||"KeyE");
    if(kHit("interact")) this.toggle(d); },
  collide(p,r,vel){ return Cover.collide.call({boxes:this.boxes.concat(Glass.boxes).filter(b=>p.y<b.top&&p.y+1.8>b.y0)},p,r,vel); },
  blocks(a,b){ if(!this.proxies.length) return false; const d=b.clone().sub(a), L=d.length(); this._r=this._r||new THREE.Raycaster(); this._r.set(a,d.divideScalar(L)); this._r.far=L; return this._r.intersectObjects(this.proxies,false).length>0; },
};

/* ============ breakable glass: every window pane is its own piece; any bullet shatters it and carries on ============ */
const Glass = { list:[], boxes:[], shards:null, sh:[],
  extract(M){ for(const m of (M.panes||[])){ const P=m.geometry.attributes.position.array, n=P.length/3; if(!n) continue;
      let sx=0,sz=0,y0=1e9,y1=-1e9; for(let i=0;i<n;i++){ sx+=P[i*3]; sz+=P[i*3+2]; y0=Math.min(y0,P[i*3+1]); y1=Math.max(y1,P[i*3+1]); } sx/=n; sz/=n;
      let cxx=0,czz=0,cxz=0; for(let i=0;i<n;i++){ const dx=P[i*3]-sx, dz=P[i*3+2]-sz; cxx+=dx*dx; czz+=dz*dz; cxz+=dx*dz; }
      const th=0.5*Math.atan2(2*cxz,cxx-czz), ax=Math.cos(th), az=Math.sin(th); let a0=1e9,a1=-1e9,b0=1e9,b1=-1e9;
      for(let i=0;i<n;i++){ const dx=P[i*3]-sx, dz=P[i*3+2]-sz, u=dx*ax+dz*az, v=-dx*az+dz*ax; a0=Math.min(a0,u); a1=Math.max(a1,u); b0=Math.min(b0,v); b1=Math.max(b1,v); }
      const cu=(a0+a1)/2, cv=(b0+b1)/2, c=V3(sx+ax*cu-az*cv,0,sz+az*cu+ax*cv);
      const g={mesh:m, broken:false, c, ax, az, w:a1-a0, t:b1-b0, y0, y1, box:null};
      if(y1-y0>0.5 && g.t<0.35 && g.w>0.2){ g.box={c, yaw:Math.atan2(-az,ax), half:V3(g.w/2,0,Math.max(0.05,g.t/2)), top:y1, y0}; this.boxes.push(g.box); }
      this.list.push(g); }
    console.log("glass panes",this.list.length); },
  pierce(ray, origin, dir, maxD){ const live=this.list.filter(g=>!g.broken); if(!live.length) return; ray.set(origin,dir); ray.far=maxD; ray.firstHitOnly=false;
    const hits=ray.intersectObjects(live.map(g=>g.mesh),false); ray.firstHitOnly=true; const done=new Set();
    for(const h of hits){ const g=live.find(x=>x.mesh===h.object); if(g&&!done.has(g)){ done.add(g); this.shatter(g,h.point,dir); } } },
  shatter(g, at, dir){ g.broken=true; g.mesh.visible=false; if(g.box){ const i=this.boxes.indexOf(g.box); if(i>=0) this.boxes.splice(i,1); }
    this.sound(at); const area=g.w*(g.y1-g.y0), N=Math.round(Math.min(90,Math.max(18,area*10)));
    if(!this.shards){ const geo=new THREE.BufferGeometry(); geo.setAttribute("position",new THREE.Float32BufferAttribute([0,0.06,0, -0.05,-0.04,0, 0.05,-0.03,0],3));
      this.shards=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({color:0xcfe3ea,transparent:true,opacity:0.65,side:THREE.DoubleSide,depthWrite:false}),600); this.shards.frustumCulled=false; this.shards.count=0; scene.add(this.shards); }
    for(let k=0;k<N;k++){ if(this.sh.length>=600) this.sh.shift(); const u=(Math.random()-0.5)*g.w, y=g.y0+Math.random()*(g.y1-g.y0);
      const p=V3(g.c.x+g.ax*u, y, g.c.z+g.az*u), near=Math.max(0,1-p.distanceTo(at)/1.5);
      const v=V3((Math.random()-0.5)*1.2,Math.random()*0.8,(Math.random()-0.5)*1.2).addScaledVector(dir,0.6+near*3);
      this.sh.push({p, v, r:V3(Math.random()*6,Math.random()*6,Math.random()*6), w:V3(rand(-12,12),rand(-12,12),rand(-12,12)), s:rand(0.6,1.8), life:6, rest:false, fy:World.floorAt(p.x,p.z,Math.max(0.3,y-g.y0+0.3))}); } },
  update(dt){ if(!this.shards) return; const M=new THREE.Matrix4(), q=new THREE.Quaternion(), e=new THREE.Euler(), S=V3(); let n=0;
    this.sh=this.sh.filter(o=>(o.life-=dt)>0);
    for(const o of this.sh){ if(!o.rest){ o.v.y-=9.8*dt; o.p.addScaledVector(o.v,dt); o.r.addScaledVector(o.w,dt); if(o.p.y<=o.fy+0.005){ o.p.y=o.fy+0.005; o.rest=true; o.r.x=-Math.PI/2; o.r.y=0; } }
      const f=Math.min(1,o.life/1.5); e.set(o.r.x,o.r.y,o.r.z); q.setFromEuler(e); S.setScalar(o.s*f); M.compose(o.p,q,S); this.shards.setMatrixAt(n++,M); }
    this.shards.count=n; this.shards.instanceMatrix.needsUpdate=true; },
  sound(at){ const d=at?camera.position.distanceTo(at):5, vol=Math.max(0.08,1-d/60); if(at&&Audio_.at(Audio_.has('glass_m')?'glass_m':'glass',at,1,70)) return; if(Audio_.playReal&&Audio_.playReal('glass',vol,null,0.9+Math.random()*0.2)) return;
    try{ const a=Audio_.ctx(), t=a.currentTime; const src=a.createBufferSource(); src.buffer=Audio_._noise; const f=a.createBiquadFilter(); f.type="highpass"; f.frequency.value=2500; const g=a.createGain(); g.gain.setValueAtTime(0.55*vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.45); src.connect(f).connect(g).connect(Audio_.master); src.start(t); src.stop(t+0.5);
      for(let k=0;k<7;k++){ const o=a.createOscillator(), og=a.createGain(), tt=t+0.02+Math.random()*0.35; o.type="sine"; o.frequency.value=3000+Math.random()*4500; og.gain.setValueAtTime(0.06*vol,tt); og.gain.exponentialRampToValueAtTime(0.0005,tt+0.12); o.connect(og).connect(Audio_.master); o.start(tt); o.stop(tt+0.14); } }catch(e){} },
  reset(){ this.list=[]; this.boxes=[]; this.sh=[]; if(this.shards){ this.shards.count=0; } },
};
