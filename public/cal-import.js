/* استدعاء جولات الرزنامة داخل برمجة المقابلات + إظهار/إخفاء اسم الرزنامة لكل لوحة (window.CALI) */
(function(){
const X=window.CALI={};let C=null,fetching=false,pid='',cid='',busy=false;const sel=new Set();
const DEF={prog:true,assign:false,sched:false,rep:false};
X.on=k=>(S.set.showCal||{})[k]??DEF[k]??false;
X.set=(k,v)=>{S.set.showCal={...S.set.showCal,[k]:v};save();go()};
X.toggle=k=>`<label class="ck"><input type="checkbox" style="width:auto" ${X.on(k)?'checked':''} onchange="CALI.set('${k}',this.checked)"> إظهار اسم الرزنامة</label>`;
/* الاسم محفوظ مع المقابلة؛ المقابلات الأقدم يُجلب اسم رزنامتها من الخادم */
X.name=m=>{if(!m.calId)return'';if(m.calName)return m.calName;if(!C&&!fetching){fetching=true;api('GET','/api/nc/calendars').then(x=>{C=x;go()}).catch(()=>{}).finally(()=>fetching=false)}return C?.find(c=>c._id==m.calId)?.name||''};
X.tag=(m,k)=>{const n=k&&X.on(k)&&X.name(m);return n?`<div style="font-size:11px;font-weight:400;opacity:.8;white-space:normal">📅 ${esc(n)}</div>`:''};

const cur=()=>C.find(c=>c._id==cid),kind=p=>p.kind=='cup'?'cup':'league';
const missing=c=>c.teams.some(t=>!by('teams',t))?'بعض فرق الرزنامة غير موجودة في هذا الموسم.':!by('cats',c.cat)?.groups.some(g=>g.id==c.grp)?'صنف أو مجموعة الرزنامة غير موجودة في هذا الموسم.':c.comp!=kind(by('progs',pid))?'نوع منافسة الرزنامة (بطولة/كأس) لا يطابق نوع هذه البرمجة.':'';
/* مقابلات الجولة r كما ستُضاف؛ المعرف هو نفسه المستعمل في «برمجة المقابلات» فلا تتكرر */
const build=(c,r)=>RR.legs(c.rounds,c.double)[r].map(([a,b],i)=>{const id=`c${c._id}_${r}_${i}`,t1=c.teams[a-1];
return{id,calMatch:id,calId:c._id,calName:c.name,calRound:r,ord:i,leg:r<c.rounds.length?1:2,t1,t2:c.teams[b-1],cat:c.cat,grp:c.grp,date:'',time:'',stad:by('teams',t1)?.stad||'',prog:pid,orig:pid,status:'scheduled',moves:0,refs:['','',''],notes:''}});

X.open=async p=>{pid=p;cid='';sel.clear();openM('استدعاء جولة من الرزنامة',1);setM('<div class="em">جارٍ التحميل…</div>',[{t:'إغلاق',f:closeM}]);
try{C=await api('GET','/api/nc/calendars');draw()}catch(e){toast(e.message);closeM()}};
function draw(){const c=cid&&cur(),err=c&&missing(c);let h=`<label>الرزنامة<select onchange="CALI.cal(this.value)"><option value="">— اختر —</option>${opt(C.filter(x=>x.status=='approved').map(x=>[x._id,x.name+' — '+x.catName+' '+x.grpName]),cid)}</select></label>`;
if(!C.some(x=>x.status=='approved'))h+='<div class="em">لا توجد رزنامة معتمدة. اعتمد رزنامة من «إدارة الرزنامات» أولًا.</div>';
if(err)h+=`<div class="wn w">⚠ ${err}</div>`;
else if(c){h+=`<p>${c.comp=='cup'?'الكأس':'البطولة'} | ${esc(nm('cats',c.cat))} | ${esc(gn(c.cat,c.grp))}</p><p style="font-size:13px">الرزنامة لا تحتوي تاريخًا ولا توقيتًا: يُملأ الملعب من ملعب المستضيف، وتُحدِّد التاريخ والتوقيت من زر «تعديل».</p>`+
RR.legs(c.rounds,c.double).map((_,r)=>{const L=build(c,r),old=L.filter(m=>by('matches',m.id)),full=old.length==L.length,where=[...new Set(old.map(m=>pn(by('matches',m.id).prog)))].join('، ');
return `<div class="cat" style="margin:8px 0"><label class="ck"><input type="checkbox" style="width:auto" ${sel.has(r)?'checked':''} ${full?'disabled':''} onchange="CALI.pick(${r},this.checked)"> <b>${NCX.rname(r)}</b> (${L.length} مقابلات)</label>${old.length?`<div class="wn w">⚠ ${full?'استُدعيت سابقًا':old.length+' من مقابلاتها موجودة سابقًا، ستُضاف الناقصة فقط'} — ${esc(where)}</div>`:''}<div style="font-size:13px">${L.map(m=>`${esc(nm('teams',m.t1))} × ${esc(nm('teams',m.t2))} — ${esc(nm('stad',m.stad))}`).join('<br>')}</div></div>`}).join('')}
setM(h+'<div class="err" id="er"></div>',[{t:'استدعاء وإضافة إلى البرمجة',c:'pr',f:run},{t:'إغلاق',f:closeM}])}
X.cal=v=>{cid=v;sel.clear();draw()};
X.pick=(r,on)=>{on?sel.add(r):sel.delete(r)};

async function run(){if(busy)return;const er=t=>$('#er').textContent=t,c=cid&&cur();
if(!c||missing(c)||!sel.size)return er('اختر رزنامة وجولة واحدة على الأقل.');
busy=true;let prev;try{await flush();prev=S;S=JSON.parse(JSON.stringify(S));let n=0;
for(const r of [...sel].sort((a,b)=>a-b)){const name=NCX.rname(r);let rd=S.rounds.find(x=>x.name==name);
if(!rd){rd={id:uid(),name};let at=-1;for(let j=r-1;j>=0&&at<0;j--)at=S.rounds.findIndex(x=>x.name==NCX.rname(j));at<0?S.rounds.push(rd):S.rounds.splice(at+1,0,rd)}
for(const m of build(c,r)){if(by('matches',m.id))continue;m.round=rd.id;const bad=RR.clash(m,S.matches,S.progs);
if(bad)throw Error(`${name}: ${nm('teams',m.t1)} × ${nm('teams',m.t2)} — ${bad.why} (${pn(bad.x.prog)}). لم تُضف أي مقابلة.`);S.matches.push(m);n++}}
if(!n)throw Error('هذه الجولات موجودة مسبقًا.');
await api('PUT','/api/data?season='+encodeURIComponent(SID),{data:S});closeM();go();toast('أُضيفت '+n+' مقابلة')}
catch(e){if(prev)S=prev;er(e.message)}finally{busy=false}}
})();
