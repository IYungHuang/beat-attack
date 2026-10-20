const R={C:6,R:5,L:1};const ids=[];for(const k in R)for(let i=0;i<R[k];i++)ids.push(k+i);
const W={drop:{C:70,R:25,L:5},goal:{C:55,R:35,L:10},basic:{C:75,R:22,L:3},adv:{C:40,R:45,L:15}};
function draw(n,w){const pool=ids.slice(),out=[];while(out.length<n){const tot=pool.reduce((s,id)=>s+w[id[0]],0);let r=Math.random()*tot,i=0;for(;i<pool.length;i++){r-=w[pool[i][0]];if(r<=0)break}out.push(pool.splice(Math.min(i,pool.length-1),1)[0])}return out}
const runs=5000;const res={all:[],allButL:[]};
for(let k=0;k<runs;k++){const own=new Set(['C0','C1']);let coins=150,m=0,tB=null;// starter + tut goal pick approx
 while(own.size<12&&m<300){m++;
  const goals=(Math.random()<0.75)+(Math.random()<0.25)+(Math.random()<0.6);
  const take=o=>{const nw=o.filter(x=>!own.has(x));if(nw.length){own.add(nw.sort((a,b)=>'LRC'.indexOf(a[0])-'LRC'.indexOf(b[0]))[0])}else coins+=30};
  for(let g=0;g<goals;g++)take(draw(3,W.goal));
  if(Math.random()<0.6){take(draw(1,W.drop))}
  coins+=Math.floor(3000/25)+(Math.random()<0.6?60:0);
  while(coins>=250){coins-=250;take(draw(5,W.adv))}
  if(tB===null&&[...own].filter(x=>x[0]!=='L').length===11)tB=m;
 }
 res.all.push(m);res.allButL.push(tB??m)}
const q=(a,p)=>a.slice().sort((x,y)=>x-y)[Math.floor(a.length*p)];
for(const k in res)console.log(k,'P25',q(res[k],.25),'median',q(res[k],.5),'P90',q(res[k],.9));
