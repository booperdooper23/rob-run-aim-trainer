"use strict";
/* ============ HUD + menus ============ */
const $=id=>document.getElementById(id);
const HUD = {
  init(){ this.xh=[...$("xh").children]; this.hitT=0; this.dmgLayer=$("dmg"); },
  setMode(a,b){ $("modeT").textContent=a; $("modeS").innerHTML=b||""; },
  setSub(b){ $("modeS").innerHTML=b||""; },
  weapon(){ const F=Player.F, W=Player.W; $("wIcon").src=ICONS.weapons[F.f]; $("wName").innerHTML=`${F.name} <b>MK${S.loadout.mk}</b>`; $("wStat").textContent=`${W.stats.dmg} / ${W.stats.head} DMG · ${W.stats.rpm} RPM · ${W.auto?"AUTO":"SEMI"}`; $("ammoIcon").src=F.cls==="SMG"?ICONS.ui.mpAmmo:ICONS.ui.rifleAmmo; },
  hit(part,res,point,dmg){ const el=$("hit"); el.className=res.kill?"kill":part==="head"?"head":res.armor?"armor":""; el.style.opacity=1; this.hitT=0.18;
    Audio_.tick(res.kill?"kill":part==="head"?"head":res.armor?"armor":"body");
    const v=point.clone().project(camera); if(v.z<1){ const d=document.createElement("div"); d.className="dn"+(part==="head"?" h":"")+(res.armor?" a":""); d.textContent=dmg; d.style.left=((v.x+1)/2*innerWidth+16)+"px"; d.style.top=((1-v.y)/2*innerHeight-14)+"px"; this.dmgLayer.appendChild(d); requestAnimationFrame(()=>{d.style.transform="translateY(-36px)"; d.style.opacity=0;}); setTimeout(()=>d.remove(),800); }
    if(res.kill) this.feed(part==="head"); },
  feed(head){ const d=document.createElement("div"); d.className="kf"; d.innerHTML=`<span>YOU</span><img src="${ICONS.weapons[Player.F.f]}"><img class="ki" src="${head?ICONS.ui.headshot:ICONS.ui.kill}"><span>${Mode.id==="survival"?"POLICE":"TARGET"}</span>`; $("feed").prepend(d); setTimeout(()=>d.classList.add("out"),3200); setTimeout(()=>d.remove(),3700); while($("feed").children.length>5) $("feed").lastChild.remove(); },
  hurt(from){ const el=$("hurt"); el.style.opacity=0.85; setTimeout(()=>el.style.opacity=0,180);
    if(from){ const d=from.clone().sub(Player.pos); const a=Math.atan2(d.x,d.z)-(Player.yaw+Math.PI); const ind=document.createElement("div"); ind.className="dirind"; ind.style.transform=`translate(-50%,-50%) rotate(${-a}rad)`; $("dirs").appendChild(ind); setTimeout(()=>ind.remove(),900); } },
  money(n){ Audio_.playReal('money',0.35); const d=document.createElement("div"); d.className="mpop"; d.textContent=`+$${n}`; $("cash").appendChild(d); setTimeout(()=>d.remove(),900); },
  // markers on the last cops (and cop cars still driving in) so nobody is ever "left but nowhere to be seen"
  // Rob Run shows a red "Unknown" name over hostile players that are close and in sight
  nameTags(){ const layer=$("tags"); if(!layer) return; const tg=[...new Set(Combat.hitboxes.map(h=>h.userData.target))].filter(t=>t&&t.alive!==false&&t.headPos);
    this._tg=this._tg||[]; while(this._tg.length<tg.length){ const d=document.createElement("div"); d.className="ntag"; d.textContent="Unknown"; layer.appendChild(d); this._tg.push(d); }
    const eye=camera.getWorldPosition(V3()), tick=!this._nt||Game.time-this._nt>0.15; if(tick) this._nt=Game.time;
    this._tg.forEach((d,i)=>{ const t=tg[i]; if(!t||Inv.shown){ d.style.display="none"; return; } const p=t.headPos().add(V3(0,0.42,0)), dist=p.distanceTo(eye);
      if(dist>40){ d.style.display="none"; return; } const v=p.clone().project(camera); if(v.z>1||Math.abs(v.x)>1.05||Math.abs(v.y)>1.05){ d.style.display="none"; return; }
      if(tick) t._seen=World.los(eye,p.clone().add(V3(0,-0.35,0))); if(!t._seen){ d.style.display="none"; return; }
      d.style.display="block"; d.style.transform=`translate(${(v.x+1)/2*innerWidth}px,${(1-v.y)/2*innerHeight}px) translate(-50%,-100%)`; d.style.opacity=dist>34?(40-dist)/6:1; }); },
  // waypoint to the buyer's van between survival waves
  vanMarker(on){ const d=$("vanMk"); if(!on||!SURV.van||Van.near){ d.style.display="none"; return; } const p=(Van.pos||SURV.van).clone().add(V3(0,3,0)), W=innerWidth, H=innerHeight, m=60;
    const v=p.clone().project(camera), behind=v.z>1; let x=(v.x+1)/2*W, y=(1-v.y)/2*H; if(behind){ x=W-x; y=H-m; }
    if(behind||x<m||x>W-m||y<m||y>H-m){ const cx=W/2, cy=H/2, dx=x-cx, dy=y-cy, k=Math.min((W/2-m)/Math.abs(dx||1e-3),(H/2-m)/Math.abs(dy||1e-3)); x=cx+dx*Math.min(1,k); y=cy+dy*Math.min(1,k); }
    d.style.display="block"; d.style.left=x+"px"; d.style.top=y+"px"; d.querySelector("span").textContent="BUYER · "+Math.round(p.distanceTo(Player.pos))+" m"; },
  copMarkers(on){ const layer=$("marks"); if(!on){ layer.innerHTML=""; this._mk=[]; return; }
    const tg=Net.isClient()?[...Object.values(Net.cops).filter(c=>c.alive).map(c=>c.pos.clone().add(V3(0,2.1,0))), ...Object.values(Net.cars).filter(c=>c.people.some(t=>t.alive&&t.root.visible)).map(c=>c.g.position.clone().add(V3(0,2.4,0)))]:[...Mode.cops.filter(c=>c.alive).map(c=>c.pos.clone().add(V3(0,2.1,0))), ...Mode.cars.filter(c=>!c.done&&(c.pending||0)>0).map(c=>c.g.position.clone().add(V3(0,2.4,0)))];
    this._mk=this._mk||[]; while(this._mk.length<tg.length){ const d=document.createElement("div"); d.className="cmk"; d.innerHTML="<i></i><span></span>"; layer.appendChild(d); this._mk.push(d); }
    const W=innerWidth, H=innerHeight, m=46;
    this._mk.forEach((d,i)=>{ const p=tg[i]; if(!p){ d.style.display="none"; return; } d.style.display="block"; const dist=p.distanceTo(Player.pos);
      const v=p.clone().project(camera), behind=v.z>1; let x=(v.x+1)/2*W, y=(1-v.y)/2*H; if(behind){ x=W-x; y=H-m; }
      const off=behind||x<m||x>W-m||y<m||y>H-m; if(off){ const cx=W/2, cy=H/2, dx=x-cx, dy=y-cy, k=Math.min((W/2-m)/Math.abs(dx||1e-3),(H/2-m)/Math.abs(dy||1e-3)); x=cx+dx*Math.min(1,k); y=cy+dy*Math.min(1,k); }
      d.classList.toggle("off",off); d.style.left=x+"px"; d.style.top=y+"px"; d.querySelector("i").style.transform=off?`rotate(${Math.atan2(y-H/2,x-W/2)+Math.PI/2}rad)`:""; d.querySelector("span").textContent=Math.round(dist)+" m"; }); },
  flash(d){ this.flashT=d; },
  // Rob Run hotbar: 1 / 2 weapons (grey silhouettes), 3–6 pouch pockets, TAB bag
  hotbar(){ document.querySelectorAll("#hotbar .hs").forEach(el=>{ const kb=el.querySelector("kbd");
      if(el.dataset.k==="weapon1"||el.dataset.k==="weapon2"){ const i=el.dataset.k==="weapon1"?0:1, s=S.slots[i], F=s&&FAMILIES.find(f=>f.f===s.fam); const img=el.querySelector("img"); const src=F?ICONS.weapons[F.f]:""; if(img.dataset.src!==src){ img.src=src; img.dataset.src=src; } img.style.display=F?"":"none"; el.classList.toggle("on",Player.sel<0&&i===(S.activeSlot||0)); el.classList.toggle("empty",!F); const rc=F?"rar-"+rarityOf(s):""; if(el._rc!==rc){ if(el._rc) el.classList.remove(el._rc); if(rc) el.classList.add(rc); el._rc=rc; } kb.textContent=Menu.keyName(S.keys[el.dataset.k]); }
      else if(el.dataset.q!=null){ const q=+el.dataset.q, c=Inventory.pouch[q], img=el.querySelector("img"); const src=c?ITEMICONS[c.id]:""; if(img.dataset.src!==src){ img.src=src; img.dataset.src=src; } img.style.display=c?"":"none"; el.querySelector("b").textContent=c&&c.n>1?c.n:""; el.classList.toggle("empty",!c); el.classList.toggle("on",Player.sel===q); const rq=c?"rar-"+rarityOf(c):""; if(el._rc!==rq){ if(el._rc) el.classList.remove(el._rc); if(rq) el.classList.add(rq); el._rc=rq; } el.classList.toggle("lock",q>=Inventory.pockets()); kb.textContent=Menu.keyName(S.keys["quick"+(q+1)]); }
      else { const img=el.querySelector("img"); if(!img.src) img.src=ITEMICONS.Bag; kb.textContent=Menu.keyName(S.keys.inventory); } }); },
  compass(){ const b=((-Player.yaw/DEG)%360+360)%360, px=4.6, names={0:"N",45:"NE",90:"E",135:"SE",180:"S",225:"SW",270:"W",315:"NW"};
    let h=""; for(let d=Math.ceil((b-80)/15)*15; d<=b+80; d+=15){ const dd=((d%360)+360)%360, x=(d-b)*px; const n=names[dd]; h+=`<span class="${n?"n":""}" style="left:${x}px;opacity:${1-Math.abs(d-b)/90}">${n||dd}</span>`; }
    $("compStrip").innerHTML=h; },
  // minimap: a top-down render of the real map, north-up, player arrow + cops
  minimap(){ const cv=$("minimap"), g=cv.getContext("2d"); if(!this.mapImg){ this.mapImg=World.minimapImage&&World.minimapImage(); if(!this.mapImg) return; }
    const M=this.mapImg, scale=M.ppm, view=70; const cx=(Player.pos.x-M.x0)*scale, cz=(Player.pos.z-M.z0)*scale;
    g.save(); g.fillStyle="#c8a77a"; g.fillRect(0,0,cv.width,cv.height); g.translate(cv.width/2,cv.height/2); const k=cv.width/(view*2*scale); g.scale(k,k);
    g.drawImage(M.canvas,-cx,-cz); g.restore();
    const toMap=(p)=>[cv.width/2+(p.x-Player.pos.x)*scale*k, cv.height/2+(p.z-Player.pos.z)*scale*k];
    g.fillStyle="#ff3b30"; for(const c of Mode.cops) if(c.alive){ const [x,y]=toMap(c.pos); g.beginPath(); g.arc(x,y,6,0,7); g.fill(); }
    for(const c of Mode.cars){ const [x,y]=toMap(c.g.position); g.fillStyle=c.v.police?"#3b8bff":"#e9e9e9"; g.fillRect(x-6,y-6,12,12); }
    g.save(); g.translate(cv.width/2,cv.height/2); g.rotate(-Player.yaw); g.fillStyle="#c9f24a"; g.strokeStyle="#2b3a12"; g.lineWidth=3; g.beginPath(); g.moveTo(0,-20); g.lineTo(13,14); g.lineTo(0,7); g.lineTo(-13,14); g.closePath(); g.stroke(); g.fill(); g.restore(); },
  toast(t){ const el=$("toast"); el.textContent=t; el.classList.remove("show"); void el.offsetWidth; el.classList.add("show"); },
  update(dt){
    const ws=Player.ws, W=Player.W, s=Stats.session;
    $("ammo").textContent=ws.ammo; $("reserve").textContent=Mode.limited?ws.reserve:"∞";
    $("hpBar").style.width=Player.hp+"%"; $("arBar").style.width=(Player.maxArmor?100*Player.armor/Player.maxArmor:0)+"%"; $("arBar").parentElement.style.display=Player.maxArmor?"":"none"; const pl=Inventory.vest?(ITEMS[Inventory.vest].plates||1):1; if(this._pl!==pl){ this._pl=pl; $("arBar").parentElement.style.setProperty("--pl",pl); $("arBar").parentElement.classList.toggle("seg",pl>1); } // one segment per armor plate, like Rob Run
    $("cash").firstChild.textContent = Mode.id==="survival"?`$${Survival.money}`:""; $("cash").style.display=Mode.id==="survival"?"":"none";
    this.hotbar(); this.compass(); this.minimap(); this.nameTags(); if(this._pn!==S.playerName){ this._pn=S.playerName; $("pName").textContent=pName(); } $("fpsN").textContent=Math.round(Game.fps);
    $("hbtn").style.display=Mode.id==="survival"?"none":""; $("hLabel").textContent="CREATIVE"; $("hKey").textContent=Menu.keyName(S.keys.creative);
    const u=Inventory.useT>0; $("useBar").style.display=u?"block":"none"; if(u){ $("useName").textContent=Inventory.useItem.name.toUpperCase(); $("useFill").style.width=(100*(1-Inventory.useT/Inventory.useDur))+"%"; }
    if(this.flashT>0){ this.flashT-=dt; $("flashOv").style.opacity=Math.min(1,this.flashT/1.2); } else $("flashOv").style.opacity=0;
    const acc=s.shots?(100*s.hits/s.shots).toFixed(1):"0.0", ttk=s.ttk.length?(s.ttk.reduce((a,b)=>a+b,0)/s.ttk.length*1000).toFixed(0)+" ms":"—";
    $("stats").innerHTML=`<div><span>ACCURACY</span><b>${acc}%</b></div><div><span>HEADSHOTS</span><b>${s.heads}</b></div><div><span>KILLS</span><b>${s.kills}</b></div><div><span>AVG TTK</span><b>${ttk}</b></div>`+(Mode.id==="range"&&RangeCfg.timed?`<div><span>SCORE</span><b>${s.score}</b></div>`:"");
    $("timer").textContent = Mode.id==="range"&&RangeCfg.timed ? Mode.timer.toFixed(1) : "";
    if(ws.reloading>0){ $("reload").style.opacity=1; $("reloadBar").style.width=(100*(1-ws.reloading/ws.reloadDur))+"%"; } else $("reload").style.opacity=0;
    if(this.hitT>0){ this.hitT-=dt; if(this.hitT<=0) $("hit").style.opacity=0; }
    // crosshair from Rob Run spread values
    const fp=Player.fpMode()&&Player.adsT>0.6, K=innerHeight/1080, len=15*K, th=Math.max(1.5,2*K), [t,b,l,r,dot]=this.xh; /* Rob Run HUD CrossPointer: 4x16 lines starting 16 px out, 5 px dot, at 1080p */
    // bloom: the gap is the real bullet cone projected to the screen; recoil: the crosshair rides the Rob Run SpriteRecoil pattern
    const cone=(S.dynSpread===false?Player.W.spread.MinHipSpreadCrossPointerOffset:Player.spreadNow())*0.25*DEG, spOff=(S.dynSpread===false?Player.W.spread.MinHipSpreadCrossPointerOffset:Player.spreadNow()), gap=16*K+spOff*16*K+Math.max(0, (0*Math.tan(cone)+(S.dynSpread===false?0:Math.tan(Player.ws.kick||0)))/Math.tan(camera.fov*DEG/2)*innerHeight/2), n=Player.aimNDC();
    const xh=$("xh"); xh.style.left=((n.x+1)/2*innerWidth)+"px"; xh.style.top=((1-n.y)/2*innerHeight)+"px";
    Object.assign(t.style,{height:len+"px",width:th+"px",left:(-th/2)+"px",top:(-gap-len)+"px"}); Object.assign(b.style,{height:len+"px",width:th+"px",left:(-th/2)+"px",top:gap+"px"}); Object.assign(l.style,{width:len+"px",height:th+"px",top:(-th/2)+"px",left:(-gap-len)+"px"}); Object.assign(r.style,{width:len+"px",height:th+"px",top:(-th/2)+"px",left:gap+"px"}); { const ds=Math.max(2.5,3*K); Object.assign(dot.style,{width:ds+"px",height:ds+"px",left:(-ds/2)+"px",top:(-ds/2)+"px"}); }
    // Rob Run turns the crosshair red while it sits on a live enemy
    if(!this._ot||Game.time-this._ot>0.05){ this._ot=Game.time; let on=false; if(Game.inMatch&&!Inv.shown){ const o=camera.getWorldPosition(V3()), d=camera.getWorldDirection(V3()); const h=Combat.cast(o,d,Math.max(120,(Player.W.stats.range||60)*3)); on=!!(h&&h.target&&h.target.alive!==false); } this._onEnemy=on; }
    const xc=this._onEnemy?"#ff2a2a":S.crosshairColor;
    [t,b,l,r].forEach(e=>{ e.style.display=(fp||Player.sprint)?"none":"block"; e.style.background=xc; }); dot.style.display=fp&&!Player.sight.optic?"block":(fp?"none":"block"); dot.style.background=xc;
    $("redDot").style.display = fp && Player.sight.optic ? "block":"none";
    $("resumeHint").style.display="none";
    const am=Player.fpMode()?"fp":"tp"; if(this._am!==am){ this._am=am; $("aimIcon").src=HUDICONS[am==="fp"?"Aim_Foresight":"Aim_Shoulder"]; } $("aimMode").querySelector("kbd").textContent=Menu.keyName(S.keys.aimMode); $("aimMode").querySelector("kbd").style.display=S.keyMarkers?"":"none"; $("redDot").style.left=xh.style.left; $("redDot").style.top=xh.style.top;
    $("lowhp").style.opacity = Mode.id==="survival" ? clamp((60-Player.hp)/60,0,0.85) : 0;
    $("fps").textContent = S.showFps ? Math.round(Game.fps)+" FPS" : "";
  },
};

