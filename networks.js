/* الشبكات والرزنامات: مجموعتان مستقلتان عن المواسم */
const {ObjectId}=require('mongodb'),RR=require('./public/rr');
module.exports=(app,{auth,W},db)=>{for(const kind of ['networks','calendars']){const C=()=>db().collection('nc_'+kind),base='/api/nc/'+kind;
const clean=b=>{const d={name:String(b.name||'').trim().slice(0,80),n:+b.n,double:!!b.double,rounds:b.rounds,status:['approved','archived'].includes(b.status)?b.status:'draft'};
if(!d.name)return{error:'الاسم مطلوب'};const e=RR.check(d.n,d.rounds);if(e)return{error:e};
if(kind=='calendars'){for(const k of ['comp','cat','grp','catName','grpName','netId'])d[k]=String(b[k]||'');d.teams=b.teams;d.names=b.names;
if(!d.cat||!d.grp||!Array.isArray(d.teams)||d.teams.length!==d.n||!Array.isArray(d.names)||!d.teams.every(Boolean))return{error:'أكمل الصنف والمجموعة وكل الفرق'};
if(new Set(d.teams).size!==d.n)return{error:'لا يمكن اختيار الفريق نفسه لرقمين'}}return{d}};
const oid=(q,r)=>ObjectId.isValid(q.params.id)?new ObjectId(q.params.id):(r.status(404).json({error:'غير موجود'}),null);
app.get(base,auth,W(async(q,r)=>r.json(await C().find().sort({at:-1}).toArray())));
app.post(base,auth,W(async(q,r)=>{const{d,error}=clean(q.body||{});if(error)return r.status(400).json({error});const now=new Date(),key=String(q.body.key||'')||undefined;try{if(key)await C().createIndex({key:1},{unique:true,sparse:true});await C().insertOne({...d,...(key&&{key}),created:now,at:now})}catch(e){if(e.code!==11000)throw e}r.json({ok:true})}));
app.put(base+'/:id',auth,W(async(q,r)=>{const _id=oid(q,r);if(!_id)return;const{d,error}=clean(q.body||{});if(error)return r.status(400).json({error});
const x=await C().updateOne({_id,at:new Date(q.body.at)},{$set:{...d,at:new Date()}});x.matchedCount?r.json({ok:true}):r.status(409).json({error:'عُدّل هذا العنصر أو حُذف من جلسة أخرى. أعد تحميل الصفحة ثم حاول.'})}));
app.delete(base+'/:id',auth,W(async(q,r)=>{const _id=oid(q,r);if(!_id)return;
if(kind=='networks'&&await db().collection('nc_calendars').findOne({netId:q.params.id}))return r.status(409).json({error:'الشبكة مستعملة في رزنامة، لا يمكن حذفها'});
await C().deleteOne({_id});r.json({ok:true})}))}};
