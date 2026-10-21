// 簡化：每場 N 張目標牌，命中率 q；模式 reset=失誤歸零；drop1=退回上一層門檻；drop2=退兩層
function run(th,q,N,mode,R=20000){let reach=new Array(6).fill(0),time=new Array(6).fill(0);
for(let r=0;r<R;r++){let m=0,mx=0;for(let i=0;i<N;i++){if(Math.random()<q)m++;else{
 if(mode==='reset')m=0;else{let L=th.filter(t=>m>=t).length;let k=mode==='drop1'?1:2;let nl=Math.max(0,L-k);m=nl?th[nl-1]:0;}}
 let L=th.filter(t=>m>=t).length;time[L]++;mx=Math.max(mx,L);}
 for(let l=0;l<=mx;l++)reach[l]++;}
return {reach:reach.map(x=>(100*x/R).toFixed(0)).slice(1).join('/'),avgLayer:(time.reduce((s,x,i)=>s+x*i,0)/(R*N)).toFixed(2)}}
for(const q of [0.55,0.65,0.75])for(const [n,th] of [['cur',[4,8,14,22,32]],['num',[2,4,6,9,13]],['des',[3,6,10,15,21]]])for(const mode of ['reset','drop1','drop2'])
console.log(q,n,mode,JSON.stringify(run(th,q,50,mode)));
