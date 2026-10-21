// W6d Q-D11：同一段 playerAi＋NOVA 對局在 Node 與瀏覽器（index 載入的引擎）跑出相同結果。
import { launchGame } from './helpers.mjs';
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const BA = require(new URL('../../src/config.js', import.meta.url).pathname);
['chart','deal','judge','layers','music'].forEach(m=>require(`../../src/${m}.js`));
['match','schedule','novaAi','playerAi'].forEach(m=>require(`../../src/engine/${m}.js`));
require(new URL('../../charts/full.js', import.meta.url).pathname);
const PLAY = (seed, BA) => {
  const C = BA.charts.full, env = BA.matchEnvFromChart(C, { seed, mode:'song', kind:'match' });
  const STEP = 60 / C.bpm / 4, nv = BA.novaProfile('hard');
  const gap = Math.ceil(nv.laneGapMs/1000/STEP-1e-9), plan = BA.planDeals(C,{gapMs:nv.laneGapMs,maxEmptyMs:nv.maxEmptyMs,holdSteps:BA.CONFIG.linkHoldSteps});
  const deck = BA.buildDeck({ seed, chart:C, slots:plan.list, dropChance:BA.CONFIG.dropChance, ablPicker:(r)=>(r(),'FOG') });
  env.deck = () => deck;
  const m = BA.createMatch({ env, cfg:BA.CONFIG, loadout:['FOG','ABSORB','OVERDRIVE'], fast:true, init:{ nova:{on:true}, ai:{skill:nv.skill,castChance:nv.castChance,harmChance:nv.harmChance,delayMin:nv.delayMin,delayMax:nv.delayMax} } });
  m.world.dealPlan = plan; m.world.laneGapSteps = gap;
  let s = seed; const R = () => ((s = (s*16807)%2147483647)/2147483647);
  const pl = BA.createPlayerAi(m,{p:0.7,rtMu:0.6,rtSd:0.3,logn:true,lat:0.05,harmExtra:0.25,attLane:0.1,attW:1,attK:0.2,ruleCost:0.3,ruleDur:4,scan:0.1,cards:'smart',stepSec:STEP},R);
  const N = m.sides[1], nn = () => { let t = N.cast?N.cast.t:Infinity; for (const p of N.pending) if (p.t<t) t=p.t; return t; };
  for (let st=0; st<env.totalSteps+16; st++){ const t=st*STEP;
    if (st<env.totalSteps) BA.scheduleRules({world:m.world,me:m.sides[0],secOfBar:env.secOfBar,step:st,t,novaOn:true,push:e=>env.q.push(e)});
    m.advance(t); pl.run(t);
    for(;;){const nt=Math.min(pl.next(),nn()); if(!(nt<t+STEP))break; m.advance(nt); pl.run(nt);} }
  return [m.sides[0].score, m.sides[0].hits, N.score, N.harmonies];
};
const node = [1,2,3,4,5].map(s=>PLAY(s,BA));
const { browser, page } = await launchGame();
await page.addScriptTag({ content: fs.readFileSync(new URL('../../src/engine/playerAi.js', import.meta.url),'utf8') });
const br = await page.evaluate(`(${PLAY.toString()}) && [1,2,3,4,5].map(s=>(${PLAY.toString()})(s, window.BA))`);
console.log(JSON.stringify(node)); console.log(JSON.stringify(br)); if (JSON.stringify(node)!==JSON.stringify(br)) { console.error('FAIL sim-consistency'); process.exit(1); } console.log('ok sim-consistency (Node 與瀏覽器同引擎結果一致)');
await browser.close();
