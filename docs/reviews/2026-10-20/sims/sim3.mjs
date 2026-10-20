#!/usr/bin/env node
// NOVA 對戰蒙地卡羅模擬（v0.4 數值校正用）。
//   node tools/sim-nova.mjs                       # 預設：3 種玩家命中率 × 3 級 NOVA × 2000 場（譜面 full）
//   node tools/sim-nova.mjs night                 # 第一個非旗標參數＝譜面 id（charts/<id>.js：full｜night｜overclock…）
//   node tools/sim-nova.mjs overclock --goal 4000,2   # 覆寫目標（分數,共鳴）；預設取譜面 meta.goal，否則 BA.CONFIG.goal
//   node tools/sim-nova.mjs --runs 500 --seed 7   # 改場數／種子
//   node tools/sim-nova.mjs --set hard.skill=0.95 --set hard.castChance=0.6   # 試算覆寫（不改 config）
//   node tools/sim-nova.mjs --nova-judge          # 假設：NOVA 拍牌也吃 Perfect 倍率（建議槓桿的試算）
//   node tools/sim-nova.mjs --harm-extra 0        # 共鳴反應額外延遲（預設 0.25 s）敏感度
//   node tools/sim-nova.mjs --lat 0.10            # 玩家輸入＋顯示延遲（秒，預設 0.05＝桌機；手機約 0.10）
//   node tools/sim-nova.mjs --judge 300,600 --no-nova-late   # 試算覆寫判定窗口／關閉 NOVA late 規則（重現 v0.4 規則用）
//   node tools/sim-nova.mjs --legacy-player       # 舊版樂觀玩家模型（v0.4：反應時間截斷於 Good 窗口內、無延遲）
//   node tools/sim-nova.mjs --mirror              # v0.6 遊戲行為：src/deal.js 公平發牌＋雙方鏡像牌堆（同種子同一副牌）
//   node tools/sim-nova.mjs --fair                # 對照：公平發牌但雙方各自一副牌（拆解「保底」與「鏡像」各自的影響）
//   node tools/sim-nova.mjs --mirror --human      # v0.7 分散注意力玩家模型（§12；預設參數＝校正值，可用下列旗標個別覆寫）
//     --players "p:median:sigma,..."                 # 對數常態反應時間的玩家（median 秒、sigma＝ln 標準差）；--human 預設 0.7:0.6:0.3 等四種
//     --att-lane 0.1 --att-recent 1:0.2 --rule-cost 0.3:4 --scan 0.1   # 每多一條活躍軌 +s｜W 秒內他軌換牌每條使出手率 ×(1-K)｜法則切換後 DUR 秒內 +COST｜換軌掃視 +s
//     --wrong-mult 2                                 # 誤拍／踩陷阱機率倍率（敏感度）
//   node tools/sim-nova.mjs --no-lane-gap         # 關閉 CONFIG.nova[*].laneGapMs（同軌最短間隔；預設套用，與遊戲相同）
//   （不加 --mirror／--fair＝v0.5 舊發牌：genCard 各自隨機、NOVA 沒有能量牌／特效牌，用來重現 §10 的表）
//
// v0.5 寫實玩家模型（預設）：反應時間不截斷；拍下時反應時間（含 --lat）> judge.goodMs ＝ late＝漏拍（連擊歸零）；
// 換牌前沒拍到也是漏拍。NOVA 同樣套用 judge.goodMs 的 late 規則（與 index.html rivalTick 一致）。
//
// 牌局機制複製自 index.html@fc15ff9（v0.3）：FULL_SONG、LAWS、genCard、rivalDeal、rivalTick、
// rivalMaybeCast、castOnPlayer、hit/miss/mistake 計分；並加入 v0.4 已定案的改動：
//   - 玩家判定 Perfect/Good/Late（BA.CONFIG.judge），Late 與失誤一律連擊歸零；
//   - 共鳴停牌：連線上升緣後 linkHoldSteps 步不落牌（玩家與 NOVA 皆同）；
//   - NOVA 拍牌延遲取自 novaProfile 的 delayMin/delayMax；NOVA 落牌與玩家同一組落點（含休止／倍速）。
// 模型假設與限制見 docs/design/balance-v0.4.md。index.html 改版時本檔需同步更新。
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const BA = require('../../../../src/config.js');
const CFG = BA.CONFIG; if (process.env.HOLD) CFG.linkHoldSteps = Number(process.env.HOLD);

