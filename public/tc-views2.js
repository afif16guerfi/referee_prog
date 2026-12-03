/* ============================================================================
 اللجنة الفنية — الواجهة (2): مولّدا الشهادات، القوالب، الاستيراد والتصدير، الأرشيف
============================================================================ */
(function () {
  'use strict';
  const TC = window.TC, TCX = window.TCX, V = TC.V, S = TC.S, h = TC.esc, $ = TC.$, $$ = TC.$$, btn = TC.btn, fld = TC.fld, err = TC.err;
  const POS = ['president', 'dtw', 'dtr'];

  /* ======================================================================
     مواصفات الرسم واللقطات (snapshot) المحفوظة مع كل شهادة صادرة
  ====================================================================== */
  const assetCache = new Map();
  const assetUrl = async id => { if (!id) return null; if (!assetCache.has(id)) assetCache.set(id, TC.api('GET', '/assets/' + id).then(r => r.dataUrl).catch(() => null)); return assetCache.get(id) };
  async function officialsNow() {
    const os = await TC.needOfficials(), m = {};
    POS.forEach(p => { const o = os.find(x => x.position === p && x.active); m[p] = o ? { name: o.name, mode: o.mode, visible: o.visible, stampUrl: o.stamp && o.stamp.dataUrl, sigUrl: o.sig && o.sig.dataUrl, stampId: o.stamp && o.stamp.id, sigId: o.sig && o.sig.id } : null });
    return m;
  }
  async function partSpec(fields, tplId, offs) {
    const [st, ov] = await Promise.all([TC.needSettings(), TC.needTpl()]);
    return { templateId: tplId, fields, settings: st, officials: offs || await officialsNow(), ov: ov[tplId] || {} };
  }
  const fedSpec = async (fields, number) => ({ fields, number, settings: await TC.needSettings() });
  function snapshot(kind, spec) {
    const st = spec.settings || {};
    if (kind === 'federal') return { v: 1, settings: { sepAr: st.sepAr, sepEn: st.sepEn } };
    const o = {}; POS.forEach(p => { const d = (spec.officials || {})[p]; if (d) o[p] = { name: d.name, mode: d.mode, visible: d.visible, stampId: d.stampId || null, sigId: d.sigId || null } });
    return { v: 1, ov: spec.ov || {}, settings: { header: st.header, title: st.title, titleFr: st.titleFr, statement: st.statement, sepAr: st.sepAr, sepEn: st.sepEn }, officials: o };
  }
  /* إعادة بناء المواصفات من شهادة محفوظة (للأرشيف) */
  async function specFromCert(c) {
    const cur = await TC.needSettings(), r = c.render || {}, st = { ...cur, ...(r.settings || {}) };
    if (c.kind === 'federal') return { kind: 'federal', fields: c.data, number: c.number, settings: st };
    const offs = {}; await Promise.all(POS.map(async p => { const o = (r.officials || {})[p]; offs[p] = o ? { ...o, stampUrl: await assetUrl(o.stampId), sigUrl: await assetUrl(o.sigId) } : null }));
    return { kind: 'participation', templateId: c.templateId, fields: c.data, settings: st, officials: offs, ov: r.ov || {} };
  }
  const quality = () => (S.settings && S.settings.quality) || 'high';
  const fname = (c, ext = '.pdf') => TC.safeName(c.name || c.data.nameAr) + (c.number ? ' - ' + c.number.replace('/', '-') : ' - ' + (c.promotionName || 'مشاركة')) + ext;
  TC.fname = fname;

  /* جلب/إنتاج نسخة الشهادة: PDF المحفوظ أو إعادة رسم من اللقطة */
  const jpegCache = new Map();
  async function certJpeg(id) {
    if (jpegCache.has(id)) return jpegCache.get(id);
    const c = (await TC.api('GET', '/certs/' + id)).cert, sp = await specFromCert(c), j = await TC.render.toJpeg(sp.kind, sp, quality());
    jpegCache.set(id, j); if (jpegCache.size > 12) jpegCache.delete(jpegCache.keys().next().value); return j;
  }
  async function certPdfBytes(c, store = true) {
    if (c.hasPdf) { try { return new Uint8Array(await (await TC.fetchBlob(`/certs/${c.id}/pdf`)).arrayBuffer()) } catch (e) { } }
    const pdf = TC.pdf([await certJpeg(c.id)]);
    if (store && (S.settings || {}).storePdf !== false) { try { await TC.api('PUT', `/certs/${c.id}/pdf`, { pdf: TC.b64(pdf) }); c.hasPdf = true } catch (e) { } }
    return pdf;
  }
  TC.certPdfBytes = certPdfBytes;

  /* ======================================================================
     نافذة المراجعة والتعديل مع معاينة حقيقية وتكبير/تصغير
  ====================================================================== */
  const FIELDS = {
    participation: [['nameAr', 'الاسم واللقب', ''], ['dob', 'تاريخ الميلاد (JJ/MM/AAAA)', 'date'], ['pob', 'مكان الميلاد', ''], ['level', 'مستوى التكوين', 'ltr'], ['session', 'رقم التجمع', 'num'], ['start', 'تاريخ البداية', 'date'], ['end', 'تاريخ النهاية', 'date'], ['place', 'مكان التكوين', ''], ['footer', 'النص السفلي (آلي، يمكن تعديله)', 'ltr wide']],
    federal: [['nameAr', 'الاسم واللقب (عربي)', ''], ['nameEn', 'Name after MR.: (English)', 'ltr'], ['dobAr', 'تاريخ الميلاد (عربي)', 'date'], ['pobAr', 'مكان الميلاد (عربي)', ''], ['dobEn', 'Date of birth', 'ltr'], ['pobEn', 'Place of birth', 'ltr']]
  };
  /* opts: {kind, fields, title, makeSpec(fields)->Promise<spec>, nav:{i,n,go(dir)}, onApply(fields), extra:html} */
  TC.editCert = opts => {
    const f = { ...opts.fields }, kind = opts.kind; let zoom = 100, seq = 0;
    const m = TC.modal({
      title: opts.title, xl: true, sticky: true, html: `<div class="tcedit"><div class="tcform">${FIELDS[kind].map(([k, l, t]) => `<label class="${t.includes('wide') ? 'wide' : ''}">${l}<input data-k="${k}" ${t.includes('ltr') ? 'dir="ltr"' : ''} ${t.includes('num') ? 'type="text" maxlength="60" placeholder="اختياري: 1 أو الأول…"' : ''} value="${h(t.includes('date') ? TC.fmtDate(f[k]) : f[k] == null ? '' : f[k])}"></label>`).join('')}${opts.extra || ''}<div id="ec_w" class="tcwarns"></div></div><div class="tcprev"><div class="bar tczoom"><label style="flex:1">التكبير ${'<span id="ec_zl">100%</span>'}<input id="ec_z" type="range" min="50" max="300" step="10" value="100"></label>${opts.nav ? `<span class="tcnav">${btn('›', 'TCX._ecNav(-1)')}<b>${opts.nav.i + 1} / ${opts.nav.n}</b>${btn('‹', 'TCX._ecNav(1)')}</span>` : ''}</div><div class="tcscroll"><canvas id="ec_c"></canvas></div></div></div>`,
      buttons: [{ t: 'تطبيق', cls: 'pr', fn: () => { collect(); opts.onApply(f) } }, { t: 'إلغاء' }]
    });
    const collect = () => $$('.tcform input[data-k]', m.el).forEach(i => { const k = i.dataset.k; let v = i.value; if (['dob', 'start', 'end', 'dobAr'].includes(k)) v = TC.parseDate(v); if (k === 'session') v = TC.parseSession(v); if (k === 'level') v = TC.normLevel(v); f[k] = v });
    const draw = async () => {
      const my = ++seq; collect();
      /* النص السفلي الآلي يتبع المستوى والتجمع ما لم يُعدَّل يدويًا */
      if (kind === 'participation' && opts.autoFooter && !f._fe) { f.footer = TC.footerText(S.settings, f.level, f.session); $('input[data-k=footer]', m.el).value = f.footer }
      const sp = await opts.makeSpec(f); if (my !== seq) return;
      const cv = $('#ec_c', m.el), base = Math.min(860, m.el.clientWidth - 80), w = Math.round(base * zoom / 100 * Math.min(2, window.devicePixelRatio || 1));
      const r = await TC.render.draw(kind, sp, { width: Math.max(500, w) }); if (my !== seq) return;
      cv.width = r.canvas.width; cv.height = r.canvas.height; cv.style.width = Math.round(base * zoom / 100) + 'px'; cv.getContext('2d').drawImage(r.canvas, 0, 0);
      $('#ec_w', m.el).innerHTML = r.warns.map(x => `<div class="tcwarn">⚠ ${h(x)}</div>`).join('');
    };
    const dd = TC.debounce(draw, 140);
    $$('.tcform input[data-k]', m.el).forEach(i => i.addEventListener('input', () => { if (i.dataset.k === 'footer') f._fe = true; dd() }));
    $('#ec_z', m.el).oninput = e => { zoom = +e.target.value; $('#ec_zl', m.el).textContent = zoom + '%'; dd() };
    TCX._ecNav = d => { collect(); opts.onApply(f, true); m.close(); opts.nav.go(d) };
    draw(); return m;
  };

  /* ======================================================================
     إصدار الشهادات: ينشئ السجل في الخادم ثم يُنتج PDF لكل شهادة ويحفظه في الأرشيف
  ====================================================================== */
  async function issueBatch(kind, o) {
    const items = o.drafts.map(d => ({ personId: d.personId, fields: d.fields, render: snapshot(kind, d.spec) }));
    const body = { kind, templateId: o.templateId, promotionId: o.promotionId || '', date: o.date, start: o.start, items };
    let r; const send = () => TC.api('POST', '/certs/issue', body);
    try { r = await send() } catch (e) {
      if (e.status === 409 && e.data && e.data.code === 'PERSON_DUP') {
        const names = e.data.duplicates.map(x => `${h(x.name)}${x.number ? ' <bdi>(' + h(x.number) + ')</bdi>' : ''}`).join('، ');
        if (!await TC.confirm(`توجد شهادات سارية مسبقًا لـ ${e.data.duplicates.length} شخص:<br><b>${names}</b><br>هل تريد إصدار شهادات جديدة لهم رغم ذلك؟ (تبقى القديمة في الأرشيف)`, { ok: 'إصدار رغم التكرار', danger: true })) return null;
        body.allowDuplicates = true; r = await send();
      } else throw e;
    }
    const rows = [], pg = TC.progress('جارٍ إنتاج ملفات PDF وحفظها في الأرشيف…'), q = quality();
    try {
      for (let i = 0; i < r.items.length; i++) {
        const c = r.items[i], d = o.drafts[i]; pg.set(i, r.items.length, `${i + 1} / ${r.items.length} — ${c.name}`);
        const spec = kind === 'federal' ? { ...d.spec, number: c.number, fields: c.data } : d.spec;
        const j = await TC.render.toJpeg(kind, spec, q), pdf = TC.pdf([j]);
        if (S.settings.storePdf !== false) { try { await TC.api('PUT', `/certs/${c.id}/pdf`, { pdf: TC.b64(pdf) }); c.hasPdf = true } catch (e) { console.error(e) } }
        rows.push({ cert: c, pdf, jpeg: j }); await TC.sleep(0);
      }
    } finally { pg.close() }
    TC.refreshAll(); return rows;
  }
  /* لوحة النتائج بعد الاعتماد */
  function resultsHtml(rows) {
    return `<div class="cat tcdone"><b>✔ تم اعتماد وإصدار ${rows.length} شهادة وحفظها في الأرشيف</b><div class="bar noprint" style="margin-top:8px">${btn('تحميل الكل في ملف PDF واحد', 'TCX.resPdf()', 'pr')}${btn('تحميل ZIP (ملف لكل شهادة)', 'TCX.resZip()')}${btn('طباعة الكل', 'TCX.resPrint()')}${btn('فتح الأرشيف', "TCX.go('arc')")}</div></div><div class="tw rtw"><table class="rt"><thead><tr><th>#</th><th>الاسم</th><th>الرقم</th><th>الحجم</th><th></th></tr></thead>${rows.map((r, i) => `<tr><td data-l="#">${i + 1}</td><td data-l="الاسم">${h(r.cert.name)}</td><td data-l="الرقم"><bdi>${h(r.cert.number || '—')}</bdi></td><td data-l="الحجم">${TC.fmtBytes(r.pdf.length)}</td><td class="ac">${btn('تحميل PDF', `TCX.resOne(${i})`, 'pr')}${btn('طباعة', `TCX.resPrint(${i})`)}</td></tr>`).join('')}</table></div>`;
  }
  const RES = () => S.result.rows;
  TCX.resOne = i => { const r = RES()[i]; TC.download(new Blob([r.pdf], { type: 'application/pdf' }), fname(r.cert)) };
  TCX.resPdf = () => TC.download(new Blob([TC.pdf(RES().map(r => r.jpeg))], { type: 'application/pdf' }), (S.result.label || 'الشهادات') + '.pdf');
  TCX.resZip = () => TC.download(TC.zip(RES().map(r => ({ name: fname(r.cert), data: r.pdf }))), (S.result.label || 'الشهادات') + '.zip');
  TCX.resPrint = async i => { const rs = i == null ? RES() : [RES()[i]]; await TC.printImages(rs.map(r => URL.createObjectURL(new Blob([r.jpeg.jpeg], { type: 'image/jpeg' })))) };

  /* ======================================================================
     مولّد شهادات المشاركة والاتحادية (واجهة مشتركة)
  ====================================================================== */
  const G = { part: { stage: 'setup', tpl: null, footEdited: false, footer: '' }, fed: { stage: 'setup', date: TC.today(), start: '', order: 'list' } };
  async function loadSource(g) {
    const promos = await TC.needPromos(); g.promos = promos;
    if (S.genPromo !== undefined) { g.promoId = S.genPromo; g.sel = new Set(S.genSel || []); g.listIds = S.genList || null; S.genPromo = undefined; S.genSel = undefined; S.genList = undefined; g.stage = 'setup'; g.drafts = null; S.result = null }
    if (g.promoId === undefined) g.promoId = promos.length ? promos[0].id : '';
    if (g.promoId) { const d = await TC.api('GET', '/promotions/' + g.promoId); g.promo = d.promotion; g.people = d.persons; if (!g.sel) g.sel = new Set(d.persons.map(x => x.id)) }
    else { const all = await TC.needPersons(); g.promo = null; g.people = g.listIds ? all.filter(x => g.listIds.includes(x.id)) : all; if (!g.sel) g.sel = new Set(g.people.map(x => x.id)) }
  }
  const srcHtml = (g, key) => `<div class="cat"><b>١) الدفعة والأسماء</b><div class="bar"><label style="flex:2">الدفعة<select onchange="TCX.genPromo('${key}',this.value)">${g.promos.map(p => `<option value="${p.id}" ${g.promoId === p.id ? 'selected' : ''}>${h(p.name)} (${p.count})</option>`).join('')}<option value="" ${!g.promoId ? 'selected' : ''}>— أسماء من قاعدة الأشخاص / الاستيراد —</option></select></label></div>
    <label class="ck"><input type="checkbox" ${g.people.every(x => g.sel.has(x.id)) ? 'checked' : ''} onchange="TCX.genAll('${key}',this.checked)"> تحديد الكل (${g.sel.size} من ${g.people.length})</label><div class="tcpick">${g.people.map(x => `<label class="ck"><input type="checkbox" ${g.sel.has(x.id) ? 'checked' : ''} onchange="TCX.genOne('${key}','${x.id}',this.checked)"> ${h(x.ar)} <small><bdi>${h(x.en)}</bdi>${S.ov[x.id] ? ' · <span class="tcb ok">بيانات من Excel</span>' : ''}${key === 'part' && x.cert && x.cert.part ? ' · <span class="tcb">لها شهادة مشاركة</span>' : ''}${key === 'fed' && x.cert && x.cert.fed ? ` · <span class="tcb">لها اتحادية <bdi>${h(x.cert.fed)}</bdi></span>` : ''}</small></label>`).join('') || '<div class="em">لا يوجد أشخاص. أضف متكونين من «الدفعات» أو استورد ملف Excel.</div>'}</div></div>`;
  TCX.genPromo = async (key, v) => { const g = G[key]; g.promoId = v; g.sel = null; g.listIds = null; g.drafts = null; g.stage = 'setup'; TCX.render() };
  TCX.genAll = (key, on) => { const g = G[key]; g.sel = new Set(on ? g.people.map(x => x.id) : []); TCX.render() };
  TCX.genOne = (key, id, on) => { const g = G[key]; on ? g.sel.add(id) : g.sel.delete(id); const c = $('.tcpick')?.previousElementSibling; if (c) c.lastChild.textContent = ` تحديد الكل (${g.sel.size} من ${g.people.length})`; const u = $('#tcgcount'); if (u) u.textContent = g.sel.size; if (key === 'fed') fedNumbers() };
  const chosen = g => g.people.filter(x => g.sel.has(x.id));

  /* ---------- شهادات المشاركة ---------- */
  V.part = async () => {
    const g = G.part; await loadSource(g); const [st, tov] = await Promise.all([TC.needSettings(), TC.needTpl()]); if (!g.tpl) g.tpl = st.defaultTemplate || 'p9';
    if (g.stage === 'done' && S.result) return TC.setV(`<div class="bar noprint">${btn('← شهادات جديدة', "G_reset('part')")}</div>` + resultsHtml(S.result.rows));
    if (g.stage === 'drafts' && g.drafts) return partDrafts(g);
    const autoFooter = TC.footerText(st, g.promo && g.promo.level, g.promo && g.promo.session);
    TC.setV(`${srcHtml(g, 'part')}<div class="cat"><b>٢) القالب</b><div class="tcgal" id="pgal">${TC.render.templates.map(t => `<div class="tcgi ${g.tpl === t.id ? 'on' : ''}" onclick="TCX.pickTpl('${t.id}')"><canvas data-t="${t.id}"></canvas><b>${h(t.name)}</b></div>`).join('')}</div></div>
    <div class="cat"><b>٣) النص السفلي والمسؤولون</b><p class="tcnote">النص السفلي يُولَّد آليًا من مستوى الدفعة ورقم التجمع: <bdi>${h(autoFooter)}</bdi> — ويمكن تعديله لكل شهادة قبل الاعتماد. المسؤولون والأختام من «المسؤولون والأختام»، ومواضعها من «قوالب الشهادات ← تخصيص».</p>${!g.promo ? '<p class="tcwarn">⚠ لا توجد دفعة محددة: ستُستعمل بيانات التكوين من ملف Excel أو تُكمَّل يدويًا في المعاينة.</p>' : ''}</div>
    <div class="bar noprint">${btn('إنشاء شهادات المشاركة (<span id="tcgcount">' + g.sel.size + '</span>)', 'TCX.partGen()', 'pr')}</div>`);
    thumbs(g.tpl);
  };
  window.G_reset = k => { G[k].stage = 'setup'; G[k].drafts = null; S.result = null; TCX.render() };
  const SAMPLE = { nameAr: 'الاسم واللقب', dob: '2000-01-01', pob: 'المكان', level: 'FAF 1', session: 2, start: '2026-01-01', end: '2026-01-05', place: 'الوادي' };
  async function thumbs() {
    const st = await TC.needSettings(); const offs = await officialsNow();
    for (const cv of $$('#pgal canvas')) {
      const id = cv.dataset.t, f = { ...SAMPLE, footer: TC.footerText(st, 'FAF 1', 2) }, ov = (await TC.needTpl())[id] || {};
      const r = await TC.render.participation({ templateId: id, fields: f, settings: st, officials: offs, ov }, { width: 420 }); if (!cv.isConnected) return;
      cv.width = r.canvas.width; cv.height = r.canvas.height; cv.getContext('2d').drawImage(r.canvas, 0, 0);
    }
  }
  TCX.pickTpl = id => { G.part.tpl = id; $$('#pgal .tcgi').forEach(e => e.classList.toggle('on', e.querySelector('canvas').dataset.t === id)) };
  const partFieldsFor = (p, g, st) => { const o = S.ov[p.id] || {}, pm = g.promo || {}, level = o.level || pm.level || '', session = o.session || pm.session || null; return { nameAr: p.ar, dob: p.dob, pob: p.pob, level, session, start: o.start || pm.start || '', end: o.end || pm.end || '', place: o.place || pm.place || '', footer: TC.footerText(st, level, session), title: '' } };
  TCX.partGen = async () => {
    const g = G.part, st = await TC.needSettings(), ppl = chosen(g); if (!ppl.length) return TC.toast('حدّد متكونًا واحدًا على الأقل');
    const offs = await officialsNow(); g.drafts = [];
    for (const p of ppl) { const f = partFieldsFor(p, g, st); g.drafts.push({ personId: p.id, fields: f, spec: await partSpec(f, g.tpl, offs) }) }
    g.stage = 'drafts'; TCX.render();
  };
  async function partDrafts(g) {
    TC.setV(`<div class="bar noprint">${btn('← رجوع للإعداد', "G_reset('part')")}${btn('اعتماد وإصدار ' + g.drafts.length + ' شهادة', 'TCX.partIssue()', 'pr')}</div><p class="tcnote">راجع الشهادات (اضغط على أي شهادة للتكبير والتعديل). لا تُحفظ في الأرشيف ولا تُصدَّر إلا بعد «اعتماد وإصدار». القالب: <b>${h(TC.render.templates.find(t => t.id === g.tpl).name)}</b></p><div class="tcgal tcdr" id="tcdr">${g.drafts.map((d, i) => `<div class="tcgi" onclick="TCX.partEdit(${i})"><canvas id="dc${i}"></canvas><b>${h(d.fields.nameAr)}</b><span class="tcwb" id="dw${i}"></span></div>`).join('')}</div>`);
    for (let i = 0; i < g.drafts.length; i++) await drawDraft('part', i);
  }
  async function drawDraft(key, i) {
    const g = G[key], d = g.drafts[i], cv = $('#dc' + i); if (!cv) return;
    const r = await TC.render.draw(key === 'part' ? 'participation' : 'federal', key === 'fed' ? await fedSpec(d.fields, fedNo(i)) : d.spec, { width: 420 }); if (!cv.isConnected) return;
    cv.width = r.canvas.width; cv.height = r.canvas.height; cv.getContext('2d').drawImage(r.canvas, 0, 0); const w = $('#dw' + i); if (w) w.textContent = r.warns.length ? '⚠ ' + r.warns.length : '';
  }
  TCX.partEdit = i => {
    const g = G.part, d = g.drafts[i];
    TC.editCert({ kind: 'participation', fields: d.fields, title: 'مراجعة شهادة: ' + d.fields.nameAr, autoFooter: true, nav: { i, n: g.drafts.length, go: dir => TCX.partEdit((i + dir + g.drafts.length) % g.drafts.length) }, makeSpec: async f => { d.spec = await partSpec(f, g.tpl, d.spec.officials); return d.spec }, onApply: async (f, nav) => { d.fields = f; d.spec = await partSpec(f, g.tpl, d.spec.officials); if (!nav) drawDraft('part', i) } });
  };
  TCX.partIssue = async () => {
    const g = G.part; if (!await TC.confirm(`اعتماد وإصدار <b>${g.drafts.length}</b> شهادة مشاركة وحفظها في الأرشيف؟`, { ok: 'اعتماد وإصدار' })) return;
    try {
      const rows = await issueBatch('participation', { drafts: g.drafts, templateId: g.tpl, promotionId: g.promoId }); if (!rows) return;
      S.result = { rows, label: 'شهادات المشاركة' + (g.promo ? ' - ' + TC.safeName(g.promo.name) : '') }; g.stage = 'done'; TC.toast('تم الإصدار'); TCX.render();
    } catch (e) { err(e) }
  };

  /* ---------- شهادات الاتحادية ---------- */
  const fedNo = i => G.fed.date && G.fed.start ? TC.fmtNo(G.fed.date, +G.fed.start + i) : '';
  const fedFieldsFor = p => ({ nameAr: p.ar || '', nameEn: p.en || '', dobAr: p.dob || '', pobAr: p.pob || '', dobEn: p.dobEn || '', pobEn: p.pobEn || '' });
  V.fed = async () => {
    const g = G.fed; await loadSource(g); const last = (await TC.api('GET', '/numbering/last')).last; g.last = last; if (!g.start) g.start = last ? last.seq + 1 : '';
    if (g.stage === 'done' && S.result) return TC.setV(`<div class="bar noprint">${btn('← شهادات جديدة', "G_reset('fed')")}</div>` + resultsHtml(S.result.rows));
    if (g.stage === 'drafts' && g.drafts) return fedDrafts(g);
    TC.setV(`${srcHtml(g, 'fed')}<div class="cat"><b>٢) ترقيم الشهادات</b><p class="tcnote">الصيغة <bdi>DDMMYYYY/NNN</bdi>: التاريخ يُدخل مرة واحدة، ورقم البداية يدويًا، وتُولَّد الأرقام بالتتابع حسب ترتيب الأسماء. ${g.last ? `آخر رقم مستعمل: <b><bdi>${h(g.last.number)}</bdi></b>.` : 'لم تصدر شهادات مرقمة بعد.'}</p><div class="g2">${fld('تاريخ الترقيم', `<input type="date" id="fn_date" value="${g.date}" oninput="TCX.fedParam()">`)}${fld('رقم البداية', `<input type="number" id="fn_start" min="1" value="${g.start}" oninput="TCX.fedParam()" placeholder="مثال: 445">`)}</div><label>ترتيب منح الأرقام<select id="fn_ord" onchange="TCX.fedParam()"><option value="list" ${g.order === 'list' ? 'selected' : ''}>حسب ترتيب القائمة</option><option value="name" ${g.order === 'name' ? 'selected' : ''}>حسب الاسم (أبجدي)</option></select></label><div id="fn_prev"></div></div>
    <div class="cat"><b>٣) التصميم</b><p class="tcnote">التصميم ثابت (شهادة مدرب فيدرالي المستوى 2 — FAF 2) ولا يتغير؛ تُملأ فقط الحقول الديناميكية. لا يُترجم الاسم آليًا: يمكن تعديل الاسم الإنجليزي لكل شخص في المعاينة.</p></div>
    <div class="bar noprint">${btn('معاينة وإنشاء شهادات الاتحادية (<span id="tcgcount">' + g.sel.size + '</span>)', 'TCX.fedGen()', 'pr')}</div>`);
    fedNumbers();
  };
  const fedList = g => { const l = chosen(g); return g.order === 'name' ? l.slice().sort((a, b) => (a.ar || a.en).localeCompare(b.ar || b.en, 'ar')) : l };
  TCX.fedParam = () => { const g = G.fed; g.date = $('#fn_date').value; g.start = $('#fn_start').value; g.order = $('#fn_ord').value; fedNumbers() };
  const fedNumbers = TC.debounce(async () => {
    const g = G.fed, box = $('#fn_prev'); if (!box) return; const l = fedList(g);
    if (!l.length) return box.innerHTML = '<div class="em">حدّد أسماء</div>';
    if (!TC.isIso(g.date) || !(+g.start >= 1)) return box.innerHTML = '<p class="tcwarn">أدخل تاريخ الترقيم ورقم البداية لمعاينة الأرقام.</p>';
    try {
      const r = await TC.api('POST', '/numbering/check', { date: g.date, start: +g.start, count: l.length }); g.conflicts = r.conflicts; const bad = new Set(r.conflicts.map(c => c.number));
      box.innerHTML = (r.conflicts.length ? `<p class="tcwarn">⛔ أرقام مستعملة مسبقًا (${r.conflicts.length}) — غيّر رقم البداية: ${r.conflicts.slice(0, 6).map(c => `<bdi>${h(c.number)}</bdi>`).join('، ')}</p>` : '<p class="ok">✔ الأرقام متاحة ولا تعارض فيها.</p>') + (r.serialOther.length ? `<p class="tcnote">تنبيه: الرقم التسلسلي نفسه مستعمل بتاريخ آخر (${r.serialOther.slice(0, 3).map(c => `<bdi>${h(c.number)}</bdi>`).join('، ')}).</p>` : '') + `<div class="tw"><table><tr><th>#</th><th>الرقم</th><th>الاسم</th></tr>${l.slice(0, 60).map((p, i) => `<tr class="${bad.has(r.numbers[i]) ? 'bad' : ''}"><td>${i + 1}</td><td><bdi>${r.numbers[i]}</bdi></td><td>${h(p.ar)}</td></tr>`).join('')}${l.length > 60 ? `<tr><td colspan="3" class="em">… و${l.length - 60} أخرى</td></tr>` : ''}</table></div>`;
    } catch (e) { box.innerHTML = `<p class="tcwarn">${h(e.message)}</p>` }
  }, 300);
  TCX.fedGen = async () => {
    const g = G.fed, l = fedList(g); if (!l.length) return TC.toast('حدّد متكونًا واحدًا على الأقل');
    if (!TC.isIso(g.date)) return TC.toast('أدخل تاريخ الترقيم'); if (!(+g.start >= 1)) return TC.toast('أدخل رقم البداية');
    if (g.conflicts && g.conflicts.length) return TC.toast('⛔ توجد أرقام مستعملة مسبقًا، غيّر رقم البداية');
    g.drafts = l.map(p => ({ personId: p.id, fields: fedFieldsFor(p) })); g.stage = 'drafts'; TCX.render();
  };
  async function fedDrafts(g) {
    TC.setV(`<div class="bar noprint">${btn('← رجوع للإعداد', "G_reset('fed')")}${btn('اعتماد وإصدار ' + g.drafts.length + ' شهادة', 'TCX.fedIssue()', 'pr')}</div><p class="tcnote">اضغط على أي شهادة للتكبير وتعديل الاسم العربي/الإنجليزي والميلاد. الأرقام: من <bdi>${fedNo(0)}</bdi> إلى <bdi>${fedNo(g.drafts.length - 1)}</bdi>.</p><div class="tcgal tcdr" id="tcdr">${g.drafts.map((d, i) => `<div class="tcgi" onclick="TCX.fedEdit(${i})"><canvas id="dc${i}"></canvas><b>${h(d.fields.nameAr)}</b><small><bdi>${fedNo(i)}</bdi></small><span class="tcwb" id="dw${i}"></span></div>`).join('')}</div>`);
    for (let i = 0; i < g.drafts.length; i++) await drawDraft('fed', i);
  }
  TCX.fedEdit = i => {
    const g = G.fed, d = g.drafts[i];
    TC.editCert({ kind: 'federal', fields: d.fields, title: `مراجعة شهادة: ${d.fields.nameAr} — ${fedNo(i)}`, nav: { i, n: g.drafts.length, go: dir => TCX.fedEdit((i + dir + g.drafts.length) % g.drafts.length) }, makeSpec: f => fedSpec(f, fedNo(i)), onApply: (f, nav) => { d.fields = f; if (!nav) drawDraft('fed', i) } });
  };
  TCX.fedIssue = async () => {
    const g = G.fed, bad = g.drafts.filter(d => !d.fields.nameAr || !d.fields.nameEn);
    if (bad.length) return TC.toast(`⛔ الاسم العربي والإنجليزي مطلوبان (${bad.length} ناقصة): ${bad[0].fields.nameAr || bad[0].fields.nameEn || ''}`);
    if (!await TC.confirm(`اعتماد وإصدار <b>${g.drafts.length}</b> شهادة اتحادية بالأرقام من <bdi>${fedNo(0)}</bdi> إلى <bdi>${fedNo(g.drafts.length - 1)}</bdi>؟ لا يمكن إعادة استعمال هذه الأرقام.`, { ok: 'اعتماد وإصدار' })) return;
    try {
      const drafts = []; for (let i = 0; i < g.drafts.length; i++) drafts.push({ ...g.drafts[i], spec: await fedSpec(g.drafts[i].fields, fedNo(i)) });
      const rows = await issueBatch('federal', { drafts, templateId: 'faf2', promotionId: g.promoId, date: g.date, start: +g.start }); if (!rows) return;
      S.result = { rows, label: 'شهادات الاتحادية FAF2' + (g.promo ? ' - ' + TC.safeName(g.promo.name) : '') }; g.stage = 'done'; g.start = ''; TC.toast('تم الإصدار'); TCX.render();
    } catch (e) { if (e.data && e.data.code === 'NUM_CONFLICT') { G.fed.stage = 'setup'; TCX.render() } err(e) }
  };

  /* ======================================================================
     قوالب الشهادات: معرض + معاينة + تخصيص (ألوان ومواضع الأختام)
  ====================================================================== */
  V.tpl = async () => {
    const [st, ov] = await Promise.all([TC.needSettings(), TC.needTpl(true)]);
    TC.setV(`<p class="tcnote">تسعة قوالب لشهادة المشاركة بتصاميم وتخطيطات مختلفة، كلها بحجم A4 أفقي ومناسبة للطباعة. القالب الافتراضي يُختار تلقائيًا عند إنشاء الشهادات. تصميم شهادة الاتحادية ثابت ولا يُعدَّل.</p><div class="tcgal tcgal2" id="tgal">${TC.render.templates.map(t => `<div class="tcgi ${st.defaultTemplate === t.id ? 'on' : ''}"><canvas data-t="${t.id}" onclick="TCX.tplPreview('${t.id}')"></canvas><b>${h(t.name)}${ov[t.id] && Object.keys(ov[t.id]).length ? ' <span class="tcb">مخصَّص</span>' : ''}</b><small>${h(t.desc)}</small><div class="ac">${btn('معاينة', `TCX.tplPreview('${t.id}')`)}${btn('تخصيص', `TCX.tplCustom('${t.id}')`)}${st.defaultTemplate === t.id ? '<span class="tcb ok">الافتراضي</span>' : btn('اجعله افتراضيًا', `TCX.tplDefault('${t.id}')`, 'pr')}</div></div>`).join('')}<div class="tcgi"><canvas data-fed="1" onclick="TCX.fedPreview()"></canvas><b>شهادة الاتحادية FAF 2</b><small>النموذج الرسمي الثابت — لا يمكن تغيير تصميمه، وتُملأ حقوله فقط.</small><div class="ac">${btn('معاينة', 'TCX.fedPreview()')}<span class="tcb">🔒 ثابت</span></div></div></div>`);
    thumbs2();
  };
  async function thumbs2() {
    const st = await TC.needSettings(), offs = await officialsNow(), tov = await TC.needTpl();
    for (const cv of $$('#tgal canvas')) {
      let r; if (cv.dataset.fed) r = await TC.render.federal({ fields: { nameAr: 'الاسم واللقب', nameEn: 'FULL NAME', dobAr: '2000-01-01', pobAr: 'المكان', dobEn: '01/01/2000', pobEn: 'PLACE' }, number: '01012026/001', settings: st }, { width: 420 });
      else r = await TC.render.participation({ templateId: cv.dataset.t, fields: { ...SAMPLE, footer: TC.footerText(st, 'FAF 1', 2) }, settings: st, officials: offs, ov: tov[cv.dataset.t] || {} }, { width: 420 });
      if (!cv.isConnected) return; cv.width = r.canvas.width; cv.height = r.canvas.height; cv.getContext('2d').drawImage(r.canvas, 0, 0);
    }
  }
  const previewModal = (title, drawFn, extra) => { let zoom = 100, seq = 0; const m = TC.modal({ title, xl: true, html: `<div class="bar tczoom"><label style="flex:1">التكبير <span id="pv_zl">100%</span><input id="pv_z" type="range" min="50" max="300" step="10" value="100"></label></div><div id="pv_w"></div><div class="tcscroll"><canvas id="pv_c"></canvas></div>${extra || ''}`, buttons: [{ t: 'إغلاق' }] }); const draw = async () => { const my = ++seq, base = Math.min(900, m.el.clientWidth - 70), r = await drawFn(Math.max(600, Math.round(base * zoom / 100 * Math.min(2, window.devicePixelRatio || 1)))); if (my !== seq) return; const cv = $('#pv_c', m.el); cv.width = r.canvas.width; cv.height = r.canvas.height; cv.style.width = Math.round(base * zoom / 100) + 'px'; cv.getContext('2d').drawImage(r.canvas, 0, 0); $('#pv_w', m.el).innerHTML = r.warns.map(x => `<div class="tcwarn">⚠ ${h(x)}</div>`).join('') }; $('#pv_z', m.el).oninput = e => { zoom = +e.target.value; $('#pv_zl', m.el).textContent = zoom + '%'; draw() }; draw(); return m };
  TCX.tplPreview = async id => { const st = await TC.needSettings(), offs = await officialsNow(), tov = await TC.needTpl(); previewModal('معاينة القالب: ' + TC.render.templates.find(t => t.id === id).name, w => TC.render.participation({ templateId: id, fields: { ...SAMPLE, footer: TC.footerText(st, 'FAF 1', 2) }, settings: st, officials: offs, ov: tov[id] || {} }, { width: w })) };
  TCX.fedPreview = async () => { const st = await TC.needSettings(); previewModal('معاينة شهادة الاتحادية FAF 2', w => TC.render.federal({ fields: { nameAr: 'الاسم واللقب', nameEn: 'FULL NAME', dobAr: '2000-01-01', pobAr: 'المكان', dobEn: '01/01/2000', pobEn: 'PLACE' }, number: '01012026/001', settings: st }, { width: w })) };
  TCX.tplDefault = async id => { try { S.settings = (await TC.api('PUT', '/settings', { ...S.settings, defaultTemplate: id })).settings; G.part.tpl = null; TCX.render() } catch (e) { err(e) } };
  TCX.tplCustom = async id => {
    const [st, tov] = await Promise.all([TC.needSettings(), TC.needTpl()]), offs = await officialsNow(), tp = TC.render.templates.find(t => t.id === id);
    const ov = JSON.parse(JSON.stringify(tov[id] || {})); ov.colors = ov.colors || {}; ov.slots = ov.slots || {};
    const pal = { ...tp.pal, ...ov.colors }, D = TC.render.defaultSlot; let seq = 0, zoom = 100;
    const slotRows = POS.map(p => `<div class="cat"><b>${TC.render.POS[p]}</b><div class="tcsl">${[['sx', 'الختم ↔', -300, 300], ['sy', 'الختم ↕', -120, 160], ['sw', 'حجم الختم', 40, 260], ['gx', 'التوقيع ↔', -200, 200], ['gy', 'التوقيع ↕', -120, 160], ['gw', 'حجم التوقيع', 40, 260], ['nx', 'الاسم ↔', -200, 200], ['ny', 'الاسم ↕', -80, 120]].map(([k, l, a, b]) => `<label>${l} <span id="sv_${p}_${k}">${(ov.slots[p] || {})[k] ?? D[k]}</span><input type="range" data-p="${p}" data-k="${k}" min="${a}" max="${b}" value="${(ov.slots[p] || {})[k] ?? D[k]}"></label>`).join('')}</div></div>`).join('');
    const m = TC.modal({
      title: 'تخصيص القالب: ' + tp.name, xl: true, sticky: true, html: `<div class="tcedit"><div class="tcform tcform1"><div class="cat"><b>ألوان القالب</b><div class="tccol">${['c1', 'c2', 'c3'].map((k, i) => `<label>اللون ${i + 1}<input type="color" data-c="${k}" value="${pal[k]}"></label>`).join('')}</div></div>${slotRows}<p class="tcnote">تنطبق مواضع الأختام والتوقيعات والأسماء على هذا القالب فقط، وتُحفظ لاستعمالها في الشهادات اللاحقة. تُرسم الصور بحسب أول مسؤول نشط لكل منصب.</p></div><div class="tcprev"><div class="bar tczoom"><label style="flex:1">التكبير <span id="tz_l">100%</span><input id="tz" type="range" min="50" max="250" step="10" value="100"></label></div><div id="tz_w"></div><div class="tcscroll"><canvas id="tz_c"></canvas></div></div></div>`,
      buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => { try { await TC.api('PUT', '/templates/' + id, { overrides: ov }); S.tplOv = null; TC.toast('تم حفظ التخصيص'); TCX.render() } catch (e) { err(e); return false } } }, { t: 'استعادة الافتراضي', cls: 'dg', fn: async () => { await TC.api('DELETE', '/templates/' + id); S.tplOv = null; TC.toast('تمت الاستعادة'); TCX.render() } }, { t: 'إلغاء' }]
    });
    const draw = async () => { const my = ++seq, base = Math.min(780, m.el.clientWidth - 420 > 400 ? m.el.clientWidth - 440 : m.el.clientWidth - 70), r = await TC.render.participation({ templateId: id, fields: { ...SAMPLE, footer: TC.footerText(st, 'FAF 1', 2) }, settings: st, officials: offs, ov }, { width: Math.max(500, Math.round(base * zoom / 100 * Math.min(2, window.devicePixelRatio || 1))) }); if (my !== seq) return; const cv = $('#tz_c', m.el); cv.width = r.canvas.width; cv.height = r.canvas.height; cv.style.width = Math.round(base * zoom / 100) + 'px'; cv.getContext('2d').drawImage(r.canvas, 0, 0); $('#tz_w', m.el).innerHTML = r.warns.map(x => `<div class="tcwarn">⚠ ${h(x)}</div>`).join('') };
    const dd = TC.debounce(draw, 60);
    $$('input[data-c]', m.el).forEach(i => i.oninput = () => { ov.colors[i.dataset.c] = i.value; dd() });
    $$('input[data-p]', m.el).forEach(i => i.oninput = () => { const p = i.dataset.p, k = i.dataset.k; (ov.slots[p] = ov.slots[p] || {})[k] = +i.value; $(`#sv_${p}_${k}`, m.el).textContent = i.value; dd() });
    $('#tz', m.el).oninput = e => { zoom = +e.target.value; $('#tz_l', m.el).textContent = zoom + '%'; dd() }; draw();
  };

  /* ======================================================================
     استيراد Excel: نموذج، قراءة، مطابقة الأعمدة، تحقق، مراجعة، اعتماد
  ====================================================================== */
  const HDR = { part: [['ar', 'الاسم واللقب بالعربية'], ['en', 'الاسم واللقب بالإنجليزية'], ['dob', 'تاريخ الميلاد'], ['pob', 'مكان الميلاد'], ['dobEn', 'تاريخ الميلاد بالإنجليزية'], ['pobEn', 'مكان الميلاد بالإنجليزية'], ['level', 'مستوى التكوين'], ['session', 'رقم التجمع'], ['start', 'تاريخ البداية'], ['end', 'تاريخ النهاية'], ['place', 'مكان التكوين']], fed: [['ar', 'الاسم واللقب بالعربية'], ['en', 'الاسم واللقب بالإنجليزية'], ['dob', 'تاريخ الميلاد بالعربية'], ['pob', 'مكان الميلاد بالعربية'], ['dobEn', 'تاريخ الميلاد بالإنجليزية'], ['pobEn', 'مكان الميلاد بالإنجليزية']] };
  const ALLF = { ar: 'الاسم (عربي)', en: 'الاسم (إنجليزي)', dob: 'تاريخ الميلاد', pob: 'مكان الميلاد', dobEn: 'Date of birth', pobEn: 'Place of birth', level: 'مستوى التكوين', session: 'رقم التجمع', start: 'تاريخ البداية', end: 'تاريخ النهاية', place: 'مكان التكوين', notes: 'ملاحظات' };
  const EXAMPLES = { part: [['(مثال) محمد بن أحمد', '(Example) BEN AHMED Mohamed', '15/03/1985', 'الوادي', '15/03/1985', 'EL OUED', 'FAF 1', 2, '15/04/2026', '19/04/2026', 'الوادي'], ['(مثال) يوسف مراد', '(Example) MOURAD Youcef', '02/11/1990', 'ورقلة', '02/11/1990', 'OUARGLA', 'FAF 2', 1, '15/04/2026', '19/04/2026', 'الوادي']], fed: [['(مثال) محمد بن أحمد', '(Example) BEN AHMED Mohamed', '15/03/1985', 'الوادي', '15/03/1985', 'EL OUED'], ['(مثال) يوسف مراد', '(Example) MOURAD Youcef', '02/11/1990', 'ورقلة', '02/11/1990', 'OUARGLA']] };
  function detect(hd) {
    const n = TC.ak(hd).replace(/[^\p{L}\p{N} ]/gu, ' ').replace(/\s+/g, ' ').trim(); if (!n) return '';
    const en = /انجليزي|english|\ben\b|anglais/.test(n), has = r => r.test(n);
    if (has(/ملاحظ|note|remark|observ/)) return 'notes';
    if (has(/مكان.*(تكوين|دوره|تربص)|(lieu|place).*(formation|training|stage)/)) return 'place';
    if (has(/(تاريخ|date)/) && has(/(ميلاد|naissance|birth)/)) return en ? 'dobEn' : 'dob';
    if (has(/(مكان|lieu|place)/) && has(/(ميلاد|naissance|birth)/)) return en ? 'pobEn' : 'pob';
    if (has(/مستوي|level|niveau/)) return 'level'; if (has(/تجمع|session|stage/)) return 'session';
    if (has(/بدايه|debut|début|start|from/)) return 'start'; if (has(/نهايه|\bfin\b|\bend\b|to\b/)) return 'end'; if (has(/اسم|\bnom\b|name/)) return en ? 'en' : 'ar'; return '';
  }
  TCX.dlTemplate = type => {
    const hd = HDR[type].map(x => ({ v: x[1], s: 1 })), ex = EXAMPLES[type].map(r => r.map(v => ({ v, s: 3 })));
    const ins = [[{ v: 'تعليمات ملء النموذج', s: 1 }], ['• املأ الأعمدة في ورقة «البيانات» ابتداءً من الصف الثاني، صفًا لكل شخص.'], ['• الاسم العربي مطلوب. الاسم الإنجليزي مطلوب لشهادات الاتحادية ويُكتب كما يجب أن يظهر (لا يُترجم آليًا).'], ['• التواريخ بصيغة JJ/MM/AAAA مثل 15/03/1985 (أو تاريخ Excel عادي).'], ['• الصفان الرماديان في ورقة «البيانات» أمثلة توضيحية يبدأ اسمها بـ (مثال) — يتجاهلهما النظام تلقائيًا، ويمكنك حذفهما.'], type === 'part' ? ['• أعمدة التكوين (المستوى، رقم التجمع، البداية، النهاية، المكان) اختيارية؛ الفارغ منها يُؤخذ من الدفعة المحددة.'] : ['• لا تغيّر عناوين الأعمدة ليتعرف عليها النظام تلقائيًا (ويمكنك مطابقتها يدويًا عند الاستيراد).'], ['• بعد الرفع تظهر معاينة وتحقق من الأخطاء والتكرار، ولا تُنشأ أي شهادة قبل أن تؤكد.']];
    TC.download(TC.xlsx.build([{ name: 'البيانات', rows: [Object.assign(hd, { _h: 30 }), ...ex], widths: HDR[type].map(() => 26), rtl: true, freeze: 1 }, { name: 'تعليمات', rows: ins, widths: [110], rtl: true }]), type === 'part' ? 'نموذج-استيراد-شهادات-المشاركة.xlsx' : 'نموذج-استيراد-شهادات-الاتحادية.xlsx');
  };
  const IMP = S.imp = { type: 'part', step: 1 };
  V.imp = async () => {
    const promos = await TC.needPromos(); if (S.impTarget !== undefined) { IMP.target = S.impTarget; S.impTarget = undefined; IMP.step = 1; IMP.rows = null }
    if (IMP.step === 3 && IMP.rows) return impReview(promos); if (IMP.step === 2 && IMP.sheet) return impMap(promos); if (IMP.step === 4) return impDone();
    TC.setV(`<div class="cat"><b>١) نوع الاستيراد والملف</b><div class="g2">${fld('نوع البيانات', `<select id="im_type" onchange="IMP_t(this.value)"><option value="part" ${IMP.type === 'part' ? 'selected' : ''}>شهادات المشاركة (بيانات المتكون + التكوين)</option><option value="fed" ${IMP.type === 'fed' ? 'selected' : ''}>شهادات الاتحادية (عربي + إنجليزي)</option></select>`)}${fld('إضافة المستوردين إلى الدفعة', `<select id="im_tg" onchange="IMP.target=this.value"><option value="">— بدون ربط بدفعة —</option>${promos.map(p => `<option value="${p.id}" ${IMP.target === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select>`)}</div><div class="bar noprint">${btn('تحميل نموذج Excel', 'TCX.dlTemplate(IMP.type)', 'pr')}<label style="flex:2">رفع ملف Excel (XLSX / XLS عند الدعم)<input type="file" id="im_f" accept=".xlsx,.xls,.xlsm" onchange="TCX.impFile(this)"></label></div><p class="tcnote">لا تُنشأ شهادات بمجرد الرفع: تُعرض معاينة وتحقق من الأخطاء والتكرار وتعدّل ما تريد ثم تؤكد.</p></div>`);
    window.IMP = IMP; window.IMP_t = v => { IMP.type = v };
  };
  TCX.impFile = async inp => {
    const f = inp.files[0]; if (!f) return;
    try { const sheets = await TC.xlsx.readFile(f); const sh = sheets.find(s => s.name === 'البيانات') || sheets.find(s => s.rows.some(r => r.some(c => c && String(c).trim()))); if (!sh) throw new Error('الملف فارغ'); IMP.sheet = sh; IMP.fileName = f.name; IMP.step = 2; IMP.map = null; TCX.render() } catch (e) { err(e); inp.value = '' }
  };
  function impMap() {
    const sh = IMP.sheet; let hr = 0, best = -1; sh.rows.slice(0, 10).forEach((r, i) => { const n = r.filter(c => detect(c)).length; if (n > best) { best = n; hr = i } }); if (IMP.hr == null || !IMP.map) { IMP.hr = hr; IMP.map = {}; (sh.rows[hr] || []).forEach((c, i) => { const f = detect(c); if (f && !Object.values(IMP.map).includes(i) && !(f in IMP.map)) IMP.map[f] = i }) }
    const hdrs = sh.rows[IMP.hr] || [], fields = Object.keys(ALLF);
    TC.setV(`<div class="bar noprint">${btn('← ملف آخر', 'IMP_back()')}</div><div class="cat"><b>٢) مطابقة أعمدة Excel مع حقول النظام</b><p class="tcnote">الملف: <b>${h(IMP.fileName)}</b> — ورقة «${h(sh.name)}» — ${sh.rows.length - IMP.hr - 1} صفًا. تمت المطابقة تلقائيًا؛ صحّح ما تحتاجه.</p><div class="g2">${fields.map(k => fld(ALLF[k] + (k === 'ar' ? ' *' : ''), `<select data-f="${k}"><option value="">— غير مستعمل —</option>${hdrs.map((c, i) => `<option value="${i}" ${IMP.map[k] === i ? 'selected' : ''}>${h(c || 'عمود ' + (i + 1))}</option>`).join('')}</select>`)).join('')}</div></div><div class="cat"><b>معاينة أول الصفوف</b><div class="tw"><table><tr>${hdrs.map(c => `<th>${h(c)}</th>`).join('')}</tr>${sh.rows.slice(IMP.hr + 1, IMP.hr + 6).map(r => `<tr>${hdrs.map((_, i) => `<td>${h(r[i] || '')}</td>`).join('')}</tr>`).join('')}</table></div></div><div class="bar noprint">${btn('متابعة: تحقق ومراجعة ←', 'TCX.impBuild()', 'pr')}</div>`);
    window.IMP_back = () => { IMP.step = 1; IMP.sheet = null; TCX.render() };
  }
  TCX.impBuild = async () => {
    const map = {}; $$('select[data-f]').forEach(s => { if (s.value !== '') map[s.dataset.f] = +s.value }); if (map.ar === undefined && map.en === undefined) return TC.toast('⛔ طابق عمود الاسم على الأقل');
    IMP.map = map; const sh = IMP.sheet, rows = [];
    for (const r of sh.rows.slice(IMP.hr + 1)) {
      if (!r || !r.some(c => c && String(c).trim())) continue; const o = { _src: r }; for (const k of Object.keys(ALLF)) o[k] = map[k] === undefined ? '' : String(r[map[k]] == null ? '' : r[map[k]]).trim();
      if (/^\(?(مثال|example)\)?/i.test(o.ar) || /^\(?(مثال|example)\)?/i.test(o.en)) continue;
      rows.push(o);
    }
    if (!rows.length) return TC.toast('⛔ لا توجد صفوف بيانات صالحة (الأمثلة تُتجاهل)');
    if (rows.length > 2000) return TC.toast('⛔ الحد الأقصى 2000 صف في العملية الواحدة');
    rows.forEach(o => { o.dob = TC.parseDate(o.dob); o.start = TC.parseDate(o.start); o.end = TC.parseDate(o.end); o.level = TC.normLevel(o.level); o.session = TC.parseSession(o.session) || '' });
    try { const m = await TC.api('POST', '/persons/match', { rows }); rows.forEach((o, i) => { o.match = m.matches[i]; o.action = o.match.length ? 'link' : 'create'; o.existingId = o.match[0] && o.match[0].id }) } catch (e) { return err(e) }
    const seen = new Map(); rows.forEach((o, i) => { const k = TC.ak(o.ar || o.en) + '|' + (o.dob || ''); if (seen.has(k)) { o.dupInFile = seen.get(k) + 1; o.action = 'skip' } else seen.set(k, i) });
    IMP.rows = rows; IMP.step = 3; TCX.render();
  };
  const validate = (o, type) => {
    const iss = [], w = [];
    if (!o.ar && !o.en) iss.push('الاسم مطلوب'); else if (type === 'part' && !o.ar) iss.push('الاسم العربي مطلوب'); else if (type === 'fed' && (!o.ar || !o.en)) w.push(!o.ar ? 'الاسم العربي ناقص' : 'الاسم الإنجليزي ناقص');
    for (const k of ['dob', 'start', 'end']) if (o[k] && !TC.isIso(o[k])) w.push((k === 'dob' ? 'تاريخ الميلاد' : k === 'start' ? 'تاريخ البداية' : 'تاريخ النهاية') + ' غير مفهوم (يُحفظ كنص)');
    if (!o.dob && !o.dobEn) w.push('تاريخ الميلاد فارغ'); if (!o.pob) w.push('مكان الميلاد فارغ');
    if (o.dupInFile) w.push(`مكرر في الملف (الصف ${o.dupInFile})`); if (o.match && o.match.length) w.push('موجود في قاعدة الأشخاص');
    return { iss, w };
  };
  function impReview(promos) {
    const rows = IMP.rows, part = IMP.type === 'part', cols = ['ar', 'en', 'dob', 'pob', 'dobEn', 'pobEn', ...(part ? ['level', 'session', 'start', 'end', 'place'] : [])];
    let errs = 0, warns = 0; const trs = rows.map((o, i) => { const v = validate(o, IMP.type); if (v.iss.length && o.action !== 'skip') errs++; else if (v.w.length) warns++; return `<tr class="${v.iss.length ? 'bad' : ''}"><td data-l="#">${i + 1}</td>${cols.map(k => `<td data-l="${ALLF[k]}"><input data-i="${i}" data-k="${k}" value="${h(['dob', 'start', 'end'].includes(k) ? TC.fmtDate(o[k]) : o[k])}" ${['en', 'dobEn', 'pobEn', 'level'].includes(k) ? 'dir="ltr"' : ''}></td>`).join('')}<td data-l="الحالة">${v.iss.map(x => `<span class="tcb bad">${h(x)}</span>`).join(' ')}${v.w.map(x => `<span class="tcb">${h(x)}</span>`).join(' ')}${v.iss.length || v.w.length ? '' : '<span class="tcb ok">سليم</span>'}</td><td data-l="الإجراء"><select data-i="${i}" data-a="1"><option value="create" ${o.action === 'create' ? 'selected' : ''}>إضافة كشخص جديد</option>${o.match && o.match.length ? `<option value="link" ${o.action === 'link' ? 'selected' : ''}>ربط بالموجود: ${h(o.match[0].ar)}</option>` : ''}<option value="skip" ${o.action === 'skip' ? 'selected' : ''}>تجاهل</option></select></td></tr>` }).join('');
    TC.setV(`<div class="bar noprint">${btn('← تعديل المطابقة', 'IMP_map()')}</div><div class="cat"><b>٣) مراجعة البيانات قبل الاعتماد</b><p class="tcnote">${rows.length} صفًا — <span class="${errs ? 'bad' : 'ok'}">${errs} خطأ يمنع الاستيراد</span> — ${warns} تنبيه. الهدف: <b>${h((promos.find(p => p.id === IMP.target) || {}).name || 'بدون دفعة')}</b>. عدّل أي خلية مباشرة. لا تُنشأ شهادات الآن.</p></div><div class="tw rtw"><table class="rt tcimp"><thead><tr><th>#</th>${cols.map(k => `<th>${ALLF[k]}</th>`).join('')}<th>الحالة</th><th>الإجراء</th></tr></thead>${trs}</table></div><div class="bar noprint">${btn('اعتماد الاستيراد (' + rows.filter(o => o.action !== 'skip').length + ')', 'TCX.impCommit()', 'pr')}</div>`);
    window.IMP_map = () => { IMP.step = 2; TCX.render() };
    $$('.tcimp input[data-i]').forEach(inp => inp.onchange = () => { const o = rows[+inp.dataset.i], k = inp.dataset.k; let v = inp.value.trim(); if (['dob', 'start', 'end'].includes(k)) v = TC.parseDate(v); if (k === 'level') v = TC.normLevel(v); if (k === 'session') v = TC.parseSession(v) || ''; o[k] = v; TCX.render() });
    $$('.tcimp select[data-a]').forEach(s => s.onchange = () => { rows[+s.dataset.i].action = s.value; TCX.render() });
  }
  TCX.impCommit = async () => {
    const rows = IMP.rows; let bad = 0; rows.forEach(o => { if (o.action !== 'skip' && validate(o, IMP.type).iss.length) bad++ });
    if (bad) return TC.toast(`⛔ صحّح ${bad} صفًا به أخطاء أو اختر «تجاهل»`);
    const payload = { promotionId: IMP.target || undefined, rows: rows.map(o => ({ ar: o.ar, en: o.en, dob: o.dob, pob: o.pob, dobEn: o.dobEn, pobEn: o.pobEn, notes: o.notes, action: o.action, existingId: o.existingId })) };
    let rp; try { rp = (await TC.api('POST', '/persons/import/preview', payload)).report } catch (e) { return err(e) }
    const line = (l, v, c = '') => `<tr><td>${l}</td><td class="${c}"><b>${v}</b></td></tr>`;
    if (!await TC.confirm(`<b>تقرير ما قبل الاستيراد</b><table class="rt" style="margin:8px 0">${line('أشخاص جدد', rp.newPersons)}${line('أشخاص موجودون مسبقًا', rp.existingPersons)}${line('مشاركات ستُضاف' + (IMP.target ? ' إلى الدفعة' : ''), IMP.target ? rp.participationsToAdd : 0)}${line('تكرارات (داخل الملف أو مشاركون مسبقًا)', rp.duplicates)}${line('سجلات بها أخطاء', rp.errors, rp.errors ? 'bad' : '')}${line('مستبعدة (تجاهل)', rp.skipped)}</table>${rp.errors || rp.duplicates - rp.alreadyInPromotion > 0 ? '<span class="bad">صحّح الأخطاء أو استبعد السجلات قبل المتابعة.</span><br>' : ''}الاستيراد كامل أو لا شيء: عند أي فشل يُتراجع عنه فلا تبقى بيانات ناقصة أو مكررة.`, { ok: 'اعتماد الاستيراد' })) return;
    try {
      const r = await TC.api('POST', '/persons/import', payload);
      const ids = []; r.ids.forEach((id, i) => { if (id) { ids.push(id); if (IMP.type === 'part') { const o = rows[i]; if (o.level || o.session || o.start || o.end || o.place) S.ov[id] = { level: o.level, session: o.session || null, start: o.start, end: o.end, place: o.place } } } });
      TC.refreshAll(); IMP.result = { ...r, idsList: ids }; IMP.step = 4; TCX.render();
    } catch (e) { err(e) }
  };
  function impDone() {
    const r = IMP.result;
    TC.setV(`<div class="cat tcdone"><b>✔ اكتمل الاستيراد</b><p>أشخاص جدد: <b>${r.created}</b> — مرتبطون بموجودين: <b>${r.linked}</b> — مشاركات أُضيفت للدفعة: <b>${r.addedToPromotion || 0}</b> — موجودون في الدفعة مسبقًا: <b>${r.alreadyInPromotion || 0}</b> — متجاهَل: <b>${r.skipped}</b>${r.errors.length ? ` — أخطاء: <b>${r.errors.length}</b>` : ''}</p></div><div class="bar noprint">${IMP.target ? btn('فتح الدفعة لإصدار الشهادات', `TCX.openPromo('${IMP.target}')`, 'pr') : ''}${btn('الأشخاص', "TCX.go('persons')")}${btn('استيراد ملف آخر', 'IMP_new()')}</div>`);
    window.IMP_gen = k => { S.genPromo = IMP.target || ''; S.genSel = new Set(r.idsList); S.genList = IMP.target ? null : r.idsList; G[k].promoId = undefined; G[k].sel = null; S.view = k; TCX.render() };
    window.IMP_new = () => { IMP.step = 1; IMP.sheet = null; IMP.rows = null; TCX.render() };
  }

  /* ======================================================================
     التصدير إلى Excel (بنفس أعمدة نموذج الاستيراد لإعادة الاستيراد لاحقًا)
  ====================================================================== */
  const EX = { kind: 'persons', promo: '', sel: null };
  V.exp = async () => {
    const promos = await TC.needPromos(); let people = [];
    if (EX.promo) people = (await TC.api('GET', '/promotions/' + EX.promo)).persons; else people = await TC.needPersons();
    if (!EX.sel) EX.sel = new Set(people.map(p => p.id)); S.expPeople = people;
    TC.setV(`<div class="cat"><b>ما الذي تريد تصديره؟</b><div class="g2">${fld('النوع', `<select onchange="EX.kind=this.value">${[['persons', 'قائمة المتكونين (قابلة لإعادة الاستيراد)'], ['part', 'بيانات شهادات المشاركة (+ التواريخ والحالة)'], ['fed', 'بيانات شهادات الاتحادية (+ الأرقام والتواريخ والحالة)']].map(([k, t]) => `<option value="${k}" ${EX.kind === k ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}${fld('الدفعة', `<select onchange="EX_p(this.value)"><option value="">كل الأشخاص</option>${promos.map(p => `<option value="${p.id}" ${EX.promo === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select>`)}</div><label class="ck"><input type="checkbox" onchange="EX_all(this.checked)" ${people.every(p => EX.sel.has(p.id)) ? 'checked' : ''}> الكل (${EX.sel.size} من ${people.length}) — أو حدّد أسماء معينة فقط:</label><div class="tcpick">${people.map(p => `<label class="ck"><input type="checkbox" ${EX.sel.has(p.id) ? 'checked' : ''} onchange="EX_o('${p.id}',this.checked)"> ${h(p.ar)} <small><bdi>${h(p.en)}</bdi></small></label>`).join('')}</div></div><div class="bar noprint">${btn('تصدير إلى Excel', 'TCX.doExport()', 'pr')}${btn('الأرشيف: تحميل الشهادات PDF / ZIP', "TCX.go('arc')")}</div>`);
    window.EX = EX; window.EX_p = v => { EX.promo = v; EX.sel = null; TCX.render() }; window.EX_all = on => { EX.sel = new Set(on ? S.expPeople.map(p => p.id) : []); TCX.render() }; window.EX_o = (id, on) => { on ? EX.sel.add(id) : EX.sel.delete(id) };
  };
  TCX.exportPromo = (id, selOnly) => { EX.promo = id; EX.sel = selOnly ? new Set(S.sel) : null; EX.kind = 'persons'; S.view = 'exp'; TCX.render() };
  const tx = v => ({ v: String(v == null ? '' : v), s: 4 });
  TCX.doExport = async () => {
    try {
      const ids = [...EX.sel], ppl = S.expPeople.filter(p => EX.sel.has(p.id)); if (!ids.length) return TC.toast('حدّد أسماء للتصدير');
      let hd, rows, name; const D = v => tx(TC.fmtDate(v));
      if (EX.kind === 'persons') { hd = HDR.part.slice(0, 6).map(x => x[1]).concat(['ملاحظات']); rows = ppl.map(p => [tx(p.ar), tx(p.en), D(p.dob), tx(p.pob), tx(p.dobEn), tx(p.pobEn), tx(p.notes)]); name = 'متكونون' }
      else {
        const q = '?kind=' + (EX.kind === 'part' ? 'participation' : 'federal') + (EX.promo ? '&promotion=' + EX.promo : '') + '&history=1&limit=2000', cs = (await TC.api('GET', '/certs' + q)).items.filter(c => EX.sel.has(c.personId)), st = { issued: 'سارية', cancelled: 'ملغاة', superseded: 'نسخة سابقة' };
        if (EX.kind === 'part') { hd = HDR.part.map(x => x[1]).concat(['الدفعة', 'تاريخ الإصدار', 'حالة الشهادة', 'النسخة']); rows = cs.map(c => [tx(c.data.nameAr), tx(''), D(c.data.dob), tx(c.data.pob), tx(''), tx(''), tx(c.data.level), tx(c.data.session), D(c.data.start), D(c.data.end), tx(c.data.place), tx(c.promotionName), tx(TC.fmtDT(c.issuedAt)), tx(st[c.status]), tx(c.version)]); name = 'شهادات-المشاركة' }
        else { hd = HDR.fed.map(x => x[1]).concat(['رقم الشهادة', 'تاريخ الترقيم', 'تاريخ الإصدار', 'حالة الشهادة', 'النسخة']); rows = cs.map(c => [tx(c.data.nameAr), tx(c.data.nameEn), D(c.data.dobAr), tx(c.data.pobAr), tx(c.data.dobEn), tx(c.data.pobEn), tx(c.number), D(c.issueDate), tx(TC.fmtDT(c.issuedAt)), tx(st[c.status]), tx(c.version)]); name = 'شهادات-الاتحادية' }
        if (!rows.length) return TC.toast('لا توجد شهادات صادرة لهذه الأسماء');
      }
      const blob = TC.xlsx.build([{ name: 'البيانات', rows: [hd.map(v => ({ v, s: 1 })), ...rows], widths: hd.map(() => 24), rtl: true, freeze: 1 }]);
      TC.download(blob, `${name}-${TC.today()}.xlsx`); TC.toast('تم التصدير');
    } catch (e) { err(e) }
  };

  /* ======================================================================
     الأرشيف المركزي
  ====================================================================== */
  const AR = S.arc = { kind: '', q: '', promo: '', number: '', from: '', to: '', status: '', history: false, sel: new Set(), items: [], total: 0 };
  V.arc = async () => {
    const promos = await TC.needPromos(), q = new URLSearchParams(); for (const k of ['kind', 'q', 'promo', 'number', 'from', 'to', 'status']) if (AR[k]) q.set(k === 'promo' ? 'promotion' : k, AR[k]); if (AR.history) q.set('history', '1'); q.set('limit', '300');
    const d = await TC.api('GET', '/certs?' + q); AR.items = d.items; AR.total = d.total;
    const f = (l, i, c = '') => `<label class="${c}">${l}${i}</label>`;
    TC.setV(`<div class="cat noprint"><div class="bar">${f('الاسم واللقب', `<input id="ar_q" value="${h(AR.q)}" placeholder="بحث بالاسم…">`, 'w2')}${f('رقم الشهادة', `<input id="ar_n" dir="ltr" value="${h(AR.number)}" placeholder="مثال: 22042026/445">`)}${f('النوع', `<select id="ar_k"><option value="">الكل</option><option value="participation" ${AR.kind === 'participation' ? 'selected' : ''}>شهادة مشاركة</option><option value="federal" ${AR.kind === 'federal' ? 'selected' : ''}>شهادة اتحادية</option></select>`)}${f('الدفعة', `<select id="ar_p"><option value="">الكل</option>${promos.map(p => `<option value="${p.id}" ${AR.promo === p.id ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select>`)}${f('من تاريخ الإصدار', `<input type="date" id="ar_f" value="${AR.from}">`)}${f('إلى', `<input type="date" id="ar_t" value="${AR.to}">`)}${f('الحالة', `<select id="ar_s"><option value="">السارية</option><option value="cancelled" ${AR.status === 'cancelled' ? 'selected' : ''}>الملغاة</option><option value="superseded" ${AR.status === 'superseded' ? 'selected' : ''}>النسخ السابقة</option></select>`)}</div><label class="ck"><input type="checkbox" id="ar_h" ${AR.history ? 'checked' : ''}> إظهار كل النسخ (السارية والملغاة والسابقة)</label>${btn('بحث', 'TCX.arSearch()', 'pr')} ${btn('مسح الفلاتر', 'TCX.arClear()')}</div>
    <div class="bar noprint tcsel"><span>${AR.items.length} من ${AR.total} — المحدد: <b id="ar_sc">${AR.sel.size}</b></span>${btn('ZIP للمحددين', 'TCX.arZip()')}${btn('PDF واحد للمحددين', 'TCX.arPdf()')}${btn('طباعة المحددين', 'TCX.arPrint()')}</div>
    <div class="tw rtw"><table class="rt"><thead><tr><th><input type="checkbox" onchange="TCX.arAll(this.checked)" aria-label="الكل"></th><th>المتكون</th><th>النوع</th><th>الدفعة</th><th>الرقم</th><th>تاريخ الإصدار</th><th>القالب</th><th>الحالة</th><th></th></tr></thead>${AR.items.map(c => `<tr><td><input type="checkbox" class="arc" data-id="${c.id}" ${AR.sel.has(c.id) ? 'checked' : ''} onchange="TCX.arOne('${c.id}',this.checked)"></td><td data-l="المتكون"><b>${h(c.name)}</b></td><td data-l="النوع">${c.kind === 'federal' ? 'اتحادية FAF2' : 'مشاركة'}</td><td data-l="الدفعة">${h(c.promotionName)}</td><td data-l="الرقم"><bdi>${h(c.number || '—')}</bdi></td><td data-l="التاريخ">${TC.fmtDT(c.issuedAt)}</td><td data-l="القالب">${c.engine === 'design' ? h(c.designName) : c.kind === 'federal' ? 'الأصلي' : h((TC.render.templates.find(t => t.id === c.templateId) || {}).name || c.templateId)}</td><td data-l="الحالة">${TC.statusLabel(c)}${c.hasPdf ? ' <span class="tcb">PDF محفوظ</span>' : ''}</td><td class="ac">${btn('تحميل PDF', `TCX.arDl('${c.id}')`, 'pr')}${btn('عرض', `TCX.arView('${c.id}')`)}${c.status === 'issued' ? btn('تعديل وإعادة إصدار', `TCX.arReissue('${c.id}')`) : ''}${c.status === 'issued' ? btn('إلغاء', `TCX.arCancel('${c.id}')`, 'dg') : ''}${btn('السجل', `TCX.arLog('${c.id}')`)}</td></tr>`).join('') || '<tr><td colspan="9" class="em">لا توجد شهادات مطابقة</td></tr>'}</table></div>`);
    ['ar_q', 'ar_n'].forEach(i => $('#' + i).addEventListener('keydown', e => { if (e.key === 'Enter') TCX.arSearch() }));
  };
  TCX.arSearch = () => { Object.assign(AR, { q: $('#ar_q').value, number: $('#ar_n').value, kind: $('#ar_k').value, promo: $('#ar_p').value, from: $('#ar_f').value, to: $('#ar_t').value, status: $('#ar_s').value, history: $('#ar_h').checked }); TCX.render() };
  TCX.arClear = () => { Object.assign(AR, { q: '', number: '', kind: '', promo: '', from: '', to: '', status: '', history: false }); TCX.render() };
  TCX.arOne = (id, on) => { on ? AR.sel.add(id) : AR.sel.delete(id); $('#ar_sc').textContent = AR.sel.size };
  TCX.arAll = on => { AR.items.forEach(c => on ? AR.sel.add(c.id) : AR.sel.delete(c.id)); $$('.arc').forEach(c => c.checked = on); $('#ar_sc').textContent = AR.sel.size };
  const picked = () => { const l = AR.items.filter(c => AR.sel.has(c.id)); if (!l.length) TC.toast('حدّد شهادات أولًا'); return l };
  TCX.arDl = async id => { const c = AR.items.find(x => x.id === id); try { await TC.needSettings(); const b = await TC.certPdfBytes(c); TC.download(new Blob([b], { type: 'application/pdf' }), fname(c)) } catch (e) { err(e) } };
  TCX.arView = async id => { try { const c = (await TC.api('GET', '/certs/' + id)).cert, sp = await specFromCert(c); previewModal(`${c.name}${c.number ? ' — ' + c.number : ''} (نسخة ${c.version})`, w => TC.render.draw(sp.kind, sp, { width: w })) } catch (e) { err(e) } };
  TCX.arZip = async () => { const l = picked(); if (!l.length) return; await TC.needSettings(); const pg = TC.progress('تجهيز ملف ZIP…'); try { const files = []; for (let i = 0; i < l.length; i++) { pg.set(i, l.length); files.push({ name: fname(l[i]), data: await TC.certPdfBytes(l[i]) }) } TC.download(TC.zip(files), `الأرشيف-${TC.today()}.zip`) } catch (e) { err(e) } finally { pg.close() } };
  TCX.arPdf = async () => { const l = picked(); if (!l.length) return; await TC.needSettings(); const pg = TC.progress('تجهيز ملف PDF…'); try { const js = []; for (let i = 0; i < l.length; i++) { pg.set(i, l.length); js.push(await certJpeg(l[i].id)) } TC.download(new Blob([TC.pdf(js)], { type: 'application/pdf' }), `الأرشيف-${TC.today()}.pdf`) } catch (e) { err(e) } finally { pg.close() } };
  TCX.arPrint = async () => { const l = picked(); if (!l.length) return; await TC.needSettings(); const pg = TC.progress('تجهيز الطباعة…'); let urls = []; try { for (let i = 0; i < l.length; i++) { pg.set(i, l.length); urls.push(URL.createObjectURL(new Blob([(await certJpeg(l[i].id)).jpeg], { type: 'image/jpeg' }))) } } catch (e) { err(e) } finally { pg.close() } if (urls.length) TC.printImages(urls) };
  TCX.arCancel = async id => { const c = AR.items.find(x => x.id === id); const m = TC.modal({ title: 'إلغاء الشهادة', html: `<p>إلغاء شهادة <b>${h(c.name)}</b> ${c.number ? `<bdi>${h(c.number)}</bdi>` : ''}؟ تبقى في الأرشيف بحالة «ملغاة» ولا يُعاد استعمال رقمها.</p>${fld('السبب (اختياري)', '<input id="ca_r">')}`, buttons: [{ t: 'تأكيد الإلغاء', cls: 'dg', fn: async () => { try { await TC.api('POST', `/certs/${id}/cancel`, { reason: $('#ca_r').value }); TC.refreshAll(); TCX.render() } catch (e) { err(e); return false } } }, { t: 'رجوع' }] }) };
  TCX.arLog = async id => { try { const c = (await TC.api('GET', '/certs/' + id)).cert, A = { issue: 'إصدار', reissue: 'إعادة إصدار', cancel: 'إلغاء' }; TC.modal({ title: 'سجل الشهادة: ' + h(c.name), html: `<div class="tw"><table><tr><th>التاريخ</th><th>العملية</th><th>المستخدم</th><th>ملاحظة</th></tr>${(c.history || []).map(x => `<tr><td>${TC.fmtDT(x.at)}</td><td>${A[x.action] || x.action}</td><td>${h(x.by || '')}</td><td>${h(x.note || '')}</td></tr>`).join('')}</table></div>` }) } catch (e) { err(e) } };
  TCX.arReissue = async id => {
    try {
      const c = (await TC.api('GET', '/certs/' + id)).cert, sp0 = await specFromCert(c), kind = c.kind;
      TC.editCert({ kind, fields: c.data, title: `تعديل وإعادة إصدار: ${c.name}${c.number ? ' — ' + c.number : ''}`, makeSpec: async f => kind === 'federal' ? { ...sp0, fields: f } : { ...sp0, fields: f }, onApply: async f => {
        try {
          if (!f.nameAr || (kind === 'federal' && !f.nameEn)) throw new Error('الاسم مطلوب');
          const spec = { ...sp0, fields: f }, r = (await TC.api('POST', `/certs/${id}/reissue`, { fields: f, render: snapshot(kind, spec), note: 'تصحيح بيانات' })).cert, j = await TC.render.toJpeg(kind, { ...spec, number: r.number }, quality());
          if (S.settings.storePdf !== false) await TC.api('PUT', `/certs/${r.id}/pdf`, { pdf: TC.b64(TC.pdf([j])) }); TC.toast('تمت إعادة الإصدار — النسخة السابقة محفوظة في الأرشيف'); TC.refreshAll(); TCX.render();
        } catch (e) { err(e) }
      } });
    } catch (e) { err(e) }
  };
})();
