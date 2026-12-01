"use strict";
/* ============ player: controller, camera, weapons (Rob Run data) ============ */
const Combat = {
  hitboxes:[], dynamicSolids:[],
  ray:new THREE.Raycaster(),
  // cast a bullet; returns first hit {object, point, distance, face, target, part}
  cast(origin, dir, far=900, ignoreTarget=null, bullet=false){
    this.ray.set(origin, dir); this.ray.far=far; this.ray.firstHitOnly=false;
    const hb=this.hitboxes.filter(h=>h.userData.target!==ignoreTarget && h.userData.target.alive!==false && !h.userData.target.noHit);
    const hits=this.ray.intersectObjects([...hb, ...this.dynamicSolids], false);
    this.ray.firstHitOnly=true; const w=this.ray.intersectObject(World.collider,false)[0];
    let best=null; for(const h of hits){ best=h; break; }
    if (w && (!best || w.distance<best.distance)) best=w;
    if (bullet && Glass.list.length) Glass.pierce(this.ray, origin, dir, best?best.distance:far);
    if (!best) return null;
    best.target=best.object.userData.target||null; best.part=best.object.userData.part||null; return best;
  },
};

const Player = {
  pos:V3(), vel:V3(), yaw:0, pitch:0, grounded:true, crouch:false, sprint:false, ads:false, adsT:0, shoulder:1, shoulderT:1,
  hp:100, armor:0, maxArmor:100, lastHurt:-10, alive:true, godMode:true, radius:0.32, height:1.8,
  ch:null, W:null, gunTP:null, gunFP:null, sight:null, muzzle:null, gunHolder:new THREE.Group(), fpHolder:new THREE.Group(),
  ws:{}, landT:0, jumpT:0, airT:0,
  init(){
    this.ch = CF.create({body:1, head:0}); scene.add(this.ch.root);
    // pistols use Rob Run's one-handed Man_Pistol_* set; anything without a pistol version falls back to the rifle clip
    const play0=this.ch.play; this.ch.play=(n,o)=>{ if(this.sel>=0&&n.startsWith("Man_Rifle_")&&!/Swap|Reload|Knock/.test(n)){ let it=n.replace("Man_Rifle_","Man_Item_").replace("_Aiming",""); { const c=Inventory.pouch[this.sel], gi=c&&ITEMS[c.id]; if(gi&&gi.type==="grenade"){ const g=it.replace("Man_Item_","Man_Grenade_"); if(CF.clips[g]) return play0(g,o); } } if(/Sprint/.test(it)) it=/FLR/.test(n)?"Man_Item_Sprint_FLR":"Man_Item_Sprint_FLL"; if(/Crouch_(Idle|Walk)/.test(it)&&!CF.clips[it]) it="Man_Item_Crouch_Idle"; if(CF.clips[it]) return play0(it,o); } const a=this.F&&this.F.anim; if(a&&n.startsWith("Man_Rifle_")){ let alt=n.replace("Man_Rifle_",`Man_${a}_`); if(!CF.clips[alt]&&/Sprint/.test(n)) alt=`Man_${a}_Jog_F`; if(CF.clips[alt]) n=alt; } return play0(n,o); };
    this.spine=["M_spine_1_jnt","M_spine_2_jnt","M_spine_3_jnt"].map(n=>this.ch.bone(n));
    this.hand=this.ch.bone("Weapone1_jnt"); this.magBone=this.ch.bone("Magazine1_jnt");
    const mb=CHAR.bones.find(b=>b.n==="Magazine1_jnt"); this.magRestInv=new THREE.Matrix4().compose(V3(...mb.t),new THREE.Quaternion(...mb.q),V3(...mb.s)).invert();
    scene.add(this.gunHolder); camera.add(this.fpHolder);
    // gun-in-hand correction from Rob Run's aiming pose
    const c=CF.create({body:0,head:0}); c.play("Man_Rifle_Idle_Aiming",{fade:0}); c.mixer.update(0); c.root.updateMatrixWorld(true);
    this.gunCorr=c.bone("Weapone1_jnt").getWorldQuaternion(new THREE.Quaternion()).invert();
    const sl=(S.slots||[])[S.activeSlot||0]||S.loadout; this.equip(sl.fam, sl.mk);
  },
  spawn(p, yaw){ this.pos.copy(p); this.vel.set(0,0,0); this.yaw=yaw; this.pitch=0; this.shoulder=this.shoulderT=S.shoulderSide||1; this.hp=100; this.alive=true; this.crouch=false; this.ws.ammo=this.W.stats.mag; this.ws.reserve=this.W.stats.mag*6; this.ws.reloading=0; },
  equip(fam, mk){
    const w=weaponOf(fam,mk)||weaponOf(fam,mksOf(fam)[0]); this.W=w; S.loadout={fam, mk:+w.id.slice(-1)}; if(S.slots) S.slots[S.activeSlot||0]={...S.loadout}; saveSettings();
    const F=FAMILIES.find(f=>f.f===fam); this.F=F;
    const data=GUNS[`${F.gun}_m${S.loadout.mk}`]||GUNS[`${F.gun}_m1`];
    if(this.gunTP) this.gunHolder.remove(this.gunTP.group); if(this.gunFP) this.fpHolder.remove(this.gunFP.group);
    this.gunTP=buildModel(data); this.gunHolder.add(this.gunTP.group);
    this.gunFP=buildModel(data,{shadows:false, fp:true}); this.fpHolder.add(this.gunFP.group);
    this.sight=gunSight(this.gunTP); this.muzzle=gunMuzzle(this.gunTP);
    this.suppressed = this.gunTP.parts.some(p=>/silenc|suppress|muffler/i.test(p.name));
    this.gunFP.group.rotation.y=Math.PI;
    const relief=this.sight.optic?0.30:0.34; this.gunFP.group.position.set(this.sight.pt.x,-this.sight.pt.y,this.sight.pt.z-relief);
    const clip=F.rel[S.loadout.mk===3?1:0];
    Object.assign(this.ws,{ammo:w.stats.mag, reserve:(this.ws.reserve!=null?this.ws.reserve:w.stats.mag*6), reloading:0, reloadClip:clip, reloadDur:CF.clips[clip]?CF.clips[clip].duration:2.3,
      nextShot:0, queued:false, idx:0, lastShot:-10, tx:0, ty:0, rx:0, ry:0, attackLeft:0, spreadAcc:0, firing:false, prx:0, pry:0, debtP:0, debtY:0, fovT:-1, rollT:-1, rollAmp:0, lastFireT:-10});
    HUD.weapon && HUD.weapon();
  },
  sel:-1,
  /* two-bone IK: put the left hand back on the handguard after the gun is turned onto the aim line */
  leftHandIK(T){ const [A,B,C]=this._lh; const tp=new THREE.Vector3(), tq=new THREE.Quaternion(), ts=new THREE.Vector3(); T.decompose(tp,tq,ts);
    const wp=o=>o.getWorldPosition(new THREE.Vector3()), wq=o=>o.getWorldQuaternion(new THREE.Quaternion());
    const a=wp(A), b=wp(B), c=wp(C); const lab=b.distanceTo(a), lcb=c.distanceTo(b), lat=Math.min(Math.max(tp.distanceTo(a),0.01),(lab+lcb)*0.999);
    const n=v=>v.clone().normalize(), cl=x=>Math.min(1,Math.max(-1,x)), ang=(u,v)=>Math.acos(cl(n(u).dot(n(v))));
    const ca=c.clone().sub(a), ba=b.clone().sub(a), ab=a.clone().sub(b), cb=c.clone().sub(b), ta=tp.clone().sub(a);
    const ac_ab_0=ang(ca,ba), ba_bc_0=ang(ab,cb), ac_at_0=ang(ca,ta);
    const ac_ab_1=Math.acos(cl((lcb*lcb-lab*lab-lat*lat)/(-2*lab*lat))), ba_bc_1=Math.acos(cl((lat*lat-lab*lab-lcb*lcb)/(-2*lab*lcb)));
    let ax0=new THREE.Vector3().crossVectors(ca,ba); if(ax0.lengthSq()<1e-10) return; ax0.normalize();
    let ax1=new THREE.Vector3().crossVectors(ca,ta); const r2ok=ax1.lengthSq()>1e-10; if(r2ok) ax1.normalize();
    const aq=wq(A), bq=wq(B);
    const loc=(q,v)=>v.clone().applyQuaternion(q.clone().invert());
    const r0=new THREE.Quaternion().setFromAxisAngle(loc(aq,ax0),ac_ab_1-ac_ab_0), r1=new THREE.Quaternion().setFromAxisAngle(loc(bq,ax0),ba_bc_1-ba_bc_0);
    const r2=r2ok?new THREE.Quaternion().setFromAxisAngle(loc(aq,ax1),ac_at_0):new THREE.Quaternion();
    A.quaternion.multiply(r0.multiply(r2)); B.quaternion.multiply(r1); A.updateMatrixWorld(true);
    const pq=C.parent.getWorldQuaternion(new THREE.Quaternion()); C.quaternion.copy(pq.invert().multiply(tq)); C.updateMatrixWorld(true); },
  /* Rob Run grenade: hold LMB = pull the pin and wind up (Precast → Aiming), let go = throw (Postcast_1, released mid-swing) then recover (Postcast_2) */
  upperPlay(name,loop,fade){ const c=this.upperClip(name); if(!c) return null; if(this.gAct) this.gAct.fadeOut(fade||0.1); const A=this.ch.mixer.clipAction(c); A.reset(); A.setLoop(loop?THREE.LoopRepeat:THREE.LoopOnce,loop?Infinity:1); A.clampWhenFinished=true; A.setEffectiveWeight(12); A.fadeIn(fade||0.1); A.play(); this.gAct=A; return c; },
  grenadeUpdate(dt){ const pre=this.crouch?"Man_Trowing_Crouch_Forward_":"Man_Trowing_Forward_"; this.gT=(this.gT||0)+dt;
    if(!this.gState){ if(kHit('fire')){ const c=this.upperPlay(pre+"Precast",false,0.1); this.gState="pre"; this.gT=0; this.gDur=c?c.duration:0.5; } return; }
    if(this.gState==="pre"&&this.gT>=this.gDur){ this.upperPlay(pre+"Aiming",true,0.08); this.gState="aim"; this.gT=0; }
    if((this.gState==="pre"&&this.gT>=this.gDur*0.7||this.gState==="aim")&&!kDown('fire')){ const c=this.upperPlay(pre+"Postcast_1",false,0.05); this.gState="throw"; this.gT=0; this.gDur=c?c.duration:0.4; this.gRel=false; }
    if(this.gState==="throw"){ if(!this.gRel&&this.gT>=this.gDur*0.45){ this.gRel=true; const k=this.sel; Inventory.useQuick(k); this._gThrownT=Game.time; }
      if(this.gT>=this.gDur){ const c=this.upperPlay(pre+"Postcast_2",false,0.08); this.gState="rec"; this.gT=0; this.gDur=c?c.duration:0.4; } }
    if(this.gState==="rec"&&this.gT>=this.gDur){ if(this.gAct) this.gAct.fadeOut(0.2); this.gAct=null; this.gState=null; } },
  grenadeCancel(){ if(this.gAct){ this.gAct.fadeOut(0.12); this.gAct=null; } this.gState=null; },
  /* weapon/item swap plays on the upper body only, so your legs keep running */
  swapAnim(){ Audio_.playReal(this.sel>=0?'use':(S.activeSlot?'equip2':'equip1'),0.6); const nm=this.sel>=0?"Man_Item_Swap":(this.F&&this.F.cls==="Pistol"&&CF.clips["Man_Pistol_Swap"]?"Man_Pistol_Swap":"Man_Rifle_Swap"); const c=this.upperClip(nm); this.swapT=Game.time;
    if(!c) return; if(this.swAct) this.swAct.stop(); const A=this.ch.mixer.clipAction(c); A.reset(); A.setLoop(THREE.LoopOnce,1); A.clampWhenFinished=false; A.setEffectiveWeight(12); A.fadeIn(0.06); A.play(); this.swAct=A;
    clearTimeout(this._swTo); this._swTo=setTimeout(()=>{ if(this.swAct===A){ A.fadeOut(0.12); } }, Math.max(150,c.duration*1000-120)); },
  /* the support-hand grip, taken from the game's standing aim pose for this gun type (so it is right from the first frame) */
  idleGripKey(){ const a=this.F&&this.F.anim; const n=a&&CF.clips[`Man_${a}_Idle_Aiming`]?`Man_${a}_Idle_Aiming`:"Man_Rifle_Idle_Aiming"; return n; },
  gripFromPose(clip){ const c=this._gc||(this._gc=CF.create({body:0,head:0})); c.play(clip,{fade:0}); c.mixer.update(0); c.mixer.update(0.01); c.root.updateMatrixWorld(true);
    const h=c.bone("Weapone1_jnt"), L=c.bone("L_arm_3_jnt"); const hp=h.getWorldPosition(new THREE.Vector3()), hq=h.getWorldQuaternion(new THREE.Quaternion()).multiply(this.gunCorr);
    const M=new THREE.Matrix4().compose(hp,hq,new THREE.Vector3(1,1,1)).multiply(new THREE.Matrix4().makeTranslation(0,-0.035,0)); return M.invert().multiply(L.matrixWorld.clone()); },
  inView(p){ const v=p.clone().add(V3(0,1,0)).project(camera); return v.z<1&&Math.abs(v.x)<1.1&&Math.abs(v.y)<1.1; },
  selectQuick(q){ if(q>=Inventory.pockets()){ HUD.toast("No pocket — equip a bigger pouch"); return; } if(!Inventory.pouch[q]) return; this.cancelReload(); if(this.sel===q) return; this.grenadeCancel(); this.sel=q; this.ads=false; this.gunHolder.visible=false; this.swapAnim(); this.swapT=Game.time; },
  selectWeapon(i){ if(Mode.pistolOnly&&i===0) return; if(!S.slots[i]||!S.slots[i].fam) return; const was=this.sel; this.grenadeCancel(); this.sel=-1; this.gunHolder.visible=true; if(i!==S.activeSlot) this.switchSlot(i); else if(was>=0){ this.swapAnim(); this.swapT=Game.time; } },
  switchSlot(i){ if(i===S.activeSlot) return; this.cancelReload(); const sl=S.slots[i]; if(!sl||!sl.fam) return;
    /* each gun keeps the rounds left in its magazine when you swap (no free reload) */
    const cur=S.slots[S.activeSlot]; if(cur&&cur.fam){ this._mag=this._mag||{}; this._mag[cur.fam+cur.mk]=this.ws.ammo; }
    S.activeSlot=i; saveSettings(); const res=this.ws.reserve;
    this.equip(sl.fam, sl.mk); const m=this._mag&&this._mag[sl.fam+sl.mk]; if(m!=null) this.ws.ammo=Math.min(m,this.W.stats.mag); this.ws.reserve=res; this.swapAnim(); this.swapT=Game.time; HUD.weapon&&HUD.weapon(); },
  slotFor(fam){ const F=FAMILIES.find(f=>f.f===fam); return F&&F.cls==="Pistol"?1:0; }, /* Rob Run: primaries in slot 1, pistols in slot 2 */
  refreshSlots(){ const a=S.activeSlot||0; if(S.slots[a]&&S.slots[a].fam){ if(this.unarmed){ this.unarmed=false; this.gunHolder.visible=true; this.equip(S.slots[a].fam,S.slots[a].mk); } return; }
    const o=1-a; if(S.slots[o]&&S.slots[o].fam){ this.unarmed=false; S.activeSlot=o; this.gunHolder.visible=true; this.equip(S.slots[o].fam,S.slots[o].mk); } else { this.unarmed=true; this.gunHolder.visible=false; } HUD.weapon&&HUD.weapon(); },
  setSlot(i, fam, mk){ i=this.slotFor(fam); S.slots[i]={fam,mk}; if(this.unarmed){ S.activeSlot=i; this.unarmed=false; this.gunHolder.visible=true; } saveSettings(); if(i===S.activeSlot) this.equip(fam,mk); HUD.weapon&&HUD.weapon(); },
  /* ADS lock: upper body plus the hips' and lower spine's rotation from the aim pose (legs still walk underneath) */
  lockClip(name){ this._lc=this._lc||{}; if(this._lc[name]) return this._lc[name]; const src=CF.clips[name]; if(!src) return null; this.upperClip(name);
    const B=CHAR.bones, extra=new Set(["mainRigBody","M_spine_1_jnt"].map(n=>B.findIndex(b=>b.n===n)));
    const tr=src.tracks.filter(t=>{ const i=+t.name.slice(1,t.name.indexOf(".")); return this._upper.has(i)||(extra.has(i)&&t.name.endsWith("quaternion")); }); return (this._lc[name]=new THREE.AnimationClip(name+"_lock",src.duration,tr)); },
  upperClip(name){ this._uc=this._uc||{}; if(this._uc[name]) return this._uc[name]; const src=CF.clips[name]; if(!src) return null;
    if(!this._upper){ const B=CHAR.bones, up=new Set(); const top=B.findIndex(b=>b.n==="M_spine_2_jnt"); B.forEach((b,i)=>{ let k=i; while(k>=0){ if(k===top){ up.add(i); break; } k=B[k].p; } }); this._upper=up; }
    const tr=src.tracks.filter(t=>{ const i=+t.name.slice(1,t.name.indexOf(".")); return this._upper.has(i); }); return (this._uc[name]=new THREE.AnimationClip(name+"_upper",src.duration,tr)); },
  cancelReload(){ const ws=this.ws; if(ws.reloading>0){ ws.reloading=0; this._magRef=null; } if(this.relAct){ this.relAct.fadeOut(0.12); } },
  startReload(){ const ws=this.ws; if(ws.reloading>0||ws.ammo>=this.W.stats.mag||(Mode.limited&&ws.reserve<=0)) return; ws.reloading=ws.reloadDur; if(!Audio_.playReal('reload_'+this.F.f,0.8)) Audio_.playReal('reload_start',0.8);
    { const c=this.upperClip(this.ch.play===undefined?ws.reloadClip:ws.reloadClip); if(this.relAct) this.relAct.stop(); if(c){ this.relAct=this.ch.mixer.clipAction(c); this.relAct.reset(); this.relAct.setLoop(THREE.LoopOnce,1); this.relAct.clampWhenFinished=true; this.relAct.setEffectiveWeight(12); this.relAct.fadeIn(0.1); this.relAct.play(); } else this.ch.play(ws.reloadClip,{fade:0.1,loop:false,restart:true}); } Audio_.reload(0); setTimeout(()=>Audio_.reload(1), ws.reloadDur*600); },
  spreadNow(){ const sp=this.W.spread, moving=Math.hypot(this.vel.x,this.vel.z)>0.6; let mn,mx;
    if(this.ads){mn=sp.MinAimSpreadCrossPointerOffset;mx=sp.MaxAimSpreadCrossPointerOffset;} else if(moving||!this.grounded){mn=sp.MinMoveSpreadCrossPointerOffset;mx=sp.MaxMoveSpreadCrossPointerOffset;} else {mn=sp.MinHipSpreadCrossPointerOffset;mx=sp.MaxHipSpreadCrossPointerOffset;}
    let v=mn+(mx-mn)*Math.min(1,this.ws.spreadAcc); if(this.crouch) v*=0.85; if(!this.grounded) v*=1.6; return v; },
  fire(now){
    const ws=this.ws, W=this.W;
    if(!Mode.infiniteAmmo) ws.ammo--;
    ws.nextShot=Math.max(ws.nextShot,now-0.05)+60/W.stats.rpm; ws.lastFireT=now;
    const r=W.recoil, off=r.Offsets[Math.min(ws.idx,r.Offsets.length-1)], rnd=()=>(Math.random()*2-1)*r.BulletRandomScale;
    const cs=this.crouch?0.85:1;
    ws.tx+=(off[0]+rnd())*cs; ws.ty+=(-off[1]+rnd())*cs; ws.kick=Math.min(0.09,(ws.kick||0)+Math.hypot(off[0],off[1])*cs*1.6); ws.attackLeft=r.AttackDuration; ws.idx++; ws.lastShot=now;
    ws.spreadAcc=Math.min(1,ws.spreadAcc+W.spread.SpreadAccumulationPerShot*W.spread.SpreadAttackForce);
    const c=W.camera; ws.fovT=0; ws.rollT=0; ws.rollAmp=(c.CameraRollKickAmplitude+(Math.random()*2-1)*c.CameraRollKickDispersion)*(Math.random()<.5?-1:1);
    Audio_.shot(this.F.cls, 0, this.suppressed, this.F.f);
    const fp=this.fpAim();
    const g=this.gunTP.group; g.updateMatrixWorld(); const mp=g.localToWorld(this.muzzle.clone());
    FX.muzzle(mp, this.suppressed);
    // bullet from camera through crosshair
    const cone=this.spreadNow()*0.25;
    // shots go through the recoiled crosshair, not the screen centre
    const n=this.aimNDC(); const origin=camera.getWorldPosition(V3()); const dir=V3(n.x,n.y,0.5).unproject(camera).sub(origin).normalize();
    const right=V3().crossVectors(dir,camera.up).normalize(), up=V3().crossVectors(right,dir).normalize();
    const a=Math.random()*Math.PI*2, rr=Math.sqrt(Math.random())*cone*DEG;
    dir.addScaledVector(right,Math.cos(a)*Math.tan(rr)).addScaledVector(up,Math.sin(a)*Math.tan(rr)).normalize();
    const camToPlayer = fp?0:Math.max(0, origin.distanceTo(this.pos.clone().add(V3(0,1.5,0)))-0.3);
    origin.addScaledVector(dir, camToPlayer);
    const h=Combat.cast(origin, dir, 900, null, true);
    Stats.shot(W);
    const end = h ? h.point : origin.clone().addScaledVector(dir,300);
    FX.tracer(mp, end); Net.localShot(mp, end, this.suppressed);
    if (h){
      if (h.target){ const d=h.distance+camToPlayer;
        const base=h.part==="head"?W.stats.head:W.stats.dmg; const fall=d<=W.stats.range?1:Math.max(0.5,1-0.5*(d-W.stats.range)/Math.max(1,150-W.stats.range));
        const res=h.target.damage(Math.round(base*fall), h.part, h.point, dir, "player");
        Stats.hit(W, h.part, res); HUD.hit(h.part, res, h.point, Math.round(base*fall));
      } else { const n=h.face?h.face.normal.clone().transformDirection(h.object.matrixWorld):V3(0,1,0); FX.impact(h.point, n, h.object); }
    }
    if(ws.ammo<=0&&!Mode.infiniteAmmo) this.startReload();
  },
  // is there real floor under us? (the nav grid stores counter tops as ground, so it can't be trusted on its own)
  floorBelow(){ if(!World.collider) return false; const r=World._ray; r.set(V3(this.pos.x,this.pos.y+0.4,this.pos.z),V3(0,-1,0)); r.far=2.5; r.firstHitOnly=true; return !!r.intersectObject(World.collider,false)[0]; },
  sprintClip(){ const has=n=>!!CF.clips[n]; if(this.sel>=0) return has("Item_Sprint")?"Item_Sprint":"Man_Rifle_Sprint_FLL"; if(this.unarmed) return has("City_Sprint")?"City_Sprint":"Man_Rifle_Sprint_FLL";
    if(this.F&&this.F.cls==="Pistol"&&has("Pistol_Sprint_F")) return "Pistol_Sprint_F"; return has("Rifle_Sprint_F")?"Rifle_Sprint_F":"Man_Rifle_Sprint_FLL"; },
  fpBlend(){ return clamp((this.adsT-0.35)/0.5,0,1); },
  // Rob Run: guns without optics (all pistols) only aim over the shoulder
  fpMode(){ return S.aimMode==="first_person"&&this.W&&this.W.optics!==false; },
  fpAim(){ return this.fpMode()&&this.adsT>0.5; },
  aimNDC(){ return {x:0,y:0}; }, // crosshair stays centred; recoil moves the camera
  hurt(dmg, from){
    if(!this.alive) return; const now=Game.time; this.lastHurt=now; Audio_.hurt(); HUD.hurt(from);
    if(this.godMode) return;
    let d=dmg; if(this.armor>0){ const a=Math.min(this.armor, d); this.armor-=a; d-=a; } /* plates soak all damage until they break */
    this.hp-=d; if(this.hp<=0){ this.hp=0; this.alive=false; this.ch.play("Man_Knock_In_F",{fade:0.1,loop:false}); Mode.onPlayerDown&&Mode.onPlayerDown(); }
  },
  update(dt, now){ if(Mode.limited&&this.F) this.ws.reserve=Inventory.ammoCount(Inventory.ammoIdFor(this.F.cls)); /* reserve = matching ammo stacks in your bag */
    const ws=this.ws, W=this.W;
    // look
    if(Input.locked){ const s=(this.ads?S.sensAim:S.sens)*SENS_K*DEG; const dyaw=-Input.mdx*s, dp=-Input.mdy*s*(S.invertY?-1:1); this.yaw+=dyaw; this.pitch=clamp(this.pitch+dp,-1.3,1.3);
      if(ws.debtP>0&&dp<0) ws.debtP=Math.max(0,ws.debtP+dp); if(ws.debtY&&Math.sign(-dyaw)!==Math.sign(ws.debtY)&&dyaw){ const nd=ws.debtY+(-dyaw); ws.debtY=Math.sign(nd)===Math.sign(ws.debtY)?nd:0; } }
    const K=S.keys, alive=this.alive && Input.locked;
    // stance
    if(alive){
      if(S.holdCrouch) this.crouch=kDown('crouch'); else if(kHit('crouch')) this.crouch=!this.crouch;
      { const was=this.ads; this.ads = S.holdAim ? kDown('aim') : (kHit('aim') ? !this.ads : this.ads); if(this.ads!==was) Audio_.playReal(this.ads?'aim_in':'aim_out',0.5); }
      if(ws.reloading>0 && false) this.ads=false;
      if(kHit('shoulder')) this.shoulder=-this.shoulder;
      if(kHit('aimMode')){ S.aimMode=S.aimMode==="first_person"?"third_person":"first_person"; saveSettings(); HUD.toast(S.aimMode==="first_person"?(this.W.optics===false?"FIRST-PERSON AIM (THIS GUN AIMS OVER THE SHOULDER)":"FIRST-PERSON AIM"):"THIRD-PERSON AIM"); }
      if(kHit('reload')) this.startReload();
      if(kHit('mk')){ const ms=mksOf(this.F.f); this.equip(this.F.f, ms[(ms.indexOf(S.loadout.mk)+1)%ms.length]); }
      // Rob Run weapon slots: 1 / 2 (or mouse wheel) swap with the real swap animation
      // Rob Run hotbar: 1-2 weapons, 3-6 pouch items; keys or the mouse wheel select, fire uses the selected item
      for(let q=0;q<4;q++) if(kHit('quick'+(q+1))) this.selectQuick(q);
      if(kHit('weapon1')) this.selectWeapon(0); if(kHit('weapon2')) this.selectWeapon(1);
      if(Input.wheel){ const list=[]; [0,1].forEach(i=>{ if(S.slots[i]&&S.slots[i].fam) list.push(["w",i]); }); for(let q=0;q<Inventory.pockets();q++) if(Inventory.pouch[q]) list.push(["q",q]);
        const cur=list.findIndex(([t,i])=>t==="q"?this.sel===i:(this.sel<0&&i===S.activeSlot)); const nx=list[((cur<0?0:cur)+Math.sign(Input.wheel)+list.length)%list.length];
        if(nx){ if(nx[0]==="w") this.selectWeapon(nx[1]); else this.selectQuick(nx[1]); } }
      if(this.sel>=0 && !Inventory.pouch[this.sel] && Inventory.useT<=0 && !this.gState) this.selectWeapon(S.activeSlot);
    }
    // movement
    const fwd=V3(-Math.sin(this.yaw),0,-Math.cos(this.yaw)), rgt=V3(Math.cos(this.yaw),0,-Math.sin(this.yaw));
    const wish=V3(); if(alive){ if(kDown('forward'))wish.add(fwd); if(kDown('backward'))wish.sub(fwd); if(kDown('right'))wish.add(rgt); if(kDown('left'))wish.sub(rgt); }
    if(!S.holdSprint){ if(alive&&kHit('sprint')) this._sprintToggle=!this._sprintToggle; if(!kDown('forward')&&!kDown('left')&&!kDown('right')) this._sprintToggle=false; }
    const wantSprint = alive && (S.holdSprint?kDown('sprint'):this._sprintToggle) && (kDown('forward')||kDown('left')||kDown('right')) && !kDown('backward') && !this.ads; /* sprint forward or sideways, like Rob Run */ if(wantSprint&&ws.reloading>0) this.cancelReload();
    this.sprint = wantSprint && now-ws.lastFireT>0.35; if(this.sprint) this.crouch=false;
    const sp = this.crouch?SPEED.crouch : this.ads?SPEED.walkAim : this.sprint?SPEED.sprint : (Math.abs(wish.dot(rgt))>0.7?SPEED.strafe:SPEED.jog);
    if(wish.lengthSq()) wish.normalize().multiplyScalar(sp);
    const accel=this.grounded?16:4; /* snappier, closer to the game */
    this.vel.x=lerp(this.vel.x,wish.x,Math.min(1,dt*accel)); this.vel.z=lerp(this.vel.z,wish.z,Math.min(1,dt*accel));
    if(alive && kHit('jump') && this.grounded && !this.crouch){ Audio_.playReal('jump',0.55); this.vel.y=6.1; this.grounded=false; /* ~1 m jump: clears crates and pallets */ this.jumpT=now; this.ch.play(wish.lengthSq()>0.1&&!this.ads?"Man_Rifle_Jog_Jump_Start":"Man_Rifle_Idle_Jump_Start_Aiming",{fade:0.08,loop:false,restart:true}); }
    this.vel.y-=18*dt; if(this.vel.y<-40) this.vel.y=-40;
    // integrate in substeps with capsule collision
    const steps=Math.ceil(Math.max(1,this.vel.length()*dt/0.15)); let grounded=false;
    const H=this.crouch?1.25:this.height;
    for(let i=0;i<steps;i++){ this.pos.addScaledVector(this.vel, dt/steps); const r=Collide(this.pos,this.radius,H,this.vel); if(r.grounded) grounded=true; if(Cover.collide(this.pos,this.radius,this.vel)) grounded=true; if(Doors.collide(this.pos,this.radius,this.vel)) grounded=true; if(VehCollide.collide(this.pos,this.radius,this.vel)) grounded=true; }
    // step up stairs and kerbs (up to 45 cm) like a character controller
    const hv=Math.hypot(this.vel.x,this.vel.z); const air=!(this.grounded||grounded);
    if(hv>0.3 && World.collider){ const fx=this.vel.x/hv, fz=this.vel.z/hv; const r=World._ray; r.set(V3(this.pos.x+fx*(this.radius+0.12),this.pos.y+0.75,this.pos.z+fz*(this.radius+0.12)),V3(0,-1,0)); r.far=0.87; r.firstHitOnly=true; const h=r.intersectObject(World.collider,false)[0];
      // on the ground: step up to 45 cm; in the air: pull up onto a ledge just above your feet (landing on crates mid-jump)
      let deep=false; if(h && h.point.y>this.pos.y+0.04){ /* a real step has depth: a thin rim or counter lip is not something to stand on */ r.set(V3(this.pos.x+fx*(this.radius+0.42),this.pos.y+0.75,this.pos.z+fz*(this.radius+0.42)),V3(0,-1,0)); r.far=0.87; const h2=r.intersectObject(World.collider,false)[0]; deep=!!h2&&h2.point.y>h.point.y-0.12&&h2.point.y<h.point.y+0.3; } /* stairs keep rising; a lip drops away behind it */
      if(h && deep && h.point.y>this.pos.y+0.04 && h.point.y<this.pos.y+(air?0.6:0.46) && h.face && h.face.normal.y>0.6 && (!air||this.vel.y<2.5)){ this.pos.y=h.point.y+0.01; if(this.vel.y<0) this.vel.y=0; grounded=true; } }
    // snap to terrain (never fall under the map)
    const gy=World.groundAt(this.pos.x,this.pos.z); if(this.pos.y<gy-0.5 && !this.floorBelow()){ this.pos.y=gy; this.vel.y=0; grounded=true; }
    if(grounded){ if(!this.grounded && this.airT>0.2){ const sf=Audio_.surfaceUnder(this.pos); Audio_.playReal(Audio_.has('land_'+sf)?'land_'+sf:'land_concrete',Math.min(0.9,0.35+this.airT*0.6)); } if(!this.grounded && this.airT>0.35) { this.landT=now; this.ch.play("Man_Rifle_Idle_Landing_Aiming",{fade:0.05,loop:false,restart:true}); } this.vel.y=Math.max(this.vel.y,-1); this.airT=0; } else this.airT+=dt;
    this.grounded=grounded;
    // reload progress
    if(ws.reloading>0){ ws.reloading-=dt; if(ws.reloading<=0){ ws.reloading=0; if(this.relAct) this.relAct.fadeOut(0.15); const need=W.stats.mag-ws.ammo; const take=Mode.limited?Inventory.takeAmmo(Inventory.ammoIdFor(this.F.cls),need):need; ws.ammo+=take; if(Mode.limited) ws.reserve=Inventory.ammoCount(Inventory.ammoIdFor(this.F.cls)); ws.idx=0; } }
    // camera before firing (shots go where the crosshair is)
    this.updateCamera(dt, now);
    // trigger
    ws.firing=false;
    if(alive){
      if(Mode.noFire||this.unarmed){ ws.queued=false; }
      else if(this.sel>=0){ // Rob Run: hold LMB to use the item in hand; grenades are thrown when you let go
        const c=Inventory.pouch[this.sel], it=c&&ITEMS[c.id]; ws.queued=false; this.ads=false;
        if(it&&now-(this.swapT||-9)>0.3){ if(it.type==="grenade"){ this.grenadeUpdate(dt); }
          else { if(kHit('fire')&&Inventory.useT<=0) Inventory.useQuick(this.sel); if(Inventory.useT>0&&!kDown('fire')){ Inventory.useT=0; HUD.toast("Cancelled"); } } } }
      else if(kHit('fire')) ws.queued=true;
      let guard=0;
      while(guard++<4 && ws.reloading<=0 && !this.sprint && now>=ws.nextShot && (ws.queued||(W.auto&&kDown('fire')))){
        if(ws.ammo>0||Mode.infiniteAmmo){ this.fire(now); ws.firing=true; this.updateCamera(0, now); } else { if(kHit('fire')) Audio_.click(); this.startReload(); }
        ws.queued=false; if(!W.auto) break;
      }
      if(!kDown('fire')&&now>=ws.nextShot) ws.queued=false;
    }
    // recoil (Rob Run SpriteRecoil: attack, then eased decay after DecayStartDelay)
    const r=W.recoil;
    // Rob Run recoil: each shot kicks the camera along the weapon's pattern (attack), then after DecayStartDelay
    // the camera eases back — but only by the recoil you did NOT already pull down yourself, so it never snaps below your aim.
    if(ws.attackLeft>0){ const k=Math.min(1,dt/ws.attackLeft); ws.rx+=(ws.tx-ws.rx)*k; ws.ry+=(ws.ty-ws.ry)*k; ws.attackLeft-=dt; } else { ws.rx=ws.tx; ws.ry=ws.ty; }
    ws.kick=(ws.kick||0)*Math.exp(-(now-ws.lastShot>r.AttackDuration?r.DecayEasingSpeed*1.6:0)*dt);
    const dP=ws.ry-(ws.pry||0), dY=ws.rx-(ws.prx||0); ws.pry=ws.ry; ws.prx=ws.rx;
    this.pitch=clamp(this.pitch+dP,-1.3,1.3); this.yaw-=dY; ws.debtP=(ws.debtP||0)+dP; ws.debtY=(ws.debtY||0)+dY;
    if(now-ws.lastShot>r.DecayStartDelay){
      const e=1-Math.exp(-r.DecayEasingSpeed*dt), rp=ws.debtP*e, ry_=ws.debtY*e;
      this.pitch=clamp(this.pitch-rp,-1.3,1.3); this.yaw+=ry_; ws.debtP-=rp; ws.debtY-=ry_;
      ws.idx=0; ws.tx=ws.ty=ws.rx=ws.ry=ws.prx=ws.pry=0; }
    const spd=W.spread; if(!ws.firing||spd.SpreadDecayDuringFire){ if(now-ws.lastShot>spd.SpreadDecayDelay) ws.spreadAcc=Math.max(0,ws.spreadAcc-dt/Math.max(0.01,spd.SpreadDecayTime*4)); }
    // health regen (MW2-style)
    if(this.alive && now-this.lastHurt>4.5 && !(Mode.id==="survival"&&!survD().regen)) this.hp=Math.min(100,this.hp+30*dt);
    this.animate(dt, now, V3(this.vel.dot(rgt),0,this.vel.dot(fwd)));
    { const hs=Math.hypot(this.vel.x,this.vel.z); if(this.alive&&this.grounded&&hs>1.2){ this.stepT=(this.stepT||0)-dt; if(this.stepT<=0){ const run=this.sprint||hs>3.6; this.stepT=this.crouch?0.62:run?0.31:hs>2.4?0.38:0.5; Audio_.step(this.pos, run?'run':'walk', this.crouch?0.25:run?0.6:0.45); } } else this.stepT=0.12; }
  },
  updateCamera(dt, now){
    const ws=this.ws, W=this.W;
    this.adsT+=((this.ads&&ws.reloading<=0&&!this.sprint?1:0)-this.adsT)*Math.min(1,dt/0.18*3.2);
    this.shoulderT+=(this.shoulder-this.shoulderT)*Math.min(1,dt/0.2*3);
    const c=W.camera; let fovKick=0, roll=0; const env=(tt,a,d)=>tt<0?0:tt<a?tt/a:Math.max(0,1-(tt-a)/d);
    if(ws.fovT>=0){ ws.fovT+=dt; fovKick=c.CameraFovKickAmplitude*env(ws.fovT,c.CameraFovKickAttackTime,c.CameraFovKickDecayTime); }
    if(ws.rollT>=0){ ws.rollT+=dt; roll=ws.rollAmp*env(ws.rollT,c.CameraRollKickAttackTime,c.CameraRollKickDecayTime); }
    const yaw=this.yaw, pitch=this.pitch; // recoil moves the crosshair, not the camera (Rob Run SpriteRecoil)
    const look=V3(-Math.sin(yaw)*Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw)*Math.cos(pitch)), right=V3(Math.cos(yaw),0,-Math.sin(yaw));
    const pivotH = this.crouch?1.05:1.55; // PlayerCameraRoot (1.55) from the Rob Run prefab
    const pivot=this.pos.clone().add(V3(0,pivotH,0));
    const fpMode=this.fpMode(), tpAim=this.adsT*(fpMode?0:1);
    const dist=2.5-1.1*tpAim, side=(0.72-0.12*tpAim)*this.shoulderT;
    const want=pivot.clone().addScaledVector(right,side).addScaledVector(look,-dist).add(V3(0,0.08,0));
    // camera collision: pull in if a wall is between pivot and camera
    const dir=want.clone().sub(pivot), L=dir.length(); dir.normalize(); World._ray.set(pivot,dir); World._ray.far=L+0.2; World._ray.firstHitOnly=true;
    const hit=World.collider?World._ray.intersectObjects([World.collider,...Cover.boxes.flatMap(b=>b.meshes)],false)[0]:null;
    let pos = hit ? pivot.clone().addScaledVector(dir, Math.max(0.3,hit.distance-0.25)) : want;
    camera.position.copy(pos); camera.rotation.set(pitch,yaw,roll*DEG);
    const aimFov=fpMode?W.aimFov:Math.min(S.fov,W.aimFov+5);
    camera.fov=S.fov+(aimFov-S.fov)*this.adsT+fovKick+(this.sprint?4:0); camera.updateProjectionMatrix(); camera.updateMatrixWorld();
    this.fpHolder.visible=false;
    if(this._fpEye && fpMode && Game.inMatch){ const t=this.fpBlend(); if(t>0){ camera.position.lerp(this._fpEye,t); camera.updateMatrixWorld(); } }
  },
  animate(dt, now, mv){
    const ch=this.ch; ch.root.position.copy(this.pos);
    /* sprinting sideways: the body turns to run where you're going (camera stays put) */
    { let by=this.yaw; const hv=Math.hypot(this.vel.x,this.vel.z); if(this.sprint&&hv>1){ by=Math.atan2(-this.vel.x,-this.vel.z); }
      let dy=by-(this._by??by); dy=Math.atan2(Math.sin(dy),Math.cos(dy)); this._by=(this._by??by)+dy*Math.min(1,dt*10); ch.root.rotation.y=this._by+Math.PI; }
    const speed=Math.hypot(mv.x,mv.z), aiming=this.ads||now-this.ws.lastFireT<0.6, ws=this.ws;
    const busy =  (now-this.jumpT<0.25) || (now-this.landT<0.25) || !this.alive;
    if(!busy){
      if(!this.grounded && this.airT>0.15) ch.play(speed>0.5&&!this.ads?"Man_Rifle_Jog_Fall":"Man_Rifle_Fall_Aiming",{fade:0.15}); /* aimed jumps keep the gun up */
      else if(speed<0.25) ch.play(this.crouch?(aiming?"Man_Rifle_Crouch_Idle_Aiming":"Man_Rifle_Crouch_Idle"):(aiming?"Man_Rifle_Idle_Aiming":"Man_Rifle_Idle"),{fade:0.2});
      else { const d=dir8(mv.x,mv.z);
        if(this.crouch) ch.play("Man_Rifle_Crouch_Walk_Aiming_"+d,{fade:0.2,timeScale:speed/SPEED.crouch});
        else if(this.ads) ch.play("Man_Rifle_Walk_Aiming_"+d,{fade:0.2,timeScale:speed/SPEED.walkAim});
        else if(this.sprint) this.ch.play(this.sprintClip(),{fade:0.25,timeScale:speed/(SPEED.sprintClip||SPEED.sprint)}); /* the game's sprint clip per hold: Rifle_Sprint_F / Pistol_Sprint_F / Item_Sprint / City_Sprint */
        else ch.play((aiming?"Man_Rifle_Jog_Aiming_":"Man_Rifle_Jog_")+d,{fade:0.2,timeScale:speed/(d.length===1&&(d==="L"||d==="R")?SPEED.strafe:SPEED.jog)});
      }
    }
    if(this._spBase) this.spine.forEach((b,i)=>b.quaternion.copy(this._spBase[i])); // undo last frame's aim offset before the mixer writes
    /* first-person ADS: hold the upper body in the game's standing aim pose, so the gun and arms stay locked in view while you walk, strafe or jump */
    { const on=this.fpMode()&&Game.inMatch&&this.alive&&this.ads&&this.sel<0&&!this.unarmed&&!(this.ws.reloading>0)&&!(this.swAct&&this.swAct.getEffectiveWeight()>0.05);
      const nm=this.idleGripKey(); if(this._lockClip!==nm){ if(this.lockAct) this.lockAct.stop(); this.lockAct=null; this._lockClip=nm; }
      if(!this.lockAct){ const c=this.lockClip(nm); if(c){ this.lockAct=ch.mixer.clipAction(c); this.lockAct.setLoop(THREE.LoopRepeat,Infinity); this.lockAct.play(); this.lockAct.setEffectiveWeight(0); this._lockW=0; } }
      if(this.lockAct){ this._lockW=(this._lockW||0)+((on?1:0)-(this._lockW||0))*Math.min(1,dt*14); this.lockAct.enabled=true; this.lockAct.setEffectiveWeight(this._lockW*40); } }
    ch.mixer.update(dt);
    /* Rob Run's own wrist/finger grip pose for the item in hand (from the item's WristsPose) */
    { const c=this.sel>=0&&Inventory.pouch[this.sel]; const key=c?({afak_1:"AidKit",injector_1:"Injector_Hp",injector_2:"Injector_Hp",painkiller_1:"Pills",painkiller_2:"Pills",armor_plate_1:"ArmorPlate",frag_grenade_1:"Grenade_Frag",flash_grenade_1:"Grenade_Flash",smoke_grenade_1:"Grenade_Smoke",gas_grenade_1:"Grenade_Gas"}[c.id]||null):null;
      const P=key&&typeof ITEMPOSES!=="undefined"&&ITEMPOSES[key];
      if(P&&!this._posed){ const b=ch.bone("Weapone1_jnt"); this._wb=[b.position.clone(),b.quaternion.clone()]; }
      if(P) for(const n in P){ const b=ch.bone(n); if(!b) continue; if(P[n].q) b.quaternion.set(...P[n].q); if(P[n].t) b.position.set(...P[n].t); }
      else if(this._posed&&this._wb){ const b=ch.bone("Weapone1_jnt"); b.position.copy(this._wb[0]); b.quaternion.copy(this._wb[1]); }
      this._posed=!!P; }
    this._spBase=this.spine.map(b=>b.quaternion.clone());
    ch.root.updateMatrixWorld(true);
    if(!this.sprint && this.alive){ const ax=V3(-1,0,0).applyQuaternion(ch.root.quaternion); const p=this.pitch; const w=[0.2,0.35,0.45];
      if(ws.reloading<=0||speed>0.3) this.spine.forEach((b,i)=>rotateBoneWorld(b,ax,p*w[i])); ch.root.updateMatrixWorld(true); }
    this.hand.getWorldPosition(this.gunHolder.position); this.hand.getWorldQuaternion(this.gunHolder.quaternion); this.gunHolder.quaternion.multiply(this.gunCorr); this.gunHolder.translateY(-0.035);
    /* where the clip puts the left hand relative to the gun this frame (so a re-aimed gun keeps its grip) */
    { const L=this._lh||(this._lh=[ch.bone("L_arm_1_jnt"),ch.bone("L_arm_2_jnt"),ch.bone("L_arm_3_jnt")]); this.gunHolder.updateMatrixWorld(true); this._lhRel=(this._lhRel||new THREE.Matrix4()).copy(this.gunHolder.matrixWorld).invert().multiply(L[2].matrixWorld);
      /* the game pins the support hand to the gun; we learn that grip from the standing aim pose and hold it there while moving */
      const gk=this.idleGripKey(); const cn=ch.clipName||""; this._grip=this._grip||{}; if(gk&&!this._grip[gk]) this._grip[gk]=this.gripFromPose(gk);
      const want=(gk&&this._grip[gk]&&this.sel<0&&!this.unarmed&&!(ws.reloading>0)&&!/Swap|Reload|Knock/.test(cn)&&(this.ads||!/Fall|Landing|Jump/.test(cn))&&!(this.swAct&&this.swAct.getEffectiveWeight()>0.05))?1:0;
      this._gripW=(this._gripW||0)+(want-(this._gripW||0))*Math.min(1,dt*12); }
    /* the selected pouch item is held in your hand: the game's own model (AFAK, injector, pills, armor plate) */
    { const c=this.sel>=0&&Inventory.pouch[this.sel]; const key=c?({afak_1:"AidKit",injector_1:"Injector_Hp",injector_2:"Injector_Hp",painkiller_1:"Pills",painkiller_2:"Pills",armor_plate_1:"ArmorPlate",frag_grenade_1:"Grenade_Frag",flash_grenade_1:"Grenade_Flash",smoke_grenade_1:"Grenade_Smoke",gas_grenade_1:"Grenade_Gas"}[c.id]||null):null;
      this._im=this._im||{}; for(const k in this._im) this._im[k].visible=false;
      if(key&&typeof ITEMMODELS!=="undefined"&&ITEMMODELS[key]&&this.alive){ if(!this._im[key]){ const m=buildModel(ITEMMODELS[key]); this._im[key]=m.group; if(/^Grenade_/.test(key)){ const w=new THREE.Group(); w.add(m.group); m.group.position.set(0,-0.055,0); w.position.set(-0.03,-0.01,0.035); this._im[key]=w; } this.hand.add(this._im[key]); } this._im[key].visible=!(this.gState&&this.gRel); } }
    // first-person aim: camera goes to the cheek weld behind the real sight, with Rob Run's own arms and gun in view
    const fpT=(this.fpMode()&&Game.inMatch&&this.alive)?this.fpBlend():0;
    /* the game's camera near-clip: 0.1 normally, 0.01 when aimed (we use 0.02 to keep far-off depth stable) */
    { const nr=fpT>0.5?0.02:0.1; if(camera.near!==nr){ camera.near=nr; camera.updateProjectionMatrix(); } }
    const neck=this.neck||(this.neck=ch.bone("M_neck_jnt")); neck.scale.setScalar(fpT>0.3?0.001:1);
    if(fpT>0){
      const n=this.aimNDC(), th=Math.tan(camera.fov*DEG/2);
      const ay=this.yaw-Math.atan(n.x*th*camera.aspect), ap=this.pitch+Math.atan(n.y*th);
      const want=new THREE.Quaternion().setFromEuler(new THREE.Euler(ap,ay,0,"YXZ")).multiply(new THREE.Quaternion().setFromAxisAngle(V3(0,1,0),Math.PI));
      /* turn the upper body (not just the gun) onto the aim line, so both arms stay on the gun while you walk and aim */
      { const sp=this._sp3||(this._sp3=ch.bone("M_spine_3_jnt")); const d=want.clone().multiply(this.gunHolder.quaternion.clone().invert()); this._dAng=2*Math.acos(Math.min(1,Math.abs(d.w))); const id=new THREE.Quaternion(); id.slerp(d,fpT);
        const bw=sp.getWorldQuaternion(new THREE.Quaternion()), pw=sp.parent.getWorldQuaternion(new THREE.Quaternion());
        sp.quaternion.copy(pw.invert().multiply(id.multiply(bw))); ch.root.updateMatrixWorld(true);
        this.hand.getWorldPosition(this.gunHolder.position); this.hand.getWorldQuaternion(this.gunHolder.quaternion); this.gunHolder.quaternion.multiply(this.gunCorr); this.gunHolder.translateY(-0.035);
        this._lhRel=(this._lhRel||new THREE.Matrix4()); this.gunHolder.updateMatrixWorld(true); if(this._lh) this._lhRel.copy(this.gunHolder.matrixWorld).invert().multiply(this._lh[2].matrixWorld); }
      this.gunHolder.quaternion.slerp(want, fpT); this.gunHolder.updateMatrixWorld(true);

      const sw=this.gunTP.group.localToWorld(this.sight.pt.clone()), dir=V3(-Math.sin(ay)*Math.cos(ap),Math.sin(ap),-Math.cos(ay)*Math.cos(ap));
      this._fpEye=sw.addScaledVector(dir,-(this.sight.optic?0.16:0.2)); if(!this.sight.optic){ const up=V3(0,1,0).applyQuaternion(this.gunHolder.quaternion); this._fpEye.addScaledVector(up,0.011); } /* irons sit just under the centre, like Rob Run */
      camera.position.lerp(this._fpEye,fpT); camera.updateMatrixWorld();
    } else this._fpEye=null;
    if(this.sel<0&&!this.unarmed&&this._lhRel){ this.gunHolder.updateMatrixWorld(true); const gk=this.idleGripKey(), g=this._grip&&this._grip[gk]; let R=this._lhRel;
      if(g&&this._gripW>0.001){ const p0=new THREE.Vector3(),q0=new THREE.Quaternion(),s0=new THREE.Vector3(),p1=new THREE.Vector3(),q1=new THREE.Quaternion(); R.decompose(p0,q0,s0); g.decompose(p1,q1,s0); p0.lerp(p1,this._gripW); q0.slerp(q1,this._gripW); R=new THREE.Matrix4().compose(p0,q0,new THREE.Vector3(1,1,1)); }
      if(fpT>0||this._gripW>0.001) this.leftHandIK(new THREE.Matrix4().multiplyMatrices(this.gunHolder.matrixWorld,R));
      /* Rob Run's per-gun aiming finger pose for the support hand (AimingLeftWristsPose) */
      const AF=typeof AIMFINGERS!=="undefined"&&this.F&&AIMFINGERS[this.F.gun]; if(AF&&this.ads&&!(ws.reloading>0)){ for(const bn in AF){ const b=ch.bone(bn); if(b) b.quaternion.set(...AF[bn]); } ch.bone("L_arm_3_jnt").updateMatrixWorld(true); } }
    ch.root.visible=true; this.gunHolder.visible=this.sel<0&&!this.unarmed;
    // real reload: the magazine rides Rob Run's Magazine1_jnt (out with the hand, new one back in)
    const mg=this.gunTP.mag; if(mg){ if(this.ws.reloading>0){ this.gunHolder.updateMatrixWorld(true); if(!this._magRef) this._magRef=new THREE.Matrix4().copy(this.hand.matrixWorld).invert().multiply(this.magBone.matrixWorld).invert(); const C=new THREE.Matrix4().copy(this.hand.matrixWorld).invert().multiply(this.gunHolder.matrixWorld);
        const want=new THREE.Matrix4().copy(this.magBone.matrixWorld).multiply(this._magRef).multiply(C); const local=new THREE.Matrix4().copy(this.gunTP.group.matrixWorld).invert().multiply(want); local.decompose(mg.position,mg.quaternion,mg.scale); }
      else { this._magRef=null; mg.position.set(0,0,0); mg.quaternion.identity(); mg.scale.set(1,1,1); } }
  },
};
function rotateBoneWorld(bone, axisW, ang){ const q=bone.parent.getWorldQuaternion(new THREE.Quaternion()); const local=axisW.clone().applyQuaternion(q.invert()); bone.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(local,ang)); }
function gunSight(model){
  const box=new THREE.Box3(), tmp=new THREE.Box3(); let found=false;
  for(const p of model.parts) if(p.glass && /glass/i.test(p.name) && !/underwater/i.test(p.name)){ tmp.copy(p.geo.boundingBox); found?box.union(tmp):box.copy(tmp); found=true; }
  if(found) return {pt:box.getCenter(V3()), optic:true};
  for(const p of model.parts) if(/ironsight/i.test(p.name)){ tmp.copy(p.geo.boundingBox); const c=tmp.getCenter(V3()); c.y=tmp.max.y-0.006; return {pt:c, optic:false}; }
  const all=modelBox(model); return {pt:V3(0,all.max.y-0.012,all.min.z+0.1), optic:false};
}
function gunMuzzle(model){ const all=modelBox(model); return V3(0,(all.max.y+all.min.y)*0.5+0.03,all.max.z); }
