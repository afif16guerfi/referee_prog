/* اختبار المرحلة 1: المشاركات (many-to-many) · قفل الدفعات · حماية حذف الأشخاص · ترحيل البيانات القديمة
   التشغيل: node tests/tc/phase1.test.js  (يلزم MONGODB_URI لقاعدة نظيفة، ويشغّل الخادم بنفسه على المنفذ 3112) */
const { MongoClient } = require('mongodb'), { spawn } = require('child_process');
const URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27018/?directConnection=true', DB = 'p1_' + Date.now(), PORT = 3112, B = 'http://localhost:' + PORT;
let T = '', n = 0, fails = 0;
const ok = (c, m) => { n++; if (!c) { fails++; console.log('✗', m) } else console.log('✓', m) };
const call = async (m, u, b) => { const r = await fetch(B + u, { method: m, headers: { 'Content-Type': 'application/json', ...(T ? { Authorization: 'Bearer ' + T } : {}) }, body: b ? JSON.stringify(b) : undefined }); return { s: r.status, j: await r.json().catch(() => ({})) } };
(async () => {
  /* بيانات قديمة (قبل التحديث): دفعة فيها personIds فقط، وشخص له شهادة */
  const cl = await MongoClient.connect(URI), db = cl.db(DB), now = new Date();
  await db.collection('tc_persons').insertMany([
    { _id: 'pa', ar: 'قديم أول', en: 'OLD One', key: 'قديم اول', search: 'قديم اول', createdAt: now },
    { _id: 'pb', ar: 'قديم ثان', en: 'OLD Two', key: 'قديم ثان', search: 'قديم ثان', createdAt: now }]);
  await db.collection('tc_promotions').insertOne({ _id: 'legacy', name: 'دفعة قديمة', nk: 'دفعه قديمه', personIds: ['pa', 'pb'], createdAt: now });
  await db.collection('tc_certs').insertOne({ _id: 'c1', kind: 'participation', personId: 'pa', promotionId: 'legacy', promotionName: 'دفعة قديمة', status: 'issued', current: true, name: 'قديم أول', data: {}, render: {}, issuedAt: now, version: 1 });
  await cl.close();
  const srv = spawn('node', ['server.js'], { env: { ...process.env, MONGODB_URI: URI, DB_NAME: DB, JWT_SECRET: 't', SETUP_CODE: 's', PORT: String(PORT) }, stdio: 'inherit' });
  for (let i = 0; i < 40; i++) { try { await fetch(B + '/healthz'); break } catch (e) { await new Promise(r => setTimeout(r, 250)) } }
  try {
    T = (await call('POST', '/api/setup', { u: 'admin', p: 'password123', code: 's' })).j.token;
    /* --- الترحيل --- */
    let r = await call('GET', '/api/tc/persons/pa');
    ok(r.s === 200 && r.j.promotions.length === 1 && r.j.promotions[0].id === 'legacy', 'الترحيل: المشاركة القديمة ظهرت في ملف الشخص');
    r = await call('GET', '/api/tc/promotions/legacy'); ok(r.j.persons.length === 2, 'الترحيل: أعضاء الدفعة القديمة محفوظون (2)');
    /* --- شخص جديد + دفعات متعددة --- */
    const mk = async nm => (await call('POST', '/api/tc/promotions', { name: nm })).j.promotion.id;
    const P1 = await mk('FAF1 التجمع الأول'), P2 = await mk('FAF1 التجمع الثاني');
    r = await call('POST', '/api/tc/persons', { ar: 'أحمد بن علي', en: 'Ahmed BEN ALI', dob: '1980-01-01', promotionId: P1 }); ok(r.s === 200, 'إضافة شخص جديد مع دفعة');
    const A = r.j.person.id;
    r = await call('POST', `/api/tc/promotions/${P1}/members`, { personIds: [A] }); ok(r.s === 200 && r.j.added === 0 && r.j.already === 1, 'منع تكرار الشخص داخل الدفعة نفسها');
    r = await call('POST', `/api/tc/promotions/${P2}/members`, { personIds: [A, A] }); ok(r.j.added === 1, 'نفس الشخص في دفعة ثانية (وتجاهل التكرار في الطلب)');
    r = await call('GET', '/api/tc/persons/' + A); ok(r.j.promotions.length === 2, 'ملف الشخص يعرض كل مشاركاته');
    r = await call('GET', '/api/tc/persons?q=' + encodeURIComponent('أحمد')); ok(r.j.items.filter(x => x.id === A).length === 1, 'يظهر الشخص مرة واحدة في قاعدة الأشخاص');
    /* التزامن: طلبان متوازيان لإضافة نفس الشخص */
    const P3 = await mk('دفعة التزامن'); const [x, y] = await Promise.all([call('POST', `/api/tc/promotions/${P3}/members`, { personIds: [A] }), call('POST', `/api/tc/promotions/${P3}/members`, { personIds: [A] })]);
    ok(x.j.added + y.j.added === 1, 'التزامن: مشاركة واحدة فقط رغم طلبين متوازيين');
    r = await call('GET', '/api/tc/promotions/' + P3); ok(r.j.persons.length === 1, 'التزامن: العدد في الدفعة = 1');
    /* --- حماية الحذف --- */
    r = await call('DELETE', '/api/tc/persons/' + A); ok(r.s === 409 && r.j.code === 'HAS_PROMOTIONS', 'رفض حذف شخص مرتبط بدفعات');
    r = await call('DELETE', '/api/tc/persons/pa'); ok(r.s === 409 && r.j.code === 'HAS_CERTS', 'رفض حذف شخص لديه شهادة');
    r = await call('POST', '/api/tc/promotions/legacy/members/remove', { personIds: ['pa'] }); ok(r.s === 200 && r.j.removed === 1, 'حذف مشاركة شخص لديه شهادة');
    r = await call('GET', '/api/tc/persons/pa'); ok(r.s === 200 && r.j.promotions.length === 0 && r.j.certs.length === 1, 'الشخص باقٍ وشهادته باقية بعد حذف المشاركة');
    r = await call('GET', '/api/tc/certs?person=pa'); ok(r.j.items.length === 1, 'الشهادة ما زالت في الأرشيف');
    r = await call('DELETE', '/api/tc/persons/pa'); ok(r.s === 409 && r.j.code === 'HAS_CERTS', 'ما زال حذفه مرفوضًا (له شهادة) حتى بلا دفعة');
    r = await call('POST', '/api/tc/persons', { ar: 'بلا ارتباط', en: 'Free Person' }); const F = r.j.person.id;
    r = await call('DELETE', '/api/tc/persons/' + F); ok(r.s === 200, 'حذف شخص بلا دفعة ولا شهادة ينجح');
    r = await call('GET', '/api/tc/persons/' + F); ok(r.s === 404, 'الشخص المحذوف لم يعد موجودًا');
    /* --- تحديث البيانات المركزية --- */
    r = await call('PUT', '/api/tc/persons/' + A, { ar: 'أحمد بن علي المعدّل', en: 'Ahmed BEN ALI', dob: '1980-01-01' }); ok(r.s === 200, 'تعديل اسم شخص');
    for (const P of [P1, P2]) { r = await call('GET', '/api/tc/promotions/' + P); ok(r.j.persons[0].ar === 'أحمد بن علي المعدّل', 'الاسم المحدّث ظاهر في قائمة الدفعة'); }
    r = await call('GET', '/api/tc/certs?person=pa'); ok(r.j.items[0].name === 'قديم أول', 'شهادة قديمة لم تتغير بتعديل البيانات (نسخة تاريخية)');
    r = await call('PUT', '/api/tc/persons/pa', { ar: 'اسم جديد', en: 'NEW NAME' }); r = await call('GET', '/api/tc/certs?person=pa'); ok(r.j.items[0].name === 'قديم أول', 'تعديل شخص لديه شهادة لا يغيّر اسم الشهادة المؤرشفة');
    /* --- القفل --- */
    r = await call('POST', `/api/tc/promotions/${P1}/lock`); ok(r.s === 200 && r.j.promotion.locked === true, 'قفل الدفعة');
    r = await call('GET', '/api/tc/promotions'); ok(r.j.items.find(x => x.id === P1).locked === true, 'حالة القفل تظهر في القائمة');
    const nid = (await call('POST', '/api/tc/persons', { ar: 'شخص للاختبار', en: 'Test Person' })).j.person.id;
    r = await call('POST', `/api/tc/promotions/${P1}/members`, { personIds: [nid] }); ok(r.s === 423, 'القفل يمنع إضافة مشاركين');
    r = await call('POST', `/api/tc/promotions/${P1}/members/remove`, { personIds: [A] }); ok(r.s === 423, 'القفل يمنع حذف المشاركين');
    r = await call('PUT', '/api/tc/promotions/' + P1, { name: 'اسم جديد' }); ok(r.s === 423, 'القفل يمنع تعديل بيانات الدفعة');
    r = await call('DELETE', '/api/tc/promotions/' + P1); ok(r.s === 423, 'القفل يمنع حذف الدفعة');
    r = await call('POST', '/api/tc/persons', { ar: 'عبر الدفعة المقفلة', promotionId: P1 }); ok(r.s === 423, 'القفل يمنع إنشاء شخص داخل دفعة مقفلة');
    r = await call('GET', '/api/tc/persons?q=' + encodeURIComponent('عبر الدفعة')); ok(r.j.items.length === 0, 'لم يُنشأ شخص يتيم عند رفض القفل');
    r = await call('POST', '/api/tc/persons/import', { promotionId: P1, rows: [{ ar: 'مستورد', action: 'create' }] }); ok(r.s === 423, 'القفل يمنع الاستيراد إلى الدفعة');
    r = await call('POST', '/api/tc/certs/issue', { kind: 'participation', templateId: 'p9', promotionId: P1, items: [{ personId: A, fields: { nameAr: 'أحمد' } }] }); ok(r.s === 423, 'القفل يمنع إصدار الشهادات');
    r = await call('GET', '/api/tc/promotions/' + P1); ok(r.s === 200 && r.j.persons.length === 1, 'العرض مسموح في الدفعة المقفلة');
    r = await call('POST', `/api/tc/promotions/${P2}/members`, { personIds: [nid] }); ok(r.s === 200, 'القفل لا يؤثر على دفعة أخرى');
    r = await call('POST', `/api/tc/promotions/${P1}/unlock`); ok(r.s === 200 && r.j.promotion.locked === false, 'فك القفل');
    r = await call('POST', `/api/tc/promotions/${P1}/members`, { personIds: [nid] }); ok(r.s === 200 && r.j.added === 1, 'عودة الصلاحيات بعد فك القفل');
    /* قفل دفعة فيها شهادات */
    r = await call('POST', '/api/tc/promotions/legacy/lock'); r = await call('POST', '/api/tc/certs/c1/cancel', { reason: 'x' }); ok(r.s === 423, 'القفل يمنع إلغاء شهادة صادرة من الدفعة');
    r = await call('POST', '/api/tc/certs/c1/reissue', { fields: { nameAr: 'تعديل' }, render: {} }); ok(r.s === 423, 'القفل يمنع إعادة إصدار شهادة الدفعة');
    r = await call('GET', '/api/tc/certs/c1'); ok(r.s === 200, 'العرض والمعاينة مسموحان للشهادة في دفعة مقفلة');
    r = await call('GET', '/api/tc/audit?limit=50'); ok(r.j.items.some(a => a.action === 'lock') && r.j.items.some(a => a.action === 'unlock'), 'سجل العمليات يتضمن القفل وفكه');
    /* إعادة تشغيل الخادم: الترحيل آمن للتكرار ولا يكرر المشاركات */
  } finally { srv.kill() }
  const c2 = await MongoClient.connect(URI), d2 = c2.db(DB);
  const total = await d2.collection('tc_participations').countDocuments({}), uniq = (await d2.collection('tc_participations').aggregate([{ $group: { _id: { p: '$promotionId', x: '$personId' } } }]).toArray()).length;
  ok(total === uniq, 'لا توجد مشاركات مكررة في قاعدة البيانات (' + total + ')');
  await c2.db(DB).dropDatabase(); await c2.close();
  console.log(`\n${n - fails}/${n} نجح`); process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2) });
