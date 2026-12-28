/* توليد وفحص الشبكات (خادم + متصفح). المباراة = [رقم المستضيف, رقم الضيف] */
(function(g){
function gen(n){const m=n+n%2,k=m-1,R=[];for(let r=0;r<k;r++){const L=[];const add=(h,a)=>{if(h<n&&a<n)L.push([h+1,a+1])};
r%2?add(k,r):add(r,k);for(let d=1;d<m/2;d++){const a=(r+d)%k,b=(r-d+k)%k;d%2?add(a,b):add(b,a)}R.push(L)}return R}
const legs=(R,dbl)=>dbl?R.concat(R.map(r=>r.map(([h,a])=>[a,h]))):R;
function check(n,R){const seen=new Set();if(!Number.isInteger(n)||n<2||n>40||!Array.isArray(R)||!R.length||R.length>80)return'عدد الفرق أو الجولات غير صالح';
for(let i=0;i<R.length;i++){const u=new Set();for(const x of R[i]){const[h,a]=x,w='الجولة '+(i+1)+': ';
if(![h,a].every(t=>Number.isInteger(t)&&t>=1&&t<=n))return w+'رقم فريق خارج النطاق';if(h==a)return w+'فريق يواجه نفسه';
if(u.has(h)||u.has(a))return w+'فريق مكرر في الجولة';u.add(h).add(a);const p=Math.min(h,a)+'-'+Math.max(h,a);if(seen.has(p))return w+'المواجهة '+p+' مكررة';seen.add(p)}}return''}
function stats(n,R,dbl){const A=legs(R,dbl),warn=[];let breaks=0;const off=[];for(let t=1;t<=n;t++){let p='',d=0;A.forEach(r=>r.forEach(([h,a])=>{if(h!=t&&a!=t)return;const c=h==t?'H':'A';if(c==p)breaks++;p=c;d+=c=='H'?1:-1}));if(Math.abs(d)>1)off.push(t)}
const pairs=R.reduce((s,r)=>s+r.length,0);if(pairs<n*(n-1)/2)warn.push('مواجهات ناقصة: '+(n*(n-1)/2-pairs));if(breaks)warn.push('تكرار الاستضافة/الضيافة المتتالي: '+breaks+' مرة');if(off.length)warn.push('اختلال التوازن للفرق: '+off.join('، '));return{breaks,off,warn,matches:pairs*(dbl?2:1),rounds:A.length}}
const RR={gen,legs,check,stats};typeof module<'u'?module.exports=RR:g.RR=RR})(this);
