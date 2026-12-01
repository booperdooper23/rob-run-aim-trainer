"use strict";
/* ============ boot + main loop ============ */
let CF;
function measureClipSpeed(clip){ // ground speed from foot-plant velocity of a Rob Run in-place clip
  const c=CF.create({body:0,head:0}); const a=c.play(clip,{fade:0}); if(!a) return null; const dur=CF.clips[clip].duration, N=90; const feet=[c.bone("L_foot_1_jnt"),c.bone("R_foot_1_jnt")]; const S_=feet.map(()=>[]);
  for(let i=0;i<=N;i++){ a.time=dur*i/N; c.mixer.update(0); c.root.updateMatrixWorld(true); feet.forEach((f,k)=>S_[k].push(f.getWorldPosition(V3()))); }
  const sp=[]; S_.forEach(s=>{ const ymin=Math.min(...s.map(p=>p.y)); for(let i=0;i<N;i++) if(s[i].y<ymin+0.012&&s[i+1].y<ymin+0.012) sp.push(s[i+1].clone().sub(s[i]).setY(0).length()/(dur/N)); });
  sp.sort((x,y)=>x-y); return sp.length?sp[Math.floor(sp.length/2)]:null;
}
Game.time=0; Game.fps=60;
Game.onUnlock=()=>{ if(Inv.shown) return; if(performance.now()-(Game.escCloseT||-1e9)<700) return; /* the same Esc that closed a menu must not reopen pause */ if(Game.inMatch && $("menu").classList.contains("hide") && Mode.id) { Game.pauseOpenT=performance.now(); Menu.show("pause"); } };
Game.onKey=(e)=>{
  if(Menu._binding){ e.preventDefault(); Menu.finishBind(e.code); return; }
  const invKeys=[S.keys.inventory,S.keys.creative,S.keys.shop];
  if(Inv.shown && (e.code==="Escape"||invKeys.includes(e.code))){ e.preventDefault(); if(e.code==="Escape"){ Game.escCloseT=performance.now(); Game.relockOnEscUp=true; Inv.close(false,true); } else Inv.close(true,true); return; }
  if(invKeys.includes(e.code) && Game.inMatch && $("menu").classList.contains("hide")){ e.preventDefault();
    if(Mode.id==="survival" && !(Survival.cfg&&Survival.cfg.creative) && e.code!==S.keys.inventory){ HUD.toast("Trade at the buyer's van between waves"); return; } // no creative/shop menu in survival
    Inv.open(); return; }
  // Esc / Tab: back out of menus; from the pause menu, close it (click to re-enter the game — browsers need a click to capture the mouse)
  if(e.code==="KeyR" && Menu.screen==="settings" && !$("menu").classList.contains("hide") && !Menu._binding && document.activeElement.tagName!=="INPUT"){ Menu.defaults(); return; }
  if(e.code==="Escape" && !Input.locked && !$("menu").classList.contains("hide")){ e.preventDefault(); if(performance.now()-(Game.pauseOpenT||-1e9)<250) return; /* the Esc that unlocked the mouse already opened pause */ if(Menu.screen==="pause"||Menu.screen==="armory"){ Game.escCloseT=performance.now(); Game.relockOnEscUp=true; Menu.hide(); return; } if(Menu.screen!=="results"&&Menu.screen!=="main") Menu.back(); return; }
  if(e.code==="Escape" && !Input.locked && Game.inMatch && $("menu").classList.contains("hide") && !Game.relockOnEscUp && performance.now()-(Game.escCloseT||-1e9)>700){ Menu.show("pause"); return; }
  if(e.code==="KeyC" && e.ctrlKey) FX.clearHoles();
};
async function startMatch(fn, map){ lockPointer(()=>{}); await ensureMap(map||(fn===startSurvival?SurvCfg.map:"salecenter")); Menu.hide(); Game.inMatch=true; fn(); if(!Input.locked) lockPointer(); }
async function boot(){ try{ const v=document.getElementById('ver'); if(v&&window.BUILD) v.textContent+=' · build '+window.BUILD; }catch(e){}
  const status=t=>$("loadStatus").textContent=t;
  status("Building Rob Run characters…"); await new Promise(r=>setTimeout(r,20));
  CF=makeCharFactory(CHAR);
  const sc=measureClipSpeed("Man_Rifle_Crouch_Walk_Aiming_F"); if(sc) SPEED.crouch=+sc.toFixed(2);
  const ss=measureClipSpeed("Rifle_Sprint_F")||measureClipSpeed("Man_Rifle_Sprint_FLL"); if(ss&&ss>3){ SPEED.sprint=+ss.toFixed(2); SPEED.sprintClip=SPEED.sprint; } /* Rob Run's own sprint clip (Player_Man_master_Rifle > Movement > Sprint): speed = its stride, legs 1:1 */
  status("Loading Sale Center…"); await World.load("maps/salecenter");
  FX.init(); Player.init(); HUD.init(); document.documentElement.style.setProperty("--reticle",`url(${HUDICONS.Collimator_CircleLinesDot})`);
  try{ const n=await Audio_.loadReal(); if(n) console.log("real sounds loaded:",n); }catch(e){}
  status("Ready");
  // menu wiring
  document.querySelectorAll("[data-go]").forEach(b=>b.onclick=()=>{ Audio_.ctx(); Menu.show(b.dataset.go); });
  $("btnRange").onclick=()=>{ Menu.readPlay(); startMatch(startRange); };
  $("btnVeh").onclick=()=>{ Menu.readPlay(); startMatch(startVehicles); };
  $("btnSurv").onclick=()=>{ Menu.readPlay(); if(Net.isClient()) Net.leave(); startMatch(startSurvival); };
  // play with friends: the host gets a 5-letter code; friends type it in and press JOIN
  $("sCreative").onchange=()=>Menu.survOpts();
  $("btnHost").onclick=async()=>{ Menu.readPlay(); Net.status("Starting your game…"); $("btnHost").disabled=true;
    try{ const code=Net.isHost()?Net.code:await Net.startHost(); Net.status(`Your code: ${code} · send it to your friends`); await startMatch(startSurvival); HUD.toast(`HOSTING · YOUR CODE IS ${code}`); }
    catch(e){ Net.status(e.message); } $("btnHost").disabled=false; };
  $("btnJoin").onclick=async()=>{ Net.status("Connecting…"); $("btnJoin").disabled=true;
    try{ const w=await Net.join($("joinCode").value); Net._joinWave=w.wave||0; Net.status(`Joined ${Net.names[w.host]||"your friend"}'s game`); await startMatch(startSurvival, w.map); HUD.toast(`JOINED ${(Net.names[w.host]||"YOUR FRIEND").toUpperCase()}'S GAME`); }
    catch(e){ Net.status(e.message); } $("btnJoin").disabled=false; };
  $("joinCode").addEventListener("keydown",e=>{ e.stopPropagation(); if(e.code==="Enter") $("btnJoin").click(); });
  $("btnDrill").onclick=()=>{ Menu.readPlay(); startMatch(()=>Drill.start()); }; $("dKind").addEventListener("change",()=>Menu.drillInfo()); $("dDur").addEventListener("input",()=>Menu.drillInfo());
  $("btnSaveSettings").onclick=()=>{ const reload=Menu.readSettings(); if(reload) location.reload(); else Menu.back(); };
  $("btnResume").onclick=$("pmClick").onclick=()=>{ Menu.hide(); lockPointer(); };
  const uiz=()=>document.documentElement.style.setProperty("--uiz",Math.min(innerWidth/1920,innerHeight/1080)); uiz(); addEventListener("resize",uiz);
  Menu.wireArrows(); document.querySelectorAll("#scr_play .sld input").forEach(i=>i.oninput=()=>i.nextElementSibling.textContent=i.value); $("vMode").addEventListener("change",()=>$("vValRow").style.display=$("vMode").value==="custom"?"":"none"); document.querySelectorAll("#playTabs button").forEach(b=>b.onclick=()=>Menu.playTab(b.dataset.ptab)); $("setBack").onclick=()=>Menu.back(); $("setDef").onclick=()=>Menu.defaults();
  $("fsChk").onchange=()=>{ try{ if($("fsChk").checked) document.documentElement.requestFullscreen(); else if(document.fullscreenElement) document.exitFullscreen(); }catch(e){} };
  $("btnPlayBack").onclick=$("btnStatsBack").onclick=()=>Menu.back();
  $("btnModeOpts").onclick=()=>Menu.show("play");
  const askQuit=()=>{ Menu._quitFrom=Menu.screen; Menu.show("quit"); };
  $("btnExit").onclick=$("btnExit2").onclick=askQuit; $("btnQuitNo").onclick=()=>Menu.back();
  $("btnQuitYes").onclick=()=>{ saveSettings(); saveProfile(); fetch("/__quit").catch(()=>{}); setTimeout(()=>{ window.close(); document.body.innerHTML='<div style="color:#fff;font:700 22px Roboto;padding:40px">You can close this window.</div>'; },150); };
  // click anywhere in the game view to capture the mouse again
  $("view").addEventListener("mousedown",()=>{ if(Game.inMatch && $("menu").classList.contains("hide") && !Input.locked && !Inv.shown) lockPointer(()=>Menu.show("pause")); });
  // settings apply live
  document.querySelectorAll("#scr_settings [data-s]").forEach(el=>el.addEventListener(el.type==="range"?"input":"change",()=>{ if(el.dataset.s!=="quality") Menu.readSettings(true); }));
  document.querySelectorAll("#setTabs button").forEach(b=>b.onclick=()=>{ document.querySelectorAll("#setTabs button").forEach(x=>x.classList.toggle("on",x===b)); document.querySelectorAll(".tabp").forEach(p=>p.style.display=p.id==="tab_"+b.dataset.tab?"":"none"); });
  $("btnBindReset").onclick=()=>{ S.keys=Object.assign({},DEF_SETTINGS.keys); saveSettings(); Menu.renderBinds(); };
  Game.onMouseBind=(e)=>{ if(!Menu._binding) return false; e.preventDefault(); Menu.finishBind("Mouse"+e.button); return true; };
  $("btnRestart").onclick=()=>{ const f={range:startRange,vehicles:startVehicles,survival:startSurvival,drills:()=>Drill.start()}[Mode.id]; startMatch(f); };
  $("btnQuit").onclick=()=>{ Net.leave(); Mode.clear(); Audio_.hush(); Game.inMatch=false; Mode.id=null; Menu.show("main"); };
  $("btnResRetry").onclick=()=>{ const f=(Menu._results&&Menu._results.retry)||{range:startRange,vehicles:startVehicles,survival:startSurvival}[Mode.id]; startMatch(f); };
  $("btnResDrills").onclick=()=>{ Mode.clear(); Game.inMatch=false; Mode.id=null; Menu._ptab="drills"; Menu.show("play"); };
  $("btnResMenu").onclick=()=>{ Net.leave(); Mode.clear(); Audio_.hush(); Game.inMatch=false; Mode.id=null; Menu.show("main"); };
  $("btnArmoryDone").onclick=()=>{ Menu.hide(); lockPointer(); };
  $("btnPauseLoadout").onclick=()=>Menu.show("loadout");
  $("btnPauseInv").onclick=()=>{ Menu.hide(); Inv.open(); };
  $("invCloseBtn").onclick=()=>Inv.close(true);
  $("btnNextWave").onclick=()=>{ if(Net.isClient()) Net.send({t:"skip"}); else Survival.t=0; Inv.close(true); };
  document.documentElement.style.setProperty("--cell",`url(${HUDICONS.Bg_Cell})`);
  $("btnLoadoutBack").onclick=()=>Menu.show(Game.inMatch?"pause":"main");
  // idle scene behind the menu: the range with bots
  startRange(); Game.inMatch=false;
  camera.position.set(-20,26,60); camera.lookAt(10,12,10);
  $("loading").remove(); Menu.show("main");
  requestAnimationFrame(loop);
}
// main-menu camera framing (character right of centre, Sale Center buildings behind)
const MENU_SHOT={p:V3(-50,0,-6), yaw:2.4, cam:V3(-53.6,1.55,-9.0), look:V3(-51.3,1.25,-6.8)};
let last=performance.now();
function loop(t){
  requestAnimationFrame(loop);
  const dt=Math.min(0.05,(t-last)/1000); last=t; Game.time+=dt; Game.fps=lerp(Game.fps,1/Math.max(dt,1e-3),0.05);
  if(!World.collider){ renderer.render(scene,camera); return; } /* a map is loading: nothing to simulate yet */
  if(Game.inMatch){ Player.update(dt, Game.time); World.clampBorder(Player.pos); if(World.waterY!=null&&Player.pos.y<World.waterY-1.3){ Player.pos.y=World.waterY-1.3; if(Player.vel.y<0) Player.vel.y=0; Player.grounded=true; } }
  else { // slow orbit on the menu
    // title shot: your character at Sale Center, slow handheld drift
    const M=MENU_SHOT, gy=World.groundAt(M.p.x,M.p.z); Player.pos.set(M.p.x,gy,M.p.z); Player.yaw=M.yaw; Player.pitch=0; Player.gunHolder.visible=true;
    const t=Game.time, cp=M.cam.clone(); cp.x+=Math.sin(t*0.21)*0.25; cp.y=gy+M.cam.y+Math.sin(t*0.17)*0.08; cp.z+=Math.cos(t*0.19)*0.2; camera.position.copy(cp);
    camera.lookAt(M.look.x+Math.sin(t*0.13)*0.1, gy+M.look.y, M.look.z); Player.animate(dt,Game.time,V3()); Player.fpHolder.visible=false; }
  Mode.update && Mode.update(dt, Game.time); Net.update(dt);
  if(Game.inMatch){ Grenades.update(dt); Inventory.update(dt); } Doors.update(dt); Glass.update(dt); World.waterUpdate(dt);
  FX.update(dt);
  const focus=Game.inMatch?Player.pos:RANGE.spawn; const fx=Math.round(focus.x/2)*2, fz=Math.round(focus.z/2)*2, fy=Math.round(focus.y); sun.position.set(fx-70,fy+120,fz+45); sun.target.position.set(fx+15,fy,fz);
  /* shadows: the big map is drawn again for the shadow pass, so refresh it every 2nd frame (every 3rd when the frame rate dips) */
  renderer.shadowMap.autoUpdate=false; Game._sf=(Game._sf||0)+1; if(Game._sf%(Game.fps<50?3:2)===0||!Game.inMatch) renderer.shadowMap.needsUpdate=true;
  if(Game.inMatch) HUD.update(dt);
  consumeInput();
  if(Game.inMatch || Menu.screen!=="main" || $("menu").classList.contains("hide")) renderer.render(scene, camera); // main menu is static artwork
}
boot().catch(e=>{ $("loadStatus").textContent="Error: "+e.message; console.error(e); });
