"use strict";
/* ============ modes: Firing Range, Vehicle Range, Sale Center Survival (cop waves) ============ */
const Stats = {
  session:null,
  reset(){ this.session={shots:0,hits:0,heads:0,kills:0,ttk:[],dmg:0,score:0,money:0}; },
  shot(W){ this.session.shots++; const w=Profile.weapons[W.id]||(Profile.weapons[W.id]={shots:0,hits:0,heads:0,kills:0}); w.shots++; Profile.totals.shots++; },
  hit(W,part,res){ const s=this.session, w=Profile.weapons[W.id]; s.hits++; Profile.totals.hits++; w.hits++; if(part==="head"){ s.heads++; w.heads++; Profile.totals.heads++; } s.dmg+=res.dmg||0;
    if(res.kill){ s.kills++; w.kills++; Profile.totals.kills++; s.ttk.push(res.ttk); Mode.onKill&&Mode.onKill(part,res); } },
};
Stats.reset();

const Mode = { id:null, infiniteAmmo:true, limited:false,
  setAmmo(m){ this.infiniteAmmo=m==="inf"; this.limited=m==="limited"; }, allowSwap:true, actors:[], cars:[], cops:[], timer:0, onKill:null, onPlayerDown:null,
  clear(){ HUD.copMarkers(false); HUD.vanMarker&&HUD.vanMarker(false); Audio_.hush(true); Van.clear(); Loot.clear(); Drill.clear&&Drill.clear(); Mode.noFire=false; Mode.pistolOnly=false; Player.sel=-1; Player.gunHolder.visible=true; if(this.id==="survival" && Player._rangeSlots){ S.slots=Player._rangeSlots; S.activeSlot=0; Player._rangeSlots=null; saveSettings(); }
    for(const a of this.actors) a.dispose&&a.dispose(); for(const c of this.cars){ for(const k of c.cops||[]) if(!this.cops.includes(k)) k.dispose(); c.dispose(); } for(const c of this.cops) c.dispose(); this.actors=[]; this.cars=[]; this.cops=[]; FX.clearHoles(); this.onKill=null; this.onPlayerDown=null; this.update=null; for(const o of this.props||[]) scene.remove(o); this.props=[]; Cover.clear(); Grenades.clear(); Inventory.useT=0; },
};

/* ---- layout on the real Sale Center map ---- */
// open desert east of the hangars (clear of the compound walls/fences): you look down -Z, lanes run 10–150 m
const RANGE = {spawn:V3(111,0,76), fwd:V3(0,0,-1), side:V3(1,0,0)}; RANGE.yaw=Math.atan2(-RANGE.fwd.x,-RANGE.fwd.z);
const rangePt=(d,s,o=RANGE)=>o.spawn.clone().addScaledVector(o.fwd,d).addScaledVector(o.side,s);
const yawFacing=f=>Math.atan2(-f.x,-f.z);
// vehicle range: wide open flat ground between the hangars and the eastern dunes
const VRANGE = {spawn:V3(62,0,-8), fwd:V3(0,0,-1), side:V3(1,0,0)}; VRANGE.yaw=yawFacing(VRANGE.fwd);
function rangeMarkers(o=RANGE){
  const props=[];
  for(const d of [10,25,50,75,100,150]){
    for(const sd of [-14, 14]){
      const q=rangePt(d,sd,o), x=q.x, z=q.z;
      const y=World.groundAt(x,z);
      const t=canvasTex(256,128,(g,w,h)=>{ g.fillStyle="#f2c94c"; g.fillRect(0,0,w,h); g.fillStyle="#151515"; g.fillRect(6,6,w-12,h-12); g.fillStyle="#f2c94c"; g.font="900 76px Roboto, Arial"; g.textAlign="center"; g.textBaseline="middle"; g.fillText(d+" M",w/2,h/2+4); });
      const s=d>=75?2.4:d>=50?1.6:1.1;
      const m=new THREE.Mesh(new THREE.PlaneGeometry(1.6*s,0.8*s), new THREE.MeshBasicMaterial({map:t,side:THREE.DoubleSide})); m.position.set(x,y+1.1+0.4*s,z); m.rotation.y=yawFacing(o.fwd); scene.add(m); props.push(m);
      const p=new THREE.Mesh(new THREE.CylinderGeometry(0.05,0.05,1.2+0.4*s,6), new THREE.MeshStandardMaterial({color:0x222222})); p.position.set(x,y+(1.2+0.4*s)/2,z); scene.add(p); props.push(p);
    }
  }
  return props;
}

/* ---- concrete cover (Rob Run's ConcreteSlab_04 prop) ---- */
/* cars and helicopters are solid: an oriented box from each vehicle's real model bounds, refreshed every frame */
const VehCollide={ t:-1, boxes:[],
  list(){ if(this.t===Game.time) return this.boxes; this.t=Game.time; this.boxes=[];
    for(const c of (Mode.cars||[])){ if(!c.g) continue; const bb=c.heli?HELI.body.bbox:(c.meta&&c.meta.data&&c.meta.data.bbox); if(!bb) continue;
      const ry=c.g.rotation.y, cx=(bb[0][0]+bb[1][0])/2, cz=(bb[0][2]+bb[1][2])/2, cs=Math.cos(ry), sn=Math.sin(ry);
      const P=c.g.position; const y0=c.heli?P.y:P.y, h=c.heli?Math.min(2.6,bb[1][1]-bb[0][1]):(bb[1][1]-bb[0][1])*0.85;
      this.boxes.push({c:V3(P.x+cx*cs+cz*sn,0,P.z-cx*sn+cz*cs), yaw:ry, half:V3((bb[1][0]-bb[0][0])/2*0.92,0,(bb[1][2]-bb[0][2])/2*0.95), top:y0+h, y0}); }
    return this.boxes; },
  collide(p,r,vel){ const bx=this.list().filter(b=>p.y<b.top&&p.y+1.8>b.y0); return bx.length?Cover.collide.call({boxes:bx},p,r,vel):false; } };
const Cover = { boxes:[],
  mat(){ if(this._m) return this._m; let m=null; World.map&&World.map.group.traverse(o=>{ if(!m&&o.isMesh&&/^ConcreteSlab_0[1-4]$/.test(o.userData.matName||"")) m=o.material; }); return this._m=m||new THREE.MeshStandardMaterial({color:0x9a958c,roughness:.95}); },
  // kind: "blocker" (waist-high, 4 m) | "small" (2 m blocker) | "wall" (slab stood upright, 2 m tall)
  // concrete slabs stood on edge: "wall" 4 m x 2 m (stand behind), "blocker" 4 m x 1.1 m (crouch behind), "small" 2 m x 1.1 m
  add(kind, pos, yaw){ const m=buildModel(PROPS.ConcreteSlab_04); m.group.traverse(o=>{ if(o.isMesh) o.material=this.mat(); });
    const g=new THREE.Group(); g.add(m.group); const h=kind==="wall"?2.0:1.1;
    m.group.rotation.x=Math.PI/2; m.group.scale.set(kind==="small"?0.5:1,1,h/2); m.group.position.y=h/2;
    g.position.copy(pos); g.position.y=World.groundAt(pos.x,pos.z)-0.03; g.rotation.y=yaw; scene.add(g); g.updateMatrixWorld(true);
    m.group.traverse(o=>{ if(o.isMesh) Combat.dynamicSolids.push(o); });
    const half=V3(kind==="small"?1.0:2.0,0,0.14), top=g.position.y+h;
    this.boxes.push({g, c:g.position.clone(), yaw, half, top, meshes:m.solids}); return g; },
  clear(){ for(const b of this.boxes){ scene.remove(b.g); for(const o of b.meshes){ const i=Combat.dynamicSolids.indexOf(o); if(i>=0) Combat.dynamicSolids.splice(i,1); } } this.boxes=[]; },
  // push a capsule (x/z circle) out of the boxes; land on top when above them
  collide(p, r, vel){ let grounded=false; for(const b of this.boxes){ const c=Math.cos(b.yaw), s=Math.sin(b.yaw), dx=p.x-b.c.x, dz=p.z-b.c.z;
      const lx=dx*c-dz*s, lz=dx*s+dz*c, qx=clamp(lx,-b.half.x,b.half.x), qz=clamp(lz,-b.half.z,b.half.z), ex=lx-qx, ez=lz-qz, d=Math.hypot(ex,ez);
      if(d>=r) continue;
      if(p.y>=b.top-0.25 && (vel?vel.y<=0:true)){ p.y=b.top; if(vel) vel.y=Math.max(0,vel.y); grounded=true; continue; }
      let nx,nz,push; if(d>1e-4){ nx=ex/d; nz=ez/d; push=r-d; } else { const px=b.half.x-Math.abs(lx), pz=b.half.z-Math.abs(lz); if(px<pz){ nx=Math.sign(lx)||1; nz=0; push=px+r; } else { nx=0; nz=Math.sign(lz)||1; push=pz+r; } }
      const wx=nx*c+nz*s, wz=-nx*s+nz*c; p.x+=wx*push; p.z+=wz*push; if(vel){ const vn=vel.x*wx+vel.z*wz; if(vn<0){ vel.x-=wx*vn; vel.z-=wz*vn; } } }
    return grounded; },
};
function placeCover(layout){ const sideYaw=yawFacing(layout.fwd);
  return (kinds)=>kinds.forEach(([k,d,s])=>Cover.add(k, rangePt(d,s,layout), sideYaw)); }

