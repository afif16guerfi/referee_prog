/* توليد وفحص الشبكات (خادم + متصفح). المباراة = [رقم المستضيف, رقم الضيف] */
(function(g){
function gen(n){const m=n+n%2,k=m-1,R=[];for(let r=0;r<k;r++){const L=[];const add=(h,a)=>{if(h<n&&a<n)L.push([h+1,a+1])};
r%2?add(k,r):add(r,k);for(let d=1;d<m/2;d++){const a=(r+d)%k,b=(r-d+k)%k;d%2?add(a,b):add(b,a)}R.push(L)}return R}
const legs=(R,dbl)=>dbl?R.concat(R.map(r=>r.map(([h,a])=>[a,h]))):R;
function check(n,R){const seen=new Set();if(!Number.isInteger(n)||n<2||n>40||!Array.isArray(R)||!R.length||R.length>80)return'عدد الفرق أو الجولات غير صالح';
for(let i=0;i<R.length;i++){const u=new Set();for(const x of R[i]){const[h,a]=x,w='الجولة '+(i+1)+': ';if(!h||!a)return w+'مقابلة ناقصة، اختر الفريقين أو احذف الصف';
if(![h,a].every(t=>Number.isInteger(t)&&t>=1&&t<=n))return w+'رقم فريق خارج النطاق';if(h==a)return w+'فريق يواجه نفسه';
if(u.has(h)||u.has(a))return w+'فريق مكرر في الجولة';u.add(h).add(a);const p=Math.min(h,a)+'-'+Math.max(h,a);if(seen.has(p))return w+'المواجهة '+p+' مكررة';seen.add(p)}}return''}
function stats(n,R,dbl){const A=legs(R,dbl),warn=[];let breaks=0;const off=[];for(let t=1;t<=n;t++){let p='',d=0;A.forEach(r=>r.forEach(([h,a])=>{if(h!=t&&a!=t)return;const c=h==t?'H':'A';if(c==p)breaks++;p=c;d+=c=='H'?1:-1}));if(Math.abs(d)>1)off.push(t)}
const pairs=R.reduce((s,r)=>s+r.length,0);if(pairs<n*(n-1)/2)warn.push('مواجهات ناقصة: '+(n*(n-1)/2-pairs));if(breaks)warn.push('تكرار الاستضافة/الضيافة المتتالي: '+breaks+' مرة');if(off.length)warn.push('اختلال التوازن للفرق: '+off.join('، '));return{breaks,off,warn,matches:pairs*(dbl?2:1),rounds:A.length}}
/* الفرق المتاحة للخانة s من المقابلة k في الجولة i */
function avail(n,R,i,k,s){const used=new Set(),busy=new Set();R.forEach((r,x)=>r.forEach(([h,a],y)=>{if(x==i&&y==k)return;if(x==i)busy.add(h).add(a);if(h&&a)used.add(h<a?h+'-'+a:a+'-'+h)}));
const o=R[i][k][1-s],ok=(a,b)=>a!=b&&!used.has(a<b?a+'-'+b:b+'-'+a),T=Array.from({length:n},(_,t)=>t+1).filter(t=>!busy.has(t));return T.filter(t=>o?ok(t,o):T.some(u=>ok(t,u)))}
/* إكمال الشبكة مع الإبقاء على المواجهات المختارة؛ null عند التعذر */
function fill(n,R){const kept=R.map(r=>r.filter(([h,a])=>h&&a).map(m=>[...m]));if(!kept.some(r=>r.length))return gen(n);
const T=n+n%2-1,per=n>>1;if(kept.slice(T).some(r=>r.length))return null;const out=Array.from({length:T},(_,i)=>kept[i]||[]);if(check(n,out))return null;
const m=n+n%2,key=(a,b)=>a<b?a+'-'+b:b+'-'+a;
/* الفريق m عند العدد الفردي هو الراحة؛ نملأ أولًا الخانة الأقل خيارات مع إعادة المحاولة */
for(let t=0;t<60;t++){const res=out.map(r=>r.map(x=>[...x])),used=new Set(res.flat().map(([a,b])=>key(a,b))),busy=res.map(r=>new Set(r.flat())),home=Array(m+1).fill(0);res.flat().forEach(([h])=>home[h]++);let steps=0;
const go=()=>{let best;for(let i=0;i<T;i++){if(busy[i].size>=(n%2&&busy[i].has(m)?m:n%2?m:n))continue;for(let a=1;a<=m;a++){if(busy[i].has(a))continue;const o=[];for(let b=1;b<=m;b++)if(b!=a&&!busy[i].has(b)&&!used.has(key(a,b)))o.push(b);if(!o.length)return false;if(!best||o.length<best.o.length||(o.length==best.o.length&&t&&Math.random()<.2))best={i,a,o}}}
if(!best)return true;if(++steps>3000)return false;const{i,a,o}=best;if(t)o.sort(()=>Math.random()-.5);
for(const b of o){const pair=home[a]<=home[b]?[a,b]:[b,a],real=a<=n&&b<=n;busy[i].add(a).add(b);used.add(key(a,b));if(real){res[i].push(pair);home[pair[0]]++}if(go())return true;busy[i].delete(a);busy[i].delete(b);used.delete(key(a,b));if(real){res[i].pop();home[pair[0]]--}}return false};
if(go())return res}return null}
/* المواجهات المتاحة للخانة k في الجولة i: [المستضيف, الضيف] */
function pairs(n,R,i,k){const used=new Set(),busy=new Set(),out=[];R.forEach((r,x)=>r.forEach(([h,a],y)=>{if(x==i&&y==k)return;if(x==i)busy.add(h).add(a);if(h&&a)used.add(h<a?h+'-'+a:a+'-'+h)}));
for(let h=1;h<=n;h++)for(let a=1;a<=n;a++)if(h!=a&&!busy.has(h)&&!busy.has(a)&&!used.has(h<a?h+'-'+a:a+'-'+h))out.push([h,a]);return out}
/* تعارض مقابلة رزنامة جديدة مع أي مقابلة في المنافسة والصنف والمجموعة نفسها (خادم + متصفح) */
function clash(m,list,progs){const cup=x=>(progs||[]).find(p=>p.id===x.prog)?.kind==='cup';
for(const x of list){if(x.id===m.id||x.cat!==m.cat||x.grp!==m.grp||cup(x)!==cup(m))continue;const s=t=>t===m.t1||t===m.t2;
if(x.round===m.round&&(s(x.t1)||s(x.t2)))return{x,why:'فريق يلعب مرتين في الجولة'};
if(s(x.t1)&&s(x.t2)&&!(x.leg&&m.leg&&x.leg!==m.leg))return{x,why:'المواجهة مبرمجة مسبقًا'}}return null}
const RR={clash,pairs,avail,fill,gen,legs,check,stats};typeof module<'u'?module.exports=RR:g.RR=RR})(this);
