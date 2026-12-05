#!/usr/bin/env node
// NOVA 對戰蒙地卡羅模擬（W6d 起改用對局引擎：src/engine/match.js＋schedule.js＋novaAi.js＋playerAi.js，規則與遊戲同一份）。
//   node tools/sim-nova.mjs                       # 預設：4 種玩家 × 4 級 NOVA × 2000 場（譜面 full）
//   node tools/sim-nova.mjs night                 # 第一個非旗標參數＝譜面 id（charts/<id>.js）
//   node tools/sim-nova.mjs overclock --goal 4000,2   # 覆寫目標（分數,共鳴）；預設取譜面 meta.goal，否則 BA.CONFIG.goal
//   node tools/sim-nova.mjs --runs 500 --seed 7   # 改場數／種子
//   node tools/sim-nova.mjs --set hard.skill=0.95 --set hard.castChance=0.6   # 試算覆寫 NOVA 參數（不改 config）
//   node tools/sim-nova.mjs --harm-extra 0        # 玩家共鳴反應額外延遲（預設 0.25 s）敏感度
//   node tools/sim-nova.mjs --lat 0.10            # 玩家輸入＋顯示延遲（秒，預設 0.05＝桌機；手機約 0.10）
//   node tools/sim-nova.mjs --judge 300,600       # 試算覆寫判定窗口（perfectMs,goodMs）
//   node tools/sim-nova.mjs --ref                 # W10e 參考玩家：由製作人真人回放擬合（docs/construction/w10e-guidance.md §1）；隱含 --human，個別旗標仍可覆寫
//   node tools/sim-nova.mjs --human               # v0.7 分散注意力玩家模型（§12；預設參數＝校正值，可用下列旗標個別覆寫）
//     --players "p:median:sigma,..."                 # 對數常態反應時間的玩家；--human 預設 0.7:0.6:0.3 等四種
//     --att-lane 0.1 --att-recent 1:0.2 --rule-cost 0.3:4 --scan 0.1 --wrong-mult 2
//   node tools/sim-nova.mjs --no-lane-gap         # 關閉 CONFIG.nova[*].laneGapMs（不建落牌計畫）
//   node tools/sim-nova.mjs --nova-harm-beat 0    # 別名：CONFIG.novaHarmBeat=false（W6c 前的 NOVA 共鳴評估）
//   node tools/sim-nova.mjs --player-cards smart --loadout FOG,ABSORB,OVERDRIVE   # 會用卡的玩家（none｜greedy｜smart；預設 none）
//   node tools/sim-nova.mjs --player-cards smart --loadout FOG,ABSORB,OVERDRIVE,FLOW --nova-passive FLOW   # W29 第四欄：玩家與 NOVA 都帶常駐牌
//   node tools/sim-nova.mjs --no-fast             # 引擎發出全部畫面事件（預設 fast：只發規則／AI 需要的事件；結果相同）
//   node tools/sim-nova.mjs --talent perfectEnergy=2,comboGuard=1   # W10c5 試算：玩家帶天賦效果（鍵見 src/talents.js；布林用 1／0），只在對 NOVA 時生效
//   node tools/sim-nova.mjs --fore-rt 0.1 --fore-att 1 --fore-harm 0.15   # 預知期間的玩家模擬假設（預設 0＝不建模）
//   node tools/sim-nova.mjs --player-cards smart --loadout FOG,LOCK,STEAL --hex-rotate   # smart 玩家輪流放干擾卡（預設關：每次放第一張買得起的）
//   node tools/sim-nova.mjs --player-cards smart --loadout FOG,LOCK,STEAL --cast-log     # 輸出最後附上玩家每場平均成功施放各卡的次數
//   node tools/sim-nova.mjs --player-cards smart --loadout OVERDRIVE --od-any            # smart 玩家買得起就放 OVERDRIVE（預設關：連擊 ≥ 8 才放）
//   node tools/sim-nova.mjs --scene neon          # W18a：霓虹跑車（模擬玩家不閃避，會高估影響）
//   node tools/sim-nova.mjs --scene neon --scene-kind mix|car|smoke   # W18a：載具種類（預設 mix＝由種子決定）
//   node tools/sim-nova.mjs --scene dystopia [--scene-kind mix|hack|police]   # W18b：躁動（駭客／警察；模擬玩家不拍 FORBIDDEN）
//   node tools/sim-nova.mjs --scene serene [--scene-kind mix|card|lily]   # W18c：靜謐賜福（賜牌／水晶百合；模擬玩家不會特地搶被賜福的牌，只估下限）
//   node tools/sim-nova.mjs --pet LUME            # W11：玩家帶流明（解除型寵物；只在對 NOVA 時生效）
//   node tools/sim-nova.mjs --pet LUME --pet-level 3 --pet-ult [--ult-policy smart|first]   # W14c：Lv3 奧義（模擬玩家依策略放）；印出集滿／發動小節
//   node tools/sim-nova.mjs --flick [--flick-ok 0.8] [--flick-best 0.7] [--flick-rt 0.15]   # W20：甩牌（依難度機率；模擬玩家參數【推測】）
//   node tools/sim-nova.mjs shells --profile all # W15（Q-T11）：新手三層玩家 casual／regular／pro（隱含 --human、不帶卡；可單選 casual|regular|pro）
//   node tools/sim-nova.mjs night --cast-mult-star "1:0.6,2:0.8"   # W15（Q-T7）試算：依曲目星級把 NOVA castChance 乘上倍率（預設取 CONFIG.novaCastMultByStar＝全 1）
//   node tools/sim-nova.mjs --mirror              # 仍接受（W6d 起唯一模式：雙方同一副鏡像牌堆）
// W6d 移除（最後可用提交 2246fd3）：不加 --mirror 的 v0.5 genCard 模式、--fair、--legacy-player、--nova-judge、--no-nova-late。
// 玩家 AI 的亂數（mulberry32，依 --seed 與格子衍生）與牌堆／NOVA 的 eventRng(seed) 分開；每場的牌堆種子取自玩家 AI 的亂數流。
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BA = require('../src/config.js');
['chart', 'deal', 'judge', 'layers', 'scene', 'music', 'pets', 'flick', 'rhythm'].forEach((m) => require(`../src/${m}.js`));
require('../src/progression.js'); // W29 BA.novaPassive
['match', 'schedule', 'novaAi', 'playerAi'].forEach((m) => require(`../src/engine/${m}.js`));
const CFG = JSON.parse(JSON.stringify(BA.CONFIG)); // 試算覆寫只動副本
BA.CONFIG = Object.assign(BA.CONFIG, {}); // （引擎讀 opts.cfg；judgeReaction 讀 BA.CONFIG.judge，見下）

