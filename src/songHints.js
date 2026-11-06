// W15（Q-T5）：新手推薦曲。依參考玩家（tools/sim-suite.mjs --ref）的實測勝率，不依星級。
// 資料區塊（<generated> 之間）由 node tools/song-hints.mjs 產生，不要手改；改譜面／NOVA／參考玩家後重跑並提交。
// 勝率是模擬估計【推測】，未經新手真人回放驗證（W15 Q-T2）。
(function (root) {
  'use strict';
  var BA = root.BA = root.BA || {};

  BA.SONG_NEWBIE_N = 3;   // 推薦幾首
  BA.SONG_NEWBIE_WINS = 3; // profile.wins 小於這個數字時顯示「新手推薦」（與 Q-T6 提示 normal 的 3 勝一致）

  // ref：{ id: { easy, normal } }（%）；order：曲單順序（同分時用）。取 easy、normal 平均最高的 n 首。
  BA.pickNewbieSongs = function (ref, order, n) {
    n = n || BA.SONG_NEWBIE_N;
    var ids = (order || Object.keys(ref)).filter(function (id) { return ref[id]; });
    var score = function (id) { return (ref[id].easy + ref[id].normal) / 2; };
    return ids.map(function (id, i) { return { id: id, s: score(id), i: i }; })
      .sort(function (a, b) { return b.s - a.s || a.i - b.i; })
      .slice(0, n).map(function (x) { return x.id; });
  };

  // <generated>
  BA.songHints = {
    "generated": "tools/song-hints.mjs",
    "runs": 2000,
    "seed": 20261018,
    "player": "ref",
    "n": 3,
    "ref": {
      "full": {
        "easy": 92.3,
        "normal": 65.5
      },
      "night": {
        "easy": 92,
        "normal": 69
      },
      "overclock": {
        "easy": 79.5,
        "normal": 49.5
      },
      "redline": {
        "easy": 82.8,
        "normal": 44.3
      },
      "echo": {
        "easy": 91,
        "normal": 51.8
      },
      "goal": {
        "easy": 89.4,
        "normal": 47.5
      },
      "tempest": {
        "easy": 76.4,
        "normal": 38.8
      },
      "shells": {
        "easy": 84.3,
        "normal": 47.4
      },
      "equator": {
        "easy": 85,
        "normal": 55.9
      },
      "abyssal": {
        "easy": 93,
        "normal": 67.9
      },
      "neural": {
        "easy": 83,
        "normal": 56
      },
      "kiminokoe": {
        "easy": 86.2,
        "normal": 35.8
      },
      "haneul": {
        "easy": 91.3,
        "normal": 45.4
      },
      "yaiba": {
        "easy": 82.7,
        "normal": 35.5
      },
      "revenger": {
        "easy": 98.6,
        "normal": 83.5
      },
      "energetic": {
        "easy": 90,
        "normal": 56.7
      }
    },
    "newbie": [
      "revenger",
      "night",
      "abyssal"
    ]
  };
  // </generated>

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
