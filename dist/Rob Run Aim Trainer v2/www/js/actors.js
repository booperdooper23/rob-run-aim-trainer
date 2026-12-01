"use strict";
/* ============ FX, targets (Rob Run characters + hitboxes), range bots, vehicles ============ */
const FX = {
  list:[],
  init(){
    const glow=canvasTex(128,128,(g)=>{ const gr=g.createRadialGradient(64,64,0,64,64,64); gr.addColorStop(0,"rgba(255,245,210,1)"); gr.addColorStop(.25,"rgba(255,190,90,.85)"); gr.addColorStop(1,"rgba(255,120,0,0)"); g.fillStyle=gr; g.fillRect(0,0,128,128); });
    const dust=canvasTex(64,64,(g)=>{ const gr=g.createRadialGradient(32,32,0,32,32,32); gr.addColorStop(0,"rgba(210,190,150,.9)"); gr.addColorStop(1,"rgba(210,190,150,0)"); g.fillStyle=gr; g.fillRect(0,0,64,64); });
    this.flashMat=new THREE.SpriteMaterial({map:glow,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    this.dustMat=new THREE.SpriteMaterial({map:dust,transparent:true,depthWrite:false});
    this.bloodMat=new THREE.SpriteMaterial({map:dust,color:0x8a0d0d,transparent:true,depthWrite:false});
    this.sparkMat=new THREE.SpriteMaterial({map:glow,color:0xffd27a,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending});
    this.tracerMat=new THREE.MeshBasicMaterial({color:0xffe2a0,transparent:true,opacity:0.8,blending:THREE.AdditiveBlending,depthWrite:false});
    this.tracerGeo=new THREE.CylinderGeometry(0.012,0.012,1,4,1,true); this.tracerGeo.rotateX(Math.PI/2); this.tracerGeo.translate(0,0,0.5);
    this.holeGeo=new THREE.CircleGeometry(0.03,10); this.holeMat=new THREE.MeshBasicMaterial({color:0x1a1612,polygonOffset:true,polygonOffsetFactor:-2,transparent:true,opacity:0.9});
    this.light=new THREE.PointLight(0xffb060,0,9); scene.add(this.light);
    this.holes=[]; /* bullet holes: one instanced mesh (one draw call for all 400) */ this.holeIM=new THREE.InstancedMesh(this.holeGeo,this.holeMat,400); this.holeIM.count=0; this.holeIM.frustumCulled=false; this.holeIM.renderOrder=1; scene.add(this.holeIM); this.holeN=0; this._ho=new THREE.Object3D();
  },
  add(obj, life, upd){ scene.add(obj); this.list.push({obj,t:0,life,upd}); },
  muzzle(p, suppressed){ const s=new THREE.Sprite(this.flashMat); s.position.copy(p); s.scale.setScalar(suppressed?0.15:rand(0.35,0.5)); s.material.rotation=Math.random()*6; this.add(s,0.035); if(!suppressed){ this.light.position.copy(p); this.light.intensity=7; } },
  tracer(a,b){ if(Math.random()>0.55) return; const m=new THREE.Mesh(this.tracerGeo,this.tracerMat); const d=b.clone().sub(a), L=d.length(); m.position.copy(a); m.lookAt(b); m.scale.set(1,1,Math.min(L,6));
    const v=d.normalize().multiplyScalar(450); this.add(m, Math.min(0.25,L/450), (o,t)=>{ o.position.addScaledVector(v,1/60); }); },
  explosion(p){ const s=new THREE.Sprite(new THREE.SpriteMaterial({map:this.dustMat.map,color:0xffc36b,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending})); s.position.copy(p).add(V3(0,0.6,0)); scene.add(s);
    this.add(s,0.35,(o,t)=>{ o.scale.setScalar(1+t*18); o.material.opacity=1-t/0.35; }); for(let i=0;i<10;i++) this.dust(p.clone().add(V3(rand(-1.5,1.5),0,rand(-1.5,1.5)))); },
  dust(p){ const s=new THREE.Sprite(this.dustMat.clone()); s.position.copy(p).add(V3(rand(-.5,.5),0.3,rand(-.5,.5))); const vel=V3(rand(-.6,.6),rand(.3,.9),rand(-.6,.6)); this.add(s,1.4,(o,t,dt)=>{ o.position.addScaledVector(vel,dt); o.scale.setScalar(0.8+t*2.6); o.material.opacity=0.55*(1-t/1.4); }); },
  impact(p, n, obj){ Audio_.impact(p,obj); for(let i=0;i<3;i++){ const s=new THREE.Sprite(this.dustMat); s.position.copy(p).addScaledVector(n,0.05); s.scale.setScalar(0.1); const vel=n.clone().multiplyScalar(rand(0.8,1.6)).add(V3(rand(-.4,.4),rand(0,.6),rand(-.4,.4)));
      this.add(s,0.5,(o,t,dt)=>{ o.position.addScaledVector(vel,dt); o.scale.setScalar(0.1+t*0.7); o.material.opacity=1-t/0.5; }); s.material=this.dustMat.clone(); }
    const sp=new THREE.Sprite(this.sparkMat); sp.position.copy(p); sp.scale.setScalar(0.12); this.add(sp,0.06);
    if(obj){ const o=this._ho; o.position.copy(p).addScaledVector(n,0.005); o.lookAt(p.clone().add(n)); o.updateMatrix(); const i=this.holeN%400; this.holeIM.setMatrixAt(i,o.matrix); this.holeN++; this.holeIM.count=Math.min(400,this.holeN); this.holeIM.instanceMatrix.needsUpdate=true; if(this.holeIM.parent!==scene) scene.add(this.holeIM); } },
  blood(p, dir){ for(let i=0;i<4;i++){ const s=new THREE.Sprite(this.bloodMat.clone()); s.position.copy(p); s.scale.setScalar(0.08); const vel=dir.clone().multiplyScalar(rand(0.5,1.5)).add(V3(rand(-.5,.5),rand(-.2,.6),rand(-.5,.5)));
      this.add(s,0.35,(o,t,dt)=>{ o.position.addScaledVector(vel,dt); o.scale.setScalar(0.08+t*0.5); o.material.opacity=0.9*(1-t/0.35); }); } },
  clearHoles(){ this.holeN=0; this.holeIM.count=0; },
  update(dt){ for(let i=this.list.length-1;i>=0;i--){ const f=this.list[i]; f.t+=dt; if(f.upd) f.upd(f.obj,f.t,dt); if(f.t>=f.life){ scene.remove(f.obj); this.list.splice(i,1);} } this.light.intensity*=Math.exp(-dt*45); },
};

/* ---------- Target: a Rob Run character with Rob Run hitboxes ---------- */
const HITBOX_DEF = [ // head/chest/pelvis spheres from the Player_Man prefab colliders; limbs added as body hits
  {bone:"M_head_1_jnt", r:0.14, c:[0.07,0,0], part:"head"},
  {bone:"M_spine_3_jnt", r:0.2019, c:[0.0914,0.0287,0.007], part:"body"},
  {bone:"M_spine_2_jnt", r:0.17, c:[0,0,0], part:"body"},
  {bone:"M_spine_1_jnt", r:0.2, c:[0,0,0], part:"body"},
  {bone:"L_arm_1_jnt", r:0.075, seg:"L_arm_2_jnt", part:"body"}, {bone:"R_arm_1_jnt", r:0.075, seg:"R_arm_2_jnt", part:"body"},
  {bone:"L_arm_2_jnt", r:0.065, seg:"L_arm_3_jnt", part:"body"}, {bone:"R_arm_2_jnt", r:0.065, seg:"R_arm_3_jnt", part:"body"},
  {bone:"L_leg_1_jnt", r:0.1, seg:"L_leg_2_jnt", part:"body"}, {bone:"R_leg_1_jnt", r:0.1, seg:"R_leg_2_jnt", part:"body"},
  {bone:"L_leg_2_jnt", r:0.08, seg:"L_leg_3_jnt", part:"body"}, {bone:"R_leg_2_jnt", r:0.08, seg:"R_leg_3_jnt", part:"body"},
];
const _hbMat=new THREE.MeshBasicMaterial({visible:false}), _sph=new THREE.SphereGeometry(1,10,8), _cyl=new THREE.CylinderGeometry(1,1,1,8); _cyl.rotateZ(Math.PI/2);
class Target {
  constructor(opts={}){
    this.ch=CF.create(opts); this.root=this.ch.root; this.hpMax=opts.hp||MAX_HP; this.armorMax=opts.armor||0;
    this.hp=this.hpMax; this.armor=this.armorMax; this.alive=true; this.firstHit=0; this.deadT=0; this.hbs=[]; this.onKill=null; this.onHit=null;
    for(const h of HITBOX_DEF){ const b=this.ch.bone(h.bone); if(!b) continue; let m;
      if(h.seg){ const nb=this.ch.bone(h.seg), len=nb.position.length(); m=new THREE.Mesh(_cyl,_hbMat); m.scale.set(len,h.r,h.r); m.position.copy(nb.position).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(V3(1,0,0),nb.position.clone().normalize()); }
      else { m=new THREE.Mesh(_sph,_hbMat); m.scale.setScalar(h.r); m.position.fromArray(h.c); }
      m.userData={target:this,part:h.part}; b.add(m); this.hbs.push(m); Combat.hitboxes.push(m); }
    this.head=this.ch.bone("M_head_1_jnt");
  }
  damage(dmg, part, point, dir, src){
    if(!this.alive) return {dmg:0};
    if(!this.firstHit) this.firstHit=Game.time;
    let toArmor=0; if(this.armor>0){ toArmor=Math.min(this.armor,dmg); this.armor-=toArmor; }
    this.hp-=dmg-toArmor; FX.blood(point, dir);
    const kill=this.hp<=0; this.onHit&&this.onHit(dmg,part,dir);
    if(kill){ this.hp=0; this.alive=false; this.deadT=0; const ttk=Game.time-this.firstHit; this.knock(dir); this.onKill&&this.onKill(part,ttk); return {dmg, kill:true, ttk, armor:toArmor>0}; }
    return {dmg, kill:false, armor:toArmor>0};
  }
  knock(dir){ const fwd=V3(0,0,1).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion())); const fromFront=dir?fwd.dot(dir)<0:true;
    this.ch.play(fromFront?"Man_Knock_In_B":"Man_Knock_In_F",{fade:0.08,loop:false,restart:true}); }
  revive(){ this.hp=this.hpMax; this.armor=this.armorMax; this.alive=true; this.firstHit=0; this.deadT=0; }
  dispose(){ for(const m of this.hbs){ const i=Combat.hitboxes.indexOf(m); if(i>=0) Combat.hitboxes.splice(i,1); } this.root.parent&&this.root.parent.remove(this.root); }
  headPos(){ return this.head.getWorldPosition(V3()); }
  chestPos(){ return this.ch.bone("M_spine_3_jnt").getWorldPosition(V3()); }
}

