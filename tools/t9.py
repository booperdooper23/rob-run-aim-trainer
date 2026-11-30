import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":1280,"height":720}); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        await pg.goto("http://localhost:8765/index.html"); await pg.wait_for_function("()=>!document.getElementById('loading')", timeout=240000)
        r=await pg.evaluate("""()=>{ Menu.hide(); Game.inMatch=true; Input.locked=true; VehCfg.route='drift'; VehCfg.maxCars=1; VehCfg.dist=40; VehCfg.veh='royal_j'; VehCfg.occ='full'; startVehicles();
          window._origST=setTimeout; window.setTimeout=(f,ms)=>{ (window._q=window._q||[]).push([Game.time+ms/1000,f]); };
          const log=[]; for(let i=0;i<340;i++){ Game.time+=0.05; Mode.update(0.05,Game.time); FX.update(0.05); if(window._q){ window._q=window._q.filter(([t,f])=>{ if(Game.time>=t){ f(); return false;} return true; }); }
            const c=Mode.cars[0]; if(c&&i%10==0) log.push([+(i*0.05).toFixed(1), +(c.g.position.x-Player.pos.x).toFixed(0), +(c.g.position.z-Player.pos.z).toFixed(0), +(c.speed*3.6).toFixed(0), +(c.g.rotation.y*57.3).toFixed(0), c.done?1:0, Mode.cops.map(k=>k.state+(k.peeking?'P':'')+(k.crouch?'c':'')).join(',')]); }
          const c=Mode.cars[0]; if(c){ const d=c.g.position.clone().sub(Player.pos); Player.yaw=Math.atan2(-d.x,-d.z); Player.pitch=-0.05; }
          return log; }""")
        for x in r: print(x)
        await pg.evaluate("()=>{ window.setTimeout=window._origST; }")
        await pg.wait_for_timeout(1500); await pg.screenshot(path="/tmp/t9.png")
        print(errs); await b.close()
asyncio.run(main())
