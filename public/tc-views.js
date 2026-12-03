/* ============================================================================
 اللجنة الفنية — الواجهة (1): الهيكل والتنقل، الرئيسية، الدفعات والأشخاص، المسؤولون، الإعدادات
============================================================================ */
(function () {
  'use strict';
  const TC = window.TC, h = TC.esc, $ = TC.$, $$ = TC.$$;
  const TCX = window.TCX = {};
  const V = TC.V = {};
  const S = TC.S = { view: 'home', cache: {}, sel: new Set(), promoId: '', ov: {}, q: '' };   // الحالة المشتركة بين الشاشات

  const TABS = [['home', 'الرئيسية'], ['persons', 'الأشخاص'], ['promos', 'الدفعات'], ['fed', 'شهادات الاتحادية'], ['part', 'شهادات المشاركة'], ['dsn', 'تصميم الشهادات'], ['fonts', 'إدارة الخطوط'], ['imp', 'الاستيراد'], ['exp', 'التصدير'], ['arc', 'الأرشيف'], ['off', 'المسؤولون والأختام والشعارات'], ['set', 'الإعدادات']];
  const LEVELS = ['FAF 1', 'FAF 2', 'FAF 3'];
  const btn = (t, a, c = '', x = '') => `<button type="button" class="btn ${c}" onclick="${a}" ${x}>${t}</button>`;
  TC.btn = btn;
  const fld = (label, inner, cls = '') => `<label class="${cls}">${label}${inner}</label>`;
  TC.fld = fld;
  const err = e => TC.toast('⛔ ' + (e && e.message || e));
  TC.err = err;
  const loading = m => `<div class="em tcload">${m || 'جارٍ التحميل…'}</div>`;
  const vbox = () => $('#tcv');
  TC.setV = html => { const b = vbox(); if (b) b.innerHTML = html };

  /* ---------- الهيكل ---------- */
  TCX.page = () => { queueMicrotask(() => TCX.render()); return '<div id="tcx" class="tcx"></div>' };
  TCX.go = v => { S.view = v; TCX.render() };
  TCX.render = async () => {
    const root = $('#tcx'); if (!root) return;
    TC.render.injectFonts();
    root.innerHTML = `<div class="tctabs noprint" role="tablist">${TABS.map(([k, t]) => `<button type="button" role="tab" class="${S.view === k ? 'on' : ''}" onclick="TCX.go('${k}')">${t}</button>`).join('')}</div><div id="tcv">${loading()}</div>`;
    try { await V[S.view]() } catch (e) { TC.setV(`<div class="em bad">⛔ ${h(e.message)}</div>`); if (e.status !== 401) console.error(e) }
  };
  const needSettings = async () => { if (!S.settings) S.settings = (await TC.api('GET', '/settings')).settings; return S.settings };
  const needOfficials = async (f) => { if (!S.officials || f) S.officials = (await TC.api('GET', '/officials')).items; return S.officials };
  const needTpl = async (f) => { if (!S.tplOv || f) S.tplOv = (await TC.api('GET', '/templates')).overrides; return S.tplOv };
  const needPromos = async (f) => { if (!S.promos || f) S.promos = (await TC.api('GET', '/promotions')).items; return S.promos };
  const needPersons = async (f) => { if (!S.persons || f) S.persons = (await TC.api('GET', '/persons')).items; return S.persons };
  Object.assign(TC, { needSettings, needOfficials, needTpl, needPromos, needPersons });
  TC.refreshAll = () => { S.promos = S.persons = null };

  /* ---------- الرئيسية ---------- */
  const ACT = { create: 'إنشاء', update: 'تعديل', delete: 'حذف', issue: 'إصدار', reissue: 'إعادة إصدار', cancel: 'إلغاء', import: 'استيراد', link: 'ربط', unlink: 'إزالة', settings: 'إعدادات', reset: 'استعادة' };
  V.home = async () => {
    const s = await TC.api('GET', '/summary'), c = (v, l, x = '') => `<div class="card ${x}"><b>${v}</b><span>${l}</span></div>`;
    TC.setV(`<div class="cards tccards">${c(s.promotions, 'عدد الدفعات')}${c(s.trainees, 'عدد المتكونين')}${c(s.participation, 'شهادات المشاركة المنتجة')}${c(s.federal, 'شهادات الاتحادية المنتجة')}${c(s.remaining, 'شهادات مشاركة متبقية', s.remaining ? 'cw' : '')}${c(s.lastNumber ? `<bdi>${h(s.lastNumber.number)}</bdi>` : '—', 'آخر رقم شهادة مستعمل')}</div>
    <div class="tcquick noprint">${btn('+ دفعة جديدة', 'TCX.promoForm()', 'pr')}${btn('شهادات المشاركة', "TCX.go('part')")}${btn('شهادات الاتحادية', "TCX.go('fed')")}${btn('استيراد من Excel', "TCX.go('imp')")}${btn('الأرشيف', "TCX.go('arc')")}</div>
    <div class="cat"><b>آخر العمليات المنجزة</b>${s.recent.length ? `<div class="tw rtw"><table class="rt"><thead><tr><th>التاريخ</th><th>العملية</th><th>التفاصيل</th><th>المستخدم</th></tr></thead>${s.recent.map(a => `<tr><td data-l="التاريخ">${TC.fmtDT(a.at)}</td><td data-l="العملية">${h(ACT[a.action] || a.action)}</td><td data-l="التفاصيل">${h(a.summary)}</td><td data-l="المستخدم">${h(a.user || '')}</td></tr>`).join('')}</table></div>` : '<div class="em">لا توجد عمليات بعد. ابدأ بإنشاء دفعة جديدة.</div>'}</div>
    <p class="tcnote">الشهادات المتبقية = عدد المتكونين في الدفعات الذين لم تصدر لهم شهادة مشاركة بعد. حجم نسخ PDF المحفوظة: ${TC.fmtBytes(s.pdfBytes)}.</p>`);
  };

  /* ---------- الدفعات: القائمة ---------- */
  V.promos = async () => {
    const ps = await needPromos(true);
    TC.setV(`<div class="bar noprint">${btn('+ دفعة جديدة', 'TCX.promoForm()', 'pr')}</div>${ps.length ? `<div class="tw rtw"><table class="rt"><thead><tr><th>اسم الدفعة</th><th>المستوى</th><th>التجمع</th><th>التاريخ</th><th>المكان</th><th>المتكونون</th><th>شهادات</th><th></th></tr></thead>${ps.map(p => `<tr><td data-l="الدفعة"><a href="#" onclick="TCX.openPromo('${p.id}');return false"><b>${h(p.name)}</b></a>${p.locked ? ' <span class="tcb" title="الدفعة مقفلة">🔒 مقفلة</span>' : ''}<br><small>${h(p.type)}</small></td><td data-l="المستوى">${h(p.level)}</td><td data-l="التجمع">${h(p.session == null ? '' : String(p.session))}</td><td data-l="التاريخ"><bdi>${TC.fmtDate(p.start)}${p.end ? ' → ' + TC.fmtDate(p.end) : ''}</bdi></td><td data-l="المكان">${h(p.place)}</td><td data-l="المتكونون">${p.count}</td><td data-l="شهادات">مشاركة ${p.part} · اتحادية ${p.fed}</td><td class="ac">${btn('فتح', `TCX.openPromo('${p.id}')`, 'pr')}${btn('تعديل', `TCX.promoForm('${p.id}')`, '', p.locked ? 'disabled title="الدفعة مقفلة"' : '')}${btn('حذف', `TCX.promoDel('${p.id}')`, 'dg', p.locked ? 'disabled title="الدفعة مقفلة"' : '')}</td></tr>`).join('')}</table></div>` : '<div class="em">لا توجد دفعات. أنشئ أول دفعة (مثل: FAF 1 – التجمع الأول).</div>'}`);
  };
  TCX.openPromo = id => { S.promoId = id; S.sel = new Set(); S.q = ''; S.view = 'promo'; TCX.render() };
  V.promo = async () => {
    const d = await TC.api('GET', '/promotions/' + S.promoId).catch(e => { S.view = 'promos'; throw e }), p = d.promotion;
    S.pd = d; let rows = d.persons.slice();
    const sort = S.sort || 'add', q = TC.ak(S.q);
    if (q) rows = rows.filter(x => TC.ak(x.ar + ' ' + x.en).includes(q));
    if (sort === 'name') rows.sort((a, b) => (a.ar || a.en).localeCompare(b.ar || b.en, 'ar')); else if (sort === 'dob') rows.sort((a, b) => String(a.dob).localeCompare(String(b.dob)));
    S.rowsShown = rows.map(x => x.id);
    const info = (l, v) => `<div><span>${l}</span><b>${v || '—'}</b></div>`, L = !!p.locked, D = L ? 'disabled title="الدفعة مقفلة"' : '';
    TC.setV(`<div class="bar noprint">${btn('→ كل الدفعات', "TCX.go('promos')")}${btn('تعديل الدفعة', `TCX.promoForm('${p.id}')`, '', D)}${L ? btn('🔓 فك قفل الدفعة', `TCX.lockPromo('${p.id}',false)`, 'pr') : btn('🔒 قفل الدفعة', `TCX.lockPromo('${p.id}',true)`)}</div>${L ? `<div class="cat tcwarn"><b>🔒 الدفعة مقفلة</b> منذ <bdi>${TC.fmtDT(p.lockedAt)}</bdi>${p.lockedBy ? ' بواسطة ' + h(p.lockedBy) : ''}: المسموح العرض والمعاينة والطباعة والتصدير فقط. لا تعديل ولا إضافة ولا حذف ولا إصدار شهادات.</div>` : ''}
    <div class="cat tcinfo"><h3 style="margin:0 0 8px">${h(p.name)}</h3><div class="tcgrid">${info('نوع التكوين', h(p.type))}${info('المستوى', h(p.level))}${info('رقم التجمع', h(p.session == null ? '' : String(p.session)))}${info('البداية', `<bdi>${TC.fmtDate(p.start)}</bdi>`)}${info('النهاية', `<bdi>${TC.fmtDate(p.end)}</bdi>`)}${info('المكان', h(p.place))}${info('عدد المشاركين', p.count)}${info('تاريخ الإنشاء', TC.fmtDT(p.createdAt).split(' ')[0])}</div>${p.notes ? `<p class="tcnote">${h(p.notes)}</p>` : ''}</div>
    <div class="bar noprint">${btn('+ إضافة متكون', "TCX.personForm('','" + p.id + "')", 'pr', D)}${btn('إضافة من قاعدة الأشخاص / دفعة أخرى', `TCX.addExisting('${p.id}')`, '', D)}${btn('استيراد من Excel', `TCX.importTo('${p.id}')`, '', D)}${btn('تصدير Excel', `TCX.exportPromo('${p.id}')`)}</div>
    <div class="bar noprint"><label style="flex:2 1 220px">بحث بالاسم واللقب<input id="tcq" value="${h(S.q)}" placeholder="اكتب جزءًا من الاسم…" oninput="TCX.setQ(this.value)"></label><label>ترتيب القائمة<select onchange="S_sort(this.value)"><option value="add" ${sort === 'add' ? 'selected' : ''}>حسب الإضافة</option><option value="name" ${sort === 'name' ? 'selected' : ''}>حسب الاسم</option><option value="dob" ${sort === 'dob' ? 'selected' : ''}>حسب تاريخ الميلاد</option></select></label></div>
    <div class="bar noprint tcsel"><span id="tcselc"></span>${btn('إصدار شهادة المشاركة للمحددين', "TCX.issueSel('participation')", 'pr', D)}${btn('إصدار شهادة الاتحادية للمحددين', "TCX.issueSel('federal')", '', D)}${btn('تصدير المحددين', "TCX.exportPromo('" + p.id + "',true)")}${btn('إزالة المحددين من الدفعة', 'TCX.removeSel()', 'dg', D)}</div>
    <div class="tw rtw"><table class="rt"><thead><tr><th><input type="checkbox" id="tcall" onchange="TCX.selAll(this.checked)" aria-label="تحديد الكل"></th><th>#</th><th>الاسم واللقب (عربي)</th><th>Name (EN)</th><th>تاريخ الميلاد<br><small>Date de naissance</small></th><th>مكان الميلاد<br><small>Lieu de naissance</small></th><th>Date of birth</th><th>Place of birth</th><th>ملاحظات</th><th>الشهادات</th><th></th></tr></thead>
    ${rows.map((x, i) => `<tr><td><input type="checkbox" class="tcrow" data-id="${x.id}" ${S.sel.has(x.id) ? 'checked' : ''} onchange="TCX.selOne('${x.id}',this.checked)" aria-label="تحديد"></td><td data-l="#">${i + 1}</td><td data-l="الاسم (عربي)"><b>${h(x.ar)}</b></td><td data-l="Name"><bdi>${h(x.en)}</bdi></td><td data-l="تاريخ الميلاد"><bdi>${TC.fmtDate(x.dob)}</bdi></td><td data-l="مكان الميلاد">${h(x.pob)}</td><td data-l="Date of birth"><bdi>${h(x.dobEn)}</bdi></td><td data-l="Place of birth"><bdi>${h(x.pobEn)}</bdi></td><td data-l="ملاحظات">${h(x.notes)}</td><td data-l="الشهادات">${x.cert.part ? '<span class="tcb ok">مشاركة ✓</span> ' : '<span class="tcb">لا مشاركة</span> '}${x.cert.fed ? `<span class="tcb ok"><bdi>${h(x.cert.fed)}</bdi></span>` : ''}</td><td class="ac">${btn('تعديل', `TCX.personForm('${x.id}')`)}${btn('إزالة', `TCX.removeOne('${x.id}')`, 'dg', D)}</td></tr>`).join('') || '<tr><td colspan="11" class="em">لا يوجد متكونون' + (S.q ? ' مطابقون للبحث' : ' في هذه الدفعة بعد') + '</td></tr>'}</table></div>`);
    window.S_sort = v => { S.sort = v; TCX.render() }; selUpdate(); if (TCX.promoPanel) TCX.promoPanel(p);
  };
  const selUpdate = () => { const e = $('#tcselc'); if (e) e.textContent = `المحدد: ${S.sel.size} من ${(S.pd ? S.pd.persons.length : 0)}`; const a = $('#tcall'); if (a) a.checked = S.rowsShown && S.rowsShown.length > 0 && S.rowsShown.every(i => S.sel.has(i)) };
  TCX.setQ = TC.debounce(v => { S.q = v; const pos = v.length; TCX.render().then(() => { const e = $('#tcq'); if (e) { e.focus(); e.setSelectionRange(pos, pos) } }) }, 250);
  TCX.selOne = (id, on) => { on ? S.sel.add(id) : S.sel.delete(id); selUpdate() };
  TCX.selAll = on => { (S.rowsShown || []).forEach(i => on ? S.sel.add(i) : S.sel.delete(i)); $$('.tcrow').forEach(c => c.checked = on); selUpdate() };
  const needSel = () => { if (!S.sel.size) { TC.toast('حدّد متكونًا واحدًا على الأقل'); return false } return true };
  TCX.toGen = k => { if (!needSel()) return; S.genPromo = S.promoId; S.genSel = new Set(S.sel); S.view = k; TCX.render() };
  TCX.importTo = id => { S.impTarget = id; S.view = 'imp'; TCX.render() };
  TCX.removeOne = id => { S.sel = new Set([id]); TCX.removeSel() };
  TCX.removeSel = async () => {
    if (!needSel()) return;
    const ok = await new Promise(res => { let done; const m = TC.modal({ title: 'إزالة من الدفعة', sticky: true, z: 80, onClose: () => { if (!done) res(false) }, html: `<p style="line-height:1.9">سيتم إزالة <b>${S.sel.size}</b> متكون من هذه الدفعة. تبقى بياناتهم في قاعدة الأشخاص وسجل شهاداتهم كما هي.</p><label class="ck"><input type="checkbox" id="tcpurge"> حذف نهائي من قاعدة الأشخاص أيضًا (لمن ليست له شهادات صادرة فقط)</label>`, buttons: [{ t: 'تأكيد الإزالة', cls: 'dg', fn: () => { done = true; res({ purge: $('#tcpurge').checked }) } }, { t: 'إلغاء', fn: () => { done = true; res(false) } }] }) });
    if (!ok) return;
    try {
      const ids = [...S.sel]; await TC.api('POST', `/promotions/${S.promoId}/members/remove`, { personIds: ids });
      let kept = 0; if (ok.purge) for (const i of ids) { try { await TC.api('DELETE', '/persons/' + i) } catch (e) { kept++ } }
      S.sel = new Set(); TC.refreshAll(); TC.toast('تمت الإزالة' + (kept ? ` (تعذر الحذف النهائي لـ ${kept}: لديهم شهادات أو مرتبطون بدفعات أخرى — بقوا في قاعدة الأشخاص)` : '')); TCX.render();
    } catch (e) { err(e) }
  };

  /* ---------- نموذج الدفعة ---------- */
  TCX.promoForm = async id => {
    const old = id ? (await needPromos()).find(x => x.id === id) : null, p = old || { name: '', type: '', level: 'FAF 1', session: '', start: '', end: '', place: '', notes: '' };
    const types = (await TC.api('GET', '/trainings')).items.map(x => x.name), used = [...new Set((S.promos || []).map(x => x.type).filter(Boolean))];
    const m = TC.modal({
      title: old ? 'تعديل الدفعة' : 'دفعة جديدة', wide: true, html: `<datalist id="tcdt">${[...new Set([...types, ...used])].map(t => `<option value="${h(t)}">`).join('')}</datalist><datalist id="tcdl">${LEVELS.map(t => `<option value="${t}">`).join('')}</datalist>
      <div class="g2">${fld('اسم الدفعة *', `<input id="pf_name" value="${h(p.name)}" placeholder="مثال: FAF 1 – التجمع الأول">`)}${fld('نوع التكوين', `<input id="pf_type" list="tcdt" value="${h(p.type)}" placeholder="مثال: Formation des entraîneurs 2026">`)}${fld('المستوى', `<input id="pf_level" list="tcdl" value="${h(p.level)}" placeholder="FAF 1 / FAF 2 / …">`)}${fld('رقم التجمع', `<input id="pf_session" type="text" maxlength="60" list="pf_sesdl" autocomplete="off" value="${h(p.session == null ? '' : String(p.session))}" placeholder="اختياري: 1 أو الأول أو أي صيغة"><datalist id="pf_sesdl"><option value="1"><option value="2"><option value="3"><option value="4"><option value="الأول"><option value="الثاني"><option value="الثالث"><option value="الرابع"></datalist><small class="tcnote">اختياري. تُحفظ القيمة كما كتبتها، وإن تُركت فارغة فلا يظهر شيء في الشهادة.</small>`)}${fld('تاريخ بداية التكوين', `<input id="pf_start" type="date" value="${TC.isIso(p.start) ? p.start : ''}">`)}${fld('تاريخ نهاية التكوين', `<input id="pf_end" type="date" value="${TC.isIso(p.end) ? p.end : ''}">`)}${fld('مكان التكوين (دون حرف الجر)', `<input id="pf_place" value="${h(p.place)}" placeholder="مثال: الوادي">`)}${fld('ملاحظات', `<input id="pf_notes" value="${h(p.notes)}">`)}</div><p class="tcnote">يُولَّد النص السفلي للشهادة تلقائيًا من المستوى ورقم التجمع (مثل ‘Stage Entraineur FAF 1 - S2’)، ويمكن تعديله قبل الاعتماد.</p>`,
      buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => { const b = { name: $('#pf_name').value, type: $('#pf_type').value, level: $('#pf_level').value, session: $('#pf_session').value, start: $('#pf_start').value, end: $('#pf_end').value, place: $('#pf_place').value, notes: $('#pf_notes').value }; try { const r = old ? await TC.api('PUT', '/promotions/' + id, b) : await TC.api('POST', '/promotions', b); S.promos = null; TC.toast('تم الحفظ'); if (!old) { S.promoId = r.promotion.id; S.view = 'promo' } TCX.render() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }]
    });
  };
  TCX.lockPromo = async (id, lock) => {
    const p = (S.pd && S.pd.promotion && S.pd.promotion.id === id) ? S.pd.promotion : (await needPromos(true)).find(x => x.id === id);
    if (!await TC.confirm(lock ? `قفل الدفعة «${h(p.name)}»؟ سيُمنع تعديلها وإضافة/حذف المشاركين وإصدار الشهادات منها حتى تفتح القفل.` : `فك قفل الدفعة «${h(p.name)}»؟ ستعود صلاحيات التعديل والإضافة والحذف والإصدار.`, { ok: lock ? 'قفل' : 'فك القفل', danger: lock })) return;
    try { await TC.api('POST', `/promotions/${id}/${lock ? 'lock' : 'unlock'}`); S.promos = null; TC.refreshAll(); TC.toast(lock ? 'تم قفل الدفعة' : 'تم فك القفل'); TCX.render() } catch (e) { err(e) }
  };
  TCX.promoDel = async id => {
    const p = (await needPromos()).find(x => x.id === id);
    if (!await TC.confirm(`حذف الدفعة «${h(p.name)}»؟ لا تُحذف بيانات الأشخاص.`, { ok: 'حذف', danger: true })) return;
    try { await TC.api('DELETE', '/promotions/' + id); S.promos = null; TC.toast('تم حذف الدفعة'); TCX.render() } catch (e) { err(e) }
  };

  /* ---------- نموذج الشخص (مع منع التكرار) ---------- */
  TCX.personForm = async (id, promotionId, after) => {
    let old = null; if (id) { const all = await needPersons(); old = all.find(x => x.id === id) || (S.pd && S.pd.persons.find(x => x.id === id)) }
    const p = old || { ar: '', en: '', dob: '', pob: '', dobEn: '', pobEn: '', notes: '' };
    const xs = await (TC.extraFields ? TC.extraFields() : []);   // حقول إضافية معرَّفة من «مصمم الشهادات ← إدارة المتغيرات»
    const m = TC.modal({
      title: old ? 'تعديل بيانات متكون' : 'إضافة متكون', wide: true, html: `<div class="g2">${fld('الاسم واللقب بالعربية *', `<input id="pe_ar" value="${h(p.ar)}">`)}${fld('Nom et prénom / Full name (EN)', `<input id="pe_en" dir="ltr" value="${h(p.en)}">`)}${fld('تاريخ الميلاد (JJ/MM/AAAA) — Date de naissance', `<input id="pe_dob" dir="ltr" value="${h(TC.fmtDate(p.dob))}" placeholder="10/01/1983">`)}${fld('مكان الميلاد — Lieu de naissance', `<input id="pe_pob" value="${h(p.pob)}">`)}${fld('Date of birth', `<input id="pe_dobEn" dir="ltr" value="${h(p.dobEn)}" placeholder="يُملأ تلقائيًا من تاريخ الميلاد">`)}${fld('Place of birth', `<input id="pe_pobEn" dir="ltr" value="${h(p.pobEn)}">`)}</div>${fld('ملاحظات (اختياري)', `<input id="pe_notes" value="${h(p.notes)}">`)}${xs.length ? `<div class="g2">${xs.map(x => fld(h(x.label), `<input class="pe_x" data-k="${h(x.key)}" value="${h((p.extra || {})[x.key] || '')}">`)).join('')}</div>` : ''}<p class="tcnote">لا يُترجم الاسم آليًا: اكتب الاسم الإنجليزي كما يجب أن يظهر في الشهادة.</p><div id="pe_dup"></div>`,
      buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => save(false) }, { t: 'إلغاء' }]
    });
    async function save(force) {
      const b = { ar: $('#pe_ar').value, en: $('#pe_en').value, dob: $('#pe_dob').value, pob: $('#pe_pob').value, dobEn: $('#pe_dobEn').value, pobEn: $('#pe_pobEn').value, notes: $('#pe_notes').value, extra: xs.length ? Object.fromEntries($$('.pe_x').map(i => [i.dataset.k, i.value])) : undefined, force, promotionId: id ? undefined : promotionId };
      try { await (old ? TC.api('PUT', '/persons/' + id, b) : TC.api('POST', '/persons', b)); TC.refreshAll(); TC.toast('تم الحفظ'); m.close(); if (after) after(); else TCX.render(); return false }
      catch (e) {
        if (e.status === 409 && e.data && e.data.code === 'DUP') {
          const ex = e.data.existing, box = $('#pe_dup');
          box.innerHTML = `<div class="cat tcwarn"><b>⚠ ${h(e.message)}:</b><ul>${ex.map(x => `<li>${h(x.ar)} — <bdi>${h(x.en)}</bdi> — <bdi>${TC.fmtDate(x.dob)}</bdi> ${promotionId && !old ? btn('ربط هذا الشخص بالدفعة', `TCX._linkDup('${x.id}','${promotionId}')`, 'pr') : ''}</li>`).join('')}</ul>${btn('حفظ رغم التشابه (شخص مختلف)', 'TCX._forceSave()')}</div>`;
          TCX._forceSave = () => save(true); TCX._linkDup = async (pid, prom) => { try { await TC.api('POST', `/promotions/${prom}/members`, { personIds: [pid] }); TC.refreshAll(); TC.toast('تم ربط الشخص الموجود بالدفعة'); m.close(); TCX.render() } catch (x) { err(x) } };
        } else err(e);
        return false;
      }
    }
  };

  /* ---------- إضافة أشخاص موجودين (من قاعدة الأشخاص أو دفعة أخرى) ---------- */
  TCX.addExisting = async pid => {
    const [persons, promos] = await Promise.all([needPersons(true), needPromos()]), cur = new Set((S.pd ? S.pd.persons : []).map(x => x.id)); let src = '', q = '';
    const m = TC.modal({
      title: 'إضافة من قاعدة الأشخاص', wide: true, html: `<div class="bar"><label>من دفعة<select id="ae_src"><option value="">كل الأشخاص</option>${promos.filter(x => x.id !== pid).map(x => `<option value="${x.id}">${h(x.name)} (${x.count})</option>`).join('')}</select></label><label style="flex:2">بحث<input id="ae_q" placeholder="الاسم…"></label></div><div id="ae_list" class="tcpick"></div>`,
      buttons: [{ t: 'إضافة المحددين', cls: 'pr', fn: async () => { const ids = $$('.ae_c:checked', m.el).map(c => c.dataset.id); if (!ids.length) { TC.toast('حدّد أسماء أولًا'); return false } try { const r = await TC.api('POST', `/promotions/${pid}/members`, { personIds: ids }); TC.refreshAll(); TC.toast(`أُضيف ${r.added} وتجاهل ${r.already} موجودين مسبقًا`); TCX.render() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }]
    });
    const draw = async () => {
      let list = persons; if (src) { const d = await TC.api('GET', '/persons?promotion=' + src); list = d.items }
      const k = TC.ak(q); list = list.filter(x => !cur.has(x.id) && (!k || TC.ak(x.ar + ' ' + x.en).includes(k)));
      $('#ae_list', m.el).innerHTML = `<label class="ck"><input type="checkbox" onchange="document.querySelectorAll('.ae_c').forEach(c=>c.checked=this.checked)"> تحديد الكل (${list.length})</label>` + list.slice(0, 400).map(x => `<label class="ck"><input type="checkbox" class="ae_c" data-id="${x.id}"> ${h(x.ar)} <small><bdi>${h(x.en)}</bdi> · <bdi>${TC.fmtDate(x.dob)}</bdi></small></label>`).join('') || '<div class="em">لا يوجد أشخاص متاحون</div>';
    };
    $('#ae_src', m.el).onchange = e => { src = e.target.value; draw() }; $('#ae_q', m.el).oninput = TC.debounce(e => { q = e.target.value; draw() }, 200); draw();
  };

  /* ---------- قاعدة الأشخاص ---------- */
  V.persons = async () => {
    const all = await needPersons(true), k = TC.ak(S.pq || ''), list = all.filter(x => !k || TC.ak(x.ar + ' ' + x.en).includes(k));
    TC.setV(`<div class="bar noprint">${btn('+ شخص جديد', 'TCX.personForm()', 'pr')}<label style="flex:2 1 240px">بحث<input id="tcpq" value="${h(S.pq || '')}" oninput="TCX.setPq(this.value)" placeholder="الاسم…"></label></div><p class="tcnote">قاعدة الأشخاص منفصلة عن الدفعات والشهادات: يمكن ربط الشخص الواحد بعدة دفعات وعدة شهادات. (${list.length} من ${all.length})</p>
    <div class="tw rtw"><table class="rt"><thead><tr><th>الاسم واللقب</th><th>Name</th><th>تاريخ الميلاد</th><th>مكان الميلاد</th><th></th></tr></thead>${list.slice(0, 500).map(x => `<tr><td data-l="الاسم"><b>${h(x.ar)}</b></td><td data-l="Name"><bdi>${h(x.en)}</bdi></td><td data-l="تاريخ الميلاد"><bdi>${TC.fmtDate(x.dob)}</bdi></td><td data-l="مكان الميلاد">${h(x.pob)}</td><td class="ac">${btn('السجل الكامل', `TCX.history('${x.id}')`, 'pr')}${btn('تعديل', `TCX.personForm('${x.id}')`)}${btn('حذف', `TCX.personDel('${x.id}')`, 'dg')}</td></tr>`).join('') || '<tr><td colspan="5" class="em">لا يوجد أشخاص</td></tr>'}</table></div>`);
  };
  TCX.setPq = TC.debounce(v => { S.pq = v; TCX.render().then(() => { const e = $('#tcpq'); if (e) { e.focus(); e.setSelectionRange(v.length, v.length) } }) }, 250);
  TCX.personDel = async id => {
    const p = (await needPersons()).find(x => x.id === id);
    if (!await TC.confirm(`حذف «${h(p.ar)}» نهائيًا من قاعدة الأشخاص؟ (لا يُسمح إلا لمن ليس له شهادة ولا مشاركة في أي دفعة)`, { ok: 'حذف', danger: true })) return;
    try { await TC.api('DELETE', '/persons/' + id); TC.refreshAll(); TC.toast('تم الحذف'); TCX.render() } catch (e) { err(e) }
  };
  TCX.history = async id => {
    const d = await TC.api('GET', '/persons/' + id), p = d.person;
    TC.modal({ title: 'السجل الكامل: ' + h(p.ar), wide: true, html: `<p><b>${h(p.ar)}</b> · <bdi>${h(p.en)}</bdi> · <bdi>${TC.fmtDate(p.dob)}</bdi> · ${h(p.pob)}</p><h4>الدفعات</h4>${d.promotions.map(x => `<span class="tcb">${x.locked ? '🔒 ' : ''}${h(x.name)}${x.start ? ' · <bdi>' + TC.fmtDate(x.start) + '</bdi>' : ''}</span> `).join('') || '<div class="em">غير مرتبط بدفعة</div>'}<h4>الشهادات</h4>${d.certs.length ? `<div class="tw"><table><tr><th>النوع</th><th>الدفعة</th><th>الرقم</th><th>التاريخ</th><th>الحالة</th></tr>${d.certs.map(c => `<tr><td>${c.kind === 'federal' ? 'اتحادية' : 'مشاركة'}</td><td>${h(c.promotionName)}</td><td><bdi>${h(c.number)}</bdi></td><td>${TC.fmtDT(c.issuedAt)}</td><td>${TC.statusLabel(c)}</td></tr>`).join('')}</table></div>` : '<div class="em">لا توجد شهادات</div>'}` });
  };
  TC.statusLabel = c => c.status === 'issued' ? '<span class="tcb ok">سارية</span>' : c.status === 'cancelled' ? '<span class="tcb bad">ملغاة</span>' : `<span class="tcb">نسخة سابقة (v${c.version})</span>`;

  /* ---------- المسؤولون والأختام والتوقيعات ---------- */
  V.off = async () => {
    const os = await needOfficials(true);
    TC.setV(`<p class="tcnote">المناصب الثلاثة ثابتة كما في النموذج. لكل منصب مسؤول «نشط» واحد يظهر في الشهادات الجديدة. تُحفظ الصور مرة واحدة وتُعاد استعمالها تلقائيًا. الصور المطلوبة PNG بخلفية شفافة.</p><div class="bar noprint">${btn('+ إضافة مسؤول', 'TCX.offForm()', 'pr')}</div><div class="sgrid">${['president', 'dtw', 'dtr'].map(pos => `<div class="cat"><b>${TC.render.POS[pos]}</b>${os.filter(o => o.position === pos).map(o => `<div class="tcoff ${o.active ? 'act' : ''}"><div class="tcoffi">${o.stamp ? `<img src="${o.stamp.dataUrl}" alt="ختم">` : '<i>لا ختم</i>'}${o.sig ? `<img src="${o.sig.dataUrl}" alt="توقيع">` : '<i>لا توقيع</i>'}</div><div class="tcoffm"><b>${h(o.name)}</b><small>${o.mode === 'name' ? 'يُكتب الاسم' : 'ختم وتوقيع (صور)'} · ${o.visible ? 'ظاهر' : 'مخفي'}${o.active ? ' · <span class="ok">النشط</span>' : ''}</small><div class="ac">${o.active ? '' : btn('تنشيط', `TCX.offActive('${o.id}')`, 'pr')}${btn('تعديل', `TCX.offForm('${o.id}')`)}${btn('حذف', `TCX.offDel('${o.id}')`, 'dg')}</div></div></div>`).join('') || '<div class="em">لا يوجد مسؤول لهذا المنصب</div>'}</div>`).join('')}</div>`);
  };
  TCX.offActive = async id => { try { S.officials = (await TC.api('PUT', '/officials/' + id, { active: true })).items; TCX.render() } catch (e) { err(e) } };
  TCX.offDel = async id => { if (!await TC.confirm('حذف هذا المسؤول؟ الشهادات الصادرة سابقًا لا تتأثر.', { ok: 'حذف', danger: true })) return; try { S.officials = (await TC.api('DELETE', '/officials/' + id)).items; TCX.render() } catch (e) { err(e) } };
  TCX.offForm = async id => {
    const os = await needOfficials(), old = id ? os.find(x => x.id === id) : null, o = old || { name: '', position: 'president', mode: 'images', visible: true, active: true };
    const st = { stamp: undefined, sig: undefined };      // undefined = بلا تغيير ؛ null = حذف
    const m = TC.modal({
      title: old ? 'تعديل مسؤول' : 'إضافة مسؤول', wide: true, html: `<div class="g2">${fld('الاسم واللقب *', `<input id="of_name" value="${h(o.name)}">`)}${fld('المنصب', `<select id="of_pos">${Object.entries(TC.render.POS).map(([k, v]) => `<option value="${k}" ${o.position === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`)}</div>
      <div class="cat"><b>طريقة الظهور في الشهادة</b><label class="ck"><input type="radio" name="of_mode" value="images" ${o.mode === 'images' ? 'checked' : ''}> الطريقة الأولى: ختم وتوقيع (صور PNG)</label><label class="ck"><input type="radio" name="of_mode" value="name" ${o.mode === 'name' ? 'checked' : ''}> الطريقة الثانية: كتابة الاسم واللقب أسفل المنصب دون صور</label></div>
      <div class="g2"><div class="cat"><b>صورة الختم PNG</b><div id="of_s" class="tcimg">${o.stamp ? `<img src="${o.stamp.dataUrl}">` : '<i>لا توجد</i>'}</div><input type="file" id="of_sf" accept="image/png">${btn('حذف الصورة', "TCX._offClr('stamp')", '', 'style="margin-top:6px"')}</div><div class="cat"><b>صورة التوقيع PNG</b><div id="of_g" class="tcimg">${o.sig ? `<img src="${o.sig.dataUrl}">` : '<i>لا توجد</i>'}</div><input type="file" id="of_gf" accept="image/png">${btn('حذف الصورة', "TCX._offClr('sig')", '', 'style="margin-top:6px"')}</div></div>
      <label class="ck"><input type="checkbox" id="of_vis" ${o.visible ? 'checked' : ''}> إظهار المسؤول (الاسم/الختم) في الشهادة</label><label class="ck"><input type="checkbox" id="of_act" ${o.active ? 'checked' : ''}> المسؤول النشط لهذا المنصب</label>`,
      buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => { const b = { name: $('#of_name').value, position: $('#of_pos').value, mode: $('input[name=of_mode]:checked').value, visible: $('#of_vis').checked, active: $('#of_act').checked }; if (st.stamp !== undefined) b.stamp = st.stamp; if (st.sig !== undefined) b.sig = st.sig; try { S.officials = (await (old ? TC.api('PUT', '/officials/' + id, b) : TC.api('POST', '/officials', b))).items; TC.toast('تم الحفظ'); TCX.render() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }]
    });
    const pick = (inp, key, box) => $(inp, m.el).onchange = async e => { try { const u = await TC.readPng(e.target.files[0]); st[key] = u; $(box, m.el).innerHTML = `<img src="${u}">` } catch (x) { err(x); e.target.value = '' } };
    pick('#of_sf', 'stamp', '#of_s'); pick('#of_gf', 'sig', '#of_g');
    TCX._offClr = k => { st[k] = null; $(k === 'stamp' ? '#of_s' : '#of_g', m.el).innerHTML = '<i>سيُحذف عند الحفظ</i>' };
  };

  /* ---------- الإعدادات ---------- */
  V.set = async () => {
    const [s, sum, tr] = await Promise.all([needSettings(), TC.api('GET', '/summary'), TC.api('GET', '/trainings')]), hd = s.header;
    const logo = (k, def) => `<div class="cat"><b>${k === 'logoLeft' ? 'الشعار الأيسر (الاتحاد)' : 'الشعار الأيمن (الرابطة)'}</b><div class="tcimg"><img id="st_${k}" src="${s[k] || def}"></div><input type="file" accept="image/png,image/jpeg" onchange="TCX.setLogo('${k}',this)">${btn('الشعار الافتراضي', `TCX.setLogo('${k}',null)`, '', 'style="margin-top:6px"')}</div>`;
    TC.setV(`<div class="sgrid"><div class="cat"><b>نصوص الشهادة (شهادة المشاركة)</b>${fld('السطر الأول للترويسة', `<input id="st_l1" value="${h(hd.l1)}">`)}${fld('السطر الثاني', `<input id="st_l2" value="${h(hd.l2)}">`)}${fld('السطر الثالث', `<input id="st_l3" value="${h(hd.l3)}">`)}${fld('العنوان', `<input id="st_title" value="${h(s.title)}">`)}${fld('عنوان فرعي بالفرنسية (اختياري)', `<input id="st_titleFr" dir="ltr" value="${h(s.titleFr)}" placeholder="ATTESTATION DE PARTICIPATION">`)}${fld('سطر الشهادة', `<input id="st_statement" value="${h(s.statement)}">`)}</div>
    <div class="cat"><b>النص السفلي الآلي</b>${fld('بادئة النص (اسم الرابطة)', `<input id="st_fp" dir="ltr" value="${h(s.footerPrefix)}">`)}${fld('عنوان التكوين', `<input id="st_sl" dir="ltr" value="${h(s.stageLabel)}">`)}<p class="tcnote">النتيجة: <bdi id="st_fprev">${h(TC.footerText(s, 'FAF 1', 2))}</bdi></p><b>فواصل الميلاد (الاتحادية)</b><div class="g2">${fld('عربي', `<input id="st_sa" value="${h(s.sepAr)}">`)}${fld('إنجليزي', `<input id="st_se" dir="ltr" value="${h(s.sepEn)}">`)}</div></div>
    ${logo('logoLeft', '/tc-assets/logo-faf.png')}${logo('logoRight', '/tc-assets/logo-lwf.png')}
    <div class="cat"><b>إنتاج PDF والأرشيف</b>${fld('جودة PDF', `<select id="st_q"><option value="high" ${s.quality === 'high' ? 'selected' : ''}>عالية للطباعة (300 نقطة/بوصة)</option><option value="normal" ${s.quality === 'normal' ? 'selected' : ''}>عادية (200 نقطة/بوصة، حجم أقل)</option></select>`)}<label class="ck"><input type="checkbox" id="st_store" ${s.storePdf ? 'checked' : ''}> حفظ نسخة PDF المعتمدة في الأرشيف (تُعاد دون إعادة إنشاء)</label><p class="tcnote">المساحة المستعملة حاليًا للنسخ المحفوظة: <b>${TC.fmtBytes(sum.pdfBytes)}</b>.</p></div>
    <div class="cat"><b>أنواع التكوين</b><div id="st_tr">${tr.items.map(t => `<div class="ac" style="margin-bottom:6px"><input value="${h(t.name)}" onchange="TCX.trRename('${t.id}',this.value)">${btn('حذف', `TCX.trDel('${t.id}')`, 'dg')}</div>`).join('')}</div><div class="ac"><input id="st_trn" placeholder="نوع تكوين جديد، مثل: Formation des entraîneurs 2026">${btn('إضافة', 'TCX.trAdd()', 'pr')}</div></div></div>
    <div class="bar noprint" style="margin-top:12px">${btn('حفظ الإعدادات', 'TCX.saveSettings()', 'pr')}</div>`);
    ['st_fp', 'st_sl'].forEach(i => $('#' + i).oninput = () => { $('#st_fprev').textContent = TC.footerText({ footerPrefix: $('#st_fp').value, stageLabel: $('#st_sl').value }, 'FAF 1', 2) });
  };
  TCX.setLogo = async (k, inp) => {
    const s = S.settings; try { if (!inp) s[k] = ''; else s[k] = await TC.readImgData(inp.files[0]); $('#st_' + k).src = s[k] || (k === 'logoLeft' ? '/tc-assets/logo-faf.png' : '/tc-assets/logo-lwf.png') } catch (e) { err(e) }
  };
  TCX.saveSettings = async () => {
    const s = S.settings, b = { ...s, header: { l1: $('#st_l1').value, l2: $('#st_l2').value, l3: $('#st_l3').value }, title: $('#st_title').value, titleFr: $('#st_titleFr').value, statement: $('#st_statement').value, footerPrefix: $('#st_fp').value, stageLabel: $('#st_sl').value, sepAr: $('#st_sa').value, sepEn: $('#st_se').value, quality: $('#st_q').value, storePdf: $('#st_store').checked };
    try { S.settings = (await TC.api('PUT', '/settings', b)).settings; TC.toast('تم حفظ الإعدادات') } catch (e) { err(e) }
  };
  TCX.trAdd = async () => { const n = $('#st_trn').value; if (!n.trim()) return; try { await TC.api('POST', '/trainings', { name: n }); TCX.render() } catch (e) { err(e) } };
  TCX.trRename = async (id, n) => { try { await TC.api('PUT', '/trainings/' + id, { name: n }); TC.toast('تم') } catch (e) { err(e); TCX.render() } };
  TCX.trDel = async id => { if (!await TC.confirm('حذف نوع التكوين؟ (الدفعات الحالية لا تتأثر)', { ok: 'حذف', danger: true })) return; await TC.api('DELETE', '/trainings/' + id); TCX.render() };
})();
