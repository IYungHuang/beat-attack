// Beat Attack — W25c 霓虹街景中央全息由遠而近：女體與半身像輪流出現，一次比一次靠近玩家，最近時半身像盯著玩家、訊號撕裂後回到最遠。
// 只是選單畫面：不進對局、回放。這裡是純函式（Node 測試 tests/holo-approach.test.mjs），bg3d 負責套到物件上。
// 距離＝離鏡頭的公尺數（鏡頭 z 120、垂直視角 48°）。數字【推測，待試玩】。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  var HALF = Math.tan(24 * Math.PI / 180);
  BA.HOLO_APPROACH = {
    dist: [620, 510, 420, 300, 230, 130], // 偶數次是女體、奇數次是半身像；女體最近只到 230，再近頭就出畫面
    last: 5,
    creep: 0.12,         // 每次出現期間再靠近的比例
    figureH: 94.5,       // 女體高度（270 × 0.35）
    bustH: 92, eyeY: 0.67, // 半身像高度、右眼鏡頭的局部高度
    bustFar: { d: 510, x: -6, y: 38 }, bustNear: { d: 130, y: -38 }, // 半身像靠近時往下移，臉才會留在畫面中央
    figureSec: 18.4,     // 女體一次出現的秒數（組裝 3、停留 13、拆解 2.4）
    still: { figure: 320, bust: 510 }, // 減少動態：固定在改版前的距離
  };
  var A = BA.HOLO_APPROACH;

  BA.holoApproachWho = function (step) { return step % 2 ? 'bust' : 'figure'; };
  BA.holoApproachNext = function (step) { return step >= A.last ? 0 : step + 1; };
  BA.holoApproachDist = function (step, u) {
    return A.dist[step] * (1 - A.creep * Math.max(0, Math.min(1, u)));
  };
  // 佔畫面高度的比例
  BA.holoApproachShare = function (step, u) {
    var h = BA.holoApproachWho(step) === 'bust' ? A.bustH : A.figureH;
    return h / (2 * HALF * BA.holoApproachDist(step, u));
  };
  BA.holoApproachBust = function (d) {
    var F = A.bustFar, N = A.bustNear;
    return { x: F.x * d / F.d, y: N.y + (d - N.d) / (F.d - N.d) * (F.y - N.y) };
  };
  // 半身像從第幾個半圈開始：前兩次各轉半圈接起來剛好一圈，第三次（最近）不轉、從正面開始盯著玩家，下一輪接著轉不會跳
  BA.holoApproachTurns = function (round, step) { return 2 * round + (step - 1) / 2; };
  // 最後一次的左右轉頭（弧度）：先看一下四周，後段定住正面朝前
  BA.holoApproachStareYaw = function (u) {
    var x = Math.max(0, Math.min(1, u));
    return 0.5 * Math.sin(3 * Math.PI * x) * (1 - x) * (1 - x);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
