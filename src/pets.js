// Beat Attack W11 — 寵物助手資料（第一隻：流明／LUME）
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
// 本批只有資料與存檔正規化；規則在 src/engine/match.js 的 petReact。養成／升級／獲得順延（w11-guidance §11）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 控制效果的顯示名稱（引擎事件只帶 id；畫面與文件共用這一張表）
  var CONTROL_LABEL = { FOG: '霧化', LOCK: '鎖軌', FAKE: '偽訊號', REVERSE: '反轉' };
  BA.PET_CONTROL_LABEL = CONTROL_LABEL;

  // 可解除的順序＝解除優先序（FOG → LOCK → REVERSE → FAKE）；SKIM／STEAL 不在表內。
  BA.PETS = [
    {
      id: 'LUME',
      name: '流明',
      role: 'cleanse',
      desc: 'NOVA 的控制效果命中你時，自動解除 1 個（霧化、鎖軌、偽訊號、反轉）。每場最多 1 次。不解除竊分與竊取。',
      short: 'NOVA 控制命中時自動解除 1 個；每場 1 次。',
      clears: ['FOG', 'LOCK', 'REVERSE', 'FAKE'],
      uses: 1,
      cooldown: 32, // 步（16 分音符）；32 步＝2 小節
      minSteps: 4, // 控制剩餘 ≤ 4 步（1 拍）就不浪費次數
      pveOnly: true,
      unlockWins: 2, // W12：第二場 PvE 勝利後獲得（新存檔一開始沒有）
    },
  ];

  var byId = {};
  BA.PETS.forEach(function (p) { byId[p.id] = p; });
  BA.petById = function (id) { return byId[id] || null; };
  BA.petList = function () { return BA.PETS.slice(); };
  BA.petOwned = function (profile, id) { return !!(profile && profile.pets && profile.pets[id]); };
  BA.petEquipped = function (profile) {
    var id = profile && profile.pet;
    return id && BA.petById(id) && BA.petOwned(profile, id) ? id : null;
  };
  // 舊存檔／匯入存檔正規化：只補欄位、不新增存檔 key。
  // 沒有 pets 的舊存檔視為已擁有流明（不剝奪既有玩家）；新存檔由 freshProfile 明確給 false。
  // 裝備中的寵物必須存在且已擁有，否則卸下。
  BA.normalizePets = function (profile) {
    if (!profile) return profile;
    if (!profile.pets || typeof profile.pets !== 'object') profile.pets = { LUME: true };
    if (profile.pet && (!BA.petById(profile.pet) || !BA.petOwned(profile, profile.pet))) profile.pet = null;
    if (profile.pet == null) profile.pet = null;
    return profile;
  };

  // W12：檢查解鎖條件（目前只有流明的第二場勝利）。符合時直接寫入擁有表並回傳定義，
  // 由畫面負責存檔與顯示「獲得搭檔」；不符合回傳 null。
  BA.petUnlockCheck = function (profile) {
    if (!profile || !profile.pets) return null;
    for (var i = 0; i < BA.PETS.length; i++) {
      var p = BA.PETS[i];
      if (p.unlockWins && !BA.petOwned(profile, p.id) && (profile.wins || 0) >= p.unlockWins) {
        profile.pets[p.id] = true;
        return p;
      }
    }
    return null;
  };

  // 構築頁與 HUD 用的簡單幾何圖示（不用外部檔案；顏色跟 currentColor）。
  BA.petIconSvg = function (id) {
    if (id !== 'LUME') return '';
    return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">'
      + '<path d="M16 3.5 28 16 16 28.5 4 16Z" fill="none" stroke="currentColor" stroke-width="2"/>'
      + '<circle cx="16" cy="16" r="4.2" fill="currentColor"/>'
      + '<path d="M16 0.5v4M16 27.5v4M0.5 16h4M27.5 16h4" stroke="currentColor" stroke-width="1.5"/>'
      + '</svg>';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
