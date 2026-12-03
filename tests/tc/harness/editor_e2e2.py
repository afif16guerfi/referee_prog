import json, sys
from playwright.sync_api import sync_playwright
BASE='http://127.0.0.1:3222'; R=[]
def ok(n,c,d=''): R.append((n,bool(c))); print(('PASS' if c else 'FAIL'),n,d)
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_context(viewport={'width':1400,'height':900}).new_page()
    errs=[]; pg.on('pageerror',lambda e:errs.append(str(e)+' | '+(getattr(e,'stack','') or '')[:400])); pg.on('console',lambda m: m.type=='error' and 'ERR_FAILED' not in m.text and 'googleapis' not in m.text and errs.append(m.text))
    pg.route(lambda u: 'googleapis' in u or 'gstatic' in u, lambda r: r.abort())
    pg.goto(BASE+'/__harness'); pg.wait_for_timeout(500)
    pg.evaluate("TD.need.vars(true)"); pg.wait_for_timeout(400)
    # --- رقم التجمع بأي صيغة
    vals=pg.evaluate("""(()=>{const d=TD.S.vars.find(v=>v.key==='رقم_التجمع');return ['الثاني',2,'3','التجمع الرابع','1/2',null,''].map(v=>TD.fmtValue(TD.rawValue(d,{promotion:{session:v},person:{}}),d))})()""")
    ok('رقم التجمع يحتفظ بالصيغة كما أُدخلت', vals==['الثاني','2','3','التجمع الرابع','1/2','',''], str(vals))
    # --- إخفاء المربع عند الفراغ (رسم حقيقي)
    px=pg.evaluate("""(async()=>{const mk=(hide)=>({w:600,h:200,items:[{id:'a',type:'text',x:10,y:10,w:580,h:80,rot:0,op:1,hidden:false,locked:false,dir:'rtl',align:'center',valign:'middle',pad:4,wrap:true,fit:'none',bgc:'#000000',bga:1,hideEmpty:hide,st:{f:'Cairo',z:40,w:700,i:false,u:false,c:'#ffffff'},runs:[{t:'t',s:'التجمع '},{t:'v',k:'رقم_التجمع'}]}],guides:{v:[],h:[]}});
      const dark=async(hide,val)=>{const c=document.createElement('canvas');c.width=600;c.height=200;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,600,200);TD.drawDoc(x,mk(hide),{values:{'رقم_التجمع':val},scale:1,fonts:{}});const d=x.getImageData(0,0,600,200).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]<128)n++;return n};
      return {noHideEmpty:await dark(false,''),hideEmpty:await dark(true,''),hideFilled:await dark(true,'الثالث')}})()""")
    ok('hideEmpty: فارغ ⇒ لا يُرسم شيء', px['hideEmpty']==0 and px['noHideEmpty']>0 and px['hideFilled']>0, str(px))
    # --- فتح المحرر وربط الشخص بدفعته
    pg.evaluate("TD.openEditor({bgId:'bg1',name:'اختبار2'})"); pg.wait_for_selector('#ed_ft',timeout=8000); pg.wait_for_timeout(300)
    pr=pg.evaluate("document.querySelector('#ed_promo').value")
    ok('الدفعة تُختار تلقائيًا للشخص المحدد', pr in ('pr1','pr2'), pr)
    other=pg.evaluate("(()=>{const s=document.querySelector('#ed_person');return s?s.options.length:-1})()")
    # --- تمرير الماوس يُظهر ×
    pg.click('[data-ed=addtext]'); pg.wait_for_timeout(200); pg.click('[data-ed=addtext]'); pg.wait_for_timeout(200)
    pg.keyboard.press('Escape'); 
    box=pg.evaluate("(()=>{const f=document.querySelector('#ed_ov .tdfr');const r=document.querySelector('#ed_ov').getBoundingClientRect();return f?1:0})()")
    # نحدد موضع عنصر عبر إطاره بعد تحديده
    pg.click('[data-ed=addtext]'); pg.wait_for_timeout(200)
    fr=pg.locator('#ed_ov .tdfr.sel'); bb=fr.bounding_box()
    pg.mouse.click(5,5)  # نقر فارغ لإلغاء التحديد (خارج اللوحة)
    pg.mouse.move(bb['x']+bb['width']/2, bb['y']+bb['height']/2); pg.wait_for_timeout(200)
    ok('تمرير المؤشر يُظهر × على العنصر', pg.locator('#ed_ov .tdfr .tdx').count()>=1)
    ok('× لا يغيّر قياس الإطار', abs(pg.locator('#ed_ov .tdfr').first.bounding_box()['width']-bb['width'])<2)
    # --- حفظ وإعادة فتح: حالة النص السفلي والنص متعدد الأسطر
    pg.check('#ed_ft'); pg.wait_for_timeout(200)
    pg.evaluate("document.querySelector('[data-ed=save]').click()"); pg.wait_for_timeout(600)
    pg.evaluate("document.querySelector('[data-ed=close]').click()"); pg.wait_for_timeout(500)
    if pg.locator('.tcov button', has_text='إغلاق').count(): pg.locator('.tcov button', has_text='إغلاق').first.click()
    pg.evaluate("TD.closeEditor && TD.closeEditor(true)"); pg.wait_for_timeout(300)
    pg.evaluate("TD.openEditor({designId:'d1'})"); pg.wait_for_selector('#ed_ft',timeout=8000); pg.wait_for_timeout(300)
    ok('إعادة فتح التصميم تحفظ حالة النص السفلي', pg.is_checked('#ed_ft'))
    # --- خطوط محجوزة: ظهور خط مرفوع باسم Sultan
    pg.evaluate("TD.closeEditor && TD.closeEditor(true)")
    ok('لا أخطاء JavaScript', not errs, str(errs[:3]))
    b.close()
bad=[n for n,c in R if not c]; print(f"\n{len(R)-len(bad)}/{len(R)} نجحت"); sys.exit(1 if bad else 0)
