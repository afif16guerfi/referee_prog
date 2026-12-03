/* ============================================================================
 وحدة اللجنة الفنية (Commission Technique) — الجزء الخاص بالخادم
 - مستقلة تمامًا: مجموعات MongoDB بالبادئة tc_ (لا تلمس مجموعة kv ولا بيانات المواسم).
 - كل المسارات تحت /api/tc وتمر على auth (JWT) ثم على التحقق من الصلاحية perm() في الخادم.
 - الكيانات: tc_persons (الأشخاص) · tc_promotions (الدفعات) · tc_trainings (أنواع التكوين)
   tc_templates (إعدادات القوالب) · tc_officials (المسؤولون) · tc_assets (الأختام والتوقيعات)
   tc_certs (شهادات المشاركة والاتحادية) · tc_numbers (سجل أرقام الشهادات: _id فريد = منع التكرار)
   tc_files (نسخ PDF المعتمدة) · tc_settings · tc_audit (سجل العمليات)
============================================================================ */
const crypto = require('crypto');

const POSITIONS = ['president', 'dtw', 'dtr'];                 // رئيس الرابطة · المدير التقني الولائي · المدير التقني الجهوي
const KINDS = ['participation', 'federal'];
const PART_TEMPLATES = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8', 'p9'];
const FED_TEMPLATES = ['faf2'];

/* ----- الصلاحيات -----
 المشروع فيه حساب مدير واحد (JWT) ولا توجد أدوار. نُبقي نقطة تحقق مركزية على الخادم لكل عملية حساسة،
 فإذا أُضيفت أدوار لاحقًا يكفي تعديل هذه الدالة فقط. المتغير TC_READONLY_USERS (اختياري) = مستخدمون للقراءة فقط. */
const READONLY = new Set((process.env.TC_READONLY_USERS || '').split(',').map(s => s.trim()).filter(Boolean));
const WRITE_ACTIONS = new Set(['manage', 'issue', 'templates', 'officials', 'numbering']);
const canTech = (user, action) => !(READONLY.has(user && user.u) && WRITE_ACTIONS.has(action));

/* ----- أدوات مساعدة ----- */
const rid = () => crypto.randomBytes(9).toString('hex');
const S = (v, n = 200) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const SL = (v, n = 2000) => String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const dup = e => e && e.code === 11000;
const esc = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* تطبيع الأسماء العربية لاكتشاف التكرار (حركات، تطويل، همزات، ياء/ألف مقصورة، تاء مربوطة) */
const ak = s => String(s || '').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
const isIso = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + 'T00:00:00Z')) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
/* تاريخ: ISO إن أمكن (يقبل DD/MM/YYYY وDD-MM-YYYY وDD.MM.YYYY) وإلا النص كما أُدخل */
function normDate(v) {
  const s = S(v, 40); if (!s) return '';
  if (isIso(s)) return s;
  const m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
  if (m) { const iso = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; if (isIso(iso)) return iso; }
  return s;
}
const normLevel = v => { const s = S(v, 40); const m = s.match(/^(?:faf)?\s*[-_]?\s*(\d)$/i); return m ? 'FAF ' + m[1] : s.replace(/^faf\s*(\d)$/i, 'FAF $1'); };
/* رقم التجمع: اختياري وبأي صيغة (1 · الأول · «التجمع الثاني»…). تُحفظ القيمة كما أدخلها المستخدم؛ الأرقام القديمة تبقى صالحة */
const normSession = v => { if (v === null || v === undefined) return null; const s = S(String(v).replace(/[\u0000-\u001f]/g, ' '), 60); return s ? s : null; };
const ddmmyyyy = iso => iso.slice(8, 10) + iso.slice(5, 7) + iso.slice(0, 4);
const fmtNo = (iso, seq) => ddmmyyyy(iso) + '/' + String(seq).padStart(3, '0');
/* إزالة المفاتيح الخطرة (تبدأ بـ $ أو تحوي نقطة) من كائنات تُخزَّن كما هي، مع تحديد العمق والحجم */
function clean(o, d = 0) {
  if (d > 6) return null;
  if (Array.isArray(o)) return o.slice(0, 100).map(x => clean(x, d + 1));
  if (o && typeof o === 'object') { const r = {}; for (const k of Object.keys(o).slice(0, 80)) { if (k[0] === '$' || k.includes('.')) continue; r[k] = clean(o[k], d + 1) } return r }
  if (typeof o === 'string') return o.slice(0, 600);
  if (typeof o === 'number' || typeof o === 'boolean' || o === null) return o;
  return null;
}
const cleanRender = o => { const c = clean(o); const j = JSON.stringify(c || {}); if (j.length > 40000) throw Object.assign(new Error('بيانات الشهادة كبيرة جدًا'), { status: 400 }); return c || {} };

/* ----- الإعدادات الافتراضية (مأخوذة من نموذج الشهادة المرفق، وكلها قابلة للتعديل) ----- */
const DEF_SETTINGS = {
  header: { l1: 'الإتحاد الجزائري لكرة القدم', l2: 'الرابطة الجهوية لكرة القدم ورقلة', l3: 'الرابطة الولائية لكرة القدم الوادي' },
  title: 'شهادة مشاركة', titleFr: '',
  statement: 'يشهد رئيس الرابطة الولائية لكرة القدم بالوادي',
  footerPrefix: 'L.W.F Eloued', stageLabel: 'Stage Entraineur',
  sepAr: ' - ', sepEn: ', ',
  logoLeft: '', logoRight: '',            // فارغ = الشعارات الافتراضية في /tc-assets
  defaultTemplate: 'p9', storePdf: true, quality: 'high'
};
function cleanSettings(b) {
  const s = {}, h = (b && b.header) || {};
  s.header = { l1: S(h.l1, 120), l2: S(h.l2, 120), l3: S(h.l3, 120) };
  s.title = S(b.title, 60) || DEF_SETTINGS.title; s.titleFr = S(b.titleFr, 80);
  s.statement = S(b.statement, 160);
  s.footerPrefix = S(b.footerPrefix, 80); s.stageLabel = S(b.stageLabel, 80);
  s.sepAr = SL(b.sepAr, 12) || ' '; s.sepEn = SL(b.sepEn, 12) || ' ';
  for (const k of ['logoLeft', 'logoRight']) { const v = b[k]; s[k] = (typeof v === 'string' && /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 900000) ? v : '' }
  s.defaultTemplate = PART_TEMPLATES.includes(b.defaultTemplate) ? b.defaultTemplate : DEF_SETTINGS.defaultTemplate;
  s.storePdf = b.storePdf !== false; s.quality = ['normal', 'high'].includes(b.quality) ? b.quality : 'high';
  return s;
}

