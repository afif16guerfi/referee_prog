/* ============================================================================
 مصمم الشهادات — الواجهة (1): الهيكل، نماذج الشهادات، مكتبة الموارد والخطوط، إدارة المتغيرات
 كل الأزرار تعمل عبر تفويض الأحداث: data-td="اسم" ← TD.act[اسم](العنصر، الحدث)  (دون سلاسل JS داخل HTML)
============================================================================ */
(function () {
  'use strict';
  const TD = window.TD, TC = window.TC, h = TC.esc, $ = TC.$, $$ = TC.$$, err = TC.err;
  const S = TD.S = { sub: 'models', kind: '', subs: null, showArch: false, dsnKind: '', fq: '', fcat: '', cats: { model: [], lib: [] }, bgs: null, lib: null, vars: null, designs: null, fonts: null, q: '', cat: '', libTab: 'img', pr: { designId: '', promoId: '', refPromo: '', ids: new Set(), date: '', q: '', fmt: 'pdf', mode: 'zip', quality: 'high', start: 1, pad: 3, prefix: '', datePrefix: true } };
  const act = TD.act = {}, chg = TD.chg = {};
  document.addEventListener('click', e => { const b = e.target.closest('[data-td]'); if (b && act[b.dataset.td]) { if (b.tagName === 'A') e.preventDefault(); act[b.dataset.td](b, e) } });
  document.addEventListener('change', e => { const b = e.target.closest('[data-tdc]'); if (b && chg[b.dataset.tdc]) chg[b.dataset.tdc](b, e) });
  document.addEventListener('input', e => { const b = e.target.closest('[data-tdi]'); if (b && chg[b.dataset.tdi]) chg[b.dataset.tdi](b, e) });
  const B = (t, a, c = '', d = '') => `<button type="button" class="btn ${c}" data-td="${a}" ${d}>${t}</button>`;
  TD.B = B;
  const fld = TC.fld;
  const sel = (id, opts, v, x = '') => `<select id="${id}" ${x}>${opts.map(o => `<option value="${h(o[0])}" ${String(o[0]) === String(v) ? 'selected' : ''}>${h(o[1])}</option>`).join('')}</select>`;
  const fileB64 = async f => TC.b64(new Uint8Array(await f.arrayBuffer()));
  const baseName = n => n.replace(/\.[^.]+$/, '');
  const MAXF = 10 * 1024 * 1024;

  /* ---------- التحميل ---------- */
  const need = {
    cats: async f => { if (f || !S.catsLoaded) { const r = (await TC.api('GET', '/d/categories')).items; S.cats = { model: r.filter(c => c.scope === 'model'), lib: r.filter(c => c.scope === 'lib') }; S.catsLoaded = true } return S.cats },
    bgs: async f => { if (f || !S.bgs) S.bgs = (await TC.api('GET', '/d/backgrounds?archived=all')).items; return S.bgs },
    lib: async f => { if (f || !S.lib) S.lib = (await TC.api('GET', '/d/library')).items; return S.lib },
    vars: async f => { if (f || !S.vars) S.vars = (await TC.api('GET', '/d/variables')).items; return S.vars },
    designs: async f => { if (f || !S.designs) S.designs = (await TC.api('GET', '/d/designs?archived=all')).items; return S.designs },
    fonts: async f => { if (f || !S.fonts) { S.fonts = (await TC.api('GET', '/d/fonts')).items; await TD.fonts.loadUploaded(S.fonts) } return S.fonts }
  };
  TD.need = need;
  TC.extraFields = async () => (await need.vars()).filter(v => v.src.type === 'person' && v.src.field.startsWith('extra.')).map(v => ({ key: v.src.field.slice(6), label: v.label }));
  TD.libMap = () => new Map((S.lib || []).map(x => [x.id, x]));
  const KIND_AR = TD.KIND_AR = { participation: 'شهادة المشاركة', federal: 'شهادة الاتحادية' };
  const kindBadge = k => k ? `<span class="tcb ${k === 'federal' ? 'ok' : ''}">${KIND_AR[k]}</span>` : '<span class="tcb bad">بلا نوع</span>';
  TD.kindBadge = kindBadge;
  const catName = (scope, id) => (S.cats[scope].find(c => c.id === id) || {}).name || '—';

  /* ---------- الهيكل ---------- */
  const SUBS = [['models', 'نماذج الشهادات'], ['tpls', 'التصاميم'], ['dsn', 'تصميم جديد'], ['lib', 'الصور والأختام'], ['vars', 'المتغيرات']];
  const SV = TD.SV = {};
  TC.V.dz = async () => {
    TD.fonts.init(); await need.cats(); need.fonts().catch(() => {});
    TC.setV(`<div class="tdsub noprint" role="tablist" ${(S.subs || SUBS).length < 2 ? 'style="display:none"' : ''}>${(S.subs || SUBS).map(([k, t]) => `<button type="button" role="tab" class="${S.sub === k ? 'on' : ''}" data-td="sub" data-k="${k}">${t}</button>`).join('')}</div><div id="tdv"><div class="em tcload">جارٍ التحميل…</div></div>`);
    try { await SV[S.sub]() } catch (e) { $('#tdv').innerHTML = `<div class="em bad">⛔ ${h(e.message)}</div>`; if (e.status !== 401) console.error(e) }
  };
  /* الأقسام العليا المبنية على المصمم: كل قسم يعرض ما يخصّه فقط */
  const sect = (key, kind, subs, sub0) => async () => { S.kind = kind; S.subs = subs; if (S.sect !== key || !subs.some(x => x[0] === S.sub)) { S.sect = key; S.sub = sub0; S.q = ''; S.cat = ''; S.showArch = false } return TC.V.dz() };
  TC.V.fed = sect('fed', 'federal', [['models', 'نماذج شهادات الاتحادية'], ['tpls', 'تصاميم شهادات الاتحادية']], 'models');
  TC.V.part = sect('part', 'participation', [['models', 'نماذج شهادات المشاركة'], ['tpls', 'تصاميم شهادات المشاركة']], 'models');
  TC.V.dsn = sect('dsn', '', [['dsn', 'تصميم جديد'], ['tpls', 'كل التصاميم'], ['lib', 'الصور والأختام والتوقيعات'], ['vars', 'المتغيرات']], 'dsn');
  TC.V.fonts = async () => {
    TD.fonts.init(); await need.cats().catch(() => {}); await need.fonts(true).catch(() => {});
    TC.setV('<div id="tdv"><div class="em tcload">جارٍ التحميل…</div></div>');
    try { await SV.fonts() } catch (e) { TC.setV(`<div class="em bad">⛔ ${h(e.message)}</div>`) }
  };
  act.sub = b => { S.sub = b.dataset.k; S.q = ''; S.cat = ''; S.showArch = false; TC.V.dz() };
  TD.rerender = () => (TC.V[TC.S.view] || TC.V.dz)();
  TD.setSub = k => { S.sub = (k === 'prod' || k === 'exp') ? 'tpls' : k; if (!['fed', 'part', 'dsn'].includes(TC.S.view)) TC.S.view = 'dsn'; if (document.getElementById('tcx')) TCX.render() };
  const put = html => { const v = $('#tdv'); if (v) v.innerHTML = html };

  /* ---------- أدوات صور ---------- */
  async function thumbOf(src, maxW, type = 'image/jpeg') {
    const w0 = src.width, h0 = src.height, k = Math.min(1, maxW / w0), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w0 * k)); c.height = Math.max(1, Math.round(h0 * k));
    const x = c.getContext('2d'); if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height) } x.drawImage(src, 0, 0, c.width, c.height); return c.toDataURL(type, 0.8);
  }
  TD.thumbOf = thumbOf;
  async function readImage(file) {
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error(`«${file.name}»: الصيغة غير مدعومة (المسموح PNG وJPG وWEBP وPDF)`);
    if (file.size > MAXF) throw new Error(`«${file.name}»: الحجم ${TC.fmtBytes(file.size)} يتجاوز 10MB`);
    let bm; try { bm = await createImageBitmap(file) } catch (e) { throw new Error(`«${file.name}»: الصورة تالفة أو غير قابلة للقراءة`) }
    return bm;
  }
  let pdfLib = null;
  TD.pdfjs = async () => { if (!pdfLib) { pdfLib = await import('/vendor/pdfjs/pdf.min.mjs'); pdfLib.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs' } return pdfLib };
  async function openPdf(file) {
    if (file.size > 40 * 1024 * 1024) throw new Error('ملف PDF كبير جدًا (الحد 40MB)');
    const lib = await TD.pdfjs(); try { return await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise } catch (e) { throw new Error('تعذر فتح ملف PDF (قد يكون تالفًا أو محميًا بكلمة مرور)') }
  }
  async function renderPage(pdf, n, longSide) {
    const pg = await pdf.getPage(n), v1 = pg.getViewport({ scale: 1 }), k = longSide / Math.max(v1.width, v1.height), vp = pg.getViewport({ scale: k });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: x, viewport: vp, canvas: c, background: 'rgb(255,255,255)' }).promise; return c;
  }
  /* صفحة PDF → ملف صورة جاهز للرفع (PNG أو JPEG عالي الجودة إن كبر الحجم) مع إبقاء أقصى جودة ضمن حد الرفع */
  async function pageToFile(pdf, n) {
    let side = 3508;
    for (let i = 0; i < 4; i++) {
      const c = await renderPage(pdf, n, side); let b = await TD.blob(c, 'png');
      if (b.size > 9.2 * 1024 * 1024) b = await TD.blob(c, 'jpg', 0.95);
      if (b.size <= 9.2 * 1024 * 1024) return { blob: b, canvas: c, mime: b.type };
      side = Math.round(side * 0.8);
    }
    throw new Error('تعذر ضغط الصفحة تحت حد 10MB');
  }

  /* ---------- مدير التصنيفات ---------- */
  function catManager(scope) {
    const draw = () => `<div id="cm_list">${S.cats[scope].map(c => `<div class="tcoff"><input value="${h(c.name)}" data-id="${c.id}" class="cm_n" style="flex:1"><button class="btn" type="button" data-td="cat-save" data-id="${c.id}">حفظ الاسم</button><button class="btn dg" type="button" data-td="cat-del" data-id="${c.id}">حذف</button></div>`).join('') || '<div class="em">لا توجد تصنيفات</div>'}</div><div class="bar"><input id="cm_new" placeholder="اسم تصنيف جديد" style="flex:1"><button class="btn pr" type="button" data-td="cat-add">+ إضافة</button></div>`;
    const m = TC.modal({ title: scope === 'model' ? 'تصنيفات نماذج الشهادات' : 'تصنيفات الموارد', html: draw(), onClose: () => TD.rerender() });
    const redraw = async () => { await need.cats(true); m.body.innerHTML = draw() };
    TD._cm = { scope, redraw, m };
  }
  act['cat-add'] = async () => { const n = $('#cm_new').value; try { await TC.api('POST', '/d/categories', { scope: TD._cm.scope, name: n }); await TD._cm.redraw() } catch (e) { err(e) } };
  act['cat-save'] = async b => { const i = b.parentNode.querySelector('.cm_n'); try { await TC.api('PUT', '/d/categories/' + b.dataset.id, { name: i.value }); TC.toast('تم حفظ الاسم'); await TD._cm.redraw() } catch (e) { err(e) } };
  act['cat-del'] = async b => { if (!await TC.confirm('حذف هذا التصنيف؟ (لا يُحذف إن كانت فيه عناصر)', { danger: true, ok: 'حذف' })) return; try { await TC.api('DELETE', '/d/categories/' + b.dataset.id); await TD._cm.redraw() } catch (e) { err(e) } };
  act['cats-model'] = () => catManager('model'); act['cats-lib'] = () => catManager('lib');

  /* ---------- بطاقات الأصول (نماذج/موارد) ---------- */
  const catSelect = (scope, v, id = 'cat', all = false, x = '') => sel(id, [...(all ? [['', 'كل التصنيفات']] : (scope === 'model' ? [['', '— اختر —']] : [['', 'بدون تصنيف']])), ...S.cats[scope].map(c => [c.id, c.name])], v, x);
  function blobUrl(id) { return TC.fetchBlob('/d/blob/' + id).then(b => URL.createObjectURL(b)) }
  TD.blobUrl = blobUrl;
  function assetCard(a, scope, used) {
    const lib = scope === 'lib';
    return `<div class="tcgi tdcard" data-id="${a.id}"><div class="tdth ${lib ? 'chk' : ''}">${a.thumb ? `<img src="${a.thumb}" alt="${h(a.name)}" loading="lazy">` : '<i>لا معاينة</i>'}</div>
      <b>${h(a.name)}</b>${lib ? '' : `<small>${kindBadge(a.kind)}${a.archived ? ' <span class="tcb">مؤرشف</span>' : ''}</small>`}<small>${h(catName(lib ? 'lib' : 'model', a.cat))} · ${a.w}×${a.h} · ${TC.fmtBytes(a.size)}${a.source && a.source.type === 'pdf' ? ` · PDF ص${a.source.page}` : ''}</small><small>${used ? `مرتبط بـ ${used} قالب` : 'غير مستعمل'}</small>
      <div class="ac">${B('معاينة', 'a-view', '', `data-id="${a.id}" data-s="${scope}"`)}${a.archived ? B('استرجاع', 'a-rest', 'pr', `data-id="${a.id}"`) : B('تعديل', 'a-edit', '', `data-id="${a.id}" data-s="${scope}"`)}${a.archived ? '' : B('استبدال', 'a-repl', '', `data-id="${a.id}" data-s="${scope}"`)}${scope === 'model' && !a.archived ? (a.kind ? B('تصميم جديد', 'a-new', 'pr', `data-id="${a.id}"`) : B('تحديد النوع', 'a-kind', 'pr', `data-id="${a.id}"`)) : ''}${scope === 'model' && !a.archived ? B('أرشفة', 'a-arch', '', `data-id="${a.id}"`) : ''}${B('حذف', 'a-del', 'dg', `data-id="${a.id}" data-s="${scope}"`)}</div></div>`;
  }
  const useCount = async (field) => { const d = await need.designs(); const m = {}; for (const x of d) { /* العدّ من القائمة المختصرة غير ممكن للمكتبة: نقرأ الخرائط عند الطلب */ } return m };
  void useCount;
  async function usage() {
    const ds = await need.designs(true), bg = {}, lib = {};
    for (const d of ds) bg[d.bg] = (bg[d.bg] || 0) + 1;
    // استعمال الموارد: يحتاج وثائق القوالب (تُجلب عند الحاجة فقط للمكتبة)
    return { bg, lib };
  }
  async function libUsage() {
    const ds = await need.designs(); const out = {};
    await Promise.all(ds.map(async d => { try { const f = (await TC.api('GET', '/d/designs/' + d.id)).item; for (const it of f.doc.items) if (it.type === 'image') (out[it.lib] = out[it.lib] || new Set()).add(d.id) } catch (e) { } }));
    return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.size]));
  }

  /* ---------- نماذج الشهادات ---------- */
  SV.models = async () => {
    const [bgs, , u] = await Promise.all([need.bgs(true), need.cats(), usage()]);
    const K = S.kind, arch = !!S.showArch, q = S.q.toLowerCase(), nArch = bgs.filter(b => b.archived && (!K || b.kind === K)).length;
    const list = bgs.filter(b => (!K || b.kind === K) && !!b.archived === arch && (!S.cat || b.cat === S.cat) && (!q || b.name.toLowerCase().includes(q)));
    const loose = K && !arch ? bgs.filter(b => !b.kind && !b.archived) : [];
    put(`<div class="bar noprint">${arch ? '' : B('+ رفع نموذج جديد (PDF / صورة)', 'm-up', 'pr')}${B('إدارة التصنيفات', 'cats-model')}${arch ? B('← النماذج الحالية', 'm-arch-toggle', 'pr') : B(`النماذج المؤرشفة (${nArch})`, 'm-arch-toggle')}${K === 'federal' && !arch ? B('أرشفة كل نماذج هذا القسم', 'm-arch-all', 'dg') : ''}<label>التصنيف${catSelect('model', S.cat, 'f_cat', true, 'data-tdc="f-cat"')}</label><label style="flex:1">بحث<input id="f_q" value="${h(S.q)}" data-tdi="f-q" placeholder="اسم النموذج…"></label></div>
      <p class="tcnote">${arch ? 'النماذج المؤرشفة محفوظة ولا تظهر في التصميم الجديد، وتبقى الشهادات الصادرة منها سليمة. يمكنك استرجاع أي نموذج.' : `النماذج تُحفظ <b>كما هي دون أي تعديل</b> وتُستعمل خلفية ثابتة؛ كل النصوص والشعارات تُضاف فوقها من المحرر. ${K ? `هذا القسم مخصص لنماذج <b>${KIND_AR[K]}</b> وتصاميمها فقط، ولا تُصدر منه شهادات أشخاص: الإصدار يتم داخل الدفعة.` : ''} ارفع PDF أو PNG أو JPG أو WEBP (حتى 10MB للصورة).`}</p>
      ${loose.length ? `<div class="tcwarn"><b>⚠ ${loose.length} نموذج بلا نوع</b> (رُفعت قبل إضافة الأنواع). حدّد نوع كل نموذج منها حتى يظهر في قسمه: ${loose.map(b => `${h(b.name)} ${B('تحديد النوع', 'a-kind', '', `data-id="${b.id}"`)}`).join(' · ')}</div>` : ''}
      <div class="tcgal tdgal">${list.map(b => assetCard(b, 'model', u.bg[b.id])).join('') || `<div class="em" style="grid-column:1/-1">${bgs.length ? 'لا نماذج هنا' : 'لم تُرفع نماذج بعد. اضغط «رفع نموذج جديد» وابدأ بنموذجك الأول.'}</div>`}</div>`);
    hydrate();
  };
  act['m-arch-toggle'] = () => { S.showArch = !S.showArch; TD.rerender() };
  act['m-arch-all'] = async () => {
    const bgs = await need.bgs(true), ds = await need.designs(true), m = bgs.filter(b => b.kind === 'federal' && !b.archived), dn = ds.filter(d => m.some(b => b.id === d.bg)).length;
    if (!m.length) return TC.toast('لا توجد نماذج حالية في قسم الاتحادية');
    if (!await TC.confirm(`سيتم إخفاء <b>${m.length}</b> نموذج و<b>${dn}</b> تصميم من قسم شهادات الاتحادية.<br>لن يُحذف أي شيء: الأشخاص والدفعات والمشاركات والشهادات الصادرة والأرشيف تبقى كما هي، ويمكنك استرجاع أي نموذج لاحقًا من «النماذج المؤرشفة». متابعة؟`, { danger: true, ok: 'أرشفة نماذج الاتحادية' })) return;
    try { const r = await TC.api('POST', '/d/backgrounds/archive', { kind: 'federal', confirm: true }); S.bgs = S.designs = null; TC.toast(`تمت أرشفة ${r.models} نموذج و${r.designs} تصميم`); TD.rerender() } catch (e) { err(e) }
  };
  act['a-arch'] = async b => { const a = S.bgs.find(x => x.id === b.dataset.id); if (!await TC.confirm(`أرشفة النموذج «${h(a.name)}» وتصاميمه؟ لا يُحذف شيء ويمكن استرجاعه.`, { ok: 'أرشفة' })) return; try { await TC.api('POST', '/d/backgrounds/archive', { ids: [a.id], confirm: true }); S.bgs = S.designs = null; TC.toast('تمت الأرشفة'); TD.rerender() } catch (e) { err(e) } };
  act['a-rest'] = async b => { try { await TC.api('POST', `/d/backgrounds/${b.dataset.id}/restore`); S.bgs = S.designs = null; TC.toast('تم الاسترجاع'); TD.rerender() } catch (e) { err(e) } };
  act['a-kind'] = b => {
    const a = S.bgs.find(x => x.id === b.dataset.id);
    TC.modal({ title: 'تحديد نوع النموذج', html: fld('نوع الشهادة', sel('ak_k', [['', '— اختر —'], ['participation', 'شهادة المشاركة'], ['federal', 'شهادة الاتحادية']], a.kind || '')), buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => { const k = $('#ak_k').value; if (!k) { TC.toast('اختر النوع'); return false } try { await TC.api('PUT', '/d/backgrounds/' + a.id, { kind: k }); S.bgs = null; TC.toast('تم الحفظ'); TD.rerender() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }] });
  };
  chg['f-cat'] = b => { S.cat = b.value; TC.V.dz() };
  chg['f-q'] = TC.debounce ? TC.debounce(b => { S.q = b.value; const p = b.selectionStart; TC.V.dz().then(() => { const i = $('#f_q'); if (i) { i.focus(); i.setSelectionRange(p, p) } }) }, 350) : (b => { S.q = b.value });
  function hydrate() { /* مكان لتحسينات لاحقة */ }

  /* نافذة رفع نموذج (PDF متعدد الصفحات أو صورة) */
  async function uploadModal(replaceId, scope = 'model') {
    await need.cats(); const cur = replaceId ? (S[scope === 'model' ? 'bgs' : 'lib'].find(x => x.id === replaceId)) : null;
    const st = { pdf: null, file: null, pages: new Set([1]) };
    const m = TC.modal({
      title: replaceId ? `استبدال: ${cur.name}` : (scope === 'model' ? 'رفع نموذج شهادة' : 'رفع موارد'), wide: true, xl: scope === 'model',
      html: `<div class="g2">${fld(replaceId ? 'الملف الجديد' : (scope === 'model' ? 'الملف (PDF / PNG / JPG / WEBP)' : 'الملفات (يمكن اختيار عدة صور)'), `<input type="file" id="up_f" accept="${scope === 'model' ? '.pdf,application/pdf,' : ''}.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp" ${scope === 'lib' && !replaceId ? 'multiple' : ''}>`)}
      ${replaceId ? '' : fld('الاسم', '<input id="up_n" placeholder="يُملأ من اسم الملف">')}${replaceId ? '' : fld('التصنيف' + (scope === 'model' && !S.kind ? ' *' : ''), catSelect(scope, S.cat, 'up_c'))}${replaceId || scope !== 'model' || !S.kind ? '' : fld('نوع النموذج', `<input value="${KIND_AR[S.kind]}" disabled>`)}</div>
      <div id="up_info" class="tcnote"></div><div id="up_pages" class="tcgal tcgal2 tdpages"></div>`,
      buttons: [{ t: replaceId ? 'استبدال' : 'رفع وحفظ', cls: 'pr', fn: go }, { t: 'إلغاء' }]
    });
    const info = $('#up_info', m.el), pagesEl = $('#up_pages', m.el);
    $('#up_f', m.el).onchange = async e => {
      const files = [...e.target.files]; st.files = files; st.pdf = null; pagesEl.innerHTML = ''; info.textContent = '';
      if (!files.length) return; const f = files[0]; if (!$('#up_n', m.el).value && files.length === 1) $('#up_n', m.el).value = baseName(f.name);
      if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) {
        if (scope !== 'model') { info.textContent = 'ملفات PDF تُرفع من «نماذج الشهادات» فقط'; st.files = []; return }
        info.textContent = 'جارٍ قراءة ملف PDF…'; try {
          st.pdf = await openPdf(f); const n = st.pdf.numPages; st.pages = new Set([1]); info.textContent = `عدد الصفحات: ${n}. اختر الصفحة (أو الصفحات) المطلوبة — كل صفحة تصبح نموذجًا مستقلًا.`;
          const show = Math.min(n, 40); for (let i = 1; i <= show; i++) { const d = document.createElement('label'); d.className = 'tcgi tdpg'; d.innerHTML = `<canvas></canvas><span><input type="checkbox" data-p="${i}" ${i === 1 ? 'checked' : ''}> الصفحة ${i}</span>`; pagesEl.appendChild(d); d.querySelector('input').onchange = ev => { ev.target.checked ? st.pages.add(i) : st.pages.delete(i) }; renderPage(st.pdf, i, 420).then(c => { const t = d.querySelector('canvas'); t.width = c.width; t.height = c.height; t.getContext('2d').drawImage(c, 0, 0) }) }
          if (n > show) info.textContent += ` (تُعرض أول ${show} صفحة فقط)`;
          if (replaceId) pagesEl.querySelectorAll('input').forEach(i => i.onchange = ev => { st.pages = new Set(ev.target.checked ? [+ev.target.dataset.p] : []); pagesEl.querySelectorAll('input').forEach(x => { if (x !== ev.target) x.checked = false }) });
        } catch (x) { info.innerHTML = `<span class="bad">⛔ ${h(x.message)}</span>` }
      } else if (files.length === 1) { try { const bm = await readImage(f); info.textContent = `${bm.width}×${bm.height} بكسل — ${TC.fmtBytes(f.size)}`; const c = document.createElement('div'); c.className = 'tcimg'; const u = URL.createObjectURL(f); c.innerHTML = `<img src="${u}" style="max-height:240px">`; pagesEl.innerHTML = ''; pagesEl.appendChild(c); bm.close() } catch (x) { info.innerHTML = `<span class="bad">⛔ ${h(x.message)}</span>` } }
      else info.textContent = `${files.length} ملفات جاهزة للرفع`;
    };
    async function go() {
      const files = st.files || []; if (!files.length) { TC.toast('اختر ملفًا أولًا'); return false }
      const cat = replaceId ? undefined : $('#up_c', m.el).value, nm = replaceId ? '' : $('#up_n', m.el).value.trim();
      if (!replaceId && scope === 'model' && !cat && !S.kind) { TC.toast('اختر تصنيف النموذج'); return false }
      const pr = TC.progress('جارٍ الرفع…'); let done = 0, fail = [];
      try {
        const jobs = [];
        if (st.pdf) { const pages = [...st.pages].sort((a, b) => a - b); if (!pages.length) { pr.close(); TC.toast('اختر صفحة واحدة على الأقل'); return false } for (const p of pages) jobs.push({ pdf: true, p }) }
        else for (const f of files) jobs.push({ f });
        for (const j of jobs) {
          pr.set(done, jobs.length, `${done + 1} / ${jobs.length}`);
          try {
            let blob, bw, bh, thumb, source, mime;
            if (j.pdf) { const r = await pageToFile(st.pdf, j.p); blob = r.blob; bw = r.canvas.width; bh = r.canvas.height; thumb = await thumbOf(r.canvas, 480); source = { type: 'pdf', file: files[0].name, page: j.p } }
            else { const bm = await readImage(j.f); blob = j.f; bw = bm.width; bh = bm.height; thumb = await thumbOf(bm, scope === 'lib' ? 240 : 480, scope === 'lib' ? 'image/png' : 'image/jpeg'); bm.close(); source = { type: 'img', file: j.f.name } }
            const data = await fileB64(blob), body = { data, w: bw, h: bh, thumb };
            if (replaceId) await TC.api('POST', `/d/${scope === 'model' ? 'backgrounds' : 'library'}/${replaceId}/replace`, body);
            else { const multi = jobs.length > 1; const name = j.pdf ? (nm || baseName(files[0].name)) + (st.pdf.numPages > 1 ? ` – ص${j.p}` : '') : (multi || !nm ? baseName(j.f.name) : nm); await TC.api('POST', `/d/${scope === 'model' ? 'backgrounds' : 'library'}`, { ...body, name, cat, source, ...(scope === 'model' && S.kind ? { kind: S.kind } : {}) }) }
            done++;
          } catch (x) { fail.push(x.message) }
        }
      } finally { pr.close() }
      if (fail.length) TC.toast('⛔ ' + fail.join(' | ')); else TC.toast(`تم رفع ${done} ملف`);
      if (done) { S.bgs = S.lib = null; TD.rerender() } return !!fail.length && !done ? false : undefined;
    }
  }
  act['m-up'] = () => uploadModal(null, 'model');
  act['l-up'] = () => uploadModal(null, 'lib');
  act['a-repl'] = b => uploadModal(b.dataset.id, b.dataset.s);
  act['a-view'] = async b => {
    const sc = b.dataset.s, a = (sc === 'model' ? S.bgs : S.lib).find(x => x.id === b.dataset.id); let u;
    const m = TC.modal({ title: h(a.name), wide: true, xl: true, html: `<div class="tcimg tdbig ${sc === 'lib' ? '' : 'plain'}"><span class="em">جارٍ التحميل…</span></div><p class="tcnote">${a.w}×${a.h} بكسل · ${TC.fmtBytes(a.size)} · ${h(a.mime)}</p>`, onClose: () => u && URL.revokeObjectURL(u) });
    try { u = await blobUrl(a.blob); m.$('.tdbig').innerHTML = `<img src="${u}" alt="">` } catch (e) { m.$('.tdbig').innerHTML = `<span class="bad">⛔ ${h(e.message)}</span>` }
  };
  act['a-edit'] = b => {
    const sc = b.dataset.s, a = (sc === 'model' ? S.bgs : S.lib).find(x => x.id === b.dataset.id);
    TC.modal({ title: 'تعديل الاسم والتصنيف', html: `<div class="g2">${fld('الاسم', `<input id="ed_n" value="${h(a.name)}">`)}${fld('التصنيف', catSelect(sc, a.cat, 'ed_c'))}</div>`, buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => { try { await TC.api('PUT', `/d/${sc === 'model' ? 'backgrounds' : 'library'}/${a.id}`, { name: $('#ed_n').value, cat: $('#ed_c').value }); S.bgs = S.lib = null; TC.toast('تم الحفظ'); TD.rerender() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }] });
  };
  act['a-del'] = async b => {
    const sc = b.dataset.s, a = (sc === 'model' ? S.bgs : S.lib).find(x => x.id === b.dataset.id);
    if (!await TC.confirm(`حذف «${h(a.name)}» نهائيًا؟ لا يمكن حذفه إن كانت قوالب مرتبطة به.`, { danger: true, ok: 'حذف' })) return;
    try { await TC.api('DELETE', `/d/${sc === 'model' ? 'backgrounds' : 'library'}/${a.id}`); S.bgs = S.lib = null; TC.toast('تم الحذف'); TD.rerender() } catch (e) { err(e) }
  };
  act['a-new'] = b => newDesign(b.dataset.id);
  async function newDesign(bgId) {
    const bg = (await need.bgs()).find(x => x.id === bgId); if (bg.archived) return TC.toast('هذا النموذج مؤرشف. استرجعه أولًا.');
    TC.modal({ title: 'تصميم جديد على «' + h(bg.name) + '»', html: `<div class="g2">${fld('اسم القالب', `<input id="nd_n" value="${h(bg.name)} — تصميم">`)}${fld('نوع التصميم *', bg.kind ? `<input value="${KIND_AR[bg.kind]}" disabled>` : sel('nd_k', [['', '— اختر النوع —'], ['participation', 'شهادة المشاركة'], ['federal', 'شهادة الاتحادية']], ''))}${fld('التصنيف', catSelect('model', bg.cat, 'nd_c'))}</div><p class="tcnote">نوع التصميم إلزامي: يُحفظ ضمن تصاميم هذا النوع ولا يُعتمد في الدفعة إلا لشهادة من النوع نفسه.</p>`, buttons: [{ t: 'فتح المحرر', cls: 'pr', fn: () => { const name = $('#nd_n').value.trim(); if (!name) { TC.toast('اكتب اسم القالب'); return false } const kind = bg.kind || ($('#nd_k') && $('#nd_k').value); if (!kind) { TC.toast('حدّد نوع التصميم'); return false } TD.openEditor({ bgId, name, cat: $('#nd_c').value, kind }) } }, { t: 'إلغاء' }] });
  }
  TD.newDesign = newDesign;

  /* ---------- مكتبة الموارد + الخطوط ---------- */
  SV.lib = async () => {
    await need.cats();
    const tabs = '';
    const [lib, u] = await Promise.all([need.lib(true), libUsage()]);
    const q = S.q.toLowerCase(), list = lib.filter(b => (!S.cat || b.cat === S.cat) && (!q || b.name.toLowerCase().includes(q)));
    put(`${tabs}<div class="bar noprint">${B('+ رفع صور (شعار / ختم / توقيع …)', 'l-up', 'pr')}${B('إدارة التصنيفات', 'cats-lib')}<label>التصنيف${catSelect('lib', S.cat, 'f_cat', true, 'data-tdc="f-cat"')}</label><label style="flex:1">بحث بالاسم<input id="f_q" value="${h(S.q)}" data-tdi="f-q"></label></div>
      <p class="tcnote">ارفع كل شعار أو ختم أو توقيع <b>مرة واحدة</b> (يُفضَّل PNG بخلفية شفافة) ثم أدرجه في أي تصميم من المحرر.</p>
      <div class="tcgal tdgal tdlib">${list.map(b => assetCard(b, 'lib', u[b.id])).join('') || `<div class="em" style="grid-column:1/-1">${lib.length ? 'لا نتائج مطابقة' : 'المكتبة فارغة. ارفع أول شعار أو ختم.'}</div>`}</div>`);
  };
  act.libtab = b => { S.libTab = b.dataset.k; S.q = ''; S.cat = ''; TC.V.dz() };
  /* ---------- إدارة الخطوط (المكتبة المركزية) ---------- */
  const FCATS = [['', 'كل التصنيفات'], ...TD.FCATS], FCAT = Object.fromEntries(FCATS);
  const SMP_AR = 'شهادة مشاركة — أحمد بن محمد ١٢٣٤٥ — 0123456789', SMP_FR = 'Certificat de participation — Éric Élodie Çà ôù';
  SV.fonts = async () => {
    const qs = new URLSearchParams(); if (S.fq) qs.set('q', S.fq); if (S.fcat) qs.set('category', S.fcat);
    const r = await TC.api('GET', '/d/fonts?' + qs); S.fonts = null; const all = (await need.fonts(true)); const items = r.items;
    const fam = new Map(); for (const f of items) { if (!fam.has(f.family)) fam.set(f.family, []); fam.get(f.family).push(f) }
    const cards = [...fam.entries()].map(([name, fs]) => `<div class="card tdfont"><h4>${h(fs[0].displayName)} <small dir="ltr">${h(name)}</small></h4>${fs.map(f => `<div class="tdfrow"><div class="tdfprev" style="font-family:'${h(f.family)}';font-weight:${f.weight};font-style:${f.style}"><div dir="rtl" lang="ar">${SMP_AR}</div><div dir="ltr" lang="fr">${SMP_FR}</div></div><div class="tdfmeta"><span class="tcb">${f.weight}${f.style === 'italic' ? ' مائل' : ''}</span> <span class="tcb">${f.ext.toUpperCase()}</span> <span class="tcb ${f.category === 'arabic' || f.category === 'multi' ? 'ok' : ''}">${FCAT[f.category] || 'غير مصنف'}</span> <small>${TC.fmtBytes(f.size)}</small><br><small>${f.designs || f.issued ? `مستعمل في ${f.designs} تصميم و${f.issued} نسخة أرشيفية` : 'غير مستعمل'}</small><div class="ac">${B('تعديل', 'f-edit', '', `data-id="${f.id}"`)}${B('حذف', 'f-del', 'dg', `data-id="${f.id}"`)}</div></div></div>`).join('')}</div>`).join('');
    const bc = S.fbcat || '', catName = c => (TD.FCATS.find(x => x[0] === c) || [])[1];
    const bi = TD.FONTS.filter(f => !bc || (f.c || []).includes(bc)).map(f => `<tr data-fontrow="${h(f.n)}"><td data-l="الخط"><b dir="ltr">${h(f.n)}</b><br><small>${(f.c || []).map(catName).filter(Boolean).join(' · ')}</small></td><td data-l="النوع">${f.ar ? 'عربي' : 'لاتيني'} · ${f.g ? 'Google Fonts' : 'خط نظام'}</td><td data-l="معاينة" class="tdcat-prev" style="font-family:${TD.fontCss(f.n).replace(/"/g, "'")}">${SMP_AR} — ${SMP_FR}</td></tr>`).join('') || '<tr><td colspan="3" class="em">لا توجد خطوط مدمجة في هذا التصنيف. ارفع ملف خط من هذا النوع (مثل خط ثلث) إلى المكتبة.</td></tr>';
    const chips = `<div class="tdfcat">${[['', 'الكل'], ...TD.FCATS].map(([k, t]) => `<button type="button" class="btn ${bc === k ? 'on' : ''}" data-td="f-bcat" data-k="${k}">${t}</button>`).join('')}</div>`;
    const rsv = TD.RESERVED.map(r => { const have = TD.fonts.reserved(r.rx); return `<div class="tdrsv ${have.length ? 'ok' : ''}"><div><b dir="ltr">${h(r.title)}</b><br><small>${have.length ? '✓ مرفوع: ' + have.map(x => '<bdi>' + h(x) + '</bdi>').join('، ') : '⚠ غير مرفوع بعد — ' + h(r.hint) + ' لا يُستبدل بخط آخر ولا يُعرض خط بديل باسمه.'}</small></div>${B(have.length ? '＋ رفع وزن إضافي' : '⬆ رفع الملفات', 'f-up', 'pr', `data-pre="${r.key}"`)}</div>` }).join('');
    void all;
    TC.setV(`<div class="bar noprint">${B('+ رفع خط (TTF / OTF / WOFF / WOFF2)', 'f-up', 'pr')}<label>التصنيف<select data-tdc="f-fcat">${FCATS.map(([k, t]) => `<option value="${k}" ${S.fcat === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label style="flex:1">بحث بالاسم<input id="f_fq" value="${h(S.fq)}" data-tdi="f-fq" placeholder="اسم الخط…"></label></div>
      <h4 style="margin:8px 0 2px">خطوط مطلوبة تُرفع يدويًا</h4>${rsv}
      <p class="tcnote">مكتبة مركزية: أضف الخط <b>مرة واحدة</b> فيتاح لكل التصاميم والدفعات. الخطوط المرفوعة تُحفظ في المشروع وتعمل دون اتصال، وتُحفظ نسخة منها مع كل شهادة صادرة فلا يتأثر الأرشيف بأي تغيير لاحق.</p>
      ${cards || `<div class="em">${S.fq || S.fcat ? 'لا نتائج مطابقة' : 'لم تُرفع خطوط بعد. ارفع أول خط (يُنصح برفع الخطوط العربية الرسمية التي تستعملها).'}</div>`}
      <details class="card" style="margin-top:14px" ${bc ? 'open' : ''}><summary><b>الخطوط المدمجة (${TD.FONTS.length})</b> — من Google Fonts، تتطلب اتصالًا بالإنترنت وغير محفوظة في الأرشيف؛ يُنصح برفع نسخة من الخط المستعمل فعليًا</summary>${chips}<div class="tw rtw"><table class="rt"><tr><th>الخط</th><th>النوع</th><th>معاينة</th></tr>${bi}</table></div></details>`);
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { TD.fonts.link(en.target.dataset.fontrow); io.unobserve(en.target) } }), { rootMargin: '200px' }); document.querySelectorAll('[data-fontrow]').forEach(r => io.observe(r)) }
    else document.querySelectorAll('[data-fontrow]').forEach(r => TD.fonts.link(r.dataset.fontrow));
  };
  act['f-bcat'] = b => { S.fbcat = b.dataset.k; TC.V.fonts() };
  chg['f-fcat'] = b => { S.fcat = b.value; TC.V.fonts() };
  chg['f-fq'] = TC.debounce(b => { S.fq = b.value; const p = b.selectionStart; TC.V.fonts().then(() => { const i = $('#f_fq'); if (i) { i.focus(); i.setSelectionRange(p, p) } }) }, 350);
  act['f-up'] = btn => {
    const pre = btn && btn.dataset && btn.dataset.pre ? TD.RESERVED.find(r => r.key === btn.dataset.pre) : null;
    const m = TC.modal({
      title: pre ? 'رفع ملفات ' + pre.title : 'رفع خط جديد', html: `<div class="g2">${fld('ملف الخط (TTF / OTF / WOFF / WOFF2) — يمكن اختيار عدة ملفات دفعة واحدة', '<input type="file" id="fu_f" accept=".ttf,.otf,.woff,.woff2" multiple>')}${fld('اسم العرض (اختياري)', `<input id="fu_d" placeholder="مثال: خط الشهادات الرسمي" value="${pre ? h(pre.key === 'sultan' ? 'Sultan' : 'Khalid Art') : ''}">`)}${fld('التصنيف', `<select id="fu_c"><option value="">تلقائي (حسب دعم اللغات)</option>${FCATS.slice(1).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select>`)}</div><details><summary>خيارات متقدمة</summary><div class="g2">${fld('اسم العائلة (يُقرأ من الملف تلقائيًا)', '<input id="fu_n" placeholder="يُترك فارغًا للقراءة من الملف">')}${fld('الوزن (للملف الواحد فقط)', sel('fu_w', [['', 'تلقائي من الملف'], ...TD.WEIGHTS.map(w => [w[0], w[0] + ' ' + w[1]])], ''))}${fld('النمط', sel('fu_s', [['', 'تلقائي'], ['normal', 'عادي'], ['italic', 'مائل']], ''))}</div></details><div id="fu_prev" class="tcnote">${pre ? h(pre.hint) : ''}</div><p class="tcnote">يُفحص كل ملف للتأكد أنه خط حقيقي، ويُمنع تكراره بالمحتوى. الوزن يُقرأ من الملف (Regular / Medium / SemiBold / Bold / ExtraBold / Black). تأكد من أن ترخيص الخط يسمح بالتضمين في المستندات.</p>`,
      buttons: [{ t: 'رفع', cls: 'pr', fn: async () => {
        const files = [...$('#fu_f', m.el).files]; if (!files.length) { TC.toast('اختر ملف الخط'); return false }
        for (const f of files) { if (!/\.(ttf|otf|woff2?)$/i.test(f.name)) { TC.toast('المسموح TTF وOTF وWOFF وWOFF2 فقط: ' + f.name); return false } if (f.size > MAXF) { TC.toast('حجم الخط يتجاوز 10MB: ' + f.name); return false } }
        const one = files.length === 1, okL = [], bad = [], pr = TC.progress(`رفع ${files.length} ملف…`);
        try {
          for (const f of files) {
            const body = { data: await fileB64(f), displayName: $('#fu_d', m.el).value, category: $('#fu_c', m.el).value, family: $('#fu_n', m.el).value };
            if (one && $('#fu_w', m.el).value) body.weight = +$('#fu_w', m.el).value; if ($('#fu_s', m.el).value) body.style = $('#fu_s', m.el).value;
            try { const r = await TC.api('POST', '/d/fonts', body); okL.push(`${r.item.family} ${r.item.weight}${r.detected.ar ? ' ✓عربي' : ' (بلا عربية)'}`) } catch (e) { bad.push(f.name + ': ' + e.message) }
          }
        } finally { pr.close() }
        S.fonts = null; TD._fontDone = null;
        if (!okL.length) { TC.toast(bad[0] || 'تعذر رفع الخط'); return false }
        TC.toast(`تم رفع ${okL.length} من ${files.length}` + (bad.length ? ` — تعذر ${bad.length}` : '')); if (bad.length) TC.modal({ title: 'ملفات لم تُرفع', html: `<ul class="tcnote">${bad.map(x => `<li>${h(x)}</li>`).join('')}</ul>` });
        TC.V.fonts();
      } }, { t: 'إلغاء' }]
    });
  };
  act['f-edit'] = b => {
    const f = (S.fonts || []).find(x => x.id === b.dataset.id); if (!f) return TC.V.fonts();
    TC.modal({ title: 'تعديل الخط', html: `<div class="g2">${fld('اسم العرض', `<input id="fe_d" value="${h(f.displayName)}">`)}${fld('التصنيف', `<select id="fe_c"><option value="">غير مصنف</option>${FCATS.slice(1).map(([k, t]) => `<option value="${k}" ${f.category === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}</div><p class="tcnote">اسم العائلة (<bdi>${h(f.family)}</bdi>) والوزن ثابتان لأن التصاميم تشير إليهما.</p>`, buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => { try { await TC.api('PUT', '/d/fonts/' + f.id, { displayName: $('#fe_d').value, category: $('#fe_c').value }); S.fonts = null; TD._fontDone = null; TC.toast('تم الحفظ'); TC.V.fonts() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }] });
  };
  act['f-del'] = async b => { if (!await TC.confirm('حذف هذا الخط؟ (يُمنع إن كان مستعملًا في تصميم أو في شهادات مؤرشفة)', { danger: true, ok: 'حذف' })) return; try { await TC.api('DELETE', '/d/fonts/' + b.dataset.id); S.fonts = null; TC.toast('تم الحذف'); TC.V.fonts() } catch (e) { err(e) } };

  /* ---------- إدارة المتغيرات ---------- */
  const PF = [['ar', 'الاسم واللقب (عربي)'], ['en', 'الاسم واللقب (لاتيني)'], ['dob', 'تاريخ الميلاد'], ['pob', 'مكان الميلاد'], ['dobEn', 'تاريخ الميلاد (لاتيني)'], ['pobEn', 'مكان الميلاد (لاتيني)'], ['notes', 'ملاحظات']];
  const PRF = [['name', 'اسم الدفعة / النشاط'], ['type', 'نوع التكوين'], ['level', 'المستوى'], ['session', 'رقم التجمع'], ['start', 'تاريخ البداية'], ['end', 'تاريخ النهاية'], ['place', 'المكان']];
  const OFF = [['president', 'رئيس الرابطة'], ['dtw', 'المدير التقني الولائي'], ['dtr', 'المدير التقني الجهوي']];
  const SRC = [['person', 'بيانات الشخص (قاعدة الأشخاص)'], ['promotion', 'بيانات الدفعة / النشاط'], ['issue', 'بيانات الإصدار (التاريخ / الرقم)'], ['official', 'اسم مسؤول (المنصب الفعّال)'], ['constant', 'قيمة ثابتة (مثل اسم الاتحادية)']];
  const srcLabel = s => { const t = SRC.find(x => x[0] === s.type)[1].split(' (')[0]; if (s.type === 'constant') return `${t}: ${s.value}`; const m = { person: PF, promotion: PRF, official: OFF, issue: [['date', 'تاريخ الإصدار'], ['number', 'رقم الشهادة']] }[s.type]; const f = (m.find(x => x[0] === s.field) || [])[1] || (s.field.startsWith('extra.') ? 'حقل إضافي: ' + s.field.slice(6) : s.field); return `${t} ← ${f}` };
  TD.officialNames = async () => { const os = await TC.needOfficials(); const o = {}; for (const p of ['president', 'dtw', 'dtr']) { const x = os.find(y => y.position === p && y.active); o[p] = x ? x.name : '' } return o };
  TD.ctx = async (person, promotion, date, number) => ({ person: person || {}, promotion: promotion || {}, issue: { date: date || TC.today(), number: number || '' }, officials: await TD.officialNames() });
  SV.vars = async () => {
    const [vars, persons, promos] = await Promise.all([need.vars(true), TC.needPersons(true), TC.needPromos(true)]);
    const pid = S.vPerson || (persons[0] && persons[0].id) || '', mid = S.vPromo || (promos[0] && promos[0].id) || '';
    const ctx = await TD.ctx(persons.find(x => x.id === pid), promos.find(x => x.id === mid), TC.today(), '');
    put(`<div class="bar noprint">${B('+ متغير جديد', 'v-new', 'pr')}<label>معاينة بشخص${sel('v_p', [['', '— بلا —'], ...persons.map(p => [p.id, p.ar || p.en])], pid, 'data-tdc="v-p"')}</label><label>الدفعة${sel('v_m', [['', '— بلا —'], ...promos.map(p => [p.id, p.name])], mid, 'data-tdc="v-m"')}</label></div>
      <p class="tcnote">المتغير يُكتب في النص بصيغة <bdi dir="ltr">{{اسم_المتغير}}</bdi> ويُستبدل بقيمة كل شخص عند الإنتاج. يمكنك إضافة أي متغير جديد وربطه بحقل من بيانات الشخص أو الدفعة أو الإصدار أو بقيمة ثابتة، أو بحقل إضافي جديد تُدخله في بيانات الأشخاص (مثل رقم التسجيل).</p>
      <div class="tw rtw"><table class="rt"><tr><th>الاسم في النص</th><th>التسمية</th><th>النوع</th><th>المصدر</th><th>القيمة التجريبية</th><th></th></tr>${vars.map(v => `<tr><td data-l="المتغير"><bdi dir="ltr">{{${h(v.key)}}}</bdi>${v.system ? ' <span class="tcb">أساسي</span>' : ''}</td><td data-l="التسمية">${h(v.label)}<br><small>${h(v.desc || '')}</small></td><td data-l="النوع">${{ text: 'نص', date: 'تاريخ', number: 'رقم' }[v.dtype]}</td><td data-l="المصدر">${h(srcLabel(v.src))}</td><td data-l="القيمة"><b>${h(TD.fmtValue(TD.rawValue(v, ctx), v)) || '<span class="tcb">فارغة</span>'}</b></td><td class="ac">${B('تعديل', 'v-edit', '', `data-id="${v.id}"`)}${v.system ? '' : B('حذف', 'v-del', 'dg', `data-id="${v.id}"`)}</td></tr>`).join('')}</table></div>`);
  };
  chg['v-p'] = b => { S.vPerson = b.value; TD.rerender() }; chg['v-m'] = b => { S.vPromo = b.value; TD.rerender() };
  function varForm(v) {
    const nv = !v; v = v || { key: '', label: '', dtype: 'text', src: { type: 'person', field: 'ar' }, desc: '', fmt: { date: 'DD/MM/YYYY', lang: 'ar', digits: 'latin', pad: 0, prefix: '', suffix: '', case: 'none', fallback: '' } };
    const extras = (S.vars || []).filter(x => x.src.type === 'person' && x.src.field.startsWith('extra.')).map(x => x.src.field);
    const fieldOpts = t => ({ person: [...PF, ...[...new Set(extras)].map(e => [e, 'حقل إضافي: ' + e.slice(6)]), ['__new', '+ حقل إضافي جديد…']], promotion: PRF, official: OFF, issue: [['date', 'تاريخ الإصدار'], ['number', 'رقم الشهادة']] }[t] || []);
    const f = v.fmt;
    const m = TC.modal({
      title: nv ? 'متغير جديد' : 'تعديل المتغير', wide: true, html: `<div class="g2">${fld('اسم المتغير (يُكتب في النص)', `<input id="vf_k" dir="auto" value="${h(v.key)}" ${nv ? '' : 'disabled'} placeholder="مثال: رقم_التسجيل">`)}${fld('التسمية المعروضة', `<input id="vf_l" value="${h(v.label)}">`)}
      ${fld('مصدر البيانات', sel('vf_t', SRC, v.src.type))}<div id="vf_fw">${''}</div>
      ${fld('نوع البيانات', sel('vf_d', [['text', 'نص'], ['date', 'تاريخ'], ['number', 'رقم']], v.dtype))}${fld('الوصف', `<input id="vf_s" value="${h(v.desc)}">`)}</div>
      <h4 style="margin:10px 0 4px">طريقة عرض القيمة</h4><div class="g2">
      ${fld('صيغة التاريخ', sel('vf_df', [['DD/MM/YYYY', '15/03/2000'], ['DD-MM-YYYY', '15-03-2000'], ['DD.MM.YYYY', '15.03.2000'], ['YYYY-MM-DD', '2000-03-15'], ['D MMMM YYYY', '15 مارس 2000 (اسم الشهر)'], ['DDMMYYYY', '15032000'], ['MM/DD/YYYY', '03/15/2000']], f.date))}
      ${fld('لغة اسم الشهر', sel('vf_ln', [['ar', 'عربي (جانفي، فيفري…)'], ['fr', 'Français'], ['en', 'English']], f.lang))}
      ${fld('الأرقام', sel('vf_dg', [['latin', 'لاتينية 0123'], ['arabic', 'هندية ٠١٢٣']], f.digits))}${fld('تعبئة أصفار (للأرقام)', `<input id="vf_pd" type="number" min="0" max="12" value="${f.pad}">`)}
      ${fld('نص قبل القيمة', `<input id="vf_pf" value="${h(f.prefix)}">`)}${fld('نص بعد القيمة', `<input id="vf_sf" value="${h(f.suffix)}">`)}
      ${fld('حالة الأحرف', sel('vf_cs', [['none', 'كما هي'], ['upper', 'كبيرة UPPER'], ['lower', 'صغيرة lower'], ['title', 'أول كل كلمة']], f.case))}${fld('قيمة بديلة عند الفراغ', `<input id="vf_fb" value="${h(f.fallback)}">`)}</div><div id="vf_ex" class="tcnote"></div>`,
      buttons: [{ t: 'حفظ', cls: 'pr', fn: save }, { t: 'إلغاء' }]
    });
    const fw = $('#vf_fw', m.el);
    const drawField = () => {
      const t = $('#vf_t', m.el).value;
      if (t === 'constant') fw.innerHTML = fld('القيمة الثابتة', `<input id="vf_c" value="${h(v.src.value || '')}">`);
      else { const cur = v.src.type === t ? v.src.field : fieldOpts(t)[0][0]; fw.innerHTML = fld('الحقل', sel('vf_f', fieldOpts(t), cur)) + `<div id="vf_xw"></div>`; const sf = $('#vf_f', m.el), xw = $('#vf_xw', m.el); const sh = () => { xw.innerHTML = sf.value === '__new' ? fld('اسم الحقل الإضافي الجديد', `<input id="vf_xn" dir="auto" placeholder="مثال: رقم_التسجيل" value="${h(nv ? $('#vf_k', m.el).value : '')}">`) : '' }; sf.onchange = sh; sh() }
    };
    $('#vf_t', m.el).onchange = () => { v = { ...v, src: { type: $('#vf_t', m.el).value, field: '' } }; drawField() }; drawField();
    async function save() {
      const t = $('#vf_t', m.el).value; let src = { type: t };
      if (t === 'constant') src.value = $('#vf_c', m.el).value; else { let fv = $('#vf_f', m.el).value; if (fv === '__new') { const xn = ($('#vf_xn', m.el).value || '').trim(); if (!/^[\p{L}\p{N}_]{1,40}$/u.test(xn)) { TC.toast('اسم الحقل الإضافي: حروف وأرقام وشرطة سفلية فقط'); return false } fv = 'extra.' + xn } src.field = fv }
      const body = { key: $('#vf_k', m.el).value.trim(), label: $('#vf_l', m.el).value, dtype: $('#vf_d', m.el).value, desc: $('#vf_s', m.el).value, src, fmt: { date: $('#vf_df', m.el).value, lang: $('#vf_ln', m.el).value, digits: $('#vf_dg', m.el).value, pad: +$('#vf_pd', m.el).value || 0, prefix: $('#vf_pf', m.el).value, suffix: $('#vf_sf', m.el).value, case: $('#vf_cs', m.el).value, fallback: $('#vf_fb', m.el).value } };
      try { await (nv ? TC.api('POST', '/d/variables', body) : TC.api('PUT', '/d/variables/' + v.id, body)); S.vars = null; TC.toast('تم حفظ المتغير'); TD.rerender() } catch (e) { err(e); return false }
    }
  }
  act['v-new'] = () => varForm(null);
  act['v-edit'] = b => varForm(S.vars.find(x => x.id === b.dataset.id));
  act['v-del'] = async b => { if (!await TC.confirm('حذف هذا المتغير؟ (لا يُحذف إن كان مستعملًا في قالب)', { danger: true, ok: 'حذف' })) return; try { await TC.api('DELETE', '/d/variables/' + b.dataset.id); S.vars = null; TC.toast('تم الحذف'); TD.rerender() } catch (e) { err(e) } };
})();