// ---------------------------------------------------------------- 參數
const args = process.argv.slice(2);
// 譜面 id：第一個不是旗標、也不是旗標值的參數（旗標一律帶一個值，--nova-judge 例外）。
const CHART_ID = (() => {
  for (let i = 0; i < args.length; i++) {
    if (['--nova-judge', '--legacy-player', '--no-nova-late', '--mirror', '--fair', '--human', '--no-lane-gap'].includes(args[i])) continue;
    if (args[i].startsWith('--')) { i++; continue; }
    return args[i];
  }
  return 'full';
})();
const argVal = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const RUNS = Number(argVal('--runs', 2000));
const SEED = Number(argVal('--seed', 20261018));
const NOVA = JSON.parse(JSON.stringify(CFG.nova));
// --nova-judge：假設性槓桿——NOVA 的拍牌也套用 Perfect 倍率（延遲 ≤ perfectMs 時 ×perfectMult）。預設關閉＝v0.4 計畫行為。
const NOVA_JUDGE = args.includes('--nova-judge');
const LEGACY = args.includes('--legacy-player');
const NOVA_LATE = !args.includes('--no-nova-late');
// 發牌模式：legacy（v0.5 genCard，雙方各自）｜mirror（v0.6，src/deal.js 共用一副）｜fair（src/deal.js，雙方各一副）
const DEAL_MODE = args.includes('--mirror') ? 'mirror' : args.includes('--fair') ? 'fair' : 'legacy';
if (argVal('--judge', null)) { const [pm, gm] = argVal('--judge').split(',').map(Number); CFG.judge.perfectMs = pm; CFG.judge.goodMs = gm; }
const LAT = LEGACY ? 0 : Number(argVal('--lat', 0.05));
args.forEach((a, i) => {
  if (a !== '--set') return;
  const [path, v] = args[i + 1].split('=');
  const [lvl, key] = path.split('.');
  NOVA[lvl][key] = Number(v);
});

// 玩家模型（見 balance-v0.4.md §2、§10）。p＝注意到「拍得到」的目標牌並出手的機率；rtMu/rtSd＝反應時間常態分佈（秒）。
// 寫實模型（預設）：rtMu 0.40–0.55 s 是「比對殘影＋判斷法則＋避開陷阱」這類選擇反應的估計值（非量測）。
const PLAYERS = LEGACY ? [
  { p: 0.6, rtMu: 0.42, rtSd: 0.10 },
  { p: 0.8, rtMu: 0.34, rtSd: 0.10 },
  { p: 0.95, rtMu: 0.28, rtSd: 0.10 },
] : [
  { p: 0.7, rtMu: 0.50, rtSd: 0.12 },
  { p: 0.8, rtMu: 0.45, rtSd: 0.12 },
  { p: 0.8, rtMu: 0.55, rtSd: 0.12 },
  { p: 0.9, rtMu: 0.40, rtSd: 0.12 },
];
// v0.7 分散注意力模型（--human，§12）：玩家一次只能專注一軌。反應時間＝對數常態（median, sigma）＋輸入延遲＋注意力成本。
const HUMAN = args.includes('--human');
const PL_ARG = argVal('--players', HUMAN ? '0.7:0.6:0.3,0.7:0.5:0.3,0.7:0.7:0.3,0.8:0.45:0.3' : null);
if (PL_ARG) { PLAYERS.length = 0; for (const t of PL_ARG.split(',')) { const [p, med, sig] = t.split(':').map(Number); PLAYERS.push({ p, rtMu: med, rtSd: sig, logn: true }); } }
const ATT_LANE = Number(argVal('--att-lane', HUMAN ? 0.1 : 0));
const [ATT_W, ATT_K] = argVal('--att-recent', HUMAN ? '1:0.2' : '1:0').split(':').map(Number);
const [RULE_COST, RULE_DUR] = argVal('--rule-cost', HUMAN ? '0.3:4' : '0:0').split(':').map(Number);
const SCAN = Number(argVal('--scan', HUMAN ? 0.1 : 0));
const WRONG_MULT = Number(argVal('--wrong-mult', 1));
const LANE_GAP = !args.includes('--no-lane-gap');
const plLabel = (pl) => (LEGACY ? `${pl.p}` : `${pl.p} / ${pl.rtMu.toFixed(2)}s${pl.logn ? ` ln${pl.rtSd}` : ''}`);
function rtDraw(pl, extra = 0) {
  if (!pl.logn) return truncNormal(pl.rtMu + extra, pl.rtSd, RT_MIN, 3);
  return Math.max(RT_MIN, Math.min(4, pl.rtMu * Math.exp(pl.rtSd * gauss()) + extra));
}
const RT_MIN = 0.15;                    // 反應時間下限 0.15 s；舊模型另截斷於 min(換牌前, goodMs)
const HARM_EXTRA = Number(argVal('--harm-extra', 0.25)); // 共鳴需掃視多軌，多 0.25 s（可用 --harm-extra 調整做敏感度）
const FOG_MULT = 0.75;                   // 被霧化時命中率 ×0.75、誤踩陷阱率 ×1.5
const trapRate = (p) => Math.min(1, (0.05 + 0.5 * (1 - p)) * WRONG_MULT);  // 對陷阱牌出手機率
const wrongRate = (p) => Math.min(1, 0.1 * (1 - p) * WRONG_MULT);        // 對一般非目標牌誤拍機率
const harmRate = (p) => 0.75 * p;              // 看出有效共鳴並按下的機率

