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
let owned=[], rows=[{id:'one',sender_email:'a@test.dev',recipient_email:'b@test.dev',user_id:'a',recipient_id:'b',subject:'Письмо',body:'Ваш текст',photos:[{path:'a/photo.jpg'},{path:'a/photo-2.jpg'}],card_id:'gold-polar',created_at:'2026-01-02T00:00:00Z'}]
window.testRows=rows;
return {auth:{onAuthStateChange(f){f('INITIAL_SESSION',{user:{email:'b@test.dev',id:'b'}})}},
removeChannel(){},channel(){return {on(){return this},subscribe(){return this}}},
storage:{from(){return {createSignedUrl:async()=>({data:{signedUrl:'/premium/gold-rose.webp'}}),
download:async path=>({data:await (await fetch(path.endsWith('2.jpg')?'/premium/gold-rose.webp':'/premium/gold-cats.webp')).blob()})}}},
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
    if demo:
        p.wait_for_selector('[data-folder=all].active')
        p.wait_for_selector('#letters > .entry:nth-child(3)')
        assert p.locator('#letters > .entry').count()==3
        assert 'Письма' in p.inner_text('nav [data-page=mail]')
        p.click('[data-folder=inbox]')
        assert p.locator('#letters > .entry').count()==2
        p.click('[data-folder=sent]')
        assert p.locator('#letters > .entry').count()==1
        p.fill('#search','нет совпадений')
        p.click('nav [data-page=mail]')
        assert p.locator('#letters > .entry').count()==3 and not p.input_value('#search')
        p.wait_for_selector('.readEntry .thumb svg.art')
        p.screenshot(animations="disabled",path='/tmp/letters-demo.png')
    else:
        p.wait_for_selector('.photoThumb.ready .thumb .foil img')
        p.wait_for_function('document.querySelector(".photoThumb > img").naturalWidth === 160')
        assert 'Ваш текст' not in p.inner_text("#letters")
        p.screenshot(animations="disabled",path='/tmp/letters-thumb.png')
        p.click('.photoThumb')
        p.wait_for_selector("#photoImage:visible")
        assert p.inner_text("#photoCount") == "1 / 2"
        assert p.locator('#photoViewer').bounding_box()==dict(x=0,y=0,width=390,height=844)
        assert not p.locator('#modal').is_visible()
        assert p.locator('#photoImage').evaluate('el=>el.naturalWidth===560 && getComputedStyle(el).objectFit==="contain"')
        p.screenshot(animations="disabled",path='/tmp/letters-full.png')
        p.mouse.move(330,410)
        p.mouse.down()
        p.mouse.move(70,404,steps=6)
        p.mouse.up()
        p.wait_for_selector('#photoCount:has-text("2 / 2")')
        p.wait_for_selector('#photoImage:visible')
        p.click("#photoZoom")
        assert p.locator('#photoImage').bounding_box()['width']==780
        p.click("#photoZoom")
        p.keyboard.press("ArrowLeft")
        p.wait_for_selector('#photoCount:has-text("1 / 2")')
        p.click("#photoClose")
        assert not p.locator('#photoViewer').is_visible()
        assert not p.locator('#photoImage').get_attribute('src')
        assert not p.locator('#modal').is_visible()
        p.set_viewport_size({'width':1440,'height':900})
        p.click(".photoThumb")
        p.wait_for_selector('#photoImage:visible')
        assert p.locator('#photoViewer').bounding_box()==dict(x=0,y=0,width=1440,height=900)
        if p.locator('#photoExpand').is_visible():
            p.click('#photoExpand')
            p.wait_for_function('document.fullscreenElement?.id==="photoStage"')
            p.click('#photoExpand')
            p.wait_for_function('!document.fullscreenElement')
        p.screenshot(animations="disabled",path='/tmp/letters-wide.png')
        p.keyboard.press('Escape')
        p.wait_for_selector('#photoViewer',state='hidden')
        p.set_viewport_size({'width':320,'height':760})
        p.evaluate("""testRows.push({...testRows.at(-1),id:'photos',card_id:null,photos:[{path:'a/photo-2.jpg'}]},
          {...testRows.at(-1),id:'ordinary',card_id:null,photos:[]},
          {...testRows.at(-1),id:'card',card_id:'tree',photos:[]})""")
        p.click('[data-action=refresh]')
        p.locator(".photoThumb.ready").nth(1).wait_for()
        p.wait_for_selector('[data-id=card] .thumb svg.art')
        assert p.locator('[data-id=ordinary] .thumb .ico').count()==1
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert 'removeChannel' not in p.inner_text('#toast')
        p.locator('[data-id=card] .thumb svg.art').scroll_into_view_if_needed()
        p.screenshot(animations="disabled",path='/tmp/letters-small.png')
        p.locator('.photoThumb').nth(1).click()
        p.wait_for_selector('#photoImage:visible')
        assert p.inner_text("#photoCount") == "1 / 1"
        p.click('#photoClose')
        p.set_viewport_size({'width':390,'height':844})
    p.locator('[data-action=read]').first.click()
    p.wait_for_selector('#receipt:has-text("Прочитано")')
    if not demo:
        p.wait_for_selector('#sheet .fullSize[href]')
        p.locator('#sheet .photos img[src]').first.click()
        p.wait_for_selector('#photoImage:visible')
        p.click('#photoNext')
        p.wait_for_selector('#photoCount:has-text("2 / 2")')
        p.wait_for_selector('#photoImage:visible')
        p.keyboard.press("Escape")
        p.wait_for_selector('#photoViewer',state='hidden')
        assert p.locator('#modal').is_visible()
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
