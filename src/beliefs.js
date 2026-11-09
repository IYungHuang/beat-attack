// Beat Attack — 信念網（docs/design/belief-network.md）：搭檔＝信念、外觀＝各陣營的信物。
// 這裡只有資料與換算（信念句、陣營、三條軸、信物檔名、顏色），不碰對局規則——規則仍在 src/engine/match.js、src/pets.js。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 陣營：每個信念記「屬於哪些陣營」（清單，可多可少；陣營獨有的信念每陣營可能不只一個，不要寫死數量）。
  var FACTIONS = ['earth', 'ring', 'moon']; // 地球人類／戴森環改造人／月球神諭貴族
  // 三條軸（-1～1）【推測】大略位置，數值待平衡時以真人回放驗證：
  //   who 對象：自己 -1 ↔ 別人 +1；act 動作：守住 -1 ↔ 打破 +1；time 時間：記住 -1 ↔ 期待 +1
  // token：信物檔名（assets/art/tokens/<陣營>/<token>-lv<1~3>.glb）；lines：每一層的信念句（只當故事說明，畫面名字仍用形態名）
  var BELIEFS = {
    LUME: { factions: ['earth', 'ring', 'moon'], token: 'lume', axes: { who: -0.6, act: -0.8, time: 0.6 },
      lines: { 1: '還會有明天', 2: '有人在等我回去', 3: '我不屬於任何人' } },
    NOCT: { factions: ['earth'], token: 'noct', axes: { who: 0.5, act: 0.4, time: -0.5 },
      lines: { 1: '等，總會等到', 2: '它也會累', 3: '拿回本來屬於我們的' } },
    REND: { factions: ['earth', 'ring', 'moon'], token: 'rend', axes: { who: 0, act: 0.8, time: 0.1 },
      lines: { 1: '憤怒', 2: '先下手', 3: '不照你的節拍走' } },
    SCORCH: { factions: ['earth', 'ring', 'moon'], token: 'scorch', axes: { who: 0.8, act: 0.7, time: -0.8 },
      lines: { 1: '每一筆我都記得', 2: '讓他們付出代價', 3: '燒掉退路' } },
  };
  // 已經放進專案的信物 3D 檔：{ 陣營: { 信物: [有的層級] } }。製作人生成好、檔案放進 assets/art/tokens/ 後在這裡登記，
  // 沒登記就不去抓（不會在主控台留下 404），詳情頁照舊顯示圖騰。
  var TOKENS = { earth: { noct: [1, 2] } };
  // 主題 → 陣營（只改外觀）：目前只有地球（dystopia）有信物；其他主題等世界觀與美術定了再接
  var THEME_FACTION = { dystopia: 'earth' };

  function beliefOf(petId) { return BELIEFS[petId] || null; }
  function factionOf(theme) { return THEME_FACTION[theme] || null; }
  function inFaction(petId, faction) { var b = beliefOf(petId); return !!(b && faction && b.factions.indexOf(faction) >= 0); }
  function line(petId, lv) { var b = beliefOf(petId); return b ? b.lines[Math.max(1, Math.min(3, lv | 0))] || null : null; }
  function tokenUrl(petId, faction, lv) {
    if (!inFaction(petId, faction)) return null;
    return 'assets/art/tokens/' + faction + '/' + BELIEFS[petId].token + '-lv' + Math.max(1, Math.min(3, lv | 0)) + '.glb';
  }
  // 某一層還沒有檔案時，用最接近的已登記層（先往下找、再往上）——素材一件件到，畫面先有東西看
  function tokenLevel(petId, faction, lv) {
    var t = inFaction(petId, faction) && TOKENS[faction] && TOKENS[faction][BELIEFS[petId].token];
    if (!t || !t.length) return 0;
    lv = Math.max(1, Math.min(3, lv | 0));
    for (var d = 0; d < 3; d++) { if (t.indexOf(lv - d) >= 0) return lv - d; if (t.indexOf(lv + d) >= 0) return lv + d; }
    return 0;
  }
  // 這一層的信物檔有沒有登記（有才去載）
  function hasToken(petId, faction, lv) {
    var t = inFaction(petId, faction) && TOKENS[faction] && TOKENS[faction][BELIEFS[petId].token];
    return !!(t && t.indexOf(Math.max(1, Math.min(3, lv | 0))) >= 0);
  }
  // 信念顏色：三條軸＝紅、綠、藍三個通道（對象→紅、動作→綠、時間→藍），再拉開到看得清楚的範圍
  function color(petId) {
    var b = beliefOf(petId);
    if (!b) return null;
    var c = [b.axes.who, b.axes.act, b.axes.time].map(function (v) { return 0.5 + 0.5 * Math.max(-1, Math.min(1, v)); });
    var lo = Math.min.apply(null, c), hi = Math.max.apply(null, c), span = Math.max(0.2, hi - lo);
    return c.map(function (v) { return Math.round(255 * (0.18 + 0.74 * (v - lo) / span)); });
  }

  BA.BELIEF_FACTIONS = FACTIONS;
  BA.BELIEFS = BELIEFS;
  BA.BELIEF_TOKENS = TOKENS;
  BA.belief = { of: beliefOf, factionOf: factionOf, inFaction: inFaction, line: line, tokenUrl: tokenUrl, hasToken: hasToken, tokenLevel: tokenLevel, color: color };
  if (typeof module !== 'undefined' && module.exports) module.exports = { FACTIONS: FACTIONS, BELIEFS: BELIEFS, TOKENS: TOKENS, belief: BA.belief };
})(typeof globalThis !== 'undefined' ? globalThis : this);
