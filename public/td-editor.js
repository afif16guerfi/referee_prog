/* ============================================================================
 مصمم الشهادات — المحرر (Canvas للرسم + طبقة HTML للتحديد والمقابض)
 مساحة عمل بمساطر وأدلة وتكبير، سحب/تحجيم/تدوير مع محاذاة تلقائية، طبقات، تراجع/إعادة، محرر نص غني بمتغيرات
============================================================================ */
(function () {
  'use strict';
  const TD = window.TD, TC = window.TC, h = TC.esc, $ = TC.$, $$ = TC.$$, err = TC.err, S = TD.S, act = TD.act, chg = TD.chg;
  const PAD = 60, MM = 96 / 25.4, ER = 0.5;               // هامش مساحة العمل · بكسل لكل مم · معامل عرض النص داخل المحرر الصغير
  const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), b => b.toString(16).padStart(2, '0')).join('');
  const clone = o => JSON.parse(JSON.stringify(o));
  const r1 = n => Math.round(n * 10) / 10;
  let E = null;                                           // حالة المحرر الحالية

  /* ---------- عناصر افتراضية ---------- */
  const SHAPE_LBL = { rect: 'مستطيل', round: 'مستطيل بحواف دائرية', ellipse: 'دائرة / بيضاوي', triangle: 'مثلث', diamond: 'معيّن', star: 'نجمة', frame: 'إطار مزدوج', line: 'خط', arrow: 'سهم' };
  const mkText = (x, y) => ({ id: uid(), type: 'text', name: '', x, y, w: 420, h: 64, rot: 0, op: 1, locked: false, hidden: false, runs: [{ t: 't', s: 'نص جديد' }], st: { f: 'Cairo', z: 30, w: 400, i: false, u: false, c: '#000000' }, align: 'center', valign: 'middle', dir: 'rtl', lh: 1.3, ws: 0, pad: 4, parSp: 0, wrap: true, fit: 'shrink', bgc: '', bga: 1 });
  const mkShape = (shape, x, y) => { const ln = shape === 'line' || shape === 'arrow'; return { id: uid(), type: 'shape', name: '', x, y, w: ln ? 320 : shape === 'frame' ? 520 : 220, h: ln ? 20 : shape === 'frame' ? 360 : 130, rot: 0, op: 1, locked: false, hidden: false, shape, fillOn: false, fill: '#ffffff', fa: 1, stroke: '#000000', sw: ln ? 3 : 2, sa: 1, radius: shape === 'round' || shape === 'frame' ? 24 : 0, dash: false } };
  const mkImage = (lib, x, y) => { const k = Math.min(1, 200 / Math.max(lib.w, lib.h)); const w = Math.max(20, Math.round(lib.w * k)), hh = Math.max(20, Math.round(lib.h * k)); return { id: uid(), type: 'image', name: '', x: Math.round(x - w / 2), y: Math.round(y - hh / 2), w, h: hh, rot: 0, op: 1, locked: false, hidden: false, lib: lib.id, lockAr: true, crop: { l: 0, t: 0, r: 0, b: 0 }, flipH: false } };

  /* ---------- فتح المحرر ---------- */
  TD.openEditor = async o => {
    document.querySelectorAll('.ov.tcov').forEach(e => e.remove());
    if (E) return;
    const pr = TC.progress('جارٍ فتح المحرر…');
    try {
      const need = TD.need; await Promise.all([need.bgs(true), need.lib(true), need.vars(true), need.fonts(true), need.cats(), TC.needPersons(true), TC.needPromos(true), TC.needOfficials(true)]);
      let design;
      if (o.designId) design = (await TC.api('GET', '/d/designs/' + o.designId)).item;
      else { const bg = S.bgs.find(b => b.id === o.bgId); if (!bg) throw new Error('النموذج غير موجود'); const r = bg.w / bg.h; design = { id: '', name: o.name, cat: o.cat || bg.cat, kind: o.kind || bg.kind || '', bg: bg.id, rev: 0, doc: { w: r >= 1 ? 1123 : Math.round(1123 * r), h: r >= 1 ? Math.round(1123 / r) : 1123, items: [], guides: { v: [], h: [] } } } }
      const bg = S.bgs.find(b => b.id === design.bg); if (!bg) throw new Error('نموذج الشهادة المرتبط بهذا القالب غير موجود');
      E = { design: { id: design.id, name: design.name, cat: design.cat, kind: design.kind || '', bg: design.bg, rev: design.rev }, doc: { w: design.doc.w, h: design.doc.h, items: clone(design.doc.items), guides: clone(design.doc.guides || { v: [], h: [] }) }, sel: new Set(), zoom: 1, hist: [], hi: -1, dirty: !design.id, snap: true, showGuides: true, clean: false, env: { bgBlob: bg.blob, lib: TD.libMap(), images: new Map(), values: {}, bg: null }, person: S.edPerson || '', promo: S.edPromo || '', warnings: [], clip: S.clip || [], bgMeta: bg, rng: null };
      E.personList = await TC.needPersons(); E.promoList = await TC.needPromos(); if (!E.person && E.personList[0]) E.person = E.personList[0].id;
      build(); commit(true); await refreshValues(); await prepare(); fit(); redraw(); syncAll();
    } catch (e) { E = null; err(e); } finally { pr.close() }
  };
  const dirty = () => { E.dirty = true; const b = $('#ed_dirty'); if (b) b.style.display = 'inline-block' };

  /* ---------- الهيكل ---------- */
  function build() {
    const root = document.createElement('div'); root.id = 'tded'; root.className = 'tded';
    const fonts = TD.fonts.names();
    root.innerHTML = `
    <div class="tdtop"><button class="btn" data-ed="close" title="إغلاق المحرر">✕ إغلاق</button><input id="ed_name" value="${h(E.design.name)}" aria-label="اسم القالب"><span id="ed_dirty" class="tcb bad" style="display:${E.dirty ? 'inline-block' : 'none'}">غير محفوظ</span>
      <span class="sp"></span>
      <button class="btn" data-ed="undo" title="تراجع (Ctrl+Z)">↶</button><button class="btn" data-ed="redo" title="إعادة (Ctrl+Y)">↷</button>
      <button class="btn" data-ed="zout" title="تصغير">−</button><span id="ed_z" class="tcb">100%</span><button class="btn" data-ed="zin" title="تكبير">+</button><button class="btn" data-ed="fit" title="ملاءمة الشاشة">⤢ ملاءمة</button><button class="btn" data-ed="z100" title="100%">1:1</button>
      <label class="ck" title="محاذاة تلقائية"><input type="checkbox" id="ed_snap" checked> محاذاة</label><label class="ck"><input type="checkbox" id="ed_gd" checked> أدلة</label><button class="btn" data-ed="clean" title="معاينة نظيفة بلا مقابض">👁 معاينة</button>
      <button class="btn pr" data-ed="save">💾 حفظ</button><button class="btn" data-ed="saveas" title="حفظ نسخة باسم جديد">حفظ باسم…</button><button class="btn" data-ed="produce" title="حفظ ثم الانتقال إلى الإنتاج">إنتاج ←</button>
      <button class="btn tdm" data-ed="pl">الطبقات</button><button class="btn tdm" data-ed="pp">الخصائص</button></div>
    <div class="tdprev"><span>معاينة ببيانات:</span><button class="btn" data-ed="pprev">‹</button><select id="ed_person">${E.personList.map(p => `<option value="${p.id}" ${p.id === E.person ? 'selected' : ''}>${h(p.ar || p.en)}</option>`).join('') || '<option value="">— لا يوجد أشخاص —</option>'}</select><button class="btn" data-ed="pnext">›</button>
      <span>الدفعة:</span><select id="ed_promo"><option value="">—</option>${E.promoList.map(p => `<option value="${p.id}" ${p.id === E.promo ? 'selected' : ''}>${h(p.name)}</option>`).join('')}</select>
      <span id="ed_warn" class="tcb" role="button" data-ed="warns"></span><span class="sp"></span><span id="ed_dim" class="tcb"></span><span id="ed_pos" class="tcb">—</span></div>
    <div class="tdmain">
      <aside class="tdl" id="ed_left"><div class="tdtools"><b>إضافة</b>
        <button class="btn" data-ed="addtext">＋ مربع نص</button>
        <select id="ed_shape"><option value="">＋ شكل هندسي…</option>${Object.entries(SHAPE_LBL).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <button class="btn" data-ed="addimg">＋ شعار / ختم / صورة</button>
        <label class="ck" title="نص سفلي اختياري يظهر أسفل الشهادة (قابل للتعديل والتحريك)"><input type="checkbox" id="ed_ft"> 🔻 نص سفلي</label></div>
        <div class="tdlh"><b>الطبقات</b><span class="tcb" id="ed_cnt"></span></div><div id="ed_layers" class="tdlayers"></div>
        <div class="tdbar"><button class="btn" data-ed="group" title="Ctrl+G">تجميع</button><button class="btn" data-ed="ungroup" title="Ctrl+Shift+G">فك</button><button class="btn" data-ed="dup" title="Ctrl+D">تكرار</button><button class="btn dg" data-ed="del" title="Delete">حذف</button></div></aside>
      <div class="tdwork"><canvas id="ed_rt" class="tdrt"></canvas><canvas id="ed_rl" class="tdrl"></canvas><div class="tdcorner"></div>
        <div id="ed_vp" class="tdvp"><div id="ed_pad" class="tdpad"><canvas id="ed_cv" class="tdcv"></canvas><div id="ed_ov" class="tdov"></div></div></div></div>
      <aside class="tdr" id="ed_right"><div id="ed_props"></div></aside></div>`;
    document.body.appendChild(root); document.body.style.overflow = 'hidden';
    root.addEventListener('click', onClick); root.addEventListener('change', onChange);
    $('#ed_name').oninput = e => { E.design.name = e.target.value; dirty() };
    $('#ed_ft').onchange = e => toggleFooter(e.target.checked);
    $('#ed_snap').onchange = e => { E.snap = e.target.checked }; $('#ed_gd').onchange = e => { E.showGuides = e.target.checked; syncOverlay() };
    $('#ed_shape').onchange = e => { if (e.target.value) { addShape(e.target.value); e.target.value = '' } };
    $('#ed_person').onchange = async e => { E.person = S.edPerson = e.target.value; await refreshValues(); redraw(); syncProps() };
    $('#ed_promo').onchange = async e => { E.promo = S.edPromo = e.target.value; E.autoPromoOn = false; await refreshValues(); redraw(); syncProps() };
    const vp = $('#ed_vp'); vp.addEventListener('scroll', rulers); vp.addEventListener('wheel', onWheel, { passive: false });
    const ov = $('#ed_ov'); ov.addEventListener('pointerdown', onDown); ov.addEventListener('pointermove', e => { const p = toDoc(e); $('#ed_pos').textContent = `X ${Math.round(p.x)} · Y ${Math.round(p.y)}`; hoverAt(e, p) });
    ov.addEventListener('pointerleave', () => { if (E && E.hov) { E.hov = ''; syncOverlay() } });
    ov.addEventListener('click', e => { const x = e.target.closest && e.target.closest('[data-x]'); if (!x) return; e.preventDefault(); e.stopPropagation(); const fr = x.closest('.tdfr'); if (fr && fr.dataset.id) delOne(fr.dataset.id) });
    $('#ed_rt').addEventListener('pointerdown', e => startGuide(e, 'h')); $('#ed_rl').addEventListener('pointerdown', e => startGuide(e, 'v'));
    document.addEventListener('keydown', onKey); document.addEventListener('keyup', onKeyUp); window.addEventListener('resize', onResize); window.addEventListener('beforeunload', onBeforeUnload);
    $('#ed_dim').textContent = `${E.doc.w}×${E.doc.h}px · ${Math.round(E.doc.w / MM)}×${Math.round(E.doc.h / MM)}mm`;
    void fonts;
  }
  const onBeforeUnload = e => { if (E && E.dirty) { e.preventDefault(); e.returnValue = '' } };
  const onResize = () => { if (E) { rulers(); } };
  async function closeEditor(force) {
    if (!E) return;
    if (E.dirty && !force && !await TC.confirm('توجد تعديلات غير محفوظة. إغلاق المحرر دون حفظ؟', { danger: true, ok: 'إغلاق دون حفظ' })) return;
    document.removeEventListener('keydown', onKey); document.removeEventListener('keyup', onKeyUp); window.removeEventListener('resize', onResize); window.removeEventListener('beforeunload', onBeforeUnload);
    $('#tded').remove(); document.body.style.overflow = ''; E = null; S.designs = null; if (TD.rerender) TD.rerender();
  }

  /* ---------- القيم والتحضير والرسم ---------- */
  /* عند اختيار شخص دون دفعة (أو بدفعة لا ينتمي إليها) تُجلب دفعته تلقائيًا فتُملأ متغيراتها دون إدخال يدوي */
  function autoPromo() {
    const ids = p => (p && p.personIds) || [], cur = E.promoList.find(p => p.id === E.promo);
    if (cur && ids(cur).includes(E.person)) return;
    const mine = E.promoList.filter(p => ids(p).includes(E.person));
    if (mine.length) { E.promo = S.edPromo = mine[0].id; const sel = $('#ed_promo'); if (sel) sel.value = E.promo }
  }
  async function refreshValues() {
    if (E.person && (!E.promo || E.autoPromoOn !== false)) autoPromo();
    const person = E.personList.find(p => p.id === E.person), promo = E.promoList.find(p => p.id === E.promo);
    E.ctx = await TD.ctx(person, promo, TC.today(), '#' + 'ـ'.repeat(0) + '001'.replace(/^/, ''));
    E.ctx.issue.number = S.edNumber || '';
    E.env.values = TD.resolveVars(S.vars, E.ctx);
  }
  async function prepare() { await TD.prepare(E.doc, E.env) }
  let raf = 0;
  function redraw() { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; if (!E) return; draw() }) }
  function draw() {
    const cv = $('#ed_cv'), dpr = window.devicePixelRatio || 1, k = Math.min(E.zoom * dpr, 4200 / E.doc.w);
    cv.width = Math.round(E.doc.w * k); cv.height = Math.round(E.doc.h * k); cv.style.width = E.doc.w * E.zoom + 'px'; cv.style.height = E.doc.h * E.zoom + 'px';
    const env = { ...E.env, k, warnings: [] }; TD.drawDoc(cv.getContext('2d'), E.doc, env); E.warnings = env.warnings;
    const bad = E.warnings.filter(w => w.kind === 'overflow' || w.kind === 'unknown' || w.kind === 'image').length, info = E.warnings.filter(w => w.kind === 'empty').length;
    const wb = $('#ed_warn'); wb.textContent = bad ? `⚠ ${bad} تنبيه` : info ? `ℹ ${info} قيمة فارغة` : '✓ لا تنبيهات'; wb.className = 'tcb ' + (bad ? 'bad' : info ? '' : 'ok'); syncOverlay();
  }
  const syncAll = () => { syncLayers(); syncProps(); syncOverlay(); syncFooterBtn() };

  /* ---------- التاريخ (تراجع/إعادة) ---------- */
  const snapJson = () => JSON.stringify({ items: E.doc.items, guides: E.doc.guides });
  function commit(init) {
    const j = snapJson(); if (E.hist[E.hi] === j) return;
    E.hist = E.hist.slice(0, E.hi + 1); E.hist.push(j); if (E.hist.length > 120) E.hist.shift(); E.hi = E.hist.length - 1; if (!init) dirty(); updUndo();
  }
  const updUndo = () => { const u = $('[data-ed=undo]'), r = $('[data-ed=redo]'); if (u) u.disabled = E.hi <= 0; if (r) r.disabled = E.hi >= E.hist.length - 1 };
  async function jump(d) {
    const n = E.hi + d; if (n < 0 || n >= E.hist.length) return; E.hi = n; const s = JSON.parse(E.hist[n]); E.doc.items = s.items; E.doc.guides = s.guides;
    const ids = new Set(E.doc.items.map(i => i.id)); E.sel = new Set([...E.sel].filter(i => ids.has(i))); dirty(); updUndo(); await prepare(); redraw(); syncAll();
  }

  /* ---------- أدوات الهندسة ---------- */
  const rad = d => d * Math.PI / 180;
  const toDoc = e => { const r = $('#ed_cv').getBoundingClientRect(); return { x: (e.clientX - r.left) / E.zoom, y: (e.clientY - r.top) / E.zoom } };
  function corners(it) { const cx = it.x + it.w / 2, cy = it.y + it.h / 2, t = rad(it.rot), c = Math.cos(t), s = Math.sin(t); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const dx = a * it.w / 2, dy = b * it.h / 2; return [cx + dx * c - dy * s, cy + dx * s + dy * c] }) }
  function aabb(its) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const it of its) for (const [x, y] of corners(it)) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y) } return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 } }
  function hit(px, py, it) { const cx = it.x + it.w / 2, cy = it.y + it.h / 2, t = rad(it.rot), dx = px - cx, dy = py - cy, lx = dx * Math.cos(t) + dy * Math.sin(t), ly = -dx * Math.sin(t) + dy * Math.cos(t); const tol = it.type === 'shape' && (it.shape === 'line' || it.shape === 'arrow') ? 8 / E.zoom : 0; return Math.abs(lx) <= it.w / 2 + tol && Math.abs(ly) <= it.h / 2 + tol }
  const selItems = () => E.doc.items.filter(i => E.sel.has(i.id));
  const byId = id => E.doc.items.find(i => i.id === id);
  const layerName = it => it.name || (it.type === 'text' ? ((it.runs || []).map(r => r.t === 'v' ? `{{${r.k}}}` : r.t === 'n' ? ' ' : r.s).join('').trim().slice(0, 24) || 'نص فارغ') : it.type === 'shape' ? SHAPE_LBL[it.shape] : ((E.env.lib.get(it.lib) || {}).name || 'صورة'));
  const typeIcon = it => it.type === 'text' ? 'T' : it.type === 'shape' ? '▭' : '🖼';

  /* ---------- الطبقة التفاعلية (تحديد ومقابض وأدلة) ---------- */
  const HND = [[-1, -1, 'nwse'], [0, -1, 'ns'], [1, -1, 'nesw'], [1, 0, 'ew'], [1, 1, 'nwse'], [0, 1, 'ns'], [-1, 1, 'nesw'], [-1, 0, 'ew']];
  function syncOverlay() {
    const ov = $('#ed_ov'); if (!ov) return; const z = E.zoom; ov.style.width = E.doc.w * z + 'px'; ov.style.height = E.doc.h * z + 'px'; ov.classList.toggle('clean', E.clean);
    let html = '';
    if (E.showGuides) {
      for (const [i, y] of E.doc.guides.h.entries()) html += `<div class="tdg h" data-g="h" data-i="${i}" style="top:${y * z}px"><i></i></div>`;
      for (const [i, x] of E.doc.guides.v.entries()) html += `<div class="tdg v" data-g="v" data-i="${i}" style="left:${x * z}px"><i></i></div>`;
    }
    const bad = new Set(E.warnings.filter(w => w.kind === 'overflow').map(w => w.id));
    for (const it of E.doc.items) {
      if (it.hidden) continue; const s = E.sel.has(it.id);
      const hv = !s && E.hov === it.id;
      if (!s && !bad.has(it.id) && !hv) continue;
      const one = E.sel.size === 1 && s && !it.locked, showX = !it.locked && ((E.sel.size === 1 && s) || hv);
      html += `<div class="tdfr ${s ? 'sel' : ''} ${hv ? 'hov' : ''} ${bad.has(it.id) ? 'over' : ''} ${it.locked ? 'lk' : ''}" data-id="${it.id}" style="left:${it.x * z}px;top:${it.y * z}px;width:${it.w * z}px;height:${it.h * z}px;transform:rotate(${it.rot}deg)">${showX ? '<b class="tdx" data-x="1" role="button" aria-label="حذف العنصر" title="حذف هذا العنصر">×</b>' : ''}${one ? HND.map(([sx, sy, c]) => `<b class="tdh" data-h="${sx},${sy}" style="left:${(sx + 1) * 50}%;top:${(sy + 1) * 50}%;cursor:${c}-resize"></b>`).join('') + '<b class="tdrot" data-h="rot"></b>' : ''}${it.locked && s ? '<em>🔒</em>' : ''}</div>`;
    }
    html += '<div id="ed_snapl"></div><div id="ed_marq" class="tdmq" style="display:none"></div>'; ov.innerHTML = html;
    if (E.sel.size > 1) { const b = aabb(selItems()); ov.insertAdjacentHTML('beforeend', `<div class="tdfr sel multi" style="left:${b.x0 * z}px;top:${b.y0 * z}px;width:${b.w * z}px;height:${b.h * z}px;pointer-events:none"></div>`) }
    rulers();
  }
  /* إطار التمرير (ماوس/قلم فقط) ليظهر × على العنصر تحت المؤشر دون تحديده */
  function hoverAt(e, p) {
    if (!E || drag || E.clean || e.pointerType === 'touch') return;
    if (e.target.dataset && (e.target.dataset.x || e.target.dataset.h)) return;
    let top = ''; for (let i = E.doc.items.length - 1; i >= 0; i--) { const it = E.doc.items[i]; if (!it.hidden && !it.locked && hit(p.x, p.y, it)) { top = it.id; break } }
    if (top !== (E.hov || '')) { E.hov = top; syncOverlay() }
  }
  /* حذف عنصر واحد بعينه (علامة ×) — قابل للتراجع Ctrl+Z */
  function delOne(id) {
    const it = byId(id); if (!it) return; if (it.locked) { TC.toast('العنصر مقفل: افتح القفل أولًا'); return }
    E.doc.items = E.doc.items.filter(i => i.id !== id); E.sel.delete(id); E.hov = ''; commit(); redraw(); syncAll();
  }
  function setSel(ids, add) { if (!add) E.sel = new Set(); for (const i of ids) { if (add && E.sel.has(i)) E.sel.delete(i); else E.sel.add(i) } syncAll() }
  const groupOf = it => it.gid ? E.doc.items.filter(x => x.gid === it.gid).map(x => x.id) : [it.id];
  let drag = null;
  function onDown(e) {
    if (e.button === 2) return; const ov = $('#ed_ov');
    if (E.panning || e.button === 1) { startPan(e); return }
    const t = e.target, p = toDoc(e);
    if (t.dataset && t.dataset.x) { e.preventDefault(); e.stopPropagation(); return }   // الحذف يتم عند النقر (click) فلا يتحرك شيء ولا يُحذف عنصر آخر
    if (t.dataset && t.dataset.g) { startGuideMove(e, t.dataset.g, +t.dataset.i); return }
    const g = t.closest && t.closest('.tdg'); if (g) { startGuideMove(e, g.dataset.g, +g.dataset.i); return }
    if (t.dataset && t.dataset.h) { startHandle(e, t.dataset.h); return }
    if (E.clean) return;
    let top = null; for (let i = E.doc.items.length - 1; i >= 0; i--) { const it = E.doc.items[i]; if (!it.hidden && !it.locked && hit(p.x, p.y, it)) { top = it; break } }
    if (top) {
      if (e.shiftKey || e.ctrlKey || e.metaKey) setSel(e.altKey ? [top.id] : groupOf(top), true);
      else if (!E.sel.has(top.id)) setSel(e.altKey ? [top.id] : groupOf(top), false);
      startMove(e, p);
    } else { if (!(e.shiftKey)) setSel([], false); startMarquee(e, p) }
    ov.setPointerCapture && ov.setPointerCapture(e.pointerId);
  }
  function snapTargets(excl) {
    const xs = [0, E.doc.w / 2, E.doc.w, ...E.doc.guides.v], ys = [0, E.doc.h / 2, E.doc.h, ...E.doc.guides.h];
    for (const it of E.doc.items) { if (excl.has(it.id) || it.hidden) continue; const b = aabb([it]); xs.push(b.x0, (b.x0 + b.x1) / 2, b.x1); ys.push(b.y0, (b.y0 + b.y1) / 2, b.y1) } return { xs, ys };
  }
  function startMove(e, p0) {
    const its = selItems().filter(i => !i.locked); if (!its.length) return;
    drag = { kind: 'move', p0, start: its.map(i => ({ i, x: i.x, y: i.y })), box: aabb(its), tg: snapTargets(new Set(its.map(i => i.id))), moved: false };
    bindDrag(e);
  }
  function showSnap(lx, ly) { const s = $('#ed_snapl'); if (!s) return; s.innerHTML = (lx !== null ? `<div class="tdsn v" style="left:${lx * E.zoom}px"></div>` : '') + (ly !== null ? `<div class="tdsn h" style="top:${ly * E.zoom}px"></div>` : '') }
  function moveTo(e) {
    const p = toDoc(e); let dx = p.x - drag.p0.x, dy = p.y - drag.p0.y; if (!drag.moved && Math.hypot(dx, dy) * E.zoom < 3) return; drag.moved = true;
    if (e.shiftKey) { if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0 }
    let lx = null, ly = null;
    if (E.snap && !e.altKey) {
      const th = 6 / E.zoom, b = drag.box; let bx = null, by = null;
      for (const c of [b.x0 + dx, (b.x0 + b.x1) / 2 + dx, b.x1 + dx]) for (const t of drag.tg.xs) { const d = t - c; if (Math.abs(d) < th && (bx === null || Math.abs(d) < Math.abs(bx))) { bx = d; lx = t } }
      for (const c of [b.y0 + dy, (b.y0 + b.y1) / 2 + dy, b.y1 + dy]) for (const t of drag.tg.ys) { const d = t - c; if (Math.abs(d) < th && (by === null || Math.abs(d) < Math.abs(by))) { by = d; ly = t } }
      if (bx !== null) dx += bx; if (by !== null) dy += by;
    }
    for (const s of drag.start) { s.i.x = r1(s.x + dx); s.i.y = r1(s.y + dy) } showSnap(lx, ly); redraw(); syncOverlayFast(); syncProps(true);
  }
  function syncOverlayFast() { for (const fr of $$('.tdfr[data-id]')) { const it = byId(fr.dataset.id); if (it) { fr.style.left = it.x * E.zoom + 'px'; fr.style.top = it.y * E.zoom + 'px'; fr.style.width = it.w * E.zoom + 'px'; fr.style.height = it.h * E.zoom + 'px'; fr.style.transform = `rotate(${it.rot}deg)` } } const m = $('.tdfr.multi'); if (m) { const b = aabb(selItems()); m.style.left = b.x0 * E.zoom + 'px'; m.style.top = b.y0 * E.zoom + 'px'; m.style.width = b.w * E.zoom + 'px'; m.style.height = b.h * E.zoom + 'px' } }
  function startHandle(e, hd) {
    const it = selItems()[0]; if (!it || E.sel.size !== 1 || it.locked) return; e.preventDefault();
    if (hd === 'rot') drag = { kind: 'rot', it, c: { x: it.x + it.w / 2, y: it.y + it.h / 2 } };
    else { const [sx, sy] = hd.split(',').map(Number); drag = { kind: 'rs', it, sx, sy, p0: toDoc(e), s0: { x: it.x, y: it.y, w: it.w, h: it.h }, ar: it.w / it.h } }
    bindDrag(e);
  }
  function resizeTo(e) {
    const { it, sx, sy, s0 } = drag, p = toDoc(e), dxw = p.x - drag.p0.x, dyw = p.y - drag.p0.y, t = rad(it.rot), c = Math.cos(t), s = Math.sin(t);
    const ldx = dxw * c + dyw * s, ldy = -dxw * s + dyw * c; let nw = s0.w + sx * ldx, nh = s0.h + sy * ldy;
    const lock = e.shiftKey || (it.type === 'image' && it.lockAr);
    if (lock) { if (sx && sy) { const f = Math.max(nw / s0.w, nh / s0.h); nw = s0.w * f; nh = s0.h * f } else if (sx) nh = nw / drag.ar; else nw = nh * drag.ar }
    nw = Math.max(4, nw); nh = Math.max(2, nh);
    const ox = (sx ? sx * (nw - s0.w) / 2 : 0), oy = (sy ? sy * (nh - s0.h) / 2 : 0), cx = s0.x + s0.w / 2 + ox * c - oy * s, cy = s0.y + s0.h / 2 + ox * s + oy * c;
    it.w = r1(nw); it.h = r1(nh); it.x = r1(cx - nw / 2); it.y = r1(cy - nh / 2); drag.moved = true; redraw(); syncOverlayFast(); syncProps(true);
  }
  function rotTo(e) { const p = toDoc(e); let a = Math.atan2(p.y - drag.c.y, p.x - drag.c.x) * 180 / Math.PI + 90; if (e.shiftKey) a = Math.round(a / 15) * 15; a = ((a + 540) % 360) - 180; drag.it.rot = Math.round(a * 10) / 10; drag.moved = true; redraw(); syncOverlayFast(); syncProps(true) }
  function startMarquee(e, p0) { drag = { kind: 'marq', p0, add: e.shiftKey, base: new Set(E.sel) }; bindDrag(e) }
  function marqTo(e) {
    const p = toDoc(e), x0 = Math.min(p.x, drag.p0.x), y0 = Math.min(p.y, drag.p0.y), x1 = Math.max(p.x, drag.p0.x), y1 = Math.max(p.y, drag.p0.y), m = $('#ed_marq'); if (!m) return;
    m.style.display = 'block'; m.style.left = x0 * E.zoom + 'px'; m.style.top = y0 * E.zoom + 'px'; m.style.width = (x1 - x0) * E.zoom + 'px'; m.style.height = (y1 - y0) * E.zoom + 'px'; drag.moved = true;
    const ids = new Set(drag.add ? drag.base : []); for (const it of E.doc.items) { if (it.hidden || it.locked) continue; const b = aabb([it]); if (b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1) for (const g of groupOf(it)) ids.add(g) } E.sel = ids; drag.live = true;
  }
  function bindDrag(e) {
    const mv = ev => { if (!drag) return; if (drag.kind === 'move') moveTo(ev); else if (drag.kind === 'rs') resizeTo(ev); else if (drag.kind === 'rot') rotTo(ev); else if (drag.kind === 'marq') marqTo(ev) };
    const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); const d = drag; drag = null; if (!d) return; showSnap(null, null); if (d.kind === 'marq') { syncAll(); return } if (d.moved) { commit(); syncAll() } else syncAll() };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }
  /* تحريك مساحة العمل (مسافة + سحب / زر أوسط) */
  function startPan(e) { const vp = $('#ed_vp'), x0 = e.clientX, y0 = e.clientY, sl = vp.scrollLeft, st = vp.scrollTop; e.preventDefault(); const mv = ev => { vp.scrollLeft = sl - (ev.clientX - x0); vp.scrollTop = st - (ev.clientY - y0) }; const up = () => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up) }; window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up) }
  /* أدلة إرشادية: السحب من المسطرة يُنشئ دليلًا، وإعادته إليها يحذفه */
  function startGuide(e, kind) {
    e.preventDefault(); const arr = kind === 'h' ? E.doc.guides.h : E.doc.guides.v; arr.push(0); const idx = arr.length - 1; guideDrag(kind, idx, true);
  }
  function startGuideMove(e, kind, idx) { e.preventDefault(); e.stopPropagation(); guideDrag(kind, idx, false) }
  function guideDrag(kind, idx, isNew) {
    const arr = kind === 'h' ? E.doc.guides.h : E.doc.guides.v; const mv = ev => { const p = toDoc(ev); arr[idx] = r1(kind === 'h' ? p.y : p.x); syncOverlay() };
    const up = ev => { window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); const r = (kind === 'h' ? $('#ed_rt') : $('#ed_rl')).getBoundingClientRect(), over = kind === 'h' ? ev.clientY <= r.bottom : ev.clientX <= r.right, v = arr[idx]; if (over || v < 0 || v > (kind === 'h' ? E.doc.h : E.doc.w)) arr.splice(idx, 1); commit(); syncOverlay() };
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up);
  }

  /* ---------- المساطر ---------- */
  function rulers() {
    const vp = $('#ed_vp'); if (!vp) return; const dpr = window.devicePixelRatio || 1, z = E.zoom, pxmm = MM * z;
    const mk = (cv, horiz) => {
      const len = horiz ? vp.clientWidth : vp.clientHeight, W = horiz ? len : 22, H = horiz ? 22 : len; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = W + 'px'; cv.style.height = H + 'px';
      const x = cv.getContext('2d'); x.scale(dpr, dpr); x.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--cd') || '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#6b7280'; x.strokeStyle = '#9ca3af'; x.font = '10px sans-serif'; x.textBaseline = 'top';
      const off = (horiz ? PAD - vp.scrollLeft : PAD - vp.scrollTop), total = (horiz ? E.doc.w : E.doc.h) / MM, lab = pxmm >= 6 ? 10 : pxmm >= 2.5 ? 20 : 50, minor = pxmm >= 6 ? 1 : lab / 2;
      for (let mm = 0; mm <= total; mm += minor) { const p = off + mm * pxmm; if (p < -20 || p > len + 20) continue; const major = mm % lab === 0, l = major ? 14 : (mm % (lab / 2) === 0 ? 9 : 5); x.beginPath(); if (horiz) { x.moveTo(p + .5, 22); x.lineTo(p + .5, 22 - l) } else { x.moveTo(22, p + .5); x.lineTo(22 - l, p + .5) } x.stroke(); if (major) { if (horiz) x.fillText(String(mm), p + 2, 1); else { x.save(); x.translate(2, p + 2); x.rotate(Math.PI / 2); x.fillText(String(mm), 0, -12); x.restore() } } }
    };
    mk($('#ed_rt'), true); mk($('#ed_rl'), false);
    $('#ed_z').textContent = Math.round(E.zoom * 100) + '%';
  }

  /* ---------- التكبير ---------- */
  function setZoom(z, keep) {
    const vp = $('#ed_vp'); z = Math.min(4, Math.max(0.1, z)); const cx = vp.scrollLeft + vp.clientWidth / 2, cy = vp.scrollTop + vp.clientHeight / 2, rx = (cx - PAD) / E.zoom, ry = (cy - PAD) / E.zoom;
    E.zoom = z; const pad = $('#ed_pad'); pad.style.width = E.doc.w * z + PAD * 2 + 'px'; pad.style.height = E.doc.h * z + PAD * 2 + 'px';
    if (keep !== false) { vp.scrollLeft = rx * z + PAD - vp.clientWidth / 2; vp.scrollTop = ry * z + PAD - vp.clientHeight / 2 } redraw();
  }
  function fit() { const vp = $('#ed_vp'); const z = Math.min((vp.clientWidth - 24) / E.doc.w, (vp.clientHeight - 24) / E.doc.h); setZoom(Math.max(.1, z), false); const pad = $('#ed_pad'); pad.style.paddingInline = '0'; $('#ed_vp').scrollLeft = Math.max(0, (PAD * 2 + E.doc.w * E.zoom - vp.clientWidth) / 2); $('#ed_vp').scrollTop = 0 }
  function onWheel(e) { if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(E.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)) } }

  /* ---------- لوحة المفاتيح ---------- */
  const typing = t => t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  function onKey(e) {
    if (!E) return;
    if (e.code === 'Space' && !typing(e.target)) { e.preventDefault(); if (!E.panning) { E.panning = true; $('#ed_ov').classList.add('pan') } return }
    if (typing(e.target) || document.querySelector('.ov.tcov')) return;
    const k = e.key.toLowerCase(), m = e.ctrlKey || e.metaKey;
    if (m && k === 'z') { e.preventDefault(); jump(e.shiftKey ? 1 : -1) } else if (m && k === 'y') { e.preventDefault(); jump(1) }
    else if (m && k === 's') { e.preventDefault(); save() } else if (m && k === 'c') { e.preventDefault(); copy() } else if (m && k === 'x') { e.preventDefault(); copy(); del() }
    else if (m && k === 'v') { e.preventDefault(); paste() } else if (m && k === 'd') { e.preventDefault(); dup() } else if (m && k === 'a') { e.preventDefault(); setSel(E.doc.items.filter(i => !i.hidden && !i.locked).map(i => i.id), false) }
    else if (m && k === 'g') { e.preventDefault(); e.shiftKey ? ungroup() : group() }
    else if (k === 'delete' || k === 'backspace') { e.preventDefault(); del() } else if (k === 'escape') { setSel([], false) }
    else if (k.startsWith('arrow') && E.sel.size) { e.preventDefault(); const st = e.shiftKey ? 10 : 1, d = { arrowleft: [-st, 0], arrowright: [st, 0], arrowup: [0, -st], arrowdown: [0, st] }[k]; for (const i of selItems()) if (!i.locked) { i.x += d[0]; i.y += d[1] } redraw(); syncOverlayFast(); syncProps(true); clearTimeout(E.nt); E.nt = setTimeout(() => commit(), 400) }
  }
  function onKeyUp(e) { if (E && e.code === 'Space') { E.panning = false; const o = $('#ed_ov'); if (o) o.classList.remove('pan') } }

  /* ---------- العمليات ---------- */
  const place = () => { const vp = $('#ed_vp'), cx = (vp.scrollLeft + vp.clientWidth / 2 - PAD) / E.zoom, cy = (vp.scrollTop + vp.clientHeight / 2 - PAD) / E.zoom; return { x: Math.min(E.doc.w - 50, Math.max(50, cx)), y: Math.min(E.doc.h - 30, Math.max(30, cy)) } };
  function addItem(it) { E.doc.items.push(it); E.sel = new Set([it.id]); commit(); redraw(); syncAll() }
  function addText() { const p = place(), it = mkText(0, 0); it.x = Math.round(p.x - it.w / 2); it.y = Math.round(p.y - it.h / 2); addItem(it); setTimeout(() => { const t = $('#ed_te'); if (t) { t.focus(); const r = document.createRange(); r.selectNodeContents(t); getSelection().removeAllRanges(); getSelection().addRange(r) } }, 50) }
  /* ---------- النص السفلي الاختياري: عنصر نص عادي بدور footer؛ التعطيل يخفيه (hidden) فتبقى إعداداته ويُحفظ كل ذلك مع التصميم ---------- */
  const FOOT_TXT = 'Stage entraineur FAF 1 - S2';
  const footItem = () => E.doc.items.find(i => i.role === 'footer');
  function syncFooterBtn() { const c = $('#ed_ft'); if (!c || !E) return; const f = footItem(); c.checked = !!(f && !f.hidden) }
  function toggleFooter(on) {
    let it = footItem();
    if (on) {
      if (!it) {
        it = mkText(0, 0); it.role = 'footer'; it.name = 'النص السفلي'; it.runs = [{ t: 't', s: FOOT_TXT }]; it.st = { f: 'Cairo', z: 22, w: 500, i: false, u: false, c: '#000000' }; it.dir = 'ltr'; it.align = 'center';
        it.w = Math.round(E.doc.w * 0.7); it.h = 44; it.x = Math.round((E.doc.w - it.w) / 2); it.y = Math.round(E.doc.h - it.h - 26); E.doc.items.push(it);
      } else it.hidden = false;
      E.sel = new Set([it.id]);
    } else if (it) { it.hidden = true; E.sel.delete(it.id) }
    commit(); prepare().then(redraw); redraw(); syncAll();
  }
  function addShape(s) { const p = place(), it = mkShape(s, 0, 0); it.x = Math.round(p.x - it.w / 2); it.y = Math.round(p.y - it.h / 2); addItem(it) }
  async function addImage(lib) { const p = place(); E.env.lib = TD.libMap(); const it = mkImage(lib, p.x, p.y); await TD.prepare({ items: [it] }, E.env); addItem(it) }
  function del() { const ids = new Set(selItems().filter(i => !i.locked).map(i => i.id)); if (!ids.size) { if (E.sel.size) TC.toast('العناصر المحددة مقفلة'); return } E.doc.items = E.doc.items.filter(i => !ids.has(i.id)); E.sel = new Set(); commit(); redraw(); syncAll() }
  const copy = () => { E.clip = S.clip = clone(selItems()); if (E.clip.length) TC.toast(`نُسخ ${E.clip.length} عنصر`) };
  function paste() { if (!E.clip.length) return; const gm = {}; const n = clone(E.clip).map(i => { i.id = uid(); i.x += 20; i.y += 20; if (i.gid) { gm[i.gid] = gm[i.gid] || uid(); i.gid = gm[i.gid] } return i }); E.doc.items.push(...n); E.sel = new Set(n.map(i => i.id)); E.clip = S.clip = clone(n); commit(); prepare().then(redraw); syncAll() }
  function dup() { const s = selItems(); if (!s.length) return; const prev = E.clip; E.clip = clone(s); paste(); E.clip = prev }
  function group() { const s = selItems(); if (s.length < 2) { TC.toast('حدّد عنصرين على الأقل للتجميع'); return } const g = uid(); s.forEach(i => { i.gid = g }); commit(); syncAll() }
  function ungroup() { const s = selItems(); s.forEach(i => { delete i.gid }); commit(); syncAll() }
  function zOrder(how) {
    const a = E.doc.items, ids = new Set(E.sel); const picked = a.filter(i => ids.has(i.id)); if (!picked.length) return; const rest = a.filter(i => !ids.has(i.id));
    if (how === 'front') E.doc.items = [...rest, ...picked]; else if (how === 'back') E.doc.items = [...picked, ...rest];
    else { const step = how === 'fwd' ? 1 : -1, out = a.slice(); const order = step > 0 ? [...out.keys()].reverse() : [...out.keys()]; for (const i of order) if (ids.has(out[i].id)) { const j = i + step; if (j >= 0 && j < out.length && !ids.has(out[j].id)) { [out[i], out[j]] = [out[j], out[i]] } } E.doc.items = out }
    commit(); redraw(); syncAll();
  }
  function align(how, toPage) {
    const s = selItems().filter(i => !i.locked); if (!s.length) return; const box = toPage || s.length === 1 ? { x0: 0, y0: 0, x1: E.doc.w, y1: E.doc.h } : aabb(s);
    for (const it of s) { const b = aabb([it]); let dx = 0, dy = 0; if (how === 'l') dx = box.x0 - b.x0; if (how === 'c') dx = (box.x0 + box.x1) / 2 - (b.x0 + b.x1) / 2; if (how === 'r') dx = box.x1 - b.x1; if (how === 't') dy = box.y0 - b.y0; if (how === 'm') dy = (box.y0 + box.y1) / 2 - (b.y0 + b.y1) / 2; if (how === 'b') dy = box.y1 - b.y1; it.x = r1(it.x + dx); it.y = r1(it.y + dy) }
    commit(); redraw(); syncAll();
  }
  async function pickImage() {
    const lib = await TD.need.lib(true), cats = S.cats.lib; let q = '', c = '';
    const draw = m => { const l = lib.filter(x => (!c || x.cat === c) && (!q || x.name.toLowerCase().includes(q))); m.$('#pk_g').innerHTML = l.map(x => `<button type="button" class="tcgi tdpick" data-id="${x.id}"><span class="tdth chk"><img src="${x.thumb}" alt=""></span><small>${h(x.name)}</small></button>`).join('') || '<div class="em">لا توجد موارد. ارفع الشعارات والأختام من «مكتبة الموارد» أو من الأسفل.</div>' };
    const m = TC.modal({ title: 'إدراج صورة من المكتبة', wide: true, z: 75, html: `<div class="bar"><label>التصنيف<select id="pk_c"><option value="">الكل</option>${cats.map(x => `<option value="${x.id}">${h(x.name)}</option>`).join('')}</select></label><label style="flex:1">بحث<input id="pk_q"></label></div><div id="pk_g" class="tcgal tdgal tdlib"></div><details class="cat"><summary>رفع صورة جديدة إلى المكتبة وإدراجها</summary><div class="g2"><label>الملف<input type="file" id="pk_f" accept=".png,.jpg,.jpeg,.webp"></label><label>الاسم<input id="pk_n"></label><label>التصنيف<select id="pk_uc"><option value="">بدون</option>${cats.map(x => `<option value="${x.id}">${h(x.name)}</option>`).join('')}</select></label></div><button class="btn pr" type="button" id="pk_up">رفع وإدراج</button></details>`, buttons: [{ t: 'إغلاق' }] });
    draw(m); $('#pk_c', m.el).onchange = e => { c = e.target.value; draw(m) }; $('#pk_q', m.el).oninput = e => { q = e.target.value.toLowerCase(); draw(m) };
    m.$('#pk_g').onclick = async e => { const b = e.target.closest('.tdpick'); if (!b) return; m.close(); await addImage(lib.find(x => x.id === b.dataset.id)) };
    $('#pk_up', m.el).onclick = async () => {
      const f = $('#pk_f', m.el).files[0]; if (!f) { TC.toast('اختر ملفًا'); return } if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 10485760) { TC.toast('الصيغة المسموحة PNG/JPG/WEBP حتى 10MB'); return }
      try { const bm = await createImageBitmap(f), thumb = await TD.thumbOf(bm, 240, 'image/png'); const r = await TC.api('POST', '/d/library', { name: $('#pk_n', m.el).value.trim() || f.name.replace(/\.[^.]+$/, ''), cat: $('#pk_uc', m.el).value, data: TC.b64(new Uint8Array(await f.arrayBuffer())), w: bm.width, h: bm.height, thumb, source: { type: 'img', file: f.name } }); bm.close(); S.lib = null; await TD.need.lib(true); m.close(); await addImage(r.item) } catch (x) { err(x) }
    };
  }

  /* ---------- الطبقات ---------- */
  function syncLayers() {
    const box = $('#ed_layers'); if (!box) return; $('#ed_cnt').textContent = E.doc.items.length;
    const rows = [...E.doc.items].reverse().map(it => `<div class="tdly ${E.sel.has(it.id) ? 'on' : ''} ${it.hidden ? 'hid' : ''}" draggable="true" data-id="${it.id}"><button class="ic" data-ed="vis" data-id="${it.id}" title="إظهار/إخفاء">${it.hidden ? '🚫' : '👁'}</button><button class="ic" data-ed="lock" data-id="${it.id}" title="قفل/فتح">${it.locked ? '🔒' : '🔓'}</button><span class="ty">${typeIcon(it)}</span><span class="nm" data-ed="lsel" data-id="${it.id}">${h(layerName(it))}</span>${it.gid ? '<span class="tcb">مجموعة</span>' : ''}</div>`).join('');
    box.innerHTML = rows + `<div class="tdly bgrow"><span class="ic">🔒</span><span class="ty">▣</span><span class="nm">الخلفية — ${h(E.bgMeta.name)}</span></div>`;
  }
  let dragId = null;
  document.addEventListener('dragstart', e => { const r = e.target.closest && e.target.closest('.tdly[data-id]'); if (r && E) { dragId = r.dataset.id; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', dragId) } catch (x) { } } });
  document.addEventListener('dragover', e => { const r = e.target.closest && e.target.closest('.tdly[data-id]'); if (r && E && dragId) { e.preventDefault(); const b = r.getBoundingClientRect(); r.classList.toggle('dtop', e.clientY < b.top + b.height / 2); r.classList.toggle('dbot', e.clientY >= b.top + b.height / 2) } });
  document.addEventListener('dragleave', e => { const r = e.target.closest && e.target.closest('.tdly'); if (r) r.classList.remove('dtop', 'dbot') });
  document.addEventListener('drop', e => {
    const r = e.target.closest && e.target.closest('.tdly[data-id]'); if (!r || !E || !dragId) return; e.preventDefault(); const b = r.getBoundingClientRect(), above = e.clientY < b.top + b.height / 2; const a = E.doc.items, mv = a.find(i => i.id === dragId); dragId = null;
    if (!mv || mv.id === r.dataset.id) { syncLayers(); return } const rest = a.filter(i => i !== mv), ti = rest.findIndex(i => i.id === r.dataset.id); rest.splice(above ? ti + 1 : ti, 0, mv); E.doc.items = rest; commit(); redraw(); syncAll();
  });
  document.addEventListener('dragend', () => { dragId = null; $$('.tdly').forEach(r => r.classList.remove('dtop', 'dbot')) });

  /* ---------- النقرات العامة ---------- */
  function onClick(e) {
    const b = e.target.closest('[data-ed]'); if (!b) return; const a = b.dataset.ed, id = b.dataset.id;
    switch (a) {
      case 'close': closeEditor(); break; case 'undo': jump(-1); break; case 'redo': jump(1); break;
      case 'zin': setZoom(E.zoom * 1.2); break; case 'zout': setZoom(E.zoom / 1.2); break; case 'fit': fit(); break; case 'z100': setZoom(1); break;
      case 'clean': E.clean = !E.clean; syncOverlay(); break;
      case 'save': save(); break; case 'saveas': saveAs(); break; case 'produce': produce(); break;
      case 'pl': $('#ed_left').classList.toggle('open'); $('#ed_right').classList.remove('open'); break; case 'pp': $('#ed_right').classList.toggle('open'); $('#ed_left').classList.remove('open'); break;
      case 'addtext': addText(); break; case 'addimg': pickImage(); break;
      case 'group': group(); break; case 'ungroup': ungroup(); break; case 'dup': dup(); break; case 'del': del(); break;
      case 'pprev': case 'pnext': { const l = E.personList; if (!l.length) break; let i = l.findIndex(p => p.id === E.person); i = (i + (a === 'pnext' ? 1 : -1) + l.length) % l.length; $('#ed_person').value = l[i].id; $('#ed_person').onchange({ target: $('#ed_person') }); break }
      case 'vis': { const it = byId(id); it.hidden = !it.hidden; if (it.hidden) E.sel.delete(id); commit(); redraw(); syncAll(); break }
      case 'lock': { const it = byId(id); it.locked = !it.locked; commit(); syncAll(); break }
      case 'lsel': { const it = byId(id); setSel(e.altKey ? [id] : groupOf(it), e.shiftKey || e.ctrlKey || e.metaKey); break }
      case 'warns': showWarnings(); break;
      case 'z-front': case 'z-fwd': case 'z-bwd': case 'z-back': zOrder({ 'z-front': 'front', 'z-fwd': 'fwd', 'z-bwd': 'bwd', 'z-back': 'back' }[a]); break;
      case 'al-l': case 'al-c': case 'al-r': case 'al-t': case 'al-m': case 'al-b': align(a.slice(3), b.dataset.page === '1'); break;
      case 'clr-guides': E.doc.guides = { v: [], h: [] }; commit(); syncOverlay(); break;
      case 'repl-img': replaceImg(); break;
    }
  }
  function showWarnings() {
    const w = E.warnings; TC.modal({ title: 'تنبيهات المعاينة الحالية', html: w.length ? `<ul class="tcnote">${w.map(x => `<li><b>${h(x.name || layerName(byId(x.id) || {}))}</b>: ${h(TD.warnText(x))}</li>`).join('')}</ul><p class="tcnote">هذه التنبيهات خاصة بالشخص المعروض الآن. فحص كل الأشخاص يتم من «إنتاج الشهادات».</p>` : '<p>لا توجد تنبيهات للشخص المعروض.</p>' })
  }
  async function replaceImg() { const it = selItems()[0]; if (!it || it.type !== 'image') return; const lib = await TD.need.lib(); const m = TC.modal({ title: 'استبدال الصورة', z: 75, html: `<div class="tcgal tdgal tdlib">${lib.map(x => `<button type="button" class="tcgi tdpick" data-id="${x.id}"><span class="tdth chk"><img src="${x.thumb}" alt=""></span><small>${h(x.name)}</small></button>`).join('')}</div>`, buttons: [{ t: 'إغلاق' }] }); m.body.onclick = async ev => { const b = ev.target.closest('.tdpick'); if (!b) return; it.lib = b.dataset.id; E.env.lib = TD.libMap(); m.close(); await prepare(); commit(); redraw(); syncAll() } }

  /* ---------- لوحة الخصائص ---------- */
  const num = (key, v, o = {}) => `<label class="tdn">${o.l}<input type="number" step="${o.step || 1}" ${o.min !== undefined ? `min="${o.min}"` : ''} ${o.max !== undefined ? `max="${o.max}"` : ''} data-k="${key}" value="${v}"></label>`;
  const colorIn = (key, v, l) => `<label class="tdn">${l}<input type="color" data-k="${key}" value="${v || '#000000'}"></label>`;
  const chk = (key, v, l) => `<label class="ck"><input type="checkbox" data-k="${key}" ${v ? 'checked' : ''}> ${l}</label>`;
  const opt = (arr, v) => arr.map(o => `<option value="${o[0]}" ${String(o[0]) === String(v) ? 'selected' : ''}>${h(o[1])}</option>`).join('');
  function syncProps(light) {
    const box = $('#ed_props'); if (!box) return; const s = selItems();
    if (light && s.length === 1) { const it = s[0]; for (const k of ['x', 'y', 'w', 'h', 'rot']) { const i = box.querySelector(`[data-k="${k}"]`); if (i && document.activeElement !== i) i.value = r1(it[k]) } return }
    if (!s.length) { box.innerHTML = `<h4>الصفحة</h4><p class="tcnote">الأبعاد: ${E.doc.w}×${E.doc.h}px (${Math.round(E.doc.w / MM)}×${Math.round(E.doc.h / MM)}mm)<br>الخلفية: <b>${h(E.bgMeta.name)}</b> — ثابتة ولا تُعدَّل.<br>الأدلة: ${E.doc.guides.h.length + E.doc.guides.v.length} (اسحب من المسطرة لإنشاء دليل)</p><button class="btn" data-ed="clr-guides">مسح كل الأدلة</button><h4>اختصارات</h4><p class="tcnote">مسافة+سحب: تحريك المساحة · Ctrl+عجلة: تكبير · Shift: نسب ثابتة · Alt: بلا محاذاة · أسهم: تحريك · Ctrl+Z/Y · Ctrl+C/V/D · Ctrl+G تجميع</p>`; return }
    const it = s[0], single = s.length === 1;
    let html = `<h4>${single ? h(layerName(it)) : s.length + ' عناصر محددة'}</h4>`;
    html += `<div class="tdbtns"><button class="btn" data-ed="al-l" title="يسار">⇤</button><button class="btn" data-ed="al-c" title="وسط أفقي">↔</button><button class="btn" data-ed="al-r" title="يمين">⇥</button><button class="btn" data-ed="al-t" title="أعلى">⤒</button><button class="btn" data-ed="al-m" title="وسط عمودي">↕</button><button class="btn" data-ed="al-b" title="أسفل">⤓</button></div>${s.length > 1 ? '<div class="tdbtns"><small>محاذاة إلى الصفحة:</small><button class="btn" data-ed="al-c" data-page="1">↔ الصفحة</button><button class="btn" data-ed="al-m" data-page="1">↕ الصفحة</button></div>' : ''}`;
    html += `<div class="tdbtns"><button class="btn" data-ed="z-front" title="إلى الأمام">⬆⬆</button><button class="btn" data-ed="z-fwd" title="للأمام">⬆</button><button class="btn" data-ed="z-bwd" title="للخلف">⬇</button><button class="btn" data-ed="z-back" title="إلى الخلف">⬇⬇</button><button class="btn" data-ed="dup">تكرار</button><button class="btn dg" data-ed="del">حذف</button></div>`;
    if (single) {
      html += `<div class="tdg4">${num('x', r1(it.x), { l: 'X' })}${num('y', r1(it.y), { l: 'Y' })}${num('w', r1(it.w), { l: 'العرض', min: 1 })}${num('h', r1(it.h), { l: 'الارتفاع', min: 1 })}${num('rot', r1(it.rot), { l: 'التدوير °', min: -360, max: 360 })}${num('op', Math.round(it.op * 100), { l: 'الشفافية %', min: 0, max: 100 })}</div>${chk('locked', it.locked, 'قفل العنصر')} ${chk('hidden', it.hidden, 'إخفاء')}<label class="tdn">اسم الطبقة<input data-k="name" value="${h(it.name)}" placeholder="${h(layerName({ ...it, name: '' }))}"></label>`;
      if (it.type === 'text') html += textProps(it); else if (it.type === 'shape') html += shapeProps(it); else html += imageProps(it);
    } else html += `<label class="tdn">الشفافية %<input type="number" min="0" max="100" data-k="op" value="${Math.round(s[0].op * 100)}"></label>${chk('locked', s.every(i => i.locked), 'قفل الكل')}`;
    box.innerHTML = html; if (single && it.type === 'text') initEditor(it);
  }
  const fontOpts = cur => {
    const gs = TD.fonts.groups(), all = new Set(gs.flatMap(g => g.items)); let html = '';
    if (cur && !all.has(cur)) html += `<option value="${h(cur)}" selected>⚠ ${h(cur)} (غير موجود في المكتبة)</option>`;
    for (const g of gs) html += `<optgroup label="${h(g.label)}">${g.items.map(n => `<option value="${h(n)}" ${n === cur ? 'selected' : ''}>${h(TD.fonts.label(n))}</option>`).join('')}</optgroup>`;
    return html;
  };
  function textProps(it) {
    const st = { ...TD.BASE, ...it.st }, vars = S.vars;
    return `${it.role === 'footer' ? '<p class="tcnote">🔻 النص السفلي الاختياري: عطّله من خانة «نص سفلي» أعلى المحرر. يمكنك تعديل نصه وخطه ولونه وموضعه وسحبه بحرية، وإدراج متغيرات الدفعة فيه.</p>' : ''}<h4>النص</h4><div id="ed_tb" class="tdtb"><select id="ed_ff" title="الخط">${fontOpts(st.f)}</select><input id="ed_fs" type="number" min="4" max="600" value="${st.z}" title="حجم الخط"><select id="ed_fw" title="الوزن">${opt(TD.WEIGHTS, st.w)}</select><input id="ed_fc" type="color" value="${st.c}" title="لون الخط">
      <button class="btn" data-t="b" title="عريض"><b>B</b></button><button class="btn" data-t="i" title="مائل"><i>I</i></button><button class="btn" data-t="u" title="تسطير"><u>U</u></button><input id="ed_bg" type="color" value="${st.bg || '#ffff00'}" title="تظليل النص"><button class="btn" data-t="bg" title="تطبيق/إزالة التظليل">🖍</button>
      <label title="تباعد الحروف">↔<input id="ed_ls" type="number" step="0.5" value="${st.ls || 0}" style="width:54px"></label></div>
      <select id="ed_var"><option value="">＋ إدراج متغير…</option>${vars.map(v => `<option value="${h(v.key)}">${h(v.label)} — {{${h(v.key)}}}</option>`).join('')}</select>
      <div id="ed_te" class="tdte" contenteditable="true" dir="${it.dir}" spellcheck="false" enterkeyhint="enter" inputmode="text" autocapitalize="off" autocorrect="off" role="textbox" aria-multiline="true" style="text-align:${it.align === 'justify' ? 'justify' : it.align}"></div>
      <p class="tcnote">حدّد جزءًا من النص لتغيير تنسيقه وحده؛ دون تحديد يُطبَّق التنسيق على النص كله. المتغير يحتفظ بتنسيقه عند استبداله بالبيانات.</p>
      <div class="tdbtns"><button class="btn ${it.align === 'right' ? 'pr' : ''}" data-p="align" data-v="right">يمين</button><button class="btn ${it.align === 'center' ? 'pr' : ''}" data-p="align" data-v="center">وسط</button><button class="btn ${it.align === 'left' ? 'pr' : ''}" data-p="align" data-v="left">يسار</button><button class="btn ${it.align === 'justify' ? 'pr' : ''}" data-p="align" data-v="justify">ضبط</button></div>
      <div class="tdbtns"><button class="btn ${it.valign === 'top' ? 'pr' : ''}" data-p="valign" data-v="top">أعلى</button><button class="btn ${it.valign === 'middle' ? 'pr' : ''}" data-p="valign" data-v="middle">وسط</button><button class="btn ${it.valign === 'bottom' ? 'pr' : ''}" data-p="valign" data-v="bottom">أسفل</button><button class="btn ${it.dir === 'rtl' ? 'pr' : ''}" data-p="dir" data-v="rtl">RTL</button><button class="btn ${it.dir === 'ltr' ? 'pr' : ''}" data-p="dir" data-v="ltr">LTR</button></div>
      <div class="tdg4">${num('lh', it.lh, { l: 'ارتفاع السطر', step: .05, min: .6, max: 4 })}${num('ws', it.ws, { l: 'تباعد الكلمات', step: .5 })}${num('pad', it.pad, { l: 'هامش داخلي', min: 0 })}${num('parSp', it.parSp, { l: 'بين الفقرات', min: 0 })}</div>
      ${chk('wrap', it.wrap, 'التفاف النص')} ${chk('hideEmpty', it.hideEmpty, 'إخفاء المربع كله إن كان أحد متغيراته فارغًا (مثل رقم التجمع غير المُدخل)')} <label class="tdn">عند تجاوز المساحة<select data-k="fit">${opt([['shrink', 'تصغير الخط تلقائيًا ثم تنبيه'], ['none', 'تنبيه فقط']], it.fit)}</select></label>
      <div class="tdg4">${colorIn('bgc', it.bgc || '#ffffff', 'خلفية المربع')}${num('bga', Math.round(it.bga * 100), { l: 'شفافية الخلفية %', min: 0, max: 100 })}</div>${chk('hasbg', !!it.bgc, 'تفعيل خلفية المربع')}`;
  }
  function shapeProps(it) {
    return `<h4>الشكل</h4><label class="tdn">النوع<select data-k="shape">${opt(Object.entries(SHAPE_LBL), it.shape)}</select></label>${chk('fillOn', it.fillOn, 'تعبئة (إلغاؤها = شفاف)')}<div class="tdg4">${colorIn('fill', it.fill, 'لون التعبئة')}${num('fa', Math.round(it.fa * 100), { l: 'شفافية التعبئة %', min: 0, max: 100 })}${colorIn('stroke', it.stroke, 'لون الحدود')}${num('sw', it.sw, { l: 'سمك الحدود', min: 0, max: 100, step: .5 })}${num('sa', Math.round(it.sa * 100), { l: 'شفافية الحدود %', min: 0, max: 100 })}${num('radius', it.radius, { l: 'استدارة الحواف', min: 0, max: 2000 })}</div>${chk('dash', it.dash, 'حدود متقطعة')}`;
  }
  function imageProps(it) {
    const l = E.env.lib.get(it.lib) || {}, c = it.crop;
    return `<h4>الصورة</h4><p class="tcnote">${h(l.name || '')} <button class="btn" data-ed="repl-img">استبدال</button></p>${chk('lockAr', it.lockAr, 'المحافظة على تناسب الأبعاد')} ${chk('flipH', it.flipH, 'قلب أفقي')}<h4>القص %</h4><div class="tdg4">${num('c.l', Math.round(c.l * 100), { l: 'يمين/يسار (بداية)', min: 0, max: 90 })}${num('c.r', Math.round(c.r * 100), { l: 'نهاية', min: 0, max: 90 })}${num('c.t', Math.round(c.t * 100), { l: 'أعلى', min: 0, max: 90 })}${num('c.b', Math.round(c.b * 100), { l: 'أسفل', min: 0, max: 90 })}</div>`;
  }
  function onChange(e) {
    const el = e.target, k = el.dataset && el.dataset.k; if (!k) return; const s = selItems(); if (!s.length) return;
    const val = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? 0 : +el.value) : el.value;
    for (const it of s) {
      if (['x', 'y', 'w', 'h', 'rot'].includes(k)) { if (s.length === 1) it[k] = k === 'w' || k === 'h' ? Math.max(1, val) : val }
      else if (['op', 'fa', 'sa', 'bga'].includes(k)) it[k] = Math.min(1, Math.max(0, val / 100));
      else if (k === 'locked' || k === 'hidden') it[k] = val;
      else if (k === 'hasbg') it.bgc = val ? (it.bgc || '#ffffff') : '';
      else if (k === 'bgc') it.bgc = val;
      else if (k.startsWith('c.')) it.crop[k.slice(2)] = Math.min(.9, Math.max(0, val / 100));
      else it[k] = val;
    }
    if (k === 'shape' && s[0].shape && (s[0].shape === 'line' || s[0].shape === 'arrow') && s[0].h > 40) s[0].h = 20;
    commit(); redraw(); syncAll();
  }

  /* ---------- محرر النص الغني ---------- */
  const cssOf = st => { const o = []; if (st.f) o.push(`font-family:${TD.fontCss(st.f).replace(/"/g, "'")}`); if (st.z) o.push(`font-size:${st.z * ER}px`); if (st.w) o.push(`font-weight:${st.w}`); if (st.i !== undefined) o.push(`font-style:${st.i ? 'italic' : 'normal'}`); if (st.u !== undefined) o.push(`text-decoration:${st.u ? 'underline' : 'none'}`); if (st.c) o.push(`color:${st.c}`); if (st.bg) o.push(`background:${st.bg}`); if (st.ls) o.push(`letter-spacing:${st.ls * ER}px`); return o.join(';') };
  const runStyle = r => { const o = {}; for (const k of ['f', 'z', 'w', 'i', 'u', 'c', 'bg', 'ba', 'ls']) if (r[k] !== undefined) o[k] = r[k]; return o };
  function initEditor(it) {
    const te = $('#ed_te'), base = { ...TD.BASE, ...it.st };
    te.style.cssText += ';' + cssOf(base).replace(/text-decoration:[^;]*;?/, '');
    te.innerHTML = (it.runs || []).map(r => { if (r.t === 'n') return '\n'; const st = cssOf(runStyle(r)); if (r.t === 'v') return `<span class="tdchip" data-k="${h(r.k)}" contenteditable="false" style="${st}">{{${h(r.k)}}}</span>`; return `<span style="${st}">${h(r.s).replace(/\n/g, '\n')}</span>` }).join('') + '​';
    te.addEventListener('input', () => commitText(it)); te.addEventListener('blur', saveRange); te.addEventListener('keyup', saveRange); te.addEventListener('mouseup', saveRange);
    /* Enter = سطر جديد داخل المربع نفسه: لا يرسل نموذجًا ولا ينقل التركيز ولا يحفظ. beforeinput يغطي لوحات Android؛ keydown احتياط للمتصفحات القديمة */
    const newLine = () => {
      const sel = getSelection(); if (!sel.rangeCount || !te.contains(sel.anchorNode)) return; const r = sel.getRangeAt(0); r.deleteContents();
      const n = document.createTextNode('\n'); r.insertNode(n); const nx = n.nextSibling;
      if (!nx || (nx.nodeType === 3 && !nx.data.replace(/\u200b/g, ''))) n.parentNode.insertBefore(document.createTextNode('\u200b'), nx);
      r.setStartAfter(n); r.collapse(true); sel.removeAllRanges(); sel.addRange(r); commitText(it);
    };
    const hasBI = 'onbeforeinput' in te;
    te.addEventListener('beforeinput', ev => { if (ev.inputType === 'insertParagraph' || ev.inputType === 'insertLineBreak') { ev.preventDefault(); newLine() } });
    te.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !hasBI) { ev.preventDefault(); newLine() } if (ev.key === 'Enter') ev.stopPropagation() });
    te.addEventListener('paste', ev => { ev.preventDefault(); const t = (ev.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t) });
    const tb = $('#ed_tb');
    const stop = ev => { if (ev.target.tagName === 'BUTTON') ev.preventDefault() }; tb.addEventListener('mousedown', stop);
    $('#ed_ff').onchange = ev => applySt({ f: ev.target.value }); $('#ed_fs').onchange = ev => applySt({ z: Math.max(4, Math.min(600, +ev.target.value || 30)) }); $('#ed_fw').onchange = ev => applySt({ w: +ev.target.value }); $('#ed_fc').onchange = ev => applySt({ c: ev.target.value }); $('#ed_ls').onchange = ev => applySt({ ls: +ev.target.value || 0 });
    tb.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { const t = b.dataset.t, cur = currentStyle(it); if (t === 'b') applySt({ w: cur.w >= 600 ? 400 : 700 }); else if (t === 'i') applySt({ i: !cur.i }); else if (t === 'u') applySt({ u: !cur.u }); else if (t === 'bg') applySt(cur.bg ? { bg: '' } : { bg: $('#ed_bg').value }) });
    $('#ed_bg').onchange = ev => applySt({ bg: ev.target.value });
    $('#ed_var').onchange = ev => { const k = ev.target.value; if (k) insertVar(it, k); ev.target.value = '' };
    $$('[data-p]', $('#ed_props')).forEach(b => b.onclick = () => { it[b.dataset.p] = b.dataset.v; commit(); redraw(); syncProps() });
  }
  function saveRange() { const sel = getSelection(); const te = $('#ed_te'); if (te && sel.rangeCount && te.contains(sel.anchorNode)) E.rng = sel.getRangeAt(0).cloneRange() }
  function currentStyle(it) {
    const base = { ...TD.BASE, ...it.st }, r = E.rng; if (!r || r.collapsed) return base; let n = r.startContainer; if (n.nodeType === 3) n = n.parentElement; const cs = getComputedStyle(n);
    return { ...base, w: parseInt(cs.fontWeight) || base.w, i: cs.fontStyle === 'italic', u: (cs.textDecorationLine || '').includes('underline'), bg: n.closest('[style*="background"]') && n.closest('[style*="background"]') !== $('#ed_te') ? rgbHex(cs.backgroundColor) : '' };
  }
  const rgbHex = c => { const m = String(c).match(/\d+(\.\d+)?/g); if (!m || m.length < 3 || (m[3] !== undefined && +m[3] === 0)) return ''; return '#' + m.slice(0, 3).map(x => (+x | 0).toString(16).padStart(2, '0')).join('') };
  /* تطبيق تنسيق: على الجزء المحدد إن وُجد وإلا على النص كله (الأساس) */
  function applySt(patch) {
    const it = selItems()[0]; if (!it) return; const te = $('#ed_te'), r = E.rng; if (patch.f) TD.fonts.link(patch.f);
    if (r && !r.collapsed && te.contains(r.commonAncestorContainer)) {
      const sp = document.createElement('span'); sp.style.cssText = cssOf(patch).replace(/;?$/, ''); const frag = r.extractContents(); sp.appendChild(frag); r.insertNode(sp);
      const rr = document.createRange(); rr.selectNodeContents(sp); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(rr); E.rng = rr.cloneRange();
      for (const p of Object.keys(patch)) sp.querySelectorAll('*').forEach(c => { if (p === 'f') c.style.fontFamily = ''; if (p === 'z') c.style.fontSize = ''; if (p === 'w') c.style.fontWeight = ''; if (p === 'c') c.style.color = ''; if (p === 'i') c.style.fontStyle = ''; if (p === 'u') c.style.textDecoration = ''; if (p === 'bg') c.style.background = ''; if (p === 'ls') c.style.letterSpacing = '' });
      commitText(it);
    } else {
      it.st = { ...it.st, ...patch }; if (patch.bg === '') delete it.st.bg;
      for (const r2 of it.runs) for (const k of Object.keys(patch)) delete r2[k];
      if (patch.f) TD.fonts.link(patch.f);
      commit(); redraw(); syncProps(); if (patch.f || patch.w) prepare().then(redraw);
    }
  }
  function insertVar(it, key) {
    const te = $('#ed_te'), chip = document.createElement('span'); chip.className = 'tdchip'; chip.dataset.k = key; chip.contentEditable = 'false'; chip.textContent = `{{${key}}}`;
    let r = E.rng && te.contains(E.rng.commonAncestorContainer) ? E.rng : null; if (!r) { r = document.createRange(); r.selectNodeContents(te); r.collapse(false) } r.deleteContents(); r.insertNode(chip); r.setStartAfter(chip); r.collapse(true); E.rng = r; commitText(it);
  }
  /* DOM → runs (مع تراكم التنسيق من العناصر الأب، ومقارنته بالأساس) */
  function parseEditor(it) {
    const te = $('#ed_te'), base = { ...TD.BASE, ...it.st }, out = [];
    const px = s => parseFloat(s) / ER, fam = s => s.split(',')[0].replace(/["']/g, '').trim();
    function walk(n, st) {
      if (n.nodeType === 3) { const t = n.data.replace(/​/g, ''); if (!t) return; t.split('\n').forEach((part, i) => { if (i) out.push({ t: 'n' }); if (part) out.push({ t: 't', s: part, ...st }) }); return }
      if (n.nodeType !== 1) return; const tag = n.tagName; const s2 = { ...st }, cs = n.style;
      if (tag === 'BR') { out.push({ t: 'n' }); return }
      if ((tag === 'DIV' || tag === 'P') && out.length && out[out.length - 1].t !== 'n') out.push({ t: 'n' });
      if (n.classList && n.classList.contains('tdchip')) { out.push({ t: 'v', k: n.dataset.k, ...st, ...styleOf(cs) }); return }
      Object.assign(s2, styleOf(cs)); if (tag === 'B' || tag === 'STRONG') s2.w = 700; if (tag === 'I' || tag === 'EM') s2.i = true; if (tag === 'U') s2.u = true;
      n.childNodes.forEach(c => walk(c, s2));
    }
    function styleOf(cs) { const o = {}; if (cs.fontFamily) o.f = fam(cs.fontFamily); if (cs.fontSize) o.z = Math.round(px(cs.fontSize) * 10) / 10; if (cs.fontWeight) o.w = cs.fontWeight === 'bold' ? 700 : (parseInt(cs.fontWeight) || 400); if (cs.fontStyle) o.i = cs.fontStyle === 'italic'; if (cs.textDecoration || cs.textDecorationLine) o.u = /underline/.test(cs.textDecoration || cs.textDecorationLine); if (cs.color) o.c = rgbHex(cs.color) || undefined; if (cs.backgroundColor || cs.background) o.bg = rgbHex(cs.backgroundColor || cs.background) || undefined; if (cs.letterSpacing) o.ls = Math.round(parseFloat(cs.letterSpacing) / ER * 10) / 10; for (const k of Object.keys(o)) if (o[k] === undefined || Number.isNaN(o[k])) delete o[k]; return o }
    te.childNodes.forEach(c => walk(c, {}));
    // إزالة ما يطابق الأساس، ودمج المقاطع المتجاورة المتماثلة، وتحويل {{مفتاح}} المكتوب يدويًا إلى متغير
    const known = new Set(S.vars.map(v => v.key)); const res = [];
    const strip = r => { const o = { ...r }; for (const k of ['f', 'z', 'w', 'i', 'u', 'c', 'bg', 'ls']) if (o[k] !== undefined && (o[k] === base[k] || (k === 'bg' && !o[k]) || (k === 'u' && o[k] === false && !base.u))) delete o[k]; return o };
    for (const r of out) {
      const o = strip(r);
      if (o.t === 't') { let last = 0; for (const m of o.s.matchAll(/\{\{([^{}\n]+)\}\}/g)) { if (!known.has(m[1])) continue; if (m.index > last) res.push({ ...o, s: o.s.slice(last, m.index) }); const { s, ...st } = o; res.push({ ...st, t: 'v', k: m[1] }); last = m.index + m[0].length } if (last < o.s.length) res.push({ ...o, s: o.s.slice(last) }) } else res.push(o);
    }
    const merged = []; for (const r of res) { const l = merged[merged.length - 1]; if (l && l.t === 't' && r.t === 't' && JSON.stringify({ ...l, s: 0 }) === JSON.stringify({ ...r, s: 0 })) l.s += r.s; else merged.push(r) }
    while (merged.length && merged[merged.length - 1].t === 'n') merged.pop(); return merged;
  }
  function commitText(it) {
    it.runs = parseEditor(it); redraw(); syncLayers(); dirty(); clearTimeout(E.tt); E.tt = setTimeout(() => commit(), 700); prepareSoon();
  }
  let ps = 0; const prepareSoon = () => { clearTimeout(ps); ps = setTimeout(async () => { if (E) { await prepare(); redraw() } }, 150) };

  /* ---------- الحفظ ---------- */
  async function thumb() { const { canvas } = await TD.renderCanvas(E.doc, E.env, 480); return canvas.toDataURL('image/jpeg', .8) }
  async function save(asNew, name) {
    if (!E.design.name.trim()) { TC.toast('اكتب اسم القالب'); return } await prepare();
    const body = { name: name || E.design.name, cat: E.design.cat, kind: E.design.kind, doc: { items: E.doc.items, guides: E.doc.guides }, thumb: await thumb() };
    try {
      let r; if (E.design.id && !asNew) { body.rev = E.design.rev; r = await TC.api('PUT', '/d/designs/' + E.design.id, body) } else r = await TC.api('POST', '/d/designs', { ...body, bg: E.design.bg });
      E.design.id = r.item.id; E.design.rev = r.item.rev; E.design.name = r.item.name; $('#ed_name').value = r.item.name; E.dirty = false; $('#ed_dirty').style.display = 'none'; S.designs = null; TC.toast('تم حفظ القالب'); return true;
    } catch (e) { if (e.data && e.data.code === 'STALE') TC.modal({ title: 'تعارض في الحفظ', html: `<p>${h(e.message)}</p>` }); else err(e); return false }
  }
  function saveAs() { TC.modal({ title: 'حفظ نسخة باسم جديد', html: `<label>اسم القالب الجديد<input id="sa_n" value="${h(E.design.name)} (نسخة)"></label>`, buttons: [{ t: 'حفظ', cls: 'pr', fn: async () => { const n = $('#sa_n').value.trim(); if (!n) return false; E.design.id = ''; const ok = await save(true, n); if (!ok) return false } }, { t: 'إلغاء' }] }) }
  async function produce() { if (E.dirty || !E.design.id) { const ok = await save(); if (!ok) return } const id = E.design.id; await closeEditor(true); TD.setSub('tpls') }
  TD.closeEditor = closeEditor;
  act['dz-open'] = b => TD.openEditor({ designId: b.dataset.id });
})();
