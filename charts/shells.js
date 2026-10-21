// Beat Attack 譜面（純資料）：shells
BA.charts["shells"] = {
  "id": "shells",
  "bpm": 90,
  "audio": "assets/music/shells.mp3",
  "offset": 0.027,
  "meta": {
    "title": "貝殻ポケット",
    "difficulty": 2,
    "theme": {
      "primary": "#0ea5e9",
      "secondary": "#f59e0b",
      "motif": "pulse"
    },
    "goal": {
      "score": 2440,
      "harmonies": 1
    },
    "audio": "assets/music/shells.mp3",
    "offset": 0.027,
    "preview": {
      "startBar": 5,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [
        48,
        52,
        55
      ],
      [
        45,
        48,
        52
      ],
      [
        41,
        45,
        48
      ],
      [
        43,
        47,
        50
      ]
    ],
    "roots": [
      36,
      33,
      41,
      43
    ],
    "scale": [
      60,
      62,
      64,
      65,
      67,
      69,
      71,
      72
    ],
    "kit": "syncopated",
    "motif": [
      0,
      2,
      4,
      3,
      2,
      1,
      0,
      1
    ]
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
      "key": "PRECHORUS",
      "label": "漸強 · 悸動",
      "sub": "屏息一瞬 · 浪尖等待",
      "bars": 1,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[0]],
        "S": [[4]],
        "D": [[]]
      }
    },
    {
      "key": "CHORUS1",
      "label": "副歌 · 奇蹟之夏",
      "sub": "夏色奇蹟 · 悄悄許願",
      "bars": 8,
      "layout": "FOUR",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[2, 10]]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌 · 拾貝",
      "sub": "海浪輕拍 · 藏入掌心",
      "bars": 4,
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
      "key": "BRIDGE",
      "label": "間奏 · 浪花",
      "sub": "胸口雀躍 · 熱切心意",
      "bars": 8,
      "layout": "DRIFT",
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
      "key": "FINAL",
      "label": "終章 · 盛夏",
      "sub": "潮風笑語 · 漫步沙灘",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[2, 10]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 盛夏終曲",
      "sub": "餘韻 · 漸遠的浪聲",
      "bars": 1,
      "layout": "STAGGER",
      "law": null,
      "tracks": "AS",
      "drums": "outro",
      "deal": {
        "A": [[0]],
        "S": [[8]]
      }
    }
  ]
};
