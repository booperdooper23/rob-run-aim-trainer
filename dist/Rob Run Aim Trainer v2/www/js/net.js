"use strict";
/* ============ play with friends: host a survival game, friends join with a code (WebRTC, PeerJS) ============
   The host runs the cops, cars and waves; everyone else sends their own player and the hits they land.
   Star layout: friends only talk to the host, and the host relays. */
const NET_ALPHA="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const r3=v=>[+v.x.toFixed(2),+v.y.toFixed(2),+v.z.toFixed(2)];
const angLerp=(a,b,t)=>{ let d=b-a; d=Math.atan2(Math.sin(d),Math.cos(d)); return a+d*t; };

function nameTag(text){ const c=document.createElement("canvas"); c.width=256; c.height=48; const g=c.getContext("2d");
  g.font="600 28px Oswald, Roboto, sans-serif"; g.textAlign="center"; g.textBaseline="middle"; g.lineWidth=5; g.strokeStyle="rgba(0,0,0,.75)"; g.strokeText(text,128,24); g.fillStyle="#c6f135"; g.fillText(text,128,24);
  const t=new THREE.CanvasTexture(c); const s=new THREE.Sprite(new THREE.SpriteMaterial({map:t,depthTest:false,transparent:true})); s.scale.set(1.3,0.24,1); s.renderOrder=5; return s; }

function gunFor(owner, fam, mk){ // a third-person gun in a character's hand (same as the cops)
  if(owner._gk===fam+mk) return; owner._gk=fam+mk; if(owner.gun) owner.gunHolder.remove(owner.gun.group);
  const F=FAMILIES.find(f=>f.f===fam); if(!F){ owner.gun=null; return; } const data=GUNS[`${F.gun}_m${mk}`]||GUNS[`${F.gun}_m1`]; owner.gun=buildModel(data); owner.gunHolder.add(owner.gun.group); owner.muzzle=gunMuzzle(owner.gun); owner.F=F; }
function syncHeld(o){ o.root.updateMatrixWorld(true); o.hand.getWorldPosition(o.gunHolder.position); o.hand.getWorldQuaternion(o.gunHolder.quaternion); o.gunHolder.quaternion.multiply(Player.gunCorr); o.gunHolder.translateY(-0.035); }
function aimSpine(o, pitch){ const ch=o.ch, sb=["M_spine_2_jnt","M_spine_3_jnt"].map(n=>ch.bone(n)); o.root.updateMatrixWorld(true); const ax=V3(-1,0,0).applyQuaternion(o.root.quaternion);
  sb.forEach((b,i)=>rotateBoneWorld(b,ax,pitch*(i?0.55:0.45))); }

/* another player, drawn from what they send us. On the host it is also what the cops chase and shoot. */
class Avatar extends Target {
  constructor(id, name){ super({hp:100}); this.id=id; this.name=name||"Player"; this.pos=V3(); this.vel=V3(); this.tp=null; this.ty=0; this.crouch=false; this.ws={reloading:0}; this.ar=0;
    this.gunHolder=new THREE.Group(); scene.add(this.gunHolder); this.hand=this.ch.bone("Weapone1_jnt"); scene.add(this.root);
    this.tag=nameTag(this.name); scene.add(this.tag); this.noHit=!Net.cfg.ff; this.ch.play("Man_Rifle_Idle",{fade:0}); }
  setName(n){ if(n&&n!==this.name){ this.name=n; scene.remove(this.tag); this.tag=nameTag(n); scene.add(this.tag); } }
  apply(d){ const p=V3(...d.p); if(!this.tp){ this.pos.copy(p); this.root.rotation.y=d.ry; } this.tp=p; this.ty=d.ry; this.pt=d.pt||0; this.vel.set(d.v?d.v[0]:0,0,d.v?d.v[1]:0);
    this.crouch=!!d.cr; this.ws.reloading=d.rl?1:0; this.hp=d.h; this.ar=d.ar||0; this.armor=this.ar;
    const was=this.alive; this.alive=!!d.a; if(was&&!this.alive) this.knock(null);
    if(d.f) gunFor(this,d.f,d.m||1); this.gunHolder.visible=!!d.g&&this.alive;
    if(this.alive&&d.c&&CF.clips[d.c]) this.ch.play(d.c,{fade:0.18,timeScale:d.s||1,loop:!/Knock|Jump_Start|Landing/.test(d.c)});
    this.noHit=!Net.cfg.ff||!this.alive; }
  hurt(dmg, from){ Net.sendTo(this.id,{t:"hurt",dmg:Math.round(dmg),from:r3(from||this.pos)}); } // a cop on the host hit this player
  damage(dmg, part, point, dir){ if(!this.alive||!Net.cfg.ff) return {dmg:0}; FX.blood(point,dir); Net.pvpHit(this.id,dmg,part); return {dmg, kill:false, armor:this.ar>0}; }
  update(dt){ if(this.tp){ this.pos.lerp(this.tp,1-Math.exp(-dt*14)); this.root.rotation.y=angLerp(this.root.rotation.y,this.ty,1-Math.exp(-dt*14)); }
    this.root.position.copy(this.pos); const sb=["M_spine_2_jnt","M_spine_3_jnt"].map(n=>this.ch.bone(n)); if(this._sp) sb.forEach((b,i)=>b.quaternion.copy(this._sp[i]));
    this.ch.mixer.update(dt); this._sp=sb.map(b=>b.quaternion.clone()); if(this.alive) aimSpine(this,this.pt);
    if(this.gun) syncHeld(this); this.tag.position.copy(this.pos).add(V3(0,this.crouch?1.55:2.05,0)); this.tag.visible=this.alive; }
  dispose(){ super.dispose(); scene.remove(this.gunHolder); scene.remove(this.tag); }
}

