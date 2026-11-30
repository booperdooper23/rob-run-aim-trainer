import asyncio, json
from playwright.async_api import async_playwright
URL="file:///home/claude/out2/Rob%20Run%20Aim%20Trainer/Rob%20Run%20Aim%20Trainer.html"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":1400,"height":800})
        errs=[]; pg.on("pageerror",lambda e:errs.append(str(e))); pg.on("console",lambda m: errs.append("C:"+m.text) if m.type=="error" else None)
        await pg.goto(URL); await pg.wait_for_timeout(9000)
        await pg.screenshot(path="/home/claude/app2/s_menu.png")
        await pg.evaluate("()=>{ menu.classList.add('hide'); document.getElementById('hud').classList.remove('dim'); locked=true; }")
        await pg.wait_for_timeout(2500); await pg.screenshot(path="/home/claude/app2/s_range.png")
        await pg.evaluate("()=>{ ads=true; }"); await pg.wait_for_timeout(1500); await pg.screenshot(path="/home/claude/app2/s_ads.png")
        r=await pg.evaluate("""async()=>{ ads=false; const t=hitboxes.find(h=>h.userData.part==='head'); const wp=t.getWorldPosition(new THREE.Vector3()); const cp=camera.getWorldPosition(new THREE.Vector3());
            const d=wp.clone().sub(cp); player.yaw=Math.atan2(-d.x,-d.z); player.pitch=Math.atan2(d.y,Math.hypot(d.x,d.z)); await new Promise(r=>setTimeout(r,600));
            const d2=t.getWorldPosition(new THREE.Vector3()).sub(camera.getWorldPosition(new THREE.Vector3())); player.yaw=Math.atan2(-d2.x,-d2.z); player.pitch=Math.atan2(d2.y,Math.hypot(d2.x,d2.z)); await new Promise(r=>setTimeout(r,300));
            S.spreadScale=0; ws.queued=true; await new Promise(r=>setTimeout(r,400)); return {shots:stats.shots,hits:stats.hits,heads:stats.heads}; }""")
        print("shot test",r)
        await pg.evaluate("()=>{ S.spreadScale=1; S.mode='vehicles'; S.veh='royale'; S.vehDist='20'; S.vehOcc='full'; S.vehDir='lr'; startMode(); player.yaw=0; player.pitch=-0.05; }")
        await pg.evaluate("""async()=>{ await new Promise(r=>{ const iv=setInterval(()=>{ const c=modeRoot.children.find(o=>o.type==='Group'&&o.children.length>2); if(c&&c.position.x>-6){clearInterval(iv);r();} },5); }); }""")
        await pg.screenshot(path="/home/claude/app2/s_veh.png")
        print("errors",errs[:8])
        await b.close()
asyncio.run(main())