// ---------------------------------------------------------------- 參數
const args = process.argv.slice(2);
const BOOL = ['--mirror', '--human', '--no-lane-gap', '--no-fast'];
const REMOVED = ['--fair', '--legacy-player', '--nova-judge', '--no-nova-late'];
for (const r of REMOVED) if (args.includes(r)) { console.error(`${r} 已在 W6d 移除（最後可用提交 2246fd3）`); process.exit(2); }
const CHART_ID = (() => {
  for (let i = 0; i < args.length; i++) {
    if (BOOL.includes(args[i])) continue;
    if (args[i].startsWith('--')) { i++; continue; }
    return args[i];
  }
  return 'full';
})();
const argVal = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const RUNS = Number(argVal('--runs', 2000));
const SEED = Number(argVal('--seed', 20261018));
const FAST = !args.includes('--no-fast');
if (argVal('--judge', null)) { const [pm, gm] = argVal('--judge').split(',').map(Number); CFG.judge.perfectMs = pm; CFG.judge.goodMs = gm; BA.CONFIG.judge = CFG.judge; }
if (argVal('--nova-harm-beat', null) === '0') CFG.novaHarmBeat = false;
const HARM_BEAT = CFG.novaHarmBeat !== false;
const LAT = Number(argVal('--lat', 0.05));
const LEVELS = Object.keys(CFG.nova);
const NOVA = Object.fromEntries(LEVELS.map((l) => [l, { ...BA.novaProfile(l) }]));
args.forEach((a, i) => {
  if (a !== '--set') return;
  const [path, v] = args[i + 1].split('=');
  const [lvl, key] = path.split('.');
  NOVA[lvl][key] = Number(v);
});
const TALENT = argVal('--talent', '') ? Object.fromEntries(argVal('--talent').split(',').map((kv) => { const [k, v] = kv.split('='); return [k, Number(v)]; })) : null;
const PETS = (argVal('--pet', '') || '').split(',').map((x) => x.trim()).filter(Boolean); // W16c：逗號分隔最多 2 隻
const SCENE_NAME = argVal('--scene', '');
if (SCENE_NAME && !['neon', 'dystopia', 'serene'].includes(SCENE_NAME)) { console.error('--scene 只能是 neon|dystopia|serene'); process.exit(2); }
const SCENE = SCENE_NAME !== ''; // W18a：霓虹・跑車穿越。注意：模擬玩家不會在預告期間閃避（拍掉那軌的牌），所以會高估跑車對玩家的影響（guidance Q-W18-7）
const SCENE_KIND = argVal('--scene-kind', 'mix'); // 帶值旗標（不是布林，否則 CHART_ID 解析會吃掉下一個參數）
const SCENE_KINDS_OK = ['mix', ...BA.SCENES[SCENE_NAME || 'neon'].kinds];
if (!SCENE_KINDS_OK.includes(SCENE_KIND)) { console.error(`--scene-kind 只能是 ${SCENE_KINDS_OK.join('|')}`); process.exit(2); }
const PET_LEVEL = Math.max(1, Math.min(3, Number(argVal('--pet-level', '1')) || 1)); // W12c：羈絆等級（1～3）
const PET_ULT = args.includes('--pet-ult'); // W14c：Lv3 奧義；沒開時模擬玩家不放（計量照算，不影響結果）
const ULT_POLICY = argVal('--ult-policy', 'smart');
// W20 甩牌：--flick＝依難度開甩牌（10／20／30／30%）；--flick-ok＝模擬玩家拍中甩牌後有甩的機率【推測，預設 0.8】；--flick-best＝甩時照推薦的機率【推測，0.7】；--flick-rt＝甩的延遲秒數
const FLICK = args.includes('--flick');
const FLICK_OK = Number(argVal('--flick-ok', 0.8)), FLICK_BEST = Number(argVal('--flick-best', 0.7)), FLICK_RT = Number(argVal('--flick-rt', 0.15));
let CUR_LEVEL = null;
if (argVal('--ult-gain', null)) { const [pf, gd, hb] = argVal('--ult-gain').split(',').map(Number); CFG.ult = { ...CFG.ult, perfect: pf, good: gd, hitBy: hb }; BA.CONFIG.ult = CFG.ult; } // W14c 校正用：--ult-gain 5,3,12
if (PET_ULT && !['smart', 'first'].includes(ULT_POLICY)) { console.error('--ult-policy 只能是 smart 或 first'); process.exit(2); }
const ULT = {}; // `${p}/${level}` → { full: [小節], fire: [小節], n }
for (const id of PETS) if (!BA.petById(id)) { console.error(`--pet ${id}：沒有這隻寵物`); process.exit(2); }
if (PETS.length > 2) { console.error('--pet 最多 2 隻'); process.exit(2); }
const CARDS = argVal('--player-cards', 'none');
const NOVA_PASSIVE = argVal('--nova-passive', ''); // W29：NOVA 帶常駐牌（FLOW｜HARMONYCALC｜GLITCHSIGHT）
const LOADOUT = argVal('--loadout', CARDS === 'none' ? '' : 'FOG,ABSORB,OVERDRIVE').split(',').filter(Boolean);

