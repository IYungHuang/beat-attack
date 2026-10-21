// Beat Attack 譜面（純資料）：goal
BA.charts["goal"] = {
  "id": "goal",
  "bpm": 150,
  "audio": "assets/music/goal.mp3",
  "offset": 0.040,
  "meta": {
    "title": "キミとゴールイン！",
    "difficulty": 4,
    "theme": {
      "primary": "#f43f5e",
      "secondary": "#fbbf24",
      "motif": "bolt"
    },
    "goal": {
      "score": 14000,
      "harmonies": 5
    },
    "audio": "assets/music/goal.mp3",
    "offset": 0.040,
    "preview": {
      "startBar": 24,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [53, 57, 60],
      [52, 55, 60],
      [50, 53, 57],
      [50, 53, 58]
    ],
    "roots": [41, 36, 38, 34],
    "scale": [65, 67, 69, 70, 72, 74, 76, 77],
    "kit": "fourfloor",
    "motif": [0, 2, 4, 5, 4, 2, 3, 1]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 起跑",
      "sub": "青空之下 · 牽起雙手",
      "bars": 4,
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
      "label": "主歌 · 疾跑",
      "sub": "穿梭微風 · 心跳加速",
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
      "key": "PRECHORUS",
      "label": "漸強 · 騰空",
      "sub": "踏響腳步 · 齊心一躍",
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
      "key": "CHORUS",
      "label": "副歌 · 終點衝刺",
      "sub": "奔向光芒 · 雙人同心",
      "bars": 16,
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
      "key": "BRIDGE",
      "label": "間奏 · 鼓動",
      "sub": "世界中心 · 雀躍悸動",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "none",
      "pad": true,
      "deal": {
        "A": [[0]],
        "S": [[8]],
        "D": [[]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 衝線勝利",
      "sub": "穿過終點 · 歡笑季節",
      "bars": 8,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [[0, 8]],
        "S": [[]],
        "D": [[4]]
      }
    }
  ]
};