/* ===================== FIRING RANGE ===================== */
const RANGE_DISTS=[10,15,25,50,75,100,150], VEH_DISTS=[20,40,70,100,150];
const ARMOR_TIERS=[{id:"none",name:"None",armor:0},{id:"t1",name:"Light",armor:50},{id:"t2",name:"Medium",armor:75},{id:"t3",name:"Heavy",armor:110},{id:"t4",name:"Assault",armor:135},{id:"random",name:"Random",armor:-1}];
const botArmor=()=>{ const t=ARMOR_TIERS.find(x=>x.id===(RangeCfg.armorTier||"none"))||ARMOR_TIERS[0]; return t.armor<0?pick(ARMOR_TIERS.slice(0,5)).armor:t.armor; };
const RangeCfg = Store.load("rangecfg", {move:"random", distances:[15,25,50], perDist:1, speed:"game", hp:100, armorTier:"none", timed:false, duration:60, lane:6});
function startRange(){
  Mode.clear(); Mode.id="range"; Mode.setAmmo(RangeCfg.ammo||"inf"); Mode.allowSwap=true; Stats.reset();
  const sp=RANGE.spawn.clone(); sp.y=World.groundAt(sp.x,sp.z); Player.spawn(sp, RANGE.yaw); Inventory.reset(true); Player.godMode=true; 
  Mode.props=rangeMarkers();
  if(RangeCfg.cover!==false) placeCover(RANGE)([["blocker",3,0],["wall",3.2,-5],["wall",3.2,5]]);
  let k=0;
  for(const d of RangeCfg.distances) for(let i=0;i<RangeCfg.perDist;i++){
    // random spot around this distance band (±15% range, anywhere across the lanes), re-rolled every respawn
    const pickHome=()=>{ const q=rangePt(clamp(d*rand(0.85,1.15),6,160), rand(-17,17)); return V3(q.x,World.groundAt(q.x,q.z),q.z); };
    const h=pickHome();
    const b=new RangeBot(h, yawFacing(RANGE.fwd.clone().negate()), {move:RangeCfg.move, speedMode:RangeCfg.speed||"game", hp:100, armor:botArmor(), lane:RangeCfg.lane, respawn:RangeCfg.timed?0.8:1.6});
    b.pickHome=pickHome; Mode.actors.push(b); k++;
  }
  Mode.timer = RangeCfg.timed ? RangeCfg.duration : 0; Mode.running=true;
  Mode.onKill=(part,res)=>{ if(RangeCfg.timed){ Stats.session.score += 100 + (part==="head"?50:0) + Math.max(0, Math.round(60-res.ttk*60)); } };
  Mode.update=(dt)=>{ for(const a of Mode.actors) a.update(dt);
    if(RangeCfg.timed && Mode.running){ Mode.timer-=dt; if(Mode.timer<=0){ Mode.timer=0; Mode.running=false; finishChallenge(); } } };
  HUD.setMode(RangeCfg.timed?"CHALLENGE":"FIRING RANGE", BOT_MOVES[RangeCfg.move].name);
}
function finishChallenge(){
  const s=Stats.session, acc=s.shots?s.hits/s.shots:0; s.score=Math.round(s.score*(0.5+acc));
  const key=`range_${RangeCfg.move}_${RangeCfg.distances.join("-")}_${S.loadout.fam}_${S.loadout.mk}`;
  const prev=Profile.bests[key]||0; const pb=s.score>prev; if(pb) Profile.bests[key]=s.score; saveProfile();
  Menu.results({title:"CHALLENGE COMPLETE", score:s.score, pb, prev, rows:[["Kills",s.kills],["Headshots",s.heads],["Accuracy",(acc*100).toFixed(1)+"%"],["Avg TTK",s.ttk.length?(s.ttk.reduce((a,b)=>a+b,0)/s.ttk.length*1000).toFixed(0)+" ms":"—"],["Weapon",`${Player.F.name} MK${S.loadout.mk}`]]});
}

/* ===================== VEHICLE RANGE ===================== */
const VehCfg = Store.load("vehcfg", {veh:"random", speedMode:"random", speedVal:80, dists:[40], dir:"both", occ:"front", route:"pass", maxCars:2, ammo:"inf"});
// polyline with rounded corners (radius R), sampled every ds metres
function roundedPath(pts, R, ds=0.5){
  const out=[pts[0].clone()];
  for(let i=1;i<pts.length;i++){
    const A=out[out.length-1], B=pts[i], C=pts[i+1];
    let end=B;
    if(C){ const u1=B.clone().sub(A).setY(0).normalize(), u2=C.clone().sub(B).setY(0).normalize(); const th=Math.acos(clamp(u1.dot(u2),-1,1));
      if(th>0.01){ const t=Math.min(R*Math.tan(th/2), A.distanceTo(B)*0.9, B.distanceTo(C)*0.45), r=t/Math.tan(th/2); const T1=B.clone().addScaledVector(u1,-t);
        const L=A.distanceTo(T1); for(let d=ds; d<L; d+=ds) out.push(A.clone().lerp(T1,d/L)); out.push(T1.clone());
        const sgn=Math.sign(u1.x*u2.z-u1.z*u2.x); let h=Math.atan2(u1.x,u1.z), p=T1.clone(); const n=Math.ceil(r*th/ds);
        for(let k=0;k<n;k++){ h-=sgn*(th/n); p=p.clone().add(V3(Math.sin(h),0,Math.cos(h)).multiplyScalar(r*th/n)); p.curve=r; out.push(p); }
        continue; } }
    const L=A.distanceTo(end); for(let d=ds; d<L; d+=ds) out.push(A.clone().lerp(end,d/L)); out.push(end.clone());
  }
  return out;
}
// speed profile: top speed on straights, physical cornering speed in bends, real braking/acceleration
function speedProfile(path, top, vEnd=null, acc=4.5, grip=7.5){
  const n=path.length, lim=path.map(p=>p.curve?Math.min(top,Math.sqrt(grip*p.curve)):top), v=new Float32Array(n); v[0]=top; if(vEnd!=null) lim[n-1]=Math.min(top,vEnd);
  const seg=i=>path[i].distanceTo(path[i+1]);
  for(let i=0;i<n-1;i++) v[i+1]=Math.min(lim[i+1], Math.sqrt(v[i]*v[i]+2*acc*seg(i)));
  for(let i=n-2;i>=0;i--) v[i]=Math.min(v[i], Math.sqrt(v[i+1]*v[i+1]+2*8*seg(i)));
  return v;
}
function vehicleRoute(sp, cfg){
  const D=+cfg.dist, dir=cfg.dir==="lr"?1:cfg.dir==="rl"?-1:(Math.random()<.5?1:-1), O=VRANGE;
  const style=cfg.route==="mixed"?pick(["pass","cross","drift","headon"]):cfg.route;
  // how far the road runs clear (no buildings/fences) on each side, so cars never drive through the map
  const run=(d,s0,sd)=>{ let L=0; for(let k=1;k<=200;k++){ const q=rangePt(d,s0+sd*k,O); if(!World.walkable(q.x,q.z)) break; L=k; } return L; };
  const startLen=Math.min(170, run(D,0,-dir)), endLen=Math.min(170, run(D,0,dir));
  const P0=rangePt(D,-dir*startLen,O);
  if(style==="cross") return {dir, pts:[P0, rangePt(D,dir*endLen,O)]};
  // drive across in front of you, turn toward you, then pass you side-on (parallel to your view) and keep going behind
  if(style==="headon"){ // straight at you down the range, full-speed handbrake into a broadside stop, crew bails out behind it
    const vd=22, slide=vd*vd/(2*DRIFT_DECEL), taken=Mode.cars.map(c=>c.stopAt||c.g.position);
    let lat=0; for(let k=0;k<30;k++){ lat=rand(-10,10); const q=rangePt(D,lat,O); if(taken.every(p=>Math.hypot(p.x-q.x,p.z-q.z)>9)) break; }
    let far=D+slide+40; for(let k=0;k<40;k++){ const q=rangePt(far+5,lat,O); if(!World.walkable(q.x,q.z)||far>D+slide+170) break; far+=5; }
    return {dir, drift:true, vEnd:vd, stopAt:rangePt(D,lat,O), pts:[rangePt(far,lat,O), rangePt(D+slide,lat,O)]}; }
  if(style==="drift"){ // cross in front, turn toward you, then e-brake 90° drift to a broadside stop at the road distance
    const vd=22, slide=vd*vd/(2*DRIFT_DECEL), taken=Mode.cars.map(c=>c.stopAt||c.g.position);
    let lat=0; for(let k=0;k<30;k++){ lat=rand(-14,14); const q=rangePt(D,lat,O); if(taken.every(p=>Math.hypot(p.x-q.x,p.z-q.z)>9)) break; }
    return {dir, drift:true, vEnd:vd, stopAt:rangePt(D,lat,O), pts:[P0, rangePt(D+slide+45,lat,O), rangePt(D+slide,lat,O)]}; }
  const off=dir*rand(5,11), back=Math.min(150, run(0,off,-1)>0?140:60);
  return {dir, pts:[P0, rangePt(D,off,O), rangePt(-back,off,O)]};
}
/* the game's Romanov R8 helicopter: flies in low, flares, lands on its skids, the crew jumps out and fights from behind it */
class Heli {
  constructor(n){ const H=HELI; this.v={name:"Romanov R8"}; this.heli=true; this.meta={len:8.5}; this.g=new THREE.Group(); this.solids=[];
    const body=buildModel(H.body); this.g.add(body.group); this.solids=body.solids||[]; for(const m of this.solids){ m.userData.car=this; Combat.dynamicSolids.push(m); }
    const mk=(d,cx,cy,cz)=>{ const piv=new THREE.Group(); piv.position.set(cx,cy,cz); const m=buildModel(d).group; m.position.set(-cx,-cy,-cz); piv.add(m); this.g.add(piv); return piv; };
    this.rotor=mk(H.main,0.002,0,-0.106); this.tail=mk(H.tail,0.271,1.837,-5.882); /* spin about the real rotor hubs */
    this.seats=[[0.42,1.0,2.05],[-0.42,1.0,2.05],[0.45,1.0,1.05],[-0.45,1.0,1.05]] /* pilot + co-pilot up front, two in the back */.map((p,i)=>({i,p})); this.people=[];
    for(const s of this.seats.slice(0,n)){ const t=new Target({police:true}); const clip=CF.clips["Man_Car_Idle_Passenger"]?"Man_Car_Idle_Passenger":"Man_Rifle_Idle"; const ft=seatFoot(clip);
      t.root.position.set(s.p[0]-ft.x,s.p[1]-ft.y,s.p[2]-ft.z); t.seat=s; t.seatClip=clip; t.isDriver=s.i===0; t.ch.play(clip,{fade:0}); this.g.add(t.root); this.people.push(t); }
    scene.add(this.g); this.speed=0; this.done=false; this.cops=this.people.map(t=>new Cop(3,this,t)); }
  driverSide(){ return 1; }
  exitPoint(t){ const x=t.seat.p[0]>0?1.7:-1.7; return this.g.localToWorld(V3(x,0,t.seat.p[2]-0.3)); }
  fly(dt){ const P=this.g.position; this.ft=(this.ft||0)+dt;
    if(this.phase==="in"){ const to=this.land.clone().setY(P.y), d=to.clone().sub(P), L=d.length(); const sp=Math.min(32, Math.max(4,L*0.5)); this.speed=sp;
      if(L>0.5){ P.addScaledVector(d.normalize(),Math.min(L,sp*dt)); } const want=this.land.y+Math.min(40,8+L*0.25); P.y+=(want-P.y)*Math.min(1,dt*0.8);
      this.g.rotation.x=lerp(this.g.rotation.x, -clamp(sp/32,0,1)*0.22 + (L<25?0.18:0), dt*2); /* nose down flying in, flare up to stop */ if(L<1.2){ this.phase="down"; } }
    else if(this.phase==="down"){ this.speed=0; const h=P.y-this.land.y; P.y-=Math.min(h, Math.max(1.2,h*0.9)*dt); this.g.rotation.x=lerp(this.g.rotation.x,0,dt*3);
      if(h<0.03){ P.y=this.land.y; this.phase="landed"; return true; } }
    return false; }
  update(dt){ const spin=this.phase==="landed"?(this.cool=(this.cool||0)+dt, Math.max(14,40-this.cool*1.5)):40; this.rotor.rotation.y+=spin*dt; this.tail.rotation.x+=spin*1.6*dt;
    for(const t of this.people){ t.ch.mixer.update(dt); if(!t.alive){ t.deadT+=dt; } } }
  dispose(){ for(const m of this.solids){ const i=Combat.dynamicSolids.indexOf(m); if(i>=0) Combat.dynamicSolids.splice(i,1); } for(const t of this.people) t.dispose(); scene.remove(this.g); }
}
function spawnHeli(sp){ const n=VehCfg.occ==="driver"?1:VehCfg.occ==="front"?2:4; const h=new Heli(n); const D=+pick(VehCfg.dists&&VehCfg.dists.length?VehCfg.dists:[40]);
  /* follows the car settings: route (coming at you vs crossing / mixed) and direction (left→right, right→left, both) */
  const dir=VehCfg.dir==="lr"?1:VehCfg.dir==="rl"?-1:(Math.random()<.5?1:-1), style=VehCfg.route==="mixed"?pick(["pass","cross","drift","headon"]):VehCfg.route;
  let land=rangePt(D,rand(-10,10),VRANGE); for(const o of Mode.cars) if(o.land&&o.land.distanceTo(land)<14) land=rangePt(D,(Math.random()<.5?-1:1)*rand(15,24),VRANGE);
  land.y=World.groundAt(land.x,land.z); h.land=land;
  const from=style==="headon"? rangePt(D+rand(110,150),rand(-15,15),VRANGE) : rangePt(D+rand(-10,25),-dir*rand(120,150),VRANGE); from.y=land.y+40; h.g.position.copy(from);
  const yaw=Math.atan2(land.x-from.x,land.z-from.z); h.g.rotation.order="YXZ"; h.g.rotation.y=yaw; h.yaw=yaw; h.phase="in"; h.driftStop=true; for(const t of h.people) t.onKill=()=>{}; return h; }
