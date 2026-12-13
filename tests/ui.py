"""Run from the repo root with Playwright for Python and system Chromium.
Requests are intercepted locally. No payment, mail, or auth service is contacted.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
import shutil
import gzip
import base64

SAMPLE = base64.b64encode(gzip.compress(b'<svg xmlns="http://www.w3.org/2000/svg" width="3840" height="4224"><rect width="100%" height="100%" fill="pink"/></svg>')).decode()

MOCK = """window.supabase={createClient(){
let owned=[], rows=[{id:'one',sender_email:'a@test.dev',recipient_email:'b@test.dev',user_id:'a',recipient_id:'b',subject:'Письмо',body:'Ваш текст',photos:[{path:'a/photo.jpg'}],card_id:'gold-polar',created_at:'2026-01-02T00:00:00Z'}]
rows.push({...rows[0],id:'two',card_id:null,created_at:'2025-12-01T00:00:00Z'})
return {auth:{onAuthStateChange(f){f('INITIAL_SESSION',{user:{email:'b@test.dev',id:'b'}})}},
channel(){return {on(){return this},subscribe(){return this}}},
storage:{from(){return {createSignedUrl:async()=>({data:{signedUrl:'/premium/gold-rose.webp'}}),
download:async()=>({data:await (await fetch('/premium/gold-polar.webp')).blob()})}}},
functions:{async invoke(name,{body}){if(body.action==='status')return {data:{mode:'live'}};
if(body.action==='buy')owned.push(body.card);
return {data:{status:owned.includes(body.card)?'paid':'pending'}}}},
rpc:async name=>({data:name==='lm_my_draft_key'?btoa('M'.repeat(32)):name==='lm_my_cards'?owned:name==='lovemail_open'?'2026-01-03T00:00:00Z':[{id:'a',user_id:'a',email:'a@test.dev'}]}),
from(table){if(table==="lm_card_art")return {select(){return this},eq(k,id){this.id=id;return this},maybeSingle(){return {data:this.id==='gold-cats'?{svg_gzip:'SAMPLE_DATA'}:null}}};return {select(){return this},order(){return this},range(){return {data:rows}},
insert(row){this.row=row;return this},single(){
rows.unshift({...this.row,created_at:'2026-01-03T00:00:00Z'});return {data:{id:this.row.id}}}}}}}}"""

def run(browser, demo):
    p=browser.new_page(service_workers='block',viewport={'width':390,'height':844})
    p.set_default_timeout(6500)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    def route(r):
        url=urlparse(r.request.url)
        path=Path(url.path.lstrip('/') or 'index.html')
        if url.hostname!='local.test' or '..' in path.parts:
            return r.abort()
        if path.name=='supabase.js' and not demo:
            return r.fulfill(body=MOCK.replace("SAMPLE_DATA",SAMPLE),content_type='application/javascript')
        if path.is_file():return r.fulfill(path=path)
        return r.fulfill(status=404)
    p.route('**/*',route)
    p.goto('https://local.test/?'+('demo=1' if demo else 'purchase=gold-cats'))
    if demo:
        p.wait_for_selector('.tile')
        assert p.locator('.tile').count()==25
        for category,n in [('love',10),('winter',10),('premium',5)]:
            p.click(f'[data-type={category}]')
            assert p.locator('.tile').count()==n
        for width in [320,360,375,390,768,1280]:
            p.set_viewport_size({'width':width,'height':850})
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
            if width in (320,390,1280):
                p.screenshot(path=f'/tmp/lm-{width}.png')
        p.click('[data-action=look][data-id=gold-cats]')
        assert 'Предпросмотр' in p.inner_text('#payment')
        assert p.locator('[data-action=buy]').count()==0
        p.click('#sheet [data-action=close]')
        p.click('nav [data-page=mail]')
    else:
        p.wait_for_selector('[data-action=buy]')
        assert '99' in p.inner_text('#payment')
        assert 'purchase' not in p.url
        p.click('[data-action=buy]')
        p.wait_for_selector('.fullSize[href^="blob:"]')
        p.wait_for_function('document.querySelector("#sheet .foil img").naturalWidth === 3840 && document.querySelector("#sheet .foil img").naturalHeight === 4224')
        p.click('[data-action=choose]')
        p.fill('#to','a@test.dev')
        p.fill('#body','Купленная открытка')
        p.click('#send')
        p.wait_for_selector('[data-folder=sent].active')
        p.click('[data-action=read]')
        assert 'Купленная открытка' in p.inner_text('#sheet')
        p.wait_for_selector('#sheet .fullSize[href]')
        p.click('#sheet [data-action=close]')
        p.click('[data-folder=inbox]')
        p.wait_for_selector('.thumb .art')
        p.click('.thumb img[data-photo][src]')
        p.wait_for_selector('#viewer[open]')
        p.keyboard.press('Escape')
    p.locator('[data-action=read]').first.click()
    p.wait_for_selector('#receipt:has-text("Прочитано")')
    if not demo:
        p.wait_for_selector('#sheet .fullSize[href]')
        p.click('#sheet .photos img[src]')
        p.wait_for_selector('#viewer[open] .enlarged')
        assert p.eval_on_selector('.enlarged','el => el.clientHeight === innerHeight && el.clientWidth === innerWidth')
        p.click('#viewer .round')
    p.click('[data-action=reply]')
    if not demo:
        assert p.locator('[data-design=plain]').get_attribute('aria-pressed')=='true'
    p.click('[data-design=winter]')
    p.fill('#body','Новогодний ответ')
    p.click('[data-action=preview]')
    p.click('[data-action=submit]')
    p.wait_for_selector('[data-folder=sent].active')
    p.locator('[data-action=read]').first.click()
    assert 'Новогодний ответ' in p.inner_text('#sheet')
    assert p.locator('#sheet .thread button').count()==2
    assert not errors,errors
    p.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    for demo in [True,False]:
        run(browser,demo)
        print('UI OK', 'demo' if demo else 'mock')
    browser.close()
