import asyncio, subprocess, time
from playwright.async_api import async_playwright
async def main():
    srv = subprocess.Popen(['node','test/dev-server.mjs','serve']); time.sleep(1.2)
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
            ctx = await b.new_context(viewport={'width':390,'height':844}, device_scale_factor=2)
            await ctx.route('https://fonts.**', lambda r: asyncio.ensure_future(r.abort()))
            pg = await ctx.new_page()
            await pg.goto('http://localhost:8787/'); await pg.evaluate("localStorage.setItem('nd.settings', JSON.stringify({name:'Omar Haddad',role:'Founder',company:'good&found',passcode:'gitex',event:'GITEX Global 2026'}))"); await pg.reload(); await pg.wait_for_timeout(500)
            await pg.screenshot(path='/tmp/b1.png')
            for n in ['Sara from Falcon Pay, SOC alerts.','Ahmed, student, internship.']:
                await pg.click('.typed summary'); await pg.fill('#note', n); await pg.click('#save'); await pg.wait_for_timeout(2600)
            await pg.click('.tabs [data-v=leads]'); await pg.wait_for_timeout(300)
            await pg.locator('.li').first.click(); await pg.wait_for_timeout(200); await pg.click('.seg [data-t=hot]'); await pg.wait_for_timeout(200)
            await pg.screenshot(path='/tmp/b3.png')
            await pg.locator('#compose').scroll_into_view_if_needed(); await pg.wait_for_timeout(200); await pg.screenshot(path='/tmp/b4.png')
            await pg.click('#d-back'); await pg.click('#filters [data-f=all]'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/b2.png')
            await pg.click('.tabs [data-v=settings]'); await pg.wait_for_timeout(300); await pg.screenshot(path='/tmp/b5.png')
            await b.close()
    finally: srv.terminate()
asyncio.run(main())
