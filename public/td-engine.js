/* ============================================================================
 مصمم الشهادات — محرك الرسم (يُستعمل في المعاينة والمحرر والتصدير بالكود نفسه فيتطابق الناتج)
 TD.FONTS · TD.fonts · TD.fmt (تنسيق المتغيرات) · TD.layoutText/drawText (نص RTL/LTR متعدد الأسطر)
 TD.drawDoc (رسم الوثيقة على Canvas) · TD.prepare (تحميل الخطوط والصور) · TD.renderCanvas
============================================================================ */
(function () {
  const TD = window.TD = window.TD || {};
  const cv0 = document.createElement('canvas'), mctx = cv0.getContext('2d');
  const LS = 'letterSpacing' in CanvasRenderingContext2D.prototype;

  /* ---------------- الخطوط ---------------- */
  const AR_FB = '"Noto Naskh Arabic","Noto Sans Arabic",Tahoma,"DejaVu Sans",sans-serif';
  /* c = تصنيفات الخط (أول تصنيف هو الأساسي). lazy = لا يُحمَّل ملف التنسيق من Google Fonts إلا عند الاستعمال أو المعاينة.
     كلها خطوط حقيقية من Google Fonts (تحتاج اتصالًا بالإنترنت في المتصفح)؛ لحفظ نسخة منها في الأرشيف ارفع ملفها إلى «إدارة الخطوط». */
  TD.FONTS = [
    { n: 'Cairo', ar: 1, g: 'Cairo:wght@300;400;500;600;700;800', c: ['modern', 'formal', 'sports'] },
    { n: 'Tajawal', ar: 1, g: 'Tajawal:wght@300;400;500;700;800', c: ['modern', 'formal'] },
    { n: 'Amiri', ar: 1, g: 'Amiri:ital,wght@0,400;0,700;1,400;1,700', c: ['naskh', 'classic', 'formal'] },
    { n: 'Noto Naskh Arabic', ar: 1, g: 'Noto+Naskh+Arabic:wght@400;500;600;700', c: ['naskh', 'formal'] },
    { n: 'Noto Sans Arabic', ar: 1, g: 'Noto+Sans+Arabic:wght@300;400;500;600;700;800', c: ['modern', 'formal'] },
    { n: 'Almarai', ar: 1, g: 'Almarai:wght@300;400;700;800', c: ['modern', 'formal'] },
    { n: 'IBM Plex Sans Arabic', ar: 1, g: 'IBM+Plex+Sans+Arabic:wght@300;400;500;600;700', c: ['modern', 'formal'] },
    { n: 'Changa', ar: 1, g: 'Changa:wght@300;400;500;600;700;800', c: ['modern', 'sports'] },
    { n: 'Mada', ar: 1, g: 'Mada:wght@300;400;500;600;700;900', c: ['modern', 'sports'] },
    { n: 'Reem Kufi', ar: 1, g: 'Reem+Kufi:wght@400;500;600;700', c: ['kufi', 'modern', 'sports'] },
    { n: 'Scheherazade New', ar: 1, lazy: 1, g: 'Scheherazade+New:wght@400;500;600;700', c: ['naskh', 'classic'] },
    { n: 'Lateef', ar: 1, lazy: 1, g: 'Lateef:wght@200;300;400;500;600;700;800', c: ['naskh', 'classic'] },
    { n: 'Markazi Text', ar: 1, lazy: 1, g: 'Markazi+Text:wght@400;500;600;700', c: ['naskh', 'formal'] },
    { n: 'Amiri Quran', ar: 1, lazy: 1, g: 'Amiri+Quran', c: ['naskh', 'classic'] },
    { n: 'Harmattan', ar: 1, lazy: 1, g: 'Harmattan:wght@400;500;600;700', c: ['arabic'] },
    { n: 'Aref Ruqaa', ar: 1, lazy: 1, g: 'Aref+Ruqaa:wght@400;700', c: ['ruqaa', 'classic'] },
    { n: 'Aref Ruqaa Ink', ar: 1, lazy: 1, g: 'Aref+Ruqaa+Ink:wght@400;700', c: ['ruqaa', 'decorative'] },
    { n: 'Reem Kufi Fun', ar: 1, lazy: 1, g: 'Reem+Kufi+Fun:wght@400;500;600;700', c: ['kufi', 'decorative'] },
    { n: 'Reem Kufi Ink', ar: 1, lazy: 1, g: 'Reem+Kufi+Ink', c: ['kufi', 'decorative'] },
    { n: 'Noto Kufi Arabic', ar: 1, lazy: 1, g: 'Noto+Kufi+Arabic:wght@100..900', c: ['kufi', 'modern', 'formal'] },
    { n: 'Kufam', ar: 1, lazy: 1, g: 'Kufam:wght@400..900', c: ['kufi', 'sports'] },
    { n: 'Lalezar', ar: 1, lazy: 1, g: 'Lalezar', c: ['decorative', 'sports'] },
    { n: 'Rakkas', ar: 1, lazy: 1, g: 'Rakkas', c: ['decorative', 'sports'] },
    { n: 'Jomhuria', ar: 1, lazy: 1, g: 'Jomhuria', c: ['decorative'] },
    { n: 'Katibeh', ar: 1, lazy: 1, g: 'Katibeh', c: ['decorative', 'classic'] },
    { n: 'Mirza', ar: 1, lazy: 1, g: 'Mirza:wght@400;500;600;700', c: ['classic', 'decorative'] },
    { n: 'Vibes', ar: 1, lazy: 1, g: 'Vibes', c: ['decorative'] },
    { n: 'Blaka', ar: 1, lazy: 1, g: 'Blaka', c: ['decorative'] },
    { n: 'Blaka Ink', ar: 1, lazy: 1, g: 'Blaka+Ink', c: ['decorative'] },
    { n: 'Blaka Hollow', ar: 1, lazy: 1, g: 'Blaka+Hollow', c: ['decorative'] },
    { n: 'Lemonada', ar: 1, lazy: 1, g: 'Lemonada:wght@300..700', c: ['decorative', 'modern'] },
    { n: 'El Messiri', ar: 1, lazy: 1, g: 'El+Messiri:wght@400..700', c: ['classic', 'decorative', 'formal'] },
    { n: 'Marhey', ar: 1, lazy: 1, g: 'Marhey:wght@300..700', c: ['decorative', 'modern'] },
    { n: 'Noto Nastaliq Urdu', ar: 1, lazy: 1, g: 'Noto+Nastaliq+Urdu:wght@400..700', c: ['classic'] },
    { n: 'Gulzar', ar: 1, lazy: 1, g: 'Gulzar', c: ['classic'] },
    { n: 'Cairo Play', ar: 1, lazy: 1, g: 'Cairo+Play:wght@200..900', c: ['modern', 'sports'] },
    { n: 'Readex Pro', ar: 1, lazy: 1, g: 'Readex+Pro:wght@200..700', c: ['modern'] },
    { n: 'Vazirmatn', ar: 1, lazy: 1, g: 'Vazirmatn:wght@100..900', c: ['modern'] },
    { n: 'Alexandria', ar: 1, lazy: 1, g: 'Alexandria:wght@100..900', c: ['modern', 'sports'] },
    { n: 'Baloo Bhaijaan 2', ar: 1, lazy: 1, g: 'Baloo+Bhaijaan+2:wght@400..800', c: ['modern', 'sports'] },
    { n: 'Rubik', ar: 1, lazy: 1, g: 'Rubik:wght@300..900', c: ['modern', 'sports'] },
    { n: 'Zain', ar: 1, lazy: 1, g: 'Zain:wght@200;300;400;700;800;900', c: ['modern'] },
    { n: 'Playpen Sans Arabic', ar: 1, lazy: 1, g: 'Playpen+Sans+Arabic:wght@100..800', c: ['modern', 'decorative'] },
    { n: 'Arial', fb: 'Arial,Helvetica,"Liberation Sans",sans-serif' },
    { n: 'Times New Roman', fb: '"Times New Roman",Times,"Liberation Serif",serif' },
    { n: 'Georgia', fb: 'Georgia,"DejaVu Serif",serif' },
    { n: 'Roboto', g: 'Roboto:ital,wght@0,300;0,400;0,500;0,700;1,300;1,400;1,500;1,700' },
    { n: 'Montserrat', g: 'Montserrat:ital,wght@0,300;0,400;0,500;0,600;0,700;1,300;1,400;1,700' },
    { n: 'Open Sans', g: 'Open+Sans:ital,wght@0,300;0,400;0,600;0,700;1,300;1,400;1,600;1,700' },
    { n: 'Lato', g: 'Lato:ital,wght@0,300;0,400;0,700;1,300;1,400;1,700' }
  ];
  /* تصنيفات الخطوط (للواجهة): المفتاح يطابق تصنيفات الخادم */
  TD.FCATS = [['arabic', 'عربية عامة'], ['classic', 'كلاسيكية'], ['modern', 'حديثة'], ['naskh', 'نسخ'], ['ruqaa', 'رقعة'], ['thuluth', 'ثلث'], ['kufi', 'كوفي'], ['decorative', 'مزخرفة'], ['formal', 'رسمية للشهادات'], ['sports', 'للتكوينات الرياضية'], ['french', 'لاتينية / فرنسية'], ['multi', 'متعددة اللغات']];
  /* خطوط مطلوبة لا تتوفر لها ملفات مجانية ضمن المشروع: تُرفع يدويًا إلى «إدارة الخطوط» (لا يُستبدل بها أي خط آخر ولا يُسمّى بديل باسمها) */
  TD.RESERVED = [
    { key: 'sultan', title: 'Sultan (بجميع أنواعه وأوزانه)', rx: /sultan/i, hint: 'ارفع ملفات Sultan كلها دفعة واحدة (Normal / Bold / Black… بحسب ما لديك).' },
    { key: 'khalid', title: 'Khalid Art Bold', rx: /khalid\s*art/i, hint: 'ارفع ملف Khalid Art Bold (TTF/OTF).' }
  ];
  TD.WEIGHTS = [[100, 'رفيع Thin'], [200, 'خفيف جدًا ExtraLight'], [300, 'خفيف Light'], [400, 'عادي Regular'], [500, 'متوسط Medium'], [600, 'شبه عريض SemiBold'], [700, 'عريض Bold'], [800, 'عريض جدًا ExtraBold'], [900, 'أسود Black']];
  const upl = new Map();   // family → {weight,style}[] للخطوط المرفوعة
  const meta = new Map();  // family → اسم العرض (من مكتبة الخطوط)
  TD.fontCss = f => {
    const d = TD.FONTS.find(x => x.n === f);
    if (d) return `"${f}",${d.fb || (d.ar ? AR_FB : 'Arial,sans-serif')}`;
    return `"${f}",${AR_FB}`;
  };
  TD.fonts = {
    started: false,
    init() {
      if (this.started) return; this.started = true;
      for (const f of TD.FONTS) if (f.g && !f.lazy) this.link(f.n);
    },
    /* يضيف ملف تنسيق الخط من Google Fonts مرة واحدة (عند الاستعمال أو المعاينة فقط للخطوط الكثيرة) */
    link(name) {
      const d = TD.FONTS.find(x => x.n === name); if (!d || !d.g || d._l) return false; d._l = 1;
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + d.g + '&display=swap'; l.dataset.tdfont = name; document.head.appendChild(l); return true;
    },
    /* قائمة الخطوط مجمّعة للمحرر: المكتبة المرفوعة أولًا ثم المدمجة حسب التصنيف */
    groups() {
      const g = []; const lib = [...upl.keys()]; if (lib.length) g.push({ label: '★ خطوطي المرفوعة', items: lib });
      for (const [k, t] of TD.FCATS) { const it = TD.FONTS.filter(f => f.c && f.c[0] === k).map(f => f.n); if (it.length) g.push({ label: t, items: it }) }
      const used = new Set(g.flatMap(x => x.items)), rest = TD.FONTS.filter(f => !used.has(f.n)).map(f => f.n); if (rest.length) g.push({ label: 'لاتينية ونظام', items: rest });
      return g;
    },
    /* عائلات المكتبة المرفوعة التي تطابق خطًا محجوزًا (Sultan / Khalid Art) */
    reserved(rx) { return [...upl.keys()].filter(f => rx.test(f)) },
    /* خطوط المستخدم المرفوعة: تُسجَّل بـ FontFace من الخادم */
    async loadUploaded(list) {
      for (const f of list) {
        const k = f.id; if (TD._fontDone && TD._fontDone.has(k)) continue; (TD._fontDone = TD._fontDone || new Set()).add(k);
        try {
          const buf = await (await TC.fetchBlob('/d/blob/' + f.blob)).arrayBuffer(); const ff = new FontFace(f.family, buf, { weight: String(f.weight), style: f.style }); await ff.load(); document.fonts.add(ff);
          const a = upl.get(f.family) || []; a.push({ weight: f.weight, style: f.style }); upl.set(f.family, a); if (f.displayName) meta.set(f.family, f.displayName);
        } catch (e) { console.warn('font', f.family, e.message); TD._fontDone.delete(k) }
      }
    },
    names() { return [...TD.FONTS.map(f => f.n), ...upl.keys()] },
    /* هل الخط متاح (مدمج أو من مكتبة الخطوط)؟ وإلا يظهر تحذير واضح بدل الاستبدال الصامت */
    has(f) { return upl.has(f) || TD.FONTS.some(x => x.n === f) },
    isLib(f) { return upl.has(f) },
    label(f) { return upl.has(f) ? (meta.get(f) && meta.get(f) !== f ? `${meta.get(f)} (${f})` : f) + ' ★' : f },
    /* ينتظر تحميل أوزان/أنماط الخطوط المستعملة فعلًا (مع مهلة حتى لا يتجمد العرض دون إنترنت) */
    async ensure(combos) {
      const jobs = [...combos].map(c => { const [f, w, i, smp] = c.split('|'); return document.fonts.load(`${i === '1' ? 'italic ' : ''}${w} 24px "${f}"`, smp || 'مرحبا Abc 123').catch(() => 0) });
      await Promise.race([Promise.all(jobs), new Promise(r => setTimeout(r, 9000))]);
    }
  };

  /* ---------------- تنسيق المتغيرات ---------------- */
  const MONTHS = {
    ar: ['جانفي', 'فيفري', 'مارس', 'أفريل', 'ماي', 'جوان', 'جويلية', 'أوت', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'],
    fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
    en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  };
  TD.MONTHS = MONTHS;
  const AD = '٠١٢٣٤٥٦٧٨٩';
  const toArDigits = s => String(s).replace(/[0-9]/g, d => AD[d]);
  function parseDate(s) {
    s = String(s == null ? '' : s).trim(); if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/); if (m) return { y: +m[1], m: +m[2], d: +m[3] };
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/); if (m) return { y: +m[3], m: +m[2], d: +m[1] };
    return null;
  }
  TD.parseDate = parseDate;
  const p2 = n => String(n).padStart(2, '0');
  TD.fmtDate = (raw, f) => {
    const d = parseDate(raw); if (!d) return String(raw == null ? '' : raw);
    const lang = f.lang || 'ar';
    switch (f.date) {
      case 'DD-MM-YYYY': return `${p2(d.d)}-${p2(d.m)}-${d.y}`;
      case 'DD.MM.YYYY': return `${p2(d.d)}.${p2(d.m)}.${d.y}`;
      case 'YYYY-MM-DD': return `${d.y}-${p2(d.m)}-${p2(d.d)}`;
      case 'DDMMYYYY': return `${p2(d.d)}${p2(d.m)}${d.y}`;
      case 'MM/DD/YYYY': return `${p2(d.m)}/${p2(d.d)}/${d.y}`;
      case 'D MMMM YYYY': return `${d.d} ${MONTHS[lang][d.m - 1]} ${d.y}`;
      default: return `${p2(d.d)}/${p2(d.m)}/${d.y}`;
    }
  };
  /* يطبّق تنسيق المتغير على القيمة الخام */
  TD.fmtValue = (raw, def) => {
    const f = def.fmt || {}; let v = raw == null ? '' : String(raw).trim();
    if (!v) return f.fallback || '';
    if (def.dtype === 'date') v = TD.fmtDate(v, f);
    else if (def.dtype === 'number' && /^\d+$/.test(v) && f.pad) v = v.padStart(f.pad, '0');
    if (f.case === 'upper') v = v.toUpperCase(); else if (f.case === 'lower') v = v.toLowerCase(); else if (f.case === 'title') v = v.toLowerCase().replace(/(^|[\s\-'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
    if (f.digits === 'arabic') v = toArDigits(v);
    return (f.prefix || '') + v + (f.suffix || '');
  };
  /* سياق المصدر: {person, promotion, issue:{date,number}, officials:{president,dtw,dtr}} */
  TD.rawValue = (def, c) => {
    const s = def.src || {};
    switch (s.type) {
      case 'person': { const p = c.person || {}; return s.field.startsWith('extra.') ? (p.extra || {})[s.field.slice(6)] : p[s.field] }
      case 'promotion': return (c.promotion || {})[s.field];
      case 'issue': return (c.issue || {})[s.field];
      case 'official': return (c.officials || {})[s.field];
      case 'constant': return s.value;
    }
    return '';
  };
  TD.resolveVars = (defs, c, only) => { const o = {}; for (const d of defs) { if (only && !only.has(d.key)) continue; o[d.key] = TD.fmtValue(TD.rawValue(d, c), d) } return o };
  TD.varsIn = doc => { const s = new Set(); for (const it of doc.items) if (it.type === 'text') for (const r of it.runs) if (r.t === 'v') s.add(r.k); return s };

  /* ---------------- الصور (تُجلب بالمصادقة وتُخزَّن مؤقتًا) ---------------- */
  const bmp = new Map();
  TD.bitmap = id => { if (!bmp.has(id)) bmp.set(id, TC.fetchBlob('/d/blob/' + id).then(b => createImageBitmap(b)).catch(e => { bmp.delete(id); throw e })); return bmp.get(id) };

  /* ---------------- تخطيط النص ---------------- */
  const AR_RX = /[֐-ࣿיִ-﷿ﹰ-﻿]/, LAT_RX = /[A-Za-z0-9À-ɏ]/;
  const cls = w => { for (const ch of w) { if (AR_RX.test(ch)) return 'R'; if (LAT_RX.test(ch)) return 'L' } return 'N' };
  const BASE = { f: 'Cairo', z: 28, w: 400, i: false, u: false, c: '#000000', bg: '', ba: 1, ls: 0 };
  const fontStr = (s, k) => `${s.i ? 'italic ' : ''}${s.w} ${(s.z * k).toFixed(2)}px ${TD.fontCss(s.f)}`;
  const mst = (it, r) => { const o = { ...BASE, ...it.st }; for (const k of ['f', 'z', 'w', 'i', 'u', 'c', 'bg', 'ba', 'ls']) if (r[k] !== undefined) o[k] = r[k]; return o };

  /* يفكّك الأجزاء إلى فقرات من «كلمات»، كل كلمة مجموعة رموز (tokens) متلاصقة قد تختلف تنسيقاتها */
  function paragraphs(it, values, warn) {
    const paras = [[]]; let pend = false, word = null;
    const flush = () => { word = null };
    for (const r of it.runs || []) {
      if (r.t === 'n') { paras.push([]); pend = false; flush(); continue }
      let text;
      if (r.t === 'v') {
        if (!(r.k in values)) { text = '{{' + r.k + '}}'; warn.push({ kind: 'unknown', key: r.k }) }
        else { text = values[r.k]; if (!text) warn.push({ kind: 'empty', key: r.k }) }
      } else text = r.s || '';
      const st = mst(it, r), cur = paras[paras.length - 1];
      for (const m of text.matchAll(/(\n)|(\s+)|(\S+)/g)) {
        if (m[1]) { paras.push([]); pend = false; flush(); continue }
        if (m[2]) { pend = true; flush(); continue }
        const tk = { s: m[3], st };
        if (!word || pend) { word = { toks: [tk] }; cur.push(word); pend = false } else word.toks.push(tk);
      }
    }
    return paras;
  }
  function measureWord(w, k, dir) {
    let sum = 0; const first = w.toks[0].s, c = cls(w.toks.map(t => t.s).join('')); w.cls = c;
    for (const t of w.toks) {
      mctx.font = fontStr(t.st, k); if (LS) mctx.letterSpacing = (c === 'R' ? 0 : t.st.ls * k) + 'px'; mctx.direction = (c === 'R' || (c === 'N' && dir === 'rtl')) ? 'rtl' : 'ltr';
      const m = mctx.measureText(t.s); t.w = m.width; sum += m.width; t.asc = m.fontBoundingBoxAscent; t.desc = m.fontBoundingBoxDescent;
      const sz = t.st.z * k; if (!(t.asc > 0)) { t.asc = sz * .95; t.desc = sz * .45 }
    }
    w.w = sum; return w;
  }
  function spaceW(it, st, k) { mctx.font = fontStr(st, k); if (LS) mctx.letterSpacing = '0px'; return mctx.measureText(' ').width + it.ws * k }
  /* يرتّب كلمات السطر بصريًا (يسار→يمين) بتقريب لخوارزمية Unicode Bidi: الأرقام والنص اللاتيني يبقى اتجاهه داخل الفقرة العربية */
  function visual(words, dir) {
    const cl = words.map(w => w.cls);
    for (let i = 0; i < cl.length; i++) if (cl[i] === 'N') {
      let a = i - 1; while (a >= 0 && cl[a] === 'N') a--; let b = i + 1; while (b < cl.length && cl[b] === 'N') b++;
      const pa = a >= 0 ? cl[a] : null, pb = b < cl.length ? cl[b] : null;
      words[i].ec = (pa && pa === pb) ? pa : (dir === 'rtl' ? 'R' : 'L');
    } else words[i].ec = cl[i];
    const chunks = []; for (const w of words) { const l = chunks[chunks.length - 1]; if (l && l.c === w.ec) l.w.push(w); else chunks.push({ c: w.ec, w: [w] }) }
    const base = dir === 'rtl' ? 'R' : 'L';
    const ordered = dir === 'rtl' ? chunks.slice().reverse() : chunks;
    const out = []; for (const ch of ordered) { const ws = ch.c === 'R' ? ch.w.slice().reverse() : ch.w; for (const w of ws) out.push(w) }
    void base; return out;
  }
  /* التخطيط: يعيد الأسطر والارتفاع الكلي ومؤشر التجاوز عند مقياس k */
  function layout(it, paras, k) {
    const availW = Math.max(1, it.w - 2 * it.pad) * 1, lines = []; let over = false, maxWord = 0;
    const dir = it.dir;
    paras.forEach((para, pi) => {
      para.forEach(w => measureWord(w, k, dir)); para.forEach(w => { if (w.w > availW + .5) over = true; maxWord = Math.max(maxWord, w.w) });
      let cur = [], cw = 0;
      const push = last => { lines.push({ words: cur, w: cw, last, par: pi }); cur = []; cw = 0 };
      for (const w of para) {
        const sw = cur.length ? spaceW(it, w.toks[0].st, k) : 0;
        if (it.wrap && cur.length && cw + sw + w.w > availW + .01) push(false);
        w.sp = spaceW(it, w.toks[0].st, k); cur.push(w); cw += (cur.length > 1 ? w.sp : 0) + w.w;
      }
      push(true);
    });
    let H = 0;
    for (const [i, ln] of lines.entries()) {
      let mz = 0, asc = 0, desc = 0; for (const w of ln.words) for (const t of w.toks) { mz = Math.max(mz, t.st.z * k); asc = Math.max(asc, t.asc); desc = Math.max(desc, t.desc) }
      if (!ln.words.length) { mz = (it.st.z || BASE.z) * k; asc = mz * .95; desc = mz * .45 }
      ln.mz = mz; ln.lh = mz * it.lh; ln.asc = asc; ln.desc = desc; ln.base = (ln.lh - (asc + desc)) / 2 + asc;
      ln.top = H; H += ln.lh; const nx = lines[i + 1]; if (nx && nx.par !== ln.par) H += it.parSp * k;
    }
    if (it.wrap === false) for (const ln of lines) if (ln.w > availW + .5) over = true;
    if (H > it.h - 2 * it.pad + .5) over = true;
    return { lines, H, over, availW, maxWord };
  }
  TD.layoutText = (it, values, warn = []) => {
    const paras = paragraphs(it, values, warn);
    let k = 1, L = layout(it, paras, k), shrunk = 0;
    if (L.over && it.fit === 'shrink') {
      for (let s = 0.96; s >= 0.5; s -= 0.04) { const t = layout(it, paras, s); k = s; L = t; if (!t.over) break }
      shrunk = k;
    }
    L.k = k; L.shrunk = (shrunk && shrunk < 1) ? shrunk : 0;
    if (L.over) warn.push({ kind: 'overflow' }); else if (L.shrunk) warn.push({ kind: 'shrunk', pct: Math.round(L.shrunk * 100) });
    return L;
  };
  function drawText(ctx, it, L) {
    const innerW = it.w - 2 * it.pad, innerH = it.h - 2 * it.pad;
    let y0 = it.valign === 'top' ? 0 : it.valign === 'bottom' ? innerH - L.H : (innerH - L.H) / 2;
    if (L.H > innerH && it.valign !== 'top') y0 = it.valign === 'bottom' ? innerH - L.H : y0;   // يبقى ظاهرًا (لا يُقصّ)
    for (const ln of L.lines) {
      const gaps = ln.words.length - 1; let extra = 0;
      if (it.align === 'justify' && !ln.last && gaps > 0 && it.wrap) extra = Math.max(0, (innerW - ln.w) / gaps);
      const vis = visual(ln.words.slice(), it.dir);
      const wid = vis.reduce((a, w, i) => a + w.w + (i ? w.sp : 0), 0) + extra * gaps;
      let x = it.align === 'left' ? 0 : it.align === 'center' ? (innerW - wid) / 2 : it.align === 'justify' ? (it.dir === 'rtl' ? innerW - wid : 0) : innerW - wid;
      x += it.pad; const by = it.pad + y0 + ln.top + ln.base;
      let prevBg = null;
      vis.forEach((w, wi) => {
        if (wi) x += w.sp + extra;
        const toks = w.cls === 'R' ? w.toks.slice().reverse() : w.toks;
        for (const t of toks) {
          const st = t.st, sz = st.z * L.k; ctx.font = fontStr(st, L.k); if (LS) ctx.letterSpacing = (w.cls === 'R' ? 0 : st.ls * L.k) + 'px';
          ctx.direction = (w.cls === 'R' || (w.ec === 'R')) ? 'rtl' : 'ltr';
          if (st.bg) { ctx.save(); ctx.globalAlpha *= st.ba; ctx.fillStyle = st.bg; const gx = prevBg === st.bg ? -spaceW(it, st, L.k) - extra : 0; ctx.fillRect(x + gx, by - ln.asc, t.w - gx, ln.asc + ln.desc); ctx.restore() }
          prevBg = st.bg || null;
          ctx.fillStyle = st.c; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText(t.s, x, by);
          if (st.u) { ctx.fillRect(x, by + sz * .12, t.w, Math.max(1, sz / 16)) }
          x += t.w;
        }
      });
    }
    if (LS) ctx.letterSpacing = '0px'; ctx.direction = 'ltr';
  }

  /* ---------------- الأشكال ---------------- */
  function rr(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath() }
  function path(ctx, it) {
    const w = it.w, h = it.h; ctx.beginPath();
    switch (it.shape) {
      case 'round': case 'frame': rr(ctx, 0, 0, w, h, it.radius); break;
      case 'ellipse': ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); break;
      case 'triangle': ctx.moveTo(w / 2, 0); ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); break;
      case 'diamond': ctx.moveTo(w / 2, 0); ctx.lineTo(w, h / 2); ctx.lineTo(w / 2, h); ctx.lineTo(0, h / 2); ctx.closePath(); break;
      case 'star': { const cx = w / 2, cy = h / 2; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? .42 : 1, x = cx + Math.cos(a) * r * w / 2, y = cy + Math.sin(a) * r * h / 2; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y) } ctx.closePath(); break }
      default: ctx.rect(0, 0, w, h);
    }
  }
  function drawShape(ctx, it) {
    const sw = it.sw;
    if (it.shape === 'line' || it.shape === 'arrow') {
      if (!sw) return; ctx.save(); ctx.globalAlpha *= it.sa; ctx.strokeStyle = it.stroke; ctx.fillStyle = it.stroke; ctx.lineWidth = sw; ctx.lineCap = 'butt'; if (it.dash) ctx.setLineDash([sw * 3, sw * 2]);
      const y = it.h / 2, hd = it.shape === 'arrow' ? Math.max(10, sw * 4) : 0;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(it.w - hd * .6, y); ctx.stroke(); ctx.setLineDash([]);
      if (hd) { ctx.beginPath(); ctx.moveTo(it.w, y); ctx.lineTo(it.w - hd, y - hd / 2); ctx.lineTo(it.w - hd, y + hd / 2); ctx.closePath(); ctx.fill() }
      ctx.restore(); return;
    }
    const ins = it.shape === 'frame' || !sw ? 0 : sw / 2;   // الحدّ داخل الصندوق حتى لا يخرج عن القياس المحدد
    ctx.save(); ctx.translate(ins, ins); const o = { ...it, w: it.w - 2 * ins, h: it.h - 2 * ins }; path(ctx, o);
    if (it.fillOn) { ctx.save(); ctx.globalAlpha *= it.fa; ctx.fillStyle = it.fill; ctx.fill(); ctx.restore() }
    if (sw) { ctx.save(); ctx.globalAlpha *= it.sa; ctx.strokeStyle = it.stroke; ctx.lineWidth = sw; if (it.dash) ctx.setLineDash([sw * 3, sw * 2]); ctx.stroke(); ctx.restore() }
    if (it.shape === 'frame' && sw) { const g = sw * 2.5 + 4; ctx.save(); ctx.globalAlpha *= it.sa; ctx.strokeStyle = it.stroke; ctx.lineWidth = Math.max(1, sw / 2); rr(ctx, g, g, it.w - 2 * g, it.h - 2 * g, Math.max(0, it.radius - g)); ctx.stroke(); ctx.restore() }
    ctx.restore();
  }

  /* ---------------- رسم الوثيقة ---------------- */
  /* env: {k, bg: ImageBitmap, images: Map(libId→bitmap), values, skip:Set, warnings:[]} */
  TD.drawDoc = (ctx, doc, env) => {
    const k = env.k || 1; ctx.save(); ctx.setTransform(k, 0, 0, k, 0, 0); ctx.clearRect(0, 0, doc.w, doc.h);
    if (env.bg) ctx.drawImage(env.bg, 0, 0, doc.w, doc.h); else { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, doc.w, doc.h) }
    env.warnings = env.warnings || [];
    for (const it of doc.items) {
      if (it.hidden || (env.skip && env.skip.has(it.id))) continue;
      ctx.save(); ctx.globalAlpha = it.op; ctx.translate(it.x + it.w / 2, it.y + it.h / 2); if (it.rot) ctx.rotate(it.rot * Math.PI / 180); ctx.translate(-it.w / 2, -it.h / 2);
      if (it.type === 'text') {
        if (it.hideEmpty && (it.runs || []).some(r => r.t === 'v' && !(env.values || {})[r.k])) { ctx.restore(); continue }   // متغير فارغ ⇒ لا يظهر المربع بكامله
        if (it.bgc) { ctx.save(); ctx.globalAlpha *= it.bga; ctx.fillStyle = it.bgc; ctx.fillRect(0, 0, it.w, it.h); ctx.restore() }
        const w = []; const L = TD.layoutText(it, env.values || {}, w); drawText(ctx, it, L); for (const x of w) env.warnings.push({ ...x, id: it.id, name: it.name });
        if (!env.noFontCheck) { const fs = new Set([(it.st && it.st.f) || BASE.f]); for (const r of it.runs || []) if (r.f) fs.add(r.f); for (const f of fs) if (!TD.fonts.has(f) && !(env.warnings.some(x => x.kind === 'font' && x.key === f))) env.warnings.push({ kind: 'font', key: f, id: it.id, name: it.name }) }
      } else if (it.type === 'shape') drawShape(ctx, it);
      else {
        const im = env.images && env.images.get(it.lib);
        if (im) {
          const c = it.crop || { l: 0, t: 0, r: 0, b: 0 }, sx = im.width * c.l, sy = im.height * c.t, sw = im.width * (1 - c.l - c.r), sh = im.height * (1 - c.t - c.b);
          if (it.flipH) { ctx.translate(it.w, 0); ctx.scale(-1, 1) }
          ctx.drawImage(im, sx, sy, Math.max(1, sw), Math.max(1, sh), 0, 0, it.w, it.h);
        } else env.warnings.push({ kind: 'image', id: it.id, name: it.name });
      }
      ctx.restore();
    }
    ctx.restore(); return env.warnings;
  };
  /* يجمع الخطوط المستعملة (مع عينة نص) ويحمّلها ثم يحمّل الصور المطلوبة */
  TD.prepare = async (doc, env) => {
    const combos = new Set();
    for (const it of doc.items) if (it.type === 'text') {
      const add = st => { const s = { ...BASE, ...it.st, ...st }; combos.add(`${s.f}|${s.w}|${s.i ? 1 : 0}|` + (AR_RX.test(JSON.stringify(it.runs)) ? 'مرحبا Abc 123' : 'Abc 123 éè')); combos.add(`${s.f}|${s.w}|${s.i ? 1 : 0}|مرحبا Abc 123`) };
      add({}); for (const r of it.runs) add(r);
    }
    for (const c of combos) TD.fonts.link(c.split('|')[0]);
    await TD.fonts.ensure(combos);
    if (env.bgBlob && (!env.bg || env.bgBlobLoaded !== env.bgBlob)) { env.bg = await TD.bitmap(env.bgBlob); env.bgBlobLoaded = env.bgBlob }
    env.images = env.images || new Map(); const need = [...new Set(doc.items.filter(i => i.type === 'image').map(i => i.lib))];
    await Promise.all(need.map(async id => { const m = env.lib && env.lib.get(id); if (!m) return; try { env.images.set(id, await TD.bitmap(m.blob)) } catch (e) { env.images.delete(id) } }));
    return env;
  };
  /* ينشئ Canvas بالعرض المطلوب (بكسل) */
  TD.renderCanvas = async (doc, env, width, reuse) => {
    const k = width / doc.w, cv = reuse || document.createElement('canvas'); cv.width = Math.round(width); cv.height = Math.round(doc.h * k);
    const e = { ...env, k, warnings: [] }; TD.drawDoc(cv.getContext('2d'), doc, e); return { canvas: cv, warnings: e.warnings };
  };
  TD.blob = (cv, fmt, q = 0.92) => new Promise(r => cv.toBlob(r, fmt === 'png' ? 'image/png' : 'image/jpeg', q));
  TD.EXPORT_W = { normal: 2339, high: 3508 };
  /* وصف تحذير بالعربية */
  TD.warnText = w => ({ overflow: 'النص يتجاوز المساحة المحددة', shrunk: `صُغِّر الخط تلقائيًا إلى ${w.pct}%`, empty: `قيمة المتغير «${w.key}» فارغة`, unknown: `متغير غير معروف «${w.key}»`, image: 'تعذر تحميل صورة', font: `الخط «${w.key}» غير موجود في مكتبة الخطوط (لن يُستبدل بصمت: ارفعه إلى المكتبة)` }[w.kind] || w.kind);
  /* رسم شهادة صادرة من نسختها الثابتة (وثيقة التصميم والنموذج والصور والخطوط وقت الإصدار + القيم المطبوعة) */
  TD.snapEnv = async snap => {
    await TD.fonts.loadUploaded(snap.fonts.map(f => ({ id: f.id, family: f.family, weight: f.weight, style: f.style, blob: f.blob, displayName: f.displayName })));
    const env = { bgBlob: snap.bg.blob, lib: new Map(snap.lib.map(x => [x.id, { blob: x.blob }])), images: new Map(), values: {}, bg: null, noFontCheck: false };
    await TD.prepare(snap.doc, env); return env;
  };
  TD.renderSnap = async (snap, values, width, reuse) => { snap._env = snap._env || await TD.snapEnv(snap); snap._env.values = values || {}; return TD.renderCanvas(snap.doc, snap._env, width, reuse) };
  TD.BASE = BASE;
})();
