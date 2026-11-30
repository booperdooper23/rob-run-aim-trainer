"use strict";
/* ============ items: Rob Run equipment (armor, bags, pouches), consumables, grenades, inventory model ============ */
// Names/icons are Rob Run's. Armor values, bag sizes and prices live on Rob Run's servers, so these numbers are trainer estimates.
const ITEMS = {
  // body armor (armor points)
  vest1_m1:{name:"Light Body Armor",   type:"vest", plates:1, armor:35,  price:300},
  vest2_m1:{name:"Medium Body Armor",  type:"vest", plates:2, armor:70,  price:650},
  vest3_m1:{name:"Assault Body Armor", type:"vest", plates:3, armor:105, price:1100},
  vest4_m1:{name:"Heavy Body Armor",   type:"vest", plates:4, armor:140, price:1600},
  // bags (open rows of the 6-wide bag grid; no bag = base space) and pouches (quick-slot pockets 3–6)
  backpack_2:{name:"Small Bag", type:"bag", rows:5, price:400}, backpack_3:{name:"Medium Bag", type:"bag", rows:7, price:800}, backpack_4:{name:"Large Bag", type:"bag", rows:9, price:1300},
  belt_1:{name:"Versatile Pouch (1 pocket)", type:"belt", pockets:1, price:200}, belt_2:{name:"Versatile Pouch (2 pockets)", type:"belt", pockets:2, price:400},
  belt_3:{name:"Versatile Pouch (3 pockets)", type:"belt", pockets:3, price:600}, belt_4:{name:"Versatile Pouch (4 pockets)", type:"belt", pockets:4, price:800},
  // consumables
  armor_plate_1:{name:"Steel Plate", type:"plate", stack:5, use:2.2, armor:35, price:150, desc:"Restores the integrity of body armor."},
  painkiller_1:{name:"Painkillers", type:"heal", stack:5, use:1.5, heal:25, price:90, desc:"A strong medication with an immediate effect."},
  painkiller_2:{name:"Strong Painkillers", type:"heal", stack:5, use:1.5, heal:40, price:160, desc:"A stronger dose for faster relief."},
  injector_1:{name:"Injector", type:"heal", stack:3, use:1.0, heal:45, price:300, desc:"A combination drug for quick health recovery."},
  injector_2:{name:"Advanced Injector", type:"heal", stack:3, use:0.8, heal:70, price:550, desc:"A combination drug for quick health recovery."},
  afak_1:{name:"AFAK", type:"heal", stack:3, use:3.0, heal:60, price:200, desc:"A personal tactical first aid kit."},
  frag_grenade_1:{name:"Frag Grenade", type:"grenade", g:"frag", stack:3, price:250},
  flash_grenade_1:{name:"Flash Grenade", type:"grenade", g:"flash", stack:3, price:150},
  smoke_grenade_1:{name:"Smoke Grenade", type:"grenade", g:"smoke", stack:3, price:150},
  gas_grenade_1:{name:"Gas Grenade", type:"grenade", g:"gas", stack:3, price:250},
  rifle_ammo_1:{name:"Assault Rifle Ammo", type:"ammo", ammo:["Assault Rifle","Marksman","LMG"], stack:360, add:60, price:100, desc:"Medium-caliber ammo."},
  mp_ammo_1:{name:"SMG Ammo", type:"ammo", ammo:["SMG"], stack:360, add:60, price:80, desc:"High-velocity ammo."},
  pistol_ammo_1:{name:"Pistol Ammo", type:"ammo", ammo:["Pistol"], stack:60, add:30, price:50, desc:"Small-caliber ammo."},
};
for (const [id,it] of Object.entries(ITEMS)) it.id=id;
const CREATIVE_CATS = [["weapons","WEAPONS"],["vest","ARMOR"],["bag","BAGS"],["belt","POUCHES"],["plate","PLATES"],["heal","HEALS"],["grenade","GRENADES"],["ammo","AMMO"]];

