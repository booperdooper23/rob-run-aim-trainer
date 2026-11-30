import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":1280,"height":720})
        errs=[]; pg.on("pageerror",lambda e:errs.append("PE "+str(e)))
        await pg.goto("http://localhost:8765/index.html")
        await pg.wait_for_function("()=>!document.getElementById('loading')", timeout=240000)
        for mode in ["third_person","first_person"]:
          await pg.evaluate(f"()=>{{ S.aimMode='{mode}'; Menu.hide(); Game.inMatch=true; startRange(); Input.locked=true; Input.rmb=true; Input.lmb=true; Player.equip('kl_545',1); }}")
          await pg.wait_for_timeout(2500)
          await pg.screenshot(path=f"/tmp/t7_{mode}.png")
          r=await pg.evaluate("()=>({rx:Player.ws.rx,ry:Player.ws.ry,pitch:Player.pitch,spine:Player.spine[2].quaternion.toArray().map(x=>+x.toFixed(2)),ammo:Player.ws.ammo})")
          print(mode,r)
          await pg.evaluate("()=>{Input.lmb=false}"); await pg.wait_for_timeout(1500)
          r=await pg.evaluate("()=>({rx:Player.ws.rx,ry:Player.ws.ry,pitch:Player.pitch})"); print(' after',r)
        await pg.evaluate("()=>{ Input.rmb=false; VehCfg.route='pass'; VehCfg.maxCars=2; startVehicles(); }")
        await pg.wait_for_timeout(9000); await pg.screenshot(path="/tmp/t7_veh.png")
        print(await pg.evaluate("()=>Mode.cars.map(c=>[c.v.name,(c.speed*3.6).toFixed(0),c.g.position.x.toFixed(0),c.g.position.z.toFixed(0)])"))
        print("errors",errs[:6]); await b.close()
asyncio.run(main())
