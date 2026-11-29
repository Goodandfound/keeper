import asyncio, subprocess, time, json
from playwright.async_api import async_playwright
async def main():
    srv = subprocess.Popen(['node', 'test/dev-server.mjs', 'serve'], cwd='/home/claude/keeper'); time.sleep(1.2)
    errs = []
    try:
        async with async_playwright() as p:
            b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream'])
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, permissions=['microphone'])
            pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append('pageerror ' + str(e)))
            reqs = []
            pg.on('request', lambda r: r.url.endswith('/api/extract') and reqs.append(r.post_data))
            await pg.goto('http://localhost:8787/'); await pg.wait_for_timeout(400)
            await pg.evaluate("localStorage.setItem('nd.settings', JSON.stringify({name:'Omar Haddad',company:'Good&Found',passcode:'gitex'}))")
            await pg.reload(); await pg.wait_for_timeout(300)
            # QR parsing unit checks in-page
            r = await pg.evaluate("""async () => { const m = await import('/gitex.js');
              return [m.parseQR('BEGIN:VCARD\\nVERSION:3.0\\nFN:Lina Haddad\\nORG:Blue Gulf;\\nTITLE:COO\\nTEL;TYPE=CELL:+971501112233\\nEMAIL:lina@bluegulf.ae\\nURL:https://www.linkedin.com/in/linahaddad\\nEND:VCARD'),
                      m.parseQR('https://www.linkedin.com/in/someone?utm=x'), m.parseQR('https://blinq.me/abc123'), m.parseQR('GX26-VIS-88412377'), m.parseQR('MECARD:N:Jaber,Omar;TEL:+97455551234;EMAIL:o@x.qa;;'),
                      await m.decodeQR('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')] }""")
            for x in r: print('QR', json.dumps(x)[:160])
            # capture one lead (Sara) first via typed note
            await pg.click('.typed summary'); await pg.fill('#note', 'Sara from Falcon Pay, SOC alerts.'); await pg.click('#save'); await pg.wait_for_timeout(2500)
            # import xlsx
            await pg.click('.tabs [data-v=leads]'); await pg.click('#import-open')
            await pg.screenshot(path='/tmp/im-1.png')
            await pg.set_input_files('#im-file', '/tmp/gitex-export.xlsx'); await pg.wait_for_timeout(500)
            print('SUMMARY:', await pg.inner_text('#im-summary'))
            print('MAP:', await pg.evaluate("[...document.querySelectorAll('#im-map select')].map(s=>s.dataset.f+'='+(s.selectedOptions[0]||{}).text).join(', ')"))
            await pg.screenshot(path='/tmp/im-2.png')
            await pg.click('#im-go'); await pg.wait_for_timeout(3500)
            await pg.click('#filters [data-f=all]'); await pg.wait_for_timeout(200)
            print('LIST:', [t.replace('\n',' | ') for t in await pg.locator('.li').all_inner_texts()])
            await pg.screenshot(path='/tmp/im-3.png')
            # csv import from another app
            await pg.click('#import-open'); await pg.set_input_files('#im-file', '/tmp/other-app.csv'); await pg.wait_for_timeout(300)
            print('CSV SUMMARY:', await pg.inner_text('#im-summary'))
            await pg.uncheck('#im-ai'); await pg.click('#im-go'); await pg.wait_for_timeout(500)
            # open Omar (no AI yet) -> research button exists
            await pg.locator('.li').filter(has_text='Omar').click(); await pg.wait_for_timeout(300)
            print('has research btn:', await pg.locator('#d-research').count(), '| name:', await pg.inner_text('#d-name'))
            await pg.screenshot(path='/tmp/im-4.png')
            # add context to Omar
            await pg.click('#d-context'); await pg.wait_for_timeout(300)
            print('banner:', await pg.inner_text('#attach-banner'), '| save btn:', await pg.inner_text('#save'))
            await pg.screenshot(path='/tmp/im-5.png')
            await pg.click('.typed summary'); await pg.fill('#note', 'Omar wants our GTM benchmark for his portfolio. I promised it Friday.'); await pg.click('#save'); await pg.wait_for_timeout(3500)
            last = json.loads(reqs[-1]); print('extract got known:', last.get('known',{}).get('name'), last.get('known',{}).get('company'))
            await pg.locator('.li').filter(has_text='Omar').click(); await pg.wait_for_timeout(300)
            print('after context name/company:', await pg.inner_text('.who'))
            print('promise shown:', await pg.locator('#d-promise').count())
            # sara merged email untouched + country filled?
            await pg.click('#d-back'); await pg.locator('.li').filter(has_text='Sara').first.click(); await pg.wait_for_timeout(200)
            print('sara log:', await pg.locator('.log').inner_text() if await pg.locator('.log').count() else 'none')
            await b.close()
    finally: srv.terminate()
    print('ERRORS:', errs)
asyncio.run(main())
