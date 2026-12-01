"use strict";
/* ============================================================
   ROB RUN AIM TRAINER — core: settings, renderer, input, utils
   ============================================================ */
const DEG = Math.PI/180;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const rand=(a,b)=>a+Math.random()*(b-a);
const pick=a=>a[Math.random()*a.length|0];
const V3=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

/* ---------- persistent settings & profile ---------- */
const DEF_SETTINGS = {
  sens:0.37, sensAim:0.37, holdAim:true, holdCrouch:false, holdSprint:true, invertY:false, fov:60, aimMode:"first_person", k:0.30,
  recoilScale:1, spreadScale:1, volume:0.6, quality:"high", showFps:true, crosshairColor:"#ffffff", hitmarkerSound:true,
  loadout:{fam:"rc_556", mk:1}, keys:{forward:"KeyW", backward:"KeyS", left:"KeyA", right:"KeyD", jump:"Space", sprint:"ShiftLeft", crouch:"KeyC", fire:"Mouse0", aim:"Mouse2", reload:"KeyR", weapon1:"Digit1", weapon2:"Digit2", quick1:"Digit3", quick2:"Digit4", quick3:"Digit5", quick4:"Digit6", inventory:"Tab", creative:"KeyH", interact:"KeyE", aimMode:"KeyB", shoulder:"KeyV", mk:"KeyT", shop:"KeyN"}, slots:[{fam:"rc_556",mk:1},{fam:"dp_9",mk:1}], activeSlot:0, dynSpread:true
};
const Store = {
  load(k, d){ try { const v=localStorage.getItem("rrat3_"+k); return v?Object.assign(structuredClone(d), JSON.parse(v)):structuredClone(d); } catch(e){ return structuredClone(d); } },
  save(k, v){ try { localStorage.setItem("rrat3_"+k, JSON.stringify(v)); } catch(e){} }
};
const S = Store.load("settings", DEF_SETTINGS);
S.keys = Object.assign({}, DEF_SETTINGS.keys, S.keys||{}); if(S.keys.shop==="KeyB") S.keys.shop="KeyN"; if(S.keys.inventory==="KeyI") S.keys.inventory="Tab";
const pName=()=>{ const n=(S.playerName==null?"":String(S.playerName)).trim(); return !n||n==="undefined"||n==="null"?"Player":n; };
if(!S.playerName||S.playerName==="undefined") S.playerName="Player";
const kDown=a=>!!Input.keys[S.keys[a]], kHit=a=>!!Input.pressed[S.keys[a]];
// locked to Rob Run base values (not user-adjustable)
const SENS_K = 0.30; S.k=SENS_K; S.recoilScale=1; S.spreadScale=1; S.fov=60; // no FOV option in Rob Run
if(S.shoulderSide==null) S.shoulderSide=1; if(S.renderScale==null) S.renderScale=1; if(S.keyMarkers==null) S.keyMarkers=true;
function applyRenderScale(){ renderer.setPixelRatio(Math.min(devicePixelRatio, S.quality==="low"?1:2)*(S.renderScale||1)); renderer.setSize(innerWidth,innerHeight); }
const saveSettings = ()=>Store.save("settings", S);
const Profile = Store.load("profile", {bests:{}, weapons:{}, totals:{shots:0,hits:0,heads:0,kills:0,time:0}, survival:{}});
const saveProfile = ()=>Store.save("profile", Profile);

/* ---------- renderer ---------- */
const renderer = new THREE.WebGLRenderer({antialias:true, powerPreference:"high-performance", stencil:false});
renderer.setPixelRatio(Math.min(devicePixelRatio, S.quality==="low"?1:2));
renderer.setSize(innerWidth, innerHeight); setTimeout(()=>applyRenderScale(),0);
renderer.shadowMap.enabled = S.quality!=="low"; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById("view").appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(S.fov, innerWidth/innerHeight, 0.05, 2500);
camera.rotation.order = "YXZ"; scene.add(camera);
addEventListener("resize", ()=>{ camera.aspect=innerWidth/innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth,innerHeight); });

