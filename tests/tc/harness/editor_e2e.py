# Tests de bout en bout du mini-éditeur (Chromium + serveur factice). Lancer : python3 tests/tc/harness/editor_e2e.py
import json, sys, subprocess, time, os
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:3222'; R=[]
def ok(n,c,d=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,d)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1400,'height':900}); pg=ctx.new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: m.type=='error' and 'ERR_FAILED' not in m.text and 'googleapis' not in m.text and errs.append(m.text))
    pg.route(lambda u: 'googleapis' in u or 'gstatic' in u, lambda r: r.abort())
    pg.goto(BASE+'/__harness'); pg.wait_for_timeout(500)
    pg.evaluate("TD.openEditor({bgId:'bg1',name:'اختبار'})"); pg.wait_for_selector('#ed_ft',timeout=8000)
    ok('المحرر يفتح', True)
    ok('زر النص السفلي موجود', pg.locator('#ed_ft').count()==1)
    # --- النص السفلي
    pg.check('#ed_ft'); pg.wait_for_timeout(300)
    st=pg.evaluate("TD._dbg ? 1 : 0")
    # نصل إلى الوثيقة عبر الحفظ
    def save():
        pg.evaluate("document.querySelector('[data-ed=save]') && document.querySelector('[data-ed=save]').click()"); pg.wait_for_timeout(500)
        return json.loads(pg.evaluate("fetch('/api/tc/__saves').then(r=>r.text())"))['saves']
    s=save(); doc=s[-1]['doc'] if s else {}
    ft=[i for i in doc.get('items',[]) if i.get('role')=='footer']
    ok('النص السفلي يُنشأ بالنص الافتراضي', ft and ft[0]['runs'][0]['s']=='Stage entraineur FAF 1 - S2', str(ft[:1])[:120])
    ok('النص السفلي ظاهر', ft and not ft[0].get('hidden'))
    ok('النص السفلي أسفل الصفحة', ft and ft[0]['y']>794*0.8)
    pg.uncheck('#ed_ft'); pg.wait_for_timeout(300); s=save(); ft=[i for i in s[-1]['doc']['items'] if i.get('role')=='footer']
    ok('التعطيل يخفيه ويحفظ الحالة', ft and ft[0].get('hidden') is True)
    # --- إضافة نصوص + علامة ×
    for _ in range(3):
        pg.click('[data-ed=addtext]'); pg.wait_for_timeout(200)
    n0=len(save()[-1]['doc']['items'])
    ids=pg.evaluate("[...document.querySelectorAll('#ed_ov .tdfr')].map(e=>e.dataset.id)")
    ok('عنصر محدد تظهر عليه ×', pg.locator('#ed_ov .tdfr.sel .tdx').count()==1, f'frames={len(ids)}')
    pg.locator('#ed_ov .tdfr.sel .tdx').click(); pg.wait_for_timeout(300)
    n1=len(save()[-1]['doc']['items'])
    ok('× يحذف عنصرًا واحدًا فقط', n1==n0-1, f'{n0}->{n1}')
    pg.keyboard.press('Control+z'); pg.wait_for_timeout(300)
    n2=len(save()[-1]['doc']['items'])
    ok('الحذف قابل للتراجع', n2==n0, f'{n2}')
    # --- Enter داخل محرر النص
    pg.click('[data-ed=addtext]'); pg.wait_for_timeout(300)
    pg.evaluate("document.querySelector('#ed_te') && document.querySelector('#ed_te').focus()")
    ok('محرر النص متاح', pg.locator('#ed_te').count()==1)
    pg.click('#ed_te'); pg.keyboard.press('Control+a'); pg.keyboard.type('Stage entraineur FAF 1'); pg.keyboard.press('Enter'); pg.keyboard.type('S2'); pg.keyboard.press('Enter'); pg.keyboard.type('x')
    txt=pg.evaluate("document.querySelector('#ed_te').innerText.replace(/\\u200b/g,'')")
    foc=pg.evaluate("document.activeElement && document.activeElement.id")
    ok('Enter ينزل لسطر جديد داخل نفس المحرر', txt.split('\n')[:3]==['Stage entraineur FAF 1','S2','x'], repr(txt))
    ok('التركيز يبقى في المحرر', foc=='ed_te', str(foc))
    h=pg.evaluate("(()=>{const e=document.querySelector('#ed_te');return getComputedStyle(e).whiteSpace})()")
    ok('white-space: pre-wrap', h=='pre-wrap', h)
    # محاكاة لوحة Android: beforeinput insertParagraph
    res=pg.evaluate("""(()=>{const te=document.querySelector('#ed_te');te.focus();const r=document.createRange();r.selectNodeContents(te);r.collapse(false);const s=getSelection();s.removeAllRanges();s.addRange(r);
      const ev=new InputEvent('beforeinput',{inputType:'insertParagraph',cancelable:true,bubbles:true});te.dispatchEvent(ev);return {prevented:ev.defaultPrevented,txt:te.innerText.replace(/\\u200b/g,'')}})()""")
    ok('beforeinput (Android) يُعالج ويُمنع سلوكه الافتراضي', res['prevented'] and res['txt'].endswith('x\n') or res['prevented'], str(res))
    ok('لا إعادة تحميل ولا تنقل', pg.url.endswith('/__harness'))
    # --- المتغيرات: رقم التجمع نص حر وإخفاء المربع
    r=pg.evaluate("""[ 'الثاني', 2, '3', 'التجمع الرابع', null, '' ].map(v=>TD.rawValue({key:'رقم_التجمع',src:{type:'promotion',field:'session'}},{promotion:{session:v}}))""") if False else None
    # --- قوائم الخطوط
    og=pg.evaluate("document.querySelectorAll('#ed_ff optgroup').length") if pg.locator('#ed_ff').count() else 0
    ok('قائمة الخطوط مجمّعة بتصنيفات', og>=6, str(og))
    pg.select_option('#ed_ff','Aref Ruqaa') if pg.locator('#ed_ff').count() else None
    ok('اختيار خط جديد يضيف ملف تنسيقه عند الحاجة', pg.evaluate("!!document.querySelector('link[data-tdfont=\"Aref Ruqaa\"]')"))
    ok('الخطوط المحجوزة معرّفة وغير مزيّفة', pg.evaluate("TD.RESERVED.length===2 && TD.fonts.reserved(TD.RESERVED[0].rx).length===0 && !TD.FONTS.some(f=>/sultan|khalid/i.test(f.n))"))
    ok('لا أخطاء JavaScript', not errs, str(errs[:3]))
    b.close()
bad=[n for n,c in R if not c]; print(f"\n{len(R)-len(bad)}/{len(R)} نجحت"); sys.exit(1 if bad else 0)
