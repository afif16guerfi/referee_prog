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
  const { R, C, bad, audit, rid, S, SL } = ctx, X = ctx.X || {};
  const crypto = require('crypto'); let fontkit = null; try { fontkit = require('fontkit') } catch (e) { console.error('fontkit غير متوفر: سيُكتفى بفحص ترويسة الخط') }
  const KINDS = ['participation', 'federal'], KIND_AR = { participation: 'شهادة مشاركة', federal: 'شهادة اتحادية' };
  const kindFromCat = n => /اتحاد|federal|faf/i.test(n || '') ? 'federal' : /مشارك|participation/i.test(n || '') ? 'participation' : '';
  const FONT_CATS = ['arabic', 'french', 'multi', 'formal', 'decorative', 'classic', 'modern', 'naskh', 'ruqaa', 'thuluth', 'kufi', 'sports'];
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
    if (h === 'wOFF') return 'woff';
    if (h === 'wOF2') return 'woff2';
    return '';
  }
  const FONT_MIME = { ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2' };
  /* يتحقق أن الملف خط حقيقي ويقرأ اسمه ووزنه ونمطه ودعمه للعربية واللاتينية */
  function parseFont(buf) {
    const ext = sniffFont(buf); if (!ext) throw err('الملف ليس خطًا صالحًا: المسموح TTF وOTF وWOFF وWOFF2 فقط');
    const info = { ext, family: '', sub: '', weight: 400, style: 'normal', ar: false, latin: false, glyphs: 0, ps: '' };
    if (fontkit) {
      let f; try { f = fontkit.create(buf) } catch (e) { throw err('ملف الخط تالف أو غير مدعوم') }
      if (f && f.fonts) f = f.fonts[0];
      info.family = String(f.familyName || '').replace(/[\"';{}\\]/g, '').trim().slice(0, 60); info.sub = String(f.subfamilyName || ''); info.ps = String(f.postscriptName || ''); info.glyphs = f.numGlyphs || 0;
      const w = f['OS/2'] && f['OS/2'].usWeightClass; if (w) info.weight = Math.min(900, Math.max(100, Math.round(w / 100) * 100));
      info.style = (f.italicAngle && f.italicAngle !== 0) || /italic|oblique|مائل/i.test(info.sub) ? 'italic' : 'normal';
      try { info.ar = !!(f.hasGlyphForCodePoint(0x0627) && f.hasGlyphForCodePoint(0x0628)); info.latin = !!(f.hasGlyphForCodePoint(0x61) && f.hasGlyphForCodePoint(0xe9)) } catch (e) { }
      if (info.glyphs < 1) throw err('ملف الخط لا يحتوي على رموز');
    }
    return info;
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
  /* لا يُحذف أي ملف مثبَّت داخل نسخة أرشيفية ثابتة (dsnap.blobs) حتى لو حُذف/استُبدل مصدره */
  const delBlob = async id => { if (!id) return null; try { if (await C('dsnap').findOne({ blobs: id })) return null; return await C('dblob').deleteMany({ blob: id }) } catch (e) { return null } };
  const snapsUsing = async (field, val) => (await C('dsnap').find({ [field]: val }).toArray());
  /* يقرأ ملفًا base64 من الطلب ويتحقق من حجمه ونوعه */
  function readUpload(b, kind) {
    const d = typeof b.data === 'string' ? b.data : '';
    if (!d || !/^[A-Za-z0-9+/=]+$/.test(d)) throw err('لم يصل الملف أو أن صيغته غير صالحة');
    const buf = Buffer.from(d, 'base64');
    if (buf.length > MAX_FILE) throw err('حجم الملف يتجاوز 10MB');
    if (kind === 'font') { const info = parseFont(buf); return { buf, mime: FONT_MIME[info.ext], ext: info.ext, info } }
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
  const pubAsset = a => ({ id: a._id, name: a.name, cat: a.cat || '', kind: a.kind || '', archived: !!a.archived, mime: a.mime, w: a.w, h: a.h, size: a.size, blob: a.blob, thumb: a.thumb || '', source: a.source || null, createdAt: a.createdAt, updatedAt: a.updatedAt });
  function assetRoutes(path, coll, refField, label, scope) {
    R('get', path, 'view', async (q, r) => {
      const f = {}; if (q.query.cat) f.cat = String(q.query.cat);
      if (scope === 'model') { if (q.query.kind) f.kind = q.query.kind === 'none' ? '' : String(q.query.kind); const ar = q.query.archived; if (ar === '1') f.archived = true; else if (ar !== 'all') f.archived = { $ne: true } }
      let items = await C(coll).find(f).sort({ createdAt: -1 }).toArray();
      const qs = S(q.query.q, 60).toLowerCase(); if (qs) items = items.filter(a => a.name.toLowerCase().includes(qs));
      r.json({ items: items.map(pubAsset) });
    });
    R('post', path, 'manage', async (q, r) => {
      const b = q.body || {}, name = S(b.name, 100); if (!name) return bad(r, 'اكتب اسمًا للملف');
      let cat = b.cat ? String(b.cat) : '', kind = '';
      if (scope === 'model') {
        if (b.kind && !KINDS.includes(b.kind)) return bad(r, 'نوع النموذج غير صالح');
        kind = b.kind || '';
        if (!cat && kind) { const c0 = (await C('dcat').find({ scope }).toArray()).find(c => kindFromCat(c.name) === kind); if (c0) cat = c0._id }
      }
      if (cat && !await C('dcat').findOne({ _id: cat, scope })) return bad(r, 'التصنيف غير موجود');
      if (scope === 'model' && !cat) return bad(r, 'اختر تصنيف النموذج');
      if (scope === 'model' && !kind) { const c1 = await C('dcat').findOne({ _id: cat }); kind = kindFromCat(c1 && c1.name) }
      const up = readUpload(b), w = num(b.w, 1, 20000, 0), h = num(b.h, 1, 20000, 0); if (!w || !h) return bad(r, 'أبعاد الصورة غير معروفة');
      const blob = await putBlob(up.buf, up.mime), now = new Date();
      const a = { _id: rid(), name, cat, ...(scope === 'model' ? { kind, archived: false } : {}), mime: up.mime, w: Math.round(w), h: Math.round(h), size: up.buf.length, blob, thumb: thumbOk(b.thumb), source: b.source && typeof b.source === 'object' ? { type: S(b.source.type, 10), file: S(b.source.file, 120), page: num(b.source.page, 1, 9999, 1) } : null, createdAt: now, updatedAt: now };
      await C(coll).insertOne(a); audit(q, 'create', coll, a._id, `رفع ${label}: ${name}`); r.json({ item: pubAsset(a) });
    });
    R('put', path + '/:id', 'manage', async (q, r) => {
      const a = await C(coll).findOne({ _id: q.params.id }); if (!a) return bad(r, 'العنصر غير موجود', 404);
      const set = { updatedAt: new Date() }, b = q.body || {};
      if (b.name !== undefined) { set.name = S(b.name, 100); if (!set.name) return bad(r, 'اكتب اسمًا') }
      if (b.cat !== undefined) { const cat = b.cat ? String(b.cat) : ''; if (cat && !await C('dcat').findOne({ _id: cat, scope })) return bad(r, 'التصنيف غير موجود'); if (scope === 'model' && !cat) return bad(r, 'اختر تصنيف النموذج'); set.cat = cat }
      if (scope === 'model' && b.kind !== undefined) {
        if (!KINDS.includes(b.kind)) return bad(r, 'نوع النموذج غير صالح');
        if (b.kind !== a.kind && await C('ddes').countDocuments({ bg: a._id })) return bad(r, 'لا يمكن تغيير نوع نموذج عليه تصاميم. انسخه كنموذج جديد بالنوع المطلوب.', 409);
        set.kind = b.kind
      }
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
      const arch = await snapsUsing(scope === 'model' ? 'refs.bg' : 'refs.lib', a._id);
      if (arch.length) return bad(r, `لا يمكن الحذف: تعتمد عليه شهادات مؤرشفة (${arch.length} نسخة تصميم). يمكنك أرشفته بدل الحذف.`, 409, { code: 'IN_ARCHIVE' });
      await C(coll).deleteOne({ _id: a._id }); await delBlob(a.blob); audit(q, 'delete', coll, a._id, `حذف ${label}: ${a.name}`); r.json({ ok: true });
    });
  }
  assetRoutes('/d/backgrounds', 'dbg', 'refs.bg', 'نموذج شهادة', 'model');
  assetRoutes('/d/library', 'dlib', 'refs.lib', 'مورد', 'lib');
  /* أرشفة (لا حذف) نماذج قسم معيّن وتصاميمها: تختفي من القسم وتبقى محفوظة وقابلة للاسترجاع، وتبقى الشهادات الصادرة سليمة */
  R('post', '/d/backgrounds/archive', 'manage', async (q, r) => {
    const b = q.body || {}; if (b.confirm !== true) return bad(r, 'يلزم تأكيد العملية');
    const f = { archived: { $ne: true } };
    if (Array.isArray(b.ids) && b.ids.length) f._id = { $in: b.ids.map(String).slice(0, 500) }; else if (KINDS.includes(b.kind)) f.kind = b.kind; else return bad(r, 'حدّد النوع أو النماذج المطلوب أرشفتها');
    const bgs = await C('dbg').find(f).toArray(), ids = bgs.map(x => x._id), now = new Date();
    if (ids.length) { await C('dbg').updateMany({ _id: { $in: ids } }, { $set: { archived: true, archivedAt: now } }); await C('ddes').updateMany({ bg: { $in: ids } }, { $set: { archived: true, archivedAt: now } }) }
    const dn = ids.length ? await C('ddes').countDocuments({ bg: { $in: ids } }) : 0;
    audit(q, 'archive', 'dbg', '', `أرشفة ${ids.length} نموذج و${dn} تصميم` + (b.kind ? ' (' + KIND_AR[b.kind] + ')' : '')); r.json({ models: ids.length, designs: dn });
  });
  R('post', '/d/backgrounds/:id/restore', 'manage', async (q, r) => {
    const a = await C('dbg').findOne({ _id: q.params.id }); if (!a) return bad(r, 'النموذج غير موجود', 404);
    await C('dbg').updateOne({ _id: a._id }, { $set: { archived: false }, $unset: { archivedAt: '' } }); await C('ddes').updateMany({ bg: a._id }, { $set: { archived: false }, $unset: { archivedAt: '' } });
    audit(q, 'restore', 'dbg', a._id, 'استرجاع نموذج: ' + a.name); r.json({ ok: true });
  });

  /* ---------- مكتبة الخطوط المركزية ---------- */
  const fontLangs = f => f.ar && f.latin ? 'multi' : f.ar ? 'arabic' : f.latin ? 'french' : '';
  const pubFont = (f, use) => ({ id: f._id, family: f.family, displayName: f.displayName || f.family, weight: f.weight, style: f.style, ext: f.ext, blob: f.blob, size: f.size, category: f.category || '', ar: !!f.ar, latin: !!f.latin, hash: (f.hash || '').slice(0, 12), createdAt: f.createdAt, ...(use ? { designs: use.designs || 0, issued: use.issued || 0 } : {}) });
  R('get', '/d/fonts', 'view', async (q, r) => {
    let items = await C('dfont').find({}).sort({ family: 1, weight: 1 }).toArray();
    const qs = S(q.query.q, 60).toLowerCase(), cat = S(q.query.category, 20);
    if (qs) items = items.filter(f => (f.family + ' ' + (f.displayName || '')).toLowerCase().includes(qs));
    if (cat) items = items.filter(f => f.category === cat);
    const ds = await C('ddes').find({}).toArray(), sn = await C('dsnap').find({}).toArray(), use = {};
    for (const d of ds) for (const fam of (d.refs && d.refs.fonts) || []) (use[fam] = use[fam] || { designs: 0, issued: 0 }).designs++;
    for (const x of sn) for (const fid of (x.refs && x.refs.fontIds) || []) { const f = items.find(i => i._id === fid); if (f) (use[f.family] = use[f.family] || { designs: 0, issued: 0 }).issued++ }
    r.json({ items: items.map(f => pubFont(f, use[f.family])), categories: FONT_CATS });
  });
  R('post', '/d/fonts', 'manage', async (q, r) => {
    const b = q.body || {}, up = readUpload(b, 'font'), info = up.info;
    const family = S(b.family, 60) || info.family; if (!family || /["';{}\\]/.test(family)) return bad(r, 'اسم الخط غير صالح (بلا علامات اقتباس أو أقواس)');
    const weight = b.weight === undefined || b.weight === '' ? info.weight : oneOf(Number(b.weight), [100, 200, 300, 400, 500, 600, 700, 800, 900], info.weight), style = b.style ? oneOf(b.style, ['normal', 'italic'], info.style) : info.style;
    const hash = crypto.createHash('sha256').update(up.buf).digest('hex');
    const same = await C('dfont').findOne({ hash }); if (same) return bad(r, `هذا الخط مرفوع مسبقًا بالمحتوى نفسه (${same.displayName || same.family} ${same.weight}). لا حاجة لرفعه مرة ثانية.`, 409, { code: 'DUP_FONT', existing: pubFont(same) });
    if (await C('dfont').findOne({ family, weight, style })) return bad(r, 'يوجد خط بنفس العائلة والوزن والنمط. غيّر اسم العائلة أو الوزن.', 409, { code: 'DUP_FAMILY' });
    const category = FONT_CATS.includes(b.category) ? b.category : fontLangs(info);
    const blob = await putBlob(up.buf, up.mime), f = { _id: rid(), family, displayName: S(b.displayName, 80) || family, weight, style, ext: up.ext, blob, size: up.buf.length, hash, category, ar: info.ar, latin: info.latin, createdAt: new Date() };
    await C('dfont').insertOne(f); audit(q, 'create', 'dfont', f._id, `رفع خط: ${family} ${weight}`); r.json({ item: pubFont(f), detected: { family: info.family, weight: info.weight, style: info.style, ar: info.ar, latin: info.latin } });
  });
  R('put', '/d/fonts/:id', 'manage', async (q, r) => {
    const f = await C('dfont').findOne({ _id: q.params.id }); if (!f) return bad(r, 'الخط غير موجود', 404);
    const b = q.body || {}, set = {};
    if (b.displayName !== undefined) { set.displayName = S(b.displayName, 80); if (!set.displayName) return bad(r, 'اكتب اسم العرض') }
    if (b.category !== undefined) { if (b.category && !FONT_CATS.includes(b.category)) return bad(r, 'تصنيف الخط غير صالح'); set.category = b.category || '' }
    await C('dfont').updateOne({ _id: f._id }, { $set: set }); audit(q, 'update', 'dfont', f._id, 'تعديل خط: ' + f.family); r.json({ item: pubFont({ ...f, ...set }) });
  });
  R('delete', '/d/fonts/:id', 'manage', async (q, r) => {
    const f = await C('dfont').findOne({ _id: q.params.id }); if (!f) return bad(r, 'الخط غير موجود', 404);
    const used = await designsUsing('refs.fonts', f.family), arch = await snapsUsing('refs.fontIds', f._id);
    if (used.length) return bad(r, `لا يمكن حذف الخط: مستعمل في ${used.length} تصميم (${used.slice(0, 5).map(x => x.name).join('، ')}).`, 409, { code: 'FONT_IN_DESIGNS', used });
    if (arch.length) return bad(r, `لا يمكن حذف الخط: تعتمد عليه شهادات مؤرشفة (${arch.length} نسخة تصميم). حذفه كان سيفسد عرض الأرشيف.`, 409, { code: 'FONT_IN_ARCHIVE' });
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
      if (it.role === 'footer') o.role = 'footer';        // النص السفلي الاختياري (يُفعَّل/يُعطَّل من المحرر)
      if (it.hideEmpty === true) o.hideEmpty = true;      // يُخفى المربع كله إن كان أحد متغيراته فارغًا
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
  const pubDesign = (d, full) => ({ id: d._id, name: d.name, cat: d.cat || '', kind: d.kind || '', archived: !!d.archived, bg: d.bg, rev: d.rev || 1, createdAt: d.createdAt, updatedAt: d.updatedAt, thumb: d.thumb || '', itemCount: (d.doc && d.doc.items || []).length, ...(full ? { doc: d.doc } : {}) });

  R('get', '/d/designs', 'view', async (q, r) => {
    const f = {}; if (q.query.cat) f.cat = String(q.query.cat); if (q.query.bg) f.bg = String(q.query.bg);
    if (q.query.kind) f.kind = q.query.kind === 'none' ? '' : String(q.query.kind); const ar = q.query.archived; if (ar === '1') f.archived = true; else if (ar !== 'all') f.archived = { $ne: true };
    let items = await C('ddes').find(f).sort({ updatedAt: -1 }).toArray();
    const qs = S(q.query.q, 60).toLowerCase(); if (qs) items = items.filter(d => d.name.toLowerCase().includes(qs));
    r.json({ items: items.map(d => pubDesign(d)) });
  });
  R('get', '/d/designs/:id', 'view', async (q, r) => { const d = await C('ddes').findOne({ _id: q.params.id }); if (!d) return bad(r, 'القالب غير موجود', 404); r.json({ item: pubDesign(d, true) }) });
  R('post', '/d/designs', 'manage', async (q, r) => {
    const b = q.body || {}, name = S(b.name, 100); if (!name) return bad(r, 'اكتب اسم القالب');
    const bg = await C('dbg').findOne({ _id: String(b.bg || '') }); if (!bg) return bad(r, 'اختر نموذج الشهادة (الخلفية)');
    const cat = b.cat ? String(b.cat) : bg.cat; if (cat && !await C('dcat').findOne({ _id: cat, scope: 'model' })) return bad(r, 'التصنيف غير موجود');
    if (bg.archived) return bad(r, 'هذا النموذج مؤرشف. استرجعه أولًا أو اختر نموذجًا آخر.');
    const kind = KINDS.includes(b.kind) ? b.kind : (KINDS.includes(bg.kind) ? bg.kind : ''); if (!kind) return bad(r, 'حدّد نوع التصميم: شهادة مشاركة أو شهادة اتحادية');
    if (bg.kind && kind !== bg.kind) return bad(r, 'نوع التصميم يجب أن يطابق نوع النموذج (' + KIND_AR[bg.kind] + ')');
    const doc = cleanDoc(b.doc, bg), now = new Date(), d = { _id: rid(), name, cat, kind, archived: false, bg: bg._id, doc, refs: refsOf(doc, bg._id), rev: 1, thumb: thumbOk(b.thumb), createdAt: now, updatedAt: now };
    await C('ddes').insertOne(d); audit(q, 'create', 'ddes', d._id, 'إنشاء قالب تصميم: ' + name); r.json({ item: pubDesign(d, true) });
  });
  R('put', '/d/designs/:id', 'manage', async (q, r) => {
    const d = await C('ddes').findOne({ _id: q.params.id }); if (!d) return bad(r, 'القالب غير موجود', 404);
    const b = q.body || {}; if (b.rev !== undefined && Number(b.rev) !== (d.rev || 1)) return bad(r, 'عُدِّل هذا القالب من نافذة أخرى بعد فتحك له. أعد فتحه لتفادي فقدان التعديلات.', 409, { code: 'STALE' });
    const set = { updatedAt: new Date(), rev: (d.rev || 1) + 1 };
    if (b.name !== undefined) { set.name = S(b.name, 100); if (!set.name) return bad(r, 'اكتب اسم القالب') }
    if (b.kind !== undefined && b.kind !== d.kind) {
      if (!KINDS.includes(b.kind)) return bad(r, 'نوع التصميم غير صالح');
      const bg0 = await C('dbg').findOne({ _id: d.bg }); if (bg0 && bg0.kind && bg0.kind !== b.kind) return bad(r, 'نوع التصميم يجب أن يطابق نوع النموذج (' + KIND_AR[bg0.kind] + ')');
      if (await C('promotions').countDocuments({ ['designs.' + d.kind]: d._id })) return bad(r, 'لا يمكن تغيير نوع تصميم معتمد في دفعات. ألغِ اعتماده أولًا.', 409);
      set.kind = b.kind
    }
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
    const ap = await C('promotions').find({ $or: [{ 'designs.participation': d._id }, { 'designs.federal': d._id }] }).toArray();
    if (ap.length) return bad(r, `لا يمكن حذف تصميم معتمد في ${ap.length} دفعة (${ap.slice(0, 3).map(x => x.name).join('، ')}). غيّر التصميم المعتمد فيها أولًا. (الشهادات الصادرة محفوظة بنسخها الثابتة ولا تتأثر بالحذف.)`, 409, { code: 'DESIGN_APPROVED' });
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

  /* ======================================================================
     النسخ الثابتة (snapshots) · اعتماد التصميم داخل الدفعة · إصدار الشهادات الفعلية
     الشهادة الصادرة تحتفظ بنسخة ثابتة: وثيقة التصميم + النموذج + الصور + الخطوط (مثبَّتة بملفاتها) + القيم المطبوعة + بيانات الشخص والدفعة وقت الإصدار.
     لا يتأثر الأرشيف بتعديل التصميم أو استبدال النموذج أو تعديل بيانات الشخص أو محاولة حذف خط/صورة.
  ====================================================================== */
  const isDup = e => e && e.code === 11000;
  async function ensureSnap(d) {
    const bg = await C('dbg').findOne({ _id: d.bg }); if (!bg) throw err('النموذج الفارغ المرتبط بالتصميم غير موجود', 409);
    const libIds = (d.refs && d.refs.lib) || [], libs = libIds.length ? await C('dlib').find({ _id: { $in: libIds } }).toArray() : [];
    if (libs.length !== libIds.length) throw err('بعض الصور المستعملة في التصميم محذوفة من المكتبة. عدّل التصميم أولًا.', 409);
    const fam = [...new Set((d.refs && d.refs.fonts) || [])], fonts = fam.length ? await C('dfont').find({ family: { $in: fam } }).toArray() : [];
    const blobs = [bg.blob, ...libs.map(x => x.blob), ...fonts.map(f => f.blob)];
    const id = 's' + crypto.createHash('sha1').update([d._id, d.rev || 1, ...blobs].join('|')).digest('hex').slice(0, 24);
    const have = await C('dsnap').findOne({ _id: id }); if (have) return have;
    const snap = {
      _id: id, designId: d._id, rev: d.rev || 1, name: d.name, kind: d.kind, doc: d.doc, vars: (d.refs && d.refs.vars) || [],
      bg: { id: bg._id, name: bg.name, blob: bg.blob, mime: bg.mime, w: bg.w, h: bg.h },
      lib: libs.map(a => ({ id: a._id, name: a.name, blob: a.blob, mime: a.mime, w: a.w, h: a.h })),
      fonts: fonts.map(f => ({ id: f._id, family: f.family, displayName: f.displayName || f.family, weight: f.weight, style: f.style, ext: f.ext, blob: f.blob })),
      externalFonts: fam.filter(x => !fonts.some(f => f.family === x)),
      refs: { bg: bg._id, lib: libIds, fontIds: fonts.map(f => f._id) }, blobs, createdAt: new Date()
    };
    try { await C('dsnap').insertOne(snap) } catch (e) { if (!isDup(e)) throw e }
    return await C('dsnap').findOne({ _id: id });
  }
  const pubSnap = x => ({ id: x._id, designId: x.designId, name: x.name, kind: x.kind, rev: x.rev, doc: x.doc, bg: x.bg, lib: x.lib, fonts: x.fonts, externalFonts: x.externalFonts || [] });
  R('get', '/d/snaps/:id', 'view', async (q, r) => { const x = await C('dsnap').findOne({ _id: String(q.params.id) }); if (!x) return bad(r, 'النسخة الأرشيفية غير موجودة', 404); r.json({ snap: pubSnap(x) }) });

  /* اعتماد تصميم لدفعة (واحد لكل نوع). يُمنع في الدفعة المقفلة ويجب أن يطابق نوع التصميم نوع الشهادة */
  R('put', '/promotions/:id/designs', 'manage', async (q, r) => {
    const promo = await C('promotions').findOne({ _id: q.params.id }); if (!promo) return bad(r, 'الدفعة غير موجودة', 404);
    X.assertOpen(promo);
    const b = q.body || {}; if (!KINDS.includes(b.kind)) return bad(r, 'حدّد نوع الشهادة');
    if (!b.designId) { await C('promotions').updateOne({ _id: promo._id }, { $unset: { ['designs.' + b.kind]: '' } }); audit(q, 'design-unset', 'promotion', promo._id, `إلغاء اعتماد تصميم ${KIND_AR[b.kind]} من الدفعة ${promo.name}`); return r.json({ designs: { ...(promo.designs || {}), [b.kind]: undefined } }) }
    const d = await C('ddes').findOne({ _id: String(b.designId) }); if (!d) return bad(r, 'التصميم غير موجود', 404);
    if (d.kind !== b.kind) return bad(r, `نوع التصميم (${KIND_AR[d.kind] || 'غير محدد'}) لا يطابق نوع الشهادة المطلوبة (${KIND_AR[b.kind]}).`, 409, { code: 'KIND_MISMATCH' });
    if (d.archived) return bad(r, 'هذا التصميم مؤرشف ولا يمكن اعتماده', 409);
    await C('promotions').updateOne({ _id: promo._id }, { $set: { ['designs.' + b.kind]: d._id } });
    audit(q, 'design-set', 'promotion', promo._id, `اعتماد تصميم «${d.name}» (${KIND_AR[b.kind]}) للدفعة ${promo.name}`);
    r.json({ designs: { ...(promo.designs || {}), [b.kind]: d._id } });
  });
  /* معلومات التصميم المعتمد + الخطوط الخارجية غير المحفوظة في المكتبة (تحذير قبل الإصدار) */
  R('get', '/promotions/:id/design-info', 'view', async (q, r) => {
    const promo = await C('promotions').findOne({ _id: q.params.id }); if (!promo) return bad(r, 'الدفعة غير موجودة', 404);
    const kind = q.query.kind; if (!KINDS.includes(kind)) return bad(r, 'حدّد نوع الشهادة');
    const did = promo.designs && promo.designs[kind]; if (!did) return r.json({ design: null });
    const d = await C('ddes').findOne({ _id: did }); if (!d) return r.json({ design: null, missing: true });
    const fam = [...new Set((d.refs && d.refs.fonts) || [])], have = fam.length ? await C('dfont').find({ family: { $in: fam } }).toArray() : [];
    r.json({ design: pubDesign(d, true), externalFonts: fam.filter(x => !have.some(f => f.family === x)) });
  });

  const KEY_OK = /^[\p{L}\p{N}_]{1,40}$/u;
  const cleanValues = v => { const o = {}; if (!v || typeof v !== 'object') return o; for (const k of Object.keys(v).slice(0, 80)) if (KEY_OK.test(k)) o[k] = String(v[k] == null ? '' : v[k]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, 400); return o };
  const personSnap = p => { const o = {}; for (const k of ['ar', 'en', 'dob', 'pob', 'dobEn', 'pobEn', 'notes']) if (p[k] !== undefined) o[k] = p[k]; if (p.extra) o.extra = p.extra; return o };
  const promoSnap = p => ({ name: p.name, type: p.type || '', level: p.level || '', session: (p.session === null || p.session === undefined || p.session === '') ? '' : String(p.session), start: p.start || '', end: p.end || '', place: p.place || '' });

  R('post', '/promotions/:id/issue-designed', 'issue', async (q, r) => {
    const promo = await C('promotions').findOne({ _id: q.params.id }); if (!promo) return bad(r, 'الدفعة غير موجودة', 404);
    X.assertOpen(promo);
    const b = q.body || {}, kind = b.kind; if (!KINDS.includes(kind)) return bad(r, 'حدّد نوع الشهادة');
    const did = promo.designs && promo.designs[kind]; if (!did) return bad(r, `لم يُعتمد تصميم ${KIND_AR[kind]} لهذه الدفعة. اعتمد تصميمًا أولًا.`, 409, { code: 'NO_DESIGN' });
    const d = await C('ddes').findOne({ _id: did }); if (!d) return bad(r, 'التصميم المعتمد لم يعد موجودًا. اعتمد تصميمًا آخر.', 409, { code: 'NO_DESIGN' });
    if (d.kind !== kind) return bad(r, 'نوع التصميم المعتمد لا يطابق نوع الشهادة', 409, { code: 'KIND_MISMATCH' });
    const rows = Array.isArray(b.rows) ? b.rows.slice(0, 1000) : []; if (!rows.length) return bad(r, 'حدّد مشاركًا واحدًا على الأقل');
    const ids = rows.map(x => String(x && x.personId)); if (new Set(ids).size !== ids.length) return bad(r, 'مشارك مكرر في الطلب');
    const inP = new Set((await C('participations').find({ promotionId: promo._id, personId: { $in: ids } }).toArray()).map(x => x.personId)), notIn = ids.filter(i => !inP.has(i));
    if (notIn.length) return bad(r, 'بعض الأشخاص ليسوا مشاركين في هذه الدفعة', 400, { code: 'NOT_PARTICIPANT', ids: notIn });
    const pm = new Map((await C('persons').find({ _id: { $in: ids } }).toArray()).map(p => [p._id, p]));
    const ex = await C('certs').find({ kind, promotionId: promo._id, personId: { $in: ids }, status: 'issued' }).toArray();
    if (ex.length) return bad(r, 'توجد شهادات صادرة مسبقًا لبعض الأشخاص في هذه الدفعة', 409, { code: 'PERSON_DUP', duplicates: ex.map(c => ({ certId: c._id, personId: c.personId, name: c.name, number: c.number || '' })) });
    let numbers = null, na = null;
    if (kind === 'federal' || b.numbering) {
      na = X.numArgs({ date: b.numbering && b.numbering.date, start: b.numbering && b.numbering.start, count: rows.length }); if (na.error) return bad(r, kind === 'federal' ? na.error + ' (الترقيم مطلوب للشهادة الاتحادية)' : na.error);
      const ck = await X.numCheck(kind, na.date, na.start, na.count); if (ck.conflicts.length) return bad(r, 'أرقام مستعملة مسبقًا: ' + ck.conflicts.slice(0, 5).map(c => c.number).join('، '), 409, { code: 'NUM_CONFLICT', conflicts: ck.conflicts });
      numbers = ck.numbers;
      for (let i = 0; i < rows.length; i++) if (String(rows[i].number || '') !== numbers[i]) return bad(r, 'رقم الشهادة المطبوع لا يطابق الترقيم المحسوب. أعد المعاينة.', 409, { code: 'NUM_MISMATCH' });
    }
    const snap = await ensureSnap(d), batch = rid(), now = new Date(), today = now.toISOString().slice(0, 10), docs = [];
    rows.forEach((row, i) => {
      const p = pm.get(ids[i]), values = cleanValues(row.values);
      docs.push({ _id: rid(), kind, engine: 'design', personId: p._id, promotionId: promo._id, promotionName: promo.name, templateId: '', designId: d._id, designName: d.name, snapId: snap._id, number: numbers ? numbers[i] : '', seq: na ? na.start + i : null, issueDate: na ? na.date : (X.isIso(S(b.issueDate, 10)) ? b.issueDate : today), name: p.ar || p.en || '', nameKey: X.ak((p.ar || '') + ' ' + (p.en || '')), data: {}, values, person: personSnap(p), promo: promoSnap(promo), version: 1, status: 'issued', current: true, issuedAt: now, issuedBy: q.user && q.user.u, batch, hasPdf: false, history: [{ at: now, by: q.user && q.user.u, action: 'issue' }] });
    });
    if (numbers) {
      try { await C('numbers').insertMany(docs.map(x => ({ _id: kind + ':' + x.number, certId: x._id, personId: x.personId, name: x.name, batch, at: now })), { ordered: true }) }
      catch (e) { await C('numbers').deleteMany({ batch }); if (isDup(e)) return bad(r, 'تعارض في أرقام الشهادات، أعد المعاينة', 409, { code: 'NUM_CONFLICT' }); throw e }
    }
    try { await C('certs').insertMany(docs) } catch (e) { if (numbers) await C('numbers').deleteMany({ batch }); throw e }
    if (numbers && kind === 'federal') { const last = docs[docs.length - 1]; await C('settings').updateOne({ _id: 'numbering' }, { $set: { v: { date: na.date, seq: last.seq, number: last.number, at: now } } }, { upsert: true }) }
    audit(q, 'issue', 'cert', batch, `إصدار ${docs.length} ${KIND_AR[kind]} من الدفعة ${promo.name} بالتصميم «${d.name}»` + (numbers ? ` (${numbers[0]} → ${numbers[numbers.length - 1]})` : ''));
    r.json({ items: docs.map(x => X.pubCert(x)), snapId: snap._id, externalFonts: snap.externalFonts || [] });
  });

  /* تصحيح بيانات شهادة صادرة = إصدار نسخة جديدة مع حفظ القديمة وسجل التعديل */
  R('post', '/certs/:id/reissue-designed', 'issue', async (q, r) => {
    const old = await C('certs').findOne({ _id: q.params.id }); if (!old) return bad(r, 'الشهادة غير موجودة', 404);
    if (old.engine !== 'design') return bad(r, 'هذه شهادة بالنظام القديم', 409);
    await X.openPromoOf(old);
    if (old.status !== 'issued' || !old.current) return bad(r, 'يمكن إعادة إصدار النسخة السارية فقط', 409);
    const b = q.body || {}, values = cleanValues(b.values); if (!Object.keys(values).length) return bad(r, 'لم تصل القيم المطبوعة');
    const p = await C('persons').findOne({ _id: old.personId }), promo = await C('promotions').findOne({ _id: old.promotionId });
    const did = promo && promo.designs && promo.designs[old.kind], d = did ? await C('ddes').findOne({ _id: did }) : null;
    const snap = d && d.kind === old.kind ? await ensureSnap(d) : await C('dsnap').findOne({ _id: old.snapId });
    const now = new Date(), nd = { ...old, _id: rid(), values, person: p ? personSnap(p) : old.person, promo: promo ? promoSnap(promo) : old.promo, snapId: snap._id, designId: snap.designId, designName: snap.name, name: (p && (p.ar || p.en)) || old.name, version: (old.version || 1) + 1, status: 'issued', current: true, issuedAt: now, issuedBy: q.user && q.user.u, hasPdf: false, prevId: old._id, history: [...(old.history || []), { at: now, by: q.user && q.user.u, action: 'reissue', note: S(b.note, 200) }] };
    await C('certs').insertOne(nd); await C('certs').updateOne({ _id: old._id }, { $set: { status: 'superseded', current: false, supersededBy: nd._id } });
    if (old.number) await C('numbers').updateOne({ _id: old.kind + ':' + old.number }, { $set: { certId: nd._id, name: nd.name } });
    audit(q, 'reissue', 'cert', nd._id, `إعادة إصدار شهادة ${old.number || ''} — ${nd.name} (نسخة ${nd.version})`, { prev: old._id, before: old.values, after: values });
    r.json({ cert: X.pubCert(nd) });
  });

  async function init() {
    const ix = async (n, k, o) => { try { await C(n).createIndex(k, o) } catch (e) { console.error('tc index', n, e.message) } };
    await ix('dblob', { blob: 1 }); await ix('ddes', { bg: 1 }); await ix('ddes', { 'refs.lib': 1 }); await ix('ddes', { 'refs.vars': 1 }); await ix('dvar', { key: 1 }, { unique: true });
    await ix('dexp', { at: -1 }); await ix('dbg', { cat: 1 }); await ix('dlib', { cat: 1 });
    await ix('dsnap', { blobs: 1 }); await ix('dsnap', { 'refs.fontIds': 1 }); await ix('dsnap', { 'refs.lib': 1 }); await ix('dsnap', { 'refs.bg': 1 }); await ix('dfont', { hash: 1 });
    await ensureCats(); await ensureVars();
    /* ترحيلات آمنة (لا تحذف شيئًا): نوع النماذج من تصنيفها، ونوع التصاميم من نموذجها، وبصمة الخطوط القديمة */
    const cats = await C('dcat').find({ scope: 'model' }).toArray();
    for (const c of cats) { const k = kindFromCat(c.name); if (k) await C('dbg').updateMany({ cat: c._id, kind: { $exists: false } }, { $set: { kind: k } }) }
    await C('dbg').updateMany({ kind: { $exists: false } }, { $set: { kind: '' } });
    for (const d of await C('ddes').find({ kind: { $exists: false } }).toArray()) { const bg = await C('dbg').findOne({ _id: d.bg }); await C('ddes').updateOne({ _id: d._id }, { $set: { kind: (bg && bg.kind) || '' } }) }
    for (const f of await C('dfont').find({ hash: { $exists: false } }).toArray()) {
      try { const bl = await getBlob(f.blob); if (!bl) continue; const upd = { hash: crypto.createHash('sha256').update(bl.buf).digest('hex') }; try { const i = parseFont(bl.buf); upd.ar = i.ar; upd.latin = i.latin; upd.category = fontLangs(i) } catch (e) { } await C('dfont').updateOne({ _id: f._id }, { $set: upd }) } catch (e) { console.error('font backfill', e.message) }
    }
  }
  return { init };
};
