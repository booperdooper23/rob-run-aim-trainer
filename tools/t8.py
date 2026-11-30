import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":1280,"height":720}); errs=[]; pg.on("pageerror",lambda e:errs.append(str(e)))
        await pg.goto("http://localhost:8765/index.html"); await pg.wait_for_function("()=>!document.getElementById('loading')", timeout=240000)
        r=await pg.evaluate("""()=>{ Menu.hide(); Game.inMatch=true; VehCfg.route='pass'; VehCfg.maxCars=1; VehCfg.dist=40; VehCfg.veh='royal_j'; startVehicles(); const log=[]; let shot=null;
          for(let i=0;i<500;i++){ Mode.update(0.05); const c=Mode.cars[0]; if(c&&i%10==0) log.push([+(i*0.05).toFixed(1), +(c.g.position.x-Player.pos.x).toFixed(0), +(c.g.position.z-Player.pos.z).toFixed(0), +(c.speed*3.6).toFixed(0)]); }
          return log; }""")
        for x in r: print(x)
        print(errs); await b.close()
asyncio.run(main())
