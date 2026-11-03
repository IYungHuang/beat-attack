// Beat Attack — 新手引導（W24，設計 docs/design/w24-onboarding-settings.md）：教學參數、機制表、難度建議與難度卡片的純邏輯。
// 純資料與純函式，不碰 DOM；畫面在 index.html。Node 測試：tests/onboard.test.mjs。數字標【推測】的待試玩調整。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.ONBOARD_CFG = {
    tutBpm: 90,        // 教學慢速譜（練習曲 120 BPM 放慢）【推測】
    tutBeatGrace: 5,   // 教學踩拍步：連續幾次沒踩到就放寬成「拍中即過」並建議延遲校正【推測】
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