function startVehicles(){
  Mode.clear(); Mode.id="vehicles"; Mode.setAmmo(VehCfg.ammo||"inf"); Stats.reset();
  const sp=VRANGE.spawn.clone(); sp.y=World.groundAt(sp.x,sp.z); Player.spawn(sp, VRANGE.yaw); Inventory.reset(true); Player.godMode=true;
  Mode.props=rangeMarkers(VRANGE);
  if(VehCfg.cover!==false) placeCover(VRANGE)([["small",2.5,0]]);
  let spawnT=0.3;
  Mode.update=(dt)=>{
    spawnT-=dt;
    if(spawnT<=0 && Mode.cars.filter(c=>!c.dead).length<(VehCfg.maxCars||2) && Mode.cars.length<(VehCfg.maxCars||2)+3){
      const v=VehCfg.veh==="random"?pick(VEHICLES):(VEHICLES.find(x=>x.id===VehCfg.veh)||VEHICLES[0]);
      const ms = VehCfg.speedMode==="custom"?Math.min(VehCfg.speedVal,v.kmh)/3.6 : rand(0.45,1)*v.kmh/3.6; // random by default
      const n=VehCfg.occ==="driver"?1:VehCfg.occ==="front"?2:4;
      if(VehCfg.heli&&Math.random()*100<(VehCfg.heliPct||50)){ Mode.cars.push(spawnHeli(sp)); spawnT=Math.max(4, 7+rand(0,4)); }
      else { const car=new Car(v,n); const R=vehicleRoute(sp, {...VehCfg, dist:pick(VehCfg.dists&&VehCfg.dists.length?VehCfg.dists:[VehCfg.dist||40])});
      car.route=roundedPath(R.pts, rand(12,18)); car.vprof=speedProfile(car.route, ms, R.drift?R.vEnd:null, v.acc||4.5, v.grip||7.5); car.s=0; car.i=0; car.speed=ms; car.top=ms; car.driftStop=!!R.drift; car.stopAt=R.stopAt||null;
      if(R.drift) car.cops=car.people.map(t=>new Cop(3, car, t));
      for(const t of car.people) t.onKill=()=>{};
      Mode.cars.push(car); spawnT=Math.max(1.2, 3.5+rand(0,2.5)); }
    }
    let hud=[];
    for(let i=Mode.cars.length-1;i>=0;i--){ const c=Mode.cars[i], P=c.route;
      if(c.heli){ if(!c.done&&c.fly(dt)){ c.yaw=c.g.rotation.y; arrive(c); } c.update(dt); if(c.done){ c.doneT=(c.doneT||0)+dt; const live=c.cops.some(k=>k.alive)||c.people.some(t=>t.alive); c.dead=!live; if(!live&&(c.deadT=(c.deadT||0)+dt)>8&&!Player.inView(c.g.position)){ for(const k of c.cops){ const j=Mode.cops.indexOf(k); if(j>=0) Mode.cops.splice(j,1); k.dispose(); } c.dispose(); Mode.cars.splice(i,1); } } hud.push(`Romanov R8 · ${c.phase==="landed"?"landed":(c.speed*3.6).toFixed(0)+" km/h"}`); continue; }
      if(!c.done && !c.coast && !c.coasted && driverDown(c)) startCoast(c);
      if(c.coast){ updateCoast(c,dt); c.update(dt); hud.push(`${c.v.name} · ${(c.speed*3.6).toFixed(0)} km/h`); continue; }
      if(c.drift||c.done){ // e-brake drift, then the occupants bail out and fight from behind the car
        if(c.drift && updateDrift(c,dt)){ c.drift=null; arrive(c); }
        c.update(dt); c.doneT=(c.doneT||0)+dt; const live=(c.cops||[]).some(k=>k.alive)||c.people.some(t=>t.alive);
        // driver killed: the car is gone a few seconds after the passengers are out (they stay and fight)
        /* the car stays until everyone from it is dead (then 8 s), never vanishing while its crew still fights */
        c.dead=!live; const gone = !live && (c.deadT=(c.deadT||0)+dt)>8 && !Player.inView(c.g.position);
        if(c.done && gone){ for(const k of c.cops||[]){ const j=Mode.cops.indexOf(k); if(j>=0) Mode.cops.splice(j,1); k.dispose(); } c.dispose(); Mode.cars.splice(i,1); }
        hud.push(`${c.v.name} · ${(c.speed*3.6).toFixed(0)} km/h`); continue; }
      // don't drive into other cars: brake for anything in our lane ahead
      const hd=V3(Math.sin(c.yaw||0),0,Math.cos(c.yaw||0)); let blocked=false;
      for(const o of Mode.cars){ if(o===c) continue; const d=o.g.position.clone().sub(c.g.position); d.y=0; const along=d.dot(hd), lat=Math.abs(d.x*hd.z-d.z*hd.x);
        if(along>0 && along<7+(c.cur||0)*0.9 && lat<2.8) blocked=true; }
      const want=blocked?0:c.vprof[c.i]; c.cur=c.cur==null?want:(want<c.cur?Math.max(want,c.cur-9*dt):Math.min(want,c.cur+4.5*dt)); c.speed=c.cur; let adv=c.speed*dt;
      while(adv>0 && c.i<P.length-1){ const L=P[c.i].distanceTo(P[c.i+1]), rem=L-c.s; if(adv<rem){ c.s+=adv; adv=0; } else { adv-=rem; c.s=0; c.i++; } }
      if(c.i>=P.length-1){ if(c.driftStop){ startDrift(c, Player.pos); continue; }
        /* end of its road: keep driving straight until it's well away and out of sight, then remove it */
        const far=c.g.position.distanceTo(Player.pos)>110; if(far||(c.exitT=(c.exitT||0)+dt)>25&&!Player.inView(c.g.position)){ c.dispose(); Mode.cars.splice(i,1); continue; }
        const last=P[P.length-1], prev=P[P.length-2]||last, dir=last.clone().sub(prev).setY(0).normalize(); P.push(last.clone().addScaledVector(dir,30)); c.vprof=Float32Array.from([...c.vprof, c.vprof[c.vprof.length-1]||c.top]); c.i=P.length-2; c.s=0; }
      const a=P[c.i], b=P[Math.min(P.length-1,c.i+1)], L=a.distanceTo(b)||1, x=lerp(a.x,b.x,c.s/L), z=lerp(a.z,b.z,c.s/L);
      const ahead=P[Math.min(P.length-1,c.i+4)]; const yaw=Math.atan2(ahead.x-a.x, ahead.z-a.z);
      c.x=x; c.z=z; c.yaw=yaw; placeCarOnGround(c, x, z, yaw); c.update(dt); hud.push(`${c.v.name} · ${(c.speed*3.6).toFixed(0)} km/h`); }
    for(const k of Mode.cops) k.update(dt, Game.time);
    for(let j=Mode.cops.length-1;j>=0;j--){ const k=Mode.cops[j]; if(!k.alive && k.deadT>6 && !Mode.cars.some(c=>(c.cops||[]).includes(k))){ k.dispose(); Mode.cops.splice(j,1); } }
    HUD.setSub(hud.slice(-2).join("<br>"));
  };
  HUD.setMode("VEHICLE RANGE", "");
}
const DRIFT_DECEL=9.5;
function startDrift(car, toward){
  const h=V3(Math.sin(car.yaw),0,Math.cos(car.yaw)), toP=toward.clone().sub(V3(car.x,0,car.z)).setY(0).normalize();
  // end broadside with the DRIVER side facing away from the shooter, so the crew bails out behind the car
  const v0=Math.max(car.speed,6), stop=V3(car.x,0,car.z).addScaledVector(h, v0*v0/(2*DRIFT_DECEL)), away=stop.clone().sub(toward).setY(0).normalize();
  const sd=car.driverSide(); let yaw1=car.yaw+Math.PI/2;
  for(const c of [car.yaw+Math.PI/2, car.yaw-Math.PI/2]){ const lx=V3(Math.cos(c),0,-Math.sin(c)).multiplyScalar(sd); if(lx.dot(away)>0){ yaw1=c; break; } }
  car.drift={h, v:v0, yaw0:car.yaw, yaw1, t:0, v0Time:v0/DRIFT_DECEL*0.85};
  Audio_.skid&&Audio_.skid(); car.speed=car.drift.v;
}
function updateDrift(car, dt){
  const d=car.drift; d.t+=dt; d.v=Math.max(0,d.v-DRIFT_DECEL*dt); car.speed=d.v;
  car.x+=d.h.x*d.v*dt; car.z+=d.h.z*d.v*dt;
  const T=Math.max(1.0,d.v0Time||1.2), k=clamp(d.t/T,0,1), e=k<0.5?2*k*k:1-Math.pow(-2*k+2,2)/2, sg=Math.sign(d.yaw1-d.yaw0);
  const settle=k>=1?Math.sin(Math.min(1,(d.t-T)/0.5)*Math.PI)*0.03*sg:0;
  car.yaw=d.yaw0+(d.yaw1-d.yaw0)*e+settle;
  placeCarOnGround(car, car.x, car.z, car.yaw); car.g.rotateZ(-sg*0.07*Math.sin(k*Math.PI)*Math.min(1,d.v/8)); car.g.updateMatrixWorld(true);
  if(Math.random()<dt*25 && d.v>2) FX.dust&&FX.dust(car.g.position.clone().addScaledVector(d.h,-car.meta.len*0.4));
  return d.v<=0 && d.t>=T+0.35;
}
// driver shot: the car rolls to a stop (slight drift off line), then any living passengers bail out and fight
function driverDown(car){ const d=car.people.find(t=>t.isDriver); return d && !d.alive; }
function startCoast(car){ car.coast={v:Math.max(car.speed,0.1), turn:rand(-0.25,0.25)}; car.drift=null; }
function updateCoast(car, dt){ const c=car.coast; c.v=Math.max(0,c.v-(c.v>8?6.5:4.5)*dt);
  { const hd=V3(Math.sin(car.yaw),0,Math.cos(car.yaw)); for(const o of Mode.cars){ if(o===car) continue; const d=o.g.position.clone().sub(car.g.position); d.y=0; if(d.dot(hd)>0 && d.length()<5.5) c.v=Math.max(0,c.v-30*dt); } } car.speed=c.v; car.yaw+=c.turn*dt*Math.min(1,c.v/6);
  car.x+=Math.sin(car.yaw)*c.v*dt; car.z+=Math.cos(car.yaw)*c.v*dt; placeCarOnGround(car, car.x, car.z, car.yaw);
  if(c.v<=0){ car.coast=null; car.coasted=true; if(!car.cops) car.cops=car.people.map(t=>new Cop(Mode.id==="survival"?Survival.wave:3, car, t)); car.driftStop=true; arrive(car); return true; } return false; }
