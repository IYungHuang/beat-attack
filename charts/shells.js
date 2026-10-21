// Beat Attack 譜面（純資料）：shells
BA.charts["shells"] = {
  "id": "shells",
  "bpm": 90,
  "audio": "assets/music/shells.mp3",
  "offset": 0.367,
  "meta": {
    "title": "貝殻ポケット",
    "difficulty": 2,
    "theme": {
      "primary": "#0ea5e9",
      "secondary": "#f59e0b",
      "motif": "pulse"
    },
    "goal": {
      "score": 6000,
      "harmonies": 3
    },
    "audio": "assets/music/shells.mp3",
    "offset": 0.367,
    "preview": {
      "startBar": 18,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [48, 52, 55],
      [45, 48, 52],
      [41, 45, 48],
      [43, 47, 50]
    ],
    "roots": [36, 33, 41, 43],
    "scale": [60, 62, 64, 65, 67, 69, 71, 72],
    "kit": "syncopated",
    "motif": [0, 2, 4, 3, 2, 1, 0, 1]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 潮聲",
      "sub": "蔚藍海岸 · 微風旋律",
      "bars": 4,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 拾貝",
      "sub": "海浪輕拍 · 藏入掌心",
      "bars": 8,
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
      "label": "漸強 · 悸動",
      "sub": "並肩足跡 · 炙熱夏風",
      "bars": 6,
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
      "label": "副歌 · 奇蹟之夏",
      "sub": "夏色奇蹟 · 悄悄許願",
      "bars": 8,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[2, 10]]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏 · 浪花",
      "sub": "胸口雀躍 · 熱切心意",
      "bars": 4,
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
      "label": "尾奏 · 盛夏終曲",
      "sub": "潮風笑語 · 漫步沙灘",
      "bars": 4,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [[0]],
        "S": [[]],
        "D": [[8]]
      }
    }
  ]
};