// ---------------------------------------------------------------- RNG
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let R = Math.random;
const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
const pick = (arr) => arr[Math.floor(R() * arr.length)];
function gauss() { let u = 0; while (u === 0) u = R(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R()); }
function truncNormal(mu, sd, lo, hi) {
  if (hi <= lo) return lo;
  for (let i = 0; i < 20; i++) { const x = mu + sd * gauss(); if (x >= lo && x <= hi) return x; }
  return lo + R() * (hi - lo);
}

// ---------------------------------------------------------------- 資料（index.html@fc15ff9）
const COLORS = ['RED', 'CYAN', 'GOLD'];
const SYMS = ['★', '◆', '●', '▲', '✚'];
const LAWS = {
  SEVEN:  { test: (c) => c.num === 7, make: (c) => { c.num = 7; } },
  STAR:   { test: (c) => c.sym === '★', make: (c) => { c.sym = '★'; } },
  PAIR10: { test: (c, p) => !!p && c.num + p.num === 10, make: (c, p) => { if (p) c.num = 10 - p.num; } },
  THREE:  { test: (c) => c.num === 3, make: (c) => { c.num = 3; } },
};
const CAST_COST = { FOG: 25, FAKE: 30, LOCK: 35, STEAL: 40 };
const BUILD_PATS = { A: [[0, 8], [0, 8], [0, 4, 8, 12], [0, 4, 8, 12]], S: [[3, 11], [3, 11], [3, 6, 11, 14], [3, 6, 11, 14]], D: [[], [14], [7, 14], [2, 7, 10, 14]] };
// 譜面取自 charts/<id>.js（與遊戲同一份資料）；模擬只用各段的 bars/law/tracks/hex/specials/link/dropAt/deal。
require('../../../../src/chart.js');
require('../../../../src/deal.js');
require('../../../../src/music.js');
const CHART = (() => {
  require(`../../../../charts/${CHART_ID}.js`);
  const c = BA.charts[CHART_ID];
  if (!c) throw new Error(`charts/${CHART_ID}.js 沒有定義 BA.charts[${JSON.stringify(CHART_ID)}]`);
  const errs = BA.validateChart(c);
  if (errs.length) throw new Error(errs.join('\n'));
  return c;
})();
const BPM = CHART.bpm, STEP = 60 / BPM / 4;
const GOAL = (() => {
  const g = argVal('--goal', null);
  if (g) { const [score, harmonies] = g.split(',').map(Number); return { score, harmonies }; }
  return (CHART.meta && CHART.meta.goal) || CFG.goal;
})();
const FULL_SONG = CHART.sections.map((s) => ({ key: s.key, bars: s.bars, law: s.law, tracks: s.tracks, hex: !!s.hex, specials: !!s.specials, link: !!s.link, dropAt: s.dropAt, deal: s.deal || {} }));
{ let b = 0; FULL_SONG.forEach((s) => { s.start = b; b += s.bars; }); }
const TOTAL_STEPS = FULL_SONG.reduce((n, s) => n + s.bars, 0) * 16;
const secOfBar = (bar) => { for (let i = FULL_SONG.length - 1; i >= 0; i--) if (bar >= FULL_SONG[i].start) return FULL_SONG[i]; return FULL_SONG[0]; };
const TRACK_IDS = ['A', 'S', 'D', 'F'];

