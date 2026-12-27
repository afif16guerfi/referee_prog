/* ===== البرمجة انطلاقًا من صورة (window.SIX) =====
   الخطوات: تحديد الموسم/المنافسة/البرمجة/الصنف/المجموعة/الجولة ← رفع صورة ← تحليل ← مراجعة ← اعتماد.
   لا يُضاف أي شيء إلى S قبل «اعتماد البرمجة»، والمقابلة المضافة لها بنية المقابلة اليدوية نفسها. */
(function(){
const X=window.SIX={};
let open=false,T=null,ctl=null,tick=0;
const fresh=()=>({sid:SID,comp:'league',prog:'',cat:'',grp:'',round:'',img:'',rows:[],done:false,msg:'',err:'',report:null,busy:false});
const F={date:'التاريخ',time:'التوقيت',home:'الفريق المستضيف',away:'الفريق الضيف',stad:'الملعب'};
const kindOf=p=>p&&p.kind=='cup'?'cup':'league',compName=c=>c=='cup'?'الكأس':'البطولة';
const nz=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\u064b-\u065f\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/(^|\s)(ملعب|stade)(?=\s|$)/g,' ').replace(/[^0-9a-z\u0621-\u064a]+/g,' ').trim();
function lev(a,b){let p=[...Array(b.length+1).keys()];for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]==b[j-1]?0:1));p=c}return p[b.length]}
/* مطابقة الاسم المقروء مع القائمة المسجلة: تطابق تام = مؤكد، تقارب أو اقتراح النموذج = يحتاج مراجعة، وإلا يبقى فارغًا ليقرر المستخدم */
function match(raw,known,L){const k=nz(raw);if(!k)return{raw,v:'',sure:false};
const eq=L.filter(x=>nz(x.name)==k);if(eq.length==1)return{raw,v:eq[0].id,sure:true};
const s=known&&L.find(x=>x.name==known);if(s)return{raw,v:s.id,sure:false};
let best=null,bs=0;L.forEach(x=>{const n=nz(x.name),r=1-lev(k,n)/Math.max(k.length,n.length,1);if(r>bs){bs=r;best=x}});
return bs>=.82?{raw,v:best.id,sure:false}:{raw,v:'',sure:false}}
function row(m){const h=match(m.home,m.home_known,S.teams),a=match(m.away,m.away_known,S.teams),s=match(m.stadium,m.stadium_known,S.stad),u=new Set((m.unclear||[]).map(k=>k=='stadium'?'stad':k));
[['home',h],['away',a],['stad',s]].forEach(([k,x])=>{if(!x.sure)u.add(k)});
return{id:uid(),date:m.date||'',time:m.time||'',home:h,away:a,stad:s,u}}
const blankRow=()=>({id:uid(),date:'',time:'',home:{raw:'',v:''},away:{raw:'',v:''},stad:{raw:'',v:''},u:new Set()});

X.isOpen=()=>open;
X.close=()=>{open=false};
X.open=pid=>{if(!T||T.sid!=SID)T=fresh();open=true;const p=pid&&by('progs',pid);if(p){T.prog=p.id;T.comp=kindOf(p)}page='progs';sv.prog='';go();scrollTo(0,0)};

const ready=()=>T.prog&&T.cat&&T.grp&&T.round&&by('progs',T.prog)&&by('cats',T.cat)?.groups.some(g=>g.id==T.grp);
/* فحص صف واحد بقواعد الإضافة اليدوية + منع التكرار. extra: أسماء جديدة لم تُنشأ بعد */
function problem(r,temp){const P=by('progs',T.prog);
const miss=Object.keys(F).filter(k=>k=='date'||k=='time'?!r[k]:!r[k].v||(r[k].v=='+'&&!r[k].raw.trim()));
if(miss.length)return 'بيانات ناقصة: '+miss.map(k=>F[k]).join('، ');
const id=(x,L)=>x.v!='+'?x.v:(L.find(y=>nz(y.name)==nz(x.raw))?.id||'new:'+nz(x.raw));
const t1=id(r.home,S.teams),t2=id(r.away,S.teams),st=id(r.stad,S.stad);
if(t1==t2)return 'لا يمكن اختيار نفس الفريق مرتين';
if(P.from&&(r.date<P.from||r.date>P.to))return 'التاريخ خارج فترة البرمجة ('+fd(P.from)+' – '+fd(P.to)+')';
const dup=S.matches.find(m=>m.cat==T.cat&&m.grp==T.grp&&(m.round==T.round||m.date==r.date)&&((m.t1==t1&&m.t2==t2)||(m.t1==t2&&m.t2==t1)));
if(dup)return 'مقابلة مكررة: موجودة مسبقًا بتاريخ '+fd(dup.date)+' '+dup.time;
const c=stadConf({id:r.id,stad:st,date:r.date,time:r.time,status:'scheduled'});
if(c.length)return 'تعارض في الملعب: '+sdesc(c[0]);
if(temp){const o=temp.find(x=>x.stad==st&&x.date==r.date&&Math.abs(tmin(x.time)-tmin(r.time))<Math.max(1,slotMin()));if(o)return 'تعارض في الملعب مع صف آخر في هذه القائمة ('+o.time+')';
if(temp.some(x=>(x.t1==t1&&x.t2==t2)||(x.t1==t2&&x.t2==t1)))return 'المقابلة مكررة داخل هذه القائمة';
temp.push({stad:st,date:r.date,time:r.time,t1,t2})}
return ''}

