/* اختبار النظام المتكامل: مكتبة الخطوط · أنواع النماذج/التصاميم · الأرشفة · اعتماد التصميم · الإصدار بنسخة ثابتة ·
   حماية الأرشيف · الاستيراد الآمن. التشغيل: node tests/tc/system.test.js (يشغّل الخادم بنفسه على المنفذ 3113 بقاعدة جديدة) */
const { spawn } = require('child_process'), fs = require('fs'), path = require('path'), zlib = require('zlib');
const URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/?directConnection=true', DB = 'sys_' + Date.now(), PORT = 3113, B = 'http://localhost:' + PORT;
let T = '', n = 0, fails = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('✗', m) } else console.log('✓', m) };
const call = async (m, u, b) => { const r = await fetch(B + u, { method: m, headers: { 'Content-Type': 'application/json', ...(T ? { Authorization: 'Bearer ' + T } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) } };
const fx = f => fs.readFileSync(path.join(__dirname, 'fixtures', f)).toString('base64');
const crc = b => zlib.crc32 ? zlib.crc32(b) : 0;
function png(w, h, rgb) { const ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td) >>> 0); return Buffer.concat([l, td, c]) }; const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2; const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array(w).fill(rgb).flat())]); return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(Buffer.concat(Array(h).fill(row)))), ch('IEND', Buffer.alloc(0))]).toString('base64') }
const txt = (id, extra) => ({ id, type: 'text', x: 100, y: 100, w: 600, h: 80, runs: [{ t: 't', s: 'شهادة' }, { t: 'v', k: 'full_name_ar' }], st: { f: 'DejaVu Sans', z: 32 }, ...extra });
(async () => {
  const srv = spawn('node', ['server.js'], { env: { ...process.env, MONGODB_URI: URI, DB_NAME: DB, JWT_SECRET: 't', SETUP_CODE: 's', PORT: String(PORT) }, stdio: 'inherit' });
  for (let i = 0; i < 40; i++) { try { await fetch(B + '/healthz'); break } catch (e) { await new Promise(r => setTimeout(r, 250)) } }
  try {
    T = (await call('POST', '/api/setup', { u: 'admin', p: 'password123', code: 's' })).j.token;
    const D = '/api/tc/d';
    /* ================= مكتبة الخطوط ================= */
    let r = await call('POST', D + '/fonts', { data: fx('DejaVuSans.ttf') }); ok(r.s === 200 && r.j.item.family === 'DejaVu Sans' && r.j.item.weight === 400, 'رفع TTF وقراءة الاسم والوزن تلقائيًا');
    const F1 = r.j.item; ok(F1.category === 'multi' && F1.ar && F1.latin, 'كشف دعم العربية واللاتينية وتصنيفه «متعدد اللغات»');
    r = await call('POST', D + '/fonts', { data: fx('DejaVuSans.ttf') }); ok(r.s === 409 && r.j.code === 'DUP_FONT', 'منع رفع الخط نفسه مرتين (بالمحتوى)');
    r = await call('POST', D + '/fonts', { data: fx('dv.woff'), family: 'DV Woff' }); ok(r.s === 200 && r.j.item.ext === 'woff', 'رفع WOFF');
    r = await call('POST', D + '/fonts', { data: fx('dv.woff2'), family: 'DV Woff2' }); ok(r.s === 200 && r.j.item.ext === 'woff2', 'رفع WOFF2');
    r = await call('POST', D + '/fonts', { data: fx('DejaVuSans-Bold.ttf') }); ok(r.s === 200 && r.j.item.weight === 700, 'رفع الوزن العريض لنفس العائلة (700)');
    r = await call('POST', D + '/fonts', { data: fx('DejaVuSansCondensed.ttf'), family: 'DejaVu Sans', weight: 400 }); ok(r.s === 409 && r.j.code === 'DUP_FAMILY', 'منع عائلة+وزن+نمط مكرر بملف مختلف');
    r = await call('POST', D + '/fonts', { data: fx('LiberationSans-Regular.ttf') }); ok(r.s === 200 && r.j.item.category === 'french', 'خط لاتيني فقط يُصنَّف «فرنسي»');
    const F2 = r.j.item;
    r = await call('POST', D + '/fonts', { data: Buffer.from('هذا ليس خطا بل نص عادي طويل'.repeat(20)).toString('base64'), family: 'Fake' }); ok(r.s === 400, 'رفض ملف نصي ليس خطًا');
    r = await call('POST', D + '/fonts', { data: png(2, 2, [1, 2, 3]), family: 'Fake2' }); ok(r.s === 400, 'رفض صورة بامتداد/اسم خط');
    r = await call('POST', D + '/fonts', { data: Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.from('garbage'.repeat(50))]).toString('base64'), family: 'Fake3' }); ok(r.s === 400, 'رفض خط تالف بترويسة صحيحة وبنية فاسدة');
    r = await call('PUT', D + '/fonts/' + F2.id, { displayName: 'ليبراسانس الرسمي', category: 'formal' }); ok(r.s === 200 && r.j.item.displayName === 'ليبراسانس الرسمي' && r.j.item.category === 'formal', 'تعديل اسم العرض والتصنيف');
    r = await call('GET', D + '/fonts?q=' + encodeURIComponent('الرسمي')); ok(r.j.items.length === 1, 'البحث عن خط بالاسم');
    r = await call('GET', D + '/fonts?category=formal'); ok(r.j.items.length === 1 && r.j.items[0].family === 'Liberation Sans', 'تصفية الخطوط بالتصنيف');
    r = await call('GET', D + '/blob/' + F1.blob); ok(r.s === 200, 'جلب ملف الخط للمحرر');

    /* ================= النماذج والأنواع ================= */
    const cats = (await call('GET', D + '/categories?scope=model')).j.items, catP = cats.find(c => /مشارك/.test(c.name)), catF = cats.find(c => /اتحاد/.test(c.name));
    ok(catP && catF, 'التصنيفات الأساسية موجودة');
    const up = async (name, kind, cat, color) => (await call('POST', D + '/backgrounds', { name, kind, cat, data: png(8, 6, color || [200, 200, 200]), w: 1123, h: 794 }));
    r = await up('نموذج مشاركة', 'participation', catP.id); const BGP = r.j.item; ok(r.s === 200 && BGP.kind === 'participation', 'رفع نموذج مشاركة بنوعه');
    r = await up('نموذج اتحادية', 'federal', catF.id, [220, 220, 255]); const BGF = r.j.item; ok(r.s === 200 && BGF.kind === 'federal', 'رفع نموذج اتحادية بنوعه');
    r = await call('POST', D + '/backgrounds', { name: 'قديم باتحادية', cat: catF.id, data: png(8, 6, [9, 9, 9]), w: 1123, h: 794 }); ok(r.j.item.kind === 'federal', 'اشتقاق نوع النموذج من تصنيفه عند غيابه');
    const BGF2 = r.j.item;
    r = await call('GET', D + '/backgrounds?kind=federal'); ok(r.j.items.length === 2 && r.j.items.every(x => x.kind === 'federal'), 'عرض نماذج قسم الاتحادية فقط');
    r = await call('GET', D + '/backgrounds?kind=participation'); ok(r.j.items.length === 1, 'عرض نماذج المشاركة فقط');
    const catX = (await call('POST', D + '/categories', { scope: 'model', name: 'عام' })).j.item;
    const BGX = (await call('POST', D + '/backgrounds', { name: 'بلا نوع', cat: catX.id, data: png(8, 6, [5, 5, 5]), w: 1123, h: 794 })).j.item; ok(BGX.kind === '', 'نموذج بلا نوع يبقى غير مصنّف');
    r = await call('POST', D + '/designs', { name: 'بلا نوع', bg: BGX.id, doc: { items: [] } }); ok(r.s === 400, 'إلزام تحديد نوع التصميم');
    r = await call('POST', D + '/designs', { name: 'نوع خاطئ', bg: BGP.id, kind: 'federal', doc: { items: [] } }); ok(r.s === 400, 'نوع التصميم يجب أن يطابق نوع النموذج');
    const lib = (await call('POST', D + '/library', { name: 'ختم', data: png(4, 4, [255, 0, 0]), w: 100, h: 100 })).j.item;
    const docP = { items: [txt('t1'), { id: 'i1', type: 'image', lib: lib.id, x: 10, y: 10, w: 100, h: 100 }] };
    r = await call('POST', D + '/designs', { name: 'تصميم مشاركة', bg: BGP.id, kind: 'participation', doc: docP }); ok(r.s === 200 && r.j.item.kind === 'participation', 'إنشاء تصميم مشاركة بنوعه'); const DP = r.j.item;
    r = await call('POST', D + '/designs', { name: 'تصميم اتحادية', bg: BGF.id, kind: 'federal', doc: { items: [txt('t2', { st: { f: 'DV Woff', z: 32 } })] } }); ok(r.s === 200, 'إنشاء تصميم اتحادية'); const DF = r.j.item;
    r = await call('GET', D + '/designs?kind=federal'); ok(r.j.items.length === 1, 'تصفية التصاميم بالنوع');

    /* ================= حماية الموارد المستعملة ================= */
    r = await call('DELETE', D + '/fonts/' + F1.id); ok(r.s === 409 && r.j.code === 'FONT_IN_DESIGNS', 'منع حذف خط مستعمل في تصميم');
    r = await call('DELETE', D + '/library/' + lib.id); ok(r.s === 409, 'منع حذف صورة مستعملة في تصميم');
    r = await call('DELETE', D + '/backgrounds/' + BGP.id); ok(r.s === 409, 'منع حذف نموذج عليه تصاميم');
    r = await call('DELETE', D + '/fonts/' + F2.id); ok(r.s === 200, 'حذف خط غير مستعمل ينجح');

    /* ================= الدفعة واعتماد التصميم ================= */
    const mkP = async nm => (await call('POST', '/api/tc/promotions', { name: nm })).j.promotion.id, P = await mkP('FAF1 التجمع الأول');
    const mkPerson = async (ar, en) => (await call('POST', '/api/tc/persons', { ar, en, dob: '1990-01-01', pob: 'الوادي' })).j.person.id;
    const A = await mkPerson('أحمد بن علي', 'Ahmed BEN ALI'), Bp = await mkPerson('بلال حمدي', 'Bilal HAMDI'), Cp = await mkPerson('جمال سعدي', 'Djamel SAADI'), Out = await mkPerson('خارج الدفعة', 'Outside');
    await call('POST', `/api/tc/promotions/${P}/members`, { personIds: [A, Bp, Cp] });
    r = await call('PUT', `/api/tc/promotions/${P}/designs`, { kind: 'federal', designId: DP.id }); ok(r.s === 409 && r.j.code === 'KIND_MISMATCH', 'منع اعتماد تصميم بنوع مخالف');
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'participation', rows: [{ personId: A, values: { full_name_ar: 'أحمد' } }] }); ok(r.s === 409 && r.j.code === 'NO_DESIGN', 'لا إصدار قبل اعتماد تصميم');
    r = await call('PUT', `/api/tc/promotions/${P}/designs`, { kind: 'participation', designId: DP.id }); ok(r.s === 200, 'اعتماد تصميم المشاركة للدفعة');
    r = await call('PUT', `/api/tc/promotions/${P}/designs`, { kind: 'federal', designId: DF.id }); ok(r.s === 200, 'اعتماد تصميم الاتحادية للدفعة');
    r = await call('GET', '/api/tc/promotions/' + P); ok(r.j.promotion.designs.participation === DP.id && r.j.promotion.designs.federal === DF.id, 'التصاميم المعتمدة تظهر في بيانات الدفعة');
    r = await call('DELETE', D + '/designs/' + DP.id); ok(r.s === 409 && r.j.code === 'DESIGN_APPROVED', 'منع حذف تصميم معتمد في دفعة');
    r = await call('GET', `/api/tc/promotions/${P}/design-info?kind=participation`); ok(r.j.design && r.j.design.id === DP.id && r.j.externalFonts.length === 0, 'معلومات التصميم المعتمد (لا خطوط خارجية)');

    /* ================= الإصدار بنسخة ثابتة ================= */
    const rowsP = [{ personId: A, values: { full_name_ar: 'أحمد بن علي' } }, { personId: Bp, values: { full_name_ar: 'بلال حمدي' } }];
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'participation', rows: [{ personId: Out, values: {} }] }); ok(r.s === 400 && r.j.code === 'NOT_PARTICIPANT', 'منع إصدار شهادة لشخص غير مشارك في الدفعة');
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'participation', rows: rowsP }); ok(r.s === 200 && r.j.items.length === 2 && r.j.items[0].engine === 'design' && r.j.snapId, 'إصدار شهادات مشاركة جماعية بنسخة ثابتة');
    const C1 = r.j.items[0], SNAP1 = r.j.snapId;
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'participation', rows: [rowsP[0]] }); ok(r.s === 409 && r.j.code === 'PERSON_DUP', 'منع تكرار شهادة المشاركة لنفس الشخص في الدفعة');
    r = await call('GET', '/api/tc/certs/' + C1.id); ok(r.j.cert.values.full_name_ar === 'أحمد بن علي' && r.j.cert.person.ar === 'أحمد بن علي' && r.j.cert.promo.name === 'FAF1 التجمع الأول', 'الشهادة تحفظ القيم المطبوعة وبيانات الشخص والدفعة وقت الإصدار');
    /* ترقيم الاتحادية */
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'federal', rows: [{ personId: A, values: {} }] }); ok(r.s === 400, 'الترقيم مطلوب للشهادة الاتحادية');
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'federal', numbering: { date: '2026-05-01', start: 1 }, rows: [{ personId: A, number: '99', values: {} }] }); ok(r.s === 409 && r.j.code === 'NUM_MISMATCH', 'رفض رقم لا يطابق الترقيم المحسوب');
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'federal', numbering: { date: '2026-05-01', start: 1 }, rows: [{ personId: A, number: '01052026/001', values: { full_name_ar: 'أ' } }, { personId: Cp, number: '01052026/002', values: { full_name_ar: 'ج' } }] }); ok(r.s === 200 && r.j.items[1].number === '01052026/002', 'إصدار شهادات اتحادية مرقّمة');
    const CF = r.j.items[0];
    const P2 = await mkP('دفعة ثانية'); await call('POST', `/api/tc/promotions/${P2}/members`, { personIds: [Bp] }); await call('PUT', `/api/tc/promotions/${P2}/designs`, { kind: 'federal', designId: DF.id });
    r = await call('POST', `/api/tc/promotions/${P2}/issue-designed`, { kind: 'federal', numbering: { date: '2026-05-01', start: 2 }, rows: [{ personId: Bp, number: '01052026/002', values: {} }] }); ok(r.s === 409 && r.j.code === 'NUM_CONFLICT', 'منع رقم شهادة اتحادية مكرر بين الدفعات');

    /* ================= ثبات الأرشيف ================= */
    r = await call('GET', D + '/snaps/' + SNAP1); ok(r.s === 200 && r.j.snap.doc.items.length === 2 && r.j.snap.fonts.some(f => f.family === 'DejaVu Sans') && r.j.snap.bg.blob === BGP.blob, 'النسخة الثابتة تحوي وثيقة التصميم والخط والنموذج');
    const snap1 = JSON.stringify(r.j.snap.doc);
    r = await call('PUT', D + '/designs/' + DP.id, { rev: DP.rev, doc: { items: [txt('t9', { x: 5, y: 5 })] } }); ok(r.s === 200, 'تعديل التصميم الأصلي بعد الإصدار');
    r = await call('GET', D + '/snaps/' + SNAP1); ok(JSON.stringify(r.j.snap.doc) === snap1, 'تعديل التصميم لا يغيّر النسخة الأرشيفية القديمة');
    r = await call('PUT', '/api/tc/persons/' + A, { ar: 'أحمد المعدَّل', en: 'Ahmed BEN ALI', dob: '1990-01-01', pob: 'الوادي' }); ok(r.s === 200, 'تعديل اسم شخص لديه شهادات');
    r = await call('GET', '/api/tc/certs/' + C1.id); ok(r.j.cert.values.full_name_ar === 'أحمد بن علي' && r.j.cert.person.ar === 'أحمد بن علي', 'الشهادة القديمة لم تتغير بتعديل بيانات الشخص');
    r = await call('GET', '/api/tc/promotions/' + P); ok(r.j.persons.find(x => x.id === A).ar === 'أحمد المعدَّل', 'والاسم الحالي محدّث في قائمة الدفعة');
    r = await call('DELETE', D + '/fonts/' + F1.id); ok(r.s === 409, 'الخط المستعمل ما زال محميًا (تصميم/أرشيف)');
    /* بعد إلغاء اعتماد التصميم وحذفه، يبقى الأرشيف صالحًا والخط محميًا بسببه */
    r = await call('PUT', `/api/tc/promotions/${P}/designs`, { kind: 'participation', designId: null }); ok(r.s === 200, 'إلغاء اعتماد تصميم المشاركة');
    r = await call('DELETE', D + '/designs/' + DP.id); ok(r.s === 200, 'حذف التصميم بعد إلغاء اعتماده');
    r = await call('GET', D + '/snaps/' + SNAP1); ok(r.s === 200 && r.j.snap.doc.items.length === 2, 'الأرشيف يبقى قابلًا للعرض بعد حذف التصميم الأصلي');
    r = await call('DELETE', D + '/fonts/' + F1.id); ok(r.s === 409 && r.j.code === 'FONT_IN_ARCHIVE', 'منع حذف خط تعتمد عليه شهادات مؤرشفة');
    r = await call('DELETE', D + '/library/' + lib.id); ok(r.s === 409 && r.j.code === 'IN_ARCHIVE', 'منع حذف صورة تعتمد عليها شهادات مؤرشفة');
    r = await call('DELETE', D + '/backgrounds/' + BGP.id); ok(r.s === 409 && r.j.code === 'IN_ARCHIVE', 'منع حذف نموذج تعتمد عليه شهادات مؤرشفة');
    const oldBlob = BGP.blob; r = await call('POST', D + '/backgrounds/' + BGP.id + '/replace', { data: png(8, 6, [1, 1, 1]), w: 1123, h: 794 }); ok(r.s === 200 && r.j.item.blob !== oldBlob, 'استبدال محتوى نموذج مستعمل');
    r = await call('GET', D + '/blob/' + oldBlob); ok(r.s === 200, 'ملف النموذج القديم يبقى متاحًا للأرشيف بعد الاستبدال');

    /* ================= تصحيح الشهادة (نسخة جديدة) ================= */
    await call('PUT', `/api/tc/promotions/${P}/designs`, { kind: 'participation', designId: (await call('POST', D + '/designs', { name: 'مشاركة 2', bg: BGP.id, kind: 'participation', doc: { items: [txt('z1')] } })).j.item.id });
    r = await call('POST', `/api/tc/certs/${C1.id}/reissue-designed`, { values: { full_name_ar: 'أحمد المصحَّح' }, note: 'تصحيح الاسم' }); ok(r.s === 200 && r.j.cert.version === 2, 'إصدار نسخة جديدة بعد تصحيح البيانات');
    r = await call('GET', '/api/tc/certs/' + C1.id); ok(r.j.cert.status === 'superseded' && r.j.cert.values.full_name_ar === 'أحمد بن علي', 'النسخة السابقة محفوظة بقيمها كما كانت');
    r = await call('GET', '/api/tc/certs?person=' + A + '&history=1'); ok(r.j.items.filter(x => x.kind === 'participation').length === 2, 'سجل النسخ يحتفظ بالنسختين');

    /* ================= القفل مع الإصدار ================= */
    await call('POST', `/api/tc/promotions/${P}/lock`);
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'participation', rows: [{ personId: Cp, values: {} }] }); ok(r.s === 423, 'القفل يمنع إصدار شهادات التصميم');
    r = await call('PUT', `/api/tc/promotions/${P}/designs`, { kind: 'participation', designId: null }); ok(r.s === 423, 'القفل يمنع تغيير التصميم المعتمد');
    const C2 = (await call('GET', '/api/tc/certs?person=' + A + '&kind=participation')).j.items[0];
    r = await call('POST', `/api/tc/certs/${C2.id}/reissue-designed`, { values: { full_name_ar: 'x' } }); ok(r.s === 423, 'القفل يمنع تصحيح شهادة الدفعة');
    r = await call('GET', '/api/tc/certs/' + C2.id); ok(r.s === 200, 'العرض مسموح في الدفعة المقفلة');
    await call('POST', `/api/tc/promotions/${P}/unlock`);
    r = await call('POST', `/api/tc/promotions/${P}/issue-designed`, { kind: 'participation', rows: [{ personId: Cp, values: { full_name_ar: 'جمال' } }] }); ok(r.s === 200, 'عودة الإصدار بعد فك القفل');

    /* ================= أرشفة نماذج الاتحادية (دون حذف) ================= */
    r = await call('POST', D + '/backgrounds/archive', { kind: 'federal' }); ok(r.s === 400, 'الأرشفة تتطلب تأكيدًا صريحًا');
    r = await call('POST', D + '/backgrounds/archive', { kind: 'federal', confirm: true }); ok(r.s === 200 && r.j.models === 2 && r.j.designs === 1, 'أرشفة نماذج الاتحادية وتصاميمها (2 نموذج، 1 تصميم)');
    r = await call('GET', D + '/backgrounds?kind=federal'); ok(r.j.items.length === 0, 'قسم الاتحادية صار فارغًا');
    r = await call('GET', D + '/backgrounds?kind=federal&archived=1'); ok(r.j.items.length === 2, 'النماذج المؤرشفة محفوظة وقابلة للعرض');
    r = await call('GET', D + '/backgrounds?kind=participation'); ok(r.j.items.length === 1, 'قسم المشاركة لم يتأثر');
    r = await call('POST', D + '/designs', { name: 'على مؤرشف', bg: BGF.id, kind: 'federal', doc: { items: [] } }); ok(r.s === 400, 'منع بناء تصميم على نموذج مؤرشف');
    r = await call('GET', '/api/tc/certs/' + CF.id); ok(r.s === 200 && r.j.cert.number === '01052026/001', 'الشهادات الاتحادية الصادرة سليمة بعد الأرشفة');
    r = await call('GET', D + '/snaps/' + CF.snapId); ok(r.s === 200 && r.j.snap.bg.blob === BGF.blob, 'نسختها الثابتة ونموذجها ما زالا متاحين');
    r = await call('GET', '/api/tc/persons/' + A); ok(r.s === 200, 'لم يُحذف أي شخص');
    r = await call('POST', D + '/backgrounds/' + BGF.id + '/restore'); ok(r.s === 200, 'استرجاع نموذج مؤرشف');
    r = await call('GET', D + '/backgrounds?kind=federal'); ok(r.j.items.length === 1, 'النموذج المسترجع عاد إلى القسم');

    /* ================= الاستيراد الآمن ================= */
    const P3 = await mkP('دفعة الاستيراد');
    const before = (await call('GET', '/api/tc/persons?limit=1000')).j.items.length;
    r = await call('POST', '/api/tc/persons/import', { promotionId: P3, rows: [{ ar: 'صحيح أول', en: 'Valid One', action: 'create' }, { ar: '', en: '', action: 'create' }] }); ok(r.s === 400 && r.j.code === 'IMPORT_ERRORS', 'خطأ في صف واحد يوقف الاستيراد كله');
    ok((await call('GET', '/api/tc/persons?limit=1000')).j.items.length === before && (await call('GET', '/api/tc/promotions/' + P3)).j.persons.length === 0, 'لم يُكتب أي شيء عند الفشل (لا بيانات ناقصة)');
    r = await call('POST', '/api/tc/persons/import/preview', { promotionId: P3, rows: [{ ar: 'جديد أ', en: 'New A', dob: '1991-02-03', action: 'create' }, { ar: 'جديد أ', en: 'New A', dob: '1991-02-03', action: 'create' }, { action: 'link', existingId: A }, { action: 'link', existingId: A }, { ar: 'تجاهل', action: 'skip' }, { ar: '', action: 'create' }] });
    ok(r.s === 200 && r.j.report.newPersons === 1 && r.j.report.participationsToAdd === 2 && r.j.report.duplicates === 2 && r.j.report.errors === 1 && r.j.report.skipped === 1, 'تقرير ما قبل الاستيراد: جدد/مشاركات/تكرارات/أخطاء/متجاهَل');
    r = await call('POST', '/api/tc/persons/import', { promotionId: P3, rows: [{ ar: 'جديد أ', en: 'New A', dob: '1991-02-03', action: 'create' }, { action: 'link', existingId: A }, { ar: 'مستبعد', action: 'skip' }] }); ok(r.s === 200 && r.j.created === 1 && r.j.linked === 1 && r.j.skipped === 1, 'استيراد صحيح (جديد + موجود + استبعاد)');
    r = await call('GET', '/api/tc/promotions/' + P3); ok(r.j.persons.length === 2, 'المشاركات أُضيفت للدفعة');
    r = await call('POST', '/api/tc/persons/import', { promotionId: P3, rows: [{ action: 'link', existingId: A }] }); ok(r.s === 200 && r.j.addedToPromotion === 0 && r.j.alreadyInPromotion === 1, 'إعادة استيراد الشخص نفسه لا تكرر المشاركة');
    await call('POST', `/api/tc/promotions/${P3}/lock`);
    r = await call('POST', '/api/tc/persons/import', { promotionId: P3, rows: [{ ar: 'مقفل', action: 'create' }] }); ok(r.s === 423, 'القفل يمنع الاستيراد');
    r = await call('GET', '/api/tc/audit?limit=100'); ok(r.j.items.some(a => a.action === 'issue') && r.j.items.some(a => a.action === 'archive') && r.j.items.some(a => a.action === 'design-set'), 'سجل العمليات يتضمن الإصدار والأرشفة واعتماد التصميم');
  } finally { srv.kill() }
  console.log(`\n${n - fails}/${n} نجح`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2) });
