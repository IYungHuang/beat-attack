// 聆聽模式的歌詞：解析 LRC 文字、依播放秒數找出正在唱的那句。純資料，不碰畫面，也不進對局。
// 時間以音檔本身的秒數為準（不用譜面 offset）。同一秒的第二行當翻譯；只有時間沒有文字＝該句唱完（前奏、間奏）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};
  BA.lyrics = BA.lyrics || {}; // { 曲目 id: LRC 文字 }

  var TAG = /^\[(\d+):(\d+(?:[.:]\d+)?)\]/;
  BA.parseLrc = function (text) {
    if (typeof text !== 'string') return [];
    var raw = [];
    text.split(/\r?\n/).forEach(function (line) {
      var rest = line.trim(), times = [], m;
      while ((m = TAG.exec(rest))) { // 同一句可以有多個時間（重複的副歌）
        times.push(Number(m[1]) * 60 + Number(m[2].replace(':', '.')));
        rest = rest.slice(m[0].length);
      }
      rest = rest.trim();
      times.forEach(function (t) { raw.push({ t: t, text: rest }); }); // [ar:歌手] 這類標籤沒有時間，自然略過
    });
    raw.sort(function (a, b) { return a.t - b.t; }); // 穩定排序：同一秒維持原本先後
    var out = [];
    raw.forEach(function (r) {
      var last = out[out.length - 1];
      if (!last || last.t !== r.t) { out.push({ t: r.t, text: r.text }); return; }
      if (r.text) {
        if (!last.text) last.text = r.text;
        else last.tr = last.tr ? last.tr + ' ' + r.text : r.text;
      }
    });
    return out;
  };
  // 播到 t 秒時正在唱第幾句；第一句之前是 -1
  BA.lyricIndex = function (lines, t) {
    var lo = 0, hi = lines.length - 1, ans = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (lines[mid].t <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return ans;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = { parseLrc: BA.parseLrc, lyricIndex: BA.lyricIndex };
})(typeof globalThis !== 'undefined' ? globalThis : this);
