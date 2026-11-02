// Beat Attack v0.4 — 可調數值集中表（BA.CONFIG）。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件。
// 數值依據與模擬結果：docs/design/balance-v0.4.md（tools/sim-nova.mjs 可重現）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.CONFIG = {
    // 反應時間（牌出現 → 拍下）判定；超過 goodMs 為 late＝漏拍（連擊歸零）。玩家與 NOVA 共用同一個 goodMs。
    // v0.5 公平性調整：由 300 / 600 放寬為 450 / 900（「比對牌面＋判斷法則＋輸入延遲」的人類反應約 0.45–0.65 s）。
    // 依據：docs/design/balance-v0.4.md §10（模擬估計）。
    // v0.7 人類反應調整：再放寬為 960 / 1920（每張牌都要「比對殘影＋判斷法則＋分散注意多軌」，選擇反應中位數約 0.8–1.2 s、長尾）。
    // 依據：docs/design/balance-v0.4.md §12（分散注意力玩家模型的模擬估計）。
    judge: { perfectMs: 960, goodMs: 1920, perfectMult: 1.5, goodMult: 1.0 },
    // 樂器疊層：連擊達門檻加一層（共 5 層）。
    // upFade＝升層淡入秒數（量化到下一拍後開始）；downFade＝降層每層淡出秒數；
    // staggerBeats＝失誤抽層時層與層的間隔（拍）；onGain＝層開啟時的 GainNode 增益。
    layers: { thresholds: [2, 4, 6, 9, 13], upFade: 0.25, downFade: 0.2, staggerBeats: 0.2, onGain: 1 },
    // 共鳴停牌：連線上升緣後不落新牌的步數（16 分音符；4 步 = 1 拍）。
    linkHoldSteps: 4,
    controlFx: ['FOG', 'LOCK', 'FAKE', 'REVERSE', 'NOISE'], // W10a（Q-H9）：反轉是控制效果；竊分不是。W16a：雜訊也是控制
    controlImmuneSteps: 16, // W6e2：同一目標同時最多 1 個控制效果、結束後 16 步免疫（Q-F13：新卡歸類由 W10a 定）
    harmonyGraceMs: 400, // W6e2（Q5）：連線中最近 400 ms 內任一刻頂牌組合成立，按共鳴就算成功（雙方）
    novaHarmBeat: true, // W6c：NOVA 連線中每拍評估共鳴（同一組頂牌只擲一次）；false＝舊行為（只在落牌時）
    // NOVA 四級（簡單／普通／困難／地獄）：skill＝對目標牌出手機率；castChance＝每小節施法機率；
    // delayMin/delayMax＝拍牌反應延遲（秒，均勻分佈）；laneGapMs＝同一軌兩張牌的最短間隔（毫秒，所有段落；
    //   套用在雙方共用的鏡像牌堆上，玩家與 NOVA 拿到完全相同的稀疏化牌序；倍速／超頻追加的牌同樣受此限制）；
    // harmChance＝NOVA 每次出手時順便湊共鳴的機率（霧化時 ×0.4）；
    // maxEmptyMs＝原本有落牌的段落內「所有軌都沒有新牌」的最長時間保證（v0.7.1，BA.planDeals）。
    // NOVA 拍牌也套用 judge.goodMs：延遲超過 Good 窗口不得分、連擊歸零（與玩家 late 規則一致）。
    // 校正依據：docs/design/balance-v0.4.md §14（v0.8，W4；玩家模型同 §12：單軌反應中位數 0.6 s、每多一條活躍軌 +0.1 s、
    //   1 s 內他軌換牌使出手率 ×0.8、法則切換後 4 s 內 +0.3 s、換軌掃視 +0.1 s）。目標＝full、桌機、校正玩家勝率
    //   easy 約 90–95%（以弱新手 vs easy 60–70% 為優先，§14）／normal 約 75%／hard 約 40%／hell 約 20%，皆為模擬估計。
    //   hard.skill 0.59（原 0.56）是為了在新共鳴公式下維持約 40%。各曲軌道數不變，無追趕機制。
    // W10e（2026-10-24）：改以參考玩家（製作人真人回放擬合，tools/sim-nova.mjs --ref）、全部曲目中位數校正：
    //   目標 easy 80／normal 50／hard 25／hell 10（±5），只動 skill：0.40→0.34、0.41→0.36、0.54→0.43、0.585→0.50
    //   （tools/sim-suite.mjs 2000 場：中位數 82.0／52.2／27.5／8.8）。之後校正一律照 docs/construction/w10e-guidance.md §3。
    nova: {
      easy:   { skill: 0.34, castChance: 0.08, harmChance: 0.15, delayMin: 0.35, delayMax: 0.80, laneGapMs: 1500, maxEmptyMs: 2000, hushSlip: 0.35 },
      normal: { skill: 0.36, castChance: 0.25, harmChance: 0.3, delayMin: 0.35, delayMax: 0.70, laneGapMs: 1250, maxEmptyMs: 1750, hushSlip: 0.2 }, // W6e1 Q9：0.47→0.45（個人化效果後 full normal 72.9%→78.0%，§14 目標 77.7%）；W6e2 Q-F14：0.45→0.46（施法量化＋控制免疫＋共鳴寬限後 80.9%→77.5%）；W10a×W7a 合併：鬼牌＋Σ10/20 讓 NOVA 共鳴變多（full/none 93.5/68.8/28.0/12.0）→ easy 0.44→0.40、normal 0.46→0.41、hard 0.60→0.52、hell 0.65→0.57；W10a2：NOVA／玩家都會拍鬼牌＋時停結束獎勵（full/none 估計 95.7/77.0/43.5/23.5）→ hard 0.52→0.54、hell 0.57→0.585
      hard:   { skill: 0.43, castChance: 0.29, harmChance: 0.4, delayMin: 0.25, delayMax: 0.50, laneGapMs: 1250, maxEmptyMs: 1750, hushSlip: 0.1 },
      hell:   { skill: 0.50, castChance: 0.40, harmChance: 0.5, delayMin: 0.12, delayMax: 0.30, laneGapMs: 1250, maxEmptyMs: 1750, hushSlip: 0.05 },
    },
    // v0.6 公平發牌（src/deal.js）。機率皆為「每張牌」：
    //   twinRate＝與殘影雙生；ruleRate＝直接做成法則目標（v0.5 為 0.11，改由保底補足）；trapRate＝陷阱；
    //   lookalikeShare＝陷阱偽裝成法則的比例（v0.5 為 0.35）；pityDeals＝跨軌連續幾張沒有法則目標後強制下一張為目標；
    //   openDeals＝法則切換後第幾張內必出第一張目標；floorSteps＝距上一張目標的步數上限（24 步＝1.5 小節）；
    //   trapGap＝每 trapGap 張最多 1 張陷阱（偽訊號覆蓋不受限但計入）；linkBias＝連線時偏向湊共鳴的機率；
    //   resRate／fxRate／fx2Rate＝能量牌、換位/連線/視角、倍速/休止的機率。
    // 依據：docs/design/balance-v0.4.md §11（模擬估計）。
    deal: {
      twinRate: 0.16, ruleRate: 0.06, trapRate: 0.08, lookalikeShare: 0.20,
      pityDeals: 7, openDeals: 4, floorSteps: 24, trapGap: 5,
      linkBias: 0.34, resRate: 0.06, fxRate: 0.055, fx2Rate: 0.035,
      jokerRate: 0.0625, // W7a：鬼牌每張 1/16；只對共鳴萬用（牌值仍 1–9）
    },
    // 局內能力卡隨機掉落（每張牌，只在對戰；雙方同一張，只有玩家能收集）。
    dropChance: 0.015,
    // 對戰目標門檻（沿用 v0.3）。
    // v0.7：依分散注意力玩家模型重訂（normal 時分數單獨達成約 75%；共鳴 1 次約 20–28%）。依據 balance-v0.4.md §12。
    goal: { score: 2600, harmonies: 1 },
    // 歌曲選擇：meta.difficulty 上限（1..maxDifficulty）。
    song: { maxDifficulty: 5 },
    // W15（Q-T7）：曲目星級 × NOVA 每小節施法機率的倍率（castChance × 倍率）。預設全 1＝不啟用；
    //   改任何一格都會改平衡，要 PM 裁決並跑 tools/sim-suite.mjs 重校（docs/construction/w15-guidance.md §11）。
    novaCastMultByStar: { 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 },
    // W15（Q-T3，D14）：曲目星級密度帶。dN＝普通級稀疏後的落牌數 ÷ 曲長（秒）；依序是 ★2／★3／★4／★5 的下限。
    starBands: [1.20, 1.45, 1.70, 1.95],
    // 選曲畫面動畫：slideMs＝卡片切換時間；tiltDeg＝鄰近卡片內傾角；selectedScale＝選中卡片放大倍率；glow＝選中卡片光暈。
    songSelect: { slideMs: 420, tiltDeg: 38, selectedScale: 1.18, glow: true },
    // 能力卡費用（能量）。NOVA 施法（index.html）與 tools/sim-nova.mjs 共用；被動卡（GLITCHSIGHT、FLOW）沒有費用。
    // OVERDRIVE：mult＝得分倍率、steps＝持續步數（16 步＝1 小節）。
    // W10a2：NOVA 與 playerAi 共用的拍鬼牌決策（鏡像公平；只在鬼牌落下時判定一次；不看比分）
    jokerAi: { hitK: 0.6, wrongK: 0.08, extraDelay: 0.15 },
    // W14c 寵物奧義：計量只靠拍中與被 NOVA 干擾／竊取（不靠時間）；第 8 小節前、剩不到 2 小節不能放；放了停發一小節。計量：參考玩家（--ref）normal 約在曲長 30～36% 集滿（full／shells／overclock／night，2026-11-01 sim）
    ult: { max: 100, perfect: 10, good: 6, hitBy: 25, minBar: 8, endGuardBars: 2, pauseSteps: 16 },
    abil: {
      FORESIGHT: { cost: 25 }, FORCELINK: { cost: 30 }, TIMESTOP: { cost: 25, maxUses: 3, endLayers: 1, endEnergy: 10 } /* W10d 步驟 4：費用 25、每場最多 3 次；W10a2：結束回升 1 層；最高層改 +10 能量 */, ABSORB: { cost: 20 }, MIRROR: { cost: 30 },
      OVERDRIVE: { cost: 30, mult: 1.5, steps: 16 },
      // W10d（Q-N6）：NOVA 被霧化時命中率改為 skill × novaHit、共鳴 × novaHarm；陷阱 0.5 不變。
      FOG: { cost: 25, hex: true, novaHit: 0.70, novaHarm: 0.7 }, FAKE: { cost: 30, hex: true }, LOCK: { cost: 30, hex: true }, STEAL: { cost: 40, hex: true },
      // W10a 新卡（Q-H9）：淨化、誘餌（反制，非干擾）；反轉（干擾、控制效果）；竊分（干擾、非控制：生效後 steps 步內抽成 pct）
      CLEANSE: { cost: 20 }, DECOY: { cost: 15 },
      REVERSE: { cost: 30, hex: true, steps: 16, novaHit: 0.75, novaWrong: 0.1, novaHarm: 0.7 }, SKIM: { cost: 35, hex: true, steps: 16, pct: 0.3 },
      // W16a 新卡（Q-C2／Q-C3）：餘燼（連段）、充能、預警（前置反制）、雜訊（干擾、控制）、賭注（冒險）、終曲（共鳴傳說）
      EMBER: { cost: 15, steps: 16, pct: 0.5, minCost: 8 }, CHARGE: { cost: 20, steps: 16, energy: 3, maxHits: 10 },
      WARD: { cost: 25, steps: 32 },
      NOISE: { cost: 20, hex: true, steps: 16, novaHit: 0.9, novaHarm: 0.7, noiseShare: 0.5 }, // W16a：單軌、只騙圖騰、不遮數字，所以比 FOG（全場 25）便宜；noiseShare＝一軌內換圖騰的比例；novaHarm＝NOVA 讀錯圖騰，共鳴率下降
      GAMBLE: { cost: 10, steps: 16, perfect: 1.3, good: 0.5 },
      FINALE: { cost: 45, steps: 32, mult: 1.5, refund: 20, hits: 2, graceMs: 900 },
    },
    // 被動卡（常駐，無費用）。hex＝干擾卡（需要對手）。引擎（src/engine/match.js）讀這兩項判斷能否施放（W6b）。
    abilPassive: ['GLITCHSIGHT', 'FLOW', 'HARMONYCALC'],
    // 對戰結算金幣：(base + round(scale × min(cap, 分數/目標))) × levelMult[難度]，勝利另加 win。見 BA.matchCoins。
    coins: { base: 40, scale: 120, cap: 1.5, win: 60, levelMult: { easy: 0.8, normal: 1.0, hard: 1.3, hell: 1.6 } },
    // 重複卡分解金幣（依稀有度）。
    dupCoins: { C: 30, R: 60, L: 120 },
  };

  // 對戰結算金幣（外層四捨五入）。
  BA.matchCoins = function (score, goalScore, level, win) {
    var c = BA.CONFIG.coins, m = c.levelMult[BA.novaLevelKey(level)];
    return Math.round((c.base + Math.round(c.scale * Math.min(c.cap, Math.max(0, score) / goalScore))) * m) + (win ? c.win : 0);
  };

  // W15（Q-T7）：星級施法倍率；表裡沒有或不是有限非負數就回 1。
  BA.novaCastMult = function (star, cfg) {
    var t = (cfg || BA.CONFIG).novaCastMultByStar, m = t ? t[star] : undefined;
    return (typeof m === 'number' && isFinite(m) && m >= 0) ? m : 1;
  };

  // star（選填）＝曲目星級；有給就把 castChance 乘上 BA.novaCastMult(star)（預設 1，數值不變）。
  BA.novaProfile = function (level, star) {
    var nova = BA.CONFIG.nova;
    var key = Object.prototype.hasOwnProperty.call(nova, level) ? level : 'normal';
    var p = nova[key];
    var cast = star === undefined ? p.castChance : p.castChance * BA.novaCastMult(star);
    return { skill: p.skill, castChance: cast, harmChance: p.harmChance, delayMin: p.delayMin, delayMax: p.delayMax, laneGapMs: p.laneGapMs, maxEmptyMs: p.maxEmptyMs, hushSlip: p.hushSlip };
  };

  // NOVA 難度的顯示文字：設定頁按鈕標籤與 ENEMY BEHAVIOR PROFILE 一律由 BA.CONFIG.nova 產生，數字不會與實際參數不一致。
  BA.novaLevels = ['easy', 'normal', 'hard', 'hell'];
  BA.novaLevelMeta = {
    easy:   { name: '簡單', blurb: '放慢節奏，適合新手。' },
    normal: { name: '普通', blurb: '平衡天梯對戰。' },
    hard:   { name: '困難', blurb: '極高侵略性施法與搶拍。' },
    hell:   { name: '地獄', blurb: '神經反應極限，極難勝過。' },
  };
  // 換位牌等級（製作人 2026-11-03）：NOVA 難度與曲子星級取較簡單的。0＝不出換位牌；1＝只換相鄰軌；2＝任何一軌。
  // 等級 1、2 換位維持 3 小節後換回（引擎 world.swapTier）。沒有 NOVA 難度（本地雙人）只看星級。NOVA 的反轉不受影響。
  BA.swapTier = function (level, star) {
    var byStar = !(star >= 3) ? 0 : star >= 4 ? 2 : 1;
    if (BA.novaLevels.indexOf(level) < 0) return byStar;
    var byLevel = level === 'easy' ? 0 : level === 'normal' ? 1 : 2;
    return Math.min(byLevel, byStar);
  };
  BA.novaLevelKey = function (level) {
    return BA.novaLevels.indexOf(level) >= 0 ? level : 'normal';
  };
  function sec(x) { return Number(x).toFixed(2); }
  function pct(x) { return Math.round(x * 100) + '%'; }
  BA.novaDelayLabel = function (level) {
    var p = BA.novaProfile(level);
    return '延遲 ' + sec(p.delayMin) + '~' + sec(p.delayMax) + 's';
  };
  BA.novaDescribe = function (level) {
    var key = BA.novaLevelKey(level);
    var p = BA.novaProfile(key);
    var m = BA.novaLevelMeta[key];
    return m.name + '難度：NOVA 出手命中率 ' + pct(p.skill) + '、每小節施法機率 ' + pct(p.castChance) +
      '、反應延遲 ' + sec(p.delayMin) + '~' + sec(p.delayMax) + 's；同軌落牌間隔至少 ' + sec(p.laneGapMs / 1000) + 's（你和 NOVA 相同）。' + m.blurb;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