/* a cop as a friend sees him: the host moves him, our hits go to the host */
class CopPuppet extends Target {
  constructor(d){ super({police:true, hp:100}); this.nid=d.i; this.pos=V3(...d.p); this.lo={fam:d.f,mk:d.m}; this.gunHolder=new THREE.Group(); scene.add(this.gunHolder); this.hand=this.ch.bone("Weapone1_jnt");
    gunFor(this,d.f,d.m); this.root.position.copy(this.pos); this.root.rotation.y=d.y; scene.add(this.root); this.left=d.h; this.wave=Survival.wave; }
  apply(d){ this.tp=V3(...d.p); this.ty=d.y; this.pt=d.k||0; this.left=Math.min(this.left,d.h); if(d.a) this.left=d.h;
    if(this.alive&&!d.a){ this.alive=false; this.deadT=0; } if(!this.alive&&!this._looted&&!d.a){ this._looted=true; Loot.drop(this.pos.clone(), Survival.wave, this); }
    if(d.c&&CF.clips[d.c]) this.ch.play(d.c,{fade:0.15,timeScale:d.s||1,loop:!/Knock/.test(d.c)}); }
  damage(dmg, part, point, dir){ if(!this.alive) return {dmg:0}; FX.blood(point,dir); Net.send({t:"hitCop",id:this.nid,dmg,part,dir:r3(dir)});
    let toArmor=0; this.left-=dmg; const kill=this.left<=0; if(kill){ this.alive=false; this.deadT=0; this.knock(dir); } return {dmg, kill, ttk:0, armor:false}; }
  update(dt){ if(this.tp){ this.pos.lerp(this.tp,1-Math.exp(-dt*12)); this.root.rotation.y=angLerp(this.root.rotation.y,this.ty,1-Math.exp(-dt*12)); }
    this.root.position.copy(this.pos); const sb=["M_spine_2_jnt","M_spine_3_jnt"].map(n=>this.ch.bone(n)); if(this._sp) sb.forEach((b,i)=>b.quaternion.copy(this._sp[i]));
    this.ch.mixer.update(dt); this._sp=sb.map(b=>b.quaternion.clone()); if(this.alive) aimSpine(this,this.pt); else this.deadT+=dt;
    syncHeld(this); this.gunHolder.visible=this.alive||this.deadT<1; }
  dispose(){ super.dispose(); scene.remove(this.gunHolder); }
}