function placeCarOnGround(c, x, z, yaw){
  const L=c.meta.len*0.4, fx=Math.sin(yaw), fz=Math.cos(yaw);
  const hf=World.groundAt(x+fx*L,z+fz*L), hb=World.groundAt(x-fx*L,z-fz*L);
  c.g.position.set(x,(hf+hb)/2,z); c.g.rotation.set(0,yaw,0); c.g.rotateX(-Math.atan2(hf-hb,2*L)); c.g.updateMatrixWorld(true);
}

/* ===================== SALE CENTER SURVIVAL ===================== */
const SURV = {van:V3(-57,0,-16.4), seller:V3(-69.1,0,-9.8), spawn:V3(-58,0,14), roadStarts:[V3(150,0,30),V3(140,0,-140),V3(-200,0,-30),V3(-120,0,140),V3(60,0,150),V3(150,0,-60)], vanB:V3(-57.04,0,-16.08), vanF:V3(-0.59,0,0.81), name:"Sale Center"};
/* Survival maps: Sale Center plus zones cut from Looty Bay (positions in trainer world coords) */
const MAPDEFS = {
  salecenter:{...SURV},
  bank:{name:"Bank", spawn:V3(-340.2,0,378), van:V3(-340.2,0,382.7), seller:V3(-340.2,0,386.2), vanB:V3(-340.2,0,386.2), vanF:V3(0,0,-1), vanTrade:3.5, carDrops:[V3(-352,0,348),V3(-360,0,348),V3(-344,0,348),V3(-368,0,348)], roadStarts:[]}, /* buyer inside the Payments & Ensurance desk; cops pull up out front */
  police:{name:"Police Station", spawn:V3(67,0,-1.5), van:V3(63.4,0,-1.5), seller:V3(60,0,-1.5), vanB:V3(60,0,-1.5), vanF:V3(1,0,0), vanTrade:3.4, roadStarts:[]}, /* the civ you talk to to join the cops, at reception */
  hotel:{name:"Grand Hotel", spawn:V3(339,0,232), van:V3(339,0,238.5), seller:V3(339,0,242), vanB:V3(339,0,242), vanF:V3(0,0,-1), vanTrade:3.5, roadStarts:[]}, /* main lobby reception */
  gallery:{name:"Art Gallery", spawn:V3(2.2,0,-114), van:V3(2.2,0,-118.7), seller:V3(2.2,0,-122), vanB:V3(2.2,0,-122), vanF:V3(0,0,1), vanTrade:3.3, vanY:3.51, roadStarts:[]}, /* behind the marble desk under the sign */
  stripclub:{name:"Strip Club", spawn:V3(463.3,0,-10.6), probe:2.6, van:V3(463.3,0,-10.2), seller:V3(463.3,0,-7.6), vanB:V3(463.3,0,-7.6), vanF:V3(0,0,-1), vanTrade:2.6, vanProbe:2.3, roadStarts:[]}, /* next to the cash register */
};
async function ensureMap(name){ if(!MAPDEFS[name]) name="salecenter"; if(World.mapName===name&&World.map) return;
  const ld=document.getElementById("mapLoading"); if(ld){ ld.style.display="flex"; ld.querySelector("span").textContent="Loading "+MAPDEFS[name].name+"…"; }
  Mode.clear&&Mode.clear(); World.unload(); await World.load("maps/"+name, name); for(const k of Object.keys(SURV)) delete SURV[k]; Object.assign(SURV, MAPDEFS.salecenter, MAPDEFS[name]); if(ld) ld.style.display="none"; }
