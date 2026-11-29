/* ============================================================================
 مصمم الشهادات (جزء الخادم) — يُركَّب من technical.js تحت /api/tc/d
 المجموعات (بالبادئة tc_): dcat (التصنيفات) · dbg (نماذج الشهادات الفارغة) · dlib (الشعارات والأختام والصور)
   dfont (الخطوط المرفوعة) · dvar (المتغيرات) · ddes (قوالب التصميم) · dexp (سجل التصدير) · dblob (محتوى الملفات مجزأً)
 - الملفات تُحفظ كما رُفعت (PNG/JPG/WEBP) دون أي تعديل، مجزأة لتفادي حد 16MB للوثيقة الواحدة.
 - كل وثيقة تصميم تُنقَّى بمخطط صارم (أنواع/حدود/ألوان) قبل الحفظ.
============================================================================ */
const MAX_FILE = 10 * 1024 * 1024;     // 10MB للملف الواحد (الحد الكلي للطلب 15MB base64)
const CHUNK = 3 * 1024 * 1024;
const ITEM_TYPES = ['text', 'shape', 'image'];
const SHAPES = ['rect', 'round', 'ellipse', 'line', 'arrow', 'triangle', 'diamond', 'star', 'frame'];
const SRC_TYPES = ['person', 'promotion', 'issue', 'official', 'constant'];
const PERSON_FIELDS = ['ar', 'en', 'dob', 'pob', 'dobEn', 'pobEn', 'notes'];
const PROMO_FIELDS = ['name', 'type', 'level', 'session', 'start', 'end', 'place'];
const ISSUE_FIELDS = ['date', 'number'];
const OFFICIAL_FIELDS = ['president', 'dtw', 'dtr'];
const DATE_FORMATS = ['DD/MM/YYYY', 'DD-MM-YYYY', 'DD.MM.YYYY', 'YYYY-MM-DD', 'D MMMM YYYY', 'DDMMYYYY', 'MM/DD/YYYY'];
const KEY_RX = /^[\p{L}\p{N}_]{1,40}$/u;

/* الأنواع الرئيسية لمتغيرات النظام الأولية (إعدادات افتراضية قابلة للتعديل، لا بيانات وهمية) */
const SYSTEM_VARS = [
  ['الاسم_واللقب', 'الاسم واللقب', 'text', 'person', 'ar', 'اسم المتكوّن بالعربية'],
  ['الاسم_واللقب_فرنسي', 'الاسم واللقب (لاتيني)', 'text', 'person', 'en', 'اسم المتكوّن بالحروف اللاتينية'],
  ['تاريخ_الميلاد', 'تاريخ الميلاد', 'date', 'person', 'dob', ''],
  ['مكان_الميلاد', 'مكان الميلاد', 'text', 'person', 'pob', ''],
  ['تاريخ_الميلاد_لاتيني', 'تاريخ الميلاد (لاتيني)', 'date', 'person', 'dobEn', ''],
  ['مكان_الميلاد_لاتيني', 'مكان الميلاد (لاتيني)', 'text', 'person', 'pobEn', ''],
  ['اسم_النشاط', 'اسم النشاط (الدفعة)', 'text', 'promotion', 'name', ''],
  ['نوع_النشاط', 'نوع النشاط', 'text', 'promotion', 'type', ''],
  ['مستوى_النشاط', 'المستوى', 'text', 'promotion', 'level', ''],
  ['رقم_التجمع', 'رقم التجمع', 'number', 'promotion', 'session', ''],
  ['تاريخ_بداية_النشاط', 'تاريخ بداية النشاط', 'date', 'promotion', 'start', ''],
  ['تاريخ_نهاية_النشاط', 'تاريخ نهاية النشاط', 'date', 'promotion', 'end', ''],
  ['مكان_النشاط', 'مكان النشاط', 'text', 'promotion', 'place', ''],
  ['تاريخ_إصدار_الشهادة', 'تاريخ إصدار الشهادة', 'date', 'issue', 'date', ''],
  ['رقم_الشهادة', 'رقم الشهادة', 'text', 'issue', 'number', ''],
  ['رئيس_الرابطة', 'رئيس الرابطة', 'text', 'official', 'president', 'اسم المسؤول الفعّال في المنصب'],
  ['المدير_التقني_الولائي', 'المدير التقني الولائي', 'text', 'official', 'dtw', ''],
  ['المدير_التقني_الجهوي', 'المدير التقني الجهوي', 'text', 'official', 'dtr', '']
];
const DEF_CATS = {
  model: ['شهادة المشاركة', 'شهادة الاتحادية', 'شهادة تكريم', 'شهادة تقدير', 'شهادة تدريب'],
  lib: ['شعار', 'ختم', 'توقيع', 'علامة مائية', 'رمز / صورة']
};