// 玩家模型（balance-v0.4 §2、§10、§12）。p＝注意到並出手的機率；反應時間＝常態（rtMu, rtSd）或對數常態（median, sigma）。
const PLAYERS = [
  { p: 0.7, rtMu: 0.50, rtSd: 0.12 },
  { p: 0.8, rtMu: 0.45, rtSd: 0.12 },
  { p: 0.8, rtMu: 0.55, rtSd: 0.12 },
  { p: 0.9, rtMu: 0.40, rtSd: 0.12 },
];
// W10e 參考玩家（2026-10-24，製作人 4 場 shells normal 回放擬合：命中 52%、Perfect 65%、分數約 3050）。
// 注意力成本沿用 --human 預設（尚未用多軌回放驗證）。更新這組數字時要附回放與擬合紀錄。
const REF = args.includes('--ref');
// W15（Q-T11，2026-10-28 裁決照建議）：新手難度曲線用的三層玩家（p:中位反應秒:sigma）。由 W15 §1.1 agent 試玩三層對應；
//   未經真人回放驗證（Q-T2），數字一律標【推測】。--profile 隱含 --human，與 --ref／--players 互斥。
const PROFILES = { casual: '0.6:0.65:0.3', regular: '0.8:0.48:0.3', pro: '0.95:0.32:0.3' };
const PROFILE = argVal('--profile', null);
if (PROFILE !== null && PROFILE !== 'all' && !PROFILES[PROFILE]) { console.error(`--profile ${PROFILE}：只能是 casual｜regular｜pro｜all`); process.exit(2); }
if (PROFILE !== null && (REF || args.includes('--players'))) { console.error('--profile 不能和 --ref／--players 一起用'); process.exit(2); }
const PROFILE_NAMES = PROFILE === null ? [] : PROFILE === 'all' ? Object.keys(PROFILES) : [PROFILE];
const REF_PLAYER = '0.6:0.5:0.45', REF_WRONG_MULT = 2, REF_HARM_EXTRA = 0.8;
const HUMAN = REF || PROFILE !== null || args.includes('--human');
const PL_ARG = PROFILE !== null ? PROFILE_NAMES.map((n) => PROFILES[n]).join(',') : argVal('--players', REF ? REF_PLAYER : HUMAN ? '0.7:0.6:0.3,0.7:0.5:0.3,0.7:0.7:0.3,0.8:0.45:0.3' : null);
if (PL_ARG) { PLAYERS.length = 0; PL_ARG.split(',').forEach((t, i) => { const [p, med, sig] = t.split(':').map(Number); PLAYERS.push({ p, rtMu: med, rtSd: sig, logn: true, name: PROFILE_NAMES[i] }); }); }
const ATT_LANE = Number(argVal('--att-lane', HUMAN ? 0.1 : 0));
const [ATT_W, ATT_K] = argVal('--att-recent', HUMAN ? '1:0.2' : '1:0').split(':').map(Number);
const [RULE_COST, RULE_DUR] = argVal('--rule-cost', HUMAN ? '0.3:4' : '0:0').split(':').map(Number);
const SCAN = Number(argVal('--scan', HUMAN ? 0.1 : 0));
const WRONG_MULT = Number(argVal('--wrong-mult', REF ? REF_WRONG_MULT : 1));
const HARM_EXTRA = Number(argVal('--harm-extra', REF ? REF_HARM_EXTRA : 0.25));
// 預知（FORESIGHT）的模擬假設：--fore-rt 反應減少秒數、--fore-att 1＝免掃描／換軌注意力成本、--fore-harm 共鳴額外延遲減少秒數（預設皆 0＝舊行為）
const FORE_RT = Number(argVal('--fore-rt', 0)), FORE_ATT = argVal('--fore-att', '0') === '1', FORE_HARM = Number(argVal('--fore-harm', 0));
const HEX_ROTATE = args.includes('--hex-rotate'), OD_ANY = args.includes('--od-any');
const CAST_LOG = args.includes('--cast-log'), castCount = {}; let castMatches = 0;
// W23 節奏模式（遊戲預設）：--no-rhythm 關閉（舊玩法）；--rhythm-every 1｜2；模擬玩家 --rhythm-onbeat／--rhythm-hold【製作人估計 40%，待真人回放確認；預設 0.4／0.4】
const RHYTHM = !args.includes('--no-rhythm');
const RHYTHM_EVERY = Number(argVal('--rhythm-every', 2)), RHYTHM_ONBEAT = Number(argVal('--rhythm-onbeat', 0.4)), RHYTHM_HOLD = Number(argVal('--rhythm-hold', 0.4));
const LANE_GAP = !args.includes('--no-lane-gap') && !RHYTHM; // 節奏模式不套同軌最短間隔（與遊戲相同）
const plLabel = (pl) => `${pl.name ? pl.name + ' ' : ''}${pl.p} / ${pl.rtMu.toFixed(2)}s${pl.logn ? ` ln${pl.rtSd}` : ''}`;