module.exports = function mountTechnical(app, { auth, W }) {
  let db = null;
  const C = n => db.collection('tc_' + n);
  const perm = action => (q, r, n) => canTech(q.user, action) ? n() : r.status(403).json({ error: 'ليست لديك صلاحية تنفيذ هذه العملية' });
  const R = (method, path, action, fn) => app[method]('/api/tc' + path, auth, perm(action), W(async (q, r) => { try { await fn(q, r) } catch (e) { if (e && e.status && !r.headersSent) return r.status(e.status).json({ error: e.message }); throw e } }));
  const bad = (r, msg, status = 400, extra) => r.status(status).json({ error: msg, ...(extra || {}) });
  const audit = (q, action, entity, entityId, summary, details) => C('audit').insertOne({ _id: rid(), at: new Date(), user: q.user && q.user.u, action, entity, entityId: entityId || '', summary: S(summary, 300), details: details ? clean(details) : null }).catch(() => {});

  /* ----- المشاركات (علاقة كثير-إلى-كثير) وقفل الدفعات -----
   tc_participations: وثيقة لكل (دفعة، شخص) مع فهرس فريد ⇒ لا تكرار داخل الدفعة، ويمكن للشخص نفسه دخول دفعات مختلفة.
   promotions.personIds نسخة مرآة تُعاد بناؤها من المشاركات بعد كل تغيير (للتوافق مع الواجهات والتقارير الحالية). */
  const assertOpen = p => { if (p && p.locked) throw Object.assign(new Error('الدفعة «' + p.name + '» مقفلة: لا يمكن التعديل أو الإضافة أو الحذف أو الإصدار. افتح القفل أولًا.'), { status: 423 }) };
  const openPromoOf = async c => { if (c && c.promotionId) assertOpen(await C('promotions').findOne({ _id: c.promotionId })) };
  const syncMirror = async promoId => {
    const ids = (await C('participations').find({ promotionId: promoId }).sort({ createdAt: 1, _id: 1 }).toArray()).map(x => x.personId);
    await C('promotions').updateOne({ _id: promoId }, { $set: { personIds: ids } }); return ids;
  };
  async function linkPersons(promo, personIds, user) {
    let added = 0; const base = Date.now();
    for (let i = 0; i < personIds.length; i++) {
      try { await C('participations').insertOne({ _id: rid(), personId: personIds[i], promotionId: promo._id, createdAt: new Date(base + i), addedBy: user && user.u }); added++ }
      catch (e) { if (!dup(e)) throw e }
    }
    await syncMirror(promo._id); return added;
  }
  async function unlinkPersons(promo, ids) {
    const r = await C('participations').deleteMany({ promotionId: promo._id, personId: { $in: ids } });
    await syncMirror(promo._id); return r.deletedCount || 0;
  }

  /* ================= الإعدادات ================= */
  const getSettings = async () => { const d = await C('settings').findOne({ _id: 'main' }); return { ...DEF_SETTINGS, ...(d ? d.v : {}) } };
  R('get', '/settings', 'view', async (q, r) => r.json({ settings: await getSettings() }));
  R('put', '/settings', 'manage', async (q, r) => {
    const v = cleanSettings(q.body || {});
    await C('settings').updateOne({ _id: 'main' }, { $set: { v, at: new Date() } }, { upsert: true });
    audit(q, 'settings', 'settings', 'main', 'تعديل إعدادات اللجنة الفنية');
    r.json({ settings: { ...DEF_SETTINGS, ...v } });
  });

  /* ================= الأشخاص ================= */
  const personKey = p => ak(p.ar || p.en);
  function cleanPerson(b) {
    const p = { ar: S(b.ar, 120), en: S(b.en, 120), dob: normDate(b.dob), pob: S(b.pob, 100), dobEn: S(b.dobEn, 40), pobEn: S(b.pobEn, 100), notes: S(b.notes, 400) };
    const fmt = n => isIso(n) ? n.slice(8) + '/' + n.slice(5, 7) + '/' + n.slice(0, 4) : n;
    p.dobEn = p.dobEn ? fmt(normDate(p.dobEn)) : fmt(p.dob);
    /* حقول إضافية معرَّفة من «إدارة المتغيرات» (رقم التسجيل، رقم البطاقة …). تُحفظ فقط عند إرسالها حتى لا تُمحى عند الاستيراد */
    if (b.extra && typeof b.extra === 'object' && !Array.isArray(b.extra)) {
      p.extra = {};
      for (const k of Object.keys(b.extra).slice(0, 40)) if (/^[\p{L}\p{N}_]{1,40}$/u.test(k)) { const v = S(b.extra[k], 200); if (v) p.extra[k] = v }
    }
    return p;
  }
  const dupOf = async (p, exceptId) => {
    const k = personKey(p); if (!k) return [];
    const list = await C('persons').find({ key: k }).toArray();
    return list.filter(x => x._id !== exceptId && (!x.dob || !p.dob || x.dob === p.dob));
  };
  const pubPerson = p => ({ id: p._id, ar: p.ar, en: p.en, dob: p.dob, pob: p.pob, dobEn: p.dobEn, pobEn: p.pobEn, notes: p.notes, extra: p.extra || {}, createdAt: p.createdAt });

  R('get', '/persons', 'view', async (q, r) => {
    const f = {}, qs = S(q.query.q, 80), lim = Math.min(parseInt(q.query.limit, 10) || 3000, 5000);
    if (qs) { const rx = { $regex: esc(ak(qs)), $options: 'i' }; f.search = rx }
    if (q.query.promotion) { const pr = await C('promotions').findOne({ _id: String(q.query.promotion) }); f._id = { $in: pr ? pr.personIds : [] } }
    const [items, total] = await Promise.all([C('persons').find(f).sort({ key: 1 }).limit(lim).toArray(), C('persons').countDocuments(f)]);
    r.json({ items: items.map(pubPerson), total });
  });
  R('get', '/persons/:id', 'view', async (q, r) => {
    const p = await C('persons').findOne({ _id: q.params.id }); if (!p) return bad(r, 'الشخص غير موجود', 404);
    const parts = await C('participations').find({ personId: p._id }).sort({ createdAt: 1 }).toArray();
    const promos = parts.length ? await C('promotions').find({ _id: { $in: parts.map(x => x.promotionId) } }).toArray() : [], pm = new Map(promos.map(x => [x._id, x]));
    const certs = await C('certs').find({ personId: p._id }).sort({ issuedAt: -1 }).toArray();
    r.json({ person: pubPerson(p), promotions: parts.map(x => pm.get(x.promotionId)).filter(Boolean).map(x => ({ id: x._id, name: x.name, type: x.type, level: x.level, session: x.session, start: x.start, end: x.end, locked: !!x.locked })), certs: certs.map(pubCert) });
  });
  R('post', '/persons', 'manage', async (q, r) => {
    const b = q.body || {}, p = cleanPerson(b);
    if (!p.ar && !p.en) return bad(r, 'الاسم واللقب مطلوب');
    let promo0 = null; if (b.promotionId) { promo0 = await C('promotions').findOne({ _id: String(b.promotionId) }); if (!promo0) return bad(r, 'الدفعة غير موجودة', 404); assertOpen(promo0) }
    if (!b.force) { const d = await dupOf(p); if (d.length) return bad(r, 'يوجد شخص بنفس الاسم' + (p.dob ? ' وتاريخ الميلاد' : '') + ' في قاعدة الأشخاص', 409, { code: 'DUP', existing: d.map(pubPerson) }) }
    const doc = { _id: rid(), ...p, key: personKey(p), search: ak([p.ar, p.en].join(' ')), createdAt: new Date(), updatedAt: new Date() };
    await C('persons').insertOne(doc);
    if (promo0) await linkPersons(promo0, [doc._id], q.user);
    audit(q, 'create', 'person', doc._id, 'إضافة متكون: ' + (p.ar || p.en));
    r.json({ person: pubPerson(doc) });
  });
  R('put', '/persons/:id', 'manage', async (q, r) => {
    const cur = await C('persons').findOne({ _id: q.params.id }); if (!cur) return bad(r, 'الشخص غير موجود', 404);
    const p = cleanPerson(q.body || {}); if (!p.ar && !p.en) return bad(r, 'الاسم واللقب مطلوب');
    if (!(q.body || {}).force) { const d = await dupOf(p, cur._id); if (d.length) return bad(r, 'يوجد شخص آخر بنفس الاسم وتاريخ الميلاد', 409, { code: 'DUP', existing: d.map(pubPerson) }) }
    await C('persons').updateOne({ _id: cur._id }, { $set: { ...p, key: personKey(p), search: ak([p.ar, p.en].join(' ')), updatedAt: new Date() } });
    audit(q, 'update', 'person', cur._id, 'تعديل بيانات متكون: ' + (p.ar || p.en), { before: { ar: cur.ar, en: cur.en, dob: cur.dob, pob: cur.pob } });
    r.json({ person: pubPerson({ ...cur, ...p }) });
  });
  /* حذف نهائي من قاعدة الأشخاص: ممنوع إن كان مرتبطًا بدفعة أو له شهادة (حماية الأرشيف) */
  R('delete', '/persons/:id', 'manage', async (q, r) => {
    const p = await C('persons').findOne({ _id: q.params.id }); if (!p) return bad(r, 'الشخص غير موجود', 404);
    const [nc, np, legacy] = await Promise.all([C('certs').countDocuments({ personId: p._id }), C('participations').countDocuments({ personId: p._id }), C('promotions').countDocuments({ personIds: p._id })]);
    if (nc) return bad(r, 'لا يمكن حذف شخص له شهادات صادرة (' + nc + '). الشهادات سجل أرشيفي ثابت. يمكنك إزالة مشاركته من الدفعة فقط.', 409, { code: 'HAS_CERTS', certs: nc, promotions: np });
    if (np || legacy) return bad(r, 'لا يمكن حذف شخص مشارك في ' + Math.max(np, legacy) + ' دفعة. أزل مشاركاته من الدفعات أولًا.', 409, { code: 'HAS_PROMOTIONS', certs: 0, promotions: Math.max(np, legacy) });
    await C('persons').deleteOne({ _id: p._id });
    audit(q, 'delete', 'person', p._id, 'حذف متكون: ' + (p.ar || p.en));
    r.json({ ok: true });
  });
  /* مطابقة صفوف مستوردة مع الأشخاص الموجودين (لاكتشاف التكرار قبل الاعتماد) */
  R('post', '/persons/match', 'view', async (q, r) => {
    const rows = Array.isArray(q.body && q.body.rows) ? q.body.rows.slice(0, 2000) : [];
    const all = await C('persons').find({}).toArray(), by = new Map();
    for (const x of all) { const a = by.get(x.key) || []; a.push(x); by.set(x.key, a) }
    r.json({ matches: rows.map(row => { const p = cleanPerson(row), k = personKey(p); return (by.get(k) || []).filter(x => !x.dob || !p.dob || x.dob === p.dob).map(pubPerson) }) });
  });
  /* استيراد جماعي آمن: لكل صف action = create | link | skip.
     1) preview: تقرير كامل بلا أي كتابة.  2) import: يتحقق من كل الصفوف أولًا (وجود أي خطأ يوقف العملية كلها بلا كتابة)،
     ثم ينفّذ الكتابة وعند أي فشل يتراجع (حذف من أُنشئ وإزالة المشاركات المضافة) فلا تبقى بيانات ناقصة أو مكررة. */
  async function classifyImport(rows, promo) {
    const out = [], seen = new Map(), all = await C('persons').find({}).toArray(), byKey = new Map();
    for (const x of all) { const a = byKey.get(x.key) || []; a.push(x); byKey.set(x.key, a) }
    const inPromo = new Set(promo ? (await C('participations').find({ promotionId: promo._id }).toArray()).map(x => x.personId) : []);
    const linkSeen = new Set();
    rows.forEach((row, i) => {
      row = row || {}; const act = row.action, o = { row: i, action: act, status: '', error: '', personId: '' };
      if (act === 'skip') { o.status = 'skipped'; out.push(o); return }
      if (act === 'link') {
        o.personId = String(row.existingId || '');
        const ex = all.find(x => x._id === o.personId);
        if (!ex) { o.status = 'error'; o.error = 'الشخص الموجود غير موجود' }
        else if (inPromo.has(ex._id)) { o.status = 'already'; o.error = 'مشارك في الدفعة مسبقًا' }
        else if (linkSeen.has(ex._id)) { o.status = 'dupInFile'; o.error = 'مكرر داخل الملف' }
        else { o.status = 'link'; linkSeen.add(ex._id) }
        out.push(o); return;
      }
      if (act !== 'create') { o.status = 'error'; o.error = 'إجراء غير صالح'; out.push(o); return }
      const p = cleanPerson(row);
      if (!p.ar && !p.en) { o.status = 'error'; o.error = 'الاسم واللقب مطلوب'; out.push(o); return }
      const k = personKey(p) + '|' + (p.dob || '');
      if (seen.has(k)) { o.status = 'dupInFile'; o.error = 'مكرر داخل الملف (الصف ' + (seen.get(k) + 1) + ')'; out.push(o); return }
      seen.set(k, i);
      const m = (byKey.get(personKey(p)) || []).filter(x => !x.dob || !p.dob || x.dob === p.dob);
      o.status = 'create'; if (m.length) { o.matchesExisting = m.length; o.matchId = m[0]._id }
      out.push(o);
    });
    return out;
  }
  const importReport = cl => {
    const c = st => cl.filter(x => x.status === st).length;
    return { total: cl.length, newPersons: c('create'), existingPersons: c('link') + c('already') + cl.filter(x => x.status === 'create' && x.matchesExisting).length, participationsToAdd: c('create') + c('link'), alreadyInPromotion: c('already'), duplicates: c('dupInFile') + c('already'), errors: c('error'), skipped: c('skipped') };
  };
  R('post', '/persons/import/preview', 'view', async (q, r) => {
    const b = q.body || {}, rows = Array.isArray(b.rows) ? b.rows.slice(0, 2000) : [];
    let promo = null; if (b.promotionId) { promo = await C('promotions').findOne({ _id: String(b.promotionId) }); if (!promo) return bad(r, 'الدفعة غير موجودة', 404) }
    const cl = await classifyImport(rows, promo);
    r.json({ report: importReport(cl), rows: cl, locked: !!(promo && promo.locked) });
  });
  R('post', '/persons/import', 'manage', async (q, r) => {
    const b = q.body || {}, rows = Array.isArray(b.rows) ? b.rows.slice(0, 2000) : [];
    if (!rows.length) return bad(r, 'لا توجد صفوف للاستيراد');
    let promo = null;
    if (b.promotionId) { promo = await C('promotions').findOne({ _id: String(b.promotionId) }); if (!promo) return bad(r, 'الدفعة غير موجودة', 404); assertOpen(promo) }
    const cl = await classifyImport(rows, promo), rep = importReport(cl), errs = cl.filter(x => x.status === 'error' || x.status === 'dupInFile');
    if (errs.length) return bad(r, `يوجد ${errs.length} صف به خطأ أو تكرار. صحّحها أو استبعدها (تجاهل) ثم أعد الاعتماد. لم يُكتب شيء.`, 400, { code: 'IMPORT_ERRORS', errors: errs.map(x => ({ row: x.row, error: x.error })), report: rep });
    const out = { created: 0, linked: 0, skipped: rep.skipped, errors: [], ids: [], report: rep, addedToPromotion: 0, alreadyInPromotion: rep.alreadyInPromotion }, createdIds = [], addedIds = [], link = [], now = new Date();
    try {
      const docs = [];
      cl.forEach((x, i) => {
        if (x.status === 'skipped') { out.ids[i] = null; return }
        if (x.status === 'already') { out.ids[i] = x.personId; return }
        if (x.status === 'link') { link.push(x.personId); out.ids[i] = x.personId; out.linked++; return }
        const p = cleanPerson(rows[i]); const doc = { _id: rid(), ...p, key: personKey(p), search: ak([p.ar, p.en].join(' ')), createdAt: now, updatedAt: now }; docs.push(doc); link.push(doc._id); out.ids[i] = doc._id; out.created++;
      });
      if (docs.length) { await C('persons').insertMany(docs, { ordered: true }); createdIds.push(...docs.map(d => d._id)) }
      if (promo && link.length) {
        const before = new Set((await C('participations').find({ promotionId: promo._id }).toArray()).map(x => x.personId));
        const added = await linkPersons(promo, [...new Set(link)], q.user);
        for (const id of new Set(link)) if (!before.has(id)) addedIds.push(id);
        out.addedToPromotion = added; out.alreadyInPromotion = rep.alreadyInPromotion;
      }
    } catch (e) {
      /* تراجع كامل */
      try { if (promo && addedIds.length) await unlinkPersons(promo, addedIds); if (promo) await syncMirror(promo._id); if (createdIds.length) await C('persons').deleteMany({ _id: { $in: createdIds } }) } catch (e2) { console.error('import rollback', e2.message) }
      throw e;
    }
    audit(q, 'import', 'person', promo ? promo._id : '', `استيراد من Excel: ${out.created} جديد، ${out.linked} مرتبط، ${out.skipped} متجاهَل، ${rep.alreadyInPromotion} موجود في الدفعة` + (promo ? ' — ' + promo.name : ''));
    r.json(out);
  });

  /* ================= أنواع التكوين ================= */
  R('get', '/trainings', 'view', async (q, r) => r.json({ items: (await C('trainings').find({}).sort({ name: 1 }).toArray()).map(x => ({ id: x._id, name: x.name })) }));
  R('post', '/trainings', 'manage', async (q, r) => {
    const name = S(q.body && q.body.name, 100); if (!name) return bad(r, 'اسم نوع التكوين مطلوب');
    if (await C('trainings').findOne({ nk: ak(name) })) return bad(r, 'نوع التكوين موجود مسبقًا', 409);
    const d = { _id: rid(), name, nk: ak(name) }; await C('trainings').insertOne(d); audit(q, 'create', 'training', d._id, 'نوع تكوين: ' + name); r.json({ id: d._id, name });
  });
  R('put', '/trainings/:id', 'manage', async (q, r) => {
    const name = S(q.body && q.body.name, 100); if (!name) return bad(r, 'اسم نوع التكوين مطلوب');
    const o = await C('trainings').findOne({ nk: ak(name) }); if (o && o._id !== q.params.id) return bad(r, 'نوع التكوين موجود مسبقًا', 409);
    await C('trainings').updateOne({ _id: q.params.id }, { $set: { name, nk: ak(name) } }); r.json({ ok: true });
  });
  R('delete', '/trainings/:id', 'manage', async (q, r) => { await C('trainings').deleteOne({ _id: q.params.id }); r.json({ ok: true }) });

  /* ================= الدفعات ================= */
  function cleanPromo(b) {
    return { name: S(b.name, 120), type: S(b.type, 120), level: normLevel(b.level), session: normSession(b.session), start: normDate(b.start), end: normDate(b.end), place: S(b.place, 100), notes: S(b.notes, 400) };
  }
  const pubPromo = (p, extra) => ({ id: p._id, name: p.name, type: p.type, level: p.level, session: p.session, start: p.start, end: p.end, place: p.place, notes: p.notes, createdAt: p.createdAt, count: (p.personIds || []).length, personIds: p.personIds || [], locked: !!p.locked, lockedAt: p.lockedAt || null, lockedBy: p.lockedBy || '', designs: { participation: (p.designs && p.designs.participation) || '', federal: (p.designs && p.designs.federal) || '' }, ...(extra || {}) });
  function checkPromo(p) {
    if (!p.name) return 'اسم الدفعة مطلوب';
    if (p.start && !isIso(p.start)) return 'تاريخ البداية غير صالح';
    if (p.end && !isIso(p.end)) return 'تاريخ النهاية غير صالح';
    if (p.start && p.end && p.end < p.start) return 'تاريخ النهاية قبل تاريخ البداية';
    return '';
  }
  R('get', '/promotions', 'view', async (q, r) => {
    const list = await C('promotions').find({}).sort({ createdAt: -1 }).toArray();
    const certs = await C('certs').find({ status: 'issued' }).toArray();
    const cnt = {}; for (const c of certs) { const k = c.promotionId + '|' + c.kind; cnt[k] = (cnt[k] || 0) + 1 }
    r.json({ items: list.map(p => pubPromo(p, { part: cnt[p._id + '|participation'] || 0, fed: cnt[p._id + '|federal'] || 0 })) });
  });
  R('get', '/promotions/:id', 'view', async (q, r) => {
    const p = await C('promotions').findOne({ _id: q.params.id }); if (!p) return bad(r, 'الدفعة غير موجودة', 404);
    const ids = p.personIds || [], people = ids.length ? await C('persons').find({ _id: { $in: ids } }).toArray() : [], map = new Map(people.map(x => [x._id, x]));
    const certs = ids.length ? await C('certs').find({ personId: { $in: ids }, status: 'issued' }).toArray() : [];
    const st = {}; for (const c of certs) { const o = st[c.personId] || (st[c.personId] = { part: false, fed: null }); if (c.kind === 'participation' && c.promotionId === p._id) o.part = true; if (c.kind === 'federal') o.fed = c.number }
    r.json({ promotion: pubPromo(p), persons: ids.map(i => map.get(i)).filter(Boolean).map(x => ({ ...pubPerson(x), cert: st[x._id] || { part: false, fed: null } })) });
  });
  R('post', '/promotions', 'manage', async (q, r) => {
    const p = cleanPromo(q.body || {}), e = checkPromo(p); if (e) return bad(r, e);
    if (await C('promotions').findOne({ nk: ak(p.name) })) return bad(r, 'يوجد دفعة بهذا الاسم', 409);
    const d = { _id: rid(), ...p, nk: ak(p.name), personIds: [], createdAt: new Date() };
    await C('promotions').insertOne(d); audit(q, 'create', 'promotion', d._id, 'إنشاء دفعة: ' + p.name); r.json({ promotion: pubPromo(d) });
  });
  R('put', '/promotions/:id', 'manage', async (q, r) => {
    const cur = await C('promotions').findOne({ _id: q.params.id }); if (!cur) return bad(r, 'الدفعة غير موجودة', 404);
    assertOpen(cur);
    const p = cleanPromo(q.body || {}), e = checkPromo(p); if (e) return bad(r, e);
    const o = await C('promotions').findOne({ nk: ak(p.name) }); if (o && o._id !== cur._id) return bad(r, 'يوجد دفعة بهذا الاسم', 409);
    await C('promotions').updateOne({ _id: cur._id }, { $set: { ...p, nk: ak(p.name) } });
    audit(q, 'update', 'promotion', cur._id, 'تعديل دفعة: ' + p.name, { before: { name: cur.name, level: cur.level, session: cur.session, start: cur.start, end: cur.end, place: cur.place } });
    r.json({ promotion: pubPromo({ ...cur, ...p }) });
  });
  R('delete', '/promotions/:id', 'manage', async (q, r) => {
    const p = await C('promotions').findOne({ _id: q.params.id }); if (!p) return bad(r, 'الدفعة غير موجودة', 404);
    assertOpen(p);
    if (await C('certs').countDocuments({ promotionId: p._id })) return bad(r, 'لا يمكن حذف دفعة صدرت منها شهادات (حفاظًا على الأرشيف). يمكنك تعديل اسمها.', 409);
    await C('participations').deleteMany({ promotionId: p._id });
    await C('promotions').deleteOne({ _id: p._id }); audit(q, 'delete', 'promotion', p._id, 'حذف دفعة: ' + p.name); r.json({ ok: true });
  });
  R('post', '/promotions/:id/members', 'manage', async (q, r) => {
    const p = await C('promotions').findOne({ _id: q.params.id }); if (!p) return bad(r, 'الدفعة غير موجودة', 404);
    assertOpen(p);
    const ids = [...new Set((Array.isArray(q.body && q.body.personIds) ? q.body.personIds : []).map(String))].slice(0, 2000);
    const ok = ids.length ? (await C('persons').find({ _id: { $in: ids } }).toArray()).map(x => x._id) : [];
    const added = await linkPersons(p, ok, q.user);
    audit(q, 'link', 'promotion', p._id, `إضافة ${added} مشارك إلى الدفعة ${p.name}`);
    r.json({ added, already: ok.length - added, unknown: ids.length - ok.length });
  });
  R('post', '/promotions/:id/members/remove', 'manage', async (q, r) => {
    const p = await C('promotions').findOne({ _id: q.params.id }); if (!p) return bad(r, 'الدفعة غير موجودة', 404);
    assertOpen(p);
    const ids = (Array.isArray(q.body && q.body.personIds) ? q.body.personIds : []).map(String);
    const removed = await unlinkPersons(p, ids);      // لا تُحذف الشهادات الصادرة ولا سجل الشخص
    audit(q, 'unlink', 'promotion', p._id, `إزالة ${removed} مشارك من الدفعة ${p.name} (الشهادات الصادرة محفوظة)`);
    r.json({ removed });
  });
  /* قفل الدفعة وفك قفلها (يُفرض في كل مسارات الخادم عبر assertOpen) */
  const setLock = lock => async (q, r) => {
    const p = await C('promotions').findOne({ _id: q.params.id }); if (!p) return bad(r, 'الدفعة غير موجودة', 404);
    const now = new Date();
    await C('promotions').updateOne({ _id: p._id }, lock ? { $set: { locked: true, lockedAt: now, lockedBy: q.user && q.user.u } } : { $set: { locked: false }, $unset: { lockedAt: '', lockedBy: '' } });
    audit(q, lock ? 'lock' : 'unlock', 'promotion', p._id, (lock ? 'قفل الدفعة: ' : 'فك قفل الدفعة: ') + p.name);
    r.json({ promotion: pubPromo({ ...p, locked: lock, lockedAt: lock ? now : null, lockedBy: lock ? (q.user && q.user.u) : '' }) });
  };
  R('post', '/promotions/:id/lock', 'manage', setLock(true));
  R('post', '/promotions/:id/unlock', 'manage', setLock(false));

  /* ================= المسؤولون والأختام والتوقيعات ================= */
  const PNG_SIG = '89504e470d0a1a0a';
  function checkPng(u) {
    if (typeof u !== 'string' || !u.startsWith('data:image/png;base64,')) return 'الملف يجب أن يكون صورة PNG';
    const b = Buffer.from(u.slice(22), 'base64');
    if (b.length > 800 * 1024) return 'حجم الصورة كبير (الحد 800 كيلوبايت)';
    if (b.slice(0, 8).toString('hex') !== PNG_SIG) return 'الملف ليس صورة PNG صالحة';
    return '';
  }
  async function officialsList() {
    const [os, as] = await Promise.all([C('officials').find({}).sort({ order: 1, createdAt: 1 }).toArray(), C('assets').find({ retired: { $ne: true } }).toArray()]);
    const am = new Map(as.map(a => [a._id, a]));
    return os.map(o => ({ id: o._id, name: o.name, position: o.position, mode: o.mode, visible: o.visible !== false, active: !!o.active, stamp: am.has(o.stampId) ? { id: o.stampId, dataUrl: am.get(o.stampId).dataUrl } : null, sig: am.has(o.sigId) ? { id: o.sigId, dataUrl: am.get(o.sigId).dataUrl } : null }));
  }
  R('get', '/officials', 'view', async (q, r) => r.json({ items: await officialsList() }));
  /* صور الأختام القديمة (لإعادة رسم شهادات صادرة سابقًا بنفس الصورة) */
  R('get', '/assets/:id', 'view', async (q, r) => { const a = await C('assets').findOne({ _id: q.params.id }); if (!a) return bad(r, 'الصورة غير موجودة', 404); r.json({ id: a._id, dataUrl: a.dataUrl }) });
  async function saveAsset(o, kind, dataUrl) {
    const e = checkPng(dataUrl); if (e) throw Object.assign(new Error(e), { status: 400 });
    const old = o[kind === 'stamp' ? 'stampId' : 'sigId'];
    if (old) await C('assets').updateOne({ _id: old }, { $set: { retired: true } });      // لا تُحذف: قد تكون مستعملة في شهادات صادرة
    const a = { _id: rid(), kind, officialId: o._id, dataUrl, bytes: dataUrl.length, createdAt: new Date() };
    await C('assets').insertOne(a); return a._id;
  }
  async function setActive(o) { await C('officials').updateMany({ position: o.position, _id: { $ne: o._id } }, { $set: { active: false } }); await C('officials').updateOne({ _id: o._id }, { $set: { active: true } }) }
  R('post', '/officials', 'officials', async (q, r) => {
    const b = q.body || {}, name = S(b.name, 100), position = b.position;
    if (!POSITIONS.includes(position)) return bad(r, 'المنصب غير صالح');
    if (!name) return bad(r, 'اسم المسؤول مطلوب');
    const o = { _id: rid(), name, position, mode: b.mode === 'name' ? 'name' : 'images', visible: b.visible !== false, active: false, order: Date.now(), createdAt: new Date() };
    if (b.stamp) o.stampId = await saveAsset(o, 'stamp', b.stamp);
    if (b.sig) o.sigId = await saveAsset(o, 'signature', b.sig);
    await C('officials').insertOne(o);
    if (b.active !== false) await setActive(o);
    audit(q, 'create', 'official', o._id, 'إضافة مسؤول: ' + name);
    r.json({ items: await officialsList() });
  });
  R('put', '/officials/:id', 'officials', async (q, r) => {
    const b = q.body || {}, o = await C('officials').findOne({ _id: q.params.id }); if (!o) return bad(r, 'المسؤول غير موجود', 404);
    const set = {};
    if (b.name !== undefined) { set.name = S(b.name, 100); if (!set.name) return bad(r, 'اسم المسؤول مطلوب') }
    if (b.position !== undefined) { if (!POSITIONS.includes(b.position)) return bad(r, 'المنصب غير صالح'); set.position = b.position }
    if (b.mode !== undefined) set.mode = b.mode === 'name' ? 'name' : 'images';
    if (b.visible !== undefined) set.visible = !!b.visible;
    if (b.stamp === null) { if (o.stampId) await C('assets').updateOne({ _id: o.stampId }, { $set: { retired: true } }); set.stampId = null }
    else if (b.stamp) set.stampId = await saveAsset(o, 'stamp', b.stamp);
    if (b.sig === null) { if (o.sigId) await C('assets').updateOne({ _id: o.sigId }, { $set: { retired: true } }); set.sigId = null }
    else if (b.sig) set.sigId = await saveAsset(o, 'signature', b.sig);
    await C('officials').updateOne({ _id: o._id }, { $set: set });
    if (b.active === true) await setActive({ ...o, ...set });
    if (b.active === false) await C('officials').updateOne({ _id: o._id }, { $set: { active: false } });
    audit(q, 'update', 'official', o._id, 'تعديل مسؤول: ' + (set.name || o.name));
    r.json({ items: await officialsList() });
  });
  R('delete', '/officials/:id', 'officials', async (q, r) => {
    const o = await C('officials').findOne({ _id: q.params.id }); if (!o) return bad(r, 'المسؤول غير موجود', 404);
    await C('officials').deleteOne({ _id: o._id });
    await C('assets').updateMany({ officialId: o._id }, { $set: { retired: true } });      // تبقى الصور للشهادات القديمة
    audit(q, 'delete', 'official', o._id, 'حذف مسؤول: ' + o.name);
    r.json({ items: await officialsList() });
  });

  /* ================= القوالب (إعدادات قابلة للتخصيص: ألوان ومواضع الأختام) ================= */
  R('get', '/templates', 'view', async (q, r) => { const l = await C('templates').find({}).toArray(); const o = {}; for (const t of l) o[t._id] = t.overrides || {}; r.json({ overrides: o }) });
  R('put', '/templates/:id', 'templates', async (q, r) => {
    const id = q.params.id; if (!PART_TEMPLATES.includes(id)) return bad(r, 'قالب غير معروف (تصميم شهادة الاتحادية ثابت ولا يُعدَّل)', 400);
    const ov = clean((q.body && q.body.overrides) || {}); const j = JSON.stringify(ov); if (j.length > 6000) return bad(r, 'إعدادات كبيرة');
    await C('templates').updateOne({ _id: id }, { $set: { overrides: ov, at: new Date() } }, { upsert: true });
    audit(q, 'update', 'template', id, 'تخصيص القالب ' + id); r.json({ ok: true });
  });
  R('delete', '/templates/:id', 'templates', async (q, r) => { await C('templates').deleteOne({ _id: q.params.id }); audit(q, 'reset', 'template', q.params.id, 'استعادة الإعدادات الافتراضية للقالب ' + q.params.id); r.json({ ok: true }) });

  /* ================= الترقيم ================= */
  const numCheck = async (kind, date, start, count) => {
    const numbers = []; for (let i = 0; i < count; i++) numbers.push(fmtNo(date, start + i));
    const ex = await C('numbers').find({ _id: { $in: numbers.map(n => kind + ':' + n) } }).toArray();
    const conflicts = ex.map(x => ({ number: x._id.slice(kind.length + 1), certId: x.certId, name: x.name || '' }));
    const serialOther = [];
    for (let i = 0; i < Math.min(count, 200); i++) {
      const sfx = '/' + String(start + i).padStart(3, '0');
      const o = await C('numbers').find({ _id: { $regex: '^' + kind + ':\\d{8}' + esc(sfx) + '$' } }).limit(1).toArray();
      if (o.length && !conflicts.some(c => c.number === numbers[i])) serialOther.push({ seq: start + i, number: o[0]._id.slice(kind.length + 1) });
    }
    return { numbers, conflicts, serialOther };
  };
  const numArgs = b => {
    const date = S(b && b.date, 10), start = parseInt(b && b.start, 10), count = parseInt(b && b.count, 10);
    if (!isIso(date)) return { error: 'تاريخ الترقيم غير صالح' };
    if (!(start >= 1 && start <= 999999)) return { error: 'رقم البداية غير صالح' };
    if (!(count >= 1 && count <= 1000)) return { error: 'عدد الشهادات غير صالح' };
    return { date, start, count };
  };
  R('post', '/numbering/check', 'view', async (q, r) => {
    const a = numArgs(q.body); if (a.error) return bad(r, a.error);
    r.json(await numCheck('federal', a.date, a.start, a.count));
  });
  R('get', '/numbering/last', 'view', async (q, r) => { const d = await C('settings').findOne({ _id: 'numbering' }); r.json({ last: d ? d.v : null }) });

  /* ================= الشهادات ================= */
  const pubCert = c => ({ id: c._id, kind: c.kind, personId: c.personId, promotionId: c.promotionId, promotionName: c.promotionName, templateId: c.templateId, number: c.number || '', issueDate: c.issueDate, issuedAt: c.issuedAt, status: c.status, version: c.version, hasPdf: !!c.hasPdf, name: c.name, data: c.data, engine: c.engine || 'legacy', designId: c.designId || '', designName: c.designName || '', snapId: c.snapId || '' });
  function cleanFields(kind, f) {
    f = f || {}; const o = {};
    if (kind === 'federal') { for (const k of ['nameAr', 'nameEn', 'dobAr', 'pobAr', 'dobEn', 'pobEn']) o[k] = S(f[k], 140) }
    else {
      for (const k of ['nameAr', 'dob', 'pob', 'level', 'place', 'footer']) o[k] = S(f[k], 160);
      o.session = normSession(f.session); o.start = normDate(f.start); o.end = normDate(f.end);
      o.title = S(f.title, 60);
    }
    return o;
  }
  R('post', '/certs/issue', 'issue', async (q, r) => {
    const b = q.body || {}, kind = b.kind;
    if (!KINDS.includes(kind)) return bad(r, 'نوع الشهادة غير صالح');
    const tpl = S(b.templateId, 20);
    if (kind === 'federal' ? !FED_TEMPLATES.includes(tpl) : !PART_TEMPLATES.includes(tpl)) return bad(r, 'القالب غير صالح');
    const items = Array.isArray(b.items) ? b.items : [];
    if (!items.length) return bad(r, 'لا توجد شهادات لإصدارها'); if (items.length > 500) return bad(r, 'الحد الأقصى 500 شهادة في العملية الواحدة');
    let promo = null; if (!b.promotionId) return bad(r, 'إصدار الشهادات يتم داخل الدفعة فقط', 400, { code: 'PROMOTION_REQUIRED' });
    if (b.promotionId) { promo = await C('promotions').findOne({ _id: String(b.promotionId) }); if (!promo) return bad(r, 'الدفعة غير موجودة', 404); assertOpen(promo) }
    const ids = items.map(i => String(i && i.personId || ''));
    if (new Set(ids).size !== ids.length) return bad(r, 'يوجد شخص مكرر في القائمة');
    const people = await C('persons').find({ _id: { $in: ids } }).toArray(), pm = new Map(people.map(p => [p._id, p]));
    if (ids.some(i => !pm.has(i))) return bad(r, 'يوجد شخص غير موجود في قاعدة الأشخاص', 404);
    for (const it of items) { const f = cleanFields(kind, it.fields); if (!f.nameAr) return bad(r, 'الاسم العربي مطلوب لكل شهادة'); if (kind === 'federal' && !f.nameEn) return bad(r, 'الاسم الإنجليزي مطلوب في شهادة الاتحادية: ' + f.nameAr) }
    const na = kind === 'federal' ? numArgs({ date: b.date, start: b.start, count: items.length }) : null; if (na && na.error) return bad(r, na.error);
    /* منع التكرار غير المقصود لنفس الشخص */
    if (!b.allowDuplicates) {
      const f = { kind, personId: { $in: ids }, status: 'issued' }; if (kind === 'participation') f.promotionId = promo ? promo._id : '';
      const ex = await C('certs').find(f).toArray();
      if (ex.length) return bad(r, 'توجد شهادات صادرة مسبقًا لبعض الأشخاص', 409, { code: 'PERSON_DUP', duplicates: ex.map(c => ({ certId: c._id, personId: c.personId, name: c.name, number: c.number || '' })) });
    }
    /* الترقيم (الاتحادية فقط) */
    let numbers = null, date = '';
    if (kind === 'federal') {
      const a = numArgs({ date: b.date, start: b.start, count: items.length }); if (a.error) return bad(r, a.error);
      date = a.date; const ck = await numCheck('federal', a.date, a.start, a.count); numbers = ck.numbers;
      if (ck.conflicts.length) return bad(r, 'أرقام مستعملة مسبقًا: ' + ck.conflicts.slice(0, 5).map(c => c.number).join('، ') + (ck.conflicts.length > 5 ? '…' : ''), 409, { code: 'NUM_CONFLICT', conflicts: ck.conflicts });
    }
    const startNum = parseInt(b.start, 10), batch = rid(), now = new Date(), docs = [];
    items.forEach((it, i) => {
      const p = pm.get(String(it.personId)), f = cleanFields(kind, it.fields);
      docs.push({ _id: rid(), kind, personId: p._id, promotionId: promo ? promo._id : '', promotionName: promo ? promo.name : '', templateId: tpl, number: numbers ? numbers[i] : '', seq: numbers ? startNum + i : null, issueDate: kind === 'federal' ? date : S(b.issueDate, 10) || now.toISOString().slice(0, 10), name: f.nameAr || p.ar, nameKey: ak((f.nameAr || p.ar) + ' ' + (f.nameEn || '')), data: f, render: cleanRender(it.render), version: 1, status: 'issued', current: true, issuedAt: now, issuedBy: q.user && q.user.u, batch, hasPdf: false, history: [{ at: now, by: q.user && q.user.u, action: 'issue' }] });
    });
    /* سجل الأرقام: _id فريد ⇒ ضمان ذري لعدم التكرار حتى مع طلبين متزامنين */
    if (numbers) {
      try { await C('numbers').insertMany(docs.map(d => ({ _id: 'federal:' + d.number, certId: d._id, personId: d.personId, name: d.name, batch, at: now })), { ordered: true }) }
      catch (e) { await C('numbers').deleteMany({ batch }); if (dup(e)) return bad(r, 'تعارض في أرقام الشهادات، أعد المعاينة', 409, { code: 'NUM_CONFLICT' }); throw e }
    }
    try { await C('certs').insertMany(docs) } catch (e) { if (numbers) await C('numbers').deleteMany({ batch }); throw e }
    if (numbers) { const last = docs[docs.length - 1]; await C('settings').updateOne({ _id: 'numbering' }, { $set: { v: { date, seq: last.seq, number: last.number, at: now } } }, { upsert: true }) }
    audit(q, 'issue', 'cert', batch, `إصدار ${docs.length} شهادة ${kind === 'federal' ? 'اتحادية' : 'مشاركة'}` + (promo ? ' — ' + promo.name : '') + (numbers ? ` (${numbers[0]} → ${numbers[numbers.length - 1]})` : ''));
    r.json({ items: docs.map(d => ({ ...pubCert(d), render: d.render })) });
  });
  R('get', '/certs', 'view', async (q, r) => {
    const Q = q.query, f = {};
    if (KINDS.includes(Q.kind)) f.kind = Q.kind;
    if (Q.promotion) f.promotionId = String(Q.promotion);
    if (Q.template) f.templateId = String(Q.template);
    if (Q.person) f.personId = String(Q.person);
    if (Q.status) f.status = String(Q.status); else if (!Q.history) f.current = true;
    if (Q.number) f.number = { $regex: esc(S(Q.number, 30)), $options: 'i' };
    if (Q.q) f.nameKey = { $regex: esc(ak(S(Q.q, 80))), $options: 'i' };
    if (Q.from || Q.to) { f.issuedAt = {}; if (isIso(S(Q.from, 10))) f.issuedAt.$gte = new Date(Q.from + 'T00:00:00.000Z'); if (isIso(S(Q.to, 10))) f.issuedAt.$lte = new Date(Q.to + 'T23:59:59.999Z') }
    const lim = Math.min(parseInt(Q.limit, 10) || 500, 2000), skip = Math.max(parseInt(Q.skip, 10) || 0, 0);
    const [items, total] = await Promise.all([C('certs').find(f).sort({ issuedAt: -1, number: 1 }).skip(skip).limit(lim).toArray(), C('certs').countDocuments(f)]);
    r.json({ items: items.map(pubCert), total });
  });
  R('get', '/certs/:id', 'view', async (q, r) => {
    const c = await C('certs').findOne({ _id: q.params.id }); if (!c) return bad(r, 'الشهادة غير موجودة', 404);
    r.json({ cert: { ...pubCert(c), render: c.render, history: c.history, ...(c.engine === 'design' ? { values: c.values, person: c.person, promo: c.promo } : {}) } });
  });
  /* إعادة إصدار بتصحيح البيانات: نسخة جديدة (version+1) بنفس الرقم، والقديمة تبقى محفوظة بحالة superseded */
  R('post', '/certs/:id/reissue', 'issue', async (q, r) => {
    const old = await C('certs').findOne({ _id: q.params.id }); if (!old) return bad(r, 'الشهادة غير موجودة', 404);
    await openPromoOf(old);
    if (old.status !== 'issued' || !old.current) return bad(r, 'يمكن إعادة إصدار النسخة السارية فقط', 409);
    const b = q.body || {}, f = cleanFields(old.kind, b.fields);
    if (!f.nameAr) return bad(r, 'الاسم العربي مطلوب'); if (old.kind === 'federal' && !f.nameEn) return bad(r, 'الاسم الإنجليزي مطلوب');
    const now = new Date(), nd = { ...old, _id: rid(), data: f, render: cleanRender(b.render), name: f.nameAr, nameKey: ak(f.nameAr + ' ' + (f.nameEn || '')), version: (old.version || 1) + 1, status: 'issued', current: true, issuedAt: now, issuedBy: q.user && q.user.u, hasPdf: false, prevId: old._id, history: [...(old.history || []), { at: now, by: q.user && q.user.u, action: 'reissue', note: S(b.note, 200) }] };
    if (b.templateId && old.kind === 'participation' && PART_TEMPLATES.includes(b.templateId)) nd.templateId = b.templateId;
    await C('certs').insertOne(nd);
    await C('certs').updateOne({ _id: old._id }, { $set: { status: 'superseded', current: false, supersededBy: nd._id } });
    if (old.number) await C('numbers').updateOne({ _id: old.kind + ':' + old.number }, { $set: { certId: nd._id, name: nd.name } });
    audit(q, 'reissue', 'cert', nd._id, `إعادة إصدار شهادة ${old.number || ''} — ${nd.name} (نسخة ${nd.version})`, { prev: old._id, before: old.data, after: f });
    r.json({ cert: { ...pubCert(nd), render: nd.render } });
  });
  R('post', '/certs/:id/cancel', 'issue', async (q, r) => {
    const c = await C('certs').findOne({ _id: q.params.id }); if (!c) return bad(r, 'الشهادة غير موجودة', 404);
    await openPromoOf(c);
    if (c.status !== 'issued') return bad(r, 'الشهادة ليست سارية', 409);
    const note = S(q.body && q.body.reason, 200), now = new Date();
    await C('certs').updateOne({ _id: c._id }, { $set: { status: 'cancelled', cancelledAt: now, cancelReason: note }, $push: { history: { at: now, by: q.user && q.user.u, action: 'cancel', note } } });
    audit(q, 'cancel', 'cert', c._id, `إلغاء شهادة ${c.number || ''} — ${c.name}` + (note ? ' (' + note + ')' : ''));
    r.json({ ok: true });
  });
  /* نسخة PDF المعتمدة */
  R('put', '/certs/:id/pdf', 'issue', async (q, r) => {
    const c = await C('certs').findOne({ _id: q.params.id }); if (!c) return bad(r, 'الشهادة غير موجودة', 404);
    await openPromoOf(c);
    const b64 = q.body && q.body.pdf; if (typeof b64 !== 'string' || b64.length > 9 * 1024 * 1024) return bad(r, 'ملف PDF غير صالح أو كبير جدًا');
    const buf = Buffer.from(b64, 'base64'); if (buf.slice(0, 5).toString() !== '%PDF-') return bad(r, 'الملف ليس PDF صالحًا');
    await C('files').updateOne({ _id: c._id }, { $set: { pdf: b64, size: buf.length, at: new Date() } }, { upsert: true });
    await C('certs').updateOne({ _id: c._id }, { $set: { hasPdf: true, pdfSize: buf.length } });
    r.json({ ok: true, size: buf.length });
  });
  app.get('/api/tc/certs/:id/pdf', auth, perm('view'), W(async (q, r) => {
    const f = await C('files').findOne({ _id: q.params.id }); if (!f) return bad(r, 'لا توجد نسخة PDF محفوظة لهذه الشهادة', 404);
    r.set({ 'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store' }); r.status(200).send(Buffer.from(f.pdf, 'base64'));
  }));
  R('delete', '/certs/:id/pdf', 'issue', async (q, r) => { await openPromoOf(await C('certs').findOne({ _id: q.params.id })); await C('files').deleteOne({ _id: q.params.id }); await C('certs').updateOne({ _id: q.params.id }, { $set: { hasPdf: false } }); r.json({ ok: true }) });

  /* ================= لوحة الإحصائيات وسجل العمليات ================= */
  R('get', '/summary', 'view', async (q, r) => {
    const [promos, persons, certs, last, recent] = await Promise.all([C('promotions').find({}).toArray(), C('persons').countDocuments({}), C('certs').find({ status: 'issued' }).toArray(), C('settings').findOne({ _id: 'numbering' }), C('audit').find({}).sort({ at: -1 }).limit(12).toArray()]);
    const done = new Set(certs.filter(c => c.kind === 'participation').map(c => c.promotionId + '|' + c.personId));
    let remaining = 0; for (const p of promos) for (const i of p.personIds || []) if (!done.has(p._id + '|' + i)) remaining++;
    const pdfBytes = certs.reduce((a, c) => a + (c.pdfSize || 0), 0);
    r.json({ promotions: promos.length, persons, trainees: new Set(promos.flatMap(p => p.personIds || [])).size, participation: certs.filter(c => c.kind === 'participation').length, federal: certs.filter(c => c.kind === 'federal').length, remaining, lastNumber: last ? last.v : null, pdfBytes, recent: recent.map(a => ({ at: a.at, user: a.user, action: a.action, summary: a.summary })) });
  });
  R('get', '/audit', 'view', async (q, r) => {
    const lim = Math.min(parseInt(q.query.limit, 10) || 100, 500), f = {}; if (q.query.entity) f.entity = String(q.query.entity); if (q.query.entityId) f.entityId = String(q.query.entityId);
    r.json({ items: (await C('audit').find(f).sort({ at: -1 }).limit(lim).toArray()).map(a => ({ at: a.at, user: a.user, action: a.action, entity: a.entity, summary: a.summary })) });
  });

  /* ================= التهيئة بعد الاتصال بقاعدة البيانات ================= */
  const D = require('./designer')({ R, C, bad, audit, rid, S, SL, X: { assertOpen, openPromoOf, numCheck, numArgs, isIso, ak, pubCert } });
  async function init(database) {
    db = database;
    const ix = async (n, k, o) => { try { await C(n).createIndex(k, o) } catch (e) { console.error('tc index', n, e.message) } };
    await ix('persons', { key: 1 }); await ix('promotions', { personIds: 1 }); await ix('promotions', { nk: 1 });
    await ix('certs', { kind: 1, personId: 1 }); await ix('certs', { promotionId: 1 }); await ix('certs', { number: 1 }); await ix('certs', { issuedAt: -1 });
    await ix('officials', { position: 1 });
    await ix('participations', { promotionId: 1, personId: 1 }, { unique: true }); await ix('participations', { personId: 1 });
    /* ترحيل لمرة واحدة (آمن للتكرار): كل عضو في promotions.personIds يحصل على وثيقة مشاركة. لا يُحذف شيء */
    for (const p of await C('promotions').find({}).toArray()) {
      const ids = p.personIds || []; if (!ids.length) continue;
      const have = new Set((await C('participations').find({ promotionId: p._id }).toArray()).map(x => x.personId)), base = (p.createdAt ? new Date(p.createdAt).getTime() : Date.now());
      for (let i = 0; i < ids.length; i++) if (!have.has(ids[i])) { try { await C('participations').insertOne({ _id: rid(), personId: ids[i], promotionId: p._id, createdAt: new Date(base + i), migrated: true }) } catch (e) { if (!dup(e)) throw e } }
    }
    await D.init();
  }
  return { init };
};
module.exports.internals = { ak, normDate, normLevel, fmtNo, isIso, personKey: p => ak(p.ar || p.en) };
