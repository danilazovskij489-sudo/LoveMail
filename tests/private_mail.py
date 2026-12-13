"""Two local accounts. Simulated Storage and Postgres, real browser Web Crypto."""
import shutil
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

MOCK = """const profiles=[{id:"a",email:"a@example.test"},{id:"b",email:"b@example.test"}];
let current=profiles[0],handler;
window.sent=[];window.reads=[];
window.media=new Map();
window.opened=0;
window.changeAccount=index=>{
  current=profiles[index];
  handler("SIGNED_IN",{user:current})
};
window.supabase={createClient:()=>({
 auth:{
   onAuthStateChange(f){handler=f;f("INITIAL_SESSION",{user:current})},
   async signOut(){handler("SIGNED_OUT",null);return {}}
 },
 channel(){return {on(){return this},subscribe(){return this}}},removeChannel(){},
 storage:{from(bucket){return {
   async upload(path,data){media.set(bucket+"/"+path,data);return{}},
   async download(path){return {data:media.get(bucket+"/"+path)}}}}},
 async rpc(name,args){
   if(name==="lm_my_draft_key" && window.failedLoad)return {error:{message:"offline"}};
   if(name==="lm_my_draft_key" && args.expected===current.id)return {data:btoa(current.id.repeat(32))};
   if(name==="lovemail_users")return {data:profiles};
   if(name==="lovemail_recipient")return {data:profiles.filter(c=>c.email===args.target_email).map(c=>({user_id:c.id}))};
   if(name==="lovemail_open"){
     opened++;
     const time=new Date().toISOString();
     sent.find(l=>l.id===args.letter_id).opened_at=time;
     return {data:time};
   }
   return {data:[]}
 },
 from(){return {
    select(fields){this.fields=fields;return this},order(){return this},
    in(key,ids){return {data:structuredClone(sent.filter(l=>ids.includes(l[key])))}},
    range(){
      reads.push(this.fields);
      return {data:structuredClone(this.fields==="*"?sent:sent.map(({id,updated_at,opened_at,favorite})=>
        ({id,updated_at,opened_at,favorite})))}
    },
    insert(row){this.row=row;return this},single(){
     sent.unshift({...this.row,opened_at:null,created_at:new Date().toISOString()});return {data:{id:this.row.id}}}
 }}
})}"""
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=shutil.which("chromium"))
    page=browser.new_page(service_workers='block',viewport={'width':360,'height':810})
    page.set_default_timeout(10000)
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    def route(r):
        url=urlparse(r.request.url)
        path=Path(url.path.lstrip("/") or "index.html")
        if url.hostname!="local.test" or ".." in path.parts:
            return r.abort()
        if path.name=="supabase.js":
            return r.fulfill(body=MOCK,content_type='application/javascript')
        if path.is_file():
            return r.fulfill(path=path)
        return r.fulfill(status=404)
    page.route("**/*",route)
    page.goto('https://local.test/')
    page.wait_for_selector("#mail")
    page.evaluate("""localStorage.setItem("love_a_drafts",JSON.stringify([{id:"draft1",subject:"Private subject",body:"Draft before migration",recipient_email:"b@example.test"}]))""")
    page.reload()
    page.wait_for_function('!localStorage.getItem("love_a_drafts") && Object.keys(localStorage).some(k=>k.endsWith(":draft1"))')
    page.click("[data-folder=drafts]")
    assert "Private subject" not in page.inner_text("#letters")
    assert "Draft before migration" not in page.evaluate("JSON.stringify(localStorage)")
    page.click("#snippets")
    page.wait_for_selector("#letters b:has-text('Private subject')")
    page.click('[data-action=resume]')
    assert page.input_value("#body")=="Draft before migration"
    page.check("#sealed")
    message="Это личное сообщение 🌹"
    page.fill("#body",message)
    page.set_input_files("#photos","premium/gold-cats.webp")
    page.wait_for_selector('#draftState:has-text("зашифрован")')
    page.click('[data-action=preview]')
    page.click('#sheet .photos img')
    page.wait_for_selector("#photoImage:visible")
    assert page.evaluate('media.size') == 0
    page.click("#photoClose")
    page.locator('#sheet [data-action=close]').first.click()
    page.locator("#sealOption").scroll_into_view_if_needed()
    page.screenshot(animations="disabled",path="/tmp/mail-editor.png")
    assert message not in page.evaluate("JSON.stringify(localStorage)")
    page.click("#send")
    page.wait_for_selector("#protect")
    page.screenshot(animations="disabled",path="/tmp/mail-password.png")
    page.click("[data-action=generate]")
    phrase=page.input_value("#phrase")
    assert phrase and phrase==page.input_value("#confirmPhrase")
    page.click("#protect [type=submit]")
    page.wait_for_selector("[data-folder=sent].active")
    content=page.evaluate("JSON.stringify([sent, localStorage])")
    for fragment in [phrase,message,"Private subject","gold-cats.webp"]:
        assert fragment not in content,fragment
    assert page.evaluate('sent[0].body.startsWith("LM1.") && media.size===1')
    assert page.evaluate('Array.from(media.values())[0].type')=="application/octet-stream"
    assert page.evaluate('Object.keys(localStorage).every(k=>!k.endsWith(":draft1"))')
    page.evaluate("changeAccount(1)")
    page.wait_for_selector('[data-folder=inbox].active')
    page.wait_for_selector(".entry.unread")
    page.screenshot(animations="disabled",path="/tmp/mail-inbox.png")
    assert message not in page.inner_text("#letters")
    assert page.locator("#letters .thumb img, #letters .photoThumb").count()==0
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.click("[data-action=read]")
    page.fill("#phrase","incorrect guess")
    page.click("#unlock [type=submit]")
    page.wait_for_selector('#dialogNotice:has-text("Неверный пароль")')
    assert page.evaluate("opened") == 0
    assert message not in page.inner_text("#sheet")
    page.fill("#phrase",phrase)
    page.click("#unlock [type=submit]")
    page.wait_for_selector('#receipt:has-text("Прочитано")')
    page.wait_for_function('document.querySelector("#sheet .photos img")?.naturalWidth===560')
    assert page.evaluate("opened") == 1
    page.click("#sheet .photos img")
    page.wait_for_selector("#photoImage:visible")
    assert page.locator('#photoImage').evaluate('img=>img.naturalWidth===560')
    assert not page.locator("#photoNext").is_visible()
    page.click("#photoClose")
    assert page.locator("#modal").is_visible()
    assert message in page.inner_text("#sheet")
    assert 'Private subject' in page.inner_text("#sheet")
    page.evaluate("window.reads=[]; document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_function('window.reads.length>0')
    assert page.evaluate('window.reads')==['id,updated_at,opened_at,favorite']
    page.click('[data-action=reply]')
    assert page.is_checked("#sealed")
    assert "LM1." not in page.inner_text("#quoted")
    assert page.input_value("#to")=="a@example.test"
    page.fill("#body","Получено")
    page.click("#send")
    page.fill("#phrase",phrase)
    page.fill("#confirmPhrase",phrase)
    page.click("#protect [type=submit]")
    page.wait_for_selector("[data-folder=sent].active")
    assert page.evaluate("sent[0].reply_to===sent[1].id")
    page.evaluate("changeAccount(0)")
    page.wait_for_selector('[data-folder=inbox].active')
    page.click('[data-action=read]')
    page.fill("#phrase",phrase)
    page.click("#unlock [type=submit]")
    page.wait_for_selector('.lettertext:has-text("Получено")')
    page.evaluate("""Object.defineProperty(document,"hidden",{value:true,configurable:true});
        document.dispatchEvent(new Event('visibilitychange'))""")
    assert "Получено" not in page.inner_html("#sheet")
    page.evaluate("""delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))""")
    page.click("#profile")
    page.click("#sheet [data-action=logout]")
    page.wait_for_selector("#gallery")
    assert "Получено" not in page.inner_html("body")
    page.evaluate('window.failedLoad=true;changeAccount(1)')
    page.wait_for_selector('#toast:has-text("Не все черновики")')
    page.click('header [data-action=write]')
    page.fill("#body","После восстановления связи")
    page.wait_for_selector('#draftState:has-text("Не удалось")')
    assert "После восстановления связи" not in page.evaluate("JSON.stringify(localStorage)")
    page.evaluate('window.failedLoad=false;window.dispatchEvent(new Event("online"))')
    page.wait_for_selector('#draftState:has-text("зашифрован")')
    page.evaluate("changeAccount(0)")
    page.wait_for_selector("#mail")
    page.click("[data-folder=drafts]")
    page.wait_for_selector('#letters:has-text("Нет черновиков")')
    page.evaluate("changeAccount(1)")
    page.wait_for_selector("[data-folder=inbox].active")
    page.click("[data-folder=drafts]")
    page.click("[data-action=resume]")
    assert page.input_value("#body")=="После восстановления связи"
    assert not errors,errors
    print("Private letters, attachments, read receipt, encrypted drafts, reply and logout OK")
    browser.close()