// ---------------------------------------------------------------- RNG（玩家 AI 用）
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let R = Math.random;

// ---------------------------------------------------------------- 譜面
const CHART = (() => {
  require(`../charts/${CHART_ID}.js`);
  const c = BA.charts[CHART_ID];
  if (!c) throw new Error(`charts/${CHART_ID}.js 沒有定義 BA.charts[${JSON.stringify(CHART_ID)}]`);
  const errs = BA.validateChart(c);
  if (errs.length) throw new Error(errs.join('\n'));
  return RHYTHM ? BA.rhythmChart(c, RHYTHM_EVERY, BA.RHYTHM_CFG.rot, 0) : c; // W23：規律發牌（輪流版本同遊戲）；v3 每場依種子重轉（見 matchChart）
})();
// W15（Q-T7）：星級施法倍率。--set 先套用，再乘倍率（與遊戲 BA.novaProfile(level, star) 同序）。倍率＝1 時完全不動。
const STAR = CHART.meta ? CHART.meta.difficulty : undefined;
const CAST_TABLE = { ...CFG.novaCastMultByStar };
if (argVal('--cast-mult-star', null)) for (const kv of argVal('--cast-mult-star').split(',')) { const [k, v] = kv.split(':'); CAST_TABLE[k] = Number(v); }
const CAST_MULT = BA.novaCastMult(STAR, { novaCastMultByStar: CAST_TABLE });
if (CAST_MULT !== 1) for (const l of LEVELS) NOVA[l].castChance *= CAST_MULT;
const BPM = CHART.bpm, STEP = 60 / BPM / 4;
const GOAL = (() => {
  const g = argVal('--goal', null);
  if (g) { const [score, harmonies] = g.split(',').map(Number); return { score, harmonies }; }
  return (CHART.meta && CHART.meta.goal) || CFG.goal;
})();
const TOTAL_STEPS = BA.matchEnvFromChart(CHART, {}).totalSteps;
const PLAN_CACHE = new Map();
const planOf = (nova) => {
  const key = `${nova.laneGapMs}/${nova.maxEmptyMs}`;
  if (!PLAN_CACHE.has(key)) PLAN_CACHE.set(key, BA.planDeals(CHART, { gapMs: nova.laneGapMs, maxEmptyMs: nova.maxEmptyMs, holdSteps: CFG.linkHoldSteps }));
  return PLAN_CACHE.get(key);
};
const STATIC_PLAN = BA.planDeals(CHART, { holdSteps: CFG.linkHoldSteps });
// v3：洗牌順序、前奏法則依每場種子不同（與遊戲同：BA.rhythmOrderSeed）；其他版本整場共用 CHART
const matchChart = (seed) => (RHYTHM && BA.RHYTHM_CFG.rot >= 3 ? BA.rhythmChart(BA.charts[CHART_ID], RHYTHM_EVERY, BA.RHYTHM_CFG.rot, BA.rhythmOrderSeed(seed)) : CHART);
const ABL_IDS = Object.keys(CFG.abil).concat(CFG.abilPassive || []);
// 能力卡掉落的卡 id：遊戲用 index 的稀有度權重（drawOptions），只影響掉落卡名稱、不影響分數；這裡取用同樣 1 個亂數。
const ablPicker = (rnd) => ABL_IDS[Math.floor(rnd() * ABL_IDS.length)];