// ---------------------------------------------------------------- 一場對戰
function simMatch(player, nova) {
  const J = CFG.judge;
  const S = { lastDeal: {}, score: 0, combo: 0, hits: 0, misses: 0, lates: 0, wrongs: 0, traps: 0, harmonies: 0, perfects: 0, goods: 0, targets: 0, harmOpps: 0,
    law: null, sec: FULL_SONG[0], linkUntil: 0, holdUntil: 0, wasLinked: false, harmonyClaimed: false,
    fakeLeft: 0, dropPending: false, fogUntil: 0, lock: null };
  const V = { score: 0, combo: 0, energy: 40, hits: 0, lates: 0, targets: 0, harms: 0, casts: 0, tops: {}, prevs: {}, cast: null };
  const T = {};
  TRACK_IDS.forEach((id) => { T[id] = { id, active: false, top: null, prev: null, restBar: -1, doubleBar: -1 }; });
  const active = () => TRACK_IDS.map((id) => T[id]).filter((t) => t.active);
  const actions = []; // {t, fn}
  // v0.6 發牌器：mirror＝雙方共用一個 dealer；fair＝各自一個（不同種子）。種子取自模擬 RNG，可重現。
  const DL = DEAL_MODE === 'legacy' ? null : (() => {
    const mk = () => BA.createDealer({ seed: Math.floor(R() * 4294967296) });
    const you = mk();
    return { you, nova: DEAL_MODE === 'mirror' ? you : mk(), idx: { you: {}, nova: {} } };
  })();
  function dealerCard(side, id, prevView, step) {
    const d = DL[side], idx = DL.idx[side], k = idx[id] || 0;
    const fresh = d.count(id) <= k;
    const ctx = { step, linked: isLinked(step), activeIds: active().map((t) => t.id), specials: !!S.sec.specials,
      drop: S.dropPending, dropChance: 0.015, fakeActive: S.fakeLeft > 0 };
    const base = d.card(id, k, ctx);
    if (fresh && ctx.drop && base.fx === 'ABL') S.dropPending = false;
    idx[id] = k + 1;
    let fake = false;
    if (side === 'you' && S.fakeLeft > 0 && base.fx !== 'ABL') { S.fakeLeft--; fake = true; }
    return d.view(base, prevView, side, id, k, fake);
  }
  const at = (t, fn) => actions.push({ t, fn });

  const isTwin = (c, p) => !!p && (c.num === p.num || c.sym === p.sym);
  const lawMatch = (c, p) => !!S.law && LAWS[S.law].test(c, p);
  const cardIsTarget = (c, p) => !!c && !c.trap && (c.fx === 'RES' || c.fx === 'ABL' || isTwin(c, p) || lawMatch(c, p));
  const isLinked = (st) => {
    if (st < S.linkUntil) return true;
    const bar = Math.floor(st / 16), sec = secOfBar(bar);
    return !!sec.link && (bar - sec.start) % 2 === 1;
  };

  function biasHarmony(c, tr) {
    const others = active().filter((t) => t !== tr).map((t) => t.top);
    if (others.length < 1 || others.some((o) => !o)) return false;
    const need = 10 - others.reduce((s, o) => s + o.num, 0);
    const sameCol = others.every((o) => o.color === others[0].color);
    if (need >= 1 && need <= 9 && (R() < 0.6 || !sameCol)) { c.num = need; return true; }
    if (sameCol) { c.color = others[0].color; return true; }
    return false;
  }
  function disguise(c, p) {
    c.trap = true;
    const law = S.law ? LAWS[S.law] : null;
    if (law && R() < 0.35) law.make(c, p);
    else if (p && R() < 0.5) c.num = p.num;
    else if (p) c.sym = p.sym;
    else if (law) law.make(c, p);
  }
  function maybeSpecial(c, sec) {
    const r = R();
    if (r < 0.06) c.fx = 'RES';
    else if (sec.specials && r < 0.115) c.fx = pick(['SWAP', 'LINK', 'SHIFT']);
    else if (sec.specials && r < 0.15) c.fx = pick(['DOUBLE', 'REST']);
  }
  function genCard(tr, p, rivalSide, st) {
    const c = { num: ri(1, 9), color: pick(COLORS), sym: pick(SYMS), trap: false, fx: null, slapped: false };
    const law = S.law ? LAWS[S.law] : null;
    if (!rivalSide) {
      if (S.fakeLeft > 0) { S.fakeLeft--; disguise(c, p); return c; }
      if (S.dropPending || R() < 0.015) { S.dropPending = false; c.fx = 'ABL'; return c; }
      if (tr && isLinked(st) && R() < 0.34 && biasHarmony(c, tr)) { maybeSpecial(c, S.sec); return c; }
    }
    const r = R();
    if (p && r < 0.16) { if (R() < 0.5) c.num = p.num; else c.sym = p.sym; }
    else if (law && r < 0.27) law.make(c, p);
    else if (p && r < 0.35) disguise(c, p);
    else { for (let i = 0; i < 40 && (isTwin(c, p) || lawMatch(c, p)); i++) { c.num = ri(1, 9); c.sym = pick(SYMS); } }
    if (!c.trap && !rivalSide) maybeSpecial(c, S.sec);
    return c;
  }

  // ---- 玩家
  function hit(base, grade) {
    S.combo++; S.hits++; S.maxCombo=Math.max(S.maxCombo||0,S.combo); if(base===500) S.harmPts=(S.harmPts||0)+Math.round((base + Math.min(S.combo, 25) * 10));
    let m = grade === 'perfect' ? J.perfectMult : J.goodMult; if (process.env.OD && Math.floor((S.curT||0)/STEP) < (S.overUntil||0)) m *= Number(process.env.ODM||2); S.energy = Math.min(100, (S.energy ?? 40) + (base===500?18:8));
    S.score += Math.round((base + Math.min(S.combo, 25) * 10) * m);
  }
  function mistake(penalty, isTrap) {
    S.combo = 0;
    if (isTrap) S.traps++; else S.wrongs++;
    S.score = Math.max(0, S.score - penalty);
  }
  const locked = (tr, st) => S.lock && S.lock.id === tr.id && st < S.lock.until;
  // 依目前已知落點，估計該軌下一張牌落下前還有多少秒（玩家能看到牌的時間上限）
  function dealsAt(tr, step) {
    const bar = step >> 4, s = step & 15, sec = secOfBar(bar), bi = bar - sec.start;
    if (!sec.tracks.includes(tr.id) || !sec.deal[tr.id]) return false;
    const set = new Set(sec.deal[tr.id][bi % sec.deal[tr.id].length]);
    if (tr.restBar === bar) set.clear();
    if (tr.doubleBar === bar) [...set].forEach((x) => { if (x + 2 < 16) set.add(x + 2); });
    return set.has(s);
  }
  function timeToNextDeal(tr, step) {
    for (let k = step + 1; k < Math.min(TOTAL_STEPS, step + 64); k++) if (dealsAt(tr, k)) return (k - step) * STEP;
    return 8;
  }
  // 注意力成本（--human）：活躍軌數、法則剛切換、換軌掃視 → 反應變慢；1 s 內他軌也換牌 → 較可能沒注意到
  function attExtra(tr, now) {
    let x = ATT_LANE * Math.max(0, active().length - 1);
    if (RULE_COST && S.ruleT !== undefined && now - S.ruleT < RULE_DUR) x += RULE_COST;
    if (SCAN && S.lastLane && S.lastLane !== tr.id) x += SCAN;
    return x;
  }
  function attMiss(tr, now) {
    if (!ATT_K) return 1;
    let n = 0; for (const id of TRACK_IDS) if (id !== tr.id && S.lastDeal[id] !== undefined && now - S.lastDeal[id] < ATT_W) n++;
    return Math.pow(1 - ATT_K, n);
  }
  function playerSees(tr, c, step, now) {
    const st = step, fog = st < S.fogUntil;
    const target = cardIsTarget(c, tr.prev);
    const AX = attExtra(tr, now), AM = attMiss(tr, now);
    S.lastDeal[tr.id] = now;
    if (target) {
      S.targets++;
      if (locked(tr, st)) return; // 鎖軌：拍不到，換牌時算漏拍
      if (R() >= player.p * AM * (fog ? FOG_MULT : 1)) return; // 漏拍（換牌時記 miss）
      const gap = timeToNextDeal(tr, step);
      const rt = LEGACY
        ? truncNormal(player.rtMu, player.rtSd, RT_MIN, Math.min(gap - 0.01, J.goodMs / 1000))
        : rtDraw(player) + LAT + AX;
      at(now + rt, (tnow) => {
        if (tr.top !== c || c.slapped || locked(tr, Math.floor(tnow / STEP))) return;
        c.slapped = true; S.lastLane = tr.id;
        // 寫實模型：超過 Good 窗口＝late＝漏拍（連擊歸零），與 index.html slap() 相同
        if (rt * 1000 > J.goodMs) { S.misses++; S.lates++; S.combo = 0; return; }
        const grade = rt * 1000 <= J.perfectMs ? 'perfect' : 'good';
        if (grade === 'perfect') S.perfects++; else S.goods++;
        hit(100, grade);
      });
    } else {
      const pr = c.trap ? trapRate(player.p) * (fog ? 1.5 : 1) : wrongRate(player.p);
      if (R() >= pr) return;
      const rt = (LEGACY ? truncNormal(player.rtMu, player.rtSd, RT_MIN, 0.6) : rtDraw(player)) + LAT + AX;
      at(now + rt, (tnow) => {
        if (tr.top !== c || c.slapped || locked(tr, Math.floor(tnow / STEP))) return;
        c.slapped = true;
        if (c.trap) mistake(200, true); else mistake(100, false);
      });
    }
  }
  function playerHarmonyCheck(now) {
    if (S.harmonyClaimed) return;
    const act = active(), tops = act.map((t) => t.top);
    if (tops.some((c) => !c) || tops.some((c) => c.trap)) return;
    const sum = tops.reduce((s, c) => s + c.num, 0);
    if (!(sum === 10 || tops.every((c) => c.color === tops[0].color))) return;
    S.harmOpps++;
    if (R() >= harmRate(player.p)) return;
    const rt = (LEGACY ? truncNormal(player.rtMu + HARM_EXTRA, player.rtSd, RT_MIN, 2) : rtDraw(player, HARM_EXTRA)) + LAT + ATT_LANE * Math.max(0, act.length - 1);
    at(now + rt, (tnow) => {
      const st = Math.floor(tnow / STEP);
      if (S.harmonyClaimed || !isLinked(st)) return;
      if (!act.every((t, j) => t.top === tops[j])) return;
      S.harmonyClaimed = true;
      S.harmonies++;
      hit(500, 'good');
    });
  }
  function deal(tr, step, now) {
    if (tr.top && !tr.top.slapped && cardIsTarget(tr.top, tr.prev)) { S.misses++; S.combo = 0; }
    const c = DL ? dealerCard('you', tr.id, tr.top, step) : genCard(tr, tr.top, false, step);
    tr.prev = tr.top; tr.top = c;
    const linked = isLinked(step);
    if (linked) S.harmonyClaimed = false;
    if (c.fx === 'LINK') S.linkUntil = Math.max(S.linkUntil, (Math.floor(step / 16) + 2) * 16);
    else if (c.fx === 'DOUBLE') tr.doubleBar = Math.floor(step / 16) + 1;
    else if (c.fx === 'REST') tr.restBar = Math.floor(step / 16) + 1;
    playerSees(tr, c, step, now);
    if (isLinked(step)) playerHarmonyCheck(now);
  }

  // ---- NOVA
  function rivalDeal(id, step, now) {
    const prev = V.tops[id] || null;
    const c = DL ? dealerCard('nova', id, prev, step) : genCard(null, prev, true, step);
    if (prev && !prev.slapped && cardIsTarget(prev, V.prevs[id])) V.combo = 0;
    V.prevs[id] = prev; V.tops[id] = c;
    const target = cardIsTarget(c, prev);
    if (target) V.targets++;
    let act = null;
    if (target && R() < nova.skill) act = 'hit';
    else if (c.trap && R() < 0.18) act = 'trap';
    else if (!target && !c.trap && R() < 0.04) act = 'wrong';
    if (act) {
      const delay = nova.delayMin + R() * (nova.delayMax - nova.delayMin);
      const vm = NOVA_JUDGE && delay * 1000 <= CFG.judge.perfectMs ? CFG.judge.perfectMult : 1;
      at(now + delay, () => {
        if (V.tops[id] !== c || c.slapped) return;
        c.slapped = true;
        // NOVA late 規則（index.html rivalTick）：反應 > judge.goodMs 不得分、連擊歸零
        if (NOVA_LATE && act === 'hit' && delay * 1000 > CFG.judge.goodMs) { V.combo = 0; V.lates++; return; }
        if (act === 'hit') { V.combo++; V.hits++; V.score += Math.round((100 + Math.min(V.combo, 25) * 10) * vm); V.energy = Math.min(100, V.energy + (c.fx === 'RES' ? 20 : 8)); }
        else if (act === 'trap') { V.combo = 0; V.score = Math.max(0, V.score - 200); }
        else { V.combo = 0; V.score = Math.max(0, V.score - 100); }
      });
    }
    if (isLinked(step)) {
      const ids = active().map((t) => t.id), tops = ids.map((k) => V.tops[k]);
      if (tops.every(Boolean) && !tops.some((x) => x.trap)) {
        const sum = tops.reduce((s, x) => s + x.num, 0);
        const same = tops.every((x) => x.color === tops[0].color);
        if ((sum === 10 || same) && R() < (nova.harm ?? Number(process.env.NOVA_HARM ?? 0.5))) {
          at(now + 0.4 + R() * 0.4, () => {
            const ids2 = active().map((t) => t.id);
            if (!ids2.every((k, j) => V.tops[k] === tops[j])) return;
            V.combo += 2; V.harms++;
            V.score += 500 + Math.min(V.combo, 25) * 20; V.harmPts=(V.harmPts||0)+500 + Math.min(V.combo, 25) * 20;
            V.energy = Math.min(100, V.energy + 18);
          });
        }
      }
    }
  }
  function rivalMaybeCast(sec, now) {
    if (!sec.hex || V.cast) return;
    if (V.energy < 40 || R() > nova.castChance) return;
    const id = V.energy >= 70 && R() < 0.2 ? 'STEAL' : pick(['FOG', 'FAKE', 'LOCK']);
    V.energy -= CAST_COST[id]; V.casts++;
    V.cast = true;
    at(now + 0.5, (tnow) => {
      V.cast = null;
      const st = Math.floor(tnow / STEP);
      if (id === 'FOG') S.fogUntil = st + 16;
      else if (id === 'FAKE') S.fakeLeft = 3;
      else if (id === 'LOCK') S.lock = { id: pick(active()).id, until: st + 16 };
      else { S.combo = 0; V.energy = Math.min(100, V.energy + 25); }
    });
  }

  function runActionsUntil(t) {
    for (;;) {
      let bi = -1;
      for (let i = 0; i < actions.length; i++) if (actions[i].t < t && (bi < 0 || actions[i].t < actions[bi].t)) bi = i;
      if (bi < 0) return;
      const a = actions.splice(bi, 1)[0]; S.curT = a.t;
      a.fn(a.t);
    }
  }

  // ---- 主迴圈（每 16 分音符一步）
  const gapSteps = LANE_GAP && nova.laneGapMs > 0 ? Math.ceil(nova.laneGapMs / 1000 / STEP - 1e-9) : 0;
  // v0.7.1：與 index.html 相同，譜面落點改由 BA.planDeals 預先排定（從「實際保留」的牌起算間隔、
  // 被共鳴停牌吃掉的落點不佔位、空窗上限 maxEmptyMs 補牌）；倍速／休止等執行期效果另行處理
  const plan = gapSteps ? BA.planDeals(CHART, { gapMs: nova.laneGapMs, maxEmptyMs: nova.maxEmptyMs, holdSteps: CFG.linkHoldSteps }) : null;
  const inBase = (tr, step) => { const bar = step >> 4, sec = secOfBar(bar), q = sec.deal[tr.id]; return !!q && q[(bar - sec.start) % q.length].includes(step & 15); };
  let lastAny = 0, lastDealt = 0, heldDeal = null;
  for (let step = 0; step < TOTAL_STEPS; step++) {
    const now = step * STEP;
    runActionsUntil(now);
    const bar = step >> 4, s = step & 15, sec = secOfBar(bar), bi = bar - sec.start;
    if (s === 0) {
      if (process.env.OD && (S.energy ?? 40) >= Number(process.env.ODC||20) && step >= (S.overUntil||0)) { S.energy = (S.energy ?? 40) - Number(process.env.ODC||20); S.overUntil = step + Number(process.env.ODL||32); S.ods=(S.ods||0)+1; }
      if (sec.dropAt !== undefined && bi === sec.dropAt) S.dropPending = true;
      rivalMaybeCast(sec, now);
      if (bi === 0) {
        S.sec = sec; S.law = sec.law;
        if (DL) { DL.you.setRule(sec.law, step); if (DL.nova !== DL.you) DL.nova.setRule(sec.law, step); }
        for (const id of TRACK_IDS) T[id].active = sec.tracks.includes(id);
        if (S.lawPrev !== sec.law) { S.ruleT = now; S.lawPrev = sec.law; }
      }
    }
    const linked = isLinked(step);
    if (linked && !S.wasLinked) { S.holdUntil = step + CFG.linkHoldSteps; playerHarmonyCheck(now); }
    S.wasLinked = linked;
    const held = step < S.holdUntil;
    // 停牌結束後補發被吃掉的牌（index.html releaseHeldDeal）
    if (!held && heldDeal && plan) {
      const h = heldDeal; heldDeal = null; const nx = plan.nextAfter(step - 1);
      if (plan.maxEmptySteps && isFinite(nx) && nx - lastDealt > plan.maxEmptySteps) { rivalDeal(h.id, step, now); deal(h, step, now); lastDealt = step; }
    }
    for (const id of TRACK_IDS) {
      const tr = T[id];
      if (!tr.active) continue;
      let ok = dealsAt(tr, step);
      const base = inBase(tr, step);
      // 休止：若跳過會造成超過上限的空窗，仍照計畫發牌（index.html scheduleStep）
      if (!ok && plan && base && tr.restBar === bar && plan.keep.has(id + ':' + step) && plan.maxEmptySteps
        && plan.nextAfter(step, (c) => T[c.id].restBar === (c.step >> 4)) - lastAny > plan.maxEmptySteps) ok = true;
      if (!ok) continue;
      if (plan && base) { if (!plan.keep.has(id + ':' + step)) continue; }
      else if (gapSteps) {
        const g = tr.doubleBar === bar ? Math.ceil(gapSteps / 2) : gapSteps;
        if (tr.lastDealStep !== undefined && step - tr.lastDealStep < g) continue;
      }
      tr.lastDealStep = step; lastAny = step;
      if (held) { if (plan) heldDeal = tr; continue; }
      rivalDeal(id, step, now);
      deal(tr, step, now); lastDealt = step; heldDeal = null;
    }
  }
  runActionsUntil(TOTAL_STEPS * STEP + 0.8);
  return { S, V };
}

