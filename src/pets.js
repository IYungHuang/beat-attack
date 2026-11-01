// Beat Attack W11／W12 — 寵物助手資料（流明／LUME、宵／NOCT）
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。
// 規則在 src/engine/match.js 的 petReact（解除）與 petTick（吸能量）；養成在 W12c。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 控制效果的顯示名稱（引擎事件只帶 id；畫面與文件共用這一張表）
  var CONTROL_LABEL = { FOG: '霧化', LOCK: '鎖軌', FAKE: '偽訊號', REVERSE: '反轉', NOISE: '雜訊' };
  BA.PET_CONTROL_LABEL = CONTROL_LABEL;
  BA.PET_ROLE_LABEL = { cleanse: '解除', drain: '干擾', attack: '攻擊' };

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
      refund: [0, 0, 4, 8], // W12c：Lv2／Lv3 解除時回復的能量
      perk: { 2: '解除時回復 4 能量', 3: '解除時回復 8 能量' },
      ult: { id: 'SANCT', name: '曙光聖域', steps: 64 }, // W14c：Lv3 奧義（絕對防禦：期間 NOVA 的干擾全部反彈）
      forms: { 1: '微光', 2: '流明環', 3: '曙光' }, // W14a：外觀形態名（Q-P34 暫名；只影響畫面）
      // W14d：圖鑑詳情頁風味文（Q-P51 暫稿，每階 ≤ 40 字；只影響畫面）
      lore: {
        1: '在雜訊裡醒來的一點光，會替你擋下第一道干擾。',
        2: '光繞成了環，每擋一次，就把能量還給你。',
        3: '長出光冠與羽翼的流明，是 NOVA 最怕看見的黎明。',
      },
    },
    {
      id: 'NOCT',
      name: '宵',
      role: 'drain',
      desc: '每 2 小節吸走 NOVA 16 點能量，每場最多 6 次。不造成控制、不觸發免疫，也不影響分數與牌堆。',
      short: '每 2 小節吸 NOVA 16 能量；每場 6 次。',
      drain: 16,
      interval: 32, // 步；32 步＝2 小節
      firstAt: 32, // 開局 2 小節後第一次
      uses: 6,
      pveOnly: true,
      unlockWins: 6, // 暫定：第二隻要有份量，但不拖太久（w12-guidance Q-P18）
      drainBonus: [0, 0, 1, 2], // W12c：Lv2／Lv3 每次多吸的能量
      perk: { 2: '吸取量 +1', 3: '吸取量 +2' },
      ult: { id: 'ECLIPSE', name: '全蝕', steps: 32 }, // W14c：NOVA 能量歸零、期間不能回能量
      forms: { 1: '新月', 2: '弦月', 3: '蝕月' },
      lore: {
        1: '從 NOVA 的影子裡剝下來的一彎月，安靜地偷走它的能量。',
        2: '星屑繞著弦月轉，吸得更深，也更安靜。',
        3: '黑核吞下月光，日冕在邊緣燃燒——NOVA 的能量無處可逃。',
      },
    },
    {
      id: 'REND',
      name: '裂爪',
      role: 'attack',
      target: 'delay',
      desc: '每 3 小節讓 NOVA 下一張出手的牌延遲 0.25 秒，每場最多 4 次。不造成控制、不影響分數與牌堆。',
      short: '每 3 小節延遲 NOVA 下一張牌 0.25 秒；每場 4 次。',
      delay: 0.25, // 秒；實際值＝delay + bonus[Lv]
      interval: 48, // 步；48 步＝3 小節
      firstAt: 48,
      uses: 4,
      pveOnly: true,
      unlockWins: 12,
      bonus: [0, 0, 0.05, 0.10], // W16c（Q-C16）：Lv2／Lv3 追加延遲
      perk: { 2: '延遲 +0.05 秒', 3: '延遲 +0.10 秒' },
      ult: { id: 'SEVER', name: '斷界', steps: 16 }, // W14c：NOVA 期間不能拍牌
      forms: { 1: '幼爪', 2: '裂爪', 3: '斷界' },
      lore: {
        1: '從監控裂縫裡伸出來的小爪子，專門絆住 NOVA 的手。',
        2: '爪痕拉長成一道裂縫，NOVA 的下一拍總慢半拍。',
        3: '斷界之爪劃開時間，讓 NOVA 的落牌停在半空。',
      },
    },
    {
      id: 'SCORCH',
      name: '灼痕',
      role: 'attack',
      target: 'castCost',
      desc: '每 4 小節讓 NOVA 下一次施法額外消耗 12 能量，每場最多 3 次。不造成控制、不影響分數與牌堆。',
      short: '每 4 小節讓 NOVA 下次施法多耗 12 能量；每場 3 次。',
      costBonusBase: 12, // 能量；實際值＝base + bonus[Lv]
      interval: 64, // 步；64 步＝4 小節
      firstAt: 64,
      uses: 3,
      pveOnly: true,
      unlockWins: 16,
      bonus: [0, 0, 2, 4], // W16c（Q-C16）：Lv2／Lv3 追加消耗
      perk: { 2: '額外消耗 +2', 3: '額外消耗 +4' },
      ult: { id: 'BURN', name: '焚天', steps: 32 }, // W14c：NOVA 期間拍中不得分
      forms: { 1: '餘燼', 2: '灼痕', 3: '焚天' },
      lore: {
        1: '貼在 NOVA 裝甲上的一點餘燼，燒不掉它，只讓它多付一點代價。',
        2: '灼痕沿著電路蔓延，每一次施法都要多燒一段能量。',
        3: '焚天之痕把整座城市的燈都燒成它的燃料。',
      },
    },
  ];

  var byId = {};
  BA.PETS.forEach(function (p) { byId[p.id] = p; });
  BA.petById = function (id) { return byId[id] || null; };
  BA.petList = function () { return BA.PETS.slice(); };
  BA.petOwned = function (profile, id) { return !!(profile && profile.pets && profile.pets[id]); };
  // W16c：第 2 格在 PvE 10 勝後解鎖（Q-C6／Q-C11）。
  var PET_SLOT2_WINS = 10;
  BA.PET_SLOT2_WINS = PET_SLOT2_WINS;
  BA.petSlots = function (profile) { return (profile && (profile.wins || 0) >= PET_SLOT2_WINS) ? 2 : 1; };
  // 已裝備清單（0–2 個）。petsEquipped 是權威欄位；舊存檔的 profile.pet 由 normalizePets 遷移。
  BA.petEquippedList = function (profile) {
    if (!profile) return [];
    var raw = (Array.isArray(profile.petsEquipped) && profile.petsEquipped.length) ? profile.petsEquipped : (profile.pet ? [profile.pet] : []);
    var out = [], max = BA.petSlots(profile);
    for (var i = 0; i < raw.length && out.length < max; i++) {
      var id = raw[i];
      if (!BA.petById(id) || !BA.petOwned(profile, id) || out.indexOf(id) >= 0) continue;
      out.push(id);
    }
    return out;
  };
  // 相容：回傳第一格（既有呼叫端與回放仍可用）。
  BA.petEquipped = function (profile) { return BA.petEquippedList(profile)[0] || null; };
  // 裝備／卸下（構築頁與圖鑑共用）：已裝備→卸下；未滿→補到第一格空位；已滿→替換最後一格。
  BA.petEquipToggle = function (profile, id) {
    if (!profile || !BA.petById(id) || !BA.petOwned(profile, id)) return { changed: false, equipped: false, list: BA.petEquippedList(profile) };
    var list = BA.petEquippedList(profile), at = list.indexOf(id);
    if (at >= 0) list.splice(at, 1);
    else {
      var max = BA.petSlots(profile);
      if (list.length >= max) list[max - 1] = id; else list.push(id);
    }
    profile.petsEquipped = list;
    profile.pet = list[0] || null; // 相容鏡像
    return { changed: true, equipped: list.indexOf(id) >= 0, list: list.slice() };
  };

  // W12c：羈絆（每隻寵物獨立）。裝備該寵物並在 PvE 勝利時 +1；Lv2＝3 點、Lv3＝8 點，上限 Lv3。
  var BOND_STEPS = [3, 8]; // 升上 Lv2／Lv3 的門檻
  BA.PET_BOND_STEPS = BOND_STEPS;
  BA.petBond = function (profile, id) {
    var b = profile && profile.petBond && profile.petBond[id];
    return Math.max(0, (b || 0) | 0);
  };
  BA.petBondLevel = function (bond) {
    var b = Math.max(0, (bond || 0) | 0);
    return b >= BOND_STEPS[1] ? 3 : b >= BOND_STEPS[0] ? 2 : 1;
  };
  BA.petLevel = function (profile, id) { return BA.petBondLevel(BA.petBond(profile, id)); };
  // W14a：外觀形態＝目前羈絆等級（不另存欄位）；未擁有一律 1。
  BA.petForm = function (profile, id) { return BA.petOwned(profile, id) ? BA.petLevel(profile, id) : 1; };
  BA.petFormName = function (id, form) {
    var def = byId[id];
    var f = Math.max(1, Math.min(3, (form || 1) | 0));
    return (def && def.forms && def.forms[f]) || '';
  };
  // W14d：圖鑑詳情頁每一階的資料（文字與數值都由上面的定義產生，不手寫數字，避免與平衡漂移）
  //   { lv, name, lore, rules, perk, stats: [{ key, label, value, unit }], unlock: { type, need, text } }
  function bars(steps) { return steps % 16 === 0 ? (steps / 16) + ' 小節' : steps + ' 步'; }
  BA.petStatRows = function (id, lv) {
    var def = byId[id];
    if (!def) return [];
    var L = Math.max(1, Math.min(3, (lv || 1) | 0));
    if (def.role === 'cleanse') {
      return [
        { key: 'uses', label: '每場次數', value: def.uses, unit: '次' },
        { key: 'cooldown', label: '冷卻', value: bars(def.cooldown), unit: '' },
        { key: 'refund', label: '解除時回復能量', value: (def.refund && def.refund[L]) || 0, unit: '' },
      ];
    }
    if (def.role === 'drain') {
      return [
        { key: 'drain', label: '每次吸取能量', value: def.drain + ((def.drainBonus && def.drainBonus[L]) || 0), unit: '' },
        { key: 'interval', label: '間隔', value: bars(def.interval), unit: '' },
        { key: 'uses', label: '每場次數', value: def.uses, unit: '次' },
      ];
    }
    if (def.role === 'attack') {
      var delay = def.target === 'delay';
      var base = delay ? def.delay : def.costBonusBase;
      var amount = Math.round((base + ((def.bonus && def.bonus[L]) || 0)) * 100) / 100;
      return [
        { key: 'amount', label: delay ? '延遲' : '額外消耗', value: amount, unit: delay ? ' 秒' : '' },
        { key: 'interval', label: '間隔', value: bars(def.interval), unit: '' },
        { key: 'uses', label: '每場次數', value: def.uses, unit: '次' },
      ];
    }
    return [];
  };
  BA.petStageInfo = function (id, lv) {
    var def = byId[id];
    if (!def) return null;
    var L = Math.max(1, Math.min(3, (lv || 1) | 0));
    var perk = (def.perk && def.perk[L]) || '';
    var unlock = L === 1
      ? { type: 'wins', need: def.unlockWins || 0, text: def.unlockWins ? '對 NOVA 勝利 ' + def.unlockWins + ' 場' : '初始搭檔' }
      : { type: 'bond', need: BOND_STEPS[L - 2], text: '羈絆 ' + BOND_STEPS[L - 2] };
    return {
      lv: L,
      name: BA.petFormName(id, L),
      lore: (def.lore && def.lore[L]) || '',
      rules: def.desc + (perk ? '（Lv' + L + '：' + perk + '）' : ''),
      perk: perk,
      stats: BA.petStatRows(id, L),
      unlock: unlock,
    };
  };
  // 目前等級的下一道門檻；Lv3 回傳 null（已滿）。
  BA.petBondNeed = function (level) { return level >= 3 ? null : BOND_STEPS[Math.max(0, (level || 1) - 1)]; };
  // 勝利時呼叫：回傳 { id, before, after, levelBefore, levelAfter, leveled }；未定義的寵物回傳 null。
  BA.petBondAdd = function (profile, id) {
    if (!profile || !BA.petById(id)) return null;
    if (!profile.petBond || typeof profile.petBond !== 'object') profile.petBond = {};
    var before = BA.petBond(profile, id), levelBefore = BA.petBondLevel(before);
    var after = before + 1, levelAfter = BA.petBondLevel(after);
    profile.petBond[id] = after;
    return { id: id, before: before, after: after, levelBefore: levelBefore, levelAfter: levelAfter, leveled: levelAfter > levelBefore };
  };
  // 舊存檔／匯入存檔正規化：只補欄位（W13b 起多補 petSeen，Q-P27）。
  // 沒有 pets 的舊存檔視為已擁有流明（不剝奪既有玩家）；新存檔由 freshProfile 明確給 false。
  // 裝備中的寵物必須存在且已擁有，否則卸下。
  BA.normalizePets = function (profile) {
    if (!profile) return profile;
    if (!profile.pets || typeof profile.pets !== 'object') profile.pets = { LUME: true };
    // W16c：舊存檔的 profile.pet（單一字串）遷移成 petsEquipped[0]；之後 petsEquipped 是權威欄位，
    // profile.pet 只保留為第一格的相容鏡像。
    var raw = (Array.isArray(profile.petsEquipped) && profile.petsEquipped.length) ? profile.petsEquipped : (profile.pet ? [profile.pet] : []);
    var list = [];
    for (var i = 0; i < raw.length && list.length < BA.petSlots(profile); i++) {
      var id = raw[i];
      if (!BA.petById(id) || !BA.petOwned(profile, id) || list.indexOf(id) >= 0) continue;
      list.push(id);
    }
    profile.petsEquipped = list;
    profile.pet = list[0] || null;
    // W13b：已看過的升級等級（收藏頁補播用）。缺欄位／缺該寵物＝已看過，舊存檔不會一次跳出一堆「新」。
    // 只留正整數；不列入存檔 checksum（純畫面標記，不是進度）。
    if (!profile.petSeen || typeof profile.petSeen !== 'object' || Array.isArray(profile.petSeen)) profile.petSeen = {};
    Object.keys(profile.petSeen).forEach(function (k) {
      var v = profile.petSeen[k];
      if (!BA.petById(k) || typeof v !== 'number' || !(v >= 1)) delete profile.petSeen[k];
      else profile.petSeen[k] = Math.min(3, v | 0);
    });
    return profile;
  };

  // W13b：升級後還沒在收藏頁看過＝「新」。缺紀錄＝已看過。
  BA.petIsNew = function (profile, id) {
    if (!profile || !BA.petOwned(profile, id)) return false;
    var seen = profile.petSeen && profile.petSeen[id];
    if (typeof seen !== 'number') return false;
    return seen < BA.petLevel(profile, id);
  };
  // 升級當下呼叫：記下升級前的等級（只在沒有更舊的未看紀錄時寫，連升兩級也只補播一次到最新等級）
  BA.petMarkLeveled = function (profile, id, levelBefore) {
    if (!profile || !BA.petById(id)) return;
    if (!profile.petSeen || typeof profile.petSeen !== 'object') profile.petSeen = {};
    var cur = profile.petSeen[id];
    if (typeof cur !== 'number' || cur > levelBefore) profile.petSeen[id] = Math.max(1, levelBefore | 0);
  };
  // 收藏頁看過：記成目前等級（之後不再播、不再標「新」）
  BA.petMarkSeen = function (profile, id) {
    if (!profile || !BA.petById(id)) return false;
    if (!BA.petIsNew(profile, id)) return false;
    profile.petSeen[id] = BA.petLevel(profile, id);
    return true;
  };

  // W12：檢查解鎖條件（流明 2 勝、宵 6 勝），依 BA.PETS 順序一次只發一隻。
  // 符合時直接寫入擁有表並回傳定義，由畫面負責存檔與顯示「獲得搭檔」；不符合回傳 null。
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
    if (id === 'LUME') {
      return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">'
        + '<path d="M16 3.5 28 16 16 28.5 4 16Z" fill="none" stroke="currentColor" stroke-width="2"/>'
        + '<circle cx="16" cy="16" r="4.2" fill="currentColor"/>'
        + '<path d="M16 0.5v4M16 27.5v4M0.5 16h4M27.5 16h4" stroke="currentColor" stroke-width="1.5"/>'
        + '</svg>';
    }
    if (id === 'NOCT') {
      return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">'
        + '<path d="M21.8 4.2A12 12 0 1 0 27.8 22 9.6 9.6 0 0 1 21.8 4.2Z" fill="none" stroke="currentColor" stroke-width="2"/>'
        + '<circle cx="16.4" cy="16" r="3.1" fill="currentColor"/>'
        + '<path d="M16.4 8.6v2.4M16.4 21v2.4M9 16h2.4M23.8 16h2.4" stroke="currentColor" stroke-width="1.5"/>'
        + '</svg>';
    }
    if (id === 'REND') {
      return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">'
        + '<path d="M5 27 12 10l3 6 3-9 3 9 3-6 5 17Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'
        + '<path d="M9 27h14" stroke="currentColor" stroke-width="1.5"/>'
        + '</svg>';
    }
    if (id === 'SCORCH') {
      return '<svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">'
        + '<path d="M16 3c3 5 7 8 7 13a7 7 0 0 1-14 0c0-3 2-5 3-7 1 2 2 3 3 3 0-4 1-7 1-9Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>'
        + '<circle cx="16" cy="20" r="2.4" fill="currentColor"/>'
        + '</svg>';
    }
    return '';
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