const COP_LOADOUTS = w => w<3?pick([{fam:"dp_9",mk:1},{fam:"dp_9",mk:1},{fam:"jp_7",mk:1}]): w<4?{fam:"jp_7",mk:1}: w<5?{fam:"rc_556",mk:1}: /* early cops carry pistols, like a fresh MW-survival wave */ w<7?pick([{fam:"rc_556",mk:2},{fam:"kl_545",mk:2}]): pick([{fam:"star_h",mk:3},{fam:"kl_545",mk:3},{fam:"rc_556",mk:3}]);
class Cop extends Target {
  constructor(wave, car, seatTarget){
    super({police:true, hp:100, armor:Math.min(100,(wave-1)*15)});
    this.wave=wave; this.lo=COP_LOADOUTS(wave); this.W=weaponOf(this.lo.fam,this.lo.mk); this.F=FAMILIES.find(f=>f.f===this.lo.fam);
    this.acc=clamp((0.3+wave*0.04)*survD().acc,0,0.97); this.role=wave>=2&&Math.random()<0.25?"rush":Math.random()<0.4?"flank":"hold"; /* MW-survival style: some cops rush you */ this.flankSide=Math.random()<.5?1:-1; this._hp=this.hp+this.armor; this.react=survD().aimbot?0.12:clamp(0.9-wave*0.06,0.35,0.9);
    this.state="ride"; this.car=car; this.pos=V3(); this.yaw=0; this.path=null; this.pi=0; this.burst=0; this.nextShot=0; this.losT=0; this.repathT=0; this.seenT=0; this.crouch=false; this.strafeT=0; this.strafeDir=1; this.ammo=this.W.stats.mag; this.reloadT=0;
    const data=GUNS[`${this.F.gun}_m${this.lo.mk}`]||GUNS[`${this.F.gun}_m1`]; this.gun=buildModel(data); this.gunHolder=new THREE.Group(); this.gunHolder.add(this.gun.group); scene.add(this.gunHolder); this.gunHolder.visible=false;
    this.muzzle=gunMuzzle(this.gun); this.hand=this.ch.bone("Weapone1_jnt");
    this.seatTarget=seatTarget; // the Target in the car seat we replace on dismount
    this.nid=++Net.nid;
  }
  get T(){ return this._T&&this._T.alive?this._T:Player; } // who this cop is after (with friends: the nearest player)
  dismount(at){ this.state="dismount"; this.t=rand(0.2,0.6); this.pos.copy(at); this.pos.y=World.groundAt(at.x,at.z); this.root.position.copy(this.pos); scene.add(this.root); this.gunHolder.visible=true; this.ch.play("Man_Rifle_Idle_Aiming",{fade:0}); }
  takeCover(car, i){ // crouch behind the stopped car on the side away from the player, peek and shoot
    const c=car.g.position.clone(), ax=V3(Math.sin(car.yaw),0,Math.cos(car.yaw)), away=c.clone().sub(this.T.pos).setY(0).normalize();
    const side=away.clone().sub(ax.clone().multiplyScalar(away.dot(ax))).normalize(); const half=car.meta.len*0.5, sgn=i%2?1:-1;
    this.coverPt=c.clone().addScaledVector(side,1.55).addScaledVector(ax,sgn*rand(0.2,half*0.6));
    this.peekPt=c.clone().addScaledVector(side,1.0).addScaledVector(ax,sgn*(half+0.7));
    this.state="cover"; this.coverT=Mode.id==="survival"?rand(3,7):rand(6,12); this.peekT=rand(0.6,1.4); this.peeking=false; this.t=0; }
  // tactical cover: a spot hidden from the player at crouch height, with a side-step "peek" spot that sees him
  coverSpot(push){ const P=(this.T.lastSeen||this.T.pos), pe=P.clone().add(V3(0,1.3,0)); const cls=this.F.cls, want=cls==="SMG"?12:cls==="Pistol"?10:18;
    const dist=clamp(want*(push?0.55:1)*rand(0.8,1.2)-this.wave*0.3, 5, 28), base=Math.atan2(this.pos.x-P.x,this.pos.z-P.z);
    const side=this.role==="flank"?this.flankSide*rand(1.1,1.7):rand(-0.45,0.45); let best=null, bs=-1e9;
    const mates=(Mode.cops||[]).filter(c=>c!==this&&c.alive&&c.spot).map(c=>c.spot.cover);
    for(let k=0;k<36;k++){ const a=base+side+rand(-0.5,0.5), rr=dist*rand(0.7,1.25); let q=V3(P.x+Math.sin(a)*rr,0,P.z+Math.cos(a)*rr); if(!World.walkable(q.x,q.z)) continue; q.y=World.groundAt(q.x,q.z);
      if(q.distanceTo(this.pos)>70) continue; const hidden=!World.los(q.clone().add(V3(0,1.0,0)),pe);
      // a peek spot one step to either side that can see the player standing
      const toP=pe.clone().sub(q).setY(0).normalize(), lat=V3(toP.z,0,-toP.x); let peek=null;
      for(const sgn of [1,-1]) for(const st of [0.9,1.4]){ const pk=q.clone().addScaledVector(lat,sgn*st); if(!World.walkable(pk.x,pk.z)) continue; pk.y=World.groundAt(pk.x,pk.z); if(World.los(pk.clone().add(V3(0,1.5,0)),pe)){ peek=pk; break; } } 
      if(!peek&&!World.los(q.clone().add(V3(0,1.5,0)),pe)) continue; // useless spot: can't see him at all
      let sc=(hidden?6:0)+(peek?4:1)-Math.abs(q.distanceTo(P)-dist)*0.15-q.distanceTo(this.pos)*0.04; for(const m of mates) if(m.distanceTo(q)<4) sc-=6;
      if(sc>bs){ bs=sc; best={cover:q, peek:peek||q.clone(), hidden}; } }
    return best; }
  chooseFightSpot(){ const s=this.coverSpot(false); return s?s.cover:World.randomWalkable(this.T.pos.x,this.T.pos.z,6,16); }
  // break line of sight: a nearby spot the player can't see
  findCover(){ const pe=this.T.pos.clone().add(V3(0,1.4,0)); for(let k=0;k<20;k++){ const q=World.randomWalkable(this.pos.x,this.pos.z,3,12); if(!q) continue; q.y=World.groundAt(q.x,q.z); if(!World.los(q.clone().add(V3(0,1.2,0)),pe)) return q; } return null; }
  retreat(){ const q=this.findCover(); if(!q) return false; this.path=World.path(this.pos,q)||[this.pos.clone(),q]; this.pi=1; this.state="retreat"; this.retreatT=rand(2.5,4.5); return true; }
  repath(push){ push=push||this.role==="rush"; const sp=this.coverSpot(push); if(!sp){ this.hunt(); return; } this.spot=sp; this.peeks=0; this.path=World.path(this.pos, sp.cover); this.pi=1; this.state=this.path?"move":"engage"; this.repathT=rand(3,5); }
  // go and find him: walk the nav route to where he really is (through doors), fight the moment he's in sight
  hunt(){ this.state="hunt"; this.path=World.path(this.pos,this.T.pos)||null; this.pi=1; this.repathT=rand(1.6,2.4); this.spot=null; }
  update(dt, now){
    const ch=this.ch;
    if(this.state==="ride") return;
    if(Net.isHost()&&this.alive){ this.pickT=(this.pickT||0)-dt; if(this.pickT<=0||!this.T.alive){ this.pickT=1.2; const n=Net.nearest(this.pos); if(n!==this._T&&(!this._T||!this._T.alive||n.pos.distanceTo(this.pos)<this._T.pos.distanceTo(this.pos)-4)) this._T=n; } }
    // never leave a cop stuck somewhere you can't find: if he hasn't moved or hasn't seen you for a while, bring him back into the fight
    if(this.alive && this.state!=="dismount"){ this.watchT=(this.watchT||0)+dt; if(this.watchT>6){ const moved=this._wp?this._wp.distanceTo(this.pos):9; this._wp=this.pos.clone(); this.watchT=0;
        if((this.state==="move" && moved<0.8) || (this.losT>7 && this.state!=="hunt")){ this.losT=0; this.hunt(); } } } /* stuck or lost: walk a new route (never teleport) */
    if(this.alive && this.state!=="dismount" && this.pos.distanceTo(this.T.pos)>400){ /* off the map somehow: bring him back to the fight, out of sight */ const q=World.randomWalkable(this.T.pos.x,this.T.pos.z,35,60); if(q){ q.y=World.groundAt(q.x,q.z); this.pos.copy(q); this.repath&&this.repath(true); } }
    if(!this.alive && !this._looted){ this._looted=true; if(Mode.id==="survival") Loot.drop(this.pos.clone(), this.wave, this); }
    if(!this.alive){ ch.mixer.update(dt); this.deadT+=dt; if(this.deadT>1.2 && ch.clipName.startsWith("Man_Knock_In")) ch.play("Man_Knock_Death",{fade:0.25,loop:false}); this.syncGun(); this.gunHolder.visible=this.deadT<1; return; }
    const toP=this.T.pos.clone().sub(this.pos); toP.y=0; const distP=toP.length();
    const eye=this.pos.clone().add(V3(0,this.crouch?1.05:1.55,0)), pChest=this.T.pos.clone().add(V3(0,this.T.crouch?0.9:1.3,0));
    const canSee = World.los(eye,pChest) && !Grenades.blocks(eye,pChest) && this.T.alive; if(this.stunT>0) this.stunT-=dt;
    if(canSee){ this.seenT+=dt; this.losT=0; this.T.lastSeen=this.T.pos.clone(); } else { this.losT+=dt; this.seenT=Math.max(0,this.seenT-dt*2); }
    let move=V3(), speed=0;
    if(this.state==="dismount"){ this.t-=dt; if(this.t<=0) this.repath(); }
    else if(this.state==="cover"){
      this.coverT-=dt; this.peekT-=dt;
      if(this.peekT<=0){ this.peeking=!this.peeking; this.peekT=this.peeking?rand(1.4,3.2):rand(0.5,1.3); this.peekMode=Math.random()<0.55?"stand":"lean"; if(this.peeking) this.seenT=Math.max(this.seenT,this.react); }
      const goal=this.peeking&&this.peekMode==="lean"?this.peekPt:this.coverPt; const d=goal.clone().sub(this.pos); d.y=0;
      this.crouch=!this.peeking||this.peekMode==="lean";
      if(d.length()>0.25){ move=d.normalize(); speed=this.crouch?SPEED.crouch*1.3:SPEED.strafe; }
      if(this.coverT<=0 && Mode.id==="survival") this.repath();
    }
    else if(this.state==="retreat"){
      const wp=this.path&&this.path[this.pi]; this.retreatT-=dt; this.crouch=false;
      if(wp){ const d=wp.clone().sub(this.pos); d.y=0; if(d.length()<0.6) this.pi++; else { move=d.normalize(); speed=SPEED.jog*1.15; } } else this.crouch=true;
      if(this.retreatT<=0 && this.reloadT<=0) this.repath();
    }
    else if(this.state==="move"){
      const wp=this.path&&this.path[this.pi]; this.crouch=false;
      if(!wp){ this.state=this.spot&&this.spot.hidden?"hold":"engage"; this.holdT=rand(0.4,1.1); this.repathT=rand(2.5,4); }
      else { const d=wp.clone().sub(this.pos); d.y=0; if(d.length()<0.6){ this.pi++; } else { move=d.normalize();
        // sprint between cover when you can't see him; slow to an aimed walk to trade shots when you can and he's close
        speed= canSee&&distP<28&&this.seenT>this.react ? SPEED.walkAim*1.5 : SPEED.jog*1.1; } }
    }
    else if(this.state==="hold"){ // crouched behind cover, then pop out to the peek spot
      this.crouch=true; this.holdT-=dt; const d=this.spot.cover.clone().sub(this.pos); d.y=0; if(d.length()>0.3){ move=d.normalize(); speed=SPEED.crouch*1.4; }
      if(canSee&&this.seenT>this.react) this.state="engage"; // cover is compromised: fight from here
      else if(this.holdT<=0){ this.state="peek"; this.peekT=rand(1.0,2.4); this.peekCrouch=Math.random()<0.3; this.peeks=(this.peeks||0)+1; this.peekSeen=false; }
    }
    else if(this.state==="peek"){
      this.peekT-=dt; this.crouch=this.peekCrouch; const d=this.spot.peek.clone().sub(this.pos); d.y=0; if(d.length()>0.25){ move=d.normalize(); speed=SPEED.strafe; }
      if(canSee) this.peekSeen=true;
      if(this.peekT<=0){ const push=(this.T.ws&&this.T.ws.reloading>0)||this.T.hp<45||((Mode.cops||[]).filter(c=>c.alive).length>=4&&Math.random()<0.35);
        if(!this.peekSeen&&this.losT>3) this.hunt(); else if(push||this.peeks>=rand(2,4)) this.repath(push); else { this.state="hold"; this.holdT=rand(0.6,1.6); } }
    }
    else if(this.state==="hunt"){
      this.repathT-=dt; this.crouch=false; if(this.repathT<=0){ this.path=World.path(this.pos,this.T.pos)||this.path; this.pi=1; this.repathT=rand(1.6,2.4); }
      if(canSee&&this.seenT>this.react&&distP<30){ if(distP<9||Math.random()<0.5){ this.state="engage"; this.repathT=rand(1.5,3); } else this.repath(true); }
      else { const wp=this.path&&this.path[this.pi]; if(wp){ const d=wp.clone().sub(this.pos); d.y=0; if(d.length()<0.6) this.pi++; else { move=d.normalize(); speed=canSee||distP<14?SPEED.walkAim*1.5:SPEED.jog*1.1; } } else if(distP>2.5){ move=toP.clone().normalize(); speed=SPEED.walkAim*1.4; } }
    }
    else if(this.state==="engage"){ // in the open or cover broken: ADAD and shoot like a player, then find cover
      this.repathT-=dt; if(this.losT>2.5) this.hunt(); else if(this.repathT<=0||distP>40) this.repath();
      this.strafeT-=dt; if(this.strafeT<=0){ this.strafeT=rand(0.2,0.8); this.strafeDir=Math.random()<.5?-1:1; if(Math.random()<0.2) this.crouch=!this.crouch; }
      const side=V3(toP.z,0,-toP.x).normalize().multiplyScalar(this.strafeDir); const np=this.pos.clone().addScaledVector(side,0.6);
      if(World.walkable(np.x,np.z)){ move=side; speed=this.crouch?SPEED.crouch:SPEED.strafe; }
    }
    // react like a player: take cover when hurt or out of ammo
    const hpNow=this.hp+this.armor; if(hpNow<this._hp-1 && (this.state==="engage"||this.state==="move") && hpNow<0.6*(this.hpMax+this.armorMax) && Math.random()<0.7) this.retreat(); this._hp=hpNow;
    // shooting
    if(this.reloadT>0){ this.reloadT-=dt; if(this.reloadT<=0) this.ammo=this.W.stats.mag; }
    else if(canSee && this.seenT>this.react && distP<80 && this.state!=="dismount" && this.state!=="retreat" && (this.state!=="cover"||this.peeking) && this.state!=="hold" && !(this.state==="move"&&speed>SPEED.walkAim*1.6&&this.role!=="rush") && !(this.stunT>0) && now>=this.nextShot){
      if(this.burst<=0){ this.burst=Math.round(rand(3,7)); }
      this.shoot(now, distP); this.burst--; this.ammo--;
      this.nextShot = now + 60/this.W.stats.rpm*(this.W.auto?1:1.6) + (this.burst<=0?rand(0.35,1.0):0);
      if(this.ammo<=0){ this.reloadT=2.4; this.burst=0; ch.play(this.F.rel[0],{fade:0.1,loop:false,restart:true}); if(this.state==="engage") this.retreat(); }
    }
    // snagged on a corner or rail: a short sidestep, then carry on along the route
    if(this.unstickT>0){ this.unstickT-=dt; move=this.unstickDir.clone(); speed=Math.max(speed,SPEED.walkAim*1.3); }
    // integrate
    const want=this.pos.clone().addScaledVector(move,speed*dt);
    /* cops collide with walls and closed doors like the player does, in small steps so a low frame rate can't tunnel them through a wall */
    if(speed>0){ const n=Math.max(1,Math.ceil(speed*dt/0.12)); for(let k=0;k<n;k++){ this.pos.addScaledVector(move,speed*dt/n); const g=World.groundAt(this.pos.x,this.pos.z); this.pos.y=g+0.35; Collide(this.pos,0.32,1.75,V3()); Doors.collide(this.pos,0.32,V3()); VehCollide.collide(this.pos,0.32,null); this.pos.y=g; }
      const y=this.pos.y=World.groundAt(this.pos.x,this.pos.z); const lost=Math.hypot(want.x-this.pos.x,want.z-this.pos.z); this.blockT=lost>speed*dt*0.6?(this.blockT||0)+dt:0; if(this.blockT>0.25){ const dr=Doors.nearest(this.pos); if(dr&&!dr.open) Doors.toggle(dr,this.pos); }
    if(this.blockT>0.8){ this.blockT=0; this.unstickT=0.6; this.unstickDir=V3(rand(-1,1),0,rand(-1,1)).normalize(); this.stuckN=(this.stuckN||0)+1; if(this.state==="move"||this.state==="retreat") this.repath(this.stuckN>2); else if(this.state==="hunt") { this.path=null; this.repathT=0.6; } } }
    if(speed>1.2){ this.stepT=(this.stepT||0)-dt; if(this.stepT<=0){ this.stepT=speed>3?0.32:0.5; Audio_.step(this.pos, speed>3?'run':'walk', this.crouch?0.25:0.5, 'cop'); } }
    this.yaw = Math.atan2(-toP.x,-toP.z); // always face player like a real player aiming
    const fwd=V3(-Math.sin(this.yaw),0,-Math.cos(this.yaw)), rgt=V3(Math.cos(this.yaw),0,-Math.sin(this.yaw));
    if(this.reloadT<=0 || speed>0.1){
      if(speed<0.1) ch.play(this.crouch?"Man_Rifle_Crouch_Idle_Aiming":"Man_Rifle_Idle_Aiming",{fade:0.15});
      else { const dd=dir8(move.dot(rgt),move.dot(fwd)); if(this.crouch) ch.play("Man_Rifle_Crouch_Walk_Aiming_"+dd,{fade:0.15,timeScale:speed/SPEED.crouch}); else if(speed>2) ch.play("Man_Rifle_Jog_Aiming_"+dd,{fade:0.15,timeScale:speed/SPEED.jog}); else ch.play("Man_Rifle_Walk_Aiming_"+dd,{fade:0.15,timeScale:speed/SPEED.walkAim}); }
    }
    this.root.position.copy(this.pos); this.root.rotation.y=this.yaw+Math.PI;
    const sb=["M_spine_2_jnt","M_spine_3_jnt"].map(n=>ch.bone(n)); if(this._spBase) sb.forEach((b,i)=>b.quaternion.copy(this._spBase[i])); ch.mixer.update(dt); this._spBase=sb.map(b=>b.quaternion.clone());
    // aim pitch
    this.root.updateMatrixWorld(true); const pitch=Math.atan2(pChest.y-eye.y, distP); this.aimP=pitch; const ax=V3(-1,0,0).applyQuaternion(this.root.quaternion);
    ["M_spine_2_jnt","M_spine_3_jnt"].forEach((n,i)=>rotateBoneWorld(ch.bone(n),ax,pitch*(i?0.55:0.45)));
    this.syncGun();
  }
  syncGun(){ this.root.updateMatrixWorld(true); this.hand.getWorldPosition(this.gunHolder.position); this.hand.getWorldQuaternion(this.gunHolder.quaternion); this.gunHolder.quaternion.multiply(Player.gunCorr); this.gunHolder.translateY(-0.035); }
  shoot(now, dist){
    this.gunHolder.updateMatrixWorld(); const mp=this.gun.group.localToWorld(this.muzzle.clone());
    FX.muzzle(mp,false); Audio_.shot(this.F.cls, this.pos.distanceTo(Player.pos), false, this.F.f, mp);
    const target=this.T.pos.clone().add(V3(0,this.T.crouch?0.9:1.25,0));
    // hit chance: accuracy falls off with distance & player movement (like a human tracking)
    const pv=Math.hypot(this.T.vel.x,this.T.vel.z); let p=Mode.id==="survival"&&survD().aimbot?0.97:clamp(0.6+this.seenT*0.3,0.6,1.3)*this.acc*clamp(1.4-dist/60,0.25,1.4)*(pv>3?0.55:pv>1?0.8:1)*(this.T.crouch?0.85:1)*(this.crouch?1.1:1);
    const hit=Math.random()<p;
    const miss=V3(rand(-1,1),rand(-0.6,0.8),rand(-1,1)).normalize().multiplyScalar(hit?0:rand(0.4,1.6));
    const end=target.clone().add(miss);
    // world blocks bullets
    const dir=end.clone().sub(mp).normalize(); const w=Combat.cast(mp,dir,mp.distanceTo(end)+0.5,this,true);
    FX.tracer(mp, w&&!w.target?w.point:end); if(Net.isHost()) Net.copShot(this, mp, w&&!w.target?w.point:end);
    if(w && !w.target){ FX.impact(w.point, w.face?w.face.normal.clone().transformDirection(w.object.matrixWorld):V3(0,1,0), w.object); return; }
    // also check from the cop's chest so a muzzle poking through a wall can't hit you
    const chest=this.pos.clone().add(V3(0,1.35,0)); if(!World.los(chest,target)) return;
    if(hit){ this.T.hurt(this.W.stats.dmg*(0.6+Math.min(0.3,this.wave*0.03))*(Mode.id==="survival"?(survD().dmg||1):1), this.pos); }
    else if(end.distanceTo(target)<1.2) Audio_.whiz();
  }
  dispose(){ super.dispose(); scene.remove(this.gunHolder); }
}

