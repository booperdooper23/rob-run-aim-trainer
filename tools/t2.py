import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader"])
        pg = await b.new_page(viewport={"width":1400,"height":820})
        await pg.goto("file:///home/claude/app/out/Rob%20Run%20Aim%20Trainer.html"); await pg.wait_for_timeout(800)
        r = await pg.evaluate("""async()=>{ menu.classList.add('hide'); locked=true; S.mode='wall'; startMode(); const res={};
          for (const id of ['rc_556_m_1','ap_scalar_m_1','dp_9_m_1']) { equip(WEAPONS.find(w=>w.id===id)); stats.shots=0; const t0=now; ws.triggerHeld=true; ws.shotQueued=true;
            await new Promise(r=>setTimeout(r,1500)); ws.triggerHeld=false; res[id]=Math.round(stats.shots/(now-t0)*60); await new Promise(r=>setTimeout(r,400)); }
          return res; }""")
        print("rpm measured (game time):", r)
        await b.close()
asyncio.run(main())
