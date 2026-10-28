// B6（Q-S1 方案 B，2026-10-28 裁決）：存檔篡改的後果。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
//
// 不偷錢、不放小丑（W10b 骨架已移除）。被判篡改的存檔：
//   · 首頁顯示可點的 🎭，點開看說明（畫面在 index.html #tamperInfo）；
//   · 不再獲得寵物材料／目標任務進度（Q-P46；W14b 發放前必須呼叫 canEarnProgress）；
//   · 之後的排行榜不上傳（W10c4 上線時呼叫 canUpload）。
// 標記 `_tf` 寫在簽章內（src/saveguard.js），存檔洗不掉；只有「重置存檔」能清除（Q-S8）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.punish = {
    isActive: function (profile) { return !!(profile && profile.tampered); },
    canEarnProgress: function (profile) { return !BA.punish.isActive(profile); },
    canUpload: function (profile) { return !BA.punish.isActive(profile); },
    INFO: {
      title: '存檔異常',
      lines: [
        '這份存檔的內容和簽章對不上，代表它曾在遊戲外被修改過（例如直接改瀏覽器的 localStorage，或匯入了改過的存檔代碼）。',
        '你仍然可以照常遊玩、購買、升級；金幣與卡牌不會被扣除。',
        '但這份存檔之後不會再獲得寵物材料與目標任務進度，未來的排行榜也不會上傳成績。',
        '這個標記會一直保留，直到你重置存檔（所有進度會清空，無法復原）。',
      ],
    },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA.punish;
})(typeof globalThis !== 'undefined' ? globalThis : this);