const SurvCfg = Store.load("survcfg", {diff:"normal", startWave:1, map:"salecenter"});
// survival is a fixed mini-game: only difficulty and the starting wave change it
const SURV_DIFF={easy:{acc:0.65,dmg:0.7,mul:0.75,max:8,regen:true,cash:1.3},normal:{acc:1,dmg:1,mul:1,max:12,regen:true,cash:1},hard:{acc:1.45,dmg:1.15,mul:1.25,max:16,regen:false,cash:0.9},brutal:{acc:2.1,dmg:1.3,mul:1.6,max:22,regen:false,cash:0.8},impossible:{acc:9,dmg:1.3,mul:1.6,max:22,regen:false,cash:0.8,aimbot:true}}; /* impossible = cheater practice: instant lock-on, near-perfect aim */
const survD=()=>SURV_DIFF[Survival.diff||SurvCfg.diff]||SURV_DIFF.normal;
// the buyer's van at Sale Center: the only place to trade, open between waves
const Van={ npc:null, near:false,
  // the buyer stands inside the trader truck and serves through the side window (positions from the game scene)
  spawn(){ const B=SURV.vanB.clone(), F=SURV.vanF.clone(), td=SURV.vanTrade||2.3; const gy=SURV.vanY!=null?SURV.vanY:SURV.vanTrade?World.standY(B.x,B.z):World.groundAt(B.x+F.x*td,B.z+F.z*td);
    this.pos=B.clone().addScaledVector(F,td); this.pos.y=gy; // where you stand to trade
    try{ const ch=CF.create({}); ch.root.position.set(B.x,gy+(SURV.vanTrade?0:0.3),B.z); ch.root.rotation.y=Math.atan2(F.x,F.z); scene.add(ch.root); ch.play(CF.clips["Man_City_Idle"]?"Man_City_Idle":"Man_Rifle_Idle",{fade:0}); this.npc=ch; }catch(e){ this.npc=null; } },
  clear(){ if(this.npc){ scene.remove(this.npc.root); this.npc=null; } this.near=false; },
  update(dt){ if(!this.pos) return; if(this.npc) this.npc.mixer.update(dt); const q=Player.pos.clone().setY(0); this.near=Player.alive&&q.distanceTo(this.pos.clone().setY(0))<2.4; // at the van's serving window
    const open=Survival.state==="intermission"; $("vanPrompt").style.display=this.near&&!Inv.shown?"flex":"none"; $("vanPrompt").querySelector("span").textContent=open?"TRADE WITH THE BUYER":"BUYER IS HIDING · CLEAR THE WAVE";
    $("vanPrompt").querySelector("kbd").textContent=Menu.keyName(S.keys.interact||"KeyE");
    if(this.near&&open&&kHit("interact")&&!Inv.shown) Inv.open(); const st=this.near&&open; if(Inv.shown&&st!==this._st) Inv.render(); this._st=st; } };
const Survival = { wave:0, money:0, state:"intermission", t:0, toSpawn:0, alive:0, best:0 };
function survSpawnPoint(spread){ // where a player (re)appears: by the buyer, or spread out for free play / 1v1
  let sp=SURV.spawn.clone(); if(!World.walkable(sp.x,sp.z)){ for(let r=1;r<30&&!World.walkable(sp.x,sp.z);r++) sp=World.randomWalkable(SURV.spawn.x,SURV.spawn.z,r,r+1)||sp; } if(SURV.vanTrade) sp=SURV.spawn.clone(); sp.y=SURV.vanTrade?World.standY(sp.x,sp.z):World.floorAt(sp.x,sp.z,SURV.probe||3);
  if(SURV.vanTrade&&Van.pos){ /* zone maps: start right by the buyer, on the same floor */ const s2=Van.pos.clone().addScaledVector(SURV.vanF,1.0); s2.y=World.standY(s2.x,s2.z,Van.pos.y); if(Math.abs(s2.y-Van.pos.y)<0.6) sp=s2; else sp=Van.pos.clone(); }
  if(spread){ for(let k=0;k<30;k++){ const q=World.randomWalkable(sp.x,sp.z,spread[0],spread[1]); if(!q) continue; const y=World.standY(q.x,q.z,sp.y); if(Math.abs(y-sp.y)<4){ q.y=y; return q; } } }
  return sp; }
function survRespawn(){ const free=!Survival.cfg.cops; const sp=survSpawnPoint(free?[6,26]:Net.count()>1?[0.6,2.2]:null); Player.spawn(sp, free?Math.random()*Math.PI*2:Math.PI/2); Player.armor=0;
  if(Survival.cfg.creative){ Inventory.reset(true); } HUD.toast(free?"BACK IN":"YOU'RE BACK IN THE FIGHT"); }
function waveCleared(){ // runs for everyone (the host decides when, friends follow its snapshot)
  HUD.copMarkers(false); Survival.waveT=0; Survival.state="intermission"; Survival.t=30; const bonus=Math.round(250*Survival.wave*survD().cash); Survival.money+=bonus;
  if(!Survival.cfg.creative){ const id=Inventory.ammoIdFor(Player.F.cls), want=Player.W.stats.mag*6, have=Inventory.ammoCount(id); if(have<want) Inventory.add(id,want-have); } Survival.refill=true;
  HUD.toast(`WAVE ${Survival.wave} CLEARED  +$${bonus}  ·  AMMO REFILLED  ·  THE BUYER'S VAN IS OPEN`); Audio_.wave();
  if(!Player.alive) setTimeout(()=>{ if(Mode.id==="survival"&&!Player.alive) survRespawn(); }, 600); }
