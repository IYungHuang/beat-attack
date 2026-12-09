// UMBRA PULSE — 本機玩家名冊與存檔位（設計 docs/superpowers/specs/2026-12-09-players-and-save-slots-design.md）。
// 純函式：不碰 DOM；store 是有 getItem／setItem／removeItem 的物件（瀏覽器傳 localStorage）。Node 測試：tests/players.test.mjs。
// 在 <head> 主題腳本之前載入（主題要先知道目前是哪一格存檔）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  var LEGACY_KEY = 'beat-attack-proto-v03', ROSTER_KEY = 'ba.players', SLOTS = 3, MAX_PLAYERS = 8;

  function keyFor(playerId, slot) {
    return playerId === 'p1' && slot === 1 ? LEGACY_KEY : LEGACY_KEY + ':' + playerId + ':' + slot;
  }
  function freshRoster() { return { v: 1, players: [{ id: 'p1', name: '玩家 1', createdAt: 0 }], last: { player: 'p1', slot: 1 } }; }
  function parse(raw) { try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; } }
  function validSlot(n) { return n === 1 || n === 2 || n === 3; }

  // 讀名冊；沒有、壞掉或 last 指向不存在的玩家／格，就修好（不寫回）
  function loadRoster(store) {
    var r = parse(store.getItem(ROSTER_KEY));
    if (!r || typeof r !== 'object' || !Array.isArray(r.players)) return freshRoster();
    var players = r.players.filter(function (p) { return p && typeof p.id === 'string' && typeof p.name === 'string'; });
    if (!players.length) return freshRoster();
    var out = { v: 1, players: players, last: r.last };
    if (r.cardHintsMigrated) out.cardHintsMigrated = true;
    var ok = out.last && validSlot(out.last.slot) && players.some(function (p) { return p.id === out.last.player; });
    if (!ok) out.last = { player: players[0].id, slot: 1 };
    return out;
  }
  // 名冊原文壞掉（不是 JSON、不是名冊、沒有一位有效玩家）：在被修好的版本蓋掉之前，留一份到 ROSTER_KEY + '.broken'（已有就不覆蓋）
  function backupIfBroken(store) {
    try {
      var raw = store.getItem(ROSTER_KEY);
      if (!raw || store.getItem(ROSTER_KEY + '.broken')) return false;
      var r = parse(raw);
      var good = r && typeof r === 'object' && Array.isArray(r.players) && r.players.some(function (p) { return p && typeof p.id === 'string' && typeof p.name === 'string'; });
      if (good) return false;
      store.setItem(ROSTER_KEY + '.broken', raw);
      return true;
    } catch (e) { return false; }
  }
  function saveRoster(store, roster) { try { store.setItem(ROSTER_KEY, JSON.stringify(roster)); } catch (e) { /* 無痕或封鎖時略過 */ } }
  function currentKey(store) { var r = loadRoster(store); return keyFor(r.last.player, r.last.slot); }

  // 4 位數密碼的雜湊（FNV-1a 加鹽）：只防誤開，不是安全保護
  function hashPin(pin) {
    var s = 'ba-pin:' + String(pin), h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return 'f1' + h.toString(16);
  }
  function checkPin(player, pin) { return !player || !player.pinHash || player.pinHash === hashPin(pin); }

  // store（選填）：跳過名冊裡沒有、但已經有存檔的編號（名冊壞掉被修好後留下的），新人員不會接手別人的進度
  function addPlayer(roster, name, pin, store) {
    var n = String(name == null ? '' : name).trim();
    if (!n) throw new Error('empty name');
    if (roster.players.length >= MAX_PLAYERS) throw new Error('too many players');
    var max = 0;
    roster.players.forEach(function (p) { var m = /^p(\d+)$/.exec(p.id); if (m) max = Math.max(max, +m[1]); });
    var next = max + 1;
    while (store && next < 1000 && [1, 2, 3].some(function (s) { try { return store.getItem(keyFor('p' + next, s)) != null; } catch (e) { return false; } })) next++;
    var id = 'p' + next, p = { id: id, name: n, createdAt: Date.now() };
    if (pin) p.pinHash = hashPin(pin);
    var out = JSON.parse(JSON.stringify(roster));
    out.players.push(p);
    return { roster: out, id: id };
  }
  function removeSlot(store, playerId, slot) { try { store.removeItem(keyFor(playerId, slot)); } catch (e) { /* 略過 */ } }
  // 刪玩家（連同三格）；刪光就回到只有 p1 的新名冊；last 指向被刪者改到第一位玩家第 1 格
  function removePlayer(store, roster, id) {
    for (var s = 1; s <= SLOTS; s++) removeSlot(store, id, s);
    var out = JSON.parse(JSON.stringify(roster));
    out.players = out.players.filter(function (p) { return p.id !== id; });
    if (!out.players.length) { var f = freshRoster(); if (out.cardHintsMigrated) f.cardHintsMigrated = true; return f; }
    if (!out.last || out.last.player === id) out.last = { player: out.players[0].id, slot: 1 };
    return out;
  }
  function slotSummary(store, playerId, slot) {
    var d = parse(store.getItem(keyFor(playerId, slot)));
    if (!d || typeof d !== 'object') return null;
    return { day: d.story && typeof d.story.day === 'number' ? d.story.day : null, coins: d.coins || 0, savedAt: typeof d.savedAt === 'number' ? d.savedAt : null };
  }
  function filledSlots(store, playerId) {
    var n = 0;
    for (var s = 1; s <= SLOTS; s++) if (slotSummary(store, playerId, s)) n++;
    return n;
  }
  // 開場後要不要跳「誰在值班」：2 位以上玩家，或目前玩家 2 格以上有存檔
  function shouldPick(store, roster) { return roster.players.length >= 2 || filledSlots(store, roster.last.player) >= 2; }

  // 卡牌提示「看過」紀錄原本跟著裝置（ba.cardHints）；第一次把它併進 p1 第 1 格的存檔，只做一次
  function migrateCardHints(store, roster) {
    if (roster.cardHintsMigrated) return;
    var hints = parse(store.getItem('ba.cardHints')), raw = store.getItem(LEGACY_KEY), save = parse(raw);
    if (hints && typeof hints === 'object' && save && typeof save === 'object') {
      save.cardHints = Object.assign({}, hints, save.cardHints || {});
      try { store.setItem(LEGACY_KEY, JSON.stringify(save)); } catch (e) { /* 略過 */ }
    }
    roster.cardHintsMigrated = true;
    saveRoster(store, roster);
  }

  BA.players = {
    LEGACY_KEY: LEGACY_KEY, ROSTER_KEY: ROSTER_KEY, SLOTS: SLOTS, MAX_PLAYERS: MAX_PLAYERS,
    keyFor: keyFor, loadRoster: loadRoster, backupIfBroken: backupIfBroken, saveRoster: saveRoster, currentKey: currentKey,
    addPlayer: addPlayer, removePlayer: removePlayer, removeSlot: removeSlot, slotSummary: slotSummary, filledSlots: filledSlots,
    shouldPick: shouldPick, hashPin: hashPin, checkPin: checkPin, migrateCardHints: migrateCardHints,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
