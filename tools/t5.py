import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":1400,"height":800})
        errs=[]; pg.on("pageerror",lambda e:errs.append("PE "+str(e))); pg.on("console",lambda m: errs.append("C "+m.text) if m.type in("error",) else None)
        await pg.goto("http://localhost:8765/index.html")
        try: await pg.wait_for_function("()=>!document.getElementById('loading')", timeout=240000)
        except Exception as e: print("load timeout", await pg.evaluate("()=>document.getElementById('loadStatus')&&document.getElementById('loadStatus').textContent"))
        await pg.wait_for_timeout(3000); await pg.screenshot(path="/home/claude/app3/t_menu.png")
        await pg.evaluate("()=>{ Menu.hide(); Game.inMatch=true; startRange(); Input.locked=true; }")
        await pg.wait_for_timeout(5000); await pg.screenshot(path="/home/claude/app3/t_range.png")
        r=await pg.evaluate("()=>({speed:SPEED, bots:Mode.actors.length, pos:Player.pos.toArray().map(v=>+v.toFixed(2)), grounded:Player.grounded})")
        print("range", r)
        await pg.evaluate("()=>{ startSurvival(); Input.locked=true; Survival.t=0.5; }")
        await pg.wait_for_timeout(4000)
        for i in range(8):
            await pg.wait_for_timeout(6000)
            r=await pg.evaluate("()=>({t:+Game.time.toFixed(1), wave:Survival.wave, cars:Mode.cars.map(c=>[c.pi,c.path.length,c.done,+c.speed.toFixed(1), +c.x.toFixed(0), +c.z.toFixed(0)]), cops:Mode.cops.map(c=>[c.state, +c.pos.distanceTo(Player.pos).toFixed(0)]), hp:+Player.hp.toFixed(0)})")
            print(r)
            if r['cops']: break
        await pg.evaluate("()=>{ const c=Mode.cops[0]||Mode.cars[0]; if(c){ const p=(c.pos||c.g.position); const d=p.clone().sub(Player.pos); Player.yaw=Math.atan2(-d.x,-d.z); Player.pitch=-0.05; } }")
        await pg.wait_for_timeout(2500); await pg.screenshot(path="/home/claude/app3/t_surv.png")
        r=await pg.evaluate("()=>({wave:Survival.wave, cars:Mode.cars.length, carStates:Mode.cars.map(c=>[c.pi,c.path.length,c.done,+c.speed.toFixed(1)]), cops:Mode.cops.length, hp:Player.hp})")
        print("surv", r)
        print("errors", errs[:10])
        await b.close()
asyncio.run(main())