function startSurvival(){
  Mode.clear(); Mode.id="survival"; Stats.reset(); Net._over=false; Net.kills=0; Net.deaths=0;
  const client=Net.isClient();
  /* match options: creative loadout, cops on/off (only with creative), friendly fire. Friends get the host's. */
  Survival.cfg = client? {...Net.cfg} : {creative:!!SurvCfg.creative, cops:!SurvCfg.creative||SurvCfg.cops!==false, ff:!!SurvCfg.ff};
  if(client) Survival.diff=Net._diff;
  if(!client){ Net.cfg=Survival.cfg; Survival.diff=SurvCfg.diff; if(Net.isHost()&&Object.keys(Net.conns).length) Net.bcast({t:"restart", wave:Math.max(0,(SurvCfg.startWave||1)-1), cfg:Net.cfg, map:SurvCfg.map}); }
  const C=Survival.cfg; Mode.setAmmo(C.creative?"inf":"limited"); Mode.allowSwap=!!C.creative;
  Player.godMode=false; Player.armor=0; Van.spawn();
  // like Rob Run: you start with just a pistol and buy the rest between waves (your range loadout comes back when you leave). Creative: your own loadout and free gear.
  Player._rangeSlots=Player._rangeSlots||JSON.parse(JSON.stringify(S.slots));
  if(C.creative){ S.slots=JSON.parse(JSON.stringify(Player._rangeSlots)); S.activeSlot=0; const s0=S.slots[0]||S.slots[1]||{fam:"rc_556",mk:3}; Player.unarmed=false; Player.gunHolder.visible=true; Player.equip(s0.fam,s0.mk); Inventory.reset(true); }
  else { S.slots=[null,{fam:"dp_9",mk:1}]; S.activeSlot=1; Player.unarmed=false; Player.gunHolder.visible=true; Player.equip("dp_9",1); Inventory.reset(false); Inventory.add("pistol_ammo_1",120); }
  const sp=survSpawnPoint(!C.cops?[6,26]:Net.on()?[0.6,2.2]:null); Player.spawn(sp, !C.cops?Math.random()*Math.PI*2:Math.PI/2);
  for(const a of Object.values(Net.avatars)) a.noHit=!C.ff||!a.alive;
  Survival.gen=(Survival.gen||0)+1; /* invalidates spawn timers from any earlier match */
  const sw=client?Math.max(1,(Net._joinWave||0)):(SurvCfg.startWave||1);
  Object.assign(Survival,{wave:client?(Net._joinWave||0):Math.max(0,sw-1), money:600+Math.max(0,sw-1)*600, state:"intermission", t:25, toSpawn:0, waveT:0});
  if(!client) World.carWalk(); /* build the car route map during the intermission */
  if(!Survival._warm){ try{ const w=new Cop(1,null,null); w.root.position.set(Player.pos.x,Player.pos.y,Player.pos.z+3); scene.add(w.root); w.gunHolder.visible=true; w.ch.play("Man_Rifle_Idle_Aiming",{fade:0}); renderer.compile(scene,camera); renderer.render(scene,camera); w.dispose(); scene.remove(w.root); Survival._warm=true; }catch(e){ console.warn(e); } }
  Mode.onKill=(part)=>{ const bonus=Math.round((100+(part==="head"?50:0))*survD().cash); Survival.money+=bonus; Stats.session.score+=bonus; HUD.money(bonus); };
  Mode.onPlayerDown=()=>{
    if(!C.cops){ if(Net.on()) Net.localDown(); setTimeout(()=>{ if(Mode.id==="survival"&&!Player.alive) survRespawn(); }, 3000); return; } // free play / 1v1: back in after 3 s
    if(Net.on()&&Net.count()>1){ Net.localDown(); HUD.toast("YOU'RE DOWN · BACK IN WHEN YOUR CREW CLEARS THE WAVE"); return; }
    setTimeout(()=>{ const s=Stats.session, acc=s.shots?s.hits/s.shots:0; const prev=Profile.survival.best||0; const pb=Survival.wave>prev; if(pb) Profile.survival.best=Survival.wave; saveProfile();
    if(Net.isHost()) Net.bcast({t:"over"});
    Menu.results({title:"YOU WERE TAKEN DOWN", score:`WAVE ${Survival.wave}`, pb, prev:prev?`wave ${prev}`:0, rows:[["Cops down",s.kills],["Headshots",s.heads],["Accuracy",(acc*100).toFixed(1)+"%"],["Cash earned",`$${s.score}`]], retry:startSurvival}); }, 2200); };
  const common=dt=>{ Van.update(dt); Loot.update(dt); if(Survival.state!=="intermission") HUD.vanMarker(false); if(Inv.shown) Inv.tick(); };
  if(!C.cops){ // free play: no waves, no cops; with friends this is a free-for-all if friendly fire is on
    Survival.state="intermission"; Survival.t=1e9;
    Mode.update=(dt)=>{ common(dt); const n=Net.count(); HUD.setMode(C.creative?"FREE PLAY":"SURVIVAL", Net.on()?`${n} player${n>1?"s":""} · ${C.ff?"friendly fire ON":"friendly fire off"}${C.ff?` · ${Net.kills} downs`:""}`:"No cops · open your inventory for gear"); };
    return; }
  if(client){ // a friend's game: the host runs the cops and the waves, we follow its snapshot
    Mode.update=(dt)=>{ common(dt);
      if(Survival.state==="intermission"){ HUD.setMode(`WAVE ${Survival.wave+1}`, `Cops arriving in ${Math.max(0,Math.ceil(Survival.t))}s · buy gear at the buyer's van`); HUD.vanMarker(true); Survival.t-=dt; }
      else { HUD.setMode(`WAVE ${Survival.wave}`, `${Survival.left||0} cops left`); Survival.waveT=(Survival.waveT||0)+dt; HUD.copMarkers((Survival.left||0)<=4||Survival.waveT>60); } };
    return; }
  Mode.update=(dt,now)=>{
    common(dt);
    if(Survival.state==="intermission"){ Survival.t-=dt; HUD.setMode(`WAVE ${Survival.wave+1}`, `Cops arriving in ${Math.ceil(Survival.t)}s · buy gear at the buyer's van`); HUD.vanMarker(true);
      if(Survival.t<=0) nextWave(); }
    else if(Survival.state==="wave"){
      const live=Mode.cops.filter(c=>c.alive).length+Mode.cars.reduce((n,c)=>n+(c.pending||0),0);
      HUD.setMode(`WAVE ${Survival.wave}`, `${live} cops left`);
      Survival.waveT=(Survival.waveT||0)+dt; HUD.copMarkers(live<=4||Survival.waveT>60);
      if(live===0 && Survival.toSpawn<=0) waveCleared();
    }
    // cars driving in
    for(let i=Mode.cars.length-1;i>=0;i--){ const c=Mode.cars[i]; driveCar(c,dt); c.update(dt); if(c.done && c.idleT>25){ c.dispose(); Mode.cars.splice(i,1); } }
    for(const c of Mode.cops) c.update(dt,now);
    // squad director: if nobody has eyes on anyone for a few seconds, the two nearest cops go in after them
    { const live=Mode.cops.filter(c=>c.alive&&c.state!=="ride"&&c.state!=="dismount"); const seen=live.some(c=>c.losT<0.5);
      Survival.blindT=seen?0:(Survival.blindT||0)+dt;
      if(Survival.blindT>4 && live.length){ Survival.blindT=0; live.filter(c=>c.state!=="hunt").sort((a,b)=>a.pos.distanceTo(a.T.pos)-b.pos.distanceTo(b.T.pos)).slice(0,2).forEach(c=>c.hunt()); } }
    // remove long-dead cops
    for(let i=Mode.cops.length-1;i>=0;i--){ const c=Mode.cops[i]; if(!c.alive && c.deadT>12){ c.dispose(); Mode.cops.splice(i,1); } }
  };
}
function nextWave(){
  Survival.wave++; Survival.state="wave"; const w=Survival.wave; Audio_.wave(); HUD.toast(`WAVE ${w}`); Audio_.siren(4);
  const total=Math.max(2,Math.round(Math.min(1+w*2, 24)*survD().mul*(1+0.6*(Net.count()-1)))); /* wave 1: 2–3 cops, building up */ Survival.toSpawn=total;
  { const g=Survival.gen; setTimeout(()=>spawnCopCar(w,g), 300); } /* each car schedules the next until the wave is used up */
}
function spawnCopCar(w,gen){
  if(Mode.id!=="survival"||!Net.anyAlive()||gen!==Survival.gen) return; const TP=Net.randomTarget(); /* a timer left over from an earlier match/map */
  if(!World.collider||!World.nav){ setTimeout(()=>spawnCopCar(w,gen),1000); return; }
  const aliveNow=Mode.cops.filter(c=>c.alive).length+Mode.cars.reduce((n,c)=>n+(c.done?0:c.people.filter(t=>t.alive).length),0);
  if(aliveNow>=Math.round(Math.min(survD().max, 1+w)*(1+0.5*(Net.count()-1)))){ /* early waves: only a couple on you at once */ setTimeout(()=>spawnCopCar(w,gen),2500); return; }
  const cap=w<=2?(Math.random()<0.5?1:2):w<=4?(Math.random()<0.5?2:3):w<=7?3:4; /* early waves: 1–2 cops per car, building to full cars */ const n=Math.min(cap, Survival.toSpawn); if(n<=0) return; Survival.toSpawn-=n;
  const v=pick(VEHICLES.filter(x=>x.police)); const car=new Car(v, Math.min(n, Object.keys(carMeta(v).seats).length||2), {police:true});
  /* drop point: walkable, 32–58 m from the player; the car starts 70–120 m further out, out of sight, and drives a real route in (no cross-map drive, no teleport) */
  const taken=Mode.cars.map(c=>c.dropAt||c.g.position); let drop=null; const cw=World.carWalk(); const rcw=(cx,cz,a,b)=>{ for(let k=0;k<80;k++){ const q=World.randomWalkable(cx,cz,a,b); if(q&&World.carWalkable(q.x,q.z)) return q; } return null; };
  /* park close, out front and next to the doors (like Rob Run cops), then push in on foot; later waves also use the buildings across the street */
  { const rMax=w<=3?30:w<=6?40:52, doors=Doors.list.filter(d=>!d.locked); let bs=-1e9; const DF=World.distField(TP.pos); /* score parking by real walking distance to him, not straight line through walls */
    if(SURV.carDrops&&SURV.carDrops.length){ for(const q0 of SURV.carDrops){ const q=q0.clone(); q.y=World.groundAt(q.x,q.z); if(taken.every(p=>p.distanceTo(q)>7)){ drop=q; break; } } }
    if(!drop) for(let k=0;k<70;k++){ const q=rcw(TP.pos.x,TP.pos.z,12,Math.max(rMax,70)); if(!q||!taken.every(p=>p.distanceTo(q)>9)) continue;
      const dd=doors.reduce((m,d)=>Math.min(m,Math.hypot(d.box.c.x-q.x,d.box.c.z-q.z)),99); const dist=World.walkDist(DF,q.x,q.z); if(!isFinite(dist)) continue;
      let sc=(dd<14?8-dd*0.4:0)-Math.abs(dist-(w<=3?20:w<=6?26:34))*0.25+rand(0,3); if(sc>bs){ bs=sc; drop=q; } } }
  drop=drop||World.randomWalkable(TP.pos.x,TP.pos.z,30,70)||TP.pos.clone().add(V3(40,0,0));
  let start=null, path=null; const eye=TP.pos.clone().add(V3(0,1.6,0));
  for(let k=0;k<8&&!path;k++){ const away=drop.clone().sub(TP.pos).setY(0).normalize(); const q=rcw(drop.x+away.x*35,drop.z+away.z*35,20,60); if(!q||q.distanceTo(TP.pos)<55) continue;
    if(k<5&&World.los(eye,q.clone().add(V3(0,1,0)))) continue; const pth=World.path(q,drop,60000,cw); if(pth&&pth.length>=2){ start=q; path=pth; } }
  if(!path){ start=rcw(drop.x,drop.z,40,80)||World.randomWalkable(drop.x,drop.z,50,80)||World.randomWalkable(drop.x,drop.z,20,60)||drop.clone().add(V3(40,0,0)); path=World.path(start,drop,60000,cw)||World.path(start,drop,60000)||[start,drop]; }
  start.y=World.groundAt(start.x,start.z);
  car.dropAt=drop.clone(); car.nid=++Net.nid; car.tgt=TP.pos; car.path=path; car.pi=1; car.x=start.x; car.z=start.z; car.yaw=car.path[1]?Math.atan2(car.path[1].x-start.x, car.path[1].z-start.z):0; car.speed=0; car.top=v.kmh/3.6; car.pending=car.people.length; car.done=false; car.idleT=0; car.driftStop=Math.random()<0.65;
  car.cops=car.people.map(t=>{ const c=new Cop(w, car, t); return c; });
  for(const t of car.people){ t.onKill=()=>{ car.pending=Math.max(0,car.pending-1); if(Net._remote) return; Stats.session.score+=150; Survival.money+=150; HUD.money(150); }; }
  placeCarOnGround(car, car.x, car.z, 0);
  Mode.cars.push(car);
  if(Survival.toSpawn>0) setTimeout(()=>spawnCopCar(w,gen), rand(2500,5000));
}
function driveCar(car, dt){
  if(car.done){ car.idleT+=dt; return; }
  if(!car.coast && driverDown(car)) startCoast(car);
  if(car.coast){ updateCoast(car,dt); return; }
  car.driveT=(car.driveT||0)+dt; car._chk=car._chk||{t:0,x:car.x,z:car.z}; car._chk.t+=dt; if(car._chk.t>3){ const mv=Math.hypot(car.x-car._chk.x,car.z-car._chk.z); car._chk={t:0,x:car.x,z:car.z}; if((mv<1.5&&car.driveT>4)||car.driveT>60){ car.speed=0; arrive(car); return; } } /* stuck: the crew gets out where the car is, no teleport */
  const wp=car.path[car.pi]; if(!wp){ arrive(car); return; }
  const d=V3(wp.x-car.x,0,wp.z-car.z), L=d.length(); const last=car.pi===car.path.length-1;
  const remaining = L + car.path.slice(car.pi+1).reduce((s,p,i,a)=>s+(i?p.distanceTo(a[i-1]):p.distanceTo(wp)),0);
  const want = Math.min(car.top*0.75, Math.max(2, remaining*0.9)); // brake into the stop
  if(car.drift){ if(updateDrift(car,dt)){ car.drift=null; arrive(car); } return; }
  if(car.driftStop){ const vd=Math.min(car.top*0.75,19); car.speed=Math.min(vd, car.speed+(car.v.acc||4.5)*dt); if(remaining<=car.speed*car.speed/(2*DRIFT_DECEL)+0.5){ startDrift(car, car.tgt||Player.pos); return; } }
  else { const a=car.v.acc||4.5; car.speed = want>car.speed ? Math.min(want, car.speed+a*dt) : Math.max(want, car.speed-8*dt); } /* the car's own acceleration */
  const fwd=V3(Math.sin(car.yaw),0,Math.cos(car.yaw)), passed=fwd.dot(d)<0 && L<15;
  if(L<Math.max(2.5,car.speed*0.35) || (passed && !last)){ car.pi++; if(last){ arrive(car); return; } }
  const targetYaw=Math.atan2(d.x,d.z); let dy=targetYaw-car.yaw; dy=Math.atan2(Math.sin(dy),Math.cos(dy));
  if(Math.abs(dy)>0.5) car.speed=Math.min(car.speed, 7); /* slow for sharp corners */ car.yaw+=clamp(dy, -dt*1.6, dt*1.6);
  car.x+=Math.sin(car.yaw)*car.speed*dt; car.z+=Math.cos(car.yaw)*car.speed*dt;
  placeCarOnGround(car, car.x, car.z, car.yaw);
}
function arrive(car){
  car.done=true; car.speed=0;
  car.people.forEach((t,i)=>{ if(!t.alive) return; const cop=car.cops[i];
    setTimeout(()=>{ if(!t.alive||!Mode.cars.includes(car)) return; const at=car.exitPoint(t); /* own door, then cover side */ t.root.visible=false; t.alive=false; t.hbs.forEach(h=>{const k=Combat.hitboxes.indexOf(h); if(k>=0) Combat.hitboxes.splice(k,1);});
      car.pending=Math.max(0,(car.pending||0)-1); cop.dismount(at); if(car.driftStop) cop.takeCover(car, i); Mode.cops.push(cop); }, 120+i*220); });
}