// ---------------------------------------------------------------- 統計與輸出
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const quant = (arr, q) => arr[Math.min(arr.length - 1, Math.floor(q * arr.length))];
const LEVELS = Object.keys(NOVA);

function runCell(player, level, seed) {
  R = mulberry32(seed);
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
    acc.maxC=(acc.maxC||[]); acc.maxC.push(S.maxCombo||0); acc.ph=(acc.ph||0)+(S.harmPts||0); acc.vh=(acc.vh||0)+(V.harmPts||0); acc.vs=(acc.vs||0)+V.score; acc.vHit += V.hits; acc.vTgt += V.targets; acc.vHarm += V.harms; acc.pHarm += S.harmonies; acc.casts += V.casts; acc.opps += S.harmOpps;
  }
  ps.sort((a, b) => a - b); vs.sort((a, b) => a - b);
  return { win: win / RUNS, draw: draw / RUNS, goal: goal / RUNS, goalScore: goalScore / RUNS, goalHarm: goalHarm / RUNS, ps, vs,
    pReal: acc.pHit / acc.pTgt, perfShare: acc.perf / Math.max(1, acc.pHit), vReal: acc.vHit / acc.vTgt,
    vHarm: acc.vHarm / RUNS, maxC: acc.maxC.sort((a,b)=>a-b), vhShare: acc.vh/acc.vs, l3: acc.maxC.filter(x=>x>=14).length/RUNS, l5: acc.maxC.filter(x=>x>=32).length/RUNS, f8: acc.maxC.filter(x=>x>=8).length/RUNS, pHarm: acc.pHarm / RUNS, casts: acc.casts / RUNS, opps: acc.opps / RUNS, pTgtPer: acc.pTgt / RUNS, vTgtPer: acc.vTgt / RUNS };
}