const Menu = {
  screen:"main",
  show(screen){ this.screen=screen||this.screen; $("menu").classList.remove("hide"); $("hud").classList.add("dim"); ["main","play","loadout","settings","stats","results","armory","pause","quit"].forEach(s=>$("scr_"+s).style.display=s===this.screen?"flex":"none"); this["render_"+this.screen]&&this["render_"+this.screen](); },
  hide(){ $("menu").classList.add("hide"); $("hud").classList.remove("dim"); },
  render_main(){},
  // where Esc / BACK goes from each screen
  back(){ const s=this.screen, inM=Game.inMatch;
    if(s==="pause"||s==="armory"){ this.hide(); lockPointer(); return; }
    if(s==="quit"){ this.show(this._quitFrom||"main"); return; }
    if(s==="settings"){ if(this.readSettings(true)){ location.reload(); return; } }
    if(["play","loadout","settings","stats"].includes(s)) this.show(inM?"pause":"main"); },
  render_play(){
    const r=RangeCfg, v=VehCfg;
    // in a match: only the current mode's card, and the start button becomes APPLY & RESTART
    const ids=["range","vehicles","survival","drills"], btn={range:"btnRange",vehicles:"btnVeh",survival:"btnSurv",drills:"btnDrill"}, lbl={range:"START RANGE",vehicles:"START VEHICLES",survival:"START SURVIVAL",drills:"START DRILL"};
    ids.forEach(id=>{ $(btn[id]).textContent=Game.inMatch?"APPLY & RESTART":lbl[id]; document.querySelector(`#playTabs [data-ptab=${id}]`).style.display=(!Game.inMatch||id===Mode.id)?"":"none"; });
    this.playTab(Game.inMatch?Mode.id:(this._ptab||"range"));
    $("rMove").innerHTML=Object.entries(BOT_MOVES).map(([k,m])=>`<option value="${k}" ${r.move===k?"selected":""}>${m.name}</option>`).join("");
    $("rSpd").value=r.speed||"game"; $("rPer").value=r.perDist; $("rTimed").checked=r.timed; $("rAmmo").value=r.ammo||"inf"; $("rCover").checked=r.cover!==false; $("rDur").value=r.duration;
    this.togs("rDistT",RANGE_DISTS.map(d=>[d,d+" m"]),r.distances,true); this.togs("rArmT",ARMOR_TIERS.map(t=>[t.id,t.name]),[r.armorTier||"none"],false);
    $("vVeh").innerHTML=`<option value="random">Random traffic</option>`+VEHICLES.map(x=>`<option value="${x.id}" ${v.veh===x.id?"selected":""}>${x.name} — ${x.kmh} km/h</option>`).join("");
    $("vMode").value=v.speedMode==="custom"?"custom":"random"; $("vVal").value=v.speedVal||80; $("vDir").value=v.dir; $("vOcc").value=v.occ; $("vRoute").value=v.route||"pass"; $("vMax").value=v.maxCars||2; $("vAmmo").value=v.ammo||"inf"; $("vCover").checked=v.cover!==false; $("vHeli").checked=!!v.heli; $("vHeliPct").value=v.heliPct||50; $("vHeliRow").style.display=v.heli?"":"none"; $("vHeli").onchange=()=>{ $("vHeliRow").style.display=$("vHeli").checked?"":"none"; }; { const o=$("vHeliPct").nextElementSibling; if(o) o.textContent=$("vHeliPct").value+"%"; $("vHeliPct").oninput=()=>{ if(o) o.textContent=$("vHeliPct").value+"%"; }; }
    this.togs("vDistT",VEH_DISTS.map(d=>[d,d+" m"]),v.dists||[40],true); $("vValRow").style.display=$("vMode").value==="custom"?"":"none";
    $("dKind").value=DrillCfg.drill; $("dDur").value=DrillCfg.duration; this.drillInfo();
    const s=SurvCfg; $("sMap").value=s.map||"salecenter"; $("sDiff").value=s.diff||"normal"; $("sWave").value=s.startWave||1; $("sCreative").checked=!!s.creative; $("sCops").checked=s.cops!==false; $("sFF").checked=!!s.ff; this.survOpts(); $("netStatus").textContent=Net.on()?(Net.isHost()?`Hosting · code ${Net.code}`:`Playing in ${Net.code}`):"";
    document.querySelectorAll("#scr_play .sld input").forEach(i=>i.nextElementSibling.textContent=i.value);
    $("survBest").textContent = Profile.survival.best ? `Best: wave ${Profile.survival.best}` : "No runs yet"; this.syncArrows();
  },
  playTab(id){ if(!Game.inMatch) this._ptab=id; const btn={range:"btnRange",vehicles:"btnVeh",survival:"btnSurv",drills:"btnDrill"};
    document.querySelectorAll("#playTabs button").forEach(b=>b.classList.toggle("on",b.dataset.ptab===id)); ["range","vehicles","survival","drills"].forEach(x=>{ $("ptab_"+x).style.display=x===id?"":"none"; $(btn[x]).style.display=x===id?"block":"none"; }); },
  // Rob Run style toggle buttons (multi = several on, else exactly one)
  togs(id,opts,on,multi){ const el=$(id); el.dataset.multi=multi?1:""; el.innerHTML=opts.map(([v,t])=>`<button type="button" data-v="${v}" class="${on.map(String).includes(String(v))?"on":""}">${t}</button>`).join("");
    el.querySelectorAll("button").forEach(b=>b.onclick=()=>{ if(multi){ b.classList.toggle("on"); if(!el.querySelector(".on")) b.classList.add("on"); } else el.querySelectorAll("button").forEach(x=>x.classList.toggle("on",x===b)); }); },
  togVal(id){ return [...$(id).querySelectorAll("button.on")].map(b=>b.dataset.v); },
  drillInfo(){ const k=$("dKind").value; $("drillDesc").textContent=DRILLS[k].desc; const b=(Profile.drills||{})[`drill_${k}_${$("dDur").value}`]; $("drillBest").textContent=b?`Best: ${b}`:"No score yet"; },
  readPlay(){ DrillCfg.drill=$("dKind").value; DrillCfg.duration=+$("dDur").value; Store.save("drillcfg",DrillCfg); const r=RangeCfg; r.move=$("rMove").value; r.speed=$("rSpd").value; r.distances=this.togVal("rDistT").map(Number); if(!r.distances.length) r.distances=[25]; r.perDist=+$("rPer").value; r.hp=100; r.armorTier=this.togVal("rArmT")[0]||"none"; r.timed=$("rTimed").checked; r.ammo=$("rAmmo").value; r.cover=$("rCover").checked; r.duration=+$("rDur").value; Store.save("rangecfg",r);
    const v=VehCfg; v.veh=$("vVeh").value; v.speedMode=$("vMode").value; v.speedVal=+$("vVal").value; v.dists=this.togVal("vDistT").map(Number); if(!v.dists.length) v.dists=[40]; v.dir=$("vDir").value; v.occ=$("vOcc").value; v.route=$("vRoute").value; v.heli=$("vHeli").checked; v.heliPct=+$("vHeliPct").value; v.maxCars=+$("vMax").value; v.ammo=$("vAmmo").value; v.cover=$("vCover").checked; Store.save("vehcfg",v);
    const s=SurvCfg; s.map=$("sMap").value; s.diff=$("sDiff").value; s.startWave=+$("sWave").value; s.creative=$("sCreative").checked; s.cops=$("sCops").checked; s.ff=$("sFF").checked; Store.save("survcfg",s); },
  survOpts(){ const on=$("sCreative").checked; $("sCopsRow").classList.toggle("off",!on); $("sCops").disabled=!on; if(!on) $("sCops").checked=true; },
  render_loadout(){
    // Rob Run carries a primary (slot 1) and a pistol (slot 2) at the same time
    const slotOf=f=>FAMILIES.find(x=>x.f===f).cls==="Pistol"?1:0;
    if(!S.slots[1]||!S.slots[1].fam) S.slots[1]={fam:"dp_9",mk:1};
    const sel=this._ld||S.slots[S.activeSlot||0]||S.slots[0];
    const card=f=>{ const si=slotOf(f.f), cur=S.slots[si], on=cur&&cur.fam===f.f, ms=mksOf(f.f), mk=on?cur.mk:ms[0], w=weaponOf(f.f,mk);
      return `<div class="wc rar-${rarityOf({fam:f.f})} ${on?"on":""} ${sel.fam===f.f?"look":""}" data-f="${f.f}">${on?`<i class="slotTag">${si?"SECONDARY":"PRIMARY"}</i>`:""}<img src="${ICONS.weapons[f.f]}"><div class="wn">${f.name}</div><div class="mk">${[1,2,3].map(m=>`<button data-f="${f.f}" data-mk="${m}" class="${on&&mk===m?"on":""}" ${weaponOf(f.f,m)?"":"disabled"}>MK${m}</button>`).join("")}</div><div class="ws">${w.stats.dmg}/${w.stats.head} · ${w.stats.rpm} RPM · ${w.stats.mag} RDS</div></div>`; };
    $("ars").innerHTML=FAMILIES.filter(f=>f.cls==="Assault Rifle").map(card).join(""); $("others").innerHTML=FAMILIES.filter(f=>f.cls==="LMG"||f.cls==="Marksman").map(card).join(""); $("pistols").innerHTML=FAMILIES.filter(f=>f.cls==="Pistol").map(card).join(""); $("smgs").innerHTML=FAMILIES.filter(f=>f.cls==="SMG").map(card).join("");
    document.querySelectorAll(".wc").forEach(el=>el.onclick=e=>{ const f=el.dataset.f, si=slotOf(f), cur=S.slots[si], b=e.target.closest("button[data-mk]");
      const mk=b?+b.dataset.mk:(cur&&cur.fam===f?cur.mk:mksOf(f)[0]); Player.setSlot(si,f,mk); this._ld={fam:f,mk}; this.render_loadout(); });
    const F=FAMILIES.find(x=>x.f===sel.fam), W=weaponOf(sel.fam,sel.mk)||weaponOf(sel.fam,mksOf(sel.fam)[0]), r=W.recoil, sp=W.spread, ps=Profile.weapons[W.id]||{shots:0,hits:0,heads:0,kills:0};
    const rc=F.rel[sel.mk===3?1:0], rdur=CF.clips[rc]?CF.clips[rc].duration:2.3, nm=fam=>(FAMILIES.find(x=>x.f===fam)||{name:"—"}).name;
    $("winfo").innerHTML=`<div class="ldSlots"><div><span>PRIMARY</span><b>${nm(S.slots[0]&&S.slots[0].fam)} MK${S.slots[0]?S.slots[0].mk:""}</b></div><div><span>SECONDARY</span><b>${nm(S.slots[1]&&S.slots[1].fam)} MK${S.slots[1]?S.slots[1].mk:""}</b></div></div>
      <div class="big">${F.name} <b>MK${+W.id.slice(-1)}</b></div><div class="grid">
      <span>Damage</span><b>${W.stats.dmg} body / ${W.stats.head} head</b><span>Fire rate</span><b>${W.stats.rpm} RPM · ${W.auto?"auto":"semi"}</b><span>Magazine</span><b>${W.stats.mag}</b>
      <span>Full-damage range</span><b>${W.stats.range} m</b><span>Reload</span><b>${rdur.toFixed(2)} s</b><span>Aim FOV</span><b>${W.aimFov}°</b>
      <span>Recoil</span><b>${r.Offsets.length}-shot pattern · recovers after ${r.DecayStartDelay.toFixed(2)} s</b><span>Spread hip / aim</span><b>${sp.MinHipSpreadCrossPointerOffset}–${sp.MaxHipSpreadCrossPointerOffset} / ${sp.MinAimSpreadCrossPointerOffset}–${sp.MaxAimSpreadCrossPointerOffset}</b>
      <span>Shots to kill</span><b>${Math.ceil(MAX_HP/W.stats.dmg)} body · ${Math.ceil(MAX_HP/W.stats.head)} head</b>
      <span>Your accuracy</span><b>${ps.shots?(100*ps.hits/ps.shots).toFixed(1):"—"}% · ${ps.kills} kills</b></div>`;
    this.drawPattern($("pat"), r); },
  /* Rob Run's SpriteRecoil pattern: shot-by-shot climb drawn from the gun's own offsets */
  drawPattern(cv, r){ const g=cv.getContext("2d"); g.clearRect(0,0,cv.width,cv.height); const pts=[[0,0]]; let x=0,y=0; for(const o of r.Offsets){x+=o[0];y+=o[1];pts.push([x,y]);}
    const maxY=Math.max(0.05,...pts.map(p=>-p[1])), maxX=Math.max(0.02,...pts.map(p=>Math.abs(p[0]))), sc=Math.min((cv.height-30)/maxY,(cv.width/2-14)/maxX);
    g.strokeStyle="rgba(255,255,255,.12)"; g.beginPath(); g.moveTo(cv.width/2,0); g.lineTo(cv.width/2,cv.height); g.stroke();
    g.strokeStyle="#c6f135"; g.lineWidth=2; g.beginPath(); pts.forEach((p,i)=>{ const px=cv.width/2+p[0]*sc, py=cv.height-14+p[1]*sc; i?g.lineTo(px,py):g.moveTo(px,py); }); g.stroke();
    g.fillStyle="#fff"; pts.forEach((p,i)=>{ if(i){ g.beginPath(); g.arc(cv.width/2+p[0]*sc,cv.height-14+p[1]*sc,2,0,7); g.fill(); } });
    g.fillStyle="rgba(255,255,255,.55)"; g.font="11px Roboto"; g.fillText(`climb ${(maxY/DEG).toFixed(1)}° / ${r.Offsets.length} shots`,6,13);
  },
  render_settings(){
    document.querySelectorAll("#scr_settings [data-s]").forEach(el=>{ const v=S[el.dataset.s]; if(el.type==="checkbox") el.checked=!!v; else el.value=v??""; const o=el.parentElement.querySelector("output"); if(o) o.textContent=(+el.value).toFixed(2); });
    this.syncArrows(); $("fsChk").checked=!!document.fullscreenElement;
    this.renderBinds(); },
  readSettings(quiet){
    let reload=false;
    document.querySelectorAll("#scr_settings [data-s]").forEach(el=>{ const k=el.dataset.s; let v=el.type==="checkbox"?el.checked:(el.type==="range"?+el.value:el.value); if(k==="shoulderSide") v=+v;
      if(k==="quality"&&v!==S.quality) reload=true; S[k]=v; const o=el.parentElement.querySelector("output"); if(o) o.textContent=(+el.value).toFixed(2); });
    saveSettings(); if(Audio_.master) Audio_.master.gain.value=S.volume; applyRenderScale(); Player.shoulder=S.shoulderSide||1; return reload; },
  BINDS:[["MOVEMENT",[["forward","Move Forward"],["backward","Move Backward"],["left","Move Left"],["right","Move Right"],["jump","Jump"],["sprint","Sprint"],["crouch","Crouch"]]],
         ["BATTLE",[["fire","Attack/Shoot"],["aim","Aim"],["reload","Reload"],["weapon1","Weapon Slot 1"],["weapon2","Weapon Slot 2"],["quick1","Quick Slot 1"],["quick2","Quick Slot 2"],["quick3","Quick Slot 3"],["quick4","Quick Slot 4"],["aimMode","Aim Mode"],["shoulder","Change Shoulder"]]],
         ["OTHER",[["inventory","Open Inventory"],["creative","Creative Menu"],["interact","Interact / Trade"]]],
         ["TRAINER",[["mk","Switch weapon Mk"],["shop","Armory (Survival)"]]]],
  keyName(c){ if(!c) return "Empty"; const m={Mouse0:"LMB",Mouse1:"MMB",Mouse2:"RMB",Mouse3:"Mouse 4",Mouse4:"Mouse 5",Space:"Space",ShiftLeft:"L-Shift",ShiftRight:"R-Shift",ControlLeft:"L-Ctrl",ControlRight:"R-Ctrl",AltLeft:"L-Alt",Tab:"Tab",CapsLock:"Caps"}; return m[c]||c.replace(/^Key|^Digit/,""); },
  // Rob Run arrow selectors: ‹ value › over a hidden <select>
  syncArrows(){ document.querySelectorAll(".arr").forEach(a=>{ const s=a.querySelector("select"); a.querySelector("b").textContent=s.options[s.selectedIndex]?s.options[s.selectedIndex].text:""; }); },
  wireArrows(){ document.querySelectorAll(".arr").forEach(a=>{ const s=a.querySelector("select"); const step=d=>{ s.selectedIndex=(s.selectedIndex+d+s.options.length)%s.options.length; s.dispatchEvent(new Event("change")); this.syncArrows(); };
      a.querySelector(".al").onclick=()=>step(-1); a.querySelector(".ar").onclick=()=>step(1); }); },
  // R — DEFAULT: reset the settings on the open tab
  defaults(){ const tab=document.querySelector("#setTabs button.on").dataset.tab; document.querySelectorAll("#tab_"+tab+" [data-s]").forEach(el=>{ const k=el.dataset.s; if(k in DEF_SETTINGS) S[k]=structuredClone(DEF_SETTINGS[k]); else if(k==="playerName") S[k]="Player"; else if(k==="shoulderSide") S[k]=1; else if(k==="keyMarkers") S[k]=true; else if(k==="renderScale") S[k]=1; });
    if(tab==="controls") S.keys=Object.assign({},DEF_SETTINGS.keys); saveSettings(); this.render_settings(); this.readSettings(true); },
  render_pause(){ $("pmName").textContent=pName(); $("pmMode").textContent={range:"FIRING RANGE",vehicles:"VEHICLE RANGE",survival:"SURVIVAL"}[Mode.id]||""; $("pmInvL").textContent=Mode.id==="survival"?"SHOP":"CREATIVE"; },
  renderBinds(){ $("bindList").innerHTML=this.BINDS.map(([g,rows])=>`<h3>${g==="BATTLE"?"COMBAT":g}</h3>`+rows.map(([k,l])=>`<div class="srow"><span>${l}</span><button class="kb" data-k="${k}">${this.keyName(S.keys[k])}</button></div>`).join("")).join("");
    document.querySelectorAll("#bindList .kb").forEach(b=>b.onclick=(e)=>{ e.stopPropagation(); this._binding=b.dataset.k; $("bindAction").textContent=b.parentElement.querySelector("span").textContent.trim(); setTimeout(()=>$("bindModal").style.display="flex",0); }); },
  finishBind(code){ const k=this._binding; this._binding=null; $("bindModal").style.display="none"; if(!k||code==="Escape") return;
    const other=Object.keys(S.keys).find(a=>a!==k&&S.keys[a]===code); if(other) S.keys[other]=S.keys[k]; // swap on conflict, like Rob Run's "already assigned — reset?"
    S.keys[k]=code; saveSettings(); this.renderBinds(); },
  render_stats(){
    const t=Profile.totals; const rows=Object.entries(Profile.weapons).filter(([,w])=>w.shots>0).sort((a,b)=>b[1].kills-a[1].kills).map(([id,w])=>{ const fam=id.replace(/_m_\d$/,""), F=FAMILIES.find(f=>f.f===fam); return `<tr><td>${F?F.name:id} MK${id.slice(-1)}</td><td>${w.shots}</td><td>${(100*w.hits/w.shots).toFixed(1)}%</td><td>${w.hits?(100*w.heads/w.hits).toFixed(1):0}%</td><td>${w.kills}</td></tr>`; }).join("");
    const bests=Object.entries(Profile.bests).sort((a,b)=>b[1]-a[1]).slice(0,12).map(([k,v])=>{ const p=k.split("_"); return `<tr><td>${BOT_MOVES[p[1]]?.name||p[1]}</td><td>${p[2]} m</td><td>${(FAMILIES.find(f=>k.includes(f.f))||{name:"?"}).name} MK${p[p.length-1]}</td><td><b>${v}</b></td></tr>`; }).join("");
    $("statsBody").innerHTML=`<div class="kpis"><div><b>${t.kills}</b><span>KILLS</span></div><div><b>${t.shots?(100*t.hits/t.shots).toFixed(1):0}%</b><span>ACCURACY</span></div><div><b>${t.hits?(100*t.heads/t.hits).toFixed(1):0}%</b><span>HEADSHOT RATE</span></div><div><b>${Profile.survival.best||0}</b><span>BEST WAVE</span></div></div>
      <h3>Per weapon</h3><table><tr><th>Weapon</th><th>Shots</th><th>Accuracy</th><th>HS rate</th><th>Kills</th></tr>${rows||"<tr><td colspan=5>No shots yet</td></tr>"}</table>
      <h3>Challenge bests</h3><table><tr><th>Bots</th><th>Distances</th><th>Weapon</th><th>Score</th></tr>${bests||"<tr><td colspan=4>No challenges yet</td></tr>"}</table>`;
  },
  results(r){ this._results=r; HUD.copMarkers(false); HUD.vanMarker&&HUD.vanMarker(false); Audio_.hush(true); $("btnResDrills").style.display=Mode.id==="drills"?"":"none"; Input.locked&&document.exitPointerLock(); this.show("results");
    $("resTitle").textContent=r.title; $("resScore").textContent=r.score; $("resPb").textContent=r.pb?"NEW PERSONAL BEST":(r.prev?`Best: ${r.prev}`:""); $("resRows").innerHTML=r.rows.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join(""); },
  render_armory(){
    $("cashNow").textContent=`$${Survival.money}`;
    $("armoryList").innerHTML=ARMORY.map(it=>{ const owned=it.fam&&it.fam===S.loadout.fam&&it.mk===S.loadout.mk; return `<button class="ai ${owned?"own":""}" data-id="${it.id}" ${Survival.money<it.cost||owned?"disabled":""}>${it.fam?`<img src="${ICONS.weapons[it.fam]}">`:""}<span>${it.name}</span><b>$${it.cost}</b></button>`; }).join("");
    document.querySelectorAll(".ai").forEach(b=>b.onclick=()=>{ const it=ARMORY.find(x=>x.id===b.dataset.id); if(Survival.money>=it.cost){ Survival.money-=it.cost; it.buy(); this.render_armory(); } });
  },
};

