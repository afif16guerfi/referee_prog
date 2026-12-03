// يتحقق أن مُنقّي التصميم في الخادم يحتفظ بـ role=footer وhideEmpty ويُسقط الحقول المجهولة (بلا express/mongodb)
const mount = require('../../designer.js'); const routes = {}; const store = { ddes: [] };
const S = (v, n = 200) => String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n);
const C = n => ({ findOne: async q => n === 'dbg' ? { _id: 'b1', cat: 'c1', kind: 'participation', w: 1123, h: 794, archived: false } : n === 'dcat' ? { _id: 'c1' } : null, insertOne: async d => store[n].push(d), find: () => ({ toArray: async () => [] }) });
try { mount({ R: (m, p, a, fn) => { routes[m + ' ' + p] = fn }, C, bad: (r, m) => { throw new Error(m) }, audit() {}, rid: () => 'a'.repeat(12), S, SL: S }) } catch (e) { console.error('mount:', e.message); process.exit(2) }
const it = (o) => ({ id: 'aaaaaa01', type: 'text', x: 10, y: 700, w: 500, h: 40, st: { f: 'Cairo', z: 22, w: 500, c: '#000000' }, runs: [{ t: 't', s: 'Stage entraineur FAF 1 - S2' }], ...o });
(async () => {
  const body = { name: 't', bg: 'b1', kind: 'participation', doc: { w: 1123, h: 794, items: [it({ role: 'footer', hidden: true }), it({ id: 'aaaaaa02', hideEmpty: true, role: 'evil', zzz: 1 }), it({ id: 'aaaaaa03' })] } };
  let out; await routes['post /d/designs']({ body }, { json: x => { out = x } });
  const items = store.ddes[0].doc.items; const f = items[0], h = items[1], n = items[2];
  const t = (name, c) => { console.log((c ? 'PASS ' : 'FAIL ') + name); if (!c) process.exitCode = 1 };
  t('role=footer محفوظ', f.role === 'footer'); t('حالة الإخفاء محفوظة', f.hidden === true);
  t('hideEmpty محفوظ', h.hideEmpty === true); t('role مجهول يُسقط', h.role === undefined); t('حقل مجهول يُسقط', h.zzz === undefined);
  t('العنصر العادي بلا role ولا hideEmpty', n.role === undefined && n.hideEmpty === undefined);
})().catch(e => { console.error('ERR', e.message); process.exit(1) });
