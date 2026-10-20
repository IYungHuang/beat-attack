const RAR = {FORESIGHT:'C',FORCELINK:'C',TIMESTOP:'R',ABSORB:'C',MIRROR:'R',GLITCHSIGHT:'R',FLOW:'R',OVERDRIVE:'C',FOG:'C',FAKE:'C',LOCK:'R',STEAL:'L'};
const IDS=Object.keys(RAR), NEED={C:7,R:6,L:4}, DUP={C:30,R:60,L:120};
const W={drop:{C:70,R:25,L:5},goal:{C:55,R:35,L:10},basic:{C:75,R:22,L:3},adv:{C:40,R:45,L:15}};
let s=7;const R=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};
function draw(n,w,cnt){const pool=IDS.filter(id=>cnt[id]<NEED[RAR[id]]||true),out=[];while(out.length<n&&pool.length){const tot=pool.reduce((a,id)=>a+w[RAR[id]],0);let r=R()*tot,i=0;for(;i<pool.length;i++){r-=w[RAR[pool[i]]];if(r<=0)break;}out.push(pool.splice(Math.min(i,pool.length-1),1)[0]);}return out;}
function run(packKind){const cnt={};IDS.forEach(i=>cnt[i]=0);cnt.FORESIGHT=1;let coins=0,m=0;
 const give=id=>{if(cnt[id]<NEED[RAR[id]])cnt[id]++;else coins+=DUP[RAR[id]];};
 const pick=o=>{const need=o.filter(id=>cnt[id]<NEED[RAR[id]]).sort((a,b)=>(NEED[RAR[b]]-cnt[b])-(NEED[RAR[a]]-cnt[a]));give(need[0]||o[0]);};
 const done=()=>IDS.every(id=>cnt[id]>=NEED[RAR[id]]);
 while(!done()&&m<2000){m++;const win=R()<.615;coins+=Math.floor(3350*(0.75+0.5*R())/25)+(win?60:0);
  const picks=(win?1:0)+(R()<.815?1:0)+(R()<.31?1:0);for(let i=0;i<picks;i++)pick(draw(3,W.goal,cnt));
  if(R()<.56)give(draw(1,W.drop,cnt)[0]); if(R()<.6)give(draw(1,W.drop,cnt)[0]);
  const price=packKind==='adv'?250:100;while(coins>=price&&!done()){coins-=price;pick(draw(packKind==='adv'?5:3,W[packKind],cnt));}}
 return m;}
for(const k of ['basic','adv']){const a=[];for(let i=0;i<3000;i++)a.push(run(k));a.sort((x,y)=>x-y);console.log('演化全滿（假設 evo 開啟）',k,'P10/P50/P90 場數',a[300],a[1500],a[2700]);}