// ---------------------------------------------------------------- 一場對戰（引擎）
function simMatch(player, nova) {
  const gapSteps = LANE_GAP && nova.laneGapMs > 0 ? Math.ceil(nova.laneGapMs / 1000 / STEP - 1e-9) : 0;
  const plan = gapSteps ? planOf(nova) : null;
  const seed = Math.floor(R() * 4294967296);
  const sceneFx = SCENE ? (SCENE_KIND === 'mix' ? BA.sceneFxMeta(CHART, seed, null, SCENE_NAME) : BA.sceneFxMeta(CHART, seed, { kind: SCENE_KIND }, SCENE_NAME)) : null;
  const swapTier = BA.swapTier(CUR_LEVEL, CHART.meta && CHART.meta.difficulty); // 換位分級（2026-11-03）：與遊戲同規則產生牌堆
  const CH = matchChart(seed), CPLAN = CH === CHART ? STATIC_PLAN : BA.planDeals(CH, { holdSteps: CFG.linkHoldSteps });
  const deck = BA.buildDeck({ seed, chart: CH, slots: (plan || CPLAN).list, dropChance: CFG.dropChance, ablPicker, jokerRate: BA.sceneJokerRate(sceneFx), noSwap: swapTier === 0 }); // W18b §9：躁動牌堆小丑牌 16.25%
  const env = BA.matchEnvFromChart(CH, { seed, mode: 'song', kind: 'match' });
  env.deck = () => deck;
  const sideInit = {};
  if (TALENT) sideInit.growth = { talent: TALENT };
  // W11：只在有 --pet 時建立寵物；W16c：1 隻走 side.pet、2 隻走 side.pets
  if (PETS.length === 1) sideInit.pet = PET_LEVEL > 1 ? { id: PETS[0], level: PET_LEVEL } : PETS[0];
  else if (PETS.length > 1) sideInit.pets = PETS.map((id) => (PET_LEVEL > 1 ? { id, level: PET_LEVEL } : id));
  const m = BA.createMatch({ env, cfg: CFG, loadout: LOADOUT.slice(), fast: FAST, init: { ...(Object.keys(sideInit).length ? { side: sideInit } : {}), ...(FLICK || RHYTHM ? { world: { ...(FLICK ? { flick: BA.flickInit(CUR_LEVEL) } : {}), ...(RHYTHM ? { rhythm: { ...BA.rhythmInit(CUR_LEVEL, RHYTHM_EVERY), ...(BA.RHYTHM_CFG.rot >= 3 ? { order: BA.rhythmOrderSeed(seed) } : {}) } } : {}) } } : {}),
    nova: { on: true }, ai: { ...(NOVA_PASSIVE ? { passive: BA.novaPassive(NOVA_PASSIVE) } : {}), skill: nova.skill, castChance: nova.castChance, harmChance: nova.harmChance, delayMin: nova.delayMin, delayMax: nova.delayMax, hushSlip: nova.hushSlip } } });
  m.world.dealPlan = plan; m.world.laneGapSteps = gapSteps;
  if (sceneFx) m.world.sceneFx = sceneFx;
  m.world.swapTier = swapTier;
  const pl = BA.createPlayerAi(m, { p: player.p, rtMu: player.rtMu, rtSd: player.rtSd, logn: player.logn, lat: LAT, harmExtra: HARM_EXTRA,
    attLane: ATT_LANE, attW: ATT_W, attK: ATT_K, ruleCost: RULE_COST, ruleDur: RULE_DUR, scan: SCAN, wrongMult: WRONG_MULT, cards: CARDS, stepSec: STEP, songStart: 0, foreRt: FORE_RT, foreAtt: FORE_ATT, foreHarm: FORE_HARM, hexRotate: HEX_ROTATE, odAny: OD_ANY, ult: PET_ULT ? ULT_POLICY : null, ...(FLICK ? { flick: { ok: FLICK_OK, best: FLICK_BEST, rt: FLICK_RT } } : {}), ...(RHYTHM ? { rhythm: { onBeat: RHYTHM_ONBEAT, hold: RHYTHM_HOLD } } : {}) }, R);
  const ultRec = { full: null, fire: null };
  const N = m.sides[1];
  let vTargets = 0, casts = 0;
  m.on((e) => {
    if (e.type === 'aiDeal' && m.cardIsTarget(N.tops[e.track], N.prevs[e.track])) vTargets++;
    else if (e.type === 'castQueued') casts++;
    if (CAST_LOG && e.type === 'ability' && e.side === 0 && e.ok) castCount[e.id] = (castCount[e.id] || 0) + 1;
    if (e.type === 'ultGauge' && e.side === 0 && e.full && ultRec.full === null) ultRec.full = m.curStep(curT) / 16;
    else if (e.type === 'ultGo' && e.side === 0) ultRec.fire = m.curStep(curT) / 16;
  });
  let curT = 0;
  castMatches++;
  const novaNext = () => { let t = N.cast ? N.cast.t : Infinity; for (const p of N.pending) if (p.t < t) t = p.t; return t; };
  const push = (e) => m.enqueue(e);
  for (let step = 0; step < TOTAL_STEPS + 16; step++) { // 收尾 1 小節：讓延遲動作與施法跑完
    const t = step * STEP;
    if (step < TOTAL_STEPS) BA.scheduleRules({ world: m.world, me: m.sides[0], secOfBar: env.secOfBar, step, t, novaOn: true, push });
    curT = t; m.advance(t); pl.run(t);
    const tEnd = t + STEP;
    for (;;) { const nt = Math.min(pl.next(), novaNext()); if (!(nt < tEnd)) break; curT = nt; m.advance(nt); pl.run(nt); }
  }
  const S = m.sides[0];
  if (S.ult) { const k = ULT_KEY; (ULT[k] = ULT[k] || { full: [], fire: [], n: 0 }).n++; if (ultRec.full !== null) ULT[k].full.push(ultRec.full); if (ultRec.fire !== null) ULT[k].fire.push(ultRec.fire); }
  return { S: { ...S, targets: pl.stats.targets, harmOpps: pl.stats.harmOpps }, V: { ...N, targets: vTargets, harms: N.harmonies, casts } };
}

