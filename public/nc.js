/* إدارة الشبكات والرزنامات وبرمجة الجولات (window.NCX) */
(function(){
const X=window.NCX={};let tab='net',N=null,C=[],F={},D=null,busy=false;
const ORD='الأولى الثانية الثالثة الرابعة الخامسة السادسة السابعة الثامنة التاسعة العاشرة'.split(' ');
const rname=i=>'الجولة '+(ORD[i]||i+1),comps=[['league','البطولة'],['cup','الكأس']];
const load=async()=>{try{[N,C]=await Promise.all([api('GET','/api/nc/networks'),api('GET','/api/nc/calendars')]);go()}catch(e){toast(e.message)}};
const sel=(l,k,items)=>`<label>${l}<select onchange="NCX.f('${k}',this.value)"><option value="">— اختر —</option>${opt(items,F[k])}</select></label>`;
const btn=(t,f,c='')=>`<button class="btn ${c}" onclick="NCX.${f}">${t}</button>`;
const table=(h,rows)=>`<div class="tw rtw"><table class="rt"><thead><tr>${h.map(x=>`<th>${x}</th>`).join('')}</tr></thead>${rows.map(r=>`<tr>${r.map((c,i)=>`<td data-l="${h[i]}">${c}</td>`).join('')}</tr>`).join('')||`<tr><td class="em" colspan="${h.length}">لا توجد بيانات بعد.</td></tr>`}</table></div>`;
/* المستضيف أولًا في DOM فيظهر على اليمين */
const grid=(c,label)=>RR.legs(c.rounds,c.double).map((r,i)=>`<div class="gh">${rname(i)}</div>`+table(['المستضيف','الضيف'],r.map(([h,a])=>[esc(label(h)),esc(label(a))]))).join('');
X.page=()=>{if(!N){load();return'<div class="em">جارٍ التحميل…</div>'}
const bar=`<div class="bar">${[['net','الشبكات'],['cal','الرزنامات'],['prog','برمجة من رزنامة']].map(([k,t])=>btn(t,`tab('${k}')`,tab==k?'pr':'')).join('')}</div>`;
const arch=`<label class="ck"><input type="checkbox" ${F.arch?'checked':''} onchange="NCX.arch()"> إظهار المؤرشفة</label>`,vis=L=>L.map((x,i)=>[x,i]).filter(([x])=>F.arch||x.status!='archived');
const ar=(k,x,i)=>btn(x.status=='archived'?'استرجاع':'أرشفة',`status('${k}',${i},'${x.status=='archived'?'draft':'archived'}')`);
if(tab=='net')return bar+`<div class="bar">${btn('+ شبكة جديدة','net()','pr')}${arch}</div>`+table(['الاسم','الفرق','الجولات','النوع','الإنشاء','آخر تعديل',''],vis(N).map(([x,i])=>[esc(x.name),x.n,RR.legs(x.rounds,x.double).length,x.double?'ذهاب وإياب':'ذهاب',fd((x.created||'').slice(0,10)),fd((x.at||'').slice(0,10)),btn('عرض',`view('net',${i})`)+btn('PDF',`pdf('net',${i})`)+btn('تعديل',`net(${i})`)+btn('نسخ',`net(${i},1)`)+ar('networks',x,i)+btn('حذف',`del('networks','${x._id}')`,'dg')]));
if(tab=='cal')return bar+`<div class="bar">${btn('+ رزنامة جديدة','cal()','pr')}${arch}</div>`+table(['الرزنامة','الصنف','المجموعة','الحالة',''],vis(C).map(([x,i])=>{const ok=x.status=='approved';return[esc(x.name),esc(x.catName),esc(x.grpName),ok?'معتمدة':x.status=='archived'?'مؤرشفة':'مسودة',btn('عرض',`view('cal',${i})`)+btn('PDF',`pdf('cal',${i})`)+(ok?btn('إلغاء الاعتماد',`status('calendars',${i},'draft')`):btn('اعتماد',`status('calendars',${i},'approved')`,'pr')+btn('تعديل الفرق',`cal(${i})`)+btn('المواجهات',`fix(${i})`))+btn('نسخ',`copy(${i})`)+ar('calendars',x,i)+btn('حذف',`del('calendars','${x._id}')`,'dg')]}));
return bar+prog()};
X.tab=t=>{tab=t;D=null;N=null;go()};
X.view=(t,i)=>{const c=(t=='net'?N:C)[i];openM(esc(c.name),1);setM(grid(c,t=='net'?h=>h:h=>nm('teams',c.teams[h-1])=='—'?c.names[h-1]:nm('teams',c.teams[h-1])),[{t:'إغلاق',f:closeM}])};
X.del=(k,id)=>ask('حذف نهائي؟ المقابلات المبرمجة لا تُحذف.',async()=>{try{await api('DELETE',`/api/nc/${k}/${id}`);await load()}catch(e){toast(e.message)}});
const send=async(path,id,body)=>{if(busy)return;busy=true;try{await api(id?'PUT':'POST','/api/nc/'+path+(id?'/'+id:''),body);closeM();toast('تم الحفظ');await load()}catch(e){$('#er').textContent=e.message}finally{busy=false}};
/* محرر المواجهات بالأزرار */
function editor(el,R,n,done){const draw=()=>{const s=(v,d)=>`<select ${d} style="width:auto">${opt([[0,'—'],...Array.from({length:n()},(_,k)=>[k+1,k+1])],v)}</select>`,b=(a,t)=>`<button type="button" class="btn" data-a="${a}">${t}</button>`;
el.innerHTML=R.map((r,i)=>`<div class="gh">${rname(i)} ${b('add:'+i,'+ مقابلة')} ${b('delr:'+i,'حذف الجولة')}</div>`+r.map((m,k)=>`<div class="bar" data-p="${i}:${k}">${s(m[0],'data-s="0" aria-label="المستضيف"')} × ${s(m[1],'data-s="1" aria-label="الضيف"')}${b('swap','⇄')}${b('up','↑')}${b('down','↓')}<select data-mv style="width:auto" aria-label="نقل إلى جولة">${opt(R.map((_,x)=>[x,rname(x)]),i)}</select>${b('del','✕')}</div>`).join('')).join('')+b('addr','+ جولة');done()};
const pos=t=>t.closest('[data-p]').dataset.p.split(':').map(Number);
el.onclick=e=>{const t=e.target.closest('[data-a]');if(!t)return;const[a,x]=t.dataset.a.split(':');if(a=='addr')R.push([]);else if(a=='add')R[x].push([0,0]);else if(a=='delr')R.splice(x,1);else{const[i,k]=pos(t),r=R[i];if(a=='swap')r[k].reverse();else if(a=='del')r.splice(k,1);else{const y=k+(a=='up'?-1:1);if(r[y])[r[k],r[y]]=[r[y],r[k]]}}draw()};
el.onchange=e=>{const t=e.target,[i,k]=pos(t);if(t.dataset.s)R[i][k][t.dataset.s]=+t.value;else R[+t.value].push(...R[i].splice(k,1));draw()};draw();return draw}
async function pdf(c,label){if(!window.jspdf||!window.html2canvas)return toast('تعذر تحميل مكتبة PDF');toast('جارٍ إنشاء الملف…');let host,off=()=>{};try{if(window.pdfRtl)off=pdfRtl.on();await document.fonts.ready;
host=document.createElement('div');host.className='pv';host.style.cssText='position:absolute;left:-20000px;top:0;width:760px;border:0';document.body.appendChild(host);
const info=c.catName?`<p>${c.comp=='cup'?'الكأس':'البطولة'} | ${esc(c.catName)} | ${esc(c.grpName)}</p><p>الفرق: ${c.teams.map((_,i)=>esc(label(i+1))).join('، ')}</p>`:`<p>عدد الفرق: ${c.n}</p>`;
const doc=new jspdf.jsPDF({unit:'mm',format:'a4'});let y=8;
for(const block of [phead(false)+`<h2>${esc(c.name)}</h2>`+info,...grid(c,label).split('<div class="gh">').slice(1).map(s=>'<div class="gh">'+s),pfoot()]){if(!block)continue;host.innerHTML=`<div style="padding:4px">${block}</div>`;await imgsReady(host);if(window.pdfRtl)pdfRtl.scan(host);const cv=await html2canvas(host.firstChild,{scale:2,backgroundColor:'#fff'}),ht=cv.height*194/cv.width,w=ht>280?194*280/ht:194;if(y+Math.min(ht,280)>289){doc.addPage();y=8}doc.addImage(cv.toDataURL('image/png'),'PNG',8,y,w,Math.min(ht,280));y+=Math.min(ht,280)+2}
doc.save(c.name+'.pdf')}catch(e){toast('تعذر إنشاء الملف')}finally{off();host&&host.remove()}}
const label=(t,c)=>t=='net'?h=>h:h=>by('teams',c.teams[h-1])?.name||c.names[h-1];
X.pdf=(t,i)=>{const c=(t=='net'?N:C)[i];pdf(c,label(t,c))};
const put=async(k,o,patch)=>{try{await api(o._id&&patch?'PUT':'POST','/api/nc/'+k+(patch?'/'+o._id:''),{...o,...(patch||{name:o.name+' (نسخة)',status:'draft'})});await load()}catch(e){toast(e.message)}};
const used=c=>S.matches.some(m=>m.calId==c._id);
X.status=(k,i,s)=>{const o=(k=='networks'?N:C)[i];if(s=='approved'&&o.teams.some(t=>!by('teams',t)))return toast('أعد ربط الفرق أولًا');put(k,o,{status:s})};
X.copy=i=>put('calendars',C[i]);
X.fix=i=>{const c=C[i];if(used(c))return toast('لا يمكن تعديل المواجهات: توجد مقابلات مبرمجة من هذه الرزنامة');const R=JSON.parse(JSON.stringify(c.rounds));openM('تعديل المواجهات',1);setM('<div id="ed"></div><div class="err" id="er"></div>',[{t:'حفظ',c:'pr',f:()=>send('calendars',c._id,{...c,rounds:R})},{t:'إلغاء',f:closeM}]);editor($('#ed'),R,()=>c.n,()=>$('#er').textContent=RR.check(c.n,R))};
X.arch=()=>{F.arch=!F.arch;go()};
X.net=(i,copy)=>{const o=N[i],id=o&&!copy?o._id:'';openM(id?'تعديل الشبكة':'شبكة جديدة',1);
setM(`<div class="g2"><label>اسم الشبكة<input id="nn" value="${esc(o?o.name+(copy?' (نسخة)':''):'')}"></label><label>عدد الفرق<input id="nt" type="number" min="2" max="40" value="${o?o.n:4}"></label></div><label class="ck"><input type="checkbox" id="nd" ${!o||o.double?'checked':''}> ذهاب وإياب</label><p><button class="btn" id="ng">توليد تلقائي</button></p><div id="ed"></div><div id="ns"></div><div class="err" id="er"></div>`,
[{t:'حفظ',c:'pr',f:()=>send('networks',id,{name:$('#nn').value,n:+$('#nt').value,double:$('#nd').checked,rounds:R,status:o&&!copy?o.status:'draft'})},{t:'إلغاء',f:closeM}]);
let R=o?JSON.parse(JSON.stringify(o.rounds)):[[]],draw;const show=()=>{const n=+$('#nt').value,e=RR.check(n,R);$('#er').textContent=e;const s=e?null:RR.stats(n,R,$('#nd').checked);$('#ns').innerHTML=s?`<p>${s.rounds} جولة، ${s.matches} مقابلة</p>${s.warn.map(w=>`<div class="wn w">⚠ ${w}</div>`).join('')}`:''};
const mount=()=>draw=editor($('#ed'),R,()=>Math.min(40,+$('#nt').value||0),show);
$('#ng').onclick=()=>{const n=+$('#nt').value;if(n>=2&&n<=40){R=RR.gen(n);mount()}};
$('#nt').onchange=()=>draw();$('#nd').onchange=show;mount()};
X.cal=i=>{const o=C[i],v=o?{...o,teams:[...o.teams]}:{name:'',comp:'league',cat:'',grp:'',netId:'',teams:[]};
const draw=()=>{const net=N.find(x=>x._id==v.netId),src=o||net,groups=by('cats',v.cat)?.groups||[];
const s=(l,k,items,dis)=>`<label>${l}<select data-k="${k}" ${dis?'disabled':''}><option value="">— اختر —</option>${opt(items,v[k])}</select></label>`;
setM(`<label>اسم الرزنامة<input id="cn" value="${esc(v.name)}"></label><div class="g2">${s('المنافسة','comp',comps)}${s('الصنف','cat',catO())}${s('المجموعة','grp',groups.map(g=>[g.id,g.name]))}${s('الشبكة','netId',N.filter(x=>x.status!='archived').map(x=>[x._id,x.name+' ('+x.n+')']),o)}</div>${src?Array.from({length:src.n},(_,j)=>s('الفريق '+(j+1),'t'+j,S.teams.filter(t=>!v.teams.includes(t.id)||v.teams[j]==t.id).map(t=>[t.id,t.name]))).join(''):''}<div class="err" id="er"></div>`,
[{t:'حفظ',c:'pr',f:()=>{if(!src)return $('#er').textContent='اختر الشبكة';const teams=Array.from({length:src.n},(_,j)=>v.teams[j]||'');
send('calendars',o&&o._id,{...v,n:src.n,double:src.double,rounds:src.rounds,teams,names:teams.map(t=>nm('teams',t)),catName:nm('cats',v.cat),grpName:gn(v.cat,v.grp)})}},{t:'إلغاء',f:closeM}]);
mEl.querySelectorAll('select[data-k]').forEach(e=>{const k=e.dataset.k;if(/^t\d/.test(k))e.value=v.teams[k.slice(1)]||'';e.onchange=()=>{if(/^t\d/.test(k))v.teams[k.slice(1)]=e.value;else v[k]=e.value;if(k=='cat')v.grp='';if(k=='netId')v.teams=[];draw()}});$('#cn').oninput=e=>v.name=e.target.value};
openM(o?'تعديل الرزنامة':'رزنامة جديدة',1);draw()};
/* ===== برمجة الجولة داخل مقابلات الموسم الحالي ===== */
X.f=(k,v)=>{F[k]=v;const K=['comp','cat','grp','cal','round'];K.slice(K.indexOf(k)+1).forEach(x=>F[x]='');D=null;go()};
function prog(){const L=C.filter(c=>c.status=='approved'&&c.comp==F.comp&&c.cat==F.cat&&c.grp==F.grp),c=L.find(x=>x._id==F.cal);
const h=`<div class="bar">${sel('المنافسة','comp',comps)}${sel('الصنف','cat',catO())}${sel('المجموعة','grp',(by('cats',F.cat)?.groups||[]).map(g=>[g.id,g.name]))}${sel('الرزنامة','cal',L.map(x=>[x._id,x.name]))}${sel('الجولة','round',c?RR.legs(c.rounds,c.double).map((_,i)=>[String(i),rname(i)]):[])}</div>`;
if(!c||!F.round)return h;
if(c.teams.some(t=>!by('teams',t)))return h+'<div class="em">بعض فرق الرزنامة غير موجودة في هذا الموسم. أعد ربطها من «تعديل الفرق».</div>';
if(!D){D=RR.legs(c.rounds,c.double)[+F.round].map(([a,b],i)=>{const id=`c${c._id}_${F.round}_${i}`,m=by('matches',id),t1=c.teams[a-1];
return m?{id,old:m,t1:m.t1,t2:m.t2,date:m.date,time:m.time,stad:m.stad}:{id,t1,t2:c.teams[b-1],date:'',time:'',stad:by('teams',t1).stad||''}});
const r=S.rounds.find(x=>x.name==rname(+F.round));S.matches.filter(m=>r&&m.calId==c._id&&m.round==r.id&&!D.some(d=>d.id==m.id)).forEach(m=>D.push({id:m.id,old:m,t1:m.t1,t2:m.t2,date:m.date,time:m.time,stad:m.stad}));D.sort((a,b)=>(a.old?.ord??99)-(b.old?.ord??99))}
const ts=(d,i,k)=>`<select style="width:auto" onchange="NCX.d(${i},'${k}',this.value);go()"><option value="">— فريق —</option>${opt(c.teams.map(t=>[t,nm('teams',t)]),d[k])}</select>`;
return h+table(['المستضيف × الضيف','التاريخ','التوقيت','الملعب',''],D.map((d,i)=>{const lock=d.old&&(d.old.done||d.old.status!='scheduled'),dis=lock?'disabled':'';
const inp=(k,t)=>`<input type="${t}" ${dis} value="${d[k]}" onchange="NCX.d(${i},'${k}',this.value)">`;
return[(d.manual&&!d.old?ts(d,i,'t1')+' × '+ts(d,i,'t2'):`<b>${esc(nm('teams',d.t1))} × ${esc(nm('teams',d.t2))}</b>`)+`${d.old?' <span class="lb">مبرمجة</span>':''}`,inp('date','date'),inp('time','time'),`<select ${dis} onchange="NCX.d(${i},'stad',this.value)"><option value="">— اختر —</option>${opt(S.stad.map(s=>[s.id,s.name]),d.stad)}</select>`,lock?btn('فتح',`open('${d.id}')`):btn('⇄ عكس',`swap(${i})`)+btn('↑',`move(${i},-1)`)+btn('↓',`move(${i},1)`)]}))+`<div class="bar">${btn('حفظ برمجة الجولة','save()','pr')}${btn('+ مقابلة يدوية','add()')}${btn('تقرير الجولة (PDF)','report()')}</div><div class="err" id="er"></div>`}
X.xlsx=()=>{if(!window.XLSX)return toast('تعذر تحميل مكتبة Excel');const L=(sv.one?S.matches.filter(m=>m.id==sv.one):S.matches.filter(flt)).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));if(!L.length)return toast('لا توجد مقابلات للتصدير');
const ws=XLSX.utils.aoa_to_sheet([['التاريخ','التوقيت','المستضيف','الضيف','الملعب','الصنف','المجموعة','الجولة','الحكم الرئيسي','المساعد الأول','المساعد الثاني'],...L.map(m=>[fd(m.date),m.time,nm('teams',m.t1),nm('teams',m.t2),nm('stad',m.stad),nm('cats',m.cat),gn(m.cat,m.grp),nm('rounds',m.round),...[0,1,2].map(i=>m.refs[i]?nm('ref',m.refs[i]):S.set.unset)])]);ws['!cols']=Array(11).fill({wch:18});const wb=XLSX.utils.book_new();wb.Workbook={Views:[{RTL:true}]};XLSX.utils.book_append_sheet(wb,ws,'المقابلات');XLSX.writeFile(wb,'برنامج-المقابلات.xlsx')};
X.d=(i,k,v)=>D[i][k]=v;
X.swap=i=>{const d=D[i];[d.t1,d.t2]=[d.t2,d.t1];d.stad=by('teams',d.t1)?.stad||'';go()};
X.open=id=>mform(id);
X.add=()=>{D.push({id:`c${F.cal}_${F.round}_x${uid()}`,manual:1,t1:'',t2:'',date:'',time:'',stad:''});go()};
X.move=(i,s)=>{if(D[i+s]){[D[i],D[i+s]]=[D[i+s],D[i]];go()}};
const round=()=>{const name=rname(+F.round);let r=S.rounds.find(x=>x.name==name);if(!r)S.rounds.push(r={id:uid(),name});return r.id};
X.save=async()=>{if(busy)return;const E=t=>$('#er').textContent=t,c=C.find(x=>x._id==F.cal);
const rows=D.filter(d=>!(d.old&&(d.old.done||d.old.status!='scheduled'))&&(d.date||d.time||d.old));
if(rows.some(d=>!d.t1||!d.t2||d.t1==d.t2))return E('اختر فريقين مختلفين لكل مقابلة.');if(!rows.length)return E('أدخل بيانات مقابلة واحدة على الأقل.');if(rows.some(d=>!d.date||!d.time||!d.stad))return E('أكمل التاريخ والتوقيت والملعب لكل مقابلة بدأت برمجتها.');
busy=true;let prev;try{await flush();prev=S;S=JSON.parse(JSON.stringify(S));const rid=round(),ms=[];
for(const d of rows){let m=by('matches',d.id);if(!m){let p=[...S.progs].sort((a,b)=>b.from.localeCompare(a.from)).find(p=>(p.kind=='cup')==(c.comp=='cup')&&p.from<=d.date&&d.date<=p.to);
if(!p){const ds=rows.map(x=>x.date).sort();p={id:uid(),name:'برمجة '+c.name+' - '+rname(+F.round),kind:c.comp,ctitle:c.comp=='cup'?c.name:'',from:ds[0],to:ds[ds.length-1]};S.progs.push(p)}
m={id:d.id,prog:p.id,orig:p.id,status:'scheduled',moves:0,refs:['','',''],notes:'',round:rid,cat:c.cat,grp:c.grp,calId:c._id};S.matches.push(m)}
else{const P=by('progs',m.prog);if(P&&(d.date<P.from||d.date>P.to))throw Error('التاريخ خارج فترة «'+P.name+'». عدّلها من شاشة المقابلة.')}
Object.assign(m,{t1:d.t1,t2:d.t2,date:d.date,time:d.time,stad:d.stad,ord:D.indexOf(d)});ms.push(m)}
for(const m of ms){const s=stadConf(m)[0];if(s)throw Error(sdesc(s));for(const r of m.refs.filter(Boolean)){const k=conf(r,m)[0];if(k)throw Error(cdesc(r,k));if(confW(r,m).length&&!confirm(wdesc(r,m,confW(r,m)[0])+' متابعة؟'))throw Error('أُلغي الحفظ')}}
await api('PUT','/api/data?season='+encodeURIComponent(SID),{data:S});D=null;go();toast('حُفظت '+ms.length+' مقابلة')}catch(e){if(prev)S=prev;E(e.message)}finally{busy=false}};
X.report=()=>{const r=S.rounds.find(x=>x.name==rname(+F.round));if(!r||!S.matches.some(m=>m.calId==F.cal&&m.round==r.id))return toast('احفظ برمجة الجولة أولًا');sv.f={round:r.id,cat:F.cat,grp:F.grp};sv.one='';page='rep';go()};
})();
