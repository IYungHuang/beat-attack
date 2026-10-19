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
    judge: { perfectMs: 450, goodMs: 900, perfectMult: 1.5, goodMult: 1.0 },
    // 樂器疊層：連擊達門檻加一層（共 5 層）。
    // upFade＝升層淡入秒數（量化到下一拍後開始）；downFade＝降層每層淡出秒數；
    // staggerBeats＝失誤抽層時層與層的間隔（拍）；onGain＝層開啟時的 GainNode 增益。
    layers: { thresholds: [4, 8, 14, 22, 32], upFade: 0.25, downFade: 0.2, staggerBeats: 0.2, onGain: 1 },
    // 共鳴停牌：連線上升緣後不落新牌的步數（16 分音符；4 步 = 1 拍）。
    linkHoldSteps: 4,
    // NOVA 四級（簡單／普通／困難／地獄）：skill＝對目標牌出手機率；castChance＝每小節施法機率；
    // delayMin/delayMax＝拍牌反應延遲（秒，均勻分佈）。
    // NOVA 拍牌也套用 judge.goodMs：延遲超過 Good 窗口不得分、連擊歸零（與玩家 late 規則一致）。
    // 校正依據：docs/design/balance-v0.4.md §11（v0.6 鏡像牌堆；目標＝參考玩家 0.8 命中／0.55 s、full、桌機時玩家勝率
    //   easy 80%／normal 60%／hard 40%／hell 20%，±3；皆為寫實玩家模型的模擬估計）。§10 為 v0.5。延遲皆 < judge.goodMs（900 ms）。
    nova: {
      easy:   { skill: 0.66, castChance: 0.12, delayMin: 0.35, delayMax: 0.80 },
      normal: { skill: 0.68, castChance: 0.25, delayMin: 0.35, delayMax: 0.70 },
      hard:   { skill: 0.69, castChance: 0.29, delayMin: 0.25, delayMax: 0.50 },
      hell:   { skill: 0.70, castChance: 0.40, delayMin: 0.12, delayMax: 0.30 },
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
    },
    // 局內能力卡隨機掉落（每張牌，只在對戰；雙方同一張，只有玩家能收集）。
    dropChance: 0.015,
    // 對戰目標門檻（沿用 v0.3）。
    goal: { score: 6000, harmonies: 3 },
    // 歌曲選擇：meta.difficulty 上限（1..maxDifficulty）。
    song: { maxDifficulty: 5 },
    // 選曲畫面動畫：slideMs＝卡片切換時間；tiltDeg＝鄰近卡片內傾角；selectedScale＝選中卡片放大倍率；glow＝選中卡片光暈。
    songSelect: { slideMs: 420, tiltDeg: 38, selectedScale: 1.18, glow: true },
    // 重複卡分解金幣（依稀有度）。
    dupCoins: { C: 30, R: 60, L: 120 },
  };

  BA.novaProfile = function (level) {
    var nova = BA.CONFIG.nova;
    var key = Object.prototype.hasOwnProperty.call(nova, level) ? level : 'normal';
    var p = nova[key];
    return { skill: p.skill, castChance: p.castChance, delayMin: p.delayMin, delayMax: p.delayMax };
  };

  // NOVA 難度的顯示文字：設定頁按鈕標籤與 ENEMY BEHAVIOR PROFILE 一律由 BA.CONFIG.nova 產生，數字不會與實際參數不一致。
  BA.novaLevels = ['easy', 'normal', 'hard', 'hell'];
  BA.novaLevelMeta = {
    easy:   { name: '簡單', blurb: '放慢節奏，適合新手。' },
    normal: { name: '普通', blurb: '平衡天梯對戰。' },
    hard:   { name: '困難', blurb: '極高侵略性施法與搶拍。' },
    hell:   { name: '地獄', blurb: '神經反應極限，極難勝過。' },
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
      '、反應延遲 ' + sec(p.delayMin) + '~' + sec(p.delayMax) + 's。' + m.blurb;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
