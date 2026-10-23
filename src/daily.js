// Beat Attack W10c3 — 每日挑戰：日期（台灣時間）決定種子、曲目與標準化卡組；同一天所有人同一題。
// UMD：瀏覽器掛到 globalThis.BA；Node 以 module.exports 匯出。需要 config.js、deal.js（mix／strCode／eventRng）。
// 規則（w10c-guidance §4，Q-M4）：NOVA 普通；卡組每天輪替（從可主動使用的卡挑三張，干擾卡最多兩張）；
// 不套用卡牌等級、進化、PvE 成長（D5）；不限次數、保留當天最佳；不發獎勵。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  // 台灣時間（UTC+8）的日期字串 YYYY-MM-DD
  BA.dailyDate = function (nowMs) {
    var d = new Date((nowMs == null ? Date.now() : nowMs) + 8 * 3600 * 1000);
    return d.toISOString().slice(0, 10);
  };

  // date：YYYY-MM-DD；charts：可選曲目 id（依固定順序）；回傳 { date, seed, chart, loadout, nova }
  BA.dailyChallenge = function (date, charts) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('dailyChallenge: 日期格式 YYYY-MM-DD');
    if (!charts || !charts.length) throw new Error('dailyChallenge: 沒有曲目');
    var seed = BA.mix(BA.strCode('daily:' + date)) >>> 0;
    var day = Math.floor(Date.parse(date + 'T00:00:00Z') / 86400000);
    var chart = charts[((day % charts.length) + charts.length) % charts.length];
    var abil = BA.CONFIG.abil, ids = Object.keys(abil);
    var rnd = BA.eventRng(seed, 'daily-loadout', 0, 0);
    var pool = ids.slice(), out = [], hex = 0;
    while (out.length < 3 && pool.length) {
      var id = pool.splice(Math.floor(rnd() * pool.length), 1)[0];
      if (abil[id].hex) { if (hex >= 2) continue; hex++; }
      out.push(id);
    }
    return { date: date, seed: seed, chart: chart, loadout: out, nova: 'normal' };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
