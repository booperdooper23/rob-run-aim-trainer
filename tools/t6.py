import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg=await b.new_page(viewport={"width":1400,"height":800})
        errs=[]; pg.on("pageerror",lambda e:errs.append("PE "+str(e)))
        await pg.goto("http://localhost:8765/index.html")
        await pg.wait_for_function("()=>!document.getElementById('loading')", timeout=240000)
        await pg.evaluate("()=>{ Menu.hide(); Game.inMatch=true; startSurvival(); Player.godMode=true; Input.locked=true; Survival.t=0.1; SurvCfg.arrive='drift'; window._origST=setTimeout; window.setTimeout=(f,ms)=>{ (window._q=window._q||[]).push([Game.time+ms/1000,f]); }; }")
        res=await pg.evaluate("""()=>{ const log=[]; for(let i=0;i<3000;i++){ const dt=0.033; Game.time+=dt; Player.update(dt,Game.time); Mode.update(dt,Game.time); FX.update(dt);
             if(window._q){ window._q=window._q.filter(([t,f])=>{ if(Game.time>=t){ f(); return false;} return true; }); }
             if(i%300===0) log.push({t:+Game.time.toFixed(0), cars:Mode.cars.map(c=>[c.done, +c.speed.toFixed(1), +c.g.position.distanceTo(Player.pos).toFixed(0)]), cops:Mode.cops.map(c=>c.state+":"+c.pos.distanceTo(Player.pos).toFixed(0)), hp:+Player.hp.toFixed(0), alive:Player.alive});
             if(Mode.cops.length>=3 && Game.time>24) { log.push('engaged at '+Game.time.toFixed(1)); break; } }
           return log; }""")
        for r in res: print(r)
        await pg.evaluate("()=>{ const c=Mode.cops.find(c=>c.alive)||Mode.cars[0]; if(c){ const p=(c.pos||c.g.position); const d=p.clone().sub(Player.pos); Player.yaw=Math.atan2(-d.x,-d.z); Player.pitch=-0.03; } }")
        await pg.wait_for_timeout(4000); await pg.screenshot(path="/home/claude/app3/t_surv.png")
        print("errors",errs[:6])
        await b.close()
asyncio.run(main())
