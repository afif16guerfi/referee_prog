/* اختبار مسارات /api/tc على الخادم الفعلي (شغّله أولًا: PORT=3111 tests/tc/start-test-server.sh) */
const B=process.env.BASE||'http://localhost:3111';let T='',fails=0,n=0;
const call=async(m,u,b)=>{const r=await fetch(B+u,{method:m,headers:{'Content-Type':'application/json',...(T?{Authorization:'Bearer '+T}:{})},body:b?JSON.stringify(b):undefined});const ct=r.headers.get('content-type')||'';return {s:r.status,j:ct.includes('json')?await r.json():await r.arrayBuffer()}};
const ok=(c,msg)=>{n++;if(!c){fails++;console.log('✗',msg)}else console.log('✓',msg)};
(async()=>{
 let r=await call('POST','/api/setup',{u:'admin',p:'password123',code:'setup'});T=r.j.token;ok(!!T,'إعداد الحساب');
 ok((await call('GET','/api/tc/summary')).s===200,'summary بعد الدخول');
 T='';ok((await call('GET','/api/tc/summary')).s===401,'رفض بدون توكن');T=(await call('POST','/api/login',{u:'admin',p:'password123'})).j.token;
 r=await call('POST','/api/tc/promotions',{name:'FAF 2 – التجمع الأول',level:'faf2',session:1,start:'2026-04-20',end:'2026-04-24',place:'الوادي'});ok(r.s===200&&r.j.promotion.level==='FAF 2','إنشاء دفعة + تطبيع المستوى');const P=r.j.promotion.id;
 ok((await call('POST','/api/tc/promotions',{name:'FAF 2 – التجمع الأول'})).s===409,'منع اسم دفعة مكرر');
 ok((await call('POST','/api/tc/promotions',{name:'x',start:'2026-04-25',end:'2026-04-24'})).s===400,'رفض نهاية قبل بداية');
 const ids=[];for(const [ar,en,dob] of [['حموده حسن','HAMOUDA Hacene','10/01/1983'],['بن عمر أحمد','BEN OMAR Ahmed','1980-02-03'],['قرفي حمزة','GARFI Hamza',''],['سالم ياسين','SALEM Yacine','05/05/1990'],['عبيد علي','OUBID Ali','']]){r=await call('POST','/api/tc/persons',{ar,en,dob,pob:'الوادي',pobEn:'El Oued',promotionId:P});ok(r.s===200,'إضافة '+ar);ids.push(r.j.person.id)}
 r=await call('GET','/api/tc/persons');ok(r.j.items.find(x=>x.ar==='حموده حسن').dob==='1983-01-10','تحويل التاريخ إلى ISO');ok(r.j.items[0].dobEn!==undefined,'dobEn تلقائي');
 r=await call('POST','/api/tc/persons',{ar:'حمودة  حسن',dob:'1983-01-10'});ok(r.s===409&&r.j.code==='DUP','اكتشاف تكرار (ة/ه ومسافات)');
 r=await call('POST','/api/tc/persons',{ar:'حمودة حسن',dob:'1990-01-01'});ok(r.s===200,'نفس الاسم بتاريخ ميلاد مختلف مسموح (تشابه أسماء)');
 r=await call('GET','/api/tc/persons?q=قرفي');ok(r.j.items.length===1,'بحث بالاسم');
 r=await call('GET','/api/tc/promotions/'+P);ok(r.j.persons.length===5,'أعضاء الدفعة 5');
 // ترقيم
 r=await call('POST','/api/tc/numbering/check',{date:'2026-04-22',start:445,count:5});ok(r.j.numbers.join()==='22042026/445,22042026/446,22042026/447,22042026/448,22042026/449','أرقام المثال في الطلب');
 const items=ids.slice(0,5).map(id=>({personId:id,fields:{nameAr:'اسم '+id,nameEn:'NAME '+id,dobAr:'10/01/1983',pobAr:'الوادي',dobEn:'10/01/1983',pobEn:'EL OUED'},render:{a:1}}));
 r=await call('POST','/api/tc/certs/issue',{kind:'federal',templateId:'faf2',promotionId:P,date:'2026-04-22',start:445,items});ok(r.s===200&&r.j.items.length===5,'إصدار 5 شهادات اتحادية');
 ok(r.j.items.map(x=>x.number).join()==='22042026/445,22042026/446,22042026/447,22042026/448,22042026/449','الأرقام متتالية مرتبطة بالأشخاص');
 ok(r.j.items.every((x,i)=>x.personId===ids[i]),'كل رقم مرتبط بالشخص الصحيح');const certs=r.j.items;
 r=await call('POST','/api/tc/certs/issue',{kind:'federal',templateId:'faf2',promotionId:P,date:'2026-04-22',start:448,items:[{personId:ids[0],fields:items[0].fields,render:{}}],allowDuplicates:true});ok(r.s===409&&r.j.code==='NUM_CONFLICT','منع رقم مكرر');
 r=await call('POST','/api/tc/certs/issue',{kind:'federal',templateId:'faf2',promotionId:P,date:'2026-04-22',start:450,items:[items[0]]});ok(r.s===409&&r.j.code==='PERSON_DUP','منع شهادة مكررة لنفس الشخص');
 r=await call('POST','/api/tc/numbering/check',{date:'2026-04-23',start:445,count:2});ok(r.j.conflicts.length===0&&r.j.serialOther.length===2,'تنبيه نفس الرقم التسلسلي بتاريخ آخر');
 r=await call('GET','/api/tc/numbering/last');ok(r.j.last.number==='22042026/449','حفظ آخر رقم مستعمل');
 r=await call('POST','/api/tc/certs/issue',{kind:'federal',templateId:'faf2',date:'2026-04-22',start:450,items:[]});ok(r.s===400,'رفض قائمة فارغة');r=await call('POST','/api/tc/certs/issue',{kind:'federal',templateId:'faf2',date:'2026-04-22',start:900,items:[items[0]]});ok(r.s===400&&r.j.code==='PROMOTION_REQUIRED','الإصدار خارج الدفعة مرفوض');
 r=await call('POST','/api/tc/certs/issue',{kind:'federal',templateId:'faf2',date:'2026-02-30',start:1,items:[items[0]]});ok(r.s===400,'رفض تاريخ غير صالح');
 // مشاركة
 const pit=ids.map(id=>({personId:id,fields:{nameAr:'م '+id,dob:'1983-01-10',pob:'الوادي',level:'FAF 2',session:1,start:'2026-04-20',end:'2026-04-24',place:'الوادي',footer:"L.W.F Eloued ‘Stage Entraineur FAF 2 - S1’"},render:{x:1}}));
 r=await call('POST','/api/tc/certs/issue',{kind:'participation',templateId:'p9',promotionId:P,items:pit});ok(r.s===200&&r.j.items.length===5,'إصدار شهادات مشاركة');const pc=r.j.items;
 r=await call('POST','/api/tc/certs/issue',{kind:'participation',templateId:'p9',promotionId:P,items:[pit[0]]});ok(r.s===409&&r.j.code==='PERSON_DUP','منع تكرار شهادة مشاركة');
 // pdf
 const pdf=Buffer.from('%PDF-1.4\n%fake\n').toString('base64');
 r=await call('PUT','/api/tc/certs/'+pc[0].id+'/pdf',{pdf});ok(r.s===200,'حفظ PDF');
 r=await call('PUT','/api/tc/certs/'+pc[1].id+'/pdf',{pdf:Buffer.from('nope').toString('base64')});ok(r.s===400,'رفض ملف غير PDF');
 const g=await fetch(B+'/api/tc/certs/'+pc[0].id+'/pdf',{headers:{Authorization:'Bearer '+T}});ok(g.status===200&&g.headers.get('content-type')==='application/pdf'&&(await g.text()).startsWith('%PDF'),'تنزيل PDF المحفوظ');
 // reissue
 r=await call('POST','/api/tc/certs/'+certs[1].id+'/reissue',{fields:{...items[1].fields,nameAr:'اسم مصحح',nameEn:'FIXED'},render:{b:2},note:'تصحيح'});ok(r.s===200&&r.j.cert.version===2&&r.j.cert.number===certs[1].number,'إعادة إصدار بنفس الرقم ونسخة 2');
 r=await call('GET','/api/tc/certs?kind=federal&history=1');ok(r.j.total===6,'الأرشيف يحتفظ بالنسخة القديمة');ok(r.j.items.some(x=>x.status==='superseded'),'حالة superseded');
 r=await call('GET','/api/tc/certs?kind=federal');ok(r.j.total===5,'الافتراضي: النسخ السارية');
 r=await call('GET','/api/tc/certs?q=مصحح');ok(r.j.total===1,'بحث بالاسم في الأرشيف');
 r=await call('GET','/api/tc/certs?number=447');ok(r.j.total===1,'بحث برقم الشهادة');
 r=await call('POST','/api/tc/certs/'+certs[2].id+'/cancel',{reason:'خطأ'});ok(r.s===200,'إلغاء شهادة');
 r=await call('POST','/api/tc/certs/issue',{kind:'federal',templateId:'faf2',promotionId:P,date:'2026-04-22',start:447,items:[{personId:ids[2],fields:items[2].fields,render:{}}],allowDuplicates:true});ok(r.s===409&&r.j.code==='NUM_CONFLICT','الرقم الملغى لا يُعاد استعماله');
 // حذف
 r=await call('DELETE','/api/tc/persons/'+ids[0]);ok(r.s===409,'منع حذف شخص له شهادات');
 r=await call('DELETE','/api/tc/promotions/'+P);ok(r.s===409,'منع حذف دفعة صدرت منها شهادات');
 r=await call('POST','/api/tc/persons',{ar:'مؤقت جديد'});const tmp=r.j.person.id;r=await call('DELETE','/api/tc/persons/'+tmp);ok(r.s===200,'حذف شخص بلا شهادات');
 // مسؤولون
 const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';
 r=await call('POST','/api/tc/officials',{name:'مسؤول 1',position:'president',stamp:png,sig:png});ok(r.s===200&&r.j.items[0].stamp&&r.j.items[0].active,'إضافة مسؤول بختم وتوقيع');
 r=await call('POST','/api/tc/officials',{name:'x',position:'president',stamp:'data:image/png;base64,AAAA'});ok(r.s===400,'رفض PNG غير صالح');
 r=await call('POST','/api/tc/officials',{name:'مسؤول 2',position:'president',mode:'name'});ok(r.j.items.filter(o=>o.position==='president'&&o.active).length===1,'مسؤول نشط واحد لكل منصب');
 r=await call('POST','/api/tc/officials',{name:'x',position:'king'});ok(r.s===400,'منصب غير صالح');
 // إعدادات / قوالب
 r=await call('GET','/api/tc/settings');ok(r.j.settings.footerPrefix==='L.W.F Eloued','إعدادات افتراضية');
 r=await call('PUT','/api/tc/templates/p3',{overrides:{colors:{c1:'#123456'}}});ok(r.s===200,'تخصيص قالب');r=await call('PUT','/api/tc/templates/faf2',{overrides:{}});ok(r.s===400,'قالب الاتحادية غير قابل للتعديل');
 r=await call('GET','/api/tc/summary');ok(r.j.federal===4&&r.j.participation===5&&r.j.promotions===1,'الإحصائيات: '+JSON.stringify([r.j.federal,r.j.participation,r.j.remaining]));
 r=await call('GET','/api/tc/audit?limit=5');ok(r.j.items.length>0,'سجل العمليات');
 // إدخال خبيث
 r=await call('POST','/api/tc/persons',{ar:{$ne:1},en:'<b>x</b>'});ok(r.s===200||r.s===400,'مدخلات غير نصية لا تُسقط الخادم');
 console.log(`\n${n-fails}/${n} نجح`);process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(2)});
