/* ============================================================================
 اللجنة الفنية — النواة: أدوات عامة، واجهة الخادم، نوافذ، ZIP، XLSX، PDF
 كل شيء هنا بلا مكتبات خارجية (يعمل دون CDN): الـ PDF يُبنى من صور JPEG للشهادة المرسومة على canvas،
 والـ XLSX/ZIP تُبنى وتُقرأ بكود مدمج، فتعمل الوحدة حتى لو تعذّر تحميل المكتبات الخارجية.
============================================================================ */
(function () {
  'use strict';
  const TC = window.TC = window.TC || {};
  const enc = new TextEncoder(), dec = new TextDecoder();

  /* ---------- أدوات عامة ---------- */
  TC.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  TC.$ = (s, r) => (r || document).querySelector(s);
  TC.$$ = (s, r) => [...(r || document).querySelectorAll(s)];
  TC.uid = () => Math.random().toString(36).slice(2, 9);
  TC.debounce = (f, ms = 250) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms) } };
  TC.sleep = ms => new Promise(r => setTimeout(r, ms));
  TC.toast = m => (typeof toast === 'function' ? toast(m) : alert(m));
  /* تطبيع الأسماء العربية (مطابق للخادم) */
  TC.ak = s => String(s || '').replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();

  /* ---------- التواريخ والأرقام ---------- */
  const isIso = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;
  TC.isIso = isIso;
  TC.parseDate = v => {                      // نص أو رقم إكسل → ISO إن أمكن وإلا النص كما هو
    const s = String(v == null ? '' : v).trim(); if (!s) return '';
    if (isIso(s)) return s;
    const m = s.match(/^(\d{1,2})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{4})$/);
    if (m) { const i = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; if (isIso(i)) return i }
    return s;
  };
  TC.fmtDate = (v, sep = '/') => { const s = TC.parseDate(v); return isIso(s) ? s.slice(8) + sep + s.slice(5, 7) + sep + s.slice(0, 4) : s };
  TC.fmtNo = (iso, seq) => iso.slice(8, 10) + iso.slice(5, 7) + iso.slice(0, 4) + '/' + String(seq).padStart(3, '0');
  TC.today = () => new Date().toISOString().slice(0, 10);
  TC.fmtDT = d => { try { const x = new Date(d); return x.toLocaleDateString('en-GB') + ' ' + x.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) } catch (e) { return '' } };
  TC.fmtBytes = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.round(n / 1024) + ' KB';

  const ORD = ['', 'الأول', 'الثاني', 'الثالث', 'الرابع', 'الخامس', 'السادس', 'السابع', 'الثامن', 'التاسع', 'العاشر'];
  /* رقم التجمع اختياري وبأي صيغة: الرقم يُحوَّل إلى ترتيبي (للقوالب القديمة)، وأي نص آخر يبقى كما أدخله المستخدم */
  const isNumSes = v => v !== null && v !== undefined && /^\d{1,3}$/.test(String(v).trim());
  TC.isNumSession = isNumSes;
  TC.ordinal = n => { if (n === null || n === undefined || String(n).trim() === '') return ''; if (isNumSes(n)) { const k = +n; return k ? (ORD[k] || 'رقم ' + k) : '' } return String(n).trim() };
  /* رقم التجمع من نص: 2 / S2 / "الثاني" / second */
  TC.parseSession = v => {
    const s = String(v == null ? '' : v).trim(); if (!s) return null;
    return isNumSes(s) ? +s : s;   // لا تُفرض صيغة: الأرقام أرقامًا وأي نص آخر كما كُتب
  };
  TC.normLevel = v => { const s = String(v == null ? '' : v).trim(); const m = s.match(/^(?:faf)?\s*[-_]?\s*(\d)$/i); return m ? 'FAF ' + m[1] : s.replace(/^faf\s*(\d)$/i, 'FAF $1') };
  /* النص السفلي الآلي: L.W.F Eloued ‘Stage Entraineur FAF 1 - S2’ */
  TC.footerText = (st, level, session) => {
    const mid = [st.stageLabel, level].filter(Boolean).join(' ') + (session !== null && session !== undefined && String(session).trim() ? (isNumSes(session) ? ' - S' + String(session).trim() : ' - ' + String(session).trim()) : '');
    return [st.footerPrefix, mid ? '‘' + mid + '’' : ''].filter(Boolean).join(' ');
  };
  /* "ب" + المكان (بالوادي) دون تكرارها إن كُتبت */
  TC.withB = p => { p = String(p || '').trim(); if (!p) return ''; return /^بال/.test(p) ? p : 'ب' + p };
  TC.sepJoin = (a, sep, b) => a && b ? a + sep + b : a || b || '';

  /* ---------- الاتصال بالخادم ---------- */
  TC.api = async (m, u, b) => {
    const r = await fetch('/api/tc' + u, { method: m, headers: { 'Content-Type': 'application/json', ...(TOK ? { Authorization: 'Bearer ' + TOK } : {}) }, body: b ? JSON.stringify(b) : undefined });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { if (r.status === 401 && TOK && typeof logout === 'function') logout(); throw Object.assign(new Error(j.error || 'خطأ في الاتصال'), { status: r.status, data: j }) }
    return j;
  };
  TC.fetchBlob = async u => {
    const r = await fetch('/api/tc' + u, { headers: TOK ? { Authorization: 'Bearer ' + TOK } : {} });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw Object.assign(new Error(j.error || 'خطأ'), { status: r.status }) }
    return r.blob();
  };
  TC.b64 = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s) };

  /* ---------- النوافذ ---------- */
  /* TC.modal({title, html, wide, buttons:[{t, cls, fn(modal)->false لمنع الإغلاق}], onMount(el)}) */
  TC.modal = o => {
    const ov = document.createElement('div'); ov.className = 'ov tcov'; ov.style.zIndex = o.z || 60;
    ov.innerHTML = `<div class="md ${o.wide ? 'w' : ''} tcmd ${o.xl ? 'xl' : ''}" role="dialog" aria-modal="true"><h3>${o.title || ''}</h3><div class="mb">${o.html || ''}</div><div class="bt"></div></div>`;
    document.body.appendChild(ov);
    const box = ov.firstChild, m = { el: ov, box, body: box.querySelector('.mb'), close: () => { ov.remove(); if (o.onClose) o.onClose() }, $: s => box.querySelector(s) };
    const bt = box.querySelector('.bt');
    (o.buttons || [{ t: 'إغلاق' }]).forEach(b => { const e = document.createElement('button'); e.type = 'button'; e.className = 'btn ' + (b.cls || ''); e.textContent = b.t; e.onclick = async () => { if (e.disabled) return; let r; if (b.fn) { e.disabled = true; try { r = await b.fn(m) } finally { e.disabled = false } } if (r !== false) m.close() }; bt.appendChild(e); b.el = e });
    ov.addEventListener('mousedown', e => { if (e.target === ov && o.dismiss !== false && !o.sticky) m.close() });
    if (o.onMount) o.onMount(m);
    const f = box.querySelector('input,select,textarea'); if (f && !o.noFocus) setTimeout(() => { try { f.focus() } catch (e) { } }, 30);
    return m;
  };
  TC.confirm = (msg, o = {}) => new Promise(res => {
    let done = false; const fin = v => { if (!done) { done = true; res(v) } };
    TC.modal({ title: o.title || 'تأكيد العملية', html: `<p style="line-height:1.9;margin:4px 0">${msg}</p>`, z: 80, sticky: true, onClose: () => fin(false), buttons: [{ t: o.ok || 'تأكيد', cls: o.danger ? 'dg' : 'pr', fn: () => { fin(true) } }, { t: 'إلغاء', fn: () => { fin(false) } }] });
  });
  /* مؤشر تقدم عائم */
  TC.progress = (title) => {
    const m = TC.modal({ title, html: '<div class="tcprog"><div class="tcbar"><i style="width:0%"></i></div><p class="tcpl">…</p></div>', buttons: [], sticky: true, noFocus: true, z: 90 });
    return { set: (n, t, msg) => { m.$('.tcbar i').style.width = Math.round(n / t * 100) + '%'; m.$('.tcpl').textContent = msg || `${n} / ${t}` }, close: m.close };
  };

  /* ---------- تنزيل / طباعة ---------- */
  TC.download = (blob, name) => {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove() }, 4000);
  };
  TC.safeName = s => String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'file';
  /* طباعة صفحات صور (صورة لكل صفحة A4 أفقية) عبر iframe مخفي */
  TC.printImages = (urls) => new Promise(res => {
    const f = document.createElement('iframe'); f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
    document.body.appendChild(f);
    const d = f.contentDocument; d.open();
    d.write(`<!doctype html><html dir="rtl"><head><meta charset="utf-8"><title>طباعة الشهادات</title><style>@page{size:A4 landscape;margin:0}html,body{margin:0;padding:0}img{display:block;width:297mm;height:210mm;page-break-after:always;break-after:page;object-fit:fill}img:last-child{page-break-after:auto;break-after:auto}</style></head><body>${urls.map(u => `<img src="${u}">`).join('')}</body></html>`); d.close();
    const imgs = [...d.images]; let left = imgs.length;
    const go = () => { try { f.contentWindow.focus(); f.contentWindow.print() } catch (e) { TC.toast('تعذر فتح نافذة الطباعة') } setTimeout(() => { f.remove(); res() }, 1500) };
    if (!left) return go();
    imgs.forEach(i => { const dn = () => { if (--left === 0) go() }; if (i.complete) dn(); else { i.onload = dn; i.onerror = dn } });
  });

  /* ---------- CRC32 / ZIP (تخزين بلا ضغط: الـ PDF مضغوط أصلًا) ---------- */
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0 } return t })();
  const crc32 = u8 => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0 };
  TC.crc32 = crc32;
  /* files: [{name, data:Uint8Array}] → Blob (أسماء UTF-8 مدعومة) */
  TC.zip = files => {
    const parts = [], cen = []; let off = 0; const d = new Date();
    const dt = ((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, dd = (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF;
    const used = new Set();
    for (const f of files) {
      let nm = f.name, i = 1; while (used.has(nm)) nm = f.name.replace(/(\.[^.]*)?$/, ` (${++i})$1`); used.add(nm);
      const name = enc.encode(nm), data = f.data, crc = crc32(data), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint16(10, dt, true); h.setUint16(12, dd, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
      parts.push(h.buffer, name, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true); c.setUint16(12, dt, true); c.setUint16(14, dd, true);
      c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
      cen.push(c.buffer, name);
      off += 30 + name.length + data.length;
    }
    const cl = cen.reduce((a, b) => a + (b.byteLength), 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cl, true); e.setUint32(16, off, true);
    return new Blob([...parts, ...cen, e.buffer], { type: 'application/zip' });
  };
  /* قراءة ZIP (لملفات XLSX): يرجع Map(name → async()=>Uint8Array) */
  TC.unzip = async buf => {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let e = -1; for (let i = u8.length - 22; i >= Math.max(0, u8.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break }
    if (e < 0) throw new Error('الملف ليس بصيغة XLSX صالحة');
    const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true); const out = new Map();
    for (let i = 0; i < n; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('ملف ZIP تالف');
      const meth = dv.getUint16(p + 10, true), csz = dv.getUint32(p + 20, true), nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
      out.set(name, async () => {
        const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true), s = lo + 30 + lnl + lxl, raw = u8.subarray(s, s + csz);
        if (meth === 0) return raw;
        if (meth !== 8) throw new Error('طريقة ضغط غير مدعومة');
        if (typeof DecompressionStream === 'undefined') throw new Error('المتصفح لا يدعم فك الضغط، استعمل متصفحًا أحدث');
        const ds = new DecompressionStream('deflate-raw'), w = ds.writable.getWriter(); w.write(raw); w.close();
        return new Uint8Array(await new Response(ds.readable).arrayBuffer());
      });
    }
    return out;
  };

  /* ---------- XLSX ---------- */
  const X = TC.xlsx = {};
  const xe = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  const colL = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26) } return s };
  /* sheets: [{name, rows:[[cell]], widths:[n], rtl:true}] ; cell = قيمة أو {v, s}  — الأنماط: 0 عادي 1 رأس 2 ملاحظة 3 مثال 4 نص (يحفظ الأصفار) */
  X.build = sheets => {
    const files = [];
    const add = (n, t) => files.push({ name: n, data: enc.encode(t) });
    add('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`);
    add('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
    add('xl/workbook.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${xe(s.name).slice(0, 31)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
    add('xl/_rels/workbook.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
    add('xl/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="@"/></numFmts><fonts count="4"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><i/><sz val="10"/><color rgb="FF555555"/><name val="Calibri"/></font><font><sz val="11"/><color rgb="FF8A8A8A"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B6E4F"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFF6D6"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFBBBBBB"/></left><right style="thin"><color rgb="FFBBBBBB"/></right><top style="thin"><color rgb="FFBBBBBB"/></top><bottom style="thin"><color rgb="FFBBBBBB"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="164" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyNumberFormat="1"/></cellXfs></styleSheet>`);
    sheets.forEach((s, si) => {
      const rows = s.rows.map((row, ri) => `<row r="${ri + 1}"${row._h ? ` ht="${row._h}" customHeight="1"` : ''}>${row.map((c, ci) => {
        if (c == null || c === '') return ''; const o = typeof c === 'object' ? c : { v: c }, ref = colL(ci) + (ri + 1);
        return typeof o.v === 'number' ? `<c r="${ref}"${o.s ? ` s="${o.s}"` : ''}><v>${o.v}</v></c>` : `<c r="${ref}" t="inlineStr"${o.s ? ` s="${o.s}"` : ''}><is><t xml:space="preserve">${xe(o.v)}</t></is></c>`;
      }).join('')}</row>`).join('');
      add(`xl/worksheets/sheet${si + 1}.xml`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView ${s.rtl ? 'rightToLeft="1" ' : ''}workbookViewId="0"${si === 0 ? ' tabSelected="1"' : ''}>${s.freeze ? `<pane ySplit="${s.freeze}" topLeftCell="A${s.freeze + 1}" activePane="bottomLeft" state="frozen"/>` : ''}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>${s.widths ? `<cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` : ''}<sheetData>${rows}</sheetData>${(s.merges || []).length ? `<mergeCells count="${s.merges.length}">${s.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}</worksheet>`);
    });
    const blob = TC.zip(files); blob.type; return blob;
  };
  const xml = t => new DOMParser().parseFromString(t, 'application/xml');
  const colIdx = ref => { const m = ref.match(/^([A-Z]+)/); let n = 0; for (const ch of m[1]) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1 };
  const serialToIso = n => { const ms = Math.round((n - 25569) * 86400000), d = new Date(ms); return isNaN(d) ? '' : d.toISOString().slice(0, 10) };
  /* يقرأ XLSX → [{name, rows:[[string]]}] ؛ التواريخ تُحوَّل إلى ISO */
  X.read = async buf => {
    const z = await TC.unzip(buf), get = async n => z.has(n) ? dec.decode(await z.get(n)()) : null;
    const wb = await get('xl/workbook.xml'); if (!wb) throw new Error('الملف ليس مصنف Excel صالحًا');
    const wbx = xml(wb), rels = xml(await get('xl/_rels/workbook.xml.rels')), relMap = {};
    for (const r of rels.getElementsByTagName('Relationship')) relMap[r.getAttribute('Id')] = r.getAttribute('Target');
    const ss = []; const sst = await get('xl/sharedStrings.xml');
    if (sst) for (const si of xml(sst).getElementsByTagName('si')) ss.push([...si.getElementsByTagName('t')].map(t => t.textContent).join(''));
    /* أنماط التواريخ */
    const dateXf = new Set(); const st = await get('xl/styles.xml');
    if (st) {
      const sx = xml(st), custom = {}; for (const n of sx.getElementsByTagName('numFmt')) custom[n.getAttribute('numFmtId')] = n.getAttribute('formatCode');
      const xfs = sx.getElementsByTagName('cellXfs')[0]; if (xfs) [...xfs.getElementsByTagName('xf')].forEach((xf, i) => { const id = xf.getAttribute('numFmtId'), fc = custom[id]; if ((+id >= 14 && +id <= 22) || (+id >= 45 && +id <= 47) || (fc && /[dmy]/i.test(fc.replace(/"[^"]*"|\[[^\]]*\]/g, '')))) dateXf.add(i) });
    }
    const out = [];
    for (const sh of wbx.getElementsByTagName('sheet')) {
      let target = relMap[sh.getAttribute('r:id')] || relMap[sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')]; if (!target) continue;
      target = target.replace(/^\//, ''); if (!target.startsWith('xl/')) target = 'xl/' + target;
      const sx = await get(target); if (!sx) continue;
      const rows = [];
      for (const r of xml(sx).getElementsByTagName('row')) {
        const ri = +r.getAttribute('r') - 1, row = rows[ri] = rows[ri] || [];
        for (const c of r.getElementsByTagName('c')) {
          const ci = colIdx(c.getAttribute('r')), t = c.getAttribute('t'), v = c.getElementsByTagName('v')[0], s = +c.getAttribute('s') || 0; let val = '';
          if (t === 's') val = ss[+v.textContent] || ''; else if (t === 'inlineStr') val = [...c.getElementsByTagName('t')].map(x => x.textContent).join('');
          else if (v) { val = v.textContent; if (t !== 'str' && t !== 'b' && t !== 'e' && dateXf.has(s) && !isNaN(+val)) val = serialToIso(+val) }
          row[ci] = String(val);
        }
      }
      out.push({ name: sh.getAttribute('name'), rows: Array.from(rows, r => r ? Array.from(r, v => v == null ? '' : v) : []) });
    }
    return out;
  };
  /* قراءة ملف مرفوع (xlsx بكودنا؛ xls/csv عبر SheetJS إن توفرت) */
  X.readFile = async file => {
    const buf = await file.arrayBuffer(), n = file.name.toLowerCase();
    if (n.endsWith('.xlsx') || n.endsWith('.xlsm')) { try { return await X.read(buf) } catch (e) { if (!window.XLSX) throw e } }
    if (window.XLSX) {
      const wb = XLSX.read(buf, { type: 'array', cellDates: true });
      return wb.SheetNames.map(nm => ({ name: nm, rows: XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, raw: false, dateNF: 'yyyy-mm-dd', defval: '' }).map(r => r.map(v => v == null ? '' : String(v))) }));
    }
    throw new Error('صيغة الملف غير مدعومة هنا. احفظ الملف بصيغة XLSX ثم أعد المحاولة.');
  };

  /* ---------- PDF (صفحة A4 أفقية لكل صورة JPEG) ---------- */
  /* pages: [{jpeg:Uint8Array, w, h}] → Uint8Array */
  TC.pdf = pages => {
    const parts = [], offs = []; let len = 0;
    const push = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length };
    const obj = (n, body) => { offs[n] = len; push(`${n} 0 obj\n`); push(body); push('\nendobj\n') };
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const N = pages.length; obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, `<< /Type /Pages /Count ${N} /Kids [${pages.map((p, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
    pages.forEach((p, i) => {
      const PW = p.pw || 841.89, PH = p.ph || 595.28, pg = 3 + i * 3, im = pg + 1, ct = pg + 2, content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
      obj(pg, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${im} 0 R >> >> /Contents ${ct} 0 R >>`);
      offs[im] = len; push(`${im} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`); push(p.jpeg); push('\nendstream\nendobj\n');
      obj(ct, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    });
    const total = 3 + N * 3, xr = len;
    push(`xref\n0 ${total}\n0000000000 65535 f \n`); for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
    push(`trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xr}\n%%EOF`);
    const out = new Uint8Array(len); let o = 0; for (const p of parts) { out.set(p, o); o += p.length } return out;
  };
  TC.canvasToJpeg = async (cv, q = 0.92) => { const b = await new Promise(r => cv.toBlob(r, 'image/jpeg', q)); return { jpeg: new Uint8Array(await b.arrayBuffer()), w: cv.width, h: cv.height } };
  /* قراءة صورة PNG مرفوعة → dataURL مع التحقق من الشفافية/الأبعاد وتصغيرها عند الحاجة */
  TC.readPng = file => new Promise((res, rej) => {
    if (!file) return rej(new Error('لا يوجد ملف'));
    if (file.type !== 'image/png') return rej(new Error('يجب أن تكون الصورة بصيغة PNG (يفضل بخلفية شفافة)'));
    const fr = new FileReader(); fr.onerror = () => rej(new Error('تعذر قراءة الملف'));
    fr.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('الصورة غير صالحة')); im.onload = () => {
      const max = 700, k = Math.min(1, max / Math.max(im.width, im.height)); if (k === 1 && file.size < 700 * 1024) return res(fr.result);
      const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/png'));
    }; im.src = fr.result };
    fr.readAsDataURL(file);
  });
  TC.readImgData = file => new Promise((res, rej) => { const fr = new FileReader(); fr.onerror = () => rej(new Error('تعذر قراءة الملف')); fr.onload = () => { const im = new Image(); im.onerror = () => rej(new Error('الصورة غير صالحة')); im.onload = () => { const k = Math.min(1, 500 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); res(c.toDataURL('image/png')) }; im.src = fr.result }; fr.readAsDataURL(file) });
})();
