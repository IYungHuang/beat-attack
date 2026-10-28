// Beat Attack v0.4 — 回饋資料表（docs/design/feedback-matrix.md 的資料轉錄）。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出同一物件。
// 播放邏輯（fireFeedback）在 index.html；本檔只放資料與純函式，可在 Node 測試。
//
// 欄位：
//   sfx    音效名稱（index.html sfx() 的分支；'none' = 矩陣明定不發聲，comboDown）。
//   cls    飄字 CSS 類別（.pop.<cls>）。
//   flash  畫面邊緣暈影色（只動邊緣，中心 70% 透明）；null = 無。
//   ring   牌框外緣描邊類別（.ring-<ring>，outline 畫在牌框外，不蓋牌面）；null = 無。
//   text   飄字預設文字；null = 不飄字。呼叫端可用 info.text 覆寫（例如帶分數）。
//   shake  true = 震動 viewport（唯 wrong；REDUCED 時一律不加 shake 類別）。
//
// 裁定（controller / 本任務）：
//  - 失分事件（late/miss/wrong/trap）連擊歸零 → 全部疊層依序淡出，這件事由 syncLayers() 做，
//    fireFeedback 只負責音效/視覺/層燈。
//  - castReceived 不抽層（被干擾不是失誤）；唯一例外：STEAL 命中玩家會把連擊歸零（v0.3 規則），
//    所以 STEAL 那次層會被 syncLayers() 抽掉。
//  - harmony 的「停牌那一拍」是規格的共鳴停牌（linkHold，BA.CONFIG.linkHoldSteps），不是回饋密度調整。
//  - perfect 不縮放牌框（3D 牌堆縮放會蓋住溝槽與牌面）；改用描邊 + 外光。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.FEEDBACK = {
    perfect:      { sfx: 'perfect',      cls: 'perfect', flash: null,   ring: 'gold',    text: 'PERFECT', shake: false },
    good:         { sfx: 'good',         cls: 'good',    flash: null,   ring: 'teal',    text: 'GOOD',    shake: false },
    late:         { sfx: 'late',         cls: 'late',    flash: null,   ring: 'gray',    text: 'LATE',    shake: false },
    miss:         { sfx: 'miss',         cls: 'miss',    flash: null,   ring: 'maroon',  text: 'MISS',    shake: false },
    wrong:        { sfx: 'wrong',        cls: 'wrong',   flash: null,   ring: 'maroon2', text: 'WRONG',   shake: true  },
    trap:         { sfx: 'trap',         cls: 'trap',    flash: 'trap', ring: 'purple',  text: 'TRAP',    shake: false },
    comboUp:      { sfx: 'tick',         cls: 'info',    flash: null,   ring: null,      text: null,      shake: false },
    comboDown:    { sfx: 'none',         cls: 'miss',    flash: null,   ring: null,      text: null,      shake: false },
    layerUp:      { sfx: 'layerUp',      cls: 'gold',    flash: null,   ring: null,      text: null,      shake: false },
    layerDown:    { sfx: 'layerDown',    cls: 'miss',    flash: null,   ring: null,      text: null,      shake: false },
    harmony:      { sfx: 'harmony',      cls: 'gold',    flash: null,   ring: 'gold',    text: 'HARMONY', shake: false },
    castHit:      { sfx: 'castHit',      cls: 'gold',    flash: null,   ring: null,      text: null,      shake: false },
    castReceived: { sfx: 'castReceived', cls: 'bad',     flash: null,   ring: null,      text: null,      shake: false },
    castBlocked:  { sfx: 'shield',       cls: 'good',    flash: null,   ring: null,      text: 'BLOCKED', shake: false },
    timestopLimit: { sfx: 'shield',      cls: 'miss',    flash: null,   ring: null,      text: null,      shake: false }, // W10d：TIMESTOP 次數用完（拒絕音沿用 castBlocked 的 shield）
    petAct:       { sfx: 'skill',       cls: 'gold',    flash: null,   ring: null,      text: null,      shake: false }, // W11：寵物生效（沿用 skill 音）；W13a 起畫面由 petFx 負責、文字只在 #petTag 寫名字
  };

  // 連擊數字顏色：每個「開著的層數」0..5 一格（矩陣 5 段「白→藍→綠→金→彩虹」對 6 種狀態：
  // 0 白、1 藍、2 綠、3 金、4 粉橘（金→彩虹過渡）、5 彩虹）。5 = 'rainbow'（CSS 漸層字）。
  BA.COMBO_COLORS = ['#ffffff', '#5aa9ff', '#4dffb0', '#ffd75e', '#ff9a5e', '#ff7ad9'];
  BA.comboColor = function (combo) {
    var th = BA.CONFIG.layers.thresholds;
    var lv = BA.layerLevel(combo, th);
    return BA.COMBO_COLORS[Math.min(lv, BA.COMBO_COLORS.length - 1)];
  };

  // 層燈時間（毫秒），全部取自 BA.CONFIG.layers，與音訊淡入淡出一致。
  BA.pipTiming = function (beatSec) {
    var L = BA.CONFIG.layers;
    return {
      upMs: Math.round(L.upFade * 1000),
      downMs: Math.round(L.downFade * 1000),
      staggerMs: Math.round(L.staggerBeats * beatSec * 1000),
    };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
