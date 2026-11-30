import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg = await b.new_page(viewport={"width":1400,"height":820})
        errs=[]
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append("console:"+m.text) if m.type=="error" else None)
        await pg.goto("file:///home/claude/app/out/Rob%20Run%20Aim%20Trainer.html")
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path="/home/claude/app/shot_menu.png")
        # simulate: hide menu, fake lock, run vehicle mode and fire
        r = await pg.evaluate("""async()=>{
          S.mode='vehicles'; S.veh='buletti_soltempra'; S.vehDist='40'; S.vehOcc='full'; startMode();
          menu.classList.add('hide'); locked=true;
          const out={};
          equip(WEAPONS.find(w=>w.id==='rc_556_m_1'));
          await new Promise(r=>setTimeout(r,2500));
          // measure car speed
          const car = modeRoot.children.find(c=>c.type==='Group' && c.children.length>5);
          const x0 = car.position.x, t0=now; await new Promise(r=>setTimeout(r,1000)); out.kmh = Math.abs(car.position.x-x0)/(now-t0)*3.6;
          out.hittables=hittables.length;
          // spray test on wall
          S.mode='wall'; startMode(); player.pitch=-0.05; player.yaw=0;
          ws.triggerHeld=true; ws.shotQueued=true;
          await new Promise(r=>setTimeout(r,3500)); ws.triggerHeld=false;
          out.shots=stats.shots; out.ry=ws.ry; out.holes=holes.length; out.idxAfter=ws.idx;
          await new Promise(r=>setTimeout(r,1500)); out.ryRecovered=ws.ry;
          // aim at static person and kill
          S.mode='range'; startMode(); stats={shots:0,hits:0,heads:0,kills:0,ttk:[],dmg:0};
          const t=hittables.find(h=>h.userData.part==='head'); const wp=t.getWorldPosition(new THREE.Vector3());
          const d=wp.sub(player.pos); player.yaw=Math.atan2(-d.x,-d.z); player.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z));
          ws.shotQueued=true; await new Promise(r=>setTimeout(r,200));
          out.hit=stats.hits, out.heads=stats.heads;
          return out;}""")
        print(r)
        await pg.screenshot(path="/home/claude/app/shot_range.png")
        await pg.evaluate("""async()=>{ S.mode='vehicles'; S.veh='royal_e'; S.vehDist='20'; S.vehOcc='full'; S.vehSpeedMode='top'; S.vehDir='lr'; startMode(); player.yaw=0; player.pitch=-0.03; await new Promise(r=>{const iv=setInterval(()=>{const c=modeRoot.children.find(c=>c.type==='Group'&&c.children.length>5); if(c&&c.position.x>-3){clearInterval(iv);r();}},5)}); }""")
        await pg.wait_for_timeout(10)
        await pg.screenshot(path="/home/claude/app/shot_veh.png")
        print("errors:", errs[:10])
        await b.close()
asyncio.run(main())