/* ---- armory (between waves) ---- */
function gunPrice(f,mk){ if(typeof f==="string") f=FAMILIES.find(x=>x.f===f); const r=rarityOf({fam:f.f}); const base={uncommon:900,epic:3500,legendary:8000,red:18000}[r]||3500; return Math.round((base*(f.cls==="Pistol"?0.6:1)*(1+(mk-1)*0.15))/50)*50; } /* tiers far apart (green after wave 1, purple ~wave 5, gold ~wave 10, red 15+); Mk upgrades are cheap steps within a tier */
function sellPrice(c){ return Math.max(5,Math.round((c.fam?gunPrice(c.fam,c.mk):(ITEMS[c.id].price||0)*(ITEMS[c.id].type==="ammo"?Math.max(1,c.n)/((ITEMS[c.id].add)||60):(c.n||1)))*0.4)); } /* loot sells back at 40% */
const ARMORY = [
  {id:"armor", name:"Armor vest (100)", cost:600, buy(){ Player.armor=100; }},
  {id:"ammo", name:"Ammo refill", cost:300, buy(){ Player.ws.reserve=Player.W.stats.mag*6; }},
  ...FAMILIES.flatMap(f=>mksOf(f.f).map(mk=>({id:`${f.f}_${mk}`, name:`${f.name} MK${mk}`, cost:gunPrice(f,mk), fam:f.f, mk, buy(){ Player.equip(f.f,mk); Player.ws.reserve=Player.W.stats.mag*5; }}))),
];
// build 1795487224

/* ---- loot bags dropped by cops (the game's own Loot_Bag_01): walk up, press E, take what you want ---- */
const Loot={ bags:[], near:null, open:null,
  roll(cop){ const c=[], w=Survival.wave||1;
    // his own gun, sometimes (never the LMG); same Mk he carried
    if(cop&&cop.lo&&cop.lo.fam!=="lmg"&&Math.random()<0.10) c.push({fam:cop.lo.fam,mk:cop.lo.mk||1});
    if(Math.random()<0.55){ const cls=Math.random()<0.65&&Player.F?Player.F.cls:(cop&&cop.F?cop.F.cls:"Assault Rifle"); const id=Inventory.ammoIdFor(cls); c.push({id,n:id==="pistol_ammo_1"?Math.round(rand(10,24)):Math.round(rand(20,50))}); }
    if(Math.random()<0.18) c.push({id:"armor_plate_1",n:1});
    if(Math.random()<0.16) c.push({id:pick(["painkiller_1","afak_1"]),n:1});
    if(w>=5&&Math.random()<0.07) c.push({id:"injector_1",n:1});
    if(w>=3&&Math.random()<0.05) c.push({id:pick(["frag_grenade_1","flash_grenade_1","smoke_grenade_1"]),n:1});
    return c; },
  drop(p,wave,cop){ const items=this.roll(cop); if(!items.length) return; const g=new THREE.Group();
    if(typeof ITEMMODELS!=="undefined"&&ITEMMODELS.LootBag){ const m=buildModel(ITEMMODELS.LootBag).group; m.traverse(o=>{ if(o.isMesh) o.castShadow=true; }); g.add(m); }
    else { const bag=new THREE.Mesh(new THREE.BoxGeometry(0.46,0.22,0.3),new THREE.MeshStandardMaterial({color:0x2b2d2f,roughness:.8})); bag.position.y=0.11; g.add(bag); }
    g.position.set(p.x,World.groundAt(p.x,p.z),p.z); g.rotation.y=rand(0,6.28); scene.add(g); this.bags.push({g,items,t:0}); },
  take(b,i){ const it=b.items[i]; if(!it) return false; let ok=false;
    if(it.fam){ const k=Player.slotFor(it.fam); if(!S.slots[k]||!S.slots[k].fam){ Player.setSlot(k,it.fam,it.mk); ok=true; } else ok=Inventory.place({fam:it.fam,mk:it.mk,n:1}); }
    else { const got=Inventory.add(it.id,it.n); if(got>0){ it.n-=got; ok=it.n<=0; if(!ok){ HUD.toast("Bag full"); return false; } } }
    if(!ok){ HUD.toast("No room in your bag"); return false; } b.items.splice(i,1); if(!Audio_.playReal('loot_take',0.6)) Audio_.ui&&Audio_.ui(); if(!b.items.length) this.remove(b); return true; },
  takeAll(b){ for(let i=b.items.length-1;i>=0;i--) this.take(b,i); },
  remove(b){ scene.remove(b.g); const k=this.bags.indexOf(b); if(k>=0) this.bags.splice(k,1); if(this.open===b){ this.open=null; if(Inv.shown) Inv.render(); } },
  update(dt){ this.near=null; let best=1.6;
    for(let i=this.bags.length-1;i>=0;i--){ const b=this.bags[i]; b.t+=dt; if(b.t>120&&this.open!==b){ this.remove(b); continue; } const d=Player.pos.distanceTo(b.g.position); if(Player.alive&&d<best){ best=d; this.near=b; } }
    if(this.open&&(!this.near||this.near!==this.open)&&Inv.shown){ this.open=null; Inv.render(); }
    const el=$("vanPrompt"); if(this.near&&!Inv.shown&&!Van.near){ el.style.display="flex"; el.querySelector("span").textContent="SEARCH BAG"; el.querySelector("kbd").textContent=Menu.keyName(S.keys.interact||"KeyE");
      if(kHit("interact")){ this.open=this.near; Audio_.playReal("loot_open",0.6); Inv.open(); } } },
  clear(){ this.bags.forEach(b=>scene.remove(b.g)); this.bags=[]; this.open=null; this.near=null; } };