// ---------------------------------------------------------------- 統計與輸出
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const quant = (arr, q) => arr[Math.min(arr.length - 1, Math.floor(q * arr.length))];

let ULT_KEY = '';
function runCell(player, level, seed) {
  R = mulberry32(seed);
  ULT_KEY = `${plLabel(player)}|${level}`;
  CUR_LEVEL = level;
  const nova = NOVA[level];
  let win = 0, draw = 0, goal = 0, goalScore = 0, goalHarm = 0;
  const ps = [], vs = [];
  const acc = { pHit: 0, pTgt: 0, perf: 0, vHit: 0, vTgt: 0, vHarm: 0, pHarm: 0, casts: 0, opps: 0 };
  for (let i = 0; i < RUNS; i++) {
    const { S, V } = simMatch(player, nova);
    if (S.score > V.score) win++; else if (S.score === V.score) draw++;
    const okS = S.score >= GOAL.score, okH = S.harmonies >= GOAL.harmonies;
    if (okS) goalScore++; if (okH) goalHarm++; if (okS && okH) goal++;
    ps.push(S.score); vs.push(V.score);
    acc.pHit += S.hits - S.harmonies; acc.pTgt += S.targets; acc.perf += S.perfects;
    acc.vHit += V.hits; acc.vTgt += V.targets; acc.vHarm += V.harms; acc.pHarm += S.harmonies; acc.casts += V.casts; acc.opps += S.harmOpps;
  }
  ps.sort((a, b) => a - b); vs.sort((a, b) => a - b);
  return { win: win / RUNS, draw: draw / RUNS, goal: goal / RUNS, goalScore: goalScore / RUNS, goalHarm: goalHarm / RUNS, ps, vs,
    pReal: acc.pHit / acc.pTgt, perfShare: acc.perf / Math.max(1, acc.pHit), vReal: acc.vHit / acc.vTgt,
    vHarm: acc.vHarm / RUNS, pHarm: acc.pHarm / RUNS, casts: acc.casts / RUNS, opps: acc.opps / RUNS, pTgtPer: acc.pTgt / RUNS, vTgtPer: acc.vTgt / RUNS };
}