/* desert lighting & sky (Sale Center look) */
function makeSky(){
  const c=document.createElement("canvas"); c.width=4; c.height=512; const g=c.getContext("2d");
  const gr=g.createLinearGradient(0,0,0,512); gr.addColorStop(0,"#3f78b8"); gr.addColorStop(.42,"#86b4dc"); gr.addColorStop(.5,"#d8e2e6"); gr.addColorStop(.53,"#e8dcc4"); gr.addColorStop(1,"#d9c6a2");
  g.fillStyle=gr; g.fillRect(0,0,4,512); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.mapping=THREE.EquirectangularReflectionMapping; return t;
}
scene.background = makeSky();
scene.fog = new THREE.Fog(0xe0d6c2, 220, 1100);
const hemi = new THREE.HemisphereLight(0xdfeaf7, 0xa08a66, 0.95); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.8); sun.position.set(-70,120,45); sun.castShadow = S.quality!=="low";
sun.shadow.mapSize.set(S.quality==="high"?4096:2048, S.quality==="high"?4096:2048);
Object.assign(sun.shadow.camera,{left:-60,right:60,top:60,bottom:-60,near:1,far:400}); /* follows you; 120 m of crisp shadows */ sun.shadow.bias=-0.0003; sun.shadow.normalBias=0.04;
scene.add(sun); scene.add(sun.target);

/* ---------- input ---------- */
const Input = { keys:{}, locked:false, mdx:0, mdy:0, lmb:false, rmb:false, lmbPressed:false, rmbPressed:false, wheel:0, pressed:{} };
const canvas = renderer.domElement;
function lockPointer(onFail){ const p=canvas.requestPointerLock({unadjustedMovement:true}); if(p&&p.catch) p.catch(()=>{ const q=canvas.requestPointerLock(); if(q&&q.catch&&onFail) q.catch(onFail); }); }
document.addEventListener("pointerlockchange", ()=>{ Input.locked = document.pointerLockElement===canvas; if(!Input.locked){ Input.lmb=Input.rmb=false; for(const k in Input.keys) Input.keys[k]=false; Game.onUnlock && Game.onUnlock(); } });
document.addEventListener("mousemove", e=>{ if(Input.locked){ Input.mdx+=e.movementX; Input.mdy+=e.movementY; } });
document.addEventListener("mousedown", e=>{ if(Game.onMouseBind&&Game.onMouseBind(e)) return; if(!Input.locked) return; Audio_.ctx(); const c="Mouse"+e.button; if(!Input.keys[c]) Input.pressed[c]=true; Input.keys[c]=true; if(e.button===0){Input.lmb=true;Input.lmbPressed=true;} if(e.button===2){Input.rmb=true;Input.rmbPressed=true;} });
document.addEventListener("mouseup", e=>{ Input.keys["Mouse"+e.button]=false; if(e.button===0) Input.lmb=false; if(e.button===2) Input.rmb=false; });
document.addEventListener("contextmenu", e=>e.preventDefault());
document.addEventListener("wheel", e=>{ if(Input.locked) Input.wheel+=Math.sign(e.deltaY); }, {passive:true});
document.addEventListener("keydown", e=>{ if(e.code==="Tab"||e.code==="Space"||e.code.startsWith("F")) { if(Input.locked||e.code==="Tab") e.preventDefault(); } if(!Input.keys[e.code]) Input.pressed[e.code]=true; Input.keys[e.code]=true; Game.onKey && Game.onKey(e); });
document.addEventListener("keyup", e=>{ Input.keys[e.code]=false; if(e.code==="Escape"&&Game.relockOnEscUp){ Game.relockOnEscUp=false; if(Game.inMatch&&!Inv.shown&&$("menu").classList.contains("hide")) lockPointer(()=>{}); } });
function consumeInput(){ Input.mdx=Input.mdy=0; Input.lmbPressed=Input.rmbPressed=false; Input.wheel=0; Input.pressed={}; }

