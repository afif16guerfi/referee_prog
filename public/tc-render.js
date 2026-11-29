/* ============================================================================
 اللجنة الفنية — محرك رسم الشهادات (canvas)
 المعاينة والـ PDF والطباعة تخرج كلها من الدالة نفسها، فما تراه هو ما يُطبع (WYSIWYG).
 - شهادات المشاركة: 9 قوالب (تصميم + تخطيط + خطوط مختلفة) في فضاء 1123×794 (A4 أفقي).
 - شهادة الاتحادية: الصورة الأصلية كما هي (/tc-assets/federal-faf2.png) + حقول ديناميكية فوقها فقط.
============================================================================ */
(function () {
  'use strict';
  const TC = window.TC, R = TC.render = {}, W = 1123, H = 794;
  R.W = W; R.H = H;

  /* ---------- تحميل الصور والخطوط ---------- */
  const cache = new Map();
  R.img = src => { if (!src) return Promise.resolve(null); if (!cache.has(src)) cache.set(src, new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src })); return cache.get(src) };
  R.injectFonts = () => {
    if (document.getElementById('tcfonts')) return;
    const l = document.createElement('link'); l.id = 'tcfonts'; l.rel = 'stylesheet';
    l.href = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&family=Amiri:wght@400;700&family=Tajawal:wght@400;700;800&family=Lalezar&family=Reem+Kufi:wght@400;700&family=Aref+Ruqaa:wght@400;700&family=Carlito:ital,wght@0,400;0,700;1,700&display=swap';
    document.head.appendChild(l);
  };
  let fontsOk = null;
  R.fonts = () => fontsOk || (fontsOk = (async () => {
    R.injectFonts();
    try { await Promise.race([Promise.all(['700 30px Cairo', '900 30px Cairo', '700 30px Amiri', '400 30px Lalezar', '700 30px "Reem Kufi"', '700 30px Tajawal', '700 30px "Aref Ruqaa"', 'italic 700 30px Carlito'].map(f => document.fonts.load(f, 'أبجد ABC 123'))), TC.sleep(3500)]) } catch (e) { }
  })());

  /* ---------- أدوات الرسم ---------- */
  const poly = (c, pts, fill) => { c.beginPath(); pts.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fillStyle = fill; c.fill() };
  const lg = (c, x0, y0, x1, y1, st) => { const g = c.createLinearGradient(x0, y0, x1, y1); st.forEach(([o, col]) => g.addColorStop(o, col)); return g };
  const rect = (c, x, y, w, h, fill) => { c.fillStyle = fill; c.fillRect(x, y, w, h) };
  const frame = (c, i, lw, col, r = 0) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); if (r) c.roundRect(i, i, W - 2 * i, H - 2 * i, r); else c.rect(i, i, W - 2 * i, H - 2 * i); c.stroke() };
  const mirror = pts => pts.map(([x, y]) => [W - x, y]);
  const both = (c, pts, fill) => { poly(c, pts, fill); poly(c, mirror(pts), typeof fill === 'function' ? fill() : fill) };
  const diamond = (c, x, y, r, fill) => poly(c, [[x, y - r], [x + r, y], [x, y + r], [x - r, y]], fill);
  const hline = (c, x0, x1, y, lw, col) => { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke() };
  const circle = (c, x, y, r, fill, stroke, lw) => { c.beginPath(); c.arc(x, y, r, 0, 7); if (fill) { c.fillStyle = fill; c.fill() } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 1; c.stroke() } };

  /* سطر نصي من مقاطع ملوّنة (RTL افتراضيًا). runs: {t,size,w,f,c,ltr,italic}
     يصغّر الخط تلقائيًا إن زاد العرض عن maxW ويبلّغ عبر o.warn */
  const fontOf = (r, k) => `${r.italic ? 'italic ' : ''}${r.w || 700} ${(r.size * k).toFixed(1)}px ${r.f || 'Cairo'}, Tahoma, "DejaVu Sans", sans-serif`;
  function line(c, runs, x, y, o = {}) {
    runs = runs.filter(r => r && r.t !== '' && r.t != null);
    if (!runs.length) return;
    const ltrFlow = !!o.flowLtr, meas = k => {
      const ws = runs.map(r => { c.font = fontOf(r, k); c.direction = r.ltr ? 'ltr' : 'rtl'; return c.measureText(r.t).width });
      const gaps = runs.map((r, i) => i ? (o.gap == null ? r.size * 0.3 : o.gap) * k : 0);
      return { ws, gaps, tot: ws.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0) };
    };
    let k = 1, m = meas(1);
    if (o.maxW && m.tot > o.maxW) { k = Math.max(0.5, o.maxW / m.tot * 0.995); m = meas(k) }
    if (k < 0.82 && o.warn) o.warn(o.label || 'نص', Math.round(k * 100));
    const al = o.align || 'center';
    let edge = al === 'center' ? x + m.tot / 2 : al === 'right' ? x : x + m.tot;   // الحافة اليمنى للسطر
    if (ltrFlow) edge = x - 0; // يُستعمل مع flowLtr: x هي الحافة اليسرى
    c.textBaseline = 'middle'; c.textAlign = 'right';
    if (ltrFlow) { let xl = al === 'center' ? x - m.tot / 2 : x; runs.forEach((r, i) => { xl += m.gaps[i]; c.font = fontOf(r, k); c.direction = r.ltr === false ? 'rtl' : 'ltr'; c.textAlign = 'left'; c.fillStyle = r.c; c.fillText(r.t, xl, y); xl += m.ws[i] }); return m.tot }
    runs.forEach((r, i) => {
      edge -= m.gaps[i]; c.font = fontOf(r, k); c.direction = r.ltr ? 'ltr' : 'rtl'; c.textAlign = 'right';
      if (r.stroke) { c.lineWidth = r.stroke.w; c.strokeStyle = r.stroke.c; c.lineJoin = 'round'; c.strokeText(r.t, edge, y) }
      if (r.shadow) { c.save(); c.shadowColor = r.shadow; c.shadowBlur = 6; c.shadowOffsetY = 2; c.fillStyle = r.c; c.fillText(r.t, edge, y); c.restore() }
      else { c.fillStyle = r.c; c.fillText(r.t, edge, y) }
      edge -= m.ws[i];
    });
    return m.tot;
  }
  R.line = line;

  /* ---------- القوالب التسعة ---------- */
  /* pal: c1,c2,c3 قابلة للتخصيص من إدارة القوالب؛ بقية الألوان ثابتة للقالب */
  const T = [];
  const def = o => T.push(o);

  def({
    id: 'p1', name: 'كلاسيكي رسمي', desc: 'إطار مزدوج بزخارف الزوايا وخط نسخ تقليدي، مناسب للشهادات الرسمية الهادئة.',
    pal: { bg: '#fffdf6', c1: '#1c2b4a', c2: '#b08d3c', c3: '#7a1f1f', head: '#1c2b4a', title: '#1c2b4a', text: '#1c2b4a', name: '#7a1f1f', dob: '#1c2b4a', pob: '#1c2b4a', level: '#7a1f1f', foot: '#1c2b4a', footB: '#7a1f1f', sign: '#1c2b4a' },
    L: { font: 'Amiri', tf: 'Amiri', tw: 700, titleSize: 76, hdr: { y: [66, 98, 130], size: [26, 24, 24] }, titleY: 205, frY: 236, y: { st: 292, name: 345, dob: 398, tr: 451, dt: 504 }, signY: 565, footY: 764, logos: { l: [92, 40, 96], r: [935, 40, 96] }, divider: 258 },
    bg(c, E) { rect(c, 0, 0, W, H, E.pal.bg); frame(c, 18, 7, E.pal.c1); frame(c, 31, 1.6, E.pal.c2); frame(c, 37, 0.8, E.pal.c1);
      [[44, 44, 1, 1], [W - 44, 44, -1, 1], [44, H - 44, 1, -1], [W - 44, H - 44, -1, -1]].forEach(([x, y, sx, sy]) => { c.strokeStyle = E.pal.c2; c.lineWidth = 1.6; c.beginPath(); c.arc(x, y, 22, sx > 0 ? (sy > 0 ? 0 : -Math.PI / 2) : (sy > 0 ? Math.PI / 2 : Math.PI), sx > 0 ? (sy > 0 ? Math.PI / 2 : 0) : (sy > 0 ? Math.PI : Math.PI * 1.5)); c.stroke(); diamond(c, x + sx * 12, y + sy * 12, 4, E.pal.c2) });
      const wm = c.globalAlpha; c.globalAlpha = 0.05; circle(c, W / 2, 430, 230, E.pal.c1); c.globalAlpha = wm },
    fg(c, E, L) { hline(c, 330, 520, L.divider, 1.4, E.pal.c2); hline(c, 603, 793, L.divider, 1.4, E.pal.c2); diamond(c, W / 2, L.divider, 6, E.pal.c2); diamond(c, 540, L.divider, 3, E.pal.c2); diamond(c, 583, L.divider, 3, E.pal.c2) }
  });

  def({
    id: 'p2', name: 'ألوان الاتحاد الجزائري', desc: 'مثلثات وأشرطة قطرية بالأخضر والأصفر مستوحاة من هوية الاتحاد، مع شريطين عموديين.',
    pal: { bg: '#ffffff', c1: '#00a651', c2: '#fdb913', c3: '#d6001c', head: '#111', title: '#00843f', text: '#111', name: '#c4001a', dob: '#00843f', pob: '#00843f', level: '#00843f', foot: '#111', footB: '#00843f', sign: '#111' },
    L: { cx: 590, maxW: 640, font: 'Cairo', tf: 'Lalezar', tw: 400, titleSize: 74, hdr: { y: [46, 76, 106], size: [23, 21, 21] }, titleY: 190, y: { st: 268, name: 322, dob: 374, tr: 426, dt: 478 }, signY: 548, signCols: [815, 585, 355], tsize: 20, footY: 768, logos: { l: [215, 24, 86], r: [800, 24, 86] }, hdrCx: 590 },
    bg(c, E) { rect(c, 0, 0, W, H, E.pal.bg);
      poly(c, [[0, 0], [330, 0], [0, 330]], E.pal.c1); poly(c, [[330, 0], [372, 0], [0, 462], [0, 395], [0, 330]].slice(0, 4).concat([[0, 396]]), E.pal.c2);
      poly(c, [[0, 600], [70, 600], [190, H], [0, H]], E.pal.c2); poly(c, [[70, 600], [105, 600], [226, H], [190, H]], E.pal.c1);
      rect(c, 948, 0, 26, H, E.pal.c2); rect(c, 1054, 0, 20, H, E.pal.c2); rect(c, 974, 0, 2, H, E.pal.c1); rect(c, 1074, 0, 2, H, E.pal.c1);
    },
    fg(c, E, L) { poly(c, [[L.cx - 220, L.titleY + 36], [L.cx + 220, L.titleY + 36], [L.cx + 200, L.titleY + 42], [L.cx - 200, L.titleY + 42]], E.pal.c2) }
  });

  def({
    id: 'p3', name: 'أزرق وذهبي', desc: 'شريط علوي وسفلي أزرق ملكي بخطوط ذهبية، تخطيط وقور متوازن.',
    pal: { bg: '#f6f8fd', c1: '#13265e', c2: '#c9a24a', c3: '#8a1c1c', head: '#ffffff', title: '#13265e', text: '#101a3a', name: '#8a1c1c', dob: '#13265e', pob: '#13265e', level: '#13265e', foot: '#ffffff', footB: '#f0d98a', sign: '#13265e' },
    L: { font: 'Tajawal', tf: 'Cairo', tw: 800, titleSize: 64, hdr: { y: [34, 66, 98], size: [23, 21, 21], c: '#fff' }, titleY: 205, y: { st: 276, name: 329, dob: 380, tr: 431, dt: 482 }, signY: 548, footY: 765, logos: { l: [60, 24, 110], r: [953, 24, 110] }, footC: true },
    bg(c, E) { rect(c, 0, 0, W, H, E.pal.bg); rect(c, 0, 0, W, 142, lg(c, 0, 0, W, 142, [[0, E.pal.c1], [1, '#0a1740']])); rect(c, 0, 142, W, 5, E.pal.c2); rect(c, 0, 150, W, 1.5, E.pal.c2);
      rect(c, 0, H - 50, W, 50, E.pal.c1); rect(c, 0, H - 54, W, 3, E.pal.c2); frame(c, 24, 1.5, E.pal.c2); c.save(); c.globalAlpha = .06; circle(c, W / 2, 430, 210, E.pal.c1); c.restore();
      [[60, 142], [W - 60, 142]].forEach(([x, y]) => diamond(c, x, y + 3, 7, E.pal.c2)) },
    fg(c, E, L) { hline(c, 400, 723, 248, 2, E.pal.c2); diamond(c, W / 2, 248, 5, E.pal.c2) }
  });

  def({
    id: 'p4', name: 'أخضر وأبيض', desc: 'خلفية بيضاء بدوائر خضراء متدرجة في الزوايا وإطار نباتي خفيف.',
    pal: { bg: '#ffffff', c1: '#0b7a4b', c2: '#7cc576', c3: '#c89b2c', head: '#0b5a38', title: '#0b7a4b', text: '#12301f', name: '#0b7a4b', dob: '#0e6a42', pob: '#0e6a42', level: '#c89b2c', foot: '#12301f', footB: '#0b7a4b', sign: '#0b5a38' },
    L: { font: 'Cairo', tf: 'Reem Kufi', tw: 700, titleSize: 70, hdr: { y: [48, 78, 108], size: [24, 22, 22] }, titleY: 200, y: { st: 276, name: 330, dob: 382, tr: 434, dt: 486 }, signY: 552, footY: 766, signCols: [800, 561, 322], logos: { l: [140, 28, 92], r: [770, 28, 92] } },
    bg(c, E) { rect(c, 0, 0, W, H, '#fff');
      [[W, 0], [0, H]].forEach(([x, y]) => { [260, 215, 170, 125].forEach((r, i) => circle(c, x, y, r, [E.pal.c1, E.pal.c2, E.pal.c1, E.pal.c3][i])) });
      [[0, 0], [W, H]].forEach(([x, y]) => { c.save(); c.globalAlpha = .18; [150, 100].forEach(r => circle(c, x, y, r, E.pal.c2)); c.restore() });
      frame(c, 26, 2.5, E.pal.c1, 14); c.save(); c.globalAlpha = .05; for (let i = 0; i < 18; i++)for (let j = 0; j < 12; j++)circle(c, 140 + i * 50, 110 + j * 50, 2.2, E.pal.c1); c.restore();
      rect(c, 0, 0, 0, 0, '#fff') },
    fg(c, E, L) { hline(c, 440, 683, 252, 2.5, E.pal.c2); circle(c, W / 2, 252, 5, E.pal.c3) }
  });

  def({
    id: 'p5', name: 'إطار هندسي', desc: 'إطار من معينات متكررة بالتركواز والذهبي يحيط بالصفحة كاملة.',
    pal: { bg: '#fffef9', c1: '#0f4c5c', c2: '#d4a73a', c3: '#9c2b2b', head: '#0f4c5c', title: '#0f4c5c', text: '#16282e', name: '#9c2b2b', dob: '#0f4c5c', pob: '#0f4c5c', level: '#9c2b2b', foot: '#16282e', footB: '#0f4c5c', sign: '#0f4c5c' },
    L: { font: 'Cairo', tf: 'Aref Ruqaa', tw: 700, titleSize: 76, hdr: { y: [70, 100, 130], size: [24, 22, 22] }, titleY: 208, y: { st: 280, name: 332, dob: 384, tr: 436, dt: 488 }, signY: 552, footY: 752, logos: { l: [88, 52, 92], r: [943, 52, 92] } },
    bg(c, E) { rect(c, 0, 0, W, H, E.pal.bg); frame(c, 12, 3, E.pal.c1); frame(c, 46, 1.5, E.pal.c2); frame(c, 51, .8, E.pal.c1);
      const s = 17, t = (x, y, i) => { diamond(c, x, y, 7.5, i % 2 ? E.pal.c2 : E.pal.c1); circle(c, x, y, 2, i % 2 ? E.pal.c1 : '#fff') };
      for (let x = 30, i = 0; x < W - 20; x += 34, i++) { t(x, 29, i); t(x, H - 29, i) }
      for (let y = 30, i = 0; y < H - 20; y += 34, i++) { t(29, y, i); t(W - 29, y, i) }
      c.save(); c.globalAlpha = .06; for (let k = 0; k < 8; k++) { c.save(); c.translate(W / 2, 410); c.rotate(k * Math.PI / 8); c.fillStyle = E.pal.c1; c.fillRect(-190, -4, 380, 8); c.restore() } c.restore() },
    fg(c, E, L) { hline(c, 420, 703, 252, 1.4, E.pal.c2); [-1, 0, 1].forEach(i => diamond(c, W / 2 + i * 16, 252, 4, E.pal.c2)) }
  });

  def({
    id: 'p6', name: 'عصري', desc: 'لوحة جانبية داكنة تحمل الشعارات والترويسة، ومحتوى محاذٍ لليمين بخطوط عريضة.',
    pal: { bg: '#fbfbfd', c1: '#14213d', c2: '#00a99d', c3: '#ff7a3d', head: '#ffffff', title: '#00a99d', text: '#14213d', name: '#ff7a3d', dob: '#14213d', pob: '#14213d', level: '#00a99d', foot: '#5a6275', footB: '#14213d', sign: '#14213d' },
    L: { cx: 405, maxW: 640, align: 'right', ax: 745, font: 'Cairo', tf: 'Cairo', tw: 900, titleSize: 66, hdr: { y: [350, 392, 434], size: [19, 18, 18], c: '#fff', maxW: 270 }, hdrCx: 949, titleY: 118, y: { st: 205, name: 270, dob: 330, tr: 386, dt: 438 }, signY: 520, signCols: [700, 420, 140], footY: 760, footCx: 400, logos: { l: [895, 60, 108], r: [895, 190, 108] }, noFr: true },
    bg(c, E) { rect(c, 0, 0, W, H, E.pal.bg); rect(c, 824, 0, 299, H, lg(c, 824, 0, 1123, H, [[0, E.pal.c1], [1, '#0b1226']]));
      c.save(); c.globalAlpha = .13; circle(c, 1123, 650, 170, E.pal.c2); circle(c, 880, 790, 90, E.pal.c3); c.restore(); rect(c, 824, 0, 6, H, E.pal.c2); rect(c, 40, 40, 6, 74, E.pal.c3);
      c.save(); c.globalAlpha = .07; for (let i = 0; i < 6; i++) circle(c, 120, 640, 40 + i * 30, null, E.pal.c1, 1.5); c.restore() },
    fg(c, E, L) { hline(c, 80, 745, 150, 1.5, E.pal.c2); hline(c, 745 - 70, 745, 152, 4, E.pal.c3) }
  });

  def({
    id: 'p7', name: 'فاخر', desc: 'خلفية داكنة عميقة وإطار ذهبي مزخرف وعناوين متدرجة اللون الذهبي.',
    pal: { bg: '#10131c', c1: '#d9b45b', c2: '#f3df9b', c3: '#a8802d', head: '#e9d9a6', title: '#d9b45b', text: '#f1e7c8', name: '#f3df9b', dob: '#f1e7c8', pob: '#f1e7c8', level: '#d9b45b', foot: '#cdbf93', footB: '#f3df9b', sign: '#e9d9a6' },
    L: { font: 'Amiri', tf: 'Reem Kufi', tw: 700, titleSize: 72, hdr: { y: [62, 94, 126], size: [25, 23, 23] }, titleY: 208, y: { st: 284, name: 338, dob: 390, tr: 442, dt: 494 }, signY: 556, footY: 760, logos: { l: [92, 38, 98], r: [933, 38, 98] }, gold: true, logoBack: true },
    bg(c, E) { const g = c.createRadialGradient(W / 2, H / 2, 80, W / 2, H / 2, 640); g.addColorStop(0, '#1b2030'); g.addColorStop(1, E.pal.bg); rect(c, 0, 0, W, H, g);
      const gold = lg(c, 0, 0, W, H, [[0, E.pal.c3], [.5, E.pal.c2], [1, E.pal.c3]]); frame(c, 20, 5, gold); frame(c, 32, 1.2, E.pal.c1); frame(c, 38, .8, E.pal.c1);
      [[20, 20, 1, 1], [W - 20, 20, -1, 1], [20, H - 20, 1, -1], [W - 20, H - 20, -1, -1]].forEach(([x, y, sx, sy]) => { poly(c, [[x, y], [x + sx * 60, y], [x + sx * 60, y + sy * 5], [x + sx * 5, y + sy * 5], [x + sx * 5, y + sy * 60], [x, y + sy * 60]], gold); diamond(c, x + sx * 26, y + sy * 26, 7, E.pal.c2); circle(c, x + sx * 26, y + sy * 26, 12, null, E.pal.c1, 1) });
      c.save(); c.globalAlpha = .05; circle(c, W / 2, 420, 250, E.pal.c1); c.restore() },
    fg(c, E, L) { hline(c, 360, 520, 258, 1.2, E.pal.c1); hline(c, 603, 763, 258, 1.2, E.pal.c1); diamond(c, W / 2, 258, 6, E.pal.c2) }
  });

  def({
    id: 'p8', name: 'رسمي بسيط', desc: 'تصميم نظيف بإطار رفيع وخط علوي، يوفّر الحبر ويناسب الطباعة اليومية.',
    pal: { bg: '#ffffff', c1: '#222831', c2: '#6c757d', c3: '#b00020', head: '#222831', title: '#222831', text: '#222831', name: '#000000', dob: '#222831', pob: '#222831', level: '#222831', foot: '#444', footB: '#222831', sign: '#222831' },
    L: { font: 'Tajawal', tf: 'Cairo', tw: 800, titleSize: 58, hdr: { y: [62, 92, 120], size: [22, 20, 20] }, titleY: 200, y: { st: 278, name: 334, dob: 386, tr: 438, dt: 490 }, signY: 556, footY: 762, logos: { l: [96, 40, 84], r: [943, 40, 84] }, underName: true },
    bg(c, E) { rect(c, 0, 0, W, H, E.pal.bg); frame(c, 28, 1.2, E.pal.c2, 6); rect(c, 28, 28, W - 56, 6, E.pal.c1) },
    fg(c, E, L) { hline(c, 470, 653, 244, 1.5, E.pal.c1) }
  });

  def({
    id: 'p9', name: 'مستوحى من النموذج المرفق', desc: 'شرائط زرقاء وذهبية متماثلة على الجانبين وعنوان أحمر عريض، بنفس روح النموذج المرجعي.',
    pal: { bg: '#faf7f7', c1: '#0b2a78', c2: '#d9b86a', c3: '#e8171b', head: '#111', title: '#ff1a1a', text: '#111', name: '#8b0000', dob: '#13798a', pob: '#178a5b', level: '#1c3fb8', foot: '#111', footB: '#1c3fb8', sign: '#111', date: '#111' },
    L: { font: 'Cairo', tf: 'Lalezar', tw: 400, titleSize: 96, hdr: { y: [30, 56, 82], size: [24, 24, 24] }, titleY: 150, y: { st: 238, name: 292, dob: 345, tr: 398, dt: 450 }, signY: 532, signCols: [800, 561, 322], tsize: 20, footY: 770, maxW: 640, logos: { l: [235, 10, 84], r: [804, 8, 84] }, noFr: true, footI: true },
    bg(c, E) {
      rect(c, 0, 0, W, H, E.pal.bg); c.save(); c.translate(0, 0); const RS = .84, mir = pts => pts.map(([x, y]) => [W / RS - x, y]); c.scale(RS, 1);
      const navy = () => lg(c, 0, 0, 230, 400, [[0, '#0d3a8c'], [1, '#04103f']]), nv2 = () => lg(c, 0, 380, 150, 794, [[0, '#0d3a8c'], [1, '#061a5a']]);
      const gold = () => lg(c, 0, 0, 240, 0, [[0, '#b99342'], [.5, '#f3e2a9'], [1, '#c9a24a']]), pale = () => lg(c, 0, 150, 240, 380, [[0, '#ffffff'], [1, '#dfe3f3']]);
      poly(c, [[130, 0], [190, 0], [0, 205], [0, 150]], gold());
      poly(c, [[0, 62], [226, 200], [226, 316], [0, 178]], navy()); poly(c, mir([[0, 62], [226, 200], [226, 316], [0, 178]]), navy());
      poly(c, [[0, 178], [226, 316], [226, 356], [0, 222]], pale()); poly(c, mir([[0, 178], [226, 316], [226, 356], [0, 222]]), pale());
      poly(c, [[0, 222], [226, 356], [226, 392], [0, 262]], gold()); poly(c, mir([[0, 222], [226, 356], [226, 392], [0, 262]]), gold());
      poly(c, [[0, 360], [226, 500], [226, 560], [0, 430]], navy()); poly(c, mir([[0, 360], [226, 500], [226, 560], [0, 430]]), navy());
      poly(c, [[0, 430], [226, 560], [226, 592], [0, 470]], gold()); poly(c, mir([[0, 430], [226, 560], [226, 592], [0, 470]]), gold());
      poly(c, [[0, 470], [140, 575], [140, 794], [0, 794]], nv2()); poly(c, mir([[0, 470], [140, 575], [140, 794], [0, 794]]), nv2());
      poly(c, [[140, 575], [175, 600], [175, 794], [140, 794]], gold()); poly(c, mir([[140, 575], [175, 600], [175, 794], [140, 794]]), gold());
      poly(c, [[0, 640], [90, 700], [0, 740]], gold()); poly(c, mir([[0, 640], [90, 700], [0, 740]]), gold()); c.restore();
    },
    fg() { }
  });
  R.templates = T.map(t => ({ id: t.id, name: t.name, desc: t.desc, pal: t.pal }));

  /* ---------- عناوين المناصب ---------- */
  R.POS = { dtr: 'المدير التقني الجهوي', dtw: 'المدير التقني الولائي', president: 'رئيس الرابطة' };
  R.POS_ORDER = ['dtr', 'dtw', 'president'];     // من اليمين إلى اليسار (كما في النموذج)
  R.defaultSlot = { sx: 0, sy: 0, sw: 108, gx: 16, gy: 12, gw: 96, nx: 0, ny: 0 };

  /* ---------- رسم شهادة مشاركة ---------- */
  /* spec: {templateId, fields:{nameAr,dob,pob,level,session,start,end,place,footer}, settings, officials:{pos:{name,mode,visible,stampUrl,sigUrl}}, ov:{colors,slots}} */
  R.participation = async (spec, o = {}) => {
    await R.fonts();
    const tp = T.find(t => t.id === spec.templateId) || T[8], L = { ...tp.L, hdr: { ...tp.L.hdr }, y: { ...tp.L.y } }, ov = spec.ov || {}, st = spec.settings || {}, f = spec.fields || {};
    const pal = { ...tp.pal, ...(ov.colors || {}) }, warns = [];
    const E = { pal, warn: (l, p) => warns.push(`${l}: تم تصغير الخط إلى ${p}% ليتسع`) };
    const [lf, rt] = await Promise.all([R.img(st.logoLeft || '/tc-assets/logo-faf.png'), R.img(st.logoRight || '/tc-assets/logo-lwf.png')]);
    const offs = {}; await Promise.all(R.POS_ORDER.map(async p => { const od = (spec.officials || {})[p]; offs[p] = od ? { ...od, stamp: await R.img(od.stampUrl), sig: await R.img(od.sigUrl) } : null }));
    const sc = (o.width || W) / W, cv = document.createElement('canvas'); cv.width = Math.round(W * sc); cv.height = Math.round(H * sc);
    const c = cv.getContext('2d'); c.scale(sc, sc); c.imageSmoothingQuality = 'high';
    tp.bg(c, E); if (tp.fg) tp.fg(c, E, L);
    const cx = L.cx || W / 2, hcx = L.hdrCx || cx, maxW = L.maxW || 860, hf = L.font, ff = `"${hf}"`, F = n => n.includes(' ') ? `"${n}"` : n;
    /* خلف الشعارات (للقالب الفاخر) */
    const logo = (im, p) => { if (!im || !p) return; const [x, y, w] = p, h = w * im.height / im.width; if (L.logoBack) { circle(c, x + w / 2, y + h / 2, Math.max(w, h) / 2 + 4, 'rgba(255,255,255,.95)') } c.drawImage(im, x, y, w, h) };
    logo(lf, L.logos.l); logo(rt, L.logos.r);
    /* الترويسة */
    const hc = L.hdr.c || pal.head, hmax = L.hdr.maxW || 640;
    [st.header && st.header.l1, st.header && st.header.l2, st.header && st.header.l3].forEach((t, i) => { if (t) line(c, [{ t, size: L.hdr.size[i], w: 800 - (i ? 100 : 0), f: F(hf), c: hc }], hcx, L.hdr.y[i], { maxW: hmax, warn: E.warn, label: 'الترويسة' }) });
    /* العنوان */
    const title = f.title || st.title || 'شهادة مشاركة';
    const tstyle = { t: title, size: L.titleSize, w: L.tw, f: F(L.tf), c: pal.title };
    if (L.gold) { tstyle.c = lg(c, 0, L.titleY - 40, 0, L.titleY + 40, [[0, pal.c2], [1, pal.c3]]) }
    if (tp.id === 'p9') { tstyle.stroke = { w: 5, c: '#fff' }; tstyle.shadow = 'rgba(0,0,0,.25)' }
    line(c, [tstyle], L.ax || cx, L.titleY, { maxW: maxW, align: L.ax ? 'right' : 'center', warn: E.warn, label: 'العنوان' });
    if (st.titleFr && !L.noFr) line(c, [{ t: st.titleFr, size: 17, w: 700, f: F(hf), c: pal.c2 === '#ffffff' ? pal.text : pal.text, ltr: true }], cx, L.frY || L.titleY + L.titleSize * 0.62 + 6, { maxW: maxW });
    /* السطور */
    const bs = L.bodySize || 31, al = L.align || 'center', ax = L.ax || cx, B = (t, c2, x) => ({ t, size: bs, w: 700, f: F(hf), c: c2 || pal.text, ...x });
    const rl = (runs, y, label) => line(c, runs, al === 'center' ? cx : ax, y, { maxW, align: al, warn: E.warn, label });
    if (st.statement) rl([B(st.statement)], L.y.st, 'سطر الشهادة');
    rl([B('أن السيّد :'), B(f.nameAr || '—', pal.name, { size: bs + 3, w: 800 })], L.y.name, 'الاسم');
    const dob = TC.fmtDate(f.dob, '-'), dr = [B('المولود بتاريخ :')]; if (dob) dr.push(B(dob, pal.dob, { ltr: true })); if (f.pob) dr.push(B('بـ:'), B(f.pob, pal.pob)); rl(dr, L.y.dob, 'تاريخ ومكان الميلاد');
    const tr = [B('قد شارك بتربص المدربين')]; if (f.level) tr.push(B(f.level, pal.level, { ltr: true, w: 800 })); if (f.session) tr.push(B('التجمع ' + TC.ordinal(f.session))); rl(tr, L.y.tr, 'سطر التكوين');
    const dr2 = [], d1 = TC.fmtDate(f.start, ' / '), d2 = TC.fmtDate(f.end, ' / '); if (d1) dr2.push(B('من'), B(d1, pal.date || pal.text, { ltr: true })); if (d2) dr2.push(B('إلى'), B(d2, pal.date || pal.text, { ltr: true })); if (f.place) dr2.push(B(TC.withB(f.place), pal.text)); if (dr2.length) rl(dr2, L.y.dt, 'سطر التاريخ');
    if (L.underName) hline(c, cx - 150, cx + 150, L.y.name + 26, 1, pal.c2);
    /* المسؤولون: العنوان + ختم وتوقيع أو اسم */
    const cols = L.signCols || [cx + 320, cx, cx - 320], ts = L.tsize || 22;
    R.POS_ORDER.forEach((p, i) => {
      const x = cols[i], y = L.signY, od = offs[p], slot = { ...R.defaultSlot, ...((ov.slots || {})[p] || {}) };
      line(c, [{ t: R.POS[p], size: ts, w: 800, f: F(hf), c: pal.sign }], x, y, { maxW: Math.min(250, Math.abs(cols[0] - cols[1]) - 14) });
      if (!od || od.visible === false) return;
      if (od.mode === 'name') { if (od.name) line(c, [{ t: od.name, size: 24, w: 700, f: F(hf), c: pal.name === '#000000' ? '#000' : pal.c2 === '#ffffff' ? pal.sign : (tp.id === 'p9' ? '#1020e0' : pal.sign) }], x + slot.nx, y + 50 + slot.ny, { maxW: 250, warn: E.warn, label: 'اسم المسؤول' }); return }
      const cy = y + 22 + slot.sy;
      if (od.stamp) { const w = slot.sw, h = w * od.stamp.height / od.stamp.width; c.drawImage(od.stamp, x + slot.sx - w / 2, cy + 8, w, h) }
      if (od.sig) { const w = slot.gw, h = w * od.sig.height / od.sig.width; c.drawImage(od.sig, x + slot.sx + slot.gx - w / 2, cy + 8 + slot.gy, w, h) }
    });
    /* النص السفلي */
    const ft = f.footer; if (ft) {
      const m = ft.match(/^(.*?)(‘.*’)$/), fc = L.footC ? '#fff' : pal.foot, runs = m ? [{ t: m[1].trim(), c: L.footC ? '#fff' : pal.foot, ltr: true }, { t: m[2], c: pal.footB, ltr: true }] : [{ t: ft, c: fc, ltr: true }];
      line(c, runs.map(r => ({ ...r, size: 21, w: 700, italic: L.footI !== false, f: 'Carlito, Calibri, Cairo' })), L.footCx || cx, L.footY, { maxW: 800, flowLtr: true, warn: E.warn, label: 'النص السفلي' });
    }
    return { canvas: cv, warns };
  };

  /* ---------- شهادة الاتحادية: الصورة الأصلية + حقول فقط ---------- */
  /* إحداثيات بوحدات بكسل الصورة المقصوصة 1661×1174؛ تُحوَّل بنسبة العرض فتصلح لأي دقة للصورة */
  R.FED = { src: '/tc-assets/federal-faf2.png', refW: 1661, refH: 1174,
    ar: { name: { x: 1246, y: 466 }, dp: { x: 1093, y: 527 } },            // الحافة اليمنى لقيمة تُكتب يسار الوسم
    en: { name: { x: 274, y: 678 }, dp: { x: 614, y: 738 } },              // الحافة اليسرى
    num: { cx: 1479, y: 878, patch: [1401, 862, 160, 34] },                // غطاء أبيض فوق الرقم النموذجي المطبوع في الصورة
    size: { ar: 40, en: 36 } };
  R.federal = async (spec, o = {}) => {
    await R.fonts();
    const F = R.FED, bg = await R.img(F.src); if (!bg) throw new Error('تعذر تحميل صورة قالب الاتحادية');
    const width = o.width || 1400, k = width / F.refW, cv = document.createElement('canvas'); cv.width = Math.round(width); cv.height = Math.round(width * bg.height / bg.width);
    const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(bg, 0, 0, cv.width, cv.height);
    const f = spec.fields || {}, st = spec.settings || {}, warns = [];
    const kx = cv.width / F.refW, ky = cv.height / F.refH; c.save(); c.scale(kx, ky);
    const warn = (l, p) => warns.push(`${l}: تم تصغير الخط إلى ${p}% ليتسع داخل المساحة المخصصة`), blk = '#000';
    const [px, py, pw, ph] = F.num.patch; c.fillStyle = '#fff'; c.fillRect(px, py, pw, ph);
    const sepAr = st.sepAr || ' - ', sepEn = st.sepEn || ', ';
    const nmAr = f.nameAr || '', dpAr = TC.sepJoin(TC.fmtDate(f.dobAr), sepAr, f.pobAr || '');
    const nmEn = (f.nameEn || '').toUpperCase(), dpEn = TC.sepJoin(TC.fmtDate(f.dobEn), sepEn, (f.pobEn || '').toUpperCase());
    const AR = 'Amiri, Cairo', EN = 'Carlito, Calibri, Cairo';
    if (nmAr) line(c, [{ t: nmAr, size: F.size.ar, w: 700, f: AR, c: blk }], F.ar.name.x, F.ar.name.y, { align: 'right', maxW: 800, warn, label: 'الاسم العربي' });
    if (dpAr) line(c, [{ t: dpAr, size: F.size.ar - 2, w: 700, f: AR, c: blk }], F.ar.dp.x, F.ar.dp.y, { align: 'right', maxW: 700, warn, label: 'تاريخ ومكان الميلاد (عربي)' });
    if (nmEn) line(c, [{ t: nmEn, size: F.size.en, w: 700, f: EN, c: blk, ltr: true }], F.en.name.x, F.en.name.y, { flowLtr: true, align: 'left', maxW: 1050, warn, label: 'الاسم الإنجليزي' });
    if (dpEn) line(c, [{ t: dpEn, size: F.size.en, w: 700, f: EN, c: blk, ltr: true }], F.en.dp.x, F.en.dp.y, { flowLtr: true, align: 'left', maxW: 720, warn, label: 'تاريخ ومكان الميلاد (إنجليزي)' });
    if (spec.number) line(c, [{ t: spec.number, size: 25, w: 400, f: 'Cambria, Caladea, "Amiri", serif', c: blk, ltr: true }], F.num.cx, F.num.y, { maxW: 150, warn, label: 'رقم الشهادة' });
    c.restore();
    return { canvas: cv, warns };
  };

  /* ---------- مساعدات التصدير ---------- */
  R.EXPORT_W = { normal: 2339, high: 3508 };        // A4 أفقي بدقة 200 / 300 نقطة في البوصة
  R.draw = (kind, spec, o) => kind === 'federal' ? R.federal(spec, o) : R.participation(spec, o);
  R.toJpeg = async (kind, spec, quality = 'high') => { const { canvas, warns } = await R.draw(kind, spec, { width: R.EXPORT_W[quality] || R.EXPORT_W.high }); const j = await TC.canvasToJpeg(canvas, quality === 'high' ? 0.9 : 0.85); return { ...j, warns } };
  R.thumb = async (kind, spec, width = 360) => (await R.draw(kind, spec, { width })).canvas;
})();
