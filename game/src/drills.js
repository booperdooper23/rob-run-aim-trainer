"use strict";
/* ============ Drills: standard aim-training routines with your real gun, sens and recoil ============ */
const DRILLS={
  gridshot:{name:"Gridshot", desc:"Three targets on a wall. Shoot one, another appears. Speed and accuracy.", r:0.32},
  micro:{name:"Microflicks", desc:"One small target spawns close to the last. Tiny, precise adjustments.", r:0.13},
  tracking:{name:"Tracking", desc:"Keep your crosshair on a target that glides around. Score per hit.", r:0.3},
  strafe:{name:"Strafe tracking", desc:"A player-sized target ADADs like a real player at 15–30 m.", r:0.28},
};
const DrillCfg=Store.load("drillcfg",{drill:"gridshot", duration:60});
const Drill={ targets:[], mat:null,
  wall(){ const c=RANGE.spawn.clone().addScaledVector(RANGE.fwd,14); return c; },
  mk(r){ if(!this.mat) this.mat=new THREE.MeshStandardMaterial({color:0xc6f135,emissive:0x3a4a08,roughness:.5});
    const m=new THREE.Mesh(new THREE.SphereGeometry(r,24,16),this.mat); scene.add(m);
    const t={alive:true, mesh:m, hp:1, firstHit:0, damage:(dmg,part)=>this.onHit(t,dmg)}; m.userData.target=t; m.userData.part="body"; Combat.hitboxes.push(m); this.targets.push(t); return t; },
  clear(){ if(this._g) this.hum(false); if(this._saved){ S.slots=this._saved.slots; S.activeSlot=this._saved.active||0; const sl=S.slots[S.activeSlot]||S.slots[0]; this._saved=null; if(sl&&sl.fam) Player.equip(sl.fam,sl.mk); saveSettings(); } for(const t of this.targets){ scene.remove(t.mesh); const i=Combat.hitboxes.indexOf(t.mesh); if(i>=0) Combat.hitboxes.splice(i,1); } this.targets=[]; },
  // positions on an imaginary wall in front of the player
  at(u,v,d=14){ return RANGE.spawn.clone().addScaledVector(RANGE.fwd,d).addScaledVector(RANGE.side,u).setY(World.groundAt(RANGE.spawn.x,RANGE.spawn.z)+1.6+v); },
  place(t){ const k=DrillCfg.drill;
    if(k==="gridshot"){ let p; for(let n=0;n<20;n++){ p=this.at(rand(-4,4),rand(-0.6,2.6)); if(this.targets.every(o=>o===t||o.mesh.position.distanceTo(p)>1.2)) break; } t.mesh.position.copy(p); }
    else if(k==="micro"){ const last=this._last||this.at(0,0.8); let p=last.clone().addScaledVector(RANGE.side,rand(-0.9,0.9)); p.y+=rand(-0.6,0.6); const c=this.at(0,0.8); if(p.distanceTo(c)>3) p=c.clone().addScaledVector(RANGE.side,rand(-1,1)); t.mesh.position.copy(p); this._last=p.clone(); }
    t.spawnT=Game.time; },
  onHit(t,dmg){ const k=DrillCfg.drill, s=Stats.session;
    if(k==="tracking"||k==="strafe"){ s.score+=10; Audio_.tick&&Audio_.tick("hit"); return {dmg, kill:false}; }
    s.score+=Math.max(40,Math.round(150-(Game.time-t.spawnT)*80)); this.reacts.push(Game.time-t.spawnT); this.place(t); Audio_.tick&&Audio_.tick("kill"); return {dmg, kill:true, ttk:Game.time-t.spawnT}; },
  start(){
    Mode.clear(); Drill._saved={slots:JSON.parse(JSON.stringify(S.slots)),active:S.activeSlot}; Mode.id="drills"; Mode.setAmmo("inf"); Mode.allowSwap=true; Stats.reset(); this.clear(); this.reacts=[]; this._last=null;
    const sp=RANGE.spawn.clone(); sp.y=World.groundAt(sp.x,sp.z); Player.spawn(sp, RANGE.yaw); Inventory.reset(false); Inventory.pouch=[null,null,null,null]; Player.godMode=true;
    const k=DrillCfg.drill, D=DRILLS[k];
    if(k==="gridshot") for(let i=0;i<3;i++) this.place(this.mk(D.r));
    else if(k==="micro") this.place(this.mk(D.r));
    else { const t=this.mk(D.r); t.ph=rand(0,9); if(k==="strafe"){ t.mesh.scale.set(1.3,3.2,1.3); t.d=rand(15,30); t.x=0; t.dir=1; t.flip=0; } }
    const track=(k==="tracking"||k==="strafe"); Mode.noFire=track; this.onT=0; this.total=0; this._tk=0;
    // flick drills use only your pistol (slot 2)
    Mode.pistolOnly=true; const pis=(S.slots[1]&&S.slots[1].fam)?S.slots[1]:{fam:"dp_9",mk:1}; S.slots=[null,pis]; S.activeSlot=1; Player.equip(pis.fam,pis.mk); Player.sel=-1; Player.gunHolder.visible=true;
    this.onMat=new THREE.MeshStandardMaterial({color:0xff5a3c,emissive:0x802010,roughness:.5});
    Mode.timer=DrillCfg.duration; Mode.running=true;
    Mode.update=(dt)=>{ const T=Game.time;
      for(const t of this.targets){ if(k==="tracking"){ t.ph+=dt; const u=Math.sin(t.ph*0.9)*3.2+Math.sin(t.ph*2.3)*0.8, v=1+Math.sin(t.ph*1.3)*0.9+Math.cos(t.ph*0.7)*0.4; t.mesh.position.copy(this.at(u,v,11)); }
        if(k==="strafe"){ t.flip-=dt; if(t.flip<=0){ t.dir=-t.dir; t.flip=rand(0.18,0.85)*(Math.random()<0.15?2:1); } t.x=clamp(t.x+t.dir*SPEED.strafe*dt,-5,5); if(Math.abs(t.x)>=5) t.dir=-Math.sign(t.x); t.mesh.position.copy(this.at(t.x,-0.6,t.d)); } }
      if(track&&Mode.running&&Input.locked){ const t=this.targets[0], o=camera.getWorldPosition(V3()), d=camera.getWorldDirection(V3()), h=Combat.cast(o,d,200); const on=!!(h&&h.target===t);
        t.mesh.material=on?this.onMat:this.mat; this.total+=dt; if(on){ this.onT+=dt; Stats.session.score=Math.round(this.onT*100); this._tk-=dt; if(this._tk<=0){ this.blip(); this._tk=0.09; } } this.hum(on); }
      if(Mode.running){ Mode.timer-=dt; if(Mode.timer<=0){ Mode.timer=0; Mode.running=false; this.finish(); } } };
    HUD.setMode(D.name.toUpperCase(), D.desc);
  },
  // tracking feedback: a warm hum while on target plus soft rising blips
  hum(on){ const a=Audio_.ctx(); if(!this._o){ this._o=a.createOscillator(); this._o2=a.createOscillator(); this._g=a.createGain(); const f=a.createBiquadFilter(); f.type="lowpass"; f.frequency.value=1400; this._o.type="triangle"; this._o2.type="sine"; this._o.frequency.value=330; this._o2.frequency.value=495; this._g.gain.value=0; this._o.connect(f); this._o2.connect(f); f.connect(this._g).connect(Audio_.master); this._o.start(); this._o2.start(); }
    const t=a.currentTime, streak=Math.min(1,(this._streak=on?(this._streak||0)+0.016:0)); this._o.frequency.setTargetAtTime(330+streak*110,t,0.08); this._o2.frequency.setTargetAtTime(495+streak*165,t,0.08); this._g.gain.setTargetAtTime(on?0.05:0,t,on?0.03:0.06); },
  blip(){ const a=Audio_.ctx(), t=a.currentTime, o=a.createOscillator(), g=a.createGain(); o.type="sine"; o.frequency.setValueAtTime(1300+Math.min(1,this._streak||0)*500,t); o.frequency.exponentialRampToValueAtTime(900,t+0.05); g.gain.setValueAtTime(0.07,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.06); o.connect(g).connect(Audio_.master); o.start(t); o.stop(t+0.07); },
  finish(){ this.hum(false); const s=Stats.session, acc=s.shots?s.hits/s.shots:0, k=DrillCfg.drill, key=`drill_${k}_${DrillCfg.duration}`;
    Profile.drills=Profile.drills||{}; const prev=Profile.drills[key]||0, pb=s.score>prev; if(pb) Profile.drills[key]=s.score; saveProfile();
    const rt=this.reacts.length?(this.reacts.reduce((a,b)=>a+b,0)/this.reacts.length*1000).toFixed(0)+" ms":"—";
    Menu.results({title:DRILLS[k].name.toUpperCase()+" COMPLETE", score:s.score, pb, prev, rows:(k==="tracking"||k==="strafe")?[["Time on target",this.onT.toFixed(1)+" s"],["On-target",(100*this.onT/Math.max(0.01,this.total)).toFixed(1)+"%"]]:[["Hits",s.hits],["Accuracy",(acc*100).toFixed(1)+"%"],["Avg time to kill",rt],...((k==="tracking"||k==="strafe")?[]:[["Weapon",`${Player.F.name} MK${S.loadout.mk}`]])], retry:()=>startMatch(()=>Drill.start())});
  },
};
