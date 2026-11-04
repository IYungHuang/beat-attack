// Beat Attack 譜面（純資料）：equator
BA.charts["equator"] = {
  "id": "equator",
  "bpm": 125,
  "audio": "assets/music/equator.mp3",
  "offset": 0.166,
  "meta": {
    "title": "赤道脈動",
    "cover": "assets/art/covers/equator.webp",
    "difficulty": 3,
    "theme": {
      "primary": "#10b981",
      "secondary": "#6366f1",
      "motif": "pulse"
    },
    "goal": {
      "score": 2700,
      "harmonies": 1
    },
    "audio": "assets/music/equator.mp3",
    "offset": 0.166,
    "preview": {
      "startBar": 9,
      "bars": 8
    }
  },
  "music": {
    "chords": [[55, 58, 62], [50, 53, 57], [51, 55, 58], [53, 57, 60]],
    "roots": [43, 38, 39, 41],
    "scale": [67, 69, 70, 72, 74, 75, 77, 79],
    "kit": "fourfloor",
    "motif": [0, 2, 3, 2, 4, 3, 2, 1]
  },
  "sections": [{
      "key": "INTRO",
      "label": "前奏 · 暖機",
      "sub": "赤道環流 · 脈衝啟動",
      "bars": 7,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[0], [0], [4], [0, 12], [10], [], [0]],
        "S": [[8], [4], [0], [], [0, 14], [10], [8]],
        "D": [[], [12], [], [], [], [4], []]
      }
    }, {
      "key": "BUILD1",
      "label": "漸強 · 升溫",
      "sub": "能量累積 · 跨越極限",
      "bars": 2,
      "layout": "CONVERGE",
      "law": null,
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[0], [0]],
        "S": [[8], [12]],
        "D": [[12], [14]]
      }
    }, {
      "key": "DROP1",
      "label": "副歌 · 流體共振",
      "sub": "熱力全開 · 雙軌同步",
      "bars": 8,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[8], [6], [2], [], [6], [4], [0, 14], []],
        "S": [[6], [], [6], [6], [4], [], [8], [4]],
        "D": [[0, 12], [], [0, 12], [], [0, 12], [], [12], []],
        "F": [[4], [], [8], [], [2, 14], [], [6], []]
      }
    }, {
      "key": "DROP2",
      "label": "副歌 · 潮汐回湧",
      "sub": "洋流再起 · 脈衝加倍",
      "bars": 7,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[4], [6], [6], [4], [4], [4], [4]],
        "S": [[6], [], [8], [], [6], [], [6]],
        "D": [[0, 12], [], [0, 12], [], [0, 12], [], [0, 12]],
        "F": [[2, 14], [], [4], [], [8], [], [8]]
      }
    }, {
      "key": "VERSE2",
      "label": "間奏 · 巡航",
      "sub": "穩定回線 · 頻率校準",
      "bars": 9,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0], [0], [2], [0], [0], [0], [0], [0], [0]],
        "S": [[12], [8], [8], [12], [8], [8], [12], [8], [4]],
        "D": [[], [6], [12], [8], [12], [12], [8], [12], [8]]
      }
    }, {
      "key": "VERSE3",
      "label": "第二主歌 · 升溫",
      "sub": "暗流湧動 · 能量回升",
      "bars": 10,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[0], [0], [2], [0, 12], [8], [4], [0, 12], [8], [], [0]],
        "S": [[8], [8], [8], [8], [12], [8], [8], [4], [0], [12]],
        "D": [[12], [], [0, 14], [], [0], [0, 14], [], [0, 14], [12], [8]]
      }
    }, {
      "key": "FINAL",
      "label": "終章 · 赤道風暴",
      "sub": "全頻共振 · 脈衝極限",
      "bars": 4,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[4], [4], [0, 12], []],
        "S": [[0, 12], [], [6], []],
        "D": [[8], [], [8], [4]],
        "F": [[6], [], [4], []]
      }
    }, {
      "key": "OUTRO",
      "label": "尾奏 · 平流層",
      "sub": "平息冷卻 · 信號歸零",
      "bars": 2,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [[8], []],
        "S": [[4], [3]],
        "D": [[0], [4]]
      }
    }]
};