/* ----- الواجهة ----- */
const sel=(k,l,o,first)=>`<label>${l}<select id="six-${k}" onchange="SIX.set('${k}',this.value)">${first===null?'':`<option value="">${first||'— اختر —'}</option>`}${o}</select></label>`;
/* القوائم المستعملة سابقًا في المنافسة المختارة تظهر أولًا */
function split(L,key){const used=new Set(S.matches.filter(m=>kindOf(by('progs',m.prog))==T.comp).map(m=>m[key])),a=L.filter(x=>used.has(x.id)),b=L.filter(x=>!used.has(x.id));
const o=l=>opt(l.map(x=>[x.id,x.name]),T[key]);return a.length&&b.length?`<optgroup label="مستعملة في ${compName(T.comp)}">${o(a)}</optgroup><optgroup label="أخرى">${o(b)}</optgroup>`:o(L)}
function cell(r,k){const bad=r.u.has(k)?' class="six-u"':'';
if(k=='date'||k=='time')return `<td data-l="${F[k]}"${bad}><input type="${k}" value="${esc(r[k])}" aria-label="${F[k]}" onchange="SIX.edit('${r.id}','${k}',this.value)"></td>`;
const L=k=='stad'?S.stad:S.teams,x=r[k],o=[...L].sort((a,b)=>a.name.localeCompare(b.name,'ar')).map(t=>[t.id,t.name]);
return `<td data-l="${F[k]}"${bad}><select aria-label="${F[k]}" onchange="SIX.edit('${r.id}','${k}',this.value)"><option value="">— اختر —</option><option value="+"${x.v=='+'?' selected':''}>➕ إضافة اسم جديد</option>${opt(o,x.v)}</select>${x.v=='+'?`<input value="${esc(x.raw)}" placeholder="الاسم الجديد" onchange="SIX.edit('${r.id}','${k}Raw',this.value)">`:''}${x.raw?`<small>في الصورة: ${esc(x.raw)}</small>`:''}</td>`}
function review(){const temp=[],n=T.rows.filter(r=>r.u.size).length;
return `<div class="cat"><b>مراجعة المقابلات المستخرجة (${T.rows.length})</b><p class="six-h">لم يُحفظ شيء بعد. ${n?`<b class="six-w">⚠ ${n} صف يحتوي على خانات غير مؤكدة (مظللة) — راجعها.</b>`:'راجع البيانات ثم اعتمد البرمجة.'}</p>
<div class="tw rtw"><table class="mtb rt six-t"><thead><tr>${Object.values(F).map((t,i)=>`<th${i==1?' class="thT"':''}>${t}</th>`).join('')}<th>الحالة</th><th></th></tr></thead>${T.rows.map(r=>{const p=problem(r,temp);return `<tr>${Object.keys(F).map(k=>cell(r,k)).join('')}<td data-l="الحالة">${p?`<span class="six-e">✖ ${esc(p)}</span>`:r.u.size?`<span class="six-w">⚠ للمراجعة</span> <button class="btn" onclick="SIX.ok('${r.id}')">صحيحة</button>`:'<span class="ok">✔ جاهزة</span>'}</td><td class="ac"><button class="btn dg" onclick="SIX.del('${r.id}')">حذف</button></td></tr>`}).join('')}</table></div>
<div class="bar"><button class="btn" onclick="SIX.add()">+ إضافة مقابلة يدويًا</button>${T.img?'<button class="btn" onclick="SIX.analyze()">↻ إعادة تحليل الصورة</button>':''}<button class="btn pr" onclick="SIX.approve()"${T.rows.length&&ready()?'':' disabled'}>✔ اعتماد البرمجة</button></div></div>`}
function report(){const R=T.report;return `<div class="cat"><b>تقرير الاعتماد</b><p class="${R.saved?'ok':'six-e'}">${esc(R.note)}</p>${R.ok.length?`<b class="ok">أُضيفت (${R.ok.length})</b><ul>${R.ok.map(t=>`<li>${esc(t)}</li>`).join('')}</ul>`:''}${R.no.length?`<b class="six-e">تعذر إدراجها (${R.no.length}) — ما زالت في الجدول لتصحيحها</b><ul>${R.no.map(x=>`<li>${esc(x[0])}: ${esc(x[1])}</li>`).join('')}</ul>`:''}</div>`}
X.page=()=>{if(T.sid!=SID)T={...fresh(),img:T.img};
const c=T.cat&&by('cats',T.cat),progs=S.progs.filter(p=>kindOf(p)==T.comp);
return `<div class="bar"><button class="btn" onclick="SIX.close();go()">← البرمجيات</button><b style="flex:1;font-size:18px">📷 البرمجة انطلاقًا من صورة</b></div>
<div class="cat"><b>1. بيانات البرمجة</b><div class="bar six-f">${`<label>الموسم الرياضي<select id="six-season" onchange="switchSeason(this.value).then(()=>SIX.open())">${opt(SEAS.map(s=>[s.id,s.name]),SID)}</select></label>`}${sel('comp','المنافسة',opt([['league','البطولة'],['cup','الكأس']],T.comp),null)}${sel('prog','البرمجة',opt(progs.map(p=>[p.id,p.name+' ('+fd(p.from)+' – '+fd(p.to)+')']),T.prog))}${sel('cat','الصنف',split(S.cats,'cat'))}${sel('grp','المجموعة',opt((c?c.groups:[]).map(g=>[g.id,g.name]),T.grp))}${sel('round','الجولة',split(S.rounds,'round'))}</div>${progs.length?'':`<p class="six-w">لا توجد برمجة لـ«${compName(T.comp)}» في هذا الموسم. <button class="btn" onclick="progEdit()">+ برمجة جديدة</button></p>`}</div>
<div class="cat"><b>2. الصورة</b>${ready()?'':'<p class="six-h">حدّد جميع الخانات أعلاه أولًا.</p>'}<div class="bar"><label class="btn pr six-b${ready()?'':' off'}">⬆ رفع صورة<input type="file" accept="image/*" hidden ${ready()?'':'disabled'} onchange="SIX.file(this.files[0])"></label><label class="btn six-b${ready()?'':' off'}">📷 التقاط بالكاميرا<input type="file" accept="image/*" capture="environment" hidden ${ready()?'':'disabled'} onchange="SIX.file(this.files[0])"></label>${T.img?'<button class="btn dg" onclick="SIX.drop()">حذف الصورة</button>':''}</div>
${T.img?`<a href="#" onclick="SIX.zoom();return false" title="تكبير"><img class="six-img" src="${T.img}" alt="معاينة صورة البرمجة"></a>`:''}
${T.busy?`<div class="six-busy" role="status"><span class="six-sp"></span> جارٍ تحليل الصورة… <span id="six-sec">0</span> ثانية <button class="btn" onclick="SIX.cancel()">إلغاء</button></div>`:T.img&&ready()?`<button class="btn pr" onclick="SIX.analyze()">🔍 تحليل الصورة</button>`:''}
${T.err?`<p class="six-e" role="alert">⛔ ${esc(T.err)}</p>`:''}${T.msg?`<p class="six-w">⚠ ${esc(T.msg)}</p>`:''}</div>
${T.report?report():''}${T.done&&!T.busy?review():''}${!T.done&&ready()?'<button class="btn" onclick="SIX.add()">أو أدخل المقابلات يدويًا في جدول المراجعة</button>':''}`};
const redraw=()=>{if(open&&page=='progs'){const y=scrollY;go();scrollTo(0,y)}};
const stop=()=>{ctl&&ctl.abort();ctl=null;clearInterval(tick);T.busy=false};

