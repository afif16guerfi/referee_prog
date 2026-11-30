/* ============================================================================
   اللجنة الفنية — الواجهة (3): اعتماد التصميم وإصدار الشهادات داخل الدفعة، عرض/طباعة/تصدير الشهادات من نسخها الثابتة،
   قسم التصدير (Excel/PDF للدفعة + الشهادات PDF/PNG/JPG)، وتصحيح الشهادات الصادرة.
   كل شهادة صادرة تُرسم من «نسختها الثابتة» (وثيقة التصميم + النموذج + الصور + الخطوط وقت الإصدار + القيم المطبوعة)
   فلا يتأثر الأرشيف بتغيير التصاميم أو الخطوط أو بيانات الأشخاص لاحقًا.
============================================================================ */
(function () {
  'use strict';
  const TC = window.TC, TD = window.TD, TCX = window.TCX, V = TC.V, S = TC.S, h = TC.esc, $ = TC.$, $$ = TC.$$, err = TC.err, btn = TC.btn, fld = TC.fld;
  const KA = { participation: 'شهادة المشاركة', federal: 'شهادة الاتحادية' }, KINDS = ['participation', 'federal'];
  const TDA = TC.TDA = {};
  const safe = n => String(n || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'file';
  const certName = c => safe(c.name) + (c.number ? ' - ' + c.number.replace(/\//g, '-') : '') + (c.status !== 'issued' ? ` (v${c.version})` : '');
  const sel = (id, opts, v, x = '') => `<select id="${id}" ${x}>${opts.map(o => `<option value="${h(o[0])}" ${String(o[0]) === String(v) ? 'selected' : ''}>${h(o[1])}</option>`).join('')}</select>`;
  const pageDims = doc => { const A4 = 841.89, land = doc.w >= doc.h; return { pw: land ? A4 : A4 * doc.w / doc.h, ph: land ? A4 * doc.h / doc.w : A4 } };

  /* ---------- رسم الشهادة الصادرة من نسختها الثابتة ---------- */
  const snaps = new Map();
  TDA.snap = id => { if (!snaps.has(id)) snaps.set(id, TC.api('GET', '/d/snaps/' + id).then(r => r.snap).catch(e => { snaps.delete(id); throw e })); return snaps.get(id) };
  TDA.full = async c => (c.values ? c : (await TC.api('GET', '/certs/' + c.id)).cert);
  TDA.canvas = async (c, longSide, reuse) => {
    const f = await TDA.full(c), snap = await TDA.snap(f.snapId), d = snap.doc, w = d.w >= d.h ? longSide : Math.round(longSide * d.w / d.h);
    const cv = reuse || document.createElement('canvas'); await TD.renderSnap(snap, f.values, w, cv); return cv;
  };
  const LONG = { high: 2480, normal: 1654 };
  TDA.file = async (c, fmt, quality) => {
    const cv = await TDA.canvas(c, LONG[quality] || LONG.high), f = await TDA.full(c), snap = await TDA.snap(f.snapId);
    if (fmt === 'png') return { cv, name: certName(c) + '.png', bytes: new Uint8Array(await (await new Promise(r => cv.toBlob(r, 'image/png'))).arrayBuffer()), mime: 'image/png' };
    const j = await TC.canvasToJpeg(cv, 0.93);
    if (fmt === 'jpg') return { name: certName(c) + '.jpg', bytes: j.jpeg, mime: 'image/jpeg' };
    return { name: certName(c) + '.pdf', page: { ...j, ...pageDims(snap.doc) }, mime: 'application/pdf' };
  };
  /* mode: merged (PDF واحد) | zip (ملف مستقل لكل شهادة داخل ZIP) */
  TDA.exportCerts = async (certs, o) => {
    if (!certs.length) return TC.toast('حدّد شهادات أولًا');
    const fmt = o.fmt || 'pdf', pg = TC.progress('جارٍ تجهيز الملفات…');
    try {
      const out = []; const pages = [];
      for (let i = 0; i < certs.length; i++) { pg.set(i, certs.length, `${i + 1} / ${certs.length}`); const f = await TDA.file(certs[i], fmt, o.quality); out.push(f); if (f.page) pages.push(f.page); await TC.sleep(0) }
      const base = safe(o.title || 'الشهادات') + '-' + TC.today();
      if (certs.length === 1) { const f = out[0]; TC.download(new Blob([f.page ? TC.pdf([f.page]) : f.bytes], { type: f.mime }), f.name) }
      else if (fmt === 'pdf' && o.mode === 'merged') TC.download(new Blob([TC.pdf(pages)], { type: 'application/pdf' }), base + '.pdf');
      else TC.download(TC.zip(out.map((f, i) => ({ name: String(i + 1).padStart(3, '0') + ' - ' + f.name, data: f.page ? TC.pdf([f.page]) : f.bytes }))), base + '.zip');
      TC.toast('تم التصدير');
    } catch (e) { err(e) } finally { pg.close() }
  };
  TDA.print = async certs => {
    if (!certs.length) return TC.toast('حدّد شهادات أولًا');
    const pg = TC.progress('تجهيز الطباعة…'), urls = [];
    try { for (let i = 0; i < certs.length; i++) { pg.set(i, certs.length); const cv = await TDA.canvas(certs[i], LONG.normal), j = await TC.canvasToJpeg(cv, 0.92); urls.push(URL.createObjectURL(new Blob([j.jpeg], { type: 'image/jpeg' }))) } } catch (e) { err(e) } finally { pg.close() }
    if (urls.length) TC.printImages(urls);
  };
  TDA.preview = async (certs, start) => {
    let i = start || 0; const m = TC.modal({ title: 'معاينة', wide: true, xl: true, html: '<div class="tcimg tdbig"><canvas id="pv_c" style="max-width:100%;max-height:68vh;width:auto;height:auto;display:block;margin:auto"></canvas></div><p id="pv_t" class="tcnote"></p>', buttons: [{ t: '◀ السابق', fn: () => { go(-1); return false } }, { t: 'التالي ▶', fn: () => { go(1); return false } }, { t: 'إغلاق' }] });
    const go = async d => { i = (i + d + certs.length) % certs.length; const c = certs[i]; $('#pv_t', m.el).textContent = `${i + 1} / ${certs.length} — ${c.name}${c.number ? ' — ' + c.number : ''} (نسخة ${c.version})`; try { await TDA.canvas(c, 1100, $('#pv_c', m.el)) } catch (e) { $('#pv_t', m.el).textContent = '⛔ ' + e.message } };
    go(0);
  };
  const exportModal = (certs, title) => {
    if (!certs.length) return TC.toast('حدّد شهادات أولًا');
    const m = TC.modal({
      title: `تصدير ${certs.length} شهادة`, html: `<div class="g2">${fld('الصيغة', sel('ex_f', [['pdf', 'PDF'], ['png', 'صورة PNG'], ['jpg', 'صورة JPG']], 'pdf'))}${fld('طريقة الإخراج', sel('ex_m', [['merged', 'ملف PDF واحد لكل الشهادات'], ['zip', 'كل شهادة في ملف مستقل (ZIP)']], certs.length > 1 ? 'merged' : 'zip'))}${fld('الجودة', sel('ex_q', [['high', 'عالية (300 dpi)'], ['normal', 'عادية (200 dpi)']], 'high'))}</div><p class="tcnote">تُرسم الشهادات من نسخها الثابتة بالخطوط والأختام المحفوظة وقت الإصدار. ملفات PDF تُنتج بصفحات مرسومة بدقة عالية فتظهر الخطوط العربية والفرنسية كما صُمِّمت تمامًا (النص غير قابل للتحديد).</p>`,
      buttons: [{ t: 'تصدير', cls: 'pr', fn: () => { TDA.exportCerts(certs, { fmt: $('#ex_f', m.el).value, mode: $('#ex_m', m.el).value, quality: $('#ex_q', m.el).value, title }) } }, { t: 'إلغاء' }]
    });
  };
  TDA.exportModal = exportModal;

  /* ---------- لوحة الدفعة: التصميم المعتمد + الإصدار + الشهادات الصادرة ---------- */
  const PS = S.psel = new Set();
  TCX.promoPanel = async p => {
    const root = $('#tcv'); if (!root) return;
    let host = $('#tcpanel'); if (host) host.remove(); host = document.createElement('div'); host.id = 'tcpanel'; host.className = 'noprint'; host.innerHTML = '<div class="em tcload">جارٍ تحميل الشهادات…</div>'; root.appendChild(host);
    try {
      const [designs, cs] = await Promise.all([TD.need.designs(true), TC.api('GET', `/certs?promotion=${p.id}&limit=2000`)]);
      S.pcerts = cs.items; const L = !!p.locked, D = L ? 'disabled title="الدفعة مقفلة"' : '';
      host.innerHTML = `<h3 style="margin:18px 0 4px">الشهادات الصادرة من هذه الدفعة</h3><p class="tcnote">الشهادات الفعلية تُصدر هنا فقط: اعتمد تصميمًا لكل نوع، ثم أصدر للمحددين أو للجميع. كل شهادة تُحفظ في الأرشيف بنسخة ثابتة.</p>` + KINDS.map(k => {
        const ds = designs.filter(d => d.kind === k && !d.archived), cur = p.designs && p.designs[k], curD = designs.find(d => d.id === cur), mine = cs.items.filter(c => c.kind === k && c.status === 'issued' && c.engine === 'design');
        const legacy = cs.items.filter(c => c.kind === k && c.engine !== 'design').length;
        return `<div class="cat"><h4 style="margin:0 0 6px">${KA[k]} <small class="tcb">${mine.length} صادرة</small></h4>
          <div class="bar"><label style="flex:2 1 240px">التصميم المعتمد للدفعة<select id="dsg_${k}" ${D}><option value="">— لم يُعتمد تصميم —</option>${ds.map(d => `<option value="${d.id}" ${d.id === cur ? 'selected' : ''}>${h(d.name)}</option>`).join('')}</select></label>${btn('اعتماد', `TCX.setDesign('${p.id}','${k}')`, 'pr', D)}${cur ? btn('إلغاء الاعتماد', `TCX.setDesign('${p.id}','${k}',true)`, 'dg', D) : ''}</div>
          ${cur && !curD ? '<p class="bad">⚠ التصميم المعتمد لم يعد متاحًا. اعتمد تصميمًا آخر.</p>' : ''}${!ds.length ? `<p class="tcnote">لا توجد تصاميم ${KA[k]} بعد. أنشئ تصميمًا من «تصميم الشهادات» ثم عُد لاعتماده.</p>` : ''}
          <div class="bar tcsel">${btn('معاينة التصميم بأول مشارك', `TCX.previewDesign('${p.id}','${k}')`, '', cur ? '' : 'disabled')}${btn(`إصدار للمحددين`, `TCX.issueSel('${k}')`, 'pr', L || !cur ? 'disabled' : '')}${btn('إصدار للجميع', `TCX.issueAll('${k}')`, '', L || !cur ? 'disabled' : '')}</div>
          ${legacy ? `<p class="tcnote">لهذه الدفعة ${legacy} شهادة بالنظام القديم (تجدها في «الأرشيف»).</p>` : ''}
          ${mine.length ? `<div class="bar tcsel"><span>المحدد: <b id="pc_${k}">${mine.filter(c => PS.has(c.id)).length}</b></span>${btn('معاينة', `TCX.pcAct('${k}','prev')`)}${btn('طباعة', `TCX.pcAct('${k}','print')`)}${btn('تصدير PDF/PNG/JPG', `TCX.pcAct('${k}','exp')`, 'pr')}</div>
          <div class="tw rtw"><table class="rt"><thead><tr><th><input type="checkbox" onchange="TCX.pcAll('${k}',this.checked)" aria-label="الكل"></th><th>المتكون</th><th>الرقم</th><th>تاريخ الإصدار</th><th>التصميم</th><th>النسخة</th><th></th></tr></thead>${mine.map(c => `<tr><td><input type="checkbox" class="pcc pcc_${k}" data-id="${c.id}" ${PS.has(c.id) ? 'checked' : ''} onchange="TCX.pcOne('${k}','${c.id}',this.checked)"></td><td data-l="المتكون"><b>${h(c.name)}</b></td><td data-l="الرقم"><bdi>${h(c.number || '—')}</bdi></td><td data-l="التاريخ">${TC.fmtDT(c.issuedAt)}</td><td data-l="التصميم">${h(c.designName)}</td><td data-l="النسخة">${c.version}</td><td class="ac">${btn('عرض', `TCX.pcView('${c.id}')`)}${btn('PDF', `TCX.pcDl('${c.id}')`)}${btn('تصحيح وإعادة إصدار', `TCX.reDesign('${c.id}')`, '', D)}</td></tr>`).join('')}</table></div>` : ''}</div>`;
      }).join('');
    } catch (e) { host.innerHTML = `<div class="em bad">⛔ ${h(e.message)}</div>` }
  };
  const mineOf = k => (S.pcerts || []).filter(c => c.kind === k && c.status === 'issued' && c.engine === 'design');
  const pickedOf = k => mineOf(k).filter(c => PS.has(c.id));
  TCX.pcOne = (k, id, on) => { on ? PS.add(id) : PS.delete(id); const e = $('#pc_' + k); if (e) e.textContent = pickedOf(k).length };
  TCX.pcAll = (k, on) => { mineOf(k).forEach(c => on ? PS.add(c.id) : PS.delete(c.id)); $$('.pcc_' + k).forEach(c => c.checked = on); const e = $('#pc_' + k); if (e) e.textContent = pickedOf(k).length };
  TCX.pcAct = (k, a) => { const l = pickedOf(k); if (!l.length) return TC.toast('حدّد شهادات أولًا'); const t = (S.pd && S.pd.promotion ? S.pd.promotion.name : 'الدفعة') + ' - ' + KA[k]; if (a === 'prev') TDA.preview(l); else if (a === 'print') TDA.print(l); else exportModal(l, t) };
  TCX.pcView = id => { const c = S.pcerts.find(x => x.id === id); TDA.preview([c]) };
  TCX.pcDl = async id => { const c = S.pcerts.find(x => x.id === id); await TDA.exportCerts([c], { fmt: 'pdf', quality: 'high', title: c.name }) };
  TCX.setDesign = async (pid, kind, off) => {
    const id = off ? '' : $('#dsg_' + kind).value; if (!off && !id) return TC.toast('اختر تصميمًا أولًا');
    try { await TC.api('PUT', `/promotions/${pid}/designs`, { kind, designId: id || null }); TC.toast(off ? 'أُلغي الاعتماد' : 'تم اعتماد التصميم للدفعة'); TCX.render() } catch (e) { err(e) }
  };

  /* ---------- الإصدار ---------- */
  async function envFor(design) { const bg = (await TD.need.bgs(true)).find(b => b.id === design.bg); if (!bg) throw new Error('نموذج التصميم غير موجود'); const env = { bgBlob: bg.blob, lib: TD.libMap(), images: new Map(), values: {}, bg: null }; await TD.prepare(design.doc, env); return env }
  TCX.previewDesign = async (pid, kind) => {
    try {
      const info = await TC.api('GET', `/promotions/${pid}/design-info?kind=${kind}`); if (!info.design) return TC.toast('لم يُعتمد تصميم');
      await Promise.all([TD.need.vars(true), TD.need.lib(true), TD.need.bgs(true), TD.need.fonts()]);
      const p = S.pd.promotion, person = S.pd.persons[0]; if (!person) return TC.toast('لا يوجد مشاركون للمعاينة');
      const env = await envFor(info.design); env.values = TD.resolveVars(TD.S.vars, await TD.ctx(person, p, TC.today(), kind === 'federal' ? TC.fmtNo(TC.today(), 1) : ''));
      const m = TC.modal({ title: 'معاينة التصميم بالمشارك الأول: ' + h(person.ar || person.en), wide: true, xl: true, html: '<div class="tcimg tdbig"><canvas id="pd_c" style="max-width:100%;max-height:68vh;width:auto;height:auto;display:block;margin:auto"></canvas></div><div id="pd_w"></div>' });
      await TD.renderCanvas(info.design.doc, env, 1100, $('#pd_c', m.el)); const w = env.warnings || []; $('#pd_w', m.el).innerHTML = w.length ? `<div class="tcwarn">${w.map(x => h(TD.warnText(x))).join('<br>')}</div>` : '';
    } catch (e) { err(e) }
  };
  TCX.issueSel = k => { if (!S.sel.size) return TC.toast('حدّد متكونًا واحدًا على الأقل من الجدول أعلاه'); issue(k, [...S.sel]) };
  TCX.issueAll = k => issue(k, S.pd.persons.map(x => x.id));
  async function issue(kind, ids) {
    try {
      const pd = S.pd, p = pd.promotion; if (p.locked) return TC.toast('الدفعة مقفلة');
      const info = await TC.api('GET', `/promotions/${p.id}/design-info?kind=${kind}`); if (!info.design) return TC.toast('اعتمد تصميم ' + KA[kind] + ' للدفعة أولًا');
      const have = new Set((await TC.api('GET', `/certs?promotion=${p.id}&kind=${kind}&limit=2000`)).items.map(c => c.personId));
      const all = pd.persons.filter(x => ids.includes(x.id)), persons = all.filter(x => !have.has(x.id)), skipped = all.length - persons.length;
      if (!persons.length) return TC.toast('كل المحددين لديهم شهادة صادرة مسبقًا في هذه الدفعة');
      await Promise.all([TD.need.vars(true), TD.need.lib(true), TD.need.bgs(true), TD.need.fonts()]);
      const last = (await TC.api('GET', '/numbering/last')).last, td = TC.today(), startDef = last && last.date === td ? last.seq + 1 : 1, fed = kind === 'federal', ext = info.externalFonts || [];
      const m = TC.modal({
        title: `إصدار ${KA[kind]} — ${persons.length} شهادة`, wide: true, sticky: true,
        html: `<p>التصميم المعتمد: <b>${h(info.design.name)}</b> · الدفعة: <b>${h(p.name)}</b>${skipped ? `<br><small class="tcnote">تم استبعاد ${skipped} لديهم شهادة صادرة مسبقًا.</small>` : ''}</p>
        <div class="g2">${fld('تاريخ الإصدار', `<input type="date" id="is_d" value="${td}">`)}${fed ? '' : `<label class="ck" style="align-self:end"><input type="checkbox" id="is_on"> ترقيم الشهادات</label>`}${fld('تاريخ الترقيم', `<input type="date" id="is_nd" value="${td}">`)}${fld('رقم البداية', `<input type="number" id="is_s" min="1" value="${startDef}">`)}</div>
        <p class="tcnote" id="is_nr"></p>
        ${ext.length ? `<div class="tcwarn"><b>⚠ خطوط خارجية غير محفوظة في المكتبة:</b> ${ext.map(h).join('، ')}. لن تُحفظ نسخة منها مع الشهادات فقد يتغير شكل الأرشيف إن تغيّر الخط. الأفضل رفعها إلى «مكتبة الخطوط» ثم حفظ التصميم.<label class="ck"><input type="checkbox" id="is_ext"> أفهم ذلك وأرغب بالمتابعة</label></div>` : ''}
        <div class="tw" style="max-height:200px;overflow:auto"><table class="rt"><tr><th>#</th><th>الاسم</th></tr>${persons.map((x, i) => `<tr><td>${i + 1}</td><td>${h(x.ar)} <small><bdi>${h(x.en)}</bdi></small></td></tr>`).join('')}</table></div>`,
        buttons: [{ t: 'معاينة قبل الإصدار', fn: async () => { try { const rows = await build(); await TDA.__previewRows(info.design, rows, persons) } catch (e) { err(e) } return false } }, { t: `إصدار ${persons.length} شهادة`, cls: 'pr', fn: () => go() }, { t: 'إلغاء' }]
      });
      const nr = () => { const on = fed || ($('#is_on', m.el) && $('#is_on', m.el).checked); $('#is_nd', m.el).parentNode.style.display = $('#is_s', m.el).parentNode.style.display = on ? '' : 'none'; const d = $('#is_nd', m.el).value, s = +$('#is_s', m.el).value; $('#is_nr').textContent = on && TC.isIso(d) && s >= 1 ? `الأرقام: ${TC.fmtNo(d, s)} ← ${TC.fmtNo(d, s + persons.length - 1)}` : '' };
      m.el.addEventListener('input', nr); m.el.addEventListener('change', nr); nr();
      async function build() {
        const on = fed || $('#is_on', m.el).checked, nd = $('#is_nd', m.el).value, st = +$('#is_s', m.el).value, date = $('#is_d', m.el).value;
        if (!TC.isIso(date)) throw new Error('تاريخ الإصدار غير صالح'); if (on && (!TC.isIso(nd) || !(st >= 1))) throw new Error('بيانات الترقيم غير صالحة');
        const rows = []; for (let i = 0; i < persons.length; i++) { const number = on ? TC.fmtNo(nd, st + i) : ''; rows.push({ personId: persons[i].id, number, values: TD.resolveVars(TD.S.vars, await TD.ctx(persons[i], p, date, number)) }) }
        rows.numbering = on ? { date: nd, start: st } : null; rows.date = date; return rows;
      }
      async function go() {
        if (ext.length && !$('#is_ext', m.el).checked) { TC.toast('أكّد متابعتك رغم الخطوط الخارجية'); return false }
        const pg = TC.progress('فحص الشهادات…');
        try {
          const rows = await build(), env = await envFor(info.design), bad = [], cv = document.createElement('canvas');
          for (let i = 0; i < rows.length; i++) { env.values = rows[i].values; env.warnings = []; await TD.renderCanvas(info.design.doc, env, 500, cv); for (const w of env.warnings || []) bad.push(`${persons[i].ar}: ${TD.warnText(w)}`) }
          pg.close(); const uniq = [...new Set(bad)];
          if (uniq.length && !await TC.confirm(`<b>تحذيرات في ${uniq.length} موضع:</b><br>${uniq.slice(0, 8).map(h).join('<br>')}${uniq.length > 8 ? '<br>…' : ''}<br>هل تريد الإصدار رغم ذلك؟`, { ok: 'إصدار رغم التحذيرات' })) return false;
          const r = await TC.api('POST', `/promotions/${p.id}/issue-designed`, { kind, issueDate: rows.date, numbering: rows.numbering, rows: rows.map(x => ({ personId: x.personId, number: x.number, values: x.values })) });
          TC.toast(`تم إصدار ${r.items.length} شهادة وحفظها في الأرشيف`); TC.refreshAll(); TCX.render();
        } catch (e) { pg.close(); err(e); return false }
      }
    } catch (e) { err(e) }
  }
  TDA.__previewRows = async (design, rows, persons) => {
    const env = await envFor(design); let i = 0, cv;
    const m = TC.modal({ title: 'معاينة قبل الإصدار', wide: true, xl: true, z: 85, html: '<div class="tcimg tdbig"><canvas id="pr_c" style="max-width:100%;max-height:68vh;width:auto;height:auto;display:block;margin:auto"></canvas></div><p id="pr_t" class="tcnote"></p><div id="pr_w"></div>', buttons: [{ t: '◀ السابق', fn: () => { go(-1); return false } }, { t: 'التالي ▶', fn: () => { go(1); return false } }, { t: 'إغلاق' }] });
    cv = $('#pr_c', m.el);
    const go = async d => { i = (i + d + rows.length) % rows.length; env.values = rows[i].values; env.warnings = []; await TD.renderCanvas(design.doc, env, 1100, cv); $('#pr_t', m.el).textContent = `${i + 1} / ${rows.length} — ${persons[i].ar}${rows[i].number ? ' — ' + rows[i].number : ''}`; $('#pr_w', m.el).innerHTML = env.warnings.length ? `<div class="tcwarn">${env.warnings.map(x => h(TD.warnText(x))).join('<br>')}</div>` : '' };
    go(0);
  };

  /* ---------- تصحيح شهادة صادرة (نسخة جديدة مع حفظ القديمة) ---------- */
  TCX.reDesign = async id => {
    try {
      const c = (await TC.api('GET', '/certs/' + id)).cert; if (c.engine !== 'design') return TC.toast('شهادة بالنظام القديم');
      const [person, promo] = await Promise.all([TC.api('GET', '/persons/' + c.personId).then(r => r.person), TC.api('GET', '/promotions/' + c.promotionId).then(r => r.promotion)]); await TD.need.vars(true);
      const values = TD.resolveVars(TD.S.vars, await TD.ctx(person, promo, c.issueDate, c.number)), diffs = Object.keys(values).filter(k => (c.values[k] || '') !== values[k]), name = k => (TD.S.vars.find(v => v.key === k) || {}).label || k;
      if (!diffs.length) return TC.toast('لا فرق بين بيانات الشهادة وبيانات الشخص الحالية. صحّح بيانات الشخص أولًا من «الأشخاص».');
      const m = TC.modal({ title: `تصحيح وإعادة إصدار: ${h(c.name)}${c.number ? ' — ' + h(c.number) : ''}`, wide: true, sticky: true, html: `<p>تُصدر نسخة جديدة (v${c.version + 1}) من بيانات الشخص الحالية ويبقى الرقم نفسه، وتُحفظ النسخة السابقة وسجل التعديل في الأرشيف.</p><div class="tw"><table class="rt"><tr><th>الحقل</th><th>في الشهادة الحالية</th><th>القيمة الجديدة</th></tr>${diffs.map(k => `<tr><td>${h(name(k))}</td><td>${h(c.values[k] || '—')}</td><td><b>${h(values[k] || '—')}</b></td></tr>`).join('')}</table></div>${fld('سبب التصحيح (اختياري)', '<input id="rd_n">')}`, buttons: [{ t: 'إصدار نسخة جديدة', cls: 'pr', fn: async () => { try { await TC.api('POST', `/certs/${id}/reissue-designed`, { values, note: $('#rd_n').value }); TC.toast('تم إصدار النسخة الجديدة'); TCX.render() } catch (e) { err(e); return false } } }, { t: 'إلغاء' }] });
      void m;
    } catch (e) { err(e) }
  };

  /* ---------- الأرشيف: دعم الشهادات المصمَّمة ---------- */
  const AR = () => S.arc, isD = c => c && c.engine === 'design';
  const origArDl = TCX.arDl, origArView = TCX.arView, origArZip = TCX.arZip, origArPdf = TCX.arPdf, origArPrint = TCX.arPrint, origArReissue = TCX.arReissue;
  const arPick = () => AR().items.filter(c => AR().sel.has(c.id));
  TCX.arDl = id => { const c = AR().items.find(x => x.id === id); return isD(c) ? TDA.exportCerts([c], { fmt: 'pdf', quality: 'high', title: c.name }) : origArDl(id) };
  TCX.arView = id => { const c = AR().items.find(x => x.id === id); return isD(c) ? TDA.preview([c]) : origArView(id) };
  TCX.arReissue = id => { const c = AR().items.find(x => x.id === id); return isD(c) ? TCX.reDesign(id) : origArReissue(id) };
  const mixed = (l, onLegacy, onDesign) => { const d = l.filter(isD).length; if (!l.length) return TC.toast('حدّد شهادات أولًا'); if (d === 0) return onLegacy(); if (d === l.length) return onDesign(l); TC.toast('حدّد شهادات من نوع واحد: إما الشهادات القديمة أو شهادات التصاميم') };
  TCX.arZip = () => mixed(arPick(), origArZip, l => TDA.exportCerts(l, { fmt: 'pdf', mode: 'zip', quality: 'high', title: 'الأرشيف' }));
  TCX.arPdf = () => mixed(arPick(), origArPdf, l => TDA.exportCerts(l, { fmt: 'pdf', mode: 'merged', quality: 'high', title: 'الأرشيف' }));
  TCX.arPrint = () => mixed(arPick(), origArPrint, l => TDA.print(l));

  /* ---------- قسم التصدير ---------- */
  const EXS = S.exs = { promo: '', kind: '', sel: new Set(), selP: null };
  const oldExp = V.exp;
  const tx = v => ({ v: String(v == null ? '' : v), s: 4 }), hd = v => ({ v, s: 1 });
  V.exp = async () => {
    const promos = await TC.needPromos(true);
    if (EXS.promo && !promos.some(p => p.id === EXS.promo)) EXS.promo = '';
    let d = null, certs = [];
    if (EXS.promo) { d = await TC.api('GET', '/promotions/' + EXS.promo); certs = (await TC.api('GET', `/certs?promotion=${EXS.promo}&limit=2000`)).items; if (!EXS.selP) EXS.selP = new Set(d.persons.map(x => x.id)) }
    S.exd = { d, certs };
    const dc = certs.filter(c => isD(c) && c.status === 'issued' && (!EXS.kind || c.kind === EXS.kind));
    TC.setV(`<div class="cat noprint"><b>١) اختر الدفعة</b><div class="tw rtw"><table class="rt"><thead><tr><th></th><th>الدفعة</th><th>المستوى</th><th>التاريخ</th><th>المتكونون</th><th>الحالة</th></tr></thead>${promos.map(p => `<tr><td><input type="radio" name="exp" ${EXS.promo === p.id ? 'checked' : ''} onchange="TCX.exPromo('${p.id}')" aria-label="اختيار"></td><td data-l="الدفعة"><b>${h(p.name)}</b></td><td data-l="المستوى">${h(p.level)}</td><td data-l="التاريخ">${TC.fmtDate(p.start)}${p.end ? ' → ' + TC.fmtDate(p.end) : ''}</td><td data-l="المتكونون">${p.count}</td><td data-l="الحالة">${p.locked ? '🔒 مقفلة' : 'مفتوحة'}</td></tr>`).join('') || '<tr><td colspan="6" class="em">لا توجد دفعات</td></tr>'}</table></div></div>
    ${d ? `<div class="cat noprint"><b>٢) بيانات الدفعة والمشاركين</b> — ${h(d.promotion.name)}<div class="bar">${btn('تصدير Excel (معلومات الدفعة + المشاركون)', 'TCX.exXlsx()', 'pr')}${btn('تصدير PDF (معلومات الدفعة + المشاركون)', 'TCX.exPdf()')}${btn('طباعة قائمة المشاركين', 'TCX.exPdf(true)')}</div><label class="ck"><input type="checkbox" onchange="TCX.exPAll(this.checked)" ${d.persons.every(x => EXS.selP.has(x.id)) ? 'checked' : ''}> كل المشاركين (${EXS.selP.size} من ${d.persons.length}) — أو حدّد أسماء معينة:</label><div class="tcpick">${d.persons.map(p => `<label class="ck"><input type="checkbox" ${EXS.selP.has(p.id) ? 'checked' : ''} onchange="TCX.exPOne('${p.id}',this.checked)"> ${h(p.ar)} <small><bdi>${h(p.en)}</bdi></small></label>`).join('')}</div></div>
    <div class="cat noprint"><b>٣) الشهادات الصادرة</b><div class="bar"><label>النوع<select onchange="TCX.exKind(this.value)"><option value="">الكل</option>${KINDS.map(k => `<option value="${k}" ${EXS.kind === k ? 'selected' : ''}>${KA[k]}</option>`).join('')}</select></label><span>المحدد: <b id="ex_c">${dc.filter(c => EXS.sel.has(c.id)).length}</b> من ${dc.length}</span>${btn('معاينة', "TCX.exCerts('prev')")}${btn('طباعة', "TCX.exCerts('print')")}${btn('تصدير', "TCX.exCerts('exp')", 'pr')}${btn('تصدير كل شهادات الدفعة (ZIP)', "TCX.exCerts('all')")}</div>
    ${dc.length ? `<div class="tw rtw"><table class="rt"><thead><tr><th><input type="checkbox" onchange="TCX.exCAll(this.checked)" aria-label="الكل"></th><th>المتكون</th><th>النوع</th><th>الرقم</th><th>تاريخ الإصدار</th><th></th></tr></thead>${dc.map(c => `<tr><td><input type="checkbox" class="exc" ${EXS.sel.has(c.id) ? 'checked' : ''} onchange="TCX.exCOne('${c.id}',this.checked)"></td><td data-l="المتكون"><b>${h(c.name)}</b></td><td data-l="النوع">${KA[c.kind]}</td><td data-l="الرقم"><bdi>${h(c.number || '—')}</bdi></td><td data-l="التاريخ">${TC.fmtDT(c.issuedAt)}</td><td class="ac">${btn('PDF', `TCX.exOne('${c.id}','pdf')`)}${btn('PNG', `TCX.exOne('${c.id}','png')`)}${btn('JPG', `TCX.exOne('${c.id}','jpg')`)}${btn('طباعة', `TCX.exOne('${c.id}','print')`)}</td></tr>`).join('')}</table></div>` : '<div class="em">لا توجد شهادات صادرة بالتصاميم في هذه الدفعة. تُصدر من صفحة الدفعة.</div>'}</div>` : '<div class="em">اختر دفعة لعرض خيارات التصدير.</div>'}
    <div class="bar noprint">${btn('تصدير بيانات الأشخاص والشهادات القديمة (Excel)', "TCX.exLegacy()")}</div>`);
  };
  TCX.exLegacy = () => { S.view = 'expOld'; V.expOld = oldExp; TCX.render() };
  TCX.exPromo = id => { EXS.promo = id; EXS.sel = new Set(); EXS.selP = null; TCX.render() };
  TCX.exKind = k => { EXS.kind = k; EXS.sel = new Set(); TCX.render() };
  TCX.exPAll = on => { EXS.selP = new Set(on ? S.exd.d.persons.map(x => x.id) : []); TCX.render() };
  TCX.exPOne = (id, on) => { on ? EXS.selP.add(id) : EXS.selP.delete(id) };
  const exList = () => S.exd.certs.filter(c => isD(c) && c.status === 'issued' && (!EXS.kind || c.kind === EXS.kind));
  TCX.exCOne = (id, on) => { on ? EXS.sel.add(id) : EXS.sel.delete(id); const e = $('#ex_c'); if (e) e.textContent = exList().filter(c => EXS.sel.has(c.id)).length };
  TCX.exCAll = on => { exList().forEach(c => on ? EXS.sel.add(c.id) : EXS.sel.delete(c.id)); $$('.exc').forEach(c => c.checked = on); const e = $('#ex_c'); if (e) e.textContent = exList().filter(c => EXS.sel.has(c.id)).length };
  TCX.exCerts = a => { const t = S.exd.d.promotion.name, l = a === 'all' ? exList() : exList().filter(c => EXS.sel.has(c.id)); if (a === 'all') return TDA.exportCerts(l, { fmt: 'pdf', mode: 'zip', quality: 'high', title: t }); if (!l.length) return TC.toast('حدّد شهادات أولًا'); if (a === 'prev') TDA.preview(l); else if (a === 'print') TDA.print(l); else exportModal(l, t) };
  TCX.exOne = async (id, fmt) => { const c = exList().find(x => x.id === id); if (fmt === 'print') return TDA.print([c]); await TDA.exportCerts([c], { fmt, quality: 'high', title: c.name }) };
  const infoRows = (p, n, certsN) => [['اسم الدفعة', p.name], ['نوع التكوين', p.type], ['المستوى', p.level], ['رقم التجمع', p.session || ''], ['تاريخ البداية', TC.fmtDate(p.start)], ['تاريخ النهاية', TC.fmtDate(p.end)], ['المكان', p.place], ['عدد المشاركين', n], ['حالة الدفعة', p.locked ? 'مقفلة' : 'مفتوحة'], ['الشهادات الصادرة', certsN], ['تاريخ التصدير', TC.fmtDate(TC.today())]];
  const partRows = () => { const { d, certs } = S.exd, st = {}; for (const c of certs) if (c.status === 'issued') (st[c.personId] = st[c.personId] || []).push(KA[c.kind] + (c.number ? ' ' + c.number : '')); return d.persons.filter(x => EXS.selP.has(x.id)).map((x, i) => [i + 1, x.ar, x.en, TC.fmtDate(x.dob), x.pob, TC.fmtDate(x.dobEn || x.dob), x.pobEn, x.notes || '', (st[x.id] || []).join(' | ')]) };
  const PH = ['#', 'الاسم واللقب', 'Nom et prénom', 'تاريخ الميلاد', 'مكان الميلاد', 'Date de naissance', 'Lieu de naissance', 'ملاحظات', 'الشهادات الصادرة'];
  TCX.exXlsx = () => {
    try { const { d, certs } = S.exd, rows = partRows(); if (!rows.length) return TC.toast('حدّد مشاركين للتصدير');
      const blob = TC.xlsx.build([{ name: 'معلومات الدفعة', rows: infoRows(d.promotion, d.persons.length, certs.filter(c => c.status === 'issued').length).map(r => [hd(r[0]), tx(r[1])]), widths: [26, 40], rtl: true }, { name: 'المشاركون', rows: [PH.map(hd), ...rows.map(r => r.map(tx))], widths: [6, 30, 30, 16, 20, 16, 20, 24, 36], rtl: true, freeze: 1 }]);
      TC.download(blob, `${safe(d.promotion.name)}-${TC.today()}.xlsx`); TC.toast('تم التصدير') } catch (e) { err(e) }
  };
  /* PDF بصفحات مرسومة (العربية تُشكَّل بالمتصفح فتظهر صحيحة) */
  async function tablePages(title, sub, info, head, rows, fr) {
    try { await document.fonts.load('bold 20px Cairo'); await document.fonts.load('20px Cairo') } catch (e) { }
    const W = 1754, H = 1240, M = 56, RH = 40, FF = "Cairo, Tajawal, 'Noto Naskh Arabic', Arial, sans-serif", pages = [], cw = fr.map(f => f * (W - 2 * M));
    let cv, c, y;
    const cut = (t, w) => { t = String(t == null ? '' : t); if (c.measureText(t).width <= w - 14) return t; while (t.length > 1 && c.measureText(t + '…').width > w - 14) t = t.slice(0, -1); return t + '…' };
    const row = (cells, bold, bg) => { if (bg) { c.fillStyle = bg; c.fillRect(M, y, W - 2 * M, RH) } c.fillStyle = '#111'; c.font = `${bold ? 'bold ' : ''}19px ${FF}`; let x = W - M; cells.forEach((t, i) => { c.fillText(cut(t, cw[i]), x - 8, y + 27); x -= cw[i] }); c.strokeStyle = '#c9d3cf'; c.beginPath(); c.moveTo(M, y + RH); c.lineTo(W - M, y + RH); c.stroke(); y += RH };
    const np = first => { cv = document.createElement('canvas'); cv.width = W; cv.height = H; c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, W, H); c.direction = 'rtl'; c.textAlign = 'right'; c.fillStyle = '#0b3d2e'; c.font = `bold 34px ${FF}`; c.fillText(title, W - M, M + 28); c.fillStyle = '#444'; c.font = `19px ${FF}`; c.fillText(sub, W - M, M + 62); y = M + 86; if (first && info) { for (const r of info) { c.fillStyle = '#111'; c.font = `bold 19px ${FF}`; c.fillText(r[0] + ':', W - M, y + 24); c.font = `19px ${FF}`; c.fillText(String(r[1] == null ? '' : r[1]), W - M - 200, y + 24); y += 30 } y += 14 } row(head, true, '#e5efe9'); pages.push(cv) };
    np(true); for (const r of rows) { if (y + RH > H - M - 20) np(false); row(r) }
    for (let i = 0; i < pages.length; i++) { const g = pages[i].getContext('2d'); g.direction = 'ltr'; g.textAlign = 'center'; g.fillStyle = '#666'; g.font = `16px ${FF}`; g.fillText(`${i + 1} / ${pages.length}`, W / 2, H - 24) }
    return pages;
  }
  TCX.exPdf = async print => {
    const { d, certs } = S.exd, rows = partRows(); if (!rows.length) return TC.toast('حدّد مشاركين للتصدير'); const pg = TC.progress('تجهيز الملف…');
    try {
      const pages = await tablePages(d.promotion.name, 'قائمة المشاركين — ' + TC.fmtDate(TC.today()), infoRows(d.promotion, d.persons.length, certs.filter(c => c.status === 'issued').length).filter(r => r[1] !== '' && r[1] != null), PH.slice(0, 8), rows.map(r => r.slice(0, 8)), [0.04, 0.2, 0.2, 0.1, 0.12, 0.1, 0.12, 0.12]);
      const js = []; for (const p of pages) js.push({ ...(await TC.canvasToJpeg(p, 0.92)), pw: 841.89, ph: 595.28 });
      if (print) { pg.close(); return TC.printImages(js.map(j => URL.createObjectURL(new Blob([j.jpeg], { type: 'image/jpeg' })))) }
      TC.download(new Blob([TC.pdf(js)], { type: 'application/pdf' }), `${safe(d.promotion.name)}-${TC.today()}.pdf`); TC.toast('تم التصدير');
    } catch (e) { err(e) } finally { pg.close() }
  };
})();
