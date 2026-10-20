// 經濟模擬：12 張卡 6C/5R/1L，WEIGHTS 同 index.html；玩家策略：選未擁有（優先 L>R>C），金幣 >=100 買基本包（或 >=250 買進階包，視策略）
const RAR = {FORESIGHT:'C',FORCELINK:'C',TIMESTOP:'R',ABSORB:'C',MIRROR:'R',GLITCHSIGHT:'R',FLOW:'R',OVERDRIVE:'C',FOG:'C',FAKE:'C',LOCK:'R',STEAL:'L'};
const IDS = Object.keys(RAR);
const W = { drop:{C:70,R:25,L:5}, goal:{C:55,R:35,L:10}, basic:{C:75,R:22,L:3}, adv:{C:40,R:45,L:15} };
const DUP={C:30,R:60,L:120};
let s=12345; const R=()=>{s=(s*1664525+1013904223)>>>0; return s/4294967296;};
function draw(n,w){const pool=IDS.slice(),out=[];while(out.length<n){const tot=pool.reduce((a,id)=>a+w[RAR[id]],0);let r=R()*tot,i=0;for(;i<pool.length;i++){r-=w[RAR[pool[i]]];if(r<=0)break;}out.push(pool.splice(Math.min(i,pool.length-1),1)[0]);}return out;}
const rank={L:3,R:2,C:1};
function run(cfg){
  const owned=new Set(['FORESIGHT']); let coins=0, spent=0, earned=0, dupc=0;
  const pick=(opts)=>{const nw=opts.filter(x=>!owned.has(x)).sort((a,b)=>rank[RAR[b]]-rank[RAR[a]]); const id=nw[0]||opts[0]; if(owned.has(id)){coins+=DUP[RAR[id]];dupc+=DUP[RAR[id]];} else owned.add(id);};
  // tut2: goal pick + 150 coins + basic pack
  pick(draw(3,W.goal)); coins+=150; coins-=100; spent+=100; pick(draw(3,W.basic));
  let m=0; const hist=[];
  while(owned.size<12 && m<500){
    m++;
    const win=R()<cfg.win; const sc=cfg.score*(0.75+0.5*R());
    const c=Math.floor(sc/25)+(win?60:0); coins+=c; earned+=c;
    let picks=(win?1:0)+(R()<cfg.pScore?1:0)+(R()<cfg.pHarm?1:0);
    for(let i=0;i<picks;i++) pick(draw(3,W.goal));
    const drops=(R()<cfg.dropForced?1:0)+(R()<cfg.dropExtra?1:0);
    for(let i=0;i<drops;i++){const id=draw(1,W.drop)[0]; if(owned.has(id)){coins+=DUP[RAR[id]];dupc+=DUP[RAR[id]];} else owned.add(id);}
    while(owned.size<12){ if(cfg.adv && coins>=250){coins-=250;spent+=250;pick(draw(5,W.adv));} else if(!cfg.adv && coins>=100){coins-=100;spent+=100;pick(draw(3,W.basic));} else if(cfg.adv==='mix' ){break;} else break; }
    hist.push(owned.size);
  }
  return {m, coins, spent, earned, dupc, stealAt: null};
}
function stats(cfg,label){const N=5000;const ms=[],cs=[],du=[];for(let i=0;i<N;i++){const r=run(cfg);ms.push(r.m);cs.push(r.coins);du.push(r.dupc);}ms.sort((a,b)=>a-b);cs.sort((a,b)=>a-b);
 const q=(a,p)=>a[Math.floor(p*(a.length-1))]; console.log(label.padEnd(44),'完收場數 P10/P50/P90',q(ms,.1),q(ms,.5),q(ms,.9),' 完收時剩餘金幣 P50',q(cs,.5),' 分解金幣 P50',q(du.sort((a,b)=>a-b),.5));}
// full normal, p0.7/0.6: score 3350, win .615, pScore .815, pHarm .31 ; drop：強制掉落 1 張(拍中率~0.56)+ 隨機 ~120*0.015*0.56≈1.0
stats({score:3350,win:.615,pScore:.815,pHarm:.31,dropForced:.56,dropExtra:.6,adv:false},'full/normal 校正玩家，基本包');
stats({score:3350,win:.615,pScore:.815,pHarm:.31,dropForced:.56,dropExtra:.6,adv:true},'full/normal 校正玩家，進階包');
stats({score:3700,win:.80,pScore:0,pHarm:0,dropForced:0,dropExtra:.6,adv:false},'equator/normal（目標不可達、無強制掉落），基本包');
stats({score:2800,win:.20,pScore:.5,pHarm:.2,dropForced:.5,dropExtra:.5,adv:false},'弱玩家 hard（勝率20%）基本包');
// 特定 L 卡 STEAL 期望
