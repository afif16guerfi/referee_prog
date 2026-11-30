/* ============================================================================
 مصمم الشهادات — الواجهة (2): تصميم الشهادات، قوالب التصميم، الإنتاج الآلي والمعاينة والتصدير، سجل التصدير
============================================================================ */
(function () {
  'use strict';
  const TD = window.TD, TC = window.TC, h = TC.esc, $ = TC.$, err = TC.err, S = TD.S, act = TD.act, chg = TD.chg, SV = TD.SV, B = TD.B, need = TD.need, fld = TC.fld;
  const sel = (id, opts, v, x = '') => `<select id="${id}" ${x}>${opts.map(o => `<option value="${h(o[0])}" ${String(o[0]) === String(v) ? 'selected' : ''}>${h(o[1])}</option>`).join('')}</select>`;
  const put = html => { const v = $('#tdv'); if (v) v.innerHTML = html };
  const catName = id => (S.cats.model.find(c => c.id === id) || {}).name || '—';
  const catSel = (id, v, all) => sel(id, [[all ? '' : '', all ? 'الكل' : '— بدون —'], ...S.cats.model.map(c => [c.id, c.name])], v);
  const dt = d => TC.fmtDT(d);

  /* ---------------- تصميم الشهادات: نقطة الدخول إلى المحرر ---------------- */
  SV.dsn = async () => {
    const [bgs, ds] = await Promise.all([need.bgs(true), need.designs(true)]); const K = S.dsnKind, KA = TD.KIND_AR;
    const cnt = k => `${bgs.filter(b => b.kind === k && !b.archived).length} نموذج · ${ds.filter(d => d.kind === k && !d.archived).length} تصميم`;
    const models = K ? bgs.filter(b => b.kind === K && !b.archived) : [], mine = K ? ds.filter(d => d.kind === K && !d.archived) : [];
    put(`<p class="tcnote">١) اختر <b>نوع التصميم</b> (إلزامي) — يُحفظ التصميم ضمن تصاميم هذا النوع ويُعتمد لاحقًا داخل الدفعات من النوع نفسه.</p>
      <div class="tdkinds">${['participation', 'federal'].map(k => `<button type="button" class="tdkind ${K === k ? 'on' : ''}" data-td="dsn-kind" data-k="${k}"><b>${KA[k]}</b><small>${cnt(k)}</small></button>`).join('')}</div>
      ${K ? `<h3>٢) اختر نموذجًا فارغًا من نماذج ${KA[K]}</h3><div class="tcgal tdgal">${models.map(b => `<div class="tcgi tdcard"><div class="tdth"><img src="${b.thumb}" alt="${h(b.name)}"></div><b>${h(b.name)}</b><small>${h(catName(b.cat))} · ${b.w}×${b.h}</small><div class="ac">${B('تصميم جديد', 'a-new', 'pr', `data-id="${b.id}"`)}</div></div>`).join('') || `<div class="em" style="grid-column:1/-1">لا توجد نماذج ${KA[K]} بعد. ارفع نموذجًا من قسم «${K === 'federal' ? 'شهادات الاتحادية' : 'شهادات المشاركة'}».</div>`}</div>
      <h3 style="margin-top:18px">تصاميمك المحفوظة (${KA[K]})</h3>${designGrid(mine.slice(0, 12), false)}${mine.length > 12 ? `<p class="tcnote">${B('عرض كل التصاميم', 'goto-tpls')}</p>` : ''}` : '<div class="em">اختر نوع التصميم لعرض النماذج المتاحة.</div>'}`);
  };
  act['dsn-kind'] = b => { S.dsnKind = b.dataset.k; SV.dsn() };
  act['goto-tpls'] = () => TD.setSub('tpls');

  function designGrid(list, full) {
    if (!list.length) return '<div class="em">لا توجد تصاميم بعد.</div>';
    return `<div class="tcgal tdgal">${list.map(d => `<div class="tcgi tdcard"><div class="tdth">${d.thumb ? `<img src="${d.thumb}" alt="">` : '<i>لا معاينة</i>'}</div><b>${h(d.name)}</b><small>${TD.kindBadge(d.kind)}${d.archived ? ' <span class="tcb">مؤرشف</span>' : ''}</small><small>${h(catName(d.cat))} · ${d.itemCount} عنصر · عُدِّل ${dt(d.updatedAt)}</small>
      <div class="ac">${d.archived ? '' : B('فتح في المحرر', 'dz-open', 'pr', `data-id="${d.id}"`)}${full ? B('معاينة', 'dz-prev', '', `data-id="${d.id}"`) + B('تعديل البيانات', 'dz-meta', '', `data-id="${d.id}"`) + B('نسخ', 'dz-dup', '', `data-id="${d.id}"`) + B('حذف', 'dz-del', 'dg', `data-id="${d.id}"`) : ''}</div></div>`).join('')}</div>`;
  }

  /* ---------------- قوالب الشهادات ---------------- */
  SV.tpls = async () => {
    const [ds] = await Promise.all([need.designs(true), need.bgs()]); const q = S.q.toLowerCase();
    const K = S.kind, list = ds.filter(d => !d.archived && (!K || d.kind === K) && (!S.cat || d.cat === S.cat) && (!q || d.name.toLowerCase().includes(q))), loose = ds.filter(d => !d.kind && !d.archived);
    put(`<div class="bar noprint"><label>التصنيف${catSel('f_cat', S.cat, true).replace('<select', '<select data-tdc="f-cat"')}</label><label style="flex:1">بحث<input id="f_q" value="${h(S.q)}" data-tdi="f-q" placeholder="اسم القالب"></label></div>
      <p class="tcnote">${list.length} تصميم${K ? ' ' + TD.KIND_AR[K] : ''} محفوظ بشكل دائم. لإنشاء تصميم جديد استعمل «تصميم الشهادات». اعتماد التصميم وإصدار الشهادات يتمان من داخل الدفعة.</p>${loose.length && !K ? `<div class="tcwarn">⚠ ${loose.length} تصميم بلا نوع: حدّد نوعه من «تعديل البيانات».</div>` : ''}${designGrid(list, true)}`);
  };
  const dOf = id => (S.designs || []).find(x => x.id === id);
  act['dz-meta'] = b => {
    const d = dOf(b.dataset.id);
    TC.modal({ title: 'بيانات القالب', html: `<div class="g2">${fld('الاسم', `<input id="dm_n" value="${h(d.name)}">`)}${fld('نوع التصميم *', sel('dm_k', [['', '— اختر —'], ['participation', 'شهادة المشاركة'], ['federal', 'شهادة الاتحادية']], d.kind || ''))}${fld('التصنيف', catSel('dm_c', d.cat))}</div>`, buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => { if (!$('#dm_k').value) { TC.toast('حدّد نوع التصميم'); return false } try { await TC.api('PUT', '/d/designs/' + d.id, { name: $('#dm_n').value, cat: $('#dm_c').value, kind: $('#dm_k').value }); S.designs = null; TC.toast('تم الحفظ'); TD.rerender() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }] });
  };
  act['dz-dup'] = b => {
    const d = dOf(b.dataset.id);
    TC.modal({ title: 'نسخ القالب', html: fld('اسم النسخة', `<input id="du_n" value="${h(d.name)} (نسخة)">`), buttons: [{ t: 'نسخ', cls: 'pr', fn: async () => { try { await TC.api('POST', `/d/designs/${d.id}/duplicate`, { name: $('#du_n').value }); S.designs = null; TC.toast('تم النسخ'); TD.rerender() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }] });
  };
  act['dz-del'] = async b => {
    const d = dOf(b.dataset.id); if (!await TC.confirm(`حذف القالب «${h(d.name)}» نهائيًا؟ (النموذج الفارغ والموارد لا تتأثر)`, { danger: true, ok: 'حذف' })) return;
    try { await TC.api('DELETE', '/d/designs/' + d.id); S.designs = null; TC.toast('تم الحذف'); TD.rerender() } catch (e) { err(e) }
  };
  act['dz-prod'] = b => { S.pr.designId = b.dataset.id; TD.setSub('prod') };
  act['dz-prev'] = async b => { await loadAll(); const d = (await TC.api('GET', '/d/designs/' + b.dataset.id)).item; previewModal(d, personsFor(S.pr.promoId).slice(0, 500)) };

  /* ---------------- أدوات الإنتاج المشتركة ---------------- */
  async function loadAll() { await Promise.all([need.vars(), need.lib(), need.bgs(), need.fonts().catch(() => {}), TC.needPersons(), TC.needPromos(), TC.needOfficials()]) }
  const personsFor = pid => { const all = TC.S.persons || []; if (!pid) return all; const p = (TC.S.promos || []).find(x => x.id === pid); const set = new Set(p ? p.personIds : []); return all.filter(x => set.has(x.id)) };
  async function envFor(design) {
    const bg = S.bgs.find(b => b.id === design.bg); if (!bg) throw new Error('النموذج الفارغ المرتبط بهذا القالب غير موجود');
    const env = { bgBlob: bg.blob, lib: TD.libMap(), images: new Map(), values: {}, bg: null }; await TD.prepare(design.doc, env); return env;
  }
  const ddmmyyyy = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? m[3] + m[2] + m[1] : '' };
  function numberFor(i, o) { const n = String(o.start + i).padStart(o.pad, '0'); return (o.datePrefix && o.date ? ddmmyyyy(o.date) + '/' : '') + (o.prefix || '') + n }
  async function ctxFor(person, promo, o, i) { return TD.ctx(person, promo, o.date || TC.today(), o.useNum ? numberFor(i, o) : '') }
  const rowName = (p, i) => (p && (p.ar || p.en)) || ('شهادة ' + (i + 1));
  const safe = s => String(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'certificate';

  /* معاينة قالب مع التنقل بين الأشخاص */
  async function previewModal(design, persons, opts = {}) {
    const pr = TC.progress('تحضير المعاينة…'); let env; try { env = await envFor(design) } catch (e) { pr.close(); return err(e) } pr.close();
    let i = 0; const promo = (TC.S.promos || []).find(x => x.id === S.pr.promoId) || {};
    const m = TC.modal({ title: 'معاينة: ' + h(design.name), wide: true, xl: true, html: `<div class="tcnav" style="margin-bottom:6px"><button class="btn" id="pv_p">‹</button><b id="pv_n"></b><button class="btn" id="pv_x">›</button><span id="pv_w" class="tcb"></span></div><div class="tcscroll"><canvas id="pv_c"></canvas></div><div id="pv_ws" class="tcwarns"></div>` });
    async function show() {
      const p = persons[i] || null, c = await ctxFor(p, promo, { ...S.pr, useNum: true }, i); env.values = TD.resolveVars(S.vars, c);
      const w = Math.min(1100, Math.max(320, (m.el.clientWidth || 900) - 60)), r = await TD.renderCanvas(design.doc, env, w, $('#pv_c', m.el));
      $('#pv_n', m.el).textContent = persons.length ? `${rowName(p, i)} (${i + 1}/${persons.length})` : 'بلا بيانات شخص'; const bad = r.warnings.filter(x => x.kind !== 'empty');
      $('#pv_w', m.el).textContent = bad.length ? `⚠ ${bad.length} تنبيه` : '✓ سليمة'; $('#pv_w', m.el).className = 'tcb ' + (bad.length ? 'bad' : 'ok');
      $('#pv_ws', m.el).innerHTML = r.warnings.length ? `<div class="tcwarn"><ul>${r.warnings.map(x => `<li>${h(TD.warnText(x))}</li>`).join('')}</ul></div>` : '';
    }
    $('#pv_p', m.el).onclick = () => { if (persons.length) { i = (i - 1 + persons.length) % persons.length; show() } };
    $('#pv_x', m.el).onclick = () => { if (persons.length) { i = (i + 1) % persons.length; show() } };
    await show();
  }
  TD.previewModal = previewModal;

  /* ---------------- الإنتاج ---------------- */
  SV.prod = async () => {
    put('<div class="em tcload">جارٍ التحميل…</div>'); await loadAll(); const ds = await need.designs(true); const P = S.pr;
    if (!P.designId || !ds.find(d => d.id === P.designId)) P.designId = ds[0] ? ds[0].id : '';
    if (!P.date) P.date = TC.today();
    const list = personsFor(P.promoId), q = (P.q || '').toLowerCase(), vis = list.filter(p => !q || (p.ar || '').toLowerCase().includes(q) || (p.en || '').toLowerCase().includes(q));
    put(ds.length ? `<div class="g2"><div class="card"><h3>١) القالب والمشاركون</h3>
        ${fld('قالب الشهادة', sel('pr_d', ds.map(d => [d.id, `${d.name} — ${catName(d.cat)}`]), P.designId, 'data-tdc="pr-d"'))}
        ${fld('الدفعة', sel('pr_p', [['', 'كل الأشخاص'], ...(TC.S.promos || []).map(p => [p.id, p.name])], P.promoId, 'data-tdc="pr-p"'))}
        ${fld('دفعة المتغيرات (اسم النشاط وتاريخه ومكانه)', sel('pr_rp', [['', 'نفس دفعة الاختيار / بدون'], ...(TC.S.promos || []).map(p => [p.id, p.name])], P.refPromo, 'data-tdc="pr-rp"'))}
        <div class="bar"><input id="pr_q" placeholder="بحث بالاسم" value="${h(P.q || '')}" data-tdi="pr-q" style="flex:1"><label class="ck"><input type="checkbox" id="pr_all" data-tdc="pr-all" ${vis.length && vis.every(p => P.ids.has(p.id)) ? 'checked' : ''}> تحديد الكل (${vis.length})</label></div>
        <div class="tcpick" style="max-height:340px">${vis.map(p => `<label class="ck"><input type="checkbox" data-tdc="pr-one" data-id="${p.id}" ${P.ids.has(p.id) ? 'checked' : ''}> ${h(p.ar || p.en)} <small>${h(p.en || '')}</small></label>`).join('') || '<div class="em">لا يوجد أشخاص</div>'}</div>
        <p class="tcnote">المحدد: <strong id="pr_cnt">${P.ids.size}</strong> شخص</p></div>
      <div class="card"><h3>٢) الإعدادات</h3>
        ${fld('تاريخ إصدار الشهادة', `<input type="date" id="pr_date" value="${h(P.date)}" data-tdi="pr-f" data-k="date">`)}
        <label class="ck"><input type="checkbox" id="pr_num" ${P.useNum ? 'checked' : ''} data-tdc="pr-f" data-k="useNum"> ترقيم تلقائي لمتغير «رقم الشهادة»</label>
        <div class="g2" ${P.useNum ? '' : 'style="opacity:.5"'}>${fld('رقم البداية', `<input type="number" min="0" id="pr_st" value="${P.start}" data-tdi="pr-f" data-k="start">`)}${fld('عدد الخانات', `<input type="number" min="1" max="8" id="pr_pad" value="${P.pad}" data-tdi="pr-f" data-k="pad">`)}${fld('بادئة', `<input id="pr_pre" value="${h(P.prefix)}" data-tdi="pr-f" data-k="prefix">`)}<label class="ck" style="align-self:end"><input type="checkbox" ${P.datePrefix ? 'checked' : ''} data-tdc="pr-f" data-k="datePrefix"> التاريخ قبل الرقم (DDMMYYYY/)</label></div>
        <div class="g2">${fld('الصيغة', sel('pr_fmt', [['pdf', 'PDF'], ['png', 'PNG'], ['jpg', 'JPG']], P.fmt, 'data-tdc="pr-f" data-k="fmt"'))}${fld('طريقة الإخراج', sel('pr_mode', [['zip', 'ملف منفصل لكل شخص (ZIP)'], ['merged', 'ملف PDF واحد يضم الكل']], P.mode, 'data-tdc="pr-f" data-k="mode"'))}${fld('الجودة', sel('pr_q2', [['high', 'عالية (3508px)'], ['normal', 'عادية (2339px)']], P.quality, 'data-tdc="pr-f" data-k="quality"'))}</div>
        <div class="ac">${B('معاينة / التنقل بين الأشخاص', 'pr-prev')}${B('فحص كل الشهادات', 'pr-check')}${B('تصدير الشهادات', 'pr-go', 'pr')}</div><div id="pr_res"></div>
        <p class="tcnote">الإنتاج يتم في متصفحك؛ للمئات يفضَّل جودة «عادية» وإخراج ZIP. تُحفظ نسخة في «سجل التصدير» (حتى 10MB للملف).</p></div></div>` : '<div class="em">لا توجد قوالب. صمّم قالبًا أولًا.</div>');
  };
  const rerenderSoft = () => SV.prod();
  chg['pr-d'] = b => { S.pr.designId = b.value };
  chg['pr-p'] = b => { S.pr.promoId = b.value; S.pr.ids = new Set(); rerenderSoft() };
  chg['pr-rp'] = b => { S.pr.refPromo = b.value };
  chg['pr-q'] = TC.debounce(b => { S.pr.q = b.value; const p = b.selectionStart; SV.prod().then(() => { const i = $('#pr_q'); if (i) { i.focus(); i.setSelectionRange(p, p) } }) }, 350);
  chg['pr-all'] = b => { const q = (S.pr.q || '').toLowerCase(); for (const p of personsFor(S.pr.promoId)) if (!q || (p.ar || '').toLowerCase().includes(q) || (p.en || '').toLowerCase().includes(q)) { if (b.checked) S.pr.ids.add(p.id); else S.pr.ids.delete(p.id) } SV.prod() };
  chg['pr-one'] = b => { if (b.checked) S.pr.ids.add(b.dataset.id); else S.pr.ids.delete(b.dataset.id); $('#pr_cnt').textContent = S.pr.ids.size };
  chg['pr-f'] = b => { const k = b.dataset.k; S.pr[k] = b.type === 'checkbox' ? b.checked : (b.type === 'number' ? Math.max(0, parseInt(b.value, 10) || 0) : b.value); if (k === 'useNum') SV.prod() };
  const rd = b => { const c = chg['pr-f']; c(b) }; chg['pr-f-i'] = rd;
  document.addEventListener('input', e => { const b = e.target.closest('[data-tdi="pr-f"]'); if (b) chg['pr-f'](b) });
  const refOf = () => (TC.S.promos || []).find(x => x.id === (S.pr.refPromo || S.pr.promoId)) || {};
  function chosen() { const list = personsFor(S.pr.promoId); return list.filter(p => S.pr.ids.has(p.id)) }
  async function getDesign() { if (!S.pr.designId) throw new Error('اختر قالب الشهادة'); return (await TC.api('GET', '/d/designs/' + S.pr.designId)).item }
  act['pr-prev'] = async () => { try { const d = await getDesign(), ps = chosen(); previewModal(d, ps.length ? ps : personsFor(S.pr.promoId).slice(0, 500)) } catch (e) { err(e) } };

  /* فحص كل الشهادات: يكشف النصوص المتجاوزة والمتغيرات الفارغة قبل التصدير */
  async function checkAll(design, ps) {
    const env = await envFor(design), promo = refOf(), cv = document.createElement('canvas'), bad = []; const pr = TC.progress('فحص الشهادات…');
    try {
      for (let i = 0; i < ps.length; i++) {
        if (i % 5 === 0) { pr.set(i, ps.length, `${i} / ${ps.length}`); await new Promise(r => setTimeout(r)) }
        env.values = TD.resolveVars(S.vars, await ctxFor(ps[i], promo, { ...S.pr, useNum: true }, i)); const r = await TD.renderCanvas(design.doc, env, 700, cv);
        const w = r.warnings.filter(x => x.kind !== 'empty' || true); if (w.length) bad.push({ p: ps[i], w })
      }
    } finally { pr.close() } return bad;
  }
  const warnHtml = bad => bad.length ? `<div class="tcwarn"><strong>⚠ ${bad.length} شهادة بها تنبيهات:</strong><ul>${bad.slice(0, 60).map(b => `<li>${h(rowName(b.p, 0))}: ${[...new Set(b.w.map(TD.warnText))].map(h).join('، ')}</li>`).join('')}${bad.length > 60 ? `<li>… و${bad.length - 60} أخرى</li>` : ''}</ul></div>` : '<div class="tcdone card" style="padding:8px">✓ لا توجد نصوص متجاوزة أو صور/متغيرات ناقصة.</div>';
  act['pr-check'] = async () => {
    try { const d = await getDesign(), ps = chosen(); if (!ps.length) return TC.toast('حدّد شخصًا واحدًا على الأقل'); $('#pr_res').innerHTML = warnHtml(await checkAll(d, ps)) } catch (e) { err(e) }
  };

  act['pr-go'] = async () => {
    try {
      const d = await getDesign(), ps = chosen(); if (!ps.length) return TC.toast('حدّد شخصًا واحدًا على الأقل');
      const P = S.pr, fmt = P.fmt, mode = (fmt === 'pdf' && P.mode === 'merged') ? 'merged' : (ps.length === 1 ? 'single' : 'zip');
      const allW = await checkAll(d, ps), bad = allW.filter(b => b.w.some(x => x.kind === 'overflow' || x.kind === 'unknown' || x.kind === 'image'));
      if (bad.length && !await TC.confirm(`يوجد ${bad.length} شهادة بها نص متجاوز للمساحة أو عناصر ناقصة (${bad.slice(0, 3).map(b => rowName(b.p, 0)).join('، ')}…). تصدير رغم ذلك؟`, { ok: 'تصدير رغم التنبيهات' })) { $('#pr_res').innerHTML = warnHtml(bad); return }
      const env = await envFor(d), promo = refOf(), W = TD.EXPORT_W[P.quality] || TD.EXPORT_W.high, cv = document.createElement('canvas'), pr = TC.progress('جارٍ إنتاج الشهادات…'), files = [], pages = [], rows = [];
      const A4 = 841.89, land = d.doc.w >= d.doc.h, pw = land ? A4 : A4 * d.doc.w / d.doc.h, ph = land ? A4 * d.doc.h / d.doc.w : A4; const used = new Set();
      try {
        for (let i = 0; i < ps.length; i++) {
          pr.set(i, ps.length, `${i + 1} / ${ps.length} — ${rowName(ps[i], i)}`); await new Promise(r => setTimeout(r));
          const c = await ctxFor(ps[i], promo, { ...P, useNum: P.useNum }, i); env.values = TD.resolveVars(S.vars, c); await TD.renderCanvas(d.doc, env, W, cv);
          rows.push({ personId: ps[i].id, name: rowName(ps[i], i), values: Object.fromEntries(Object.entries(env.values).map(([k, v]) => [k, String(v == null ? '' : v)])) });
          let base = safe(rowName(ps[i], i)); if (c.issue.number) base += ' - ' + safe(c.issue.number.replace(/\//g, '-')); while (used.has(base)) base += '_'; used.add(base);
          if (fmt === 'pdf') { const j = await TC.canvasToJpeg(cv, 0.93); const pg = { ...j, pw, ph }; if (mode === 'merged') pages.push(pg); else files.push({ name: base + '.pdf', data: TC.pdf([pg]) }) }
          else { const b = await TD.blob(cv, fmt, 0.93); files.push({ name: base + '.' + fmt, data: new Uint8Array(await b.arrayBuffer()) }) }
        }
      } finally { pr.close() }
      let out, name, mime;
      if (mode === 'merged') { out = TC.pdf(pages); name = safe(d.name) + '.pdf'; mime = 'application/pdf' }
      else if (mode === 'single') { out = files[0].data; name = files[0].name; mime = fmt === 'pdf' ? 'application/pdf' : fmt === 'png' ? 'image/png' : 'image/jpeg' }
      else { out = TC.zip(files); name = safe(d.name) + '.zip'; mime = 'application/zip' }
      TC.download(new Blob([out], { type: mime }), name);
      let saved = false; if (out.length <= 10 * 1024 * 1024) { try { await TC.api('POST', '/d/exports', { designId: d.id, format: fmt, mode, quality: P.quality, rows, data: TC.b64(out), fileName: name }); saved = true } catch (e) { console.error(e) } }
      if (!saved) { try { await TC.api('POST', '/d/exports', { designId: d.id, format: fmt, mode, quality: P.quality, rows, fileName: name }) } catch (e) { console.error(e) } }
      $('#pr_res').innerHTML = `<div class="tcdone card" style="padding:8px">✓ تم تصدير ${ps.length} شهادة (${TC.fmtBytes(out.length)}) باسم <bdi>${h(name)}</bdi>.${saved ? ' حُفظت نسخة في سجل التصدير.' : ' الملف أكبر من 10MB فسُجّلت العملية دون الملف.'} ${B('سجل التصدير', 'goto-exp')}</div>${allW.length ? warnHtml(allW) : ''}`; S.exps = null;
    } catch (e) { err(e) }
  };
  act['goto-exp'] = () => TD.setSub('exp');

  /* ---------------- سجل التصدير ---------------- */
  SV.exp = async () => {
    const items = (await TC.api('GET', '/d/exports')).items; S.exps = items;
    put(`<p class="tcnote">كل عملية تصدير تُسجَّل هنا. يمكنك إعادة تنزيل الملف المحفوظ دون إعادة الإنتاج.</p>${items.length ? `<div class="tw rtw"><table class="rt"><thead><tr><th>التاريخ</th><th>القالب</th><th>العدد</th><th>الصيغة</th><th>الإخراج</th><th>الحجم</th><th>الأسماء</th><th></th></tr></thead>${items.map(e => `<tr><td data-l="التاريخ">${dt(e.at)}</td><td data-l="القالب">${h(e.designName)}</td><td data-l="العدد">${e.count}</td><td data-l="الصيغة">${e.format.toUpperCase()}</td><td data-l="الإخراج">${{ single: 'ملف واحد', merged: 'PDF موحّد', zip: 'ZIP' }[e.mode]}</td><td data-l="الحجم">${e.hasFile ? TC.fmtBytes(e.size) : '—'}</td><td data-l="الأسماء"><small>${h((e.names || []).slice(0, 3).join('، '))}${e.count > 3 ? '…' : ''}</small></td><td class="ac">${e.hasFile ? B('تنزيل', 'ex-dl', 'pr', `data-id="${e.id}"`) : '<span class="tcb">دون ملف</span>'}${B('حذف', 'ex-del', 'dg', `data-id="${e.id}"`)}</td></tr>`).join('')}</table></div>` : '<div class="em">لا توجد عمليات تصدير بعد.</div>'}`);
  };
  act['ex-dl'] = async b => { try { const e = S.exps.find(x => x.id === b.dataset.id); const bl = await TC.fetchBlob(`/d/exports/${e.id}/file`); TC.download(bl, e.fileName || 'export') } catch (e) { err(e) } };
  act['ex-del'] = async b => { if (!await TC.confirm('حذف هذا السجل والملف المحفوظ؟', { danger: true, ok: 'حذف' })) return; try { await TC.api('DELETE', '/d/exports/' + b.dataset.id); TC.toast('تم الحذف'); SV.exp() } catch (e) { err(e) } };
})();