const results = [];
PLAYERS.forEach((pl, pi) => LEVELS.forEach((lv, li) => {
  results.push({ pl, lv, r: runCell(pl, lv, SEED + pi * 100 + li) });
}));

const out = [];
out.push(`seed=${SEED} runs=${RUNS} song=${CHART_ID} ${TOTAL_STEPS / 16} bars @ ${BPM} BPM (${(TOTAL_STEPS * STEP).toFixed(0)} s)`);
if (SCENE) out.push(`scene=${SCENE_NAME}(kind=${SCENE_KIND})`);
out.push(`engine=W6d (src/engine) deal=mirror (shared seeded deck) fast=${FAST ? 'on' : 'off'} player-cards=${CARDS}${LOADOUT.length ? ' loadout=' + LOADOUT.join(',') : ''}${TALENT ? ' talent=' + JSON.stringify(TALENT) : ''}${PETS.length ? ' pet=' + PETS.join(',') + (PET_LEVEL > 1 ? '-lv' + PET_LEVEL : '') : ''}${HEX_ROTATE ? ' hex-rotate' : ''}${OD_ANY ? ' od-any' : ''}`);
out.push(`player model=realistic (late > goodMs = miss) input latency=${LAT}s harmony extra delay=${HARM_EXTRA}s${FORE_RT || FORE_ATT || FORE_HARM ? ` foresight=rt-${FORE_RT}s att${FORE_ATT ? 'Off' : 'On'} harm-${FORE_HARM}s` : ''} judge=${CFG.judge.perfectMs}/${CFG.judge.goodMs}ms`);
if (REF) out.push(`reference player (W10e, from producer replays): ${PL_ARG} wrong-mult=${WRONG_MULT} harmony extra delay=${HARM_EXTRA}s`);
if (HUMAN || PL_ARG) out.push(`human model: lognormal RT; att-lane=${ATT_LANE}s att-recent=${ATT_W}s×${ATT_K} rule-cost=${RULE_COST}s/${RULE_DUR}s scan=${SCAN}s wrong-mult=${WRONG_MULT}`);
out.push(`nova harmony eval: ${HARM_BEAT ? 'each beat + on deal, one roll per top-set (W6c)' : 'on deal only (pre-W6c)'}`);
if (CAST_MULT !== 1) out.push(`cast mult (W15 Q-T7): ★${STAR} × ${CAST_MULT}`);
if (PROFILE !== null) out.push(`W15 profiles (Q-T11, 【推測】 not replay-validated): ${PROFILE_NAMES.map((n) => n + '=' + PROFILES[n]).join(' ')}`);
out.push(`lane gap: ${LANE_GAP ? LEVELS.map((l) => `${l}=${NOVA[l].laneGapMs || 0}ms`).join(' ') : 'off'}`);
out.push(`NOVA: ${LEVELS.map((l) => `${l} skill=${NOVA[l].skill} cast=${NOVA[l].castChance} delay=${NOVA[l].delayMin}-${NOVA[l].delayMax}`).join(' | ')}`);
out.push('');
out.push('### 勝率（玩家 vs NOVA；平手另計）');
out.push('');
out.push(`| 玩家 p / 反應中位數 | ${LEVELS.map((l) => `vs ${l}`).join(' | ')} |`);
out.push(`| --- | ${LEVELS.map(() => '---').join(' | ')} |`);
PLAYERS.forEach((pl) => {
  const row = LEVELS.map((lv) => { const r = results.find((x) => x.pl === pl && x.lv === lv).r; return `${pct(r.win)}${r.draw ? ` (平 ${pct(r.draw)})` : ''}`; });
  out.push(`| ${plLabel(pl)} | ${row.join(' | ')} |`);
});
out.push('');
out.push('### 分數分佈（P10 / 中位數 / P90）與實際命中');
out.push('');
out.push('| p | NOVA | 玩家分數 | NOVA 分數 | 目標牌/場 玩家:NOVA | 玩家實際命中 | Perfect 佔命中 | 玩家共鳴機會/成功 | NOVA 實際命中 | NOVA 共鳴/場 | NOVA 施法/場 |');
out.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
results.forEach(({ pl, lv, r }) => {
  const d = (a) => `${quant(a, 0.1)} / ${quant(a, 0.5)} / ${quant(a, 0.9)}`;
  out.push(`| ${plLabel(pl)} | ${lv} | ${d(r.ps)} | ${d(r.vs)} | ${r.pTgtPer.toFixed(1)} : ${r.vTgtPer.toFixed(1)} | ${pct(r.pReal)} | ${pct(r.perfShare)} | ${r.opps.toFixed(2)} / ${r.pHarm.toFixed(2)} | ${pct(r.vReal)} | ${r.vHarm.toFixed(2)} | ${r.casts.toFixed(2)} |`);
});
out.push('');
out.push(`### 達成目標比例（分數 ≥ ${GOAL.score} 且共鳴 ≥ ${GOAL.harmonies}）`);
out.push('');
out.push('| p | NOVA | 兩者皆達成 | 分數達標 | 共鳴達標 |');
out.push('| --- | --- | --- | --- | --- |');
results.forEach(({ pl, lv, r }) => out.push(`| ${plLabel(pl)} | ${lv} | ${pct(r.goal)} | ${pct(r.goalScore)} | ${pct(r.goalHarm)} |`));
if (Object.keys(ULT).length) {
  const bars = TOTAL_STEPS / 16, q = (a, x) => (a.length ? a.slice().sort((u, v) => u - v)[Math.min(a.length - 1, Math.floor(x * a.length))].toFixed(1) : '-');
  out.push(''); out.push(`### W14c 奧義計量（曲長 ${bars} 小節；集滿／發動小節 p25 / 中位數 / p75；百分比＝中位數佔曲長）`); out.push('');
  out.push('| p | NOVA | 集滿率 | 集滿小節 | 集滿佔曲長 | 發動率 | 發動小節 |'); out.push('| --- | --- | --- | --- | --- | --- | --- |');
  Object.entries(ULT).forEach(([k, u]) => { const [p, lv] = k.split("|"); out.push(`| ${p} | ${lv} | ${pct(u.full.length / u.n)} | ${q(u.full, 0.25)} / ${q(u.full, 0.5)} / ${q(u.full, 0.75)} | ${u.full.length ? pct(+q(u.full, 0.5) / bars) : '-'} | ${pct(u.fire.length / u.n)} | ${q(u.fire, 0.25)} / ${q(u.fire, 0.5)} / ${q(u.fire, 0.75)} |`); });
}
if (CAST_LOG) out.push(`player casts per match (all cells): ${Object.keys(castCount).sort().map((k) => `${k}=${(castCount[k] / castMatches).toFixed(2)}`).join(' ') || 'none'}`);
console.log(out.join('\n'));