const results = [];
PLAYERS.forEach((pl, pi) => LEVELS.forEach((lv, li) => {
  results.push({ pl, lv, r: runCell(pl, lv, SEED + pi * 100 + li) });
}));

const out = [];
out.push(`seed=${SEED} runs=${RUNS} song=${CHART_ID} ${TOTAL_STEPS / 16} bars @ ${BPM} BPM (${(TOTAL_STEPS * STEP).toFixed(0)} s)`);
out.push(`deal=${DEAL_MODE === 'mirror' ? 'mirror (v0.6 fair dealing, shared seeded deck)' : DEAL_MODE === 'fair' ? 'fair (v0.6 fair dealing, separate decks)' : 'legacy (v0.5 genCard, separate decks)'}`);
out.push(`player model=${LEGACY ? 'legacy (v0.4, RT capped at Good window)' : 'realistic (v0.5, no RT cap, late > goodMs = miss)'} input latency=${LAT}s harmony extra delay=${HARM_EXTRA}s judge=${CFG.judge.perfectMs}/${CFG.judge.goodMs}ms nova-late=${NOVA_LATE ? 'on' : 'off'}`);
if (HUMAN || PL_ARG) out.push(`human model: lognormal RT; att-lane=${ATT_LANE}s att-recent=${ATT_W}s×${ATT_K} rule-cost=${RULE_COST}s/${RULE_DUR}s scan=${SCAN}s wrong-mult=${WRONG_MULT}`);
out.push(`lane gap: ${LANE_GAP ? LEVELS.map((l) => `${l}=${NOVA[l].laneGapMs || 0}ms`).join(' ') : 'off'}`);
out.push(`NOVA${NOVA_JUDGE ? ' (--nova-judge)' : ''}: ${LEVELS.map((l) => `${l} skill=${NOVA[l].skill} cast=${NOVA[l].castChance} delay=${NOVA[l].delayMin}-${NOVA[l].delayMax}`).join(' | ')}`);
out.push('');
out.push('### 勝率（玩家 vs NOVA；平手另計）');
out.push('');
out.push(`| 玩家 p${LEGACY ? '' : ' / 反應中位數'} | ${LEVELS.map((l) => `vs ${l}`).join(' | ')} |`);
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
out.push("\n### 連擊");results.forEach(({pl,lv,r})=>out.push(`${plLabel(pl)} ${lv} maxCombo P10/P50/P90 ${quant(r.maxC,.1)}/${quant(r.maxC,.5)}/${quant(r.maxC,.9)} 達8:${pct(r.f8)} 達14(第3層):${pct(r.l3)} 達32(第5層):${pct(r.l5)} NOVA共鳴分佔比:${pct(r.vhShare)}`));console.log(out.join('\n'));
