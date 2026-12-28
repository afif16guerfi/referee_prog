/* ===== لوحة تعيين الحكام مع الفلترة (window.ABX) =====
   الفلاتر تغيّر العرض فقط. التعيين المباشر يطبّق قواعد نافذة التعيين نفسها، مع منع التعارض المباشر دائمًا من هذه اللوحة. */
(function(){
const X=window.ABX={};
const KEYS=['comp','prog','cat','grp','round','date'];
const RL=['الحكم الرئيسي','الحكم المساعد الأول','الحكم المساعد الثاني'];
let F=null,sid='';
const key=()=>'ra_af_'+SID;
function load(){if(sid==SID&&F)return;sid=SID;try{F=JSON.parse(sessionStorage.getItem(key()))||{}}catch(e){F={}}}
const keep=()=>{try{sessionStorage.setItem(key(),JSON.stringify(F))}catch(e){}};
const val=(m,k)=>k=='comp'?(by('progs',m.prog)?.kind=='cup'?'cup':'league'):m[k];
/* كل فلتر تُبنى خياراته من المقابلات المطابقة لما قبله؛ الاختيار الذي لم يعد موجودًا يُلغى */
function cascade(){let L=S.matches;const O={};
for(const k of KEYS){O[k]=[...new Set(L.map(m=>val(m,k)).filter(Boolean))];if(F[k]&&!O[k].includes(F[k]))F[k]='';if(F[k])L=L.filter(m=>val(m,k)==F[k])}
return{O,L}}
const idx=(a,id)=>S[a].findIndex(x=>x.id==id);
const state=m=>{const n=m.refs.filter(Boolean).length;return n==3?['full','✔ مكتملة التعيين']:n?['part','◐ غير مكتملة ('+n+'/3)']:['none','✖ بدون حكام']};

X.page=()=>{load();const{O,L}=cascade();keep();
const grpName=id=>{const c=S.cats.find(c=>c.groups.some(g=>g.id==id));return c?(F.cat?'':c.name+' - ')+gn(c.id,id):'—'};
const s=(k,l,all,items)=>`<label>${l}<select id="abx-${k}" onchange="ABX.set('${k}',this.value)"><option value="">${all}</option>${opt(items,F[k])}</select></label>`;
const rows=(F.nor?L.filter(m=>!m.refs.some(Boolean)):[...L]).sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||idx('cats',a.cat)-idx('cats',b.cat));
const count=c=>L.filter(m=>state(m)[0]==c).length;
/* الحكام المشغولون حسب التاريخ والتوقيت (للتعطيل داخل القوائم) */
const busy=new Map();S.matches.forEach(m=>{if(lateOpen(m)||!m.date||!m.time)return;m.refs.forEach(r=>{if(!r)return;const k=r+'|'+m.date+'|'+m.time;(busy.get(k)||busy.set(k,[]).get(k)).push(m.id)})});
const refs=[...S.ref].sort((a,b)=>a.name.localeCompare(b.name,'ar'));
const refCell=(m,i)=>{const r=m.refs[i]||'',cs=r?conf(r,m):[],ws=r?confW(r,m):[];
const o=refs.filter(x=>x.active||x.id==r).map(x=>{const other=m.refs.some((y,j)=>j!=i&&y==x.id),b=!lateOpen(m)&&(busy.get(x.id+'|'+m.date+'|'+m.time)||[]).some(id=>id!=m.id);return `<option value="${x.id}"${x.id==r?' selected':''}${(other||b)&&x.id!=r?' disabled':''}>${esc(x.name)}${x.id==r?'':other?' (مختار)':b?' (مشغول)':''}</option>`}).join('');
const tx=[...cs.map(c=>cdesc(r,c)),...ws.map(c=>wshort(m,c))];
return `<td data-l="${RL[i]}" class="rf${cs.length?' bad':ws.length?' wx':''}"><select id="abx-${m.id}-${i}" aria-label="${RL[i]}" onchange="ABX.ref('${m.id}',${i},this.value)"><option value="">${esc(S.set.unset)}</option>${o}</select>${tx.length?`<div class="abx-n">⚠ ${esc(tx.join(' | '))}</div>`:''}</td>`};
const table=rows.length?`<div class="tw rtw abx-w"><table class="mtb rt abx"><thead><tr><th>التاريخ</th><th class="thT">التوقيت</th><th>الصنف</th><th>المجموعة</th><th>الجولة</th><th>الفريقان</th><th>الملعب</th>${RL.map(x=>`<th>${x}</th>`).join('')}<th>الحالة</th><th></th></tr></thead>${rows.map(m=>{const st=state(m);return `<tr class="abx-${st[0]}"><td data-l="التاريخ">${fd(m.date)}</td><td data-l="التوقيت">${m.time}</td><td data-l="الصنف">${esc(nm('cats',m.cat))}</td><td data-l="المجموعة">${esc(gn(m.cat,m.grp))}</td><td data-l="الجولة">${esc(nm('rounds',m.round))}</td><td class="mc"><b>${esc(nm('teams',m.t1))} × ${esc(nm('teams',m.t2))}</b>${CALI.tag(m,'assign')}${lateBadge(m)}</td><td data-l="الملعب">${esc(nm('stad',m.stad))}</td>${[0,1,2].map(i=>refCell(m,i)).join('')}<td data-l="الحالة"><span class="abx-s ${st[0]}">${st[1]}</span></td><td class="ac"><button class="btn" onclick="mform('${m.id}',null,'refs')">تعيين الحكام</button></td></tr>`}).join('')}</table></div>`:'<div class="em">لا توجد مقابلات مطابقة للفلاتر.</div>';
return `<div class="bar abx-f"><label>الموسم الرياضي<select id="abx-season" onchange="switchSeason(this.value)">${opt(SEAS.map(x=>[x.id,x.name]),SID)}</select></label>
${s('comp','المنافسة','كل المنافسات',O.comp.map(c=>[c,c=='cup'?'الكأس':'البطولة']))}${s('prog','البرمجة','كل البرمجيات',O.prog.map(id=>[id,pn(id)]))}${s('cat','الصنف','جميع الأصناف',O.cat.sort((a,b)=>idx('cats',a)-idx('cats',b)).map(id=>[id,nm('cats',id)]))}${s('grp','المجموعة','جميع المجموعات',O.grp.map(id=>[id,grpName(id)]))}${s('round','الجولة','جميع الجولات',O.round.sort((a,b)=>idx('rounds',a)-idx('rounds',b)).map(id=>[id,nm('rounds',id)]))}${s('date','التاريخ (يوم محدد)','كل الأيام',O.date.sort().map(d=>[d,fd(d)]))}
<label class="ck"><input type="checkbox" style="width:auto" ${F.nor?'checked':''} onchange="ABX.set('nor',this.checked)"> المقابلات بدون حكام فقط</label><button class="btn" onclick="ABX.reset()">↺ إعادة ضبط الفلاتر</button>${CALI.toggle('assign')}</div>
<p>المقابلات المعروضة: <b>${rows.length}</b> — مكتملة: <b>${count('full')}</b>، غير مكتملة: <b>${count('part')}</b>، بدون حكام: <b>${count('none')}</b></p>${table}`};
const redraw=()=>{const y=scrollY,x=document.querySelector('.abx-w')?.scrollLeft;go();scrollTo(0,y);const w=document.querySelector('.abx-w');if(w&&x!=null)w.scrollLeft=x};
X.set=(k,v)=>{load();F[k]=v;keep();redraw()};
X.reset=()=>{F={};sid=SID;keep();redraw()};
X.ref=(id,i,v)=>{const m=by('matches',id);if(!m)return;const t={...m,refs:[0,1,2].map(j=>m.refs[j]||'')};t.refs[i]=v;
if(v&&t.refs.filter(x=>x==v).length>1){toast('لا يمكن اختيار نفس الحكم أكثر من مرة');return redraw()}
if(v){const c=conf(v,t)[0];if(c){redraw();openM('⛔ تعارض في التعيين');return setM(`<p>لا يمكن تعيين الحكم في مقابلتين في التوقيت نفسه.<br>${esc(cdesc(v,c))}</p>`,[{t:'حسنًا',c:'pr',f:closeM}])}}
const iss=[];t.refs.forEach(r=>{if(!r)return;conf(r,t).forEach(c=>iss.push({r,k:'d',c}));confW(r,t).forEach(c=>iss.push({r,k:'w',c}))});
const fr=v?iss.filter(x=>x.r==v&&!ackd(t,x.r,x.c,x.k)):[];
const apply=()=>{const ack=[...(m.ack||[]),...fr.map(x=>({r:x.r,k:x.k,o:x.c.id,at:new Date().toISOString()}))];m.refs=t.refs;m.ack=ack.filter(a=>iss.some(x=>x.r==a.r&&x.c.id==a.o&&x.k==a.k));save();redraw();toast('تم حفظ التعيين')};
if(!fr.length)return apply();redraw();confirmIssues(t,fr,apply)};
})();