const Net = {
  role:null, peer:null, conns:{}, hostConn:null, code:"", myId:"", names:{}, avatars:{}, cops:{}, cars:{}, dead:{},
  cfg:{creative:false, cops:true, ff:false}, sendT:0, snapT:0, nid:0, kills:0, deaths:0, _pvpT:-9, _lastBy:null, _remote:false,
  on(){ return !!this.role; }, isHost(){ return this.role==="host"; }, isClient(){ return this.role==="client"; },
  name(){ return ((S.playerName||"").trim()||"Player").slice(0,20); },
  status(t){ const e=$("netStatus"); if(e) e.textContent=t||""; },
  opts(){ return {debug:0, config:{iceServers:[{urls:"stun:stun.l.google.com:19302"},{urls:"stun:stun1.l.google.com:19302"},{urls:"stun:stun.cloudflare.com:3478"},{urls:"stun:global.stun.twilio.com:3478"}]}}; },
  ready(){ if(typeof Peer==="undefined") throw new Error("The networking file is missing, reinstall the trainer"); },

  /* ---------- hosting ---------- */
  startHost(){ return new Promise((res,rej)=>{ try{ this.ready(); }catch(e){ rej(e); return; } this.leave(true);
    const code=Array.from({length:5},()=>NET_ALPHA[Math.random()*NET_ALPHA.length|0]).join(""); const p=new Peer("rrat-"+code.toLowerCase(), this.opts()); let opened=false;
    const to=setTimeout(()=>{ if(!opened){ try{p.destroy();}catch(e){} rej(new Error("Couldn't reach the matchmaking server. Check your internet connection.")); } },12000);
    p.on("open",id=>{ opened=true; clearTimeout(to); this.peer=p; this.role="host"; this.code=code; this.myId=id; this.names[id]=this.name(); res(code); });
    p.on("error",e=>{ if(!opened){ clearTimeout(to); try{p.destroy();}catch(x){} if(e.type==="unavailable-id") this.startHost().then(res,rej); else rej(new Error("Network error: "+e.type)); } });
    p.on("connection",c=>this.accept(c));
    p.on("disconnected",()=>{ if(this.role==="host") try{ p.reconnect(); }catch(e){} }); }); },
  accept(c){ c.on("open",()=>{ const id=c.peer; this.conns[id]={c, name:(c.metadata&&c.metadata.name)||"Player"}; this.names[id]=this.conns[id].name;
      c.send({t:"welcome", you:id, host:this.myId, map:SurvCfg.map, diff:Survival.diff||SurvCfg.diff, wave:Survival.wave, cfg:this.cfg, names:this.names});
      const m=`${this.names[id]} joined`; HUD.toast(m); this.bcast({t:"toast",m},id); });
    c.on("data",d=>this.hostMsg(c.peer,d)); c.on("close",()=>this.drop(c.peer)); c.on("error",()=>this.drop(c.peer)); },
  drop(id){ const C=this.conns[id]; if(!C) return; delete this.conns[id]; delete this.dead[id]; const a=this.avatars[id]; if(a){ a.dispose(); delete this.avatars[id]; }
    const m=`${this.names[id]||"A player"} left`; HUD.toast(m); this.bcast({t:"toast",m}); this.bcast({t:"gone",id}); },
  bcast(m, except){ for(const [id,C] of Object.entries(this.conns)) if(id!==except&&C.c.open) try{ C.c.send(m); }catch(e){} },
  sendTo(id, m){ if(this.isHost()){ if(id===this.myId) this.clientMsg(m); else { const C=this.conns[id]; if(C&&C.c.open) try{ C.c.send(m); }catch(e){} } } else this.send({...m, relay:id}); },
  send(m){ if(this.isClient()){ if(this.hostConn&&this.hostConn.open) try{ this.hostConn.send(m); }catch(e){} } else if(this.isHost()) this.hostMsg(this.myId,m); },
  hostMsg(id, d){ if(!d||!d.t) return; if(id!==this.myId&&!this.conns[id]) return;
    if(d.relay&&d.relay!==this.myId){ const r=d.relay; delete d.relay; d.from=d.from||id; this.sendTo(r,d); return; } delete d.relay;
    switch(d.t){
      case "st": { const a=this.avatar(id); a.apply(d); a.last=d; if(this.dead[id]&&d.a) delete this.dead[id]; break; }
      case "shot": d.id=id; this.bcast(d,id); this.remoteShot(d); break;
      case "hitCop": { const k=Mode.cops.find(c=>c.nid===d.id); if(k&&k.alive){ this._remote=true; k.damage(d.dmg,d.part,k.chestPos(),V3(...d.dir),"remote"); this._remote=false; } break; }
      case "hitSeat": { const car=Mode.cars.find(c=>c.nid===d.car), t=car&&car.people[d.i]; if(t&&t.alive&&t.root.visible){ this._remote=true; t.damage(d.dmg,d.part,t.chestPos(),V3(...d.dir),"remote"); this._remote=false; } break; }
      case "pvp": d.from=id; if(d.to===this.myId) this.gotPvp(d); else this.sendTo(d.to,d); break;
      case "down": this.dead[id]=true; this.downMsg(id,d.by); this.bcast({t:"down",id,by:d.by},id); break;
      case "skip": if(Survival.state==="intermission") Survival.t=Math.min(Survival.t,0); break;
    } },

  /* ---------- joining ---------- */
  join(code){ return new Promise((res,rej)=>{ try{ this.ready(); }catch(e){ rej(e); return; } code=(code||"").replace(/[^a-z0-9]/gi,"").toUpperCase();
    if(code.length<5){ rej(new Error("Type the 5-letter code your friend gave you")); return; } this.leave(true);
    const p=new Peer(undefined,this.opts()); let done=false; const fail=m=>{ if(done) return; done=true; clearTimeout(to); try{p.destroy();}catch(e){} this.role=null; this.peer=null; rej(new Error(m)); };
    const to=setTimeout(()=>fail("Couldn't connect. Check the code, and that your friend is still hosting."),20000);
    p.on("error",e=>{ if(!done) fail(e.type==="peer-unavailable"?"No game is running with that code":"Network error: "+e.type); else if(this.isClient()) HUD.toast("Network: "+e.type); });
    p.on("open",id=>{ this.peer=p; this.myId=id; const c=p.connect("rrat-"+code.toLowerCase(),{reliable:true, serialization:"json", metadata:{name:this.name()}});
      c.on("open",()=>{ this.hostConn=c; });
      c.on("data",d=>{ if(d&&d.t==="welcome"&&!done){ done=true; clearTimeout(to); this.role="client"; this.code=code; this.cfg=d.cfg; this._diff=d.diff; this.names=d.names||{}; this.hostId=d.host; res(d); return; } if(this.isClient()) this.clientMsg(d); });
      c.on("close",()=>{ if(this.isClient()){ this.leave(); Mode.clear(); Game.inMatch=false; Mode.id=null; Menu.show("main"); HUD.toast("The host ended the game"); } }); }); }); },
  clientMsg(d){ if(!d||!d.t) return; switch(d.t){
    case "snap": if(this.isClient()) this.applySnap(d); break;
    case "shot": this.remoteShot(d); break;
    case "cs": this.copShotFx(d); break;
    case "hurt": if(Player.alive){ Player.hurt(d.dmg, V3(...d.from)); } break;
    case "pvp": this.gotPvp(d); break;
    case "down": this.downMsg(d.id,d.by); break;
    case "toast": HUD.toast(d.m); break;
    case "gone": { const a=this.avatars[d.id]; if(a){ a.dispose(); delete this.avatars[d.id]; } break; }
    case "over": this.gameOver(); break;
    case "restart": this.clearWorld(); this._joinWave=d.wave||0; this.cfg=d.cfg||this.cfg; Menu.hide(); startMatch(startSurvival, d.map); break;
  } },

  leave(silent){ try{ for(const C of Object.values(this.conns)) C.c.close(); }catch(e){} try{ this.hostConn&&this.hostConn.close(); }catch(e){} try{ this.peer&&this.peer.destroy(); }catch(e){}
    this.peer=null; this.conns={}; this.hostConn=null; this.role=null; this.code=""; this.dead={}; this.clearWorld(); this.hud(); },
  clearWorld(){ for(const a of Object.values(this.avatars)) a.dispose(); for(const k of Object.values(this.cops)) k.dispose(); for(const c of Object.values(this.cars)) c.dispose(); this.avatars={}; this.cops={}; this.cars={}; },

  /* ---------- the people in the match ---------- */
  avatar(id){ let a=this.avatars[id]; if(!a){ a=this.avatars[id]=new Avatar(id,this.names[id]); } else if(this.names[id]) a.setName(this.names[id]); return a; },
  players(){ const L=[]; if(Player.alive) L.push(Player); for(const a of Object.values(this.avatars)) if(a.alive&&a.tp) L.push(a); return L; }, // the host's targets for the cops
  count(){ return this.on()?1+Object.keys(this.isHost()?this.conns:this.avatars).length:1; },
  anyAlive(){ return Player.alive||Object.values(this.avatars).some(a=>a.alive); },
  nearest(p){ let best=Player, bd=1e9; for(const t of this.players()){ const d=t.pos.distanceTo(p); if(d<bd){ bd=d; best=t; } } return best; },
  randomTarget(){ const L=this.players(); return L.length?pick(L):Player; },
  myState(){ const a=Player.ch.action; return {p:r3(Player.pos), ry:+Player.ch.root.rotation.y.toFixed(3), pt:+Player.pitch.toFixed(3), v:[+Player.vel.x.toFixed(1),+Player.vel.z.toFixed(1)], c:Player.ch.clipName, s:+((a&&a.timeScale)||1).toFixed(2),
    f:Player.F&&Player.F.f, m:S.loadout&&S.loadout.mk, g:Player.gunHolder.visible?1:0, a:Player.alive?1:0, h:Math.round(Player.hp), ar:Math.round(Player.armor||0), cr:Player.crouch?1:0, rl:Player.ws.reloading>0?1:0}; },

  /* ---------- shooting ---------- */
  localShot(mp, end, sup){ if(!this.on()) return; this.send({t:"shot", o:r3(mp), e:r3(end), f:Player.F.f, cls:Player.F.cls, s:sup?1:0}); },
  remoteShot(d){ if(d.id===this.myId) return; const o=V3(...d.o), e=V3(...d.e); FX.muzzle(o,!!d.s); FX.tracer(o,e); Audio_.shot(d.cls||"Assault Rifle", o.distanceTo(Player.pos), !!d.s, d.f, o);
    const a=this.avatars[d.id]; if(a&&a.gun) a.gunHolder.visible=true; },
  copShot(cop, mp, end){ this.bcast({t:"cs", o:r3(mp), e:r3(end), f:cop.F.f, cls:cop.F.cls}); },
  copShotFx(d){ const o=V3(...d.o), e=V3(...d.e); FX.muzzle(o,false); FX.tracer(o,e); Audio_.shot(d.cls, o.distanceTo(Player.pos), false, d.f, o);
    if(Player.alive){ const P=Player.pos.clone().add(V3(0,1.3,0)), ab=e.clone().sub(o), t=clamp(P.clone().sub(o).dot(ab)/ab.lengthSq(),0,1); if(o.clone().addScaledVector(ab,t).distanceTo(P)<1.5) Audio_.whiz(); } },
  pvpHit(to, dmg, part){ this._hitAt=Game.time; this.sendTo(to,{t:"pvp", to, dmg:Math.round(dmg), part, p:r3(Player.pos), from:this.myId}); },
  gotPvp(d){ if(!this.cfg.ff||!Player.alive) return; this._pvpT=Game.time; this._lastBy=d.from; Player.hurt(d.dmg, V3(...d.p)); },

  /* ---------- downs ---------- */
  localDown(){ const by=Game.time-this._pvpT<0.6?this._lastBy:null; this.deaths++; if(this.isHost()){ this.dead[this.myId]=true; this.bcast({t:"down",id:this.myId,by}); } else this.send({t:"down",by}); this.downMsg(this.myId,by); },
  downMsg(id, by){ const v=id===this.myId?"You":(this.names[id]||"A player"), k=by?(by===this.myId?"you":(this.names[by]||"a player")):"the cops";
    if(by===this.myId&&id!==this.myId){ this.kills++; Audio_.tick("kill"); } HUD.toast(`${v} ${id===this.myId?"were":"was"} downed by ${k}`); },
  gameOver(){ if(this._over) return; this._over=true; const s=Stats.session, acc=s.shots?s.hits/s.shots:0;
    Menu.results({title:"YOUR CREW WAS TAKEN DOWN", score:`WAVE ${Survival.wave}`, rows:[["Cops down",s.kills],["Headshots",s.heads],["Accuracy",(acc*100).toFixed(1)+"%"],["Cash earned",`$${s.score}`]], retry:()=>startSurvival()}); },

  /* ---------- host → friends: the world, 15 times a second ---------- */
  snapshot(){ const pl=[{id:this.myId, n:this.name(), ...this.myState()}]; for(const [id,a] of Object.entries(this.avatars)) if(a.last) pl.push({...a.last, id, n:this.names[id]});
    const cops=Mode.cops.filter(c=>c.state!=="ride"&&c.root.parent).map(c=>{ const A=c.ch.action; return {i:c.nid, p:r3(c.pos), y:+c.root.rotation.y.toFixed(3), c:c.ch.clipName, s:+((A&&A.timeScale)||1).toFixed(2), a:c.alive?1:0, h:Math.max(0,Math.round(c.hp+c.armor)), f:c.lo.fam, m:c.lo.mk, k:+(c.aimP||0).toFixed(2)}; });
    const cars=Mode.cars.filter(c=>c.nid&&!c.heli).map(c=>({i:c.nid, v:c.v.id, n:c.people.length, p:r3(c.g.position), q:c.g.quaternion.toArray().map(x=>+x.toFixed(4)), o:c.people.map(t=>!t.root.visible?2:t.alive?0:1)}));
    const live=Mode.cops.filter(c=>c.alive).length+Mode.cars.reduce((n,c)=>n+(c.pending||0),0);
    this.bcast({t:"snap", pl, cops, cars, w:Survival.wave, s:Survival.state, tt:+Survival.t.toFixed(1), left:live, names:this.names}); },
  applySnap(d){ if(d.names) Object.assign(this.names,d.names);
    const seen=new Set(); for(const p of d.pl){ if(p.id===this.myId) continue; seen.add(p.id); this.names[p.id]=p.n; this.avatar(p.id).apply(p); }
    for(const id of Object.keys(this.avatars)) if(!seen.has(id)){ this.avatars[id].dispose(); delete this.avatars[id]; }
    const sc=new Set(); for(const c of d.cops){ sc.add(c.i); let k=this.cops[c.i]; if(!k) k=this.cops[c.i]=new CopPuppet(c); k.apply(c); }
    for(const i of Object.keys(this.cops)) if(!sc.has(+i)){ this.cops[i].dispose(); delete this.cops[i]; }
    const sv=new Set(); for(const c of d.cars){ sv.add(c.i); let car=this.cars[c.i]; if(!car){ const v=VEHICLES.find(x=>x.id===c.v); if(!v) continue; car=this.cars[c.i]=new Car(v,c.n,{police:true}); car.nid=c.i; car.g.position.set(...c.p); car.g.quaternion.fromArray(c.q);
        car.people.forEach((t,i)=>{ t.damage=function(dmg,part,point,dir){ if(!this.alive) return {dmg:0}; FX.blood(point,dir); Net.send({t:"hitSeat",car:c.i,i,dmg,part,dir:r3(dir)}); this.left=(this.left??100)-dmg; const kill=this.left<=0; if(kill){ this.alive=false; this.deadT=0; } return {dmg,kill,armor:false}; }; }); }
      car.tp=V3(...c.p); car.tq=new THREE.Quaternion().fromArray(c.q);
      c.o.forEach((s,i)=>{ const t=car.people[i]; if(!t) return; if(s===2&&t.root.visible){ t.root.visible=false; t.alive=false; } else if(s===1&&t.alive){ t.alive=false; t.deadT=0; } }); }
    for(const i of Object.keys(this.cars)) if(!sv.has(+i)){ this.cars[i].dispose(); delete this.cars[i]; }
    const prev=Survival.state; Survival.wave=d.w; Survival.t=d.tt; Survival.left=d.left;
    if(prev!==d.s){ Survival.state=d.s; if(d.s==="wave"){ HUD.toast(`WAVE ${d.w}`); Audio_.wave(); Audio_.siren(4); } else if(d.s==="intermission"&&prev==="wave") waveCleared(); } },

  update(dt){ if(!this.on()) return;
    for(const a of Object.values(this.avatars)) a.update(dt);
    if(this.isClient()){ for(const k of Object.values(this.cops)) k.update(dt); for(const c of Object.values(this.cars)){ if(c.tp){ c.g.position.lerp(c.tp,1-Math.exp(-dt*12)); c.g.quaternion.slerp(c.tq,1-Math.exp(-dt*12)); } c.update(dt); } }
    if(!Game.inMatch||Mode.id!=="survival") return;
    this.sendT-=dt; if(this.sendT<=0){ this.sendT=1/20; if(this.isClient()) this.send({t:"st",...this.myState()}); }
    if(this.isHost()){ this.snapT-=dt; if(this.snapT<=0){ this.snapT=1/15; this.snapshot(); }
      if(Survival.cfg&&Survival.cfg.cops&&Object.keys(this.conns).length&&!Player.alive&&Object.keys(this.conns).every(id=>this.dead[id])&&!this._over){ this.bcast({t:"over"}); this.gameOver(); } }
    this.hud(); },
  hud(){ const el=$("netHud"); if(!el) return; if(!this.on()||!Game.inMatch){ el.style.display="none"; return; } el.style.display="";
    const n=this.count(); const txt=`${this.isHost()?"HOSTING":"IN"} · CODE <b>${this.code}</b> · ${n} player${n>1?"s":""}${Survival.cfg&&!Survival.cfg.cops?` · ${this.kills}K / ${this.deaths}D`:""}`; if(el._t!==txt){ el.innerHTML=txt; el._t=txt; } },
};
