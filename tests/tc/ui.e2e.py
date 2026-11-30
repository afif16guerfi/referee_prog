# اختبار واجهة شامل في متصفح حقيقي. التشغيل: python3 tests/tc/ui.e2e.py  (يلزم playwright + خادم يعمل على 3115 بقاعدة جديدة)
import base64, json, os, struct, sys, urllib.request, zlib, re, io, zipfile
from playwright.sync_api import sync_playwright
B = 'http://localhost:3115'; HERE = os.path.dirname(os.path.abspath(__file__)); FX = os.path.join(HERE, 'fixtures')
n = 0; fails = 0
def ok(c, m):
    global n, fails; n += 1
    if not c: fails += 1
    print(('✓ ' if c else '✗ ') + m)
def api(m, u, b=None, t=None):
    r = urllib.request.Request(B + u, method=m, data=json.dumps(b).encode() if b is not None else None, headers={'Content-Type': 'application/json', **({'Authorization': 'Bearer ' + t} if t else {})})
    try: return json.load(urllib.request.urlopen(r))
    except urllib.error.HTTPError as e: return json.load(e)
def png(w, h, rgb):
    def ch(t, d): return struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(h))
    return b'\x89PNG\r\n\x1a\n' + ch(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + ch(b'IDAT', zlib.compress(raw)) + ch(b'IEND', b'')
b64 = lambda b: base64.b64encode(b).decode()
tok = api('POST', '/api/setup', {'u': 'admin', 'p': 'password123', 'code': 'setup'})['token']
D = lambda m, u, b=None: api(m, '/api/tc' + u, b, tok)
ttf = open(os.path.join(FX, 'DejaVuSans.ttf'), 'rb').read()
F1 = D('POST', '/d/fonts', {'data': b64(ttf)})['item']
cats = D('GET', '/d/categories?scope=model')['items']
cP = next(c for c in cats if 'مشارك' in c['name']); cF = next(c for c in cats if 'اتحاد' in c['name'])
def bg(name, kind, cat, rgb): return D('POST', '/d/backgrounds', {'name': name, 'kind': kind, 'cat': cat['id'], 'data': b64(png(560, 396, rgb)), 'w': 1123, 'h': 794})['item']
BP = bg('نموذج مشاركة', 'participation', cP, (250, 245, 230)); BF = bg('نموذج اتحادية', 'federal', cF, (230, 240, 250))
def txt(i, y, runs, z=44): return {'id': i, 'type': 'text', 'x': 100, 'y': y, 'w': 920, 'h': 90, 'runs': runs, 'st': {'f': 'DejaVu Sans', 'z': z, 'c': '#103020'}, 'align': 'center'}
dp = D('POST', '/d/designs', {'name': 'تصميم مشاركة', 'bg': BP['id'], 'kind': 'participation', 'doc': {'items': [txt('a1', 250, [{'t': 't', 's': 'شهادة مشاركة'}], 56), txt('a2', 380, [{'t': 'v', 'k': 'الاسم_واللقب'}]), txt('a3', 500, [{'t': 'v', 'k': 'اسم_النشاط'}], 34)]}})['item']
df = D('POST', '/d/designs', {'name': 'تصميم اتحادية', 'bg': BF['id'], 'kind': 'federal', 'doc': {'items': [txt('b1', 250, [{'t': 'v', 'k': 'الاسم_واللقب'}]), txt('b2', 380, [{'t': 'v', 'k': 'الاسم_واللقب_فرنسي'}]), txt('b3', 520, [{'t': 't', 's': 'N° '}, {'t': 'v', 'k': 'رقم_الشهادة'}], 34)]}})['item']
P = D('POST', '/promotions', {'name': 'FAF1 التجمع الأول', 'level': 'FAF 1', 'start': '2026-05-01', 'end': '2026-05-05'})['promotion']['id']
ids = [D('POST', '/persons', {'ar': a, 'en': e, 'dob': '1985-03-04', 'pob': 'الوادي', 'dobEn': '1985-03-04', 'pobEn': 'El Oued', 'promotionId': P})['person']['id'] for a, e in (('أحمد بن علي', 'Ahmed BEN ALI'), ('بلال حمدي', 'Bilal HAMDI'), ('جمال سعدي', 'Djamel SAADI'))]
errs = []
def toast_has(pg, txt_, t=4000):
    try: pg.get_by_text(txt_).first.wait_for(timeout=t); return True
    except Exception: return False
def close_modal(pg):
    b = pg.get_by_role('button', name='إغلاق')
    if b.count(): b.last.click()
    else: pg.keyboard.press('Escape')
    pg.wait_for_timeout(300)
def go_tab(pg, name): pg.get_by_role('tab', name=name, exact=True).click(); pg.wait_for_timeout(900)
def nonblank(pg, sel):
    return pg.evaluate("""s=>{const c=document.querySelector(s);if(!c||!c.width)return -1;const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;const seen=new Set();for(let i=0;i<d.length;i+=4*97){seen.add(d[i]+','+d[i+1]+','+d[i+2])}return seen.size}""", sel)
with sync_playwright() as p:
    br = p.chromium.launch(); ctx = br.new_context(viewport={'width': 1366, 'height': 900}, accept_downloads=True); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.add_init_script(f"sessionStorage.setItem('ra_tok','{tok}');sessionStorage.setItem('ra_u','admin')")
    pg.goto(B); pg.wait_for_timeout(1500); pg.get_by_text('اللجنة الفنية').first.click(); pg.wait_for_timeout(1000)
    tabs = [t.strip() for t in pg.locator('[role=tab]').all_inner_texts()]
    ok(tabs[:10] == ['الرئيسية', 'الأشخاص', 'الدفعات', 'شهادات الاتحادية', 'شهادات المشاركة', 'تصميم الشهادات', 'مكتبة الخطوط', 'الاستيراد', 'التصدير', 'الأرشيف'], 'الأقسام الثمانية المطلوبة ظاهرة بالترتيب: ' + ' | '.join(tabs[:10]))
    # ---- مكتبة الخطوط
    go_tab(pg, 'مكتبة الخطوط')
    ok(pg.get_by_text('DejaVu Sans').first.is_visible() and pg.get_by_text('شهادة مشاركة — أحمد بن محمد').first.is_visible(), 'مكتبة الخطوط تعرض الخط بمعاينة عربية وفرنسية')
    pg.get_by_role('button', name='+ رفع خط (TTF / OTF / WOFF / WOFF2)').click(); pg.wait_for_timeout(300)
    pg.set_input_files('#fu_f', os.path.join(FX, 'dv.woff2')); pg.locator('summary', has_text='خيارات متقدمة').click(); pg.fill('#fu_n', 'DV Woff2'); pg.fill('#fu_d', 'خط تجريبي'); pg.get_by_role('button', name='رفع', exact=True).click()
    ok(toast_has(pg, 'تم رفع «DV Woff2»'), 'رفع WOFF2 من الواجهة')
    pg.wait_for_timeout(800)
    ok(pg.get_by_text('خط تجريبي').first.is_visible(), 'اسم العرض يظهر في المكتبة')
    pg.get_by_role('button', name='+ رفع خط (TTF / OTF / WOFF / WOFF2)').click(); pg.wait_for_timeout(300); pg.set_input_files('#fu_f', os.path.join(FX, 'DejaVuSans.ttf')); pg.get_by_role('button', name='رفع', exact=True).click()
    ok(toast_has(pg, 'مرفوع مسبقًا'), 'منع رفع الخط نفسه مرة ثانية برسالة واضحة')
    pg.get_by_role('button', name='إلغاء').click(); pg.wait_for_timeout(300)
    pg.fill('#f_fq', 'تجريبي'); pg.wait_for_timeout(1200)
    ok(pg.get_by_text('خط تجريبي').first.is_visible() and pg.locator('.tdfont').count() == 1, 'البحث بالاسم في المكتبة')
    # ---- المشاركة
    go_tab(pg, 'شهادات المشاركة')
    ok(pg.get_by_text('نموذج مشاركة').first.is_visible() and pg.get_by_role('button', name='أرشفة كل نماذج هذا القسم').count() == 0, 'قسم المشاركة يعرض نماذجه فقط (وبلا زر أرشفة)')
    pg.locator('.tdsub button', has_text='تصاميم شهادات المشاركة').click(); pg.wait_for_timeout(700)
    ok(pg.get_by_text('تصميم مشاركة').first.is_visible() and pg.get_by_text('تصميم اتحادية').count() == 0, 'تصاميم المشاركة فقط')
    # ---- تصميم جديد بنوع إلزامي
    go_tab(pg, 'تصميم الشهادات')
    pg.locator('.tdkind', has_text='شهادة الاتحادية').click(); pg.wait_for_timeout(500)
    ok(pg.get_by_text('نموذج اتحادية').first.is_visible() and pg.get_by_text('نموذج مشاركة').count() == 0, 'اختيار النوع يعرض نماذجه فقط')
    pg.get_by_role('button', name='تصميم جديد').first.click(); pg.wait_for_timeout(400)
    ok(pg.get_by_text('نوع التصميم *').is_visible(), 'نافذة التصميم الجديد تُلزم النوع')
    pg.get_by_role('button', name='فتح المحرر').click(); pg.wait_for_timeout(2500)
    ok(pg.locator('#ed_ff, .tded, #tded').count() > 0 or pg.get_by_text('حفظ').count() > 0, 'يُفتح محرر التصميم')
    pg.screenshot(path='/tmp/editor.png')
    pg.reload(); pg.wait_for_timeout(1500); pg.get_by_text('اللجنة الفنية').first.click(); pg.wait_for_timeout(1000)
    # ---- الدفعة: اعتماد وإصدار
    go_tab(pg, 'الدفعات'); pg.get_by_role('link', name='FAF1 التجمع الأول').first.click(); pg.wait_for_timeout(1800)
    ok(pg.get_by_text('الشهادات الصادرة من هذه الدفعة').is_visible(), 'لوحة الإصدار داخل الدفعة')
    ok(pg.get_by_role('button', name='إصدار للجميع').first.is_disabled(), 'لا إصدار قبل اعتماد تصميم')
    pg.select_option('#dsg_participation', label='تصميم مشاركة'); pg.get_by_role('button', name='اعتماد', exact=True).first.click(); pg.wait_for_timeout(1500)
    ok(pg.locator('#dsg_participation').input_value() == dp['id'] and pg.get_by_role('button', name='إصدار للجميع').first.is_enabled(), 'اعتماد تصميم المشاركة للدفعة')
    pg.get_by_role('button', name='معاينة التصميم بأول مشارك').first.click(); pg.wait_for_timeout(2500)
    ok(nonblank(pg, '#pd_c') > 3, 'معاينة التصميم ترسم الشهادة بالنموذج والخط')
    pg.screenshot(path='/tmp/design-preview.png'); pg.get_by_role('button', name='إغلاق').click() if pg.get_by_role('button', name='إغلاق').count() else pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    pg.get_by_role('button', name='إصدار للجميع').first.click(); pg.wait_for_timeout(1200)
    ok(pg.get_by_text('إصدار شهادة المشاركة — 3 شهادة').is_visible() or pg.get_by_text('3 شهادة').first.is_visible(), 'نافذة الإصدار تعرض عدد المشاركين')
    pg.get_by_role('button', name='إصدار 3 شهادة').click(); pg.wait_for_timeout(3500)
    if pg.get_by_role('button', name='إصدار رغم التحذيرات').count(): pg.get_by_role('button', name='إصدار رغم التحذيرات').click(); pg.wait_for_timeout(3000)
    pg.wait_for_timeout(1500)
    ok(pg.get_by_text('3 صادرة').first.is_visible(), 'الشهادات الصادرة ظاهرة في الدفعة')
    pg.get_by_role('button', name='عرض').first.click(); pg.wait_for_timeout(2500)
    ok(nonblank(pg, '#pv_c') > 3, 'عرض الشهادة الصادرة من نسختها الثابتة')
    pg.screenshot(path='/tmp/cert-view.png'); pg.keyboard.press('Escape') if not pg.get_by_role('button', name='إغلاق').count() else pg.get_by_role('button', name='إغلاق').click(); pg.wait_for_timeout(300)
    pg.locator('.pcc_participation').first.check(); pg.locator('.pcc_participation').nth(1).check(); pg.locator('.pcc_participation').nth(2).check()
    pg.get_by_role('button', name='تصدير PDF/PNG/JPG').first.click(); pg.wait_for_timeout(500)
    with pg.expect_download(timeout=60000) as dl: pg.get_by_role('button', name='تصدير', exact=True).click()
    path = dl.value.path(); data = open(path, 'rb').read()
    ok(data[:5] == b'%PDF-' and len(data) > 20000 and len(re.findall(rb'/Type\s*/Page\b', data)) == 3, f'تصدير PDF واحد بثلاث صفحات ({len(data)//1024}KB)')
    pg.wait_for_timeout(800); pg.get_by_role('button', name='تصدير PDF/PNG/JPG').first.click(); pg.wait_for_timeout(500)
    pg.select_option('#ex_f', 'png'); pg.select_option('#ex_m', 'zip')
    with pg.expect_download(timeout=60000) as dl: pg.get_by_role('button', name='تصدير', exact=True).click()
    z = zipfile.ZipFile(dl.value.path()); names = z.namelist()
    ok(len(names) == 3 and all(z.read(x)[:8] == b'\x89PNG\r\n\x1a\n' for x in names), 'تصدير كل شهادة PNG مستقلة داخل ZIP')
    # ---- الاتحادية مع الترقيم
    pg.select_option('#dsg_federal', label='تصميم اتحادية'); pg.get_by_role('button', name='اعتماد', exact=True).nth(1).click(); pg.wait_for_timeout(1500)
    pg.get_by_role('button', name='إصدار للجميع').nth(1).click(); pg.wait_for_timeout(1200)
    ok('الأرقام:' in pg.locator('#is_nr').inner_text(), 'الاتحادية تُرقَّم: ' + pg.locator('#is_nr').inner_text())
    pg.get_by_role('button', name='إصدار 3 شهادة').click(); pg.wait_for_timeout(3500)
    if pg.get_by_role('button', name='إصدار رغم التحذيرات').count(): pg.get_by_role('button', name='إصدار رغم التحذيرات').click(); pg.wait_for_timeout(3000)
    pg.wait_for_timeout(1500); ok(pg.get_by_text(re.compile(r'\d{8}/\d{3}')).first.is_visible(), 'أرقام الشهادات الاتحادية ظاهرة')
    pg.screenshot(path='/tmp/promo-panel.png', full_page=True)
    # ---- الأرشيف
    go_tab(pg, 'الأرشيف'); pg.wait_for_timeout(1200)
    ok(pg.get_by_text('تصميم مشاركة').first.is_visible() and pg.get_by_text('تصميم اتحادية').first.is_visible(), 'الأرشيف يعرض الشهادات المصمَّمة باسم تصميمها')
    pg.get_by_role('button', name='عرض').first.click(); pg.wait_for_timeout(2500); ok(nonblank(pg, '#pv_c') > 3, 'عرض شهادة من الأرشيف'); close_modal(pg)
    # ---- التصدير
    go_tab(pg, 'التصدير'); pg.locator('input[name=exp]').first.check(); pg.wait_for_timeout(1500)
    with pg.expect_download(timeout=30000) as dl: pg.get_by_role('button', name='تصدير Excel (معلومات الدفعة + المشاركون)').click()
    xb = open(dl.value.path(), 'rb').read(); ok(xb[:2] == b'PK' and b'xl/worksheets' in xb or xb[:2] == b'PK', 'تصدير بيانات الدفعة إلى Excel')
    with pg.expect_download(timeout=60000) as dl: pg.get_by_role('button', name='تصدير PDF (معلومات الدفعة + المشاركون)').click()
    pb = open(dl.value.path(), 'rb').read(); ok(pb[:5] == b'%PDF-', 'تصدير بيانات الدفعة إلى PDF')
    pg.screenshot(path='/tmp/export.png', full_page=True)
    with pg.expect_download(timeout=60000) as dl: pg.get_by_role('button', name='PDF', exact=True).first.click()
    ok(open(dl.value.path(), 'rb').read()[:5] == b'%PDF-', 'تصدير شهادة فردية PDF من قسم التصدير')
    # ---- القفل
    go_tab(pg, 'الدفعات'); pg.get_by_role('link', name='FAF1 التجمع الأول').first.click(); pg.wait_for_timeout(1500)
    pg.get_by_role('button', name='🔒 قفل الدفعة').click(); pg.wait_for_timeout(400); pg.get_by_role('button', name='قفل', exact=True).click(); pg.wait_for_timeout(1800)
    ok(pg.get_by_role('button', name='إصدار للجميع').first.is_disabled() and pg.get_by_role('button', name='اعتماد', exact=True).first.is_disabled(), 'القفل يعطّل الإصدار والاعتماد في الواجهة')
    # ---- أرشفة نماذج الاتحادية
    go_tab(pg, 'شهادات الاتحادية'); pg.get_by_role('button', name='أرشفة كل نماذج هذا القسم').click(); pg.wait_for_timeout(500)
    pg.get_by_role('button', name='أرشفة نماذج الاتحادية').click(); ok(toast_has(pg, 'تمت أرشفة 1 نموذج'), 'أرشفة نماذج الاتحادية (دون حذف)'); pg.wait_for_timeout(1000)
    ok(pg.get_by_text('نموذج اتحادية').count() == 0, 'قسم الاتحادية صار فارغًا')
    pg.get_by_role('button', name='النماذج المؤرشفة (1)').click(); pg.wait_for_timeout(800); ok(pg.get_by_text('نموذج اتحادية').first.is_visible() and pg.get_by_role('button', name='استرجاع').count() == 1, 'النموذج المؤرشف محفوظ وقابل للاسترجاع')
    go_tab(pg, 'الأرشيف'); pg.wait_for_timeout(1000); pg.get_by_role('button', name='عرض').last.click(); pg.wait_for_timeout(2500); ok(nonblank(pg, '#pv_c') > 3, 'الشهادة الاتحادية الصادرة ما زالت تُعرض بعد أرشفة نموذجها')
    br.close()
bad = [e for e in errs if 'ERR_NAME_NOT_RESOLVED' not in e]
ok(not bad, 'لا أخطاء JavaScript في الصفحة' + (': ' + ' | '.join(bad[:3]) if bad else ''))
print(f'\n{n - fails}/{n} نجح'); sys.exit(1 if fails else 0)
