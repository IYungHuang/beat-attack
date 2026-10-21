// Beat Attack 譜面（純資料）：equator
BA.charts["equator"] = {
  "id": "equator",
  "bpm": 125,
  "audio": "assets/music/equator.mp3",
  "offset": 0.205,
  "meta": {
    "title": "赤道脈動",
    "difficulty": 3,
    "theme": {
      "primary": "#10b981",
      "secondary": "#6366f1",
      "motif": "pulse"
    },
    "goal": {
      "score": 9000,
      "harmonies": 4
    },
    "audio": "assets/music/equator.mp3",
    "offset": 0.205,
    "preview": {
      "startBar": 28,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [55, 58, 62],
      [50, 53, 57],
      [51, 55, 58],
      [53, 57, 60]
    ],
    "roots": [43, 38, 39, 41],
    "scale": [67, 69, 70, 72, 74, 75, 77, 79],
    "kit": "fourfloor",
    "motif": [0, 2, 3, 2, 4, 3, 2, 1]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 暖機",
      "sub": "赤道環流 · 脈衝啟動",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 巡航",
      "sub": "穩定回線 · 頻率校準",
      "bars": 12,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4]],
        "D": [[12]]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強 · 升溫",
      "sub": "能量累積 · 跨越極限",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[0, 4, 8, 12]],
        "S": [[2, 6, 10, 14]],
        "D": [[0, 8]]
      }
    },
    {
      "key": "DROP1",
      "label": "副歌 · 流體共振",
      "sub": "熱力全開 · 雙軌同步",
      "bars": 14,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[2, 10]],
        "F": [[6, 14]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 平流層",
      "sub": "平息冷卻 · 信號歸零",
      "bars": 7,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [[0]],
        "S": [[8]],
        "D": [[]]
      }
    }
  ]
};
