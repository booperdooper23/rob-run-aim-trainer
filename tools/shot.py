import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--allow-file-access-from-files"])
        pg=await b.new_page(viewport={"width":int(sys.argv[3]) if len(sys.argv)>3 else 900,"height":int(sys.argv[4]) if len(sys.argv)>4 else 500})
        pg.on("pageerror",lambda e:print("ERR",e)); pg.on("console",lambda m:print("LOG",m.text) if "deprecated" not in m.text and "GPU stall" not in m.text else None)
        await pg.goto(sys.argv[1]); await pg.wait_for_timeout(int(sys.argv[5]) if len(sys.argv)>5 else 3000)
        await pg.screenshot(path=sys.argv[2]); await b.close()
asyncio.run(main())