/* ---------- the player's Rob Run style inventory ---------- */
const Inventory = {
  vest:null, bag:null, belt:"belt_1", cells:new Array(54).fill(null), pouch:[null,null,null,null], useT:0, useItem:null,
  bagRows(){ return this.bag?ITEMS[this.bag].rows:3; } /* no bag = 3 rows of base space */, pockets(){ return this.belt?ITEMS[this.belt].pockets:0; },
  reset(maxed){
    this.cells=new Array(54).fill(null); this.pouch=[null,null,null,null]; this.useT=0; this.useItem=null;
    if(maxed){ this.vest="vest4_m1"; this.bag="backpack_4"; this.belt="belt_4";
      this.pouch=[{id:"frag_grenade_1",n:3},{id:"smoke_grenade_1",n:3},{id:"afak_1",n:3},{id:"armor_plate_1",n:5}];
      this.add("flash_grenade_1",3); this.add("gas_grenade_1",3); this.add("armor_plate_1",5); this.add("afak_1",3); }
    else { this.vest=null; this.bag=null; this.belt="belt_1"; }
    this.applyVest(true);
  },
  applyVest(fill){ Player.maxArmor=this.vest?ITEMS[this.vest].armor:0; if(fill) Player.armor=Player.maxArmor; else Player.armor=Math.min(Player.armor,Player.maxArmor); },
  // add n of an item: top up existing stacks first, then free bag cells (pouch first for quick items)
  /* items take several cells like in Rob Run: anchors live at their top-left cell */
  sizeOf(c){ if(c&&c.fam){ const F=FAMILIES.find(f=>f.f===c.fam), cls=F&&F.cls; return cls==="Pistol"?[2,1]:cls==="SMG"?[3,2]:cls==="Shotgun"?[4,1]:[4,2]; } /* pistols 2x1, SMGs 3x2, rifles/LMG/DMR 4x2, shotguns 4x1 */
    const k=c&&c.id; return (typeof ITEMSIZE!=="undefined"&&ITEMSIZE[k])||[1,1]; },
  rectFree(i,w,h,ignore){ const C=6, R=this.bagRows(), col=i%C, row=Math.floor(i/C); if(col+w>C||row+h>R) return false;
    for(let j=0;j<this.cells.length;j++){ const c=this.cells[j]; if(!c||j===ignore) continue; const [cw,ch]=this.sizeOf(c), cc=j%C, cr=Math.floor(j/C); if(cc<col+w&&cc+cw>col&&cr<row+h&&cr+ch>row) return false; } return true; },
  freeSpot(w,h){ for(let i=0;i<this.bagRows()*6;i++) if(this.rectFree(i,w,h,-1)) return i; return -1; },
  place(item,at){ const [w,h]=this.sizeOf(item); const i=at!=null&&at>=0?at:this.freeSpot(w,h); if(i<0||!this.rectFree(i,w,h,-1)) return false; this.cells[i]=item; return true; },
  owner(i){ const C=6, col=i%C, row=Math.floor(i/C); for(let j=0;j<this.cells.length;j++){ const c=this.cells[j]; if(!c) continue; const [w,h]=this.sizeOf(c), cc=j%C, cr=Math.floor(j/C); if(col>=cc&&col<cc+w&&row>=cr&&row<cr+h) return j; } return -1; },
  add(id,n=1){ const it=ITEMS[id]; let left=n; const st=it.stack||1;
    const fill=(arr,lim,bag)=>{ for(let i=0;i<lim&&left>0;i++){ const c=arr[i]; if(c&&c.id===id&&c.n<st){ const k=Math.min(st-c.n,left); c.n+=k; left-=k; } }
      if(bag){ while(left>0){ const k=Math.min(st,left); if(!this.place({id,n:k})) break; left-=k; } } else for(let i=0;i<lim&&left>0;i++){ if(!arr[i]){ const k=Math.min(st,left); arr[i]={id,n:k}; left-=k; } } };
    if(["grenade","heal","plate"].includes(it.type)) fill(this.pouch,this.pockets(),false);
    fill(this.cells,this.bagRows()*6,true); return n-left; },
  count(pred){ let n=0; for(const c of [...this.cells,...this.pouch]) if(c&&c.id&&ITEMS[c.id]&&pred(ITEMS[c.id])) n+=c.n; return n; },
  /* ammo lives in the bag as stacks (AR/SMG up to 360, pistol 60); reloads draw from those stacks */
  ammoIdFor(cls){ return cls==="Pistol"?"pistol_ammo_1":cls==="SMG"?"mp_ammo_1":"rifle_ammo_1"; },
  ammoCount(id){ let n=0; for(const c of [...this.cells,...this.pouch]) if(c&&c.id===id) n+=c.n; return n; },
  takeAmmo(id,n){ let got=0; const arrs=[this.cells,this.pouch]; for(const arr of arrs) for(let i=arr.length-1;i>=0&&got<n;i--){ const c=arr[i]; if(!c||c.id!==id) continue; const k=Math.min(c.n,n-got); c.n-=k; got+=k; if(c.n<=0) arr[i]=null; } return got; },
  giveAmmo(cls,n){ const id=this.ammoIdFor(cls); const got=this.add(id,n); if(got<n) HUD.toast("Bag full — some ammo left behind"); return got; },
  // equip gear (old piece goes back to the bag)
  equip(id){ const it=ITEMS[id]; if(it.type==="vest"){ const old=this.vest; this.vest=id; this.applyVest(true); if(old&&old!==id) this.add(old,1); }
    else if(it.type==="bag"){ this.bag=id; } else if(it.type==="belt"){ this.belt=id; for(let i=this.pockets();i<4;i++) if(this.pouch[i]){ this.add(this.pouch[i].id,this.pouch[i].n); this.pouch[i]=null; } } },
  // quick slot 3–6 → pouch pocket 0–3
  useQuick(k){ if(k>=this.pockets()){ HUD.toast("No pocket — equip a bigger pouch"); return; } const c=this.pouch[k]; if(!c) return; this.use(c, ()=>{ c.n--; if(c.n<=0) this.pouch[k]=null; }); },
  use(c, consume){ const it=ITEMS[c.id]; if(this.useT>0) return;
    if(it.type==="grenade"){ Grenades.throw(it.g); consume(); return; }
    if(it.type==="plate"){ if(!this.vest){ HUD.toast("No body armor equipped"); return; } if(Player.armor>=Player.maxArmor){ HUD.toast("Armor is full"); return; } }
    if(it.type==="heal" && Player.hp>=100){ HUD.toast("Health is full"); return; }
    if(it.type==="ammo"){ return; } /* ammo is used by reloading, not by hand */
    this.useT=it.use; this.useDur=it.use; this.useItem=it; this._consume=consume; if(!Audio_.playReal(it.type==='plate'?'plate':it.type==='heal'?'heal':'use',0.7)) Audio_.reload(0);
    /* the game's own use animations, on the upper body so you can keep moving */
    { const cl={heal:(it.id||"").startsWith("injector")?"Man_Use Syringe":(it.id||"").startsWith("painkiller")?"Man_Pills_Using":"Man_MedKit_Using ",plate:"Man_Use Armor"}[it.type]; const c=cl&&Player.upperClip(cl);
      if(c){ if(Player.useAct) Player.useAct.stop(); const A=Player.ch.mixer.clipAction(c); A.reset(); A.setLoop(THREE.LoopOnce,1); A.clampWhenFinished=true; A.timeScale=c.duration/it.use; A.setEffectiveWeight(12); A.fadeIn(0.12); A.play(); Player.useAct=A; } } },
  update(dt){ if(this.useT<=0&&Player.useAct&&Player.useAct.getEffectiveWeight()>0){ Player.useAct.fadeOut(0.15); Player.useAct=null; }
    if(this.useT>0){ if(!Player.alive||Player.sprint&&this.useItem.type!=="heal"){ this.useT=0; return; } this.useT-=dt;
      if(this.useT<=0){ const it=this.useItem; if(it.type==="plate") Player.armor=Math.min(Player.maxArmor,Player.armor+it.armor); if(it.type==="heal") Player.hp=Math.min(100,Player.hp+it.heal); this._consume&&this._consume(); Audio_.reload(1); } } },
};

