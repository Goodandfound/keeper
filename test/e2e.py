import asyncio, subprocess, time, json, sys
from playwright.async_api import async_playwright

async def main():
    srv = subprocess.Popen(['node', 'test/dev-server.mjs', 'serve'], cwd='/home/claude/keeper')
    time.sleep(1.2)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, accept_downloads=True, permissions=['microphone'])
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append('pageerror ' + str(e)))
            pg.on('console', lambda m: m.type == 'error' and errs.append('console ' + m.text))
            await pg.goto('http://localhost:8787/')
            await pg.wait_for_timeout(500)
            await pg.screenshot(path='/tmp/nd-1-capture-empty.png')
            # settings
            await pg.click('.tabs [data-v=settings]')
            f = pg.locator('#settings')
            for k, v in {'name': 'Omar Haddad', 'role': 'Founder', 'company': 'Good&Found', 'oneLiner': 'We help Gulf B2B companies grow pipeline', 'deckUrl': 'https://goodandfound.com/deck', 'calendarUrl': 'https://cal.com/omar', 'passcode': 'gitex'}.items():
                await f.locator(f'[name={k}]').fill(v)
            await pg.click('#settings button[type=submit]')
            await pg.click('#test'); await pg.wait_for_timeout(500)
            print('toast after test:', await pg.inner_text('#toast'))
            # capture
            await pg.click('.tabs [data-v=capture]')
            await pg.set_input_files('#in-front', '/tmp/card.jpg')
            await pg.wait_for_timeout(400)
            await pg.click('#rec'); await pg.wait_for_timeout(2300)
            await pg.screenshot(path='/tmp/nd-2-recording.png')
            await pg.click('#rec'); await pg.wait_for_timeout(600)
            assert await pg.is_enabled('#save')
            await pg.screenshot(path='/tmp/nd-3-ready-to-save.png')
            await pg.click('#save'); await pg.wait_for_timeout(300)
            await pg.screenshot(path='/tmp/nd-4-saved-processing.png')
            # second capture: typed only, no company
            await pg.click('.typed summary'); await pg.fill('#note', 'Ahmed, student, wants an internship. Cool. No card.')
            await pg.click('#save')
            await pg.wait_for_timeout(4000)
            await pg.click('.tabs [data-v=leads]'); await pg.wait_for_timeout(300)
            await pg.screenshot(path='/tmp/nd-5-list.png')
            print('list items:', await pg.locator('.li').count(), '| review count', await pg.inner_text('#c-review'))
            await pg.locator('.li').filter(has_text='Sara').click(); await pg.wait_for_timeout(300)
            await pg.screenshot(path='/tmp/nd-6-detail-top.png')
            await pg.click('.seg [data-t=hot]'); await pg.wait_for_timeout(200)
            await pg.locator('#compose').scroll_into_view_if_needed()
            await pg.screenshot(path='/tmp/nd-7-compose.png')
            await pg.click('[data-tier=formal]'); await pg.wait_for_timeout(200)
            await pg.locator('#compose').scroll_into_view_if_needed(); await pg.screenshot(path='/tmp/nd-8-formal.png')
            await pg.click('[data-tier=quick]'); await pg.click('[data-tweak=Shorter]'); await pg.wait_for_timeout(800)
            print('after tweak:', (await pg.input_value('#d-text'))[:80])
            # intercept wa.me navigation
            navs = []
            async def h(route):
                navs.append(route.request.url); await route.abort()
            await ctx.route('https://wa.me/**', h)
            await pg.click('[data-send=wa]', no_wait_after=True); await pg.wait_for_timeout(1200)
            print('wa url:', navs[:1])
            # reopen detail (navigation aborted keeps page)
            print('log text:', await pg.locator('.log').inner_text() if await pg.locator('.log').count() else 'none')
            await pg.click('#d-back'); await pg.wait_for_timeout(200)
            await pg.click('#filters [data-f=all]'); await pg.wait_for_timeout(200)
            await pg.screenshot(path='/tmp/nd-9-all.png')
            # export
            await pg.click('#export-open')
            async with pg.expect_download() as dl:
                await pg.click('#ex-csv')
            d = await dl.value; await d.save_as('/tmp/leads.csv')
            async with pg.expect_download() as dl2:
                await pg.click('#ex-vcf')
            d2 = await dl2.value; await d2.save_as('/tmp/leads.vcf')
            await b.close()
    finally:
        srv.terminate()
    print('ERRORS:', errs)
asyncio.run(main())
