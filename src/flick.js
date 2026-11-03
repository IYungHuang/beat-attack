// Beat Attack W20 — 甩牌（FLICK）：少數目標牌可以甩；拍中後在窗口內往扇形的某一份甩，牌背就蓋住對手那一軌（推薦那一份蓋比較久）。
// 設計：docs/design/flick-card-design.md。本檔只放數值表與純函式；規則在 src/engine/match.js（world.flick 有值才生效）。
// 數值不放 CONFIG：開局時整包寫進 world.flick（也寫進回放 meta），引擎只讀 world.flick，舊回放與 cfgHash 都不受影響。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 甩牌選的是「對手的哪一軌」：0～3＝A／S／D／F。鍵盤 ← ↓ ↑ → 依序對應扇形由左到右（只開三軌時 ← ↑ →，↓ 也算中間）。
  // 牌上的 flick＝推薦（金色）那一份；照推薦甩蓋 coverBestMs，甩別份蓋 coverMs（製作人 2026-11-02）。
  BA.FLICK_DIRS = ['L', 'D', 'U', 'R'];
  BA.FLICK_ARROWS = ['←', '↓', '↑', '→'];

  BA.FLICK_CFG = {
    // 玩家目標牌變甩牌的機率（製作人 2026-11-02：10／20／30／30 → 25／35／45／45 → 不分難度 50%；人反應比模擬慢，靠多出現補手感）
    rate: { easy: 0.50, normal: 0.50, hard: 0.50, hell: 0.50 },
    // NOVA 的目標牌變甩牌的機率：維持 25／35／45／45（製作人：NOVA 的甩牌先不調整）。雙人與線上用普通
    novaRate: { easy: 0.25, normal: 0.35, hard: 0.45, hell: 0.45 },
    // NOVA 拍中甩牌後出手甩的機率（甩就照推薦那一份）。製作人 2026-11-02：牌背改成等該拍的牌才蓋、效果約變 2.3 倍後調弱 NOVA（原 .40／.55／.70／.80 減半）【sim 校正】
    novaOk: { easy: 0.20, normal: 0.28, hard: 0.35, hell: 0.40 },
    winMs: 875,    // 拍中後的甩牌窗口（0.4→0.5 試玩代理人；0.5→0.7 製作人 2026-11-02：扇形改成拍中才出現；試玩後再加 25%＝0.875）
    coverMs: 1300,     // 甩向非推薦的那一份：牌背停在對手那一軌，下一張牌發到底下後再蓋這麼久（製作人 2026-11-02；11-03 試玩：不夠久，600→1000→1300）【推測，待試玩】
    coverBestMs: 1800, // 照推薦（金色）那一份甩：蓋比較久（NOVA 一律照推薦；11-03 試玩：NOVA 蓋玩家尤其不夠久，900→1500→1800）【推測，待試玩】
    novaHit: 0.7,  // NOVA 被蓋住：那一軌排好的出手留下的機率、期間新牌的命中門檻倍率（NOVA 沒有畫面的等價效果）【推測】
  };

  // 開局參數：level＝NOVA 難度（easy／normal／hard／hell）。沒有難度（雙人、線上）用 normal 的機率。回傳 null＝這場不出甩牌。
  BA.flickInit = function (level) {
    var C = BA.FLICK_CFG, lv = C.rate[level] != null ? level : 'normal';
    return { rate: C.rate[lv], novaRate: C.novaRate[lv], novaOk: C.novaOk[lv], winMs: C.winMs, coverMs: C.coverMs, coverBestMs: C.coverBestMs, novaHit: C.novaHit };
  };

  // 扇形：active＝對手有開的軌序（由左到右），回傳選中的軌序。key＝方向鍵碼 0～3（← ↓ ↑ →）。
  BA.flickLaneOfKey = function (key, active) {
    var n = active.length; if (!n) return null;
    if (n >= 4) return active[key];
    if (n === 3) return active[key === 0 ? 0 : key === 3 ? 2 : 1];
    return active[key === 0 || key === 1 ? 0 : n - 1];
  };
  // vec＝[x, y]（螢幕座標，y 往下為正；搖桿或觸控滑動）：扇形是上半圓，左→右對應 active 由左到右；往下推只看左右。
  BA.flickLaneOfVec = function (x, y, active) {
    var n = active.length; if (!n) return null;
    var a = Math.atan2(-y, x); // 右＝0、上＝π/2、左＝π
    if (a < 0) a = x < 0 ? Math.PI : 0;
    var k = Math.min(n - 1, Math.floor((Math.PI - a) / Math.PI * n));
    return active[k];
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