/* ---------- grenades: frag / flash / smoke / gas ---------- */
const Grenades = { list:[], smokes:[], gas:[],
  throw(kind){ Audio_.playReal('pin',0.6); const dir=V3(); camera.getWorldDirection(dir); const p=Player.pos.clone().add(V3(0,1.6,0)).addScaledVector(dir,0.6);
    /* the game's own grenade model leaves your hand at the release point of the throw */
    const key="Grenade_"+kind[0].toUpperCase()+kind.slice(1); let m;
    if(typeof ITEMMODELS!=="undefined"&&ITEMMODELS[key]){ m=new THREE.Group(); const g=buildModel(ITEMMODELS[key]).group; g.position.y=-0.06; m.add(g); }
    else m=new THREE.Mesh(new THREE.SphereGeometry(0.06,10,8), new THREE.MeshStandardMaterial({color:0x3e4a33,roughness:.6}));
    if(Player.hand){ Player.hand.getWorldPosition(m.position); } else m.position.copy(p);
    scene.add(m); this.list.push({m, spin:V3(Math.random()*8+6,Math.random()*4,Math.random()*4), v:dir.multiplyScalar(17).add(V3(0,3.2,0)).add(Player.vel.clone().multiplyScalar(0.5)), kind, t:kind==="frag"?2.6:kind==="flash"?1.6:1.4}); },
  update(dt){
    for(let i=this.list.length-1;i>=0;i--){ const g=this.list[i]; g.v.y-=14*dt; const np=g.m.position.clone().addScaledVector(g.v,dt);
      const d=np.clone().sub(g.m.position); const L=d.length(); if(L>0){ World._ray.set(g.m.position,d.clone().normalize()); World._ray.far=L+0.05; World._ray.firstHitOnly=true; const h=World._ray.intersectObject(World.collider,false)[0];
        if(h){ const n=h.face?h.face.normal.clone().transformDirection(h.object.matrixWorld):V3(0,1,0); g.v.reflect(n).multiplyScalar(0.38); np.copy(h.point).addScaledVector(n,0.05); } }
      const gy=World.groundAt(np.x,np.z)+0.06; if(np.y<gy){ np.y=gy; g.v.y=Math.abs(g.v.y)*0.3; g.v.x*=0.6; g.v.z*=0.6; }
      g.m.position.copy(np); if(g.spin){ const sp=g.v.length()>1?1:0.2; g.m.rotation.x+=g.spin.x*dt*sp; g.m.rotation.y+=g.spin.y*dt*sp; g.m.rotation.z+=g.spin.z*dt*sp; } g.t-=dt; if(g.t<=0){ scene.remove(g.m); this.list.splice(i,1); this.boom(g.kind, np); } }
    for(let i=this.smokes.length-1;i>=0;i--){ const s=this.smokes[i]; s.t-=dt; for(const p of s.parts){ p.position.y+=dt*0.15; p.material.opacity=Math.min(0.85,s.t/2)*0.85; } if(s.t<=0){ s.parts.forEach(p=>scene.remove(p)); this.smokes.splice(i,1); } }
    for(let i=this.gas.length-1;i>=0;i--){ const z=this.gas[i]; z.t-=dt; z.tick-=dt; for(const p of z.parts) p.material.opacity=Math.min(0.5,z.t/2)*0.5;
      if(z.tick<=0){ z.tick=0.5; for(const t of Grenades.targets()) if(t.pos.distanceTo(z.p)<z.r) t.damage(6,"body",t.pos.clone().add(V3(0,1,0)),V3(0,1,0),"gas");
        if(Player.pos.distanceTo(z.p)<z.r && Mode.id==="survival") Player.hurt(5, z.p); }
      if(z.t<=0){ z.parts.forEach(p=>scene.remove(p)); this.gas.splice(i,1); } } },
  targets(){ const out=[]; for(const a of Mode.actors) if(a.alive) out.push({pos:a.pos, damage:(...x)=>a.damage(...x), t:a}); for(const c of Mode.cops) if(c.alive) out.push({pos:c.pos, damage:(...x)=>c.damage(...x), t:c});
    for(const car of Mode.cars) for(const p of car.people) if(p.alive) out.push({pos:p.root.getWorldPosition(V3()), damage:(...x)=>p.damage(...x), t:p}); return out; },
  cloud(p, color, n, r, life){ const parts=[]; for(let k=0;k<n;k++){ const s=new THREE.Sprite(new THREE.SpriteMaterial({map:FX.dustMat.map,color,transparent:true,depthWrite:false,opacity:0.85})); const a=Math.random()*6.28, rr=Math.random()*r;
      s.position.set(p.x+Math.cos(a)*rr, p.y+0.4+Math.random()*2.2, p.z+Math.sin(a)*rr); s.scale.setScalar(2.6+Math.random()*2.2); scene.add(s); parts.push(s); } return parts; },
  boom(kind, p){
    if(kind==="frag"){ FX.explosion&&FX.explosion(p); if(!Audio_.at('frag_boom',p,1.2,250)) Audio_.shot("LMG",Player.pos.distanceTo(p)*0.6,false);
      for(const t of this.targets()){ const d=t.pos.distanceTo(p); if(d<7 && World.los(p.clone().add(V3(0,0.4,0)), t.pos.clone().add(V3(0,1,0)))){ const dmg=Math.round(d<2.5?150:150*(1-(d-2.5)/4.5)); const res=t.damage(dmg,"body",t.pos.clone().add(V3(0,1,0)),t.pos.clone().sub(p).normalize(),"player"); if(res){ Stats.hit(Player.W,"body",res); HUD.hit("body",res,t.pos.clone().add(V3(0,1.2,0)),dmg); } } }
      const pd=Player.pos.distanceTo(p); if(pd<7 && Mode.id==="survival") Player.hurt(Math.round(pd<2.5?120:120*(1-(pd-2.5)/4.5)), p); }
    else if(kind==="flash"){ for(const c of Mode.cops) if(c.alive && c.pos.distanceTo(p)<14 && World.los(p,c.pos.clone().add(V3(0,1.5,0)))) c.stunT=4;
      const v=p.clone().project(camera); const facing=v.z<1&&Math.abs(v.x)<1.2&&Math.abs(v.y)<1.2; if(Player.pos.distanceTo(p)<18 && facing) HUD.flash(2.2); if(!Audio_.at("flash_boom",p,1.1,200)) Audio_.shot("Pistol",Player.pos.distanceTo(p),false); }
    else if(kind==="smoke"){ Audio_.at("smoke_boom",p,0.8,90); this.smokes.push({p:p.clone(), r:5, t:14, parts:this.cloud(p,0xd8d8d0,26,4.2,14)}); }
    else if(kind==="gas"){ Audio_.at("smoke_boom",p,0.8,90); this.gas.push({p:p.clone(), r:5, t:10, tick:0, parts:this.cloud(p,0xb7c25a,16,4,10)}); }
  },
  // smoke blocks line of sight
  blocks(a,b){ for(const s of this.smokes){ const ab=b.clone().sub(a), L=ab.length(); ab.divideScalar(L); const t=clamp(s.p.clone().sub(a).dot(ab),0,L); const q=a.clone().addScaledVector(ab,t); if(q.distanceTo(s.p.clone().add(V3(0,1.2,0)))<s.r) return true; } return false; },
  clear(){ for(const g of this.list) scene.remove(g.m); for(const s of [...this.smokes,...this.gas]) s.parts.forEach(p=>scene.remove(p)); this.list=[]; this.smokes=[]; this.gas=[]; },
};