/* ---------- audio (synthesised; Rob Run's Wwise banks are not decoded) ---------- */
const Audio_ = {
  _c:null, _noise:null, master:null,
  ctx(){ if(!this._c){ this._c=new (window.AudioContext||window.webkitAudioContext)(); this.master=this._c.createGain(); this.master.connect(this._c.destination);
      const n=this._c.createBuffer(1,this._c.sampleRate*0.6,this._c.sampleRate), d=n.getChannelData(0); for(let i=0;i<d.length;i++) d[i]=(Math.random()*2-1); this._noise=n; }
    this.master.gain.value=S.volume; return this._c; },
  // optional real sound files: www/sounds/<name>.wav|.ogg|.mp3 (see sounds/README.txt) replace the synthesised ones
  // Rob Run's own sounds (extracted from its Wwise banks): sounds/pack.json lists every name and its takes; one take is picked at random each time
  real:{}, async loadReal(){ const a=this.ctx(); let man=null; try{ const r=await fetch(`sounds/pack.json?v=${window.BUILD||0}`,{cache:"no-store"}); if(r.ok) man=await r.json(); }catch(e){}
    if(man) await Promise.all(Object.entries(man).map(async([n,files])=>{ const bufs=[]; for(const f of files){ try{ const r=await fetch(`sounds/${f}`); if(r.ok) bufs.push(await a.decodeAudioData(await r.arrayBuffer())); }catch(e){} } if(bufs.length) this.real[n]=bufs; }));
    const names=[...FAMILIES.map(f=>f.f), ...FAMILIES.map(f=>f.f+"_far"), "reload_start","reload_end","hit_body","hit_head","hit_armor","kill","hurt","whiz","dryfire","skid","siren"].filter(n=>!this.real[n]);
    await Promise.all(names.map(async n=>{ for(const ext of ["wav","ogg","mp3"]){ try{ const r=await fetch(`sounds/${n}.${ext}`); if(!r.ok) continue; this.real[n]=[await a.decodeAudioData(await r.arrayBuffer())]; return; }catch(e){} } }));
    return Object.keys(this.real).length; },
  has(n){ return !!this.real[n]; },
  playReal(n, vol=1, lp=null, rate=1, pan=null, loop=false){ const L=this.real[n]; if(!L) return false; const b=L[(Math.random()*L.length)|0]; const a=this.ctx(), s=a.createBufferSource(); s.buffer=b; s.loop=loop; s.playbackRate.value=rate; const g=a.createGain(); g.gain.value=vol; let node=s;
    if(lp){ const f=a.createBiquadFilter(); f.type="lowpass"; f.frequency.value=lp; node=node.connect(f); }
    if(pan!=null&&a.createStereoPanner){ const p=a.createStereoPanner(); p.pan.value=pan; node=node.connect(p); }
    node.connect(g).connect(this.master); s.start(); const A=this._act=this._act||new Set(); A.add(s); s.onended=()=>A.delete(s); return loop?{src:s,gain:g}:true; },
  // stop everything that's playing (keepLoops: leave the map's ambience running)
  hush(keepLoops){ const keep=new Set(keepLoops?Object.values(this._loops||{}).map(L=>L.src):[]); for(const s of this._act||[]) if(!keep.has(s)) try{ s.stop(); }catch(e){} if(!keepLoops) this._loops={}; },
  // a sound placed in the world: quieter and duller with distance, panned left/right from where you're looking
  at(n, pos, vol=1, range=60){ if(!this.real[n]) return false; if(!pos||typeof camera==="undefined") return this.playReal(n,vol); const d=camera.position.distanceTo(pos); if(d>range) return true;
    const att=Math.pow(1-d/range,1.6); const v=pos.clone().sub(camera.position).normalize(), rgt=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
    return this.playReal(n, vol*att, d>18?Math.max(1200,16000*(1-d/range)):null, 0.96+Math.random()*0.08, clamp(v.dot(rgt),-1,1)*0.75); },
  // what you're standing on / what a bullet hit, from the surface's material name
  surfaceOf(name){ name=name||""; return /wood|parquet|plank|timber|board/i.test(name)?"wood":/metal|steel|alumin|iron|grate|grid|tin|container/i.test(name)?"metal":/grass|lawn|hedge|bush/i.test(name)?"grass":/sand|dune|beach|dirt|mulch|soil/i.test(name)?"sand":/glass|window/i.test(name)?"glass":/water|ocean|pool/i.test(name)?"water":"concrete"; },
  surfaceUnder(p){ if(this._sfT&&Game.time-this._sfT<0.25&&this._sfP&&this._sfP.distanceTo(p)<0.5) return this._sf; this._sfT=Game.time; this._sfP=p.clone();
    let s="concrete"; try{ if(World.collider){ const r=World._ray||new THREE.Raycaster(); r.set(new THREE.Vector3(p.x,p.y+0.5,p.z),new THREE.Vector3(0,-1,0)); r.far=1.5; r.firstHitOnly=true; const h=World.map&&r.intersectObjects(World.map.solids,false)[0]; if(h) s=this.surfaceOf(h.object.userData.matName); } }catch(e){}
    if(World.waterY!=null&&p.y<World.waterY-0.2) s="water"; return this._sf=s; },
  step(pos, gait, vol=0.55, who){ const surf=who==="cop"?"concrete":this.surfaceUnder(pos); const n=`step_${gait}_${surf}`, nn=this.real[n]?n:`step_${gait}_concrete`; return who==="cop"?this.at(nn,pos,vol,40):this.playReal(nn,vol,null,0.95+Math.random()*0.1); },
  impact(p, obj){ const now=performance.now(); if(now-(this._impT||0)<35) return; this._impT=now; const s=this.surfaceOf(obj&&obj.userData&&obj.userData.matName); const n=this.real["impact_"+s]?"impact_"+s:"impact_default"; this.at(n,p,0.55,45); },
  door(d, open){ const nm=(d&&d.name)||""; const k=/glass/i.test(nm)?"glass":/metal|cell|steel|grid|gate/i.test(nm)?"metal":"wood"; const c=d&&d.px?d.px.getWorldPosition(new THREE.Vector3()):null; this.at(`door_${k}_${open?"open":"close"}`,c,0.8,30); },
  loop(n, vol=0.3){ this.stopLoop(n); const r=this.playReal(n,vol,null,1,null,true); if(r&&r.src){ (this._loops=this._loops||{})[n]=r; } return r; },
  stopLoop(n){ const L=this._loops&&this._loops[n]; if(L){ try{ L.src.stop(); }catch(e){} delete this._loops[n]; } },
  shot(cls, dist=0, suppressed=false, fam=null, pos=null){ const far=clamp(dist/120,0,1);
    if(fam && (this.real[fam]||this.real[fam+"_far"])){
      if(pos&&dist>0){ if(this.at(dist>35&&this.real[fam+"_far"]?fam+"_far":fam, pos, suppressed?0.45:1, 320)) return; }
      else { const n=World.indoorAt&&World.indoorAt(Player.pos)&&this.real[fam+"_in"]?fam+"_in":fam; if(this.playReal(n, (suppressed?0.4:1)*0.9, suppressed?2600:null, 0.98+Math.random()*0.04)) return; } }
    const a=this.ctx(), t=a.currentTime;
    const src=a.createBufferSource(); src.buffer=this._noise;
    const f=a.createBiquadFilter(); f.type="lowpass"; f.frequency.setValueAtTime((cls==="SMG"?6500:4800)*(1-far*0.75)*(suppressed?0.35:1),t); f.frequency.exponentialRampToValueAtTime(300,t+0.25);
    const g=a.createGain(); const vol=(suppressed?0.35:1)*(1-far*0.7); g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(0.001,t+(cls==="SMG"?0.18:0.28)+far*0.3);
    const o=a.createOscillator(); o.type="triangle"; o.frequency.setValueAtTime(cls==="SMG"?170:120,t); o.frequency.exponentialRampToValueAtTime(40,t+0.15);
    const og=a.createGain(); og.gain.setValueAtTime(vol*0.8,t); og.gain.exponentialRampToValueAtTime(0.001,t+0.16);
    // tail / room
    const s2=a.createBufferSource(); s2.buffer=this._noise; const f2=a.createBiquadFilter(); f2.type="bandpass"; f2.frequency.value=700; const g2=a.createGain(); g2.gain.setValueAtTime(vol*0.18,t+0.02); g2.gain.exponentialRampToValueAtTime(0.001,t+0.7);
    src.connect(f).connect(g).connect(this.master); o.connect(og).connect(this.master); s2.connect(f2).connect(g2).connect(this.master);
    src.start(t); s2.start(t); o.start(t); o.stop(t+0.2); src.stop(t+0.4); s2.stop(t+0.6); },
  tick(type){ if(!S.hitmarkerSound) return; if(this.playReal(type==='kill'?'kill':'hit_'+type,0.8)) return; const a=this.ctx(), t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    const fr={body:1100, head:1700, kill:700, armor:850}[type]||1000; o.type=type==="head"?"square":"sine"; o.frequency.setValueAtTime(fr,t); if(type==="kill") o.frequency.setValueAtTime(1050,t+0.07);
    g.gain.setValueAtTime(type==="head"?0.12:0.25,t); g.gain.exponentialRampToValueAtTime(0.001,t+(type==="kill"?0.22:0.08)); o.connect(g).connect(this.master); o.start(t); o.stop(t+0.25); },
  click(){ if(typeof Player!=="undefined"&&Player.F&&this.playReal('dry_'+Player.F.f,0.8)) return; if(this.playReal('dryfire',0.7)) return; const a=this.ctx(), t=a.currentTime, o=a.createOscillator(), g=a.createGain(); o.type="square"; o.frequency.value=2200; g.gain.setValueAtTime(0.08,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.03); o.connect(g).connect(this.master); o.start(t); o.stop(t+0.04); },
  skid(){ if(this.playReal('skid',0.8)) return; const a=this.ctx(), t=a.currentTime; const src=a.createBufferSource(); src.buffer=this._noise; src.loop=true; const f=a.createBiquadFilter(); f.type="bandpass"; f.frequency.setValueAtTime(1400,t); f.frequency.linearRampToValueAtTime(900,t+0.9); f.Q.value=6; const g=a.createGain(); g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(0.22,t+0.08); g.gain.exponentialRampToValueAtTime(0.001,t+1.1); src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t+1.2); },
  reload(part){ if(this.playReal(part===0?'reload_start':'reload_end',0.8)) return; if(part===0&&this.playReal('use',0.7)) return; const a=this.ctx(), t=a.currentTime; const src=a.createBufferSource(); src.buffer=this._noise; const f=a.createBiquadFilter(); f.type="bandpass"; f.frequency.value=part===0?1800:2600; f.Q.value=4; const g=a.createGain(); g.gain.setValueAtTime(0.3,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.07); src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t+0.1); },
  hurt(){ if(this.playReal('hurt',0.8)) return; const a=this.ctx(), t=a.currentTime; const src=a.createBufferSource(); src.buffer=this._noise; const f=a.createBiquadFilter(); f.type="lowpass"; f.frequency.value=600; const g=a.createGain(); g.gain.setValueAtTime(0.5,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.2); src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t+0.25); },
  whiz(){ if(this.playReal('whiz',0.7,null,0.9+Math.random()*0.2)) return; const a=this.ctx(), t=a.currentTime; const src=a.createBufferSource(); src.buffer=this._noise; const f=a.createBiquadFilter(); f.type="bandpass"; f.frequency.setValueAtTime(3500,t); f.frequency.exponentialRampToValueAtTime(900,t+0.12); f.Q.value=3; const g=a.createGain(); g.gain.setValueAtTime(0.0,t); g.gain.linearRampToValueAtTime(0.25,t+0.03); g.gain.exponentialRampToValueAtTime(0.001,t+0.14); src.connect(f).connect(g).connect(this.master); src.start(t); src.stop(t+0.15); },
  wave(){ const a=this.ctx(), t=a.currentTime; [440,554,659].forEach((fr,i)=>{ const o=a.createOscillator(), g=a.createGain(); o.type="sawtooth"; o.frequency.value=fr; g.gain.setValueAtTime(0,t+i*0.12); g.gain.linearRampToValueAtTime(0.08,t+i*0.12+0.02); g.gain.exponentialRampToValueAtTime(0.001,t+i*0.12+0.5); o.connect(g).connect(this.master); o.start(t+i*0.12); o.stop(t+i*0.12+0.55); }); },
  siren(dur=3){ if(this.playReal('siren',0.35)) return; const a=this.ctx(), t=a.currentTime, o=a.createOscillator(), g=a.createGain(); o.type="sine"; for(let i=0;i<dur*2;i++){ o.frequency.setValueAtTime(700,t+i*0.5); o.frequency.linearRampToValueAtTime(1100,t+i*0.5+0.25); o.frequency.linearRampToValueAtTime(700,t+i*0.5+0.5);} g.gain.setValueAtTime(0.05,t); g.gain.linearRampToValueAtTime(0,t+dur); o.connect(g).connect(this.master); o.start(t); o.stop(t+dur); },
};

/* ---------- misc helpers ---------- */
function canvasTex(w,h,draw,repeat){ const c=document.createElement("canvas"); c.width=w;c.height=h; draw(c.getContext("2d"),w,h); const t=new THREE.CanvasTexture(c); t.colorSpace=THREE.SRGBColorSpace; t.anisotropy=8; if(repeat){t.wrapS=t.wrapT=THREE.RepeatWrapping; t.repeat.set(...repeat);} return t; }
const Game = {}; // filled by main.js
