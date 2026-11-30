import asyncio
from playwright.async_api import async_playwright
URL="file:///home/claude/out2/Rob%20Run%20Aim%20Trainer/Rob%20Run%20Aim%20Trainer.html"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":1200,"height":700})
        errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(8000)
        await pg.evaluate("""()=>{ menu.classList.add('hide'); locked=true; window._dbgCam=new THREE.PerspectiveCamera(35,1200/700,0.01,500);
          const orig=renderer.render.bind(renderer); renderer.render=(s,c)=>orig(s, window._useDbg?window._dbgCam:c); }""")
        async def shot(name, js):
            await pg.evaluate(js); await pg.wait_for_timeout(1200); await pg.screenshot(path=f"/home/claude/app2/{name}.png")
        #, "()=>{ window._useDbg=true; _dbgCam.position.set(player.pos.x+2.2,1.4,player.pos.z-0.3); _dbgCam.lookAt(player.pos.x,1.2,player.pos.z); }")
        #, "()=>{ ws.lastFireT=now; setInterval(()=>ws.lastFireT=now,100); }")
        #, "()=>{ _dbgCam.position.set(player.pos.x+0.6,1.5,player.pos.z-2.2); _dbgCam.lookAt(player.pos.x,1.3,player.pos.z); }")
        await pg.evaluate("()=>{ S.mode='vehicles'; S.veh='royale'; S.vehDist='20'; S.vehOcc='full'; S.vehDir='lr'; S.vehSpeedMode='kmh'; S.vehSpeedVal=1; startMode(); }")
        await pg.wait_for_function("()=>modeRoot.children.some(o=>o.type==='Group'&&o.children.length>2)", timeout=120000)
        await shot("d_car", "()=>{ const c=modeRoot.children.find(o=>o.type==='Group'&&o.children.length>2); c.position.x=0; window._useDbg=true; _dbgCam.position.set(-3.5,2.4,-13.5); _dbgCam.lookAt(0,1,-20); }")
        print(errs)
        await b.close()
asyncio.run(main())