// rarity (Rob Run scale: green → purple → legendary → red)
// weapon rarity is per gun (Mk1-3 only add attachments); LMG is the one red (exotic) item. Edit WEAPON_RARITY to match the game.
const WEAPON_RARITY={lmg:"red",cb_45:"uncommon",dp_9:"uncommon",kl_545:"uncommon",mc_10:"uncommon",lbr_44:"epic",pdw_90:"epic",jp_7:"epic",star_h:"epic",rc_556:"epic"};
function rarityOf(e){ if(e.fam) return WEAPON_RARITY[e.fam]||"legendary";
  const id=e.id||""; let m;
  const T={frag_grenade_1:"legendary",gas_grenade_1:"legendary",flash_grenade_1:"epic",smoke_grenade_1:"epic",injector_1:"epic",injector_2:"legendary",painkiller_1:"uncommon",painkiller_2:"epic",afak_1:"uncommon",armor_plate_1:"uncommon"};
  if(T[id]) return T[id];
  if((m=id.match(/^vest(\d)/))) return ["common","uncommon","epic","legendary"][+m[1]-1];
  if((m=id.match(/^backpack_(\d)/))) return ["common","uncommon","epic","legendary"][+m[1]-1];
  if((m=id.match(/^belt_(\d)/))) return ["common","uncommon","epic","legendary"][+m[1]-1];
  return "common"; }