module.exports = function mountDesigner(ctx) {
  const { R, C, bad, audit, rid, S, SL } = ctx;
  const num = (v, lo, hi, d) => { v = Number(v); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d };
  const bool = v => v === true;
  const color = (v, d) => (typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v)) ? v.toLowerCase() : d;
  const oneOf = (v, a, d) => a.includes(v) ? v : d;
  const idOk = v => typeof v === 'string' && /^[0-9a-f]{6,40}$/.test(v) ? v : '';
  const err = (msg, status = 400, extra) => Object.assign(new Error(msg), { status, extra });

  /* ---------- الملفات (مجزأة) ---------- */
  function sniff(buf) {
    if (buf.length > 12 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
    if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
    if (buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
    return '';
  }
  function sniffFont(buf) {
    const h = buf.toString('latin1', 0, 4);
    if (h === '\x00\x01\x00\x00' || h === 'true') return 'ttf';
    if (h === 'OTTO') return 'otf';
    return '';
  }
  async function putBlob(buf, mime) {
    const id = rid(), n = Math.max(1, Math.ceil(buf.length / CHUNK));
    try { for (let i = 0; i < n; i++) await C('dblob').insertOne({ _id: id + ':' + i, blob: id, i, n, mime, d: buf.subarray(i * CHUNK, (i + 1) * CHUNK).toString('base64') }) }
    catch (e) { await C('dblob').deleteMany({ blob: id }).catch(() => {}); throw e }
    return id;
  }
  async function getBlob(id) {
    const first = await C('dblob').findOne({ _id: id + ':0' }); if (!first) return null;
    const parts = [Buffer.from(first.d, 'base64')];
    for (let i = 1; i < first.n; i++) { const p = await C('dblob').findOne({ _id: id + ':' + i }); if (!p) return null; parts.push(Buffer.from(p.d, 'base64')) }
    return { mime: first.mime, buf: Buffer.concat(parts) };
  }
  const delBlob = id => id ? C('dblob').deleteMany({ blob: id }).catch(() => {}) : null;
  /* يقرأ ملفًا base64 من الطلب ويتحقق من حجمه ونوعه */
  function readUpload(b, kind) {
    const d = typeof b.data === 'string' ? b.data : '';
    if (!d || !/^[A-Za-z0-9+/=]+$/.test(d)) throw err('لم يصل الملف أو أن صيغته غير صالحة');
    const buf = Buffer.from(d, 'base64');
    if (buf.length > MAX_FILE) throw err('حجم الملف يتجاوز 10MB');
    if (kind === 'font') { const f = sniffFont(buf); if (!f) throw err('الخط غير صالح: المسموح TTF وOTF فقط'); return { buf, mime: f === 'ttf' ? 'font/ttf' : 'font/otf', ext: f } }
    const mime = sniff(buf); if (!mime) throw err('صيغة الصورة غير مدعومة: المسموح PNG وJPG وWEBP');
    return { buf, mime };
  }
  const thumbOk = t => (typeof t === 'string' && /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(t) && t.length < 150000) ? t : '';

  R('get', '/d/blob/:id', 'view', async (q, r) => {
    const id = idOk(q.params.id); const b = id && await getBlob(id); if (!b) return bad(r, 'الملف غير موجود', 404);
    r.setHeader('Content-Type', b.mime); r.setHeader('Cache-Control', 'private, max-age=86400'); r.send(b.buf);
  });

  /* ---------- التصنيفات ---------- */
  async function ensureCats() {
    for (const scope of Object.keys(DEF_CATS)) {
      if (await C('dcat').countDocuments({ scope }) === 0) for (const [i, name] of DEF_CATS[scope].entries()) await C('dcat').insertOne({ _id: rid(), scope, name, order: i, createdAt: new Date() });
    }
  }
  const catUse = { model: ['dbg', 'cat'], lib: ['dlib', 'cat'] };
  R('get', '/d/categories', 'view', async (q, r) => {
    const f = {}; if (q.query.scope) f.scope = String(q.query.scope);
    const items = await C('dcat').find(f).sort({ order: 1 }).toArray();
    r.json({ items: items.map(c => ({ id: c._id, scope: c.scope, name: c.name })) });
  });
  R('post', '/d/categories', 'manage', async (q, r) => {
    const scope = oneOf(q.body.scope, ['model', 'lib'], ''), name = S(q.body.name, 60);
    if (!scope) return bad(r, 'نوع التصنيف غير صالح'); if (!name) return bad(r, 'اكتب اسم التصنيف');
    if (await C('dcat').findOne({ scope, name })) return bad(r, 'هذا التصنيف موجود مسبقًا', 409);
    const n = await C('dcat').countDocuments({ scope });
    const c = { _id: rid(), scope, name, order: n, createdAt: new Date() }; await C('dcat').insertOne(c);
    audit(q, 'create', 'dcat', c._id, 'إضافة تصنيف: ' + name); r.json({ item: { id: c._id, scope, name } });
  });
  R('put', '/d/categories/:id', 'manage', async (q, r) => {
    const c = await C('dcat').findOne({ _id: q.params.id }); if (!c) return bad(r, 'التصنيف غير موجود', 404);
    const name = S(q.body.name, 60); if (!name) return bad(r, 'اكتب اسم التصنيف');
    const o = await C('dcat').findOne({ scope: c.scope, name }); if (o && o._id !== c._id) return bad(r, 'هذا الاسم مستعمل في تصنيف آخر', 409);
    await C('dcat').updateOne({ _id: c._id }, { $set: { name } }); audit(q, 'update', 'dcat', c._id, `تعديل تصنيف: ${c.name} ← ${name}`); r.json({ item: { id: c._id, scope: c.scope, name } });
  });
  R('delete', '/d/categories/:id', 'manage', async (q, r) => {
    const c = await C('dcat').findOne({ _id: q.params.id }); if (!c) return bad(r, 'التصنيف غير موجود', 404);
    const coll = c.scope === 'model' ? 'dbg' : 'dlib', used = await C(coll).countDocuments({ cat: c._id }), ud = c.scope === 'model' ? await C('ddes').countDocuments({ cat: c._id }) : 0;
    if (used + ud) return bad(r, `لا يمكن حذف التصنيف: مستعمل في ${used + ud} عنصر. انقل العناصر إلى تصنيف آخر أولًا.`, 409);
    await C('dcat').deleteOne({ _id: c._id }); audit(q, 'delete', 'dcat', c._id, 'حذف تصنيف: ' + c.name); r.json({ ok: true });
  });

  /* ---------- مراجع الاستعمال داخل القوالب ---------- */
  const designsUsing = async (field, id) => (await C('ddes').find({ [field]: id }).toArray()).map(d => ({ id: d._id, name: d.name }));

  /* ---------- النماذج الفارغة والمكتبة (منطق مشترك) ---------- */
  const pubAsset = a => ({ id: a._id, name: a.name, cat: a.cat || '', mime: a.mime, w: a.w, h: a.h, size: a.size, blob: a.blob, thumb: a.thumb || '', source: a.source || null, createdAt: a.createdAt, updatedAt: a.updatedAt });
  function assetRoutes(path, coll, refField, label, scope) {
    R('get', path, 'view', async (q, r) => {
      const f = {}; if (q.query.cat) f.cat = String(q.query.cat);
      let items = await C(coll).find(f).sort({ createdAt: -1 }).toArray();
      const qs = S(q.query.q, 60).toLowerCase(); if (qs) items = items.filter(a => a.name.toLowerCase().includes(qs));
      r.json({ items: items.map(pubAsset) });
    });
    R('post', path, 'manage', async (q, r) => {
      const b = q.body || {}, name = S(b.name, 100); if (!name) return bad(r, 'اكتب اسمًا للملف');
      const cat = b.cat ? String(b.cat) : ''; if (cat && !await C('dcat').findOne({ _id: cat, scope })) return bad(r, 'التصنيف غير موجود');
      if (scope === 'model' && !cat) return bad(r, 'اختر تصنيف النموذج');
      const up = readUpload(b), w = num(b.w, 1, 20000, 0), h = num(b.h, 1, 20000, 0); if (!w || !h) return bad(r, 'أبعاد الصورة غير معروفة');
      const blob = await putBlob(up.buf, up.mime), now = new Date();
      const a = { _id: rid(), name, cat, mime: up.mime, w: Math.round(w), h: Math.round(h), size: up.buf.length, blob, thumb: thumbOk(b.thumb), source: b.source && typeof b.source === 'object' ? { type: S(b.source.type, 10), file: S(b.source.file, 120), page: num(b.source.page, 1, 9999, 1) } : null, createdAt: now, updatedAt: now };
      await C(coll).insertOne(a); audit(q, 'create', coll, a._id, `رفع ${label}: ${name}`); r.json({ item: pubAsset(a) });
    });
    R('put', path + '/:id', 'manage', async (q, r) => {
      const a = await C(coll).findOne({ _id: q.params.id }); if (!a) return bad(r, 'العنصر غير موجود', 404);
      const set = { updatedAt: new Date() }, b = q.body || {};
      if (b.name !== undefined) { set.name = S(b.name, 100); if (!set.name) return bad(r, 'اكتب اسمًا') }
      if (b.cat !== undefined) { const cat = b.cat ? String(b.cat) : ''; if (cat && !await C('dcat').findOne({ _id: cat, scope })) return bad(r, 'التصنيف غير موجود'); if (scope === 'model' && !cat) return bad(r, 'اختر تصنيف النموذج'); set.cat = cat }
      await C(coll).updateOne({ _id: a._id }, { $set: set }); audit(q, 'update', coll, a._id, `تعديل ${label}: ${set.name || a.name}`);
      r.json({ item: pubAsset({ ...a, ...set }) });
    });
    /* استبدال المحتوى مع بقاء المعرّف (فتبقى القوالب مرتبطة) */
    R('post', path + '/:id/replace', 'manage', async (q, r) => {
      const a = await C(coll).findOne({ _id: q.params.id }); if (!a) return bad(r, 'العنصر غير موجود', 404);
      const b = q.body || {}, up = readUpload(b), w = Math.round(num(b.w, 1, 20000, 0)), h = Math.round(num(b.h, 1, 20000, 0)); if (!w || !h) return bad(r, 'أبعاد الصورة غير معروفة');
      if (scope === 'model' && Math.abs(w / h - a.w / a.h) / (a.w / a.h) > 0.03) return bad(r, 'نسبة أبعاد الملف الجديد تختلف عن النموذج الحالي، فتختل مواضع العناصر في القوالب. ارفعه كنموذج جديد بدلًا من الاستبدال.', 409);
      const blob = await putBlob(up.buf, up.mime), now = new Date();
      await C(coll).updateOne({ _id: a._id }, { $set: { mime: up.mime, w, h, size: up.buf.length, blob, thumb: thumbOk(b.thumb), updatedAt: now } }); await delBlob(a.blob);
      audit(q, 'replace', coll, a._id, `استبدال ${label}: ${a.name}`); r.json({ item: pubAsset({ ...a, mime: up.mime, w, h, size: up.buf.length, blob, thumb: thumbOk(b.thumb), updatedAt: now }) });
    });
    R('delete', path + '/:id', 'manage', async (q, r) => {
      const a = await C(coll).findOne({ _id: q.params.id }); if (!a) return bad(r, 'العنصر غير موجود', 404);
      const used = await designsUsing(refField, a._id);
      if (used.length) return bad(r, `لا يمكن الحذف: مرتبط بـ ${used.length} قالب تصميم (${used.slice(0, 5).map(x => x.name).join('، ')}).`, 409, { used });
      await C(coll).deleteOne({ _id: a._id }); await delBlob(a.blob); audit(q, 'delete', coll, a._id, `حذف ${label}: ${a.name}`); r.json({ ok: true });
    });
  }
  assetRoutes('/d/backgrounds', 'dbg', 'refs.bg', 'نموذج شهادة', 'model');
  assetRoutes('/d/library', 'dlib', 'refs.lib', 'مورد', 'lib');

  /* ---------- الخطوط المرفوعة ---------- */
  const pubFont = f => ({ id: f._id, family: f.family, weight: f.weight, style: f.style, ext: f.ext, blob: f.blob, size: f.size });
  R('get', '/d/fonts', 'view', async (q, r) => r.json({ items: (await C('dfont').find({}).sort({ family: 1 }).toArray()).map(pubFont) }));
  R('post', '/d/fonts', 'manage', async (q, r) => {
    const b = q.body || {}, family = S(b.family, 60); if (!family || /["';{}\\]/.test(family)) return bad(r, 'اسم الخط غير صالح (بلا علامات اقتباس أو أقواس)');
    const up = readUpload(b, 'font'), weight = oneOf(Number(b.weight), [100, 200, 300, 400, 500, 600, 700, 800, 900], 400), style = oneOf(b.style, ['normal', 'italic'], 'normal');
    if (await C('dfont').findOne({ family, weight, style })) return bad(r, 'هذا الخط بنفس الوزن والنمط مرفوع مسبقًا', 409);
    const blob = await putBlob(up.buf, up.mime), f = { _id: rid(), family, weight, style, ext: up.ext, blob, size: up.buf.length, createdAt: new Date() };
    await C('dfont').insertOne(f); audit(q, 'create', 'dfont', f._id, `رفع خط: ${family} ${weight}`); r.json({ item: pubFont(f) });
  });
  R('delete', '/d/fonts/:id', 'manage', async (q, r) => {
    const f = await C('dfont').findOne({ _id: q.params.id }); if (!f) return bad(r, 'الخط غير موجود', 404);
    const used = await designsUsing('refs.fonts', f.family);
    if (used.length) return bad(r, `لا يمكن حذف الخط: مستعمل في ${used.length} قالب (${used.slice(0, 5).map(x => x.name).join('، ')}).`, 409, { used });
    await C('dfont').deleteOne({ _id: f._id }); await delBlob(f.blob); audit(q, 'delete', 'dfont', f._id, 'حذف خط: ' + f.family); r.json({ ok: true });
  });

  /* ---------- المتغيرات ---------- */
  function cleanVar(b, existing) {
    const key = S(b.key, 40); if (!KEY_RX.test(key)) throw err('اسم المتغير يقبل حروفًا وأرقامًا وشرطة سفلية فقط (بلا مسافات)، حتى 40 حرفًا');
    const label = S(b.label, 80) || key.replace(/_/g, ' ');
    const sr = b.src || {}, type = oneOf(sr.type, SRC_TYPES, ''); if (!type) throw err('اختر مصدر البيانات');
    const src = { type };
    if (type === 'person') { const f = String(sr.field || ''); if (PERSON_FIELDS.includes(f)) src.field = f; else if (/^extra\.[\p{L}\p{N}_]{1,40}$/u.test(f)) src.field = f; else throw err('حقل الشخص غير صالح') }
    else if (type === 'promotion') { if (!PROMO_FIELDS.includes(sr.field)) throw err('حقل الدفعة غير صالح'); src.field = sr.field }
    else if (type === 'issue') { if (!ISSUE_FIELDS.includes(sr.field)) throw err('حقل الإصدار غير صالح'); src.field = sr.field }
    else if (type === 'official') { if (!OFFICIAL_FIELDS.includes(sr.field)) throw err('المنصب غير صالح'); src.field = sr.field }
    else { src.field = 'value'; src.value = SL(sr.value, 400); if (!src.value) throw err('اكتب القيمة الثابتة') }
    const f = b.fmt || {};
    const fmt = { date: oneOf(f.date, DATE_FORMATS, 'DD/MM/YYYY'), lang: oneOf(f.lang, ['ar', 'fr', 'en'], 'ar'), digits: oneOf(f.digits, ['latin', 'arabic'], 'latin'), pad: Math.round(num(f.pad, 0, 12, 0)), prefix: S(f.prefix, 40), suffix: S(f.suffix, 40), case: oneOf(f.case, ['none', 'upper', 'lower', 'title'], 'none'), fallback: S(f.fallback, 80) };
    return { key, label, dtype: oneOf(b.dtype, ['text', 'date', 'number'], 'text'), src, desc: S(b.desc, 200), fmt };
  }
  const pubVar = v => ({ id: v._id, key: v.key, label: v.label, dtype: v.dtype, src: v.src, desc: v.desc, fmt: v.fmt, system: !!v.system });
  async function ensureVars() {
    if (await C('dvar').countDocuments({}) > 0) return;
    for (const [key, label, dtype, type, field, desc] of SYSTEM_VARS) await C('dvar').insertOne({ _id: rid(), key, label, dtype, src: { type, field }, desc, fmt: { date: 'DD/MM/YYYY', lang: 'ar', digits: 'latin', pad: 0, prefix: '', suffix: '', case: 'none', fallback: '' }, system: true, createdAt: new Date() });
  }
  R('get', '/d/variables', 'view', async (q, r) => r.json({ items: (await C('dvar').find({}).sort({ createdAt: 1 }).toArray()).map(pubVar) }));
  R('post', '/d/variables', 'manage', async (q, r) => {
    const v = cleanVar(q.body || {}); if (await C('dvar').findOne({ key: v.key })) return bad(r, 'اسم المتغير مستعمل مسبقًا', 409);
    const d = { _id: rid(), ...v, system: false, createdAt: new Date() }; await C('dvar').insertOne(d); audit(q, 'create', 'dvar', d._id, 'إضافة متغير: ' + v.key); r.json({ item: pubVar(d) });
  });
  R('put', '/d/variables/:id', 'manage', async (q, r) => {
    const d = await C('dvar').findOne({ _id: q.params.id }); if (!d) return bad(r, 'المتغير غير موجود', 404);
    const v = cleanVar({ ...q.body, key: d.key });   // لا يُغيَّر اسم المتغير بعد الإنشاء لأن القوالب تشير إليه
    await C('dvar').updateOne({ _id: d._id }, { $set: { label: v.label, dtype: v.dtype, src: v.src, desc: v.desc, fmt: v.fmt } });
    audit(q, 'update', 'dvar', d._id, 'تعديل متغير: ' + d.key); r.json({ item: pubVar({ ...d, ...v, key: d.key }) });
  });
  R('delete', '/d/variables/:id', 'manage', async (q, r) => {
    const d = await C('dvar').findOne({ _id: q.params.id }); if (!d) return bad(r, 'المتغير غير موجود', 404);
    if (d.system) return bad(r, 'متغيرات النظام الأساسية لا تُحذف (يمكن تعديل تنسيقها)', 409);
    const used = await designsUsing('refs.vars', d.key);
    if (used.length) return bad(r, `لا يمكن حذف المتغير: مستعمل في ${used.length} قالب (${used.slice(0, 5).map(x => x.name).join('، ')}).`, 409, { used });
    await C('dvar').deleteOne({ _id: d._id }); audit(q, 'delete', 'dvar', d._id, 'حذف متغير: ' + d.key); r.json({ ok: true });
  });

  /* ---------- وثيقة التصميم: تنقية صارمة ---------- */
  function cleanStyle(s) {
    s = s || {}; const o = {};
    if (s.f !== undefined) o.f = S(s.f, 60).replace(/["';{}\\]/g, '');
    if (s.z !== undefined) o.z = num(s.z, 4, 600, 24);
    if (s.w !== undefined) o.w = num(s.w, 100, 900, 400);
    if (s.i !== undefined) o.i = bool(s.i);
    if (s.u !== undefined) o.u = bool(s.u);
    if (s.c !== undefined) o.c = color(s.c, '#000000');
    if (s.bg !== undefined) o.bg = color(s.bg, '');
    if (s.ba !== undefined) o.ba = num(s.ba, 0, 1, 1);
    if (s.ls !== undefined) o.ls = num(s.ls, -10, 60, 0);
    return o;
  }
  function cleanRuns(runs) {
    if (!Array.isArray(runs)) return [];
    return runs.slice(0, 300).map(r => {
      if (!r || typeof r !== 'object') return null;
      if (r.t === 'n') return { t: 'n' };
      if (r.t === 'v') { const k = S(r.k, 40); return KEY_RX.test(k) ? { t: 'v', k, ...cleanStyle(r) } : null }
      return { t: 't', s: String(r.s == null ? '' : r.s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 1500), ...cleanStyle(r) };
    }).filter(Boolean);
  }
  function cleanItem(it) {
    if (!it || typeof it !== 'object') return null;
    const type = oneOf(it.type, ITEM_TYPES, ''); if (!type) return null;
    const o = { id: idOk(it.id) || rid(), type, name: S(it.name, 60), x: num(it.x, -5000, 8000, 0), y: num(it.y, -5000, 8000, 0), w: num(it.w, 1, 9000, 100), h: num(it.h, 1, 9000, 40), rot: num(it.rot, -360, 360, 0), op: num(it.op, 0, 1, 1), locked: bool(it.locked), hidden: bool(it.hidden), gid: idOk(it.gid) };
    if (!o.gid) delete o.gid;
    if (type === 'text') {
      o.runs = cleanRuns(it.runs); o.st = cleanStyle(it.st);
      o.align = oneOf(it.align, ['right', 'left', 'center', 'justify'], 'center'); o.valign = oneOf(it.valign, ['top', 'middle', 'bottom'], 'middle'); o.dir = oneOf(it.dir, ['rtl', 'ltr'], 'rtl');
      o.lh = num(it.lh, 0.6, 4, 1.3); o.ws = num(it.ws, -10, 80, 0); o.pad = num(it.pad, 0, 200, 0); o.parSp = num(it.parSp, 0, 200, 0);
      o.wrap = it.wrap !== false; o.fit = oneOf(it.fit, ['none', 'shrink'], 'shrink'); o.bgc = color(it.bgc, ''); o.bga = num(it.bga, 0, 1, 1);
    } else if (type === 'shape') {
      o.shape = oneOf(it.shape, SHAPES, 'rect'); o.fillOn = it.fillOn !== false && bool(it.fillOn); o.fill = color(it.fill, '#ffffff'); o.fa = num(it.fa, 0, 1, 1);
      o.stroke = color(it.stroke, '#000000'); o.sw = num(it.sw, 0, 100, 2); o.sa = num(it.sa, 0, 1, 1); o.radius = num(it.radius, 0, 2000, 0); o.dash = bool(it.dash);
    } else {
      o.lib = idOk(it.lib); if (!o.lib) return null;
      o.lockAr = it.lockAr !== false; const c = it.crop || {};
      o.crop = { l: num(c.l, 0, 0.95, 0), t: num(c.t, 0, 0.95, 0), r: num(c.r, 0, 0.95, 0), b: num(c.b, 0, 0.95, 0) };
      o.flipH = bool(it.flipH);
    }
    return o;
  }
  function cleanDoc(d, bg) {
    d = d || {}; const items = (Array.isArray(d.items) ? d.items : []).slice(0, 500).map(cleanItem).filter(Boolean);
    const seen = new Set(); for (const it of items) { while (seen.has(it.id)) it.id = rid(); seen.add(it.id) }
    const guides = (g, hi) => (Array.isArray(g) ? g : []).slice(0, 60).map(n => num(n, 0, hi, null)).filter(n => n !== null);
    const ratio = bg.w / bg.h, W = ratio >= 1 ? 1123 : Math.round(1123 * ratio), H = ratio >= 1 ? Math.round(1123 / ratio) : 1123;
    return { w: W, h: H, items, guides: { v: guides(d.guides && d.guides.v, W), h: guides(d.guides && d.guides.h, H) } };
  }
  function refsOf(doc, bgId) {
    const lib = new Set(), fonts = new Set(), vars = new Set();
    for (const it of doc.items) {
      if (it.type === 'image') lib.add(it.lib);
      if (it.type === 'text') { if (it.st && it.st.f) fonts.add(it.st.f); for (const r of it.runs) { if (r.f) fonts.add(r.f); if (r.t === 'v') vars.add(r.k) } }
    }
    return { bg: bgId, lib: [...lib], fonts: [...fonts], vars: [...vars] };
  }
  const pubDesign = (d, full) => ({ id: d._id, name: d.name, cat: d.cat || '', bg: d.bg, rev: d.rev || 1, createdAt: d.createdAt, updatedAt: d.updatedAt, thumb: d.thumb || '', itemCount: (d.doc && d.doc.items || []).length, ...(full ? { doc: d.doc } : {}) });

  R('get', '/d/designs', 'view', async (q, r) => {
    const f = {}; if (q.query.cat) f.cat = String(q.query.cat); if (q.query.bg) f.bg = String(q.query.bg);
    let items = await C('ddes').find(f).sort({ updatedAt: -1 }).toArray();
    const qs = S(q.query.q, 60).toLowerCase(); if (qs) items = items.filter(d => d.name.toLowerCase().includes(qs));
    r.json({ items: items.map(d => pubDesign(d)) });
  });
  R('get', '/d/designs/:id', 'view', async (q, r) => { const d = await C('ddes').findOne({ _id: q.params.id }); if (!d) return bad(r, 'القالب غير موجود', 404); r.json({ item: pubDesign(d, true) }) });
  R('post', '/d/designs', 'manage', async (q, r) => {
    const b = q.body || {}, name = S(b.name, 100); if (!name) return bad(r, 'اكتب اسم القالب');
    const bg = await C('dbg').findOne({ _id: String(b.bg || '') }); if (!bg) return bad(r, 'اختر نموذج الشهادة (الخلفية)');
    const cat = b.cat ? String(b.cat) : bg.cat; if (cat && !await C('dcat').findOne({ _id: cat, scope: 'model' })) return bad(r, 'التصنيف غير موجود');
    const doc = cleanDoc(b.doc, bg), now = new Date(), d = { _id: rid(), name, cat, bg: bg._id, doc, refs: refsOf(doc, bg._id), rev: 1, thumb: thumbOk(b.thumb), createdAt: now, updatedAt: now };
    await C('ddes').insertOne(d); audit(q, 'create', 'ddes', d._id, 'إنشاء قالب تصميم: ' + name); r.json({ item: pubDesign(d, true) });
  });
  R('put', '/d/designs/:id', 'manage', async (q, r) => {
    const d = await C('ddes').findOne({ _id: q.params.id }); if (!d) return bad(r, 'القالب غير موجود', 404);
    const b = q.body || {}; if (b.rev !== undefined && Number(b.rev) !== (d.rev || 1)) return bad(r, 'عُدِّل هذا القالب من نافذة أخرى بعد فتحك له. أعد فتحه لتفادي فقدان التعديلات.', 409, { code: 'STALE' });
    const set = { updatedAt: new Date(), rev: (d.rev || 1) + 1 };
    if (b.name !== undefined) { set.name = S(b.name, 100); if (!set.name) return bad(r, 'اكتب اسم القالب') }
    if (b.cat !== undefined) { const cat = b.cat ? String(b.cat) : ''; if (cat && !await C('dcat').findOne({ _id: cat, scope: 'model' })) return bad(r, 'التصنيف غير موجود'); set.cat = cat }
    if (b.doc !== undefined) { const bg = await C('dbg').findOne({ _id: d.bg }); set.doc = cleanDoc(b.doc, bg); set.refs = refsOf(set.doc, d.bg); set.thumb = thumbOk(b.thumb) || d.thumb || '' }
    await C('ddes').updateOne({ _id: d._id }, { $set: set }); audit(q, 'update', 'ddes', d._id, 'حفظ قالب: ' + (set.name || d.name)); r.json({ item: pubDesign({ ...d, ...set }, true) });
  });
  R('post', '/d/designs/:id/duplicate', 'manage', async (q, r) => {
    const d = await C('ddes').findOne({ _id: q.params.id }); if (!d) return bad(r, 'القالب غير موجود', 404);
    const now = new Date(), n = { ...d, _id: rid(), name: S((S(q.body && q.body.name, 100) || d.name + ' (نسخة)'), 100), rev: 1, createdAt: now, updatedAt: now };
    await C('ddes').insertOne(n); audit(q, 'create', 'ddes', n._id, `نسخ قالب: ${d.name}`); r.json({ item: pubDesign(n) });
  });
  R('delete', '/d/designs/:id', 'manage', async (q, r) => {
    const d = await C('ddes').findOne({ _id: q.params.id }); if (!d) return bad(r, 'القالب غير موجود', 404);
    await C('ddes').deleteOne({ _id: d._id }); audit(q, 'delete', 'ddes', d._id, 'حذف قالب: ' + d.name); r.json({ ok: true });
  });

  /* ---------- سجل التصدير ---------- */
  const pubExp = e => ({ id: e._id, at: e.at, user: e.user, designId: e.designId, designName: e.designName, format: e.format, mode: e.mode, count: e.count, names: e.names, size: e.size, hasFile: !!e.file, fileName: e.fileName || '' });
  R('get', '/d/exports', 'view', async (q, r) => {
    const f = {}; if (q.query.design) f.designId = String(q.query.design);
    const lim = Math.min(parseInt(q.query.limit, 10) || 200, 500);
    r.json({ items: (await C('dexp').find(f).sort({ at: -1 }).limit(lim).toArray()).map(pubExp) });
  });
  R('get', '/d/exports/:id', 'view', async (q, r) => { const e = await C('dexp').findOne({ _id: q.params.id }); if (!e) return bad(r, 'السجل غير موجود', 404); r.json({ item: { ...pubExp(e), snapshot: e.snapshot } }) });
  R('post', '/d/exports', 'issue', async (q, r) => {
    const b = q.body || {}, des = await C('ddes').findOne({ _id: String(b.designId || '') }); if (!des) return bad(r, 'القالب غير موجود', 404);
    const rows = (Array.isArray(b.rows) ? b.rows : []).slice(0, 3000).map(x => ({ personId: S(x && x.personId, 40), name: S(x && x.name, 120), values: Object.fromEntries(Object.entries((x && x.values) || {}).slice(0, 40).map(([k, v]) => [S(k, 40), S(v, 400)])) }));
    const e = { _id: rid(), at: new Date(), user: q.user && q.user.u, designId: des._id, designName: des.name, format: oneOf(b.format, ['pdf', 'png', 'jpg'], 'pdf'), mode: oneOf(b.mode, ['single', 'merged', 'zip'], 'single'), count: rows.length, names: rows.slice(0, 200).map(x => x.name), size: 0, file: '', fileName: '', snapshot: { doc: des.doc, bg: des.bg, rows, quality: oneOf(b.quality, ['normal', 'high'], 'high') } };
    if (b.data) { const buf = Buffer.from(String(b.data), 'base64'); if (buf.length > MAX_FILE) return bad(r, 'الملف أكبر من أن يُحفظ في السجل'); e.file = await putBlob(buf, 'application/octet-stream'); e.size = buf.length; e.fileName = S(b.fileName, 120) }
    await C('dexp').insertOne(e); audit(q, 'export', 'dexp', e._id, `تصدير ${e.count} شهادة (${e.format.toUpperCase()}) — ${des.name}`); r.json({ item: pubExp(e) });
  });
  R('get', '/d/exports/:id/file', 'view', async (q, r) => {
    const e = await C('dexp').findOne({ _id: q.params.id }); if (!e || !e.file) return bad(r, 'لا يوجد ملف محفوظ لهذه العملية', 404);
    const b = await getBlob(e.file); if (!b) return bad(r, 'الملف غير موجود', 404); r.setHeader('Content-Type', 'application/octet-stream'); r.send(b.buf);
  });
  R('delete', '/d/exports/:id', 'issue', async (q, r) => { const e = await C('dexp').findOne({ _id: q.params.id }); if (!e) return bad(r, 'السجل غير موجود', 404); await delBlob(e.file); await C('dexp').deleteOne({ _id: e._id }); r.json({ ok: true }) });

  async function init() {
    const ix = async (n, k, o) => { try { await C(n).createIndex(k, o) } catch (e) { console.error('tc index', n, e.message) } };
    await ix('dblob', { blob: 1 }); await ix('ddes', { bg: 1 }); await ix('ddes', { 'refs.lib': 1 }); await ix('ddes', { 'refs.vars': 1 }); await ix('dvar', { key: 1 }, { unique: true });
    await ix('dexp', { at: -1 }); await ix('dbg', { cat: 1 }); await ix('dlib', { cat: 1 });
    await ensureCats(); await ensureVars();
  }
  return { init };
};