/* ---------- Range bot: moves like a real Rob Run player ---------- */
const BOT_MOVES = {
  stand:{name:"Stand still"},
  strafe:{name:"ADAD strafe"},
  crouch:{name:"Crouch spam"},
  strafecrouch:{name:"Strafe + crouch"},
  jump:{name:"Strafe + jump"},
  sprint:{name:"Sprint across"},
  random:{name:"Real player (random)"},
  push:{name:"Push toward you"},
  jitter:{name:"Jitter strafe (fast A-D)"},
  wide:{name:"Wide strafe (long swings)"},
  circle:{name:"Circle strafe"},
  peek:{name:"Peek from cover"},
  zigzag:{name:"Zig-zag push"},
  retreat:{name:"Back off strafing"},
};
class RangeBot extends Target {
  constructor(home, facingYaw, opts){
    super({hp:opts.hp, armor:opts.armor});
    this.home=home.clone(); this.pos=home.clone(); this.yaw=facingYaw; this.move=opts.move; this.speedMul=1; this.speedMode=opts.speedMode||"game"; this.lane=opts.lane||8;
    this.vel=V3(); this.dir=Math.random()<.5?1:-1; this.t=rand(0.2,1.2); this.state="move"; this.crouch=false; this.crouchT=0; this.airT=0; this.vy=0; this.y=home.y;
    scene.add(this.root); this.respawnDelay=opts.respawn??1.6; this.ch.play("Man_Rifle_Idle_Aiming",{fade:0}); this.mode=this.pickMode();
  }
  pickMode(){ if(this.move!=="random") return this.move; return pick(["strafe","strafe","strafecrouch","crouch","jump","stand","sprint","jitter","wide","circle","peek","zigzag"]); }
  update(dt){
    const ch=this.ch;
    if(!this.alive){ ch.mixer.update(dt); this.deadT+=dt; if(this.deadT>1.2 && ch.clipName.startsWith("Man_Knock_In")) ch.play("Man_Knock_Idle",{fade:0.25});
      if(this.deadT>this.respawnDelay){ this.revive(); if(this.pickHome) this.home.copy(this.pickHome()); this.pos.copy(this.home); this.pos.addScaledVector(V3(Math.cos(this.yaw),0,-Math.sin(this.yaw)),rand(-2,2)); ch.play("Man_Rifle_Idle_Aiming",{fade:0.25}); } this.place(); return; }
    this.t-=dt; const right=V3(Math.cos(this.yaw),0,-Math.sin(this.yaw)), fwd=V3(-Math.sin(this.yaw),0,-Math.cos(this.yaw));
    let speed=0, d=V3();
    const m=this.mode;
    if(this.t<=0){ // decision tick — human-like timing (150–900 ms strafes, random holds)
      if(this.move==="random" && Math.random()<0.25) this.mode=this.pickMode();
      this.dir=-this.dir; this.t = m==="sprint"? rand(1.5,3.5) : m==="stand"? rand(0.5,2) : m==="jitter"? rand(0.08,0.22) : m==="wide"? rand(1.0,2.2) : m==="peek"? (this.peekOut?rand(0.6,1.6):rand(0.8,2.2)) : m==="circle"? 99 : rand(0.18,0.85)*(Math.random()<0.15?2.2:1);
      if(m==="peek") this.peekOut=!this.peekOut;
      if(m==="crouch"||m==="strafecrouch") this.crouch=!this.crouch;
      if(m==="jump" && Math.random()<0.45 && this.airT===0){ this.vy=4.6; this.airT=0.001; ch.play("Man_Rifle_Jog_Jump_Start",{fade:0.06,loop:false,restart:true}); }
      if(m==="stand") this.crouch=false;
    }
    if(m==="jitter"||m==="wide"){ speed=SPEED.strafe; d.copy(right).multiplyScalar(this.dir); this.crouch=false; }
    else if(m==="circle"){ this.ang=(this.ang||0)+dt*SPEED.strafe/3*this.dir; const want=this.home.clone().addScaledVector(right,Math.cos(this.ang)*3).addScaledVector(fwd,Math.sin(this.ang)*3); d.copy(want).sub(this.pos).setY(0); const L=d.length(); if(L>0.01) d.divideScalar(L); speed=Math.min(SPEED.strafe,L/dt); if(Math.random()<dt*0.15) this.dir=-this.dir; }
    else if(m==="peek"){ const side=this.home.clone().addScaledVector(right,this.peekOut?1.6:-0.4); d.copy(side).sub(this.pos).setY(0); const L=d.length(); if(L>0.05){ d.divideScalar(L); speed=SPEED.strafe; } else speed=0; this.crouch=!this.peekOut&&Math.random()<0.5?this.crouch:false; }
    else if(m==="zigzag"){ speed=SPEED.jog; d.copy(fwd).multiplyScalar(-1).addScaledVector(right,this.dir*0.9).normalize(); if(this.pos.distanceTo(this.home)>this.lane*1.4) this.pos.copy(this.home); }
    else if(m==="retreat"){ speed=SPEED.strafe; d.copy(fwd).multiplyScalar(0.7).addScaledVector(right,this.dir).normalize(); if(this.pos.distanceTo(this.home)>this.lane*1.2) this.pos.copy(this.home); }
    else if(m==="strafe"||m==="strafecrouch"||m==="jump"||m==="random"){ speed=this.crouch?SPEED.crouch:SPEED.strafe; d.copy(right).multiplyScalar(this.dir); }
    else if(m==="crouch"){ speed=0; }
    else if(m==="sprint"){ speed=SPEED.sprint; d.copy(right).multiplyScalar(this.dir); this.crouch=false; }
    else if(m==="push"){ speed=SPEED.jog; d.copy(fwd).multiplyScalar(-1).addScaledVector(right,this.dir*0.6).normalize(); if(this.pos.distanceTo(this.home)>this.lane*1.5){ this.pos.copy(this.home); } }
    if(speed>0&&this.speedMode!=="game") speed=this.speedMode==="sprint"?SPEED.sprint:this.speedMode==="ads"?SPEED.walkAim:SPEED.strafe;
    // keep in lane
    const off=this.pos.clone().sub(this.home).dot(right);
    if(off>this.lane && d.dot(right)>0) { this.dir=-1; d.multiplyScalar(-1); } if(off<-this.lane && d.dot(right)<0){ this.dir=1; d.multiplyScalar(-1); }
    const tv=d.clone().multiplyScalar(speed); this.vel.lerp(tv,Math.min(1,dt*(this.airT>0?2:14))); this.pos.addScaledVector(this.vel,dt);
    const gy=World.groundAt(this.pos.x,this.pos.z);
    if(this.airT>0){ this.vy-=18*dt; this.y+=this.vy*dt; this.airT+=dt; if(this.y<=gy){ this.y=gy; this.airT=0; this.vy=0; ch.play("Man_Rifle_Jog_Landing_Low",{fade:0.05,loop:false,restart:true}); this.landT=0.2; } }
    else this.y=gy;
    this.pos.y=this.y;
    // animation (local move dir relative to facing)
    const busy=(this.airT>0&&this.airT<0.25)||(this.landT>0&&(this.landT-=dt)>0);
    if(!busy){
      if(this.airT>0) ch.play("Man_Rifle_Jog_Fall",{fade:0.15});
      else if(speed<0.1) ch.play(this.crouch?"Man_Rifle_Crouch_Idle_Aiming":"Man_Rifle_Idle_Aiming",{fade:0.12});
      else { const lx=d.dot(right), ly=d.dot(fwd), dd=dir8(lx,ly);
        if(m==="sprint") ch.play(CF.clips["Rifle_Sprint_F"]?"Rifle_Sprint_F":"Man_Rifle_Sprint_FLL",{fade:0.15,timeScale:speed/(SPEED.sprintClip||SPEED.sprint)});
        else if(this.crouch) ch.play("Man_Rifle_Crouch_Walk_Aiming_"+dd,{fade:0.12,timeScale:speed/SPEED.crouch});
        else ch.play("Man_Rifle_Jog_Aiming_"+dd,{fade:0.12,timeScale:speed/SPEED.strafe}); }
    }
    // sprinting bots face their run direction
    const faceYaw = m==="sprint" ? Math.atan2(-d.x,-d.z) : this.yaw;
    this.root.rotation.y = faceYaw+Math.PI;
    ch.mixer.update(dt); this.place();
  }
  place(){ this.root.position.copy(this.pos); }
}