/* ---------- Rob Run inventory: CREATIVE (ranges) / SHOP (survival) · BAG · EQUIPMENT · POUCH ---------- */
const Inv = { shown:false, cat:"weapons", sel:0, mkSel:{}, drag:null,
  shopMode(){ return Mode.id==="survival"&&!(Survival.cfg&&Survival.cfg.creative); },
  shopOpen(){ return Mode.id==="survival" && Survival.state==="intermission"; },
  open(focusCreative){ if(!Game.inMatch) return; this.shown=true; if(Input.locked) document.exitPointerLock(); $("inv").style.display="flex"; $("inv").style.zoom=Math.min(1,(innerHeight-30)/950,(innerWidth-20)/1340); $("hud").classList.add("invopen"); this.render(); },
  close(relock){ if(!this.shown) return; this.shown=false; if(typeof Loot!=="undefined") Loot.open=null; $("inv").style.display="none"; $("hud").classList.remove("invopen"); if(!Game.inMatch) return; if(relock) lockPointer(()=>{}); else if(!arguments[1]) Menu.show("pause"); },
  toggle(){ this.shown?this.close(false):this.open(); },
  tick(){ if(this.shopMode()){ $("shopTime").textContent=Survival.state==="intermission"?`Next wave in ${Math.max(0,Math.ceil(Survival.t))}s`:`Wave ${Survival.wave} — shop opens between waves`; $("bagMoney").textContent=`$${Survival.money}`; } },
  icon(id){ return ITEMICONS[id]; },
  price(e){ return e.fam? gunPrice(FAMILIES.find(f=>f.f===e.fam), e.mk) : ITEMS[e.id].price; },
  // pay in survival (only between waves); free in the ranges
  pay(e){ if(!this.shopMode()) return true; if(!this.shopOpen()){ HUD.toast("The shop opens between waves"); return false; } const p=this.price(e); if(Survival.money<p){ HUD.toast("Not enough cash"); return false; } Survival.money-=p; Audio_.tick("kill"); return true; },
  // creative/shop entry → wherever it belongs (or the exact drop target)
  give(e, target){
    if(e.fam){ const slot=FAMILIES.find(f=>f.f===e.fam).cls==="Pistol"?1:0; /* primary in 1, pistol in 2 */ const old=S.slots[slot], own=old&&old.fam===e.fam&&old.mk===e.mk; if(own) return;
      const keep=this.shopMode(), os=keep&&old&&old.fam?Inventory.sizeOf(old):null, free=os?Inventory.freeSpot(os[0],os[1]):-1; /* creative: just swap the gun; survival shop: the old one goes in your bag */ if(os&&free<0){ HUD.toast("No room in your bag"); return; } if(!this.pay(e)) return;
      if(os) Inventory.cells[free]={fam:old.fam,mk:old.mk,n:1}; /* the gun you had goes into your bag */
      Player.setSlot(slot,e.fam,e.mk); if(this.shopMode()){ const F=FAMILIES.find(f=>f.f===e.fam), w=weaponOf(e.fam,e.mk); if(F&&w) Inventory.giveAmmo(F.cls,w.stats.mag*3); } return this.render(); }
    const it=ITEMS[e.id];
    if(["vest","bag","belt"].includes(it.type)){ if(!this.pay(e)) return; if(target&&target.startsWith("c")){ if(!Inventory.place({id:e.id,n:1},+target.slice(1))) Inventory.place({id:e.id,n:1}); } else Inventory.equip(e.id); return this.render(); }
    if(it.type==="ammo" && !target){ if(!this.pay(e)) return; Inventory.add(e.id,it.add); return this.render(); }
    if(!this.pay(e)) return; const n=this.shopMode()?1:(it.stack||1);
    if(target){ const [arr,i]=target[0]==="p"?[Inventory.pouch,+target.slice(1)]:[Inventory.cells,+target.slice(1)]; const c=arr[i]; if(c&&c.id===e.id) c.n=Math.min(it.stack||1,c.n+n); else if(!c) arr[i]={id:e.id,n}; else Inventory.add(e.id,n); }
    else if(!Inventory.add(e.id,n)) HUD.toast("Bag is full");
    this.render(); },
  render(){
    const shop=this.shopMode(), lootB=shop&&Loot.open;
    $("crePanel").style.display=shop&&!lootB&&!(Van.near&&Survival.state==="intermission")?"none":"";
    $("creTitle").textContent=shop?"BUYER":"CREATIVE"; $("creSub").textContent=shop?"":"Drag anything into your inventory"; $("shopFoot").style.display=shop?"flex":"none"; $("bagMoney").textContent=shop?`$${Survival.money}`:"$∞"; this.tick();
    $("creCats").innerHTML=CREATIVE_CATS.map(([k,l])=>`<button data-c="${k}" class="${this.cat===k?"on":""}">${l}</button>`).join("");
    document.querySelectorAll("#creCats button").forEach(b=>b.onclick=()=>{ this.cat=b.dataset.c; this.render(); });
    if(lootB){ /* a cop's bag: click an item to take it */
      $("creTitle").textContent="BAG"; $("creSub").innerHTML=`<button id="lootAll" class="btn">TAKE ALL</button>`; $("creCats").innerHTML=""; $("shopFoot").style.display="none";
      const nm=it=>it.fam?FAMILIES.find(f=>f.f===it.fam).name:ITEMS[it.id].name, ic=it=>it.fam?ICONS.weapons[it.fam]:this.icon(it.id);
      $("creGrid").innerHTML=lootB.items.map((it,i)=>`<div class="cc rar-${rarityOf(it)}" data-i="${i}"><img src="${ic(it)}"><div class="cn">${nm(it)}</div>${it.n>1?`<div class="cs">x${it.n}</div>`:""}</div>`).join("")||`<div class="cs" style="padding:20px">Empty</div>`;
      document.querySelectorAll("#creGrid .cc").forEach(el=>{ el.onclick=()=>{ Loot.take(lootB,+el.dataset.i); this.render(); }; el.onmouseenter=()=>{ const it=lootB.items[+el.dataset.i]; if(it) this.info(it.fam?{fam:it.fam,mk:it.mk}:{id:it.id}); }; });
      $("lootAll").onclick=()=>{ Loot.takeAll(lootB); this.render(); };
    }
    // creative / shop grid
    let cards=[]; if(!lootB){
    if(this.cat==="weapons") cards=FAMILIES.map(f=>{ const ms=mksOf(f.f), mk=this.mkSel[f.f]||ms[ms.length-1]; return {e:{fam:f.f,mk}, html:`<img src="${ICONS.weapons[f.f]}"><div class="cn">${f.name}</div><div class="imk">${[1,2,3].map(m=>`<button data-m="${m}" class="${m===mk?"on":""}" ${weaponOf(f.f,m)?"":"disabled"}>MK${m}</button>`).join("")}</div>`, price:gunPrice(f,mk)}; });
    else cards=Object.values(ITEMS).filter(it=>it.type===this.cat).map(it=>({e:{id:it.id}, html:`<img src="${this.icon(it.id)}"><div class="cn">${it.name}</div>${it.armor&&it.type==="vest"?`<div class="cs">${it.armor} armor</div>`:it.rows?`<div class="cs">${it.rows*6} slots</div>`:it.pockets?`<div class="cs">${it.pockets} pocket${it.pockets>1?"s":""}</div>`:""}`, price:it.price}));
    $("creGrid").innerHTML=cards.map((c,i)=>`<div class="cc rar-${rarityOf(c.e)}" draggable="true" data-i="${i}">${c.html}${shop?`<div class="pr ${Survival.money<c.price?"poor":""}">$${c.price}</div>`:""}</div>`).join("");
    document.querySelectorAll("#creGrid .cc").forEach(el=>{ const c=cards[+el.dataset.i];
      el.querySelectorAll(".imk button").forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); this.mkSel[c.e.fam]=+b.dataset.m; this.render(); });
      el.onclick=()=>{ const e={...c.e}; if(e.fam) e.mk=this.mkSel[e.fam]||e.mk; this.give(e); };
      el.ondragstart=ev=>{ const e={...c.e}; if(e.fam) e.mk=this.mkSel[e.fam]||e.mk; this.drag={from:"cre", e}; ev.dataTransfer.setData("text","x"); };
      el.onmouseenter=()=>this.info(c.e); }); }
    // bag grid (6 x 9, rows beyond the bag size are locked)
    const open=Inventory.bagRows()*6;
    { const cov=new Set(); Inventory.cells.forEach((c,i)=>{ if(!c) return; const [w,h]=Inventory.sizeOf(c); for(let y=0;y<h;y++) for(let x=0;x<w;x++) if(x||y) cov.add(i+y*6+x); });
      const pos=i=>`grid-column:${i%6+1};grid-row:${Math.floor(i/6)+1};`;
      $("bagGrid").innerHTML=Inventory.cells.map((c,i)=>{ if(i>=open) return `<div class="bc lock" style="${pos(i)}"></div>`; if(cov.has(i)) return ""; if(!c) return `<div class="bc" style="${pos(i)}" data-t="c${i}"></div>`;
        const [w,h]=Inventory.sizeOf(c); return `<div class="bc it rar-${rarityOf(c)}" style="grid-column:${i%6+1} / span ${w};grid-row:${Math.floor(i/6)+1} / span ${h};" data-t="c${i}" draggable="true">${c.fam?`<img class="wpn" src="${ICONS.weapons[c.fam]}"><span class="mk">MK${c.mk}</span>`:`<img src="${this.icon(c.id)}">${c.n>1?`<b>${c.n}</b>`:""}`}</div>`; }).join(""); }
    // equipment
    const eqHtml=(k)=>{ if(k==="w0"||k==="w1"){ const s=S.slots[+k[1]], F=s&&FAMILIES.find(f=>f.f===s.fam); return F?`<img class="wpn" src="${ICONS.weapons[F.f]}"><span class="mk">MK${s.mk}</span><span class="k">${+k[1]+1}</span>`:`<img class="ghost" src="${HUDICONS.Equip_Weapon}"><span class="k">${+k[1]+1}</span>`; }
      const id=Inventory[k], ghost={vest:"Equip_TacticalVest",bag:"Equip_Backpack",belt:"Equip_Belt"}[k]; return id?`<img src="${this.icon(id)}">`:`<img class="ghost" src="${ITEMICONS[ghost]}">`; };
    document.querySelectorAll("#eqPanel .eq").forEach(el=>{ el.innerHTML=eqHtml(el.dataset.eq); const k=el.dataset.eq, s=(k==="w0"||k==="w1")?S.slots[+k[1]]:null, id=s?null:Inventory[k]; el.className=el.className.replace(/ ?rar-\w+/g,""); if(s&&s.fam) el.classList.add("rar-"+rarityOf(s)); else if(id) el.classList.add("rar-"+rarityOf({id})); el.dataset.t=el.dataset.eq; el.classList.toggle("sel",el.dataset.eq==="w"+this.sel); });
    $("pouchGrid").innerHTML=[0,1,2,3].map(i=>{ const c=Inventory.pouch[i]; return i>=Inventory.pockets()?`<div class="bc lock"></div>`:`<div class="bc ${c?"rar-"+rarityOf(c):""}" data-t="p${i}" ${c?'draggable="true"':""}>${c?`<img src="${this.icon(c.id)}">${c.n>1?`<b>${c.n}</b>`:""}`:""}<span class="qk">${Menu.keyName(S.keys["quick"+(i+1)])}</span></div>`; }).join("");
    this.wire(); },
  cellRef(t){ if(!t) return null; if(t[0]==="c") return [Inventory.cells,+t.slice(1)]; if(t[0]==="p") return [Inventory.pouch,+t.slice(1)]; return null; },
  wire(){
    const all=document.querySelectorAll("#inv [data-t]");
    all.forEach(el=>{ const t=el.dataset.t;
      el.ondragstart=ev=>{ this.drag={from:"inv", t}; ev.dataTransfer.setData("text","x"); };
      el.ondragend=ev=>{ if(this.drag&&this.drag.from==="inv"&&ev.dataTransfer.dropEffect==="none"){ const d=this.drag; this.drag=null; this.discard(d.t); this.render(); } }; /* dragged outside the inventory = drop it */
      el.ondragover=ev=>{ ev.preventDefault(); el.classList.add("over"); }; el.ondragleave=()=>el.classList.remove("over");
      el.ondrop=ev=>{ ev.preventDefault(); el.classList.remove("over"); this.drop(t); };
      el.onclick=()=>{ if(t==="w0"||t==="w1"){ this.sel=+t[1]; Player.switchSlot(this.sel); this.render(); } };
      el.oncontextmenu=ev=>{ ev.preventDefault(); this.quick(t); };
      el.addEventListener("click",ev=>{ if(!ev.shiftKey||!this.shopMode()) return; if(!this.shopOpen()){ HUD.toast("Sell to the buyer between waves"); return; } ev.preventDefault(); ev.stopPropagation();
        if(t==="w0"||t==="w1"){ const s=S.slots[+t[1]]; if(!s) return; const v=sellPrice(s); Survival.money+=v; this.discard(t); HUD.toast(`Sold ${FAMILIES.find(f=>f.f===s.fam).name} for $${v}`); this.render(); return; }
        const r=this.cellRef(t); if(!r||!r[0][r[1]]) return; const c=r[0][r[1]]; const v=sellPrice(c); Survival.money+=v; r[0][r[1]]=null; HUD.toast(`Sold for $${v}`); this.render(); },true);
      el.onmouseenter=()=>{ const r=this.cellRef(t); if(r&&r[0][r[1]]) this.info(r[0][r[1]].fam?{...r[0][r[1]],inv:true}:{id:r[0][r[1]].id,n:r[0][r[1]].n||1,inv:true}); else if(["vest","bag","belt"].includes(t)&&Inventory[t]) this.info({id:Inventory[t]}); }; });
    // dropping a bag/pouch item back on the creative/shop panel deletes it (sells for half in survival)
    const cp=$("crePanel"); cp.ondragover=ev=>{ if(this.drag&&this.drag.from==="inv") ev.preventDefault(); };
    cp.ondrop=ev=>{ ev.preventDefault(); const d=this.drag; this.drag=null; if(!d||d.from!=="inv") return; if(d.t==="w0"||d.t==="w1"){ const s=S.slots[+d.t[1]]; if(s&&this.shopMode()){ const v=sellPrice(s); Survival.money+=v; HUD.toast(`Sold for $${v}`); } this.discard(d.t); this.render(); return; } const r=this.cellRef(d.t); if(r&&r[0][r[1]]){ const c=r[0][r[1]]; if(this.shopMode()){ const v=sellPrice(c); Survival.money+=v; HUD.toast(`Sold for $${v}`); } r[0][r[1]]=null; } this.render(); }; },
  // right-click: equip / use / move between bag and pouch
  quick(t){ if(t==="w0"||t==="w1"){ const s=S.slots[+t[1]]; if(!s) return; const [w,h]=Inventory.sizeOf(s), i=Inventory.freeSpot(w,h); if(i>=0) this.moveWeapon(t,"c"+i); else HUD.toast("No room in your bag"); this.render(); return; }
    const r=this.cellRef(t); if(!r) return; const c=r[0][r[1]]; if(!c) return; if(c.fam){ this.moveWeapon(t,"w0"); this.render(); return; } const it=ITEMS[c.id];
    if(["vest","bag","belt"].includes(it.type)){ r[0][r[1]]=null; Inventory.equip(c.id); }
    else if(t[0]==="c" && ["grenade","heal","plate"].includes(it.type)){ const k=Inventory.pouch.findIndex((p,i)=>i<Inventory.pockets()&&!p); if(k>=0){ Inventory.pouch[k]=c; r[0][r[1]]=null; } else HUD.toast("Pouch is full"); }
    else if(t[0]==="p"){ r[0][r[1]]=null; Inventory.add(c.id,c.n); }
    else Inventory.use(c,()=>{ c.n--; if(c.n<=0) r[0][r[1]]=null; });
    this.render(); },
  // weapons: unequip into the bag, equip from the bag (primaries -> slot 1, pistols -> slot 2)
  moveWeapon(from,to){ const isW=x=>x==="w0"||x==="w1"; const cells=Inventory.cells, open=Inventory.bagRows()*6;
    if(isW(from)&&to&&to[0]==="c"){ const k=+from[1], i=+to.slice(1); if(i>=open) return true; const a=S.slots[k], b=cells[i]; if(!a) return true; if(b&&!(b.fam&&Player.slotFor(b.fam)===k)){ HUD.toast("That space is taken"); return true; }
      if(!b){ const [w,h]=Inventory.sizeOf(a); if(!Inventory.rectFree(i,w,h,-1)){ HUD.toast("Doesn't fit there"); return true; } }
      cells[i]={fam:a.fam,mk:a.mk,n:1}; S.slots[k]=b?{fam:b.fam,mk:b.mk}:null; saveSettings(); Player.refreshSlots(); if(b&&k===S.activeSlot) Player.equip(b.fam,b.mk); return true; }
    if(from&&from[0]==="c"&&isW(to)){ const i=+from.slice(1), c=cells[i]; if(!c||!c.fam) return false; const k=Player.slotFor(c.fam), old=S.slots[k];
      S.slots[k]={fam:c.fam,mk:c.mk}; cells[i]=old?{fam:old.fam,mk:old.mk,n:1}:null; saveSettings(); if(Player.unarmed){ S.activeSlot=k; } if(k===S.activeSlot||Player.unarmed){ Player.unarmed=false; Player.gunHolder.visible=true; Player.equip(c.fam,c.mk); } HUD.weapon&&HUD.weapon(); return true; }
    return false; },
  discard(t){ const isW=t==="w0"||t==="w1"; if(isW){ S.slots[+t[1]]=null; saveSettings(); Player.refreshSlots(); HUD.toast("Dropped"); return; }
    const r=this.cellRef(t); if(r&&r[0][r[1]]){ r[0][r[1]]=null; HUD.toast("Dropped"); } },
  drop(t){ const d=this.drag; this.drag=null; if(!d) return;
    if(d.from==="inv"&&this.moveWeapon(d.t,t)){ this.render(); return; }
    if(d.from==="inv"){ const r=this.cellRef(d.t); if(r&&r[0][r[1]]&&r[0][r[1]].fam&&t&&t[0]==="p"){ HUD.toast("Weapons don't fit in the pouch"); return; } }
    if(d.from==="cre"){ this.give(d.e, t); return; }
    if(d.t===t) return;
    if(d.t[0]==="c"&&t[0]==="c"){ const i=+d.t.slice(1), j=+t.slice(1), a=Inventory.cells[i], b=Inventory.cells[j]; if(!a) return this.render();
      if(b&&b.id&&a.id===b.id){ const st=ITEMS[a.id].stack||1, k=Math.min(st-b.n,a.n); b.n+=k; a.n-=k; if(a.n<=0) Inventory.cells[i]=null; return this.render(); }
      const [w,h]=Inventory.sizeOf(a); if(!b&&Inventory.rectFree(j,w,h,i)){ Inventory.cells[i]=null; Inventory.cells[j]=a; return this.render(); }
      const [bw,bh]=b?Inventory.sizeOf(b):[0,0]; if(b&&w===1&&h===1&&bw===1&&bh===1){ Inventory.cells[i]=b; Inventory.cells[j]=a; } else HUD.toast("Doesn't fit there"); return this.render(); }
    const src=this.cellRef(d.t), dst=this.cellRef(t);
    if(src && dst){ const a=src[0][src[1]], b=dst[0][dst[1]]; if(t[0]==="p" && a && !["grenade","heal","plate"].includes(ITEMS[a.id].type)){ HUD.toast("Only grenades, heals and plates fit in the pouch"); return; }
      if(b&&a&&a.id===b.id){ const st=ITEMS[a.id].stack||1, k=Math.min(st-b.n,a.n); b.n+=k; a.n-=k; if(a.n<=0) src[0][src[1]]=null; } else { src[0][src[1]]=b; dst[0][dst[1]]=a; } }
    else if(src && ["vest","bag","belt"].includes(t)){ const a=src[0][src[1]]; if(a&&ITEMS[a.id].type===t){ src[0][src[1]]=null; Inventory.equip(a.id); } }
    this.render(); },
  info(e){ let h="";
    if(e.fam){ const F=FAMILIES.find(f=>f.f===e.fam), W=weaponOf(e.fam,this.mkSel[e.fam]||e.mk)||weaponOf(e.fam,mksOf(e.fam)[0]); h=`<b>${F.name} MK${+W.id.slice(-1)}</b><span>${F.cls} · ${W.stats.dmg}/${W.stats.head} dmg · ${W.stats.rpm} RPM · ${W.stats.mag} rds · ${W.stats.range} m</span>${this.shopMode()&&e.inv?`<span class="sell">Sell $${sellPrice({fam:e.fam,mk:e.mk})} · shift-click</span>`:""}`; $("itemInfo").innerHTML=h;
      /* recoil pattern card, docked to the left of the creative menu */
      let pc=$("crePat"); if(!pc){ pc=document.createElement("div"); pc.id="crePat"; pc.innerHTML=`<div class="t">RECOIL PATTERN</div><div class="n"></div><canvas width="260" height="230"></canvas><div class="s"></div>`; $("crePanel").appendChild(pc); }
      const sp=W.spread; pc.querySelector(".n").textContent=`${F.name} MK${+W.id.slice(-1)}`; pc.querySelector(".s").innerHTML=`<span>Spread hip</span><b>${sp.MinHipSpreadCrossPointerOffset}–${sp.MaxHipSpreadCrossPointerOffset}</b><span>Spread aim</span><b>${sp.MinAimSpreadCrossPointerOffset}–${sp.MaxAimSpreadCrossPointerOffset}</b><span>Recovers after</span><b>${W.recoil.DecayStartDelay.toFixed(2)} s</b>`;
      pc.style.display=$("crePanel").style.display==="none"?"none":"block"; Menu.drawPattern(pc.querySelector("canvas"), W.recoil); return; }
    else { const it=ITEMS[e.id]; h=`<b>${it.name}</b><span>${it.desc||""}${it.type==="vest"?` ${it.plates} armor plate${it.plates>1?"s":""} · ${it.armor} armor`:""}${it.rows?` ${it.rows*6} bag slots`:""}${it.pockets?` ${it.pockets} quick pockets`:""}${it.heal?` +${it.heal} health`:""}${it.type==="plate"?` +${it.armor} armor`:""}</span>${this.shopMode()&&e.inv?`<span class="sell">Sell $${sellPrice(e)} · shift-click</span>`:""}`; }
    $("itemInfo").innerHTML=h; },
};
