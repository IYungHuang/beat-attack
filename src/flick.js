// Beat Attack W20 — 甩牌（FLICK）：少數目標牌帶方向箭頭，拍中後在窗口內往箭頭方向甩，甩對＝干擾對手對應的那一軌。
// 設計：docs/design/flick-card-design.md。本檔只放數值表與純函式；規則在 src/engine/match.js（world.flick 有值才生效）。
// 數值不放 CONFIG：開局時整包寫進 world.flick（也寫進回放 meta），引擎只讀 world.flick，舊回放與 cfgHash 都不受影響。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 方向碼 0～3＝← ↓ ↑ →，同時是對手被干擾的軌序（A／S／D／F，製作人 2026-11-02 定案 §10 方案 A）
  BA.FLICK_DIRS = ['L', 'D', 'U', 'R'];
  BA.FLICK_ARROWS = ['←', '↓', '↑', '→'];

  BA.FLICK_CFG = {
    // 目標牌變甩牌的機率（製作人 2026-11-02：簡單 10／普通 20／困難 30，地獄沿用 30；雙人與線上 20）
    rate: { easy: 0.10, normal: 0.20, hard: 0.30, hell: 0.30 },
    // NOVA 拍中甩牌後甩對的機率【推測，待 sim 與試玩校正】
    novaOk: { easy: 0.40, normal: 0.55, hard: 0.70, hell: 0.80 },
    winMs: 400,    // 拍中後的甩牌窗口【推測】
    coverMs: 600,  // 被甩中：甩過去的牌背面朝上蓋住那一軌的時間（製作人 2026-11-02 同意 0.6 秒）【推測，待試玩】
    novaHit: 0.7,  // NOVA 被蓋住：那一軌排好的出手留下的機率、期間新牌的命中門檻倍率（NOVA 沒有畫面的等價效果）【推測】
  };

  // 開局參數：level＝NOVA 難度（easy／normal／hard／hell）。沒有難度（雙人、線上）用 normal 的機率。回傳 null＝這場不出甩牌。
  BA.flickInit = function (level) {
    var C = BA.FLICK_CFG, lv = C.rate[level] != null ? level : 'normal';
    return { rate: C.rate[lv], novaOk: C.novaOk[lv], winMs: C.winMs, coverMs: C.coverMs, novaHit: C.novaHit };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
