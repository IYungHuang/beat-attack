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
        "easy": 69.2,
        "normal": 31.6
      },
      "night": {
        "easy": 60.9,
        "normal": 24.3
      },
      "overclock": {
        "easy": 55.5,
        "normal": 16.9
      },
      "redline": {
        "easy": 78.3,
        "normal": 30.7
      },
      "echo": {
        "easy": 93.3,
        "normal": 66.3
      },
      "goal": {
        "easy": 82,
        "normal": 62.1
      },
      "tempest": {
        "easy": 84.2,
        "normal": 53.7
      },
      "shells": {
        "easy": 94,
        "normal": 76.3
      },
      "equator": {
        "easy": 79.7,
        "normal": 48.2
      },
      "abyssal": {
        "easy": 84,
        "normal": 55.1
      },
      "energetic": {
        "easy": 90,
        "normal": 56.7
      },
      "revenger": {
        "easy": 98.6,
        "normal": 83.5
      },
      "yaiba": {
        "easy": 82.7,
        "normal": 35.5
      },
      "haneul": {
        "easy": 91.3,
        "normal": 45.4
      },
      "kiminokoe": {
        "easy": 86.2,
        "normal": 35.8
      },
      "neural": {
        "easy": 83.7,
        "normal": 52.2
      }
    },
    "newbie": [
      "revenger",
      "shells",
      "echo"
    ]
  };
  // </generated>

  if (typeof module !== 'undefined' && module.exports) module.exports = BA;
})(typeof globalThis !== 'undefined' ? globalThis : this);