X.set=(k,v)=>{T[k]=v;if(k=='comp')T.prog='';if(k=='cat')T.grp='';T.report=null;redraw()};
X.file=f=>{if(!f)return;const u=URL.createObjectURL(f),im=new Image();
im.onload=()=>{const k=Math.min(1,2400/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*k);c.height=Math.round(im.height*k);const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);URL.revokeObjectURL(u);
stop();Object.assign(T,{img:c.toDataURL('image/jpeg',.9),rows:[],done:false,err:'',msg:'',report:null});redraw()};
im.onerror=()=>{URL.revokeObjectURL(u);T.err='تعذر فتح الملف. اختر صورة JPG أو PNG.';redraw()};im.src=u};
X.drop=()=>{stop();Object.assign(T,{img:'',rows:[],done:false,err:'',msg:'',report:null});redraw()};
X.zoom=()=>{openM('معاينة الصورة',1);setM(`<img src="${T.img}" style="width:100%" alt="">`,[{t:'إغلاق',f:closeM}])};
X.cancel=()=>{stop();redraw()};
X.analyze=()=>{if(T.busy||!T.img||!ready())return;
const run=async()=>{const P=by('progs',T.prog),mine=T,c=ctl=new AbortController();let sec=0;
Object.assign(T,{busy:true,err:'',msg:'',report:null});clearInterval(tick);tick=setInterval(()=>{const e=$('#six-sec');sec++;if(e)e.textContent=sec},1000);redraw();
try{const res=await fetch('/api/schedule/analyze',{method:'POST',signal:c.signal,headers:{'Content-Type':'application/json',Authorization:'Bearer '+TOK},body:JSON.stringify({image:T.img.split(',')[1],type:'image/jpeg',context:{season:seasonName(),competition:compName(T.comp),from:P.from,to:P.to,teams:S.teams.map(t=>t.name),stadiums:S.stad.map(s=>s.name)}})});
const j=await res.json().catch(()=>({}));if(res.status==401)return logout();if(!res.ok)throw new Error(j.error||'تعذر تحليل الصورة (رمز '+res.status+')');
if(mine!==T||c!==ctl)return;T.rows=j.matches.map(row);T.done=true;T.msg=j.warning||(T.rows.length?'':'لم يُعثر على أي مقابلة في الصورة.')}
catch(e){if(e.name=='AbortError')return;if(mine===T)T.err=e.message=='Failed to fetch'?'تعذر الاتصال بالخادم.':e.message}
if(c===ctl){clearInterval(tick);ctl=null;T.busy=false;redraw()}};
T.rows.length?ask('ستُستبدل الصفوف الحالية بنتيجة التحليل الجديد. متابعة؟',run):run()};
const find=id=>T.rows.find(r=>r.id==id);
X.edit=(id,k,v)=>{const r=find(id);if(!r)return;if(k=='date'||k=='time'){r[k]=v;r.u.delete(k)}else if(k.endsWith('Raw')){const f=k.slice(0,-3);r[f].raw=v.trim();r.u.delete(f)}else{r[k].v=v;r.u.delete(k)}redraw()};
X.ok=id=>{find(id)?.u.clear();redraw()};
X.add=()=>{T.done=true;T.rows.push(blankRow());redraw()};
X.del=id=>{T.rows=T.rows.filter(r=>r.id!=id);redraw()};
async function commit(){const note={ok:[],no:[],saved:true,note:''};
try{await flush()}catch(e){T.err='تعذر حفظ التغييرات السابقة، لم يُضف شيء.';return redraw()}
const left=[],seen=[];
for(const r of T.rows){const label=((r.home.v&&r.home.v!='+'?nm('teams',r.home.v):r.home.raw)||'؟')+' × '+((r.away.v&&r.away.v!='+'?nm('teams',r.away.v):r.away.raw)||'؟');
const p=problem(r);if(p){note.no.push([label,p]);left.push(r);continue}
const make=(x,a)=>{if(x.v!='+')return x.v;let o=S[a].find(y=>nz(y.name)==nz(x.raw));if(!o){o={id:uid(),name:x.raw.trim()};S[a].push(o)}return o.id};
const t1=make(r.home,'teams'),t2=make(r.away,'teams'),stad=make(r.stad,'stad');
S.matches.push({id:uid(),prog:T.prog,status:'scheduled',moves:0,round:T.round,cat:T.cat,grp:T.grp,date:r.date,time:r.time,stad,t1,t2,refs:['','',''],notes:'',orig:T.prog});
note.ok.push(nm('teams',t1)+' × '+nm('teams',t2)+' — '+fd(r.date)+' '+r.time)}
T.rows=left;
if(note.ok.length){save();try{await flush();note.note='تم الحفظ في قاعدة البيانات.'}catch(e){note.saved=false;
if(e.status==409||e.status==400){note.note='رفض الخادم الحفظ ولم تُضف أي مقابلة: '+e.message;note.ok=[];T.rows=[];T.done=false}
else note.note='تعذر الاتصال بالخادم: المقابلات أُضيفت في هذه الصفحة ولم تُحفظ بعد. لا تغلق الصفحة؛ ستُعاد محاولة الحفظ عند أي تعديل.'}}
else note.note='لم تُضف أي مقابلة.';
T.report=note;if(!T.rows.length){T.done=false;T.img=''}redraw()}
X.approve=()=>{if(!ready()||!T.rows.length)return;const n=T.rows.filter(r=>r.u.size).length;
ask(`إضافة المقابلات السليمة إلى: ${esc(nm('cats',T.cat))} | ${esc(gn(T.cat,T.grp))} | ${esc(nm('rounds',T.round))} (${esc(pn(T.prog))}).${n?`<br><b class="six-w">⚠ ${n} صف لم تتم مراجعة خاناته المظللة.</b>`:''}`,commit)};
})();
