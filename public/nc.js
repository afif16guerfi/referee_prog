/* إدارة الشبكات والرزنامات وبرمجة الجولات (window.NCX) */
(function(){
const X=window.NCX={};let tab='prog',N=null,C=[],F={},D=null,busy=false;
const ORD='الأولى الثانية الثالثة الرابعة الخامسة السادسة السابعة الثامنة التاسعة العاشرة'.split(' ');
const rname=i=>'الجولة '+(ORD[i]||i+1),comps=[['league','البطولة'],['cup','الكأس']];
const load=async()=>{try{[N,C]=await Promise.all([api('GET','/api/nc/networks'),api('GET','/api/nc/calendars')]);E={};M={};go()}catch(e){toast(e.message)}};
const sel=(l,k,items)=>`<label>${l}<select onchange="NCX.f('${k}',this.value)"><option value="">— اختر —</option>${opt(items,F[k])}</select></label>`;
const btn=(t,f,c='')=>`<button class="btn ${c}" onclick="NCX.${f}">${t}</button>`;
const table=(h,rows)=>`<div class="tw rtw"><table class="rt"><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead>${rows.map(r=>`<tr>${r.map((c,i)=>`<td data-l="${h[i]}">${c}</td>`).join('')}</tr>`).join('')||`<tr><td class="em" colspan="${h.length}">لا توجد بيانات بعد.</td></tr>`}</table></div>`;
/* المستضيف أولًا في DOM فيظهر على اليمين */
const grid=(c,label)=>RR.legs(c.rounds,c.double).map((r,i)=>`<div class="gh">${rname(i)}</div>`+table(['المستضيف','الضيف'],r.map(([h,a])=>[esc(label(h)),esc(label(a))]))).join('');
X.page=()=>{if(!N){load();return'<div class="em">جارٍ التحميل…</div>'+pProgs()}
const bar=`<div class="bar">${[['prog','برمجة المقابلات'],['net','إدارة الشبكات'],['cal','إدارة الرزنامات']].map(([k,t])=>btn(t,`tab('${k}')`,tab==k?'pr':'')).join('')}</div>`;
const arch=`<label class="ck"><input type="checkbox" ${F.arch?'checked':''} onchange="NCX.arch()"> إظهار المؤرشفة</label>`,vis=L=>L.map((x,i)=>[x,i]).filter(([x])=>F.arch||x.status!='archived');
const ar=(k,x,i)=>btn(x.status=='archived'?'استرجاع':'أرشفة',`status('${k}',${i},'${x.status=='archived'?'draft':'archived'}')`);
if(tab=='net')return bar+`<div class="bar">${btn('+ شبكة جديدة','net()','pr')}${arch}</div>`+table(['الاسم','الفرق','الجولات','النوع','الإنشاء','آخر تعديل',''],vis(N).map(([x,i])=>[esc(x.name),x.n,RR.legs(x.rounds,x.double).length,x.double?'ذهاب وإياب':'ذهاب',fd((x.created||'').slice(0,10)),fd((x.at||'').slice(0,10)),btn('عرض',`view('net',${i})`)+btn('PDF',`pdf('net',${i})`)+btn('تعديل',`net(${i})`)+btn('نسخ',`net(${i},1)`)+ar('networks',x,i)+btn('حذف',`del('networks','${x._id}')`,'dg')]));
if(tab=='cal')return bar+`<div class="bar">${btn('+ رزنامة جديدة','cal()','pr')}${arch}</div>`+table(['الرزنامة','الصنف','المجموعة','الحالة',''],vis(C).map(([x,i])=>{const ok=x.status=='approved';return[esc(x.name),esc(x.catName),esc(x.grpName),ok?'معتمدة':x.status=='archived'?'مؤرشفة':'مسودة',btn('عرض',`view('cal',${i})`)+btn('PDF',`pdf('cal',${i})`)+(ok?btn('إلغاء الاعتماد',`status('calendars',${i},'draft')`):btn('اعتماد',`status('calendars',${i},'approved')`,'pr')+btn('تعديل الفرق',`cal(${i})`)+btn('المواجهات',`fix(${i})`))+btn('نسخ',`copy(${i})`)+ar('calendars',x,i)+btn('حذف',`del('calendars','${x._id}')`,'dg')]}));
return bar+prog()+'<hr>'+pProgs()};
X.tab=t=>{tab=t;go()};
X.view=(t,i)=>{const c=(t=='net'?N:C)[i];openM(esc(c.name),1);setM(grid(c,t=='net'?h=>h:h=>nm('teams',c.teams[h-1])=='—'?c.names[h-1]:nm('teams',c.teams[h-1])),[{t:'إغلاق',f:closeM}])};
X.del=(k,id)=>ask('حذف نهائي؟ المقابلات المبرمجة لا تُحذف.',async()=>{try{await api('DELETE',`/api/nc/${k}/${id}`);await load()}catch(e){toast(e.message)}});
const send=async(path,id,body)=>{if(busy)return;busy=true;try{await api(id?'PUT':'POST','/api/nc/'+path+(id?'/'+id:''),body);closeM();toast('تم الحفظ');await load()}catch(e){$('#er').textContent=e.message}finally{busy=false}};
if(typeof document!='undefined'&&document.head){const st=document.createElement('style');st.textContent=`
.nc-row{display:grid;grid-template-columns:4em minmax(0,11em) minmax(0,11em) 4em;justify-content:center;align-items:center;gap:10px;margin:10px 0 2px;text-align:center}
.nc-row .btn{min-height:58px;white-space:normal}
.nc-tools{display:flex;justify-content:center;gap:4px;margin-bottom:8px}.nc-tools .btn{padding:2px 10px;font-size:.8em}
.nc-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(105px,1fr));gap:10px;margin:12px 0}.nc-tiles .btn{min-height:56px;white-space:normal}.nc-tiles .em{grid-column:1/-1}
@media(max-width:480px){.nc-row{grid-template-columns:2.8em 1fr 1fr 2.8em;gap:6px;font-size:.9em}}`;document.head.appendChild(st)}
/* شبكة المواجهات: صف لكل مقابلة واختيار الفرق من نافذة بحث */
const blank=n=>n>=2&&n<=40?Array.from({length:n+n%2-1},()=>Array.from({length:n>>1},()=>[0,0])):[[[0,0]]];
function picker(items,done){const w=document.createElement('div');w.style.cssText='position:fixed;inset:0;background:#0008;z-index:9999;display:flex;align-items:center;justify-content:center;padding:16px';
w.innerHTML=`<div dir="rtl" role="dialog" aria-label="اختيار الفريق" style="background:var(--card,#fff);color:inherit;border-radius:12px;padding:14px;width:100%;max-width:500px;max-height:80vh;overflow:auto"><input placeholder="ابحث عن فريق…" style="width:100%"><div class="nc-tiles"></div><button type="button" class="btn" data-x>إغلاق</button></div>`;
const list=w.querySelector('input+div'),show=q=>list.innerHTML=items.filter(([,l])=>l.includes(q)).map(([v,l])=>`<button type="button" class="btn" data-v="${v}" >${esc(l)}</button>`).join('')||'<div class="em">لا يوجد فريق متاح.</div>';
w.onclick=e=>{const v=e.target.dataset.v;if(v!==undefined)done(+v);if(v!==undefined||e.target==w||'x' in e.target.dataset)w.remove()};w.querySelector('input').oninput=e=>show(e.target.value.trim());document.body.appendChild(w);show('');w.querySelector('input').focus()}
function editor(el,R,n,done,label=t=>'الفريق '+t,dbl=()=>false){const draw=()=>{const b=(a,t)=>`<button type="button" class="btn" data-a="${a}">${t}</button>`;
el.innerHTML='<div class="nc-row"><span></span><small>الفريق الأول (المستضيف)</small><small>الفريق الثاني (الضيف)</small><span></span></div>'+R.map((r,i)=>`<div class="gh">${rname(i)} ${r.length<(n()>>1)?b('add:'+i,'+ مقابلة'):''} ${b('delr:'+i,'حذف الجولة')}</div>`+r.map((m,k)=>`<div data-p="${i}:${k}"><div class="nc-row"><b>ج${i+1}-م${k+1}</b>${[0,1].map(z=>`<button type="button" class="btn ${m[z]?'pr':''}" data-a="pick:${z}" aria-label="${z?'الفريق الثاني (الضيف)':'الفريق الأول (المستضيف)'}">${m[z]?esc(label(m[z])):'اختيار'}</button>`).join('')}<small>${dbl()?'إياب ج'+(R.length+i+1):''}</small></div><div class="nc-tools">${b('swap','⇄')}${b('up','↑')}${b('down','↓')}${b('del','حذف')}</div></div>`).join('')).join('')+b('addr','+ جولة');done()};
el.onclick=e=>{const t=e.target.closest('[data-a]');if(!t)return;const[a,x]=t.dataset.a.split(':');if(a=='addr')R.push([[0,0]]);else if(a=='add')R[x].push([0,0]);else if(a=='delr')R.splice(x,1);else{const[i,k]=t.closest('[data-p]').dataset.p.split(':').map(Number),r=R[i];
if(a=='pick')return picker([[0,'— إلغاء الاختيار —'],...RR.avail(n(),R,i,k,+x).map(v=>[v,label(v)])],v=>{r[k][x]=v;draw()});
if(a=='swap')r[k].reverse();else if(a=='del')r.splice(k,1);else{const y=k+(a=='up'?-1:1);if(r[y])[r[k],r[y]]=[r[y],r[k]]}}draw()};draw();return draw}
async function pdf(c,label){if(!window.jspdf||!window.html2canvas)return toast('تعذر تحميل مكتبة PDF');toast('جارٍ إنشاء الملف…');let host,off=()=>{};try{if(window.pdfRtl)off=pdfRtl.on();await document.fonts.ready;
host=document.createElement('div');host.className='pv';host.style.cssText='position:absolute;left:-20000px;top:0;width:760px;border:0';document.body.appendChild(host);
const info=c.catName?`<p>${c.comp=='cup'?'الكأس':'البطولة'} | ${esc(c.catName)} | ${esc(c.grpName)}</p><p>الفرق: ${c.teams.map((_,i)=>esc(label(i+1))).join('، ')}</p>`:`<p>عدد الفرق: ${c.n}</p>`;
const doc=new jspdf.jsPDF({unit:'mm',format:'a4'});let y=8;
for(const block of [phead(false)+`<h2>${esc(c.name)}</h2>`+info,...grid(c,label).split('<div class="gh">').slice(1).map(s=>'<div class="gh">'+s),pfoot()]){if(!block)continue;host.innerHTML=`<div style="padding:4px">${block}</div>`;await imgsReady(host);if(window.pdfRtl)pdfRtl.scan(host);const cv=await html2canvas(host.firstChild,{scale:2,backgroundColor:'#fff'}),ht=cv.height*194/cv.width,w=ht>280?194*280/ht:194;if(y+Math.min(ht,280)>289){doc.addPage();y=8}doc.addImage(cv.toDataURL('image/png'),'PNG',8,y,w,Math.min(ht,280));y+=Math.min(ht,280)+2}
doc.save(c.name+'.pdf')}catch(e){toast('تعذر إنشاء الملف')}finally{off();host&&host.remove()}}
const label=(t,c)=>t=='net'?h=>h:h=>by('teams',c.teams[h-1])?.name||c.names[h-1];
X.pdf=(t,i)=>{const c=(t=='net'?N:C)[i];pdf(c,label(t,c))};
const put=async(k,o,patch)=>{try{await api(o._id&&patch?'PUT':'POST','/api/nc/'+k+(patch?'/'+o._id:''),{...o,...(patch||{name:o.name+' (نسخة)',status:'draft',key:uid()+Date.now()})});await load()}catch(e){toast(e.message)}};
const used=c=>S.matches.some(m=>m.calId==c._id);
X.status=(k,i,s)=>{const o=(k=='networks'?N:C)[i];if(s=='approved'&&o.teams.some(t=>!by('teams',t)))return toast('أعد ربط الفرق أولًا');put(k,o,{status:s})};
X.copy=i=>put('calendars',C[i]);
X.fix=i=>{const c=C[i];if(used(c))return toast('لا يمكن تعديل المواجهات: توجد مقابلات مبرمجة من هذه الرزنامة');const R=JSON.parse(JSON.stringify(c.rounds));openM('تعديل المواجهات',1);setM('<div id="ed"></div><div class="err" id="er"></div>',[{t:'حفظ',c:'pr',f:()=>send('calendars',c._id,{...c,rounds:R})},{t:'إلغاء',f:closeM}]);editor($('#ed'),R,()=>c.n,()=>$('#er').textContent=RR.check(c.n,R),label('cal',c),()=>c.double)};
X.arch=()=>{F.arch=!F.arch;go()};
X.net=(i,copy)=>{const o=N[i],id=o&&!copy?o._id:'',key=uid()+Date.now();
let R=o?JSON.parse(JSON.stringify(o.rounds)):blank(4),draw;
const show=()=>{const n=+$('#nt').value,e=RR.check(n,R),s=e?null:RR.stats(n,R,$('#nd').checked);$('#er').textContent=e;$('#ns').innerHTML=s?`<p>${s.rounds} جولة، ${s.matches} مقابلة</p>${s.warn.map(w=>`<div class="wn w">⚠ ${w}</div>`).join('')}`:''};
const mount=()=>draw=editor($('#ed'),R,()=>Math.min(40,+$('#nt').value||0),show,undefined,()=>$('#nd').checked);
openM(id?'تعديل شبكة المواجهات':'شبكة مواجهات جديدة',1);
setM(`<div class="g2"><label>عنوان الشبكة أو المنافسة<input id="nn" value="${esc(o?o.name+(copy?' (نسخة)':''):'')}"></label><label>عدد الفرق المشاركة<input id="nt" type="number" min="2" max="40" value="${o?o.n:4}"></label></div><label class="ck"><input type="checkbox" id="nd" ${o?.double?'checked':''}> إضافة مرحلة الإياب آليًا (تعيد كل مواجهة معكوسة)</label><div id="ed"></div><div id="ns"></div><div class="err" id="er"></div>`,
[{t:'مسح الشبكة',c:'dg',f:()=>{if(confirm('مسح كل المواجهات؟')){R=blank(+$('#nt').value);mount()}}},
{t:'التوليد التلقائي',f:()=>{const n=+$('#nt').value;if(!(n>=2&&n<=40))return $('#er').textContent='عدد الفرق من 2 إلى 40';const x=RR.fill(n,R);if(!x)return $('#er').textContent='تعذر إكمال التوليد مع المواجهات المختارة. احذف بعضها ثم أعد المحاولة.';R=x;mount()}},
{t:'حفظ الشبكة',c:'pr',f:()=>send('networks',id,{name:$('#nn').value,n:+$('#nt').value,double:$('#nd').checked,rounds:R,status:o&&!copy?o.status:'draft',at:o?.at,key})},{t:'إلغاء',f:closeM}]);
$('#nt').onchange=()=>{if(!R.flat(2).some(Boolean))R=blank(+$('#nt').value);mount()};$('#nd').onchange=()=>draw();mount()};
X.cal=i=>{const o=C[i],v=o?{...o,teams:[...o.teams]}:{name:'',comp:'league',cat:'',grp:'',netId:'',teams:[]};
const draw=()=>{const net=N.find(x=>x._id==v.netId),src=o||net,groups=by('cats',v.cat)?.groups||[];
const s=(l,k,items,dis)=>`<label>${l}<select data-k="${k}" ${dis?'disabled':''}><option value="">— اختر —</option>${opt(items,v[k])}</select></label>`;
setM(`<label>اسم الرزنامة<input id="cn" value="${esc(v.name)}"></label><div class="g2">${s('المنافسة','comp',comps)}${s('الصنف','cat',catO())}${s('المجموعة','grp',groups.map(g=>[g.id,g.name]))}${s('الشبكة','netId',N.filter(x=>x.status!='archived').map(x=>[x._id,x.name+' ('+x.n+')']),o)}</div>${src?Array.from({length:src.n},(_,j)=>s('الفريق '+(j+1),'t'+j,S.teams.filter(t=>!v.teams.includes(t.id)||v.teams[j]==t.id).map(t=>[t.id,t.name]))).join(''):''}<div class="err" id="er"></div>`,
[{t:'حفظ',c:'pr',f:()=>{if(!src)return $('#er').textContent='اختر الشبكة';const teams=Array.from({length:src.n},(_,j)=>v.teams[j]||'');
send('calendars',o&&o._id,{...v,n:src.n,double:src.double,rounds:src.rounds,teams,names:teams.map(t=>nm('teams',t)),catName:nm('cats',v.cat),grpName:gn(v.cat,v.grp)})}},{t:'إلغاء',f:closeM}]);
mEl.querySelectorAll('select[data-k]').forEach(e=>{const k=e.dataset.k;if(/^t\d/.test(k))e.value=v.teams[k.slice(1)]||'';e.onchange=()=>{if(/^t\d/.test(k))v.teams[k.slice(1)]=e.value;else v[k]=e.value;if(k=='cat')v.grp='';if(k=='netId')v.teams=[];draw()}});$('#cn').oninput=e=>v.name=e.target.value};
openM(o?'تعديل الرزنامة':'رزنامة جديدة',1);draw()};
/* ===== برمجة الجولة داخل مقابلات الموسم الحالي ===== */
let E={},M={},season;const R=new Set(),locked=m=>m&&(m.done||m.status!='scheduled'),KEYS=['t1','t2','date','time','stad'];
const cur=()=>C.find(c=>c._id==F.cal),legs=c=>RR.legs(c.rounds,c.double);
X.f=(k,v)=>{F[k]=v;if(k!='cal'){F.cal=''}R.clear();E={};M={};go()};
X.pick=(i,on)=>{on?R.add(i):R.delete(i);go()};
X.all=on=>{R.clear();if(on)legs(cur()).forEach((_,i)=>R.add(i));go()};
/* الصفوف تُبنى من مقابلات الموسم الحالية، وE يحفظ تعديلات المستخدم فقط */
function rows(c,r){const rd=S.rounds.find(x=>x.name==rname(r)),base=legs(c)[r].map(([a,b],i)=>({id:`c${c._id}_${r}_${i}`,t1:c.teams[a-1],t2:c.teams[b-1]}));
const extra=[...new Set([...S.matches.filter(m=>rd&&m.calId==c._id&&m.round==rd.id).map(m=>m.id),...(M[r]||[])])].filter(id=>!base.some(d=>d.id==id)).map(id=>({id,t1:'',t2:'',manual:1}));
return[...base,...extra].map((d,i)=>{const old=by('matches',d.id);return{...d,date:'',time:'',stad:by('teams',d.t1)?.stad||'',...(old&&Object.fromEntries(KEYS.map(k=>[k,old[k]]))),ord:old?.ord??i,...E[d.id],old,r}}).sort((a,b)=>a.ord-b.ord)}
const all=()=>[...R].sort((a,b)=>a-b).flatMap(r=>rows(cur(),r));
const state=d=>d.date&&d.time&&d.stad&&d.old&&KEYS.every(k=>d[k]==d.old[k])?'مبرمجة':d.date||d.time||d.old?'تحتاج إلى استكمال أو حفظ':'غير مبرمجة';
function prog(){if(season!=SID){season=SID;E={};M={}}
const L=C.filter(c=>c.status!='archived'&&(!F.comp||c.comp==F.comp)&&(!F.cat||c.cat==F.cat)&&(!F.grp||c.grp==F.grp)),c=L.find(x=>x._id==F.cal);
let h=`<div class="bar">${sel('المنافسة','comp',comps)}${sel('الصنف','cat',catO())}${sel('المجموعة','grp',(by('cats',F.cat)?.groups||[]).map(g=>[g.id,g.name]))}${sel('الرزنامة','cal',L.map(x=>[x._id,x.name+' — '+x.catName+' '+x.grpName]))}${btn('+ رزنامة جديدة','cal()')}</div>`;
if(!c)return h;
if(c.status!='approved')return h+`<div class="em">الرزنامة مسودة. ${btn('اعتمادها الآن',`status('calendars',${C.indexOf(c)},'approved')`,'pr')}</div>`;
if(c.teams.some(t=>!by('teams',t)))return h+'<div class="em">بعض فرق الرزنامة غير موجودة في هذا الموسم. أعد ربطها من «إدارة الرزنامات».</div>';
h+=`<div class="bar">${btn('تحديد الكل','all(1)')}${btn('إلغاء التحديد','all(0)')}${legs(c).map((_,i)=>`<label class="ck"><input type="checkbox" ${R.has(i)?'checked':''} onchange="NCX.pick(${i},this.checked)"> ${rname(i)}</label>`).join('')}</div>`;
if(!R.size)return h;
h+=`<p><b>الجولات المحددة: ${R.size} — المقابلات: ${all().length}</b></p>`;
for(const r of [...R].sort((a,b)=>a-b)){h+=`<div class="gh">${rname(r)} ${btn('+ مقابلة يدوية',`add(${r})`)} ${btn('إزالة من القائمة',`pick(${r},false)`)}</div>`+table(['المستضيف × الضيف','الحالة','التاريخ','التوقيت','الملعب',''],rows(c,r).map(d=>{const dis=locked(d.old)?'disabled':'',k=`'${d.id}'`;
const inp=(f,t)=>`<input type="${t}" ${dis} value="${d[f]}" onchange="NCX.d(${k},'${f}',this.value)">`,ts=f=>`<select style="width:auto" onchange="NCX.d(${k},'${f}',this.value);go()"><option value="">— فريق —</option>${opt(c.teams.map(t=>[t,nm('teams',t)]),d[f])}</select>`;
return[d.manual&&!d.old?ts('t1')+' × '+ts('t2'):`<b>${esc(nm('teams',d.t1))} × ${esc(nm('teams',d.t2))}</b>`,`<span class="lb" id="st_${d.id}">${state(d)}</span>`,inp('date','date'),inp('time','time'),`<select ${dis} onchange="NCX.d(${k},'stad',this.value)"><option value="">— اختر —</option>${opt(S.stad.map(s=>[s.id,s.name]),d.stad)}</select>`,dis?btn('فتح',`open(${k})`):btn('⇄',`swap(${k})`)+btn('↑',`move(${k},-1)`)+btn('↓',`move(${k},1)`)+(d.old?btn('فتح',`open(${k})`):'')]}))}
return h+`<div class="bar">${btn('حفظ برمجة الجولات المحددة','save()','pr')}${btn('التقرير (PDF / Excel)','report()')}</div><div class="err" id="er"></div>`}
X.xlsx=()=>{if(!window.XLSX)return toast('تعذر تحميل مكتبة Excel');const L=(sv.one?S.matches.filter(m=>m.id==sv.one):S.matches.filter(flt)).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));if(!L.length)return toast('لا توجد مقابلات للتصدير');
const ws=XLSX.utils.aoa_to_sheet([['التاريخ','التوقيت','المستضيف','الضيف','الملعب','الصنف','المجموعة','الجولة','الحكم الرئيسي','المساعد الأول','المساعد الثاني'],...L.map(m=>[fd(m.date),m.time,nm('teams',m.t1),nm('teams',m.t2),nm('stad',m.stad),nm('cats',m.cat),gn(m.cat,m.grp),nm('rounds',m.round),...[0,1,2].map(i=>m.refs[i]?nm('ref',m.refs[i]):S.set.unset)])]);ws['!cols']=Array(11).fill({wch:18});const wb=XLSX.utils.book_new();wb.Workbook={Views:[{RTL:true}]};XLSX.utils.book_append_sheet(wb,ws,'المقابلات');XLSX.writeFile(wb,'برنامج-المقابلات.xlsx')};
const find=id=>all().find(d=>d.id==id),edit=(id,p)=>E[id]={...E[id],...p};
X.d=(id,f,v)=>{edit(id,{[f]:v});const e=$('#st_'+id);if(e)e.textContent=state(find(id))};
X.swap=id=>{const d=find(id);edit(id,{t1:d.t2,t2:d.t1,stad:by('teams',d.t2)?.stad||''});go()};
X.open=id=>{delete E[id];mform(id)};
X.add=r=>{(M[r]=M[r]||[]).push(`c${F.cal}_${r}_x${uid()}`);go()};
X.move=(id,s)=>{const L=rows(cur(),find(id).r),i=L.findIndex(d=>d.id==id);if(!L[i+s])return;[L[i],L[i+s]]=[L[i+s],L[i]];L.forEach((d,n)=>edit(d.id,{ord:n}));go()};
X.save=async()=>{if(busy)return;const err=t=>$('#er').textContent=t,c=cur();
const L=all().filter(d=>!locked(d.old)&&(d.old?[...KEYS,'ord'].some(k=>E[d.id]?.[k]!==undefined&&d[k]!==d.old[k]):d.date||d.time));
if(!L.length)return err('لا توجد بيانات جديدة أو معدلة للحفظ.');
const bad=L.find(d=>!d.date||!d.time||!d.stad||!d.t1||!d.t2||d.t1==d.t2);if(bad)return err(rname(bad.r)+': أكمل التاريخ والتوقيت والملعب وفريقين مختلفين.');
const pairs=new Set(legs(c).flat().map(([a,b])=>[c.teams[a-1],c.teams[b-1]].sort().join()));
const dup=L.find(d=>!d.old&&d.manual&&pairs.has([d.t1,d.t2].sort().join()));if(dup)return err(rname(dup.r)+': هذه المواجهة موجودة أصلًا في الرزنامة. برمجها من جولتها.');
busy=true;let prev;try{await flush();prev=S;S=JSON.parse(JSON.stringify(S));const ds=L.map(d=>d.date).sort(),ms=[];
for(const d of L){const name=rname(d.r);let rd=S.rounds.find(x=>x.name==name);if(!rd)S.rounds.push(rd={id:uid(),name});let m=by('matches',d.id);
if(!m){let p=[...S.progs].sort((a,b)=>b.from.localeCompare(a.from)).find(p=>(p.kind=='cup')==(c.comp=='cup')&&p.from<=d.date&&d.date<=p.to);
if(!p){p={id:uid(),name:'برمجة '+c.name+' '+ds[0],kind:c.comp,ctitle:c.comp=='cup'?c.name:'',from:ds[0],to:ds[ds.length-1]};S.progs.push(p)}
m={id:d.id,prog:p.id,orig:p.id,status:'scheduled',moves:0,refs:['','',''],notes:'',round:rd.id,cat:c.cat,grp:c.grp,calId:c._id};S.matches.push(m)}
else{const P=by('progs',m.prog);if(P&&(d.date<P.from||d.date>P.to))throw Error('التاريخ خارج فترة «'+P.name+'». عدّلها من شاشة المقابلة.')}
Object.assign(m,Object.fromEntries(KEYS.map(k=>[k,d[k]])),{ord:d.ord,leg:d.r<c.rounds.length?1:2});ms.push(m)}
for(const m of ms){const s=stadConf(m)[0];if(s)throw Error(sdesc(s));for(const r of m.refs.filter(Boolean)){const k=conf(r,m)[0];if(k)throw Error(cdesc(r,k));const w=confW(r,m)[0];if(w&&!confirm(wdesc(r,m,w)+' متابعة؟'))throw Error('أُلغي الحفظ')}}
await api('PUT','/api/data?season='+encodeURIComponent(SID),{data:S});E={};M={};go();toast('حُفظت '+ms.length+' مقابلة')}catch(e){if(prev)S=prev;err(e.message)}finally{busy=false}};
X.report=()=>{const c=cur(),r=R.size==1&&S.rounds.find(x=>x.name==rname([...R][0]));if(!S.matches.some(m=>m.calId==c._id))return toast('احفظ البرمجة أولًا');sv.f={cat:c.cat,grp:c.grp,...(r&&{round:r.id})};sv.one='';page='rep';go()};
})();