/* ---------- Vehicles (real Rob Run cars) with occupants ---------- */
let CAR_META=null;
function carMeta(v){ if(!CAR_META){ CAR_META={}; for(const x of VEHICLES){ const d=CARS[x.model]; CAR_META[x.id]={data:d, minY:d.bbox[0][1], len:d.bbox[1][2]-d.bbox[0][2], seats:SEATS["Runtime_Physics_"+x.model]||{}}; } } return CAR_META[v.id]; }
let SEAT_FOOT=null;
function seatFoot(clip){ if(!SEAT_FOOT) SEAT_FOOT={}; if(!SEAT_FOOT[clip]){ const c=CF.create({body:0,head:0}); c.play(clip,{fade:0}); c.mixer.update(0); c.root.updateMatrixWorld(true);
  SEAT_FOOT[clip]=c.bone("L_foot_1_jnt").getWorldPosition(V3()).add(c.bone("R_foot_1_jnt").getWorldPosition(V3())).multiplyScalar(0.5); } return SEAT_FOOT[clip]; }
class Car {
  constructor(v, occupants=2, opts={}){
    this.v=v; const meta=carMeta(v); this.meta=meta; const mdl=buildModel(meta.data);
    this.g=new THREE.Group(); this.body=mdl.group; mdl.group.position.y=-meta.minY; this.g.add(mdl.group); this.solids=mdl.solids;
    for(const m of this.solids){ m.userData.car=this; Combat.dynamicSolids.push(m); }
    this.people=[]; this.seats=Object.entries(meta.seats).map(([k,p])=>({i:+k,p})).sort((a,b)=>a.i-b.i);
    for(const s of this.seats.slice(0,occupants)){
      const isD=s.i===0, clip=v.sports?(isD?"Man_Buletti_Idle_Driver":"Man_Buletti_Idle_Passenger"):(isD?"Man_Car_Drive_Driver":"Man_Car_Idle_Passenger");
      const useClip = CF.clips[clip]?clip:(isD?"Man_Car_Idle_Driver":"Man_Car_Idle_Passenger");
      const t=new Target({police:opts.police??v.police, hp:opts.hp, armor:opts.armor}); const ft=seatFoot(useClip);
      t.root.position.set(s.p[0]-ft.x, s.p[1]-meta.minY-ft.y, s.p[2]-ft.z); t.seat=s; t.seatClip=useClip; t.isDriver=isD;
      const a=t.ch.play(useClip,{fade:0}); a.time=Math.random()*3; this.g.add(t.root); this.people.push(t);
      t.onHit=(dmg,part,dir)=>{ if(!t.alive) return; const local=dir.clone().applyQuaternion(this.g.quaternion.clone().invert()); const side=Math.abs(local.x)>Math.abs(local.z)?(local.x>0?"L":"R"):(local.z>0?"B":"F");
        const hc=`Man_Car_Damage_${side}_${isD?"Driver":"Passenger"}`; if(CF.clips[hc]){ t.ch.play(hc,{fade:0.05,loop:false,restart:true}); t.hitT=0.5; } };
    }
    scene.add(this.g);
  }
  update(dt){ for(const t of this.people){ t.ch.mixer.update(dt); if(t.hitT>0 && (t.hitT-=dt)<=0 && t.alive) t.ch.play(t.seatClip,{fade:0.2});
      if(!t.alive){ t.deadT+=dt; if(t.deadT<0.6){ const s=t.ch.bone("M_spine_1_jnt"); s&&s.rotateZ(-dt*1.4); } } } }
  // world-space door exit point for a seat
  driverSide(){ return Math.sign(this.seats[0].p[0])||1; }
  exitPoint(t, driverDoor=false){ const sd=this.driverSide(), x=driverDoor? sd*(Math.abs(t.seat.p[0])+1.1) : t.seat.p[0]+(t.seat.p[0]>0?1.1:-1.1); const local=V3(x, 0, t.seat.p[2]-0.2+(driverDoor&&Math.sign(t.seat.p[0])!==sd?0.5:0)); return this.g.localToWorld(local); }
  dispose(){ for(const m of this.solids){ const i=Combat.dynamicSolids.indexOf(m); if(i>=0) Combat.dynamicSolids.splice(i,1); } for(const t of this.people) t.dispose(); scene.remove(this.g); }
}
