// Beat Attack 譜面（純資料）：shells
BA.charts["shells"] = {
  "id": "shells",
  "bpm": 180,
  "audio": "assets/music/shells.mp3",
  "offset": 0.027,
  "stems": {
    "base": ["assets/music/stems/shells/drums.mp3", "assets/music/stems/shells/bass.mp3"],
    "layers": ["assets/music/stems/shells/other.mp3", "assets/music/stems/shells/vocals.mp3"],
    "curves": ["backing", "vocal"]
  },
  "meta": {
    "title": "貝殻ポケット",
    "cover": "assets/art/covers/shells.webp",
    "difficulty": 2,
    "theme": {
      "primary": "#0ea5e9",
      "secondary": "#f59e0b",
      "motif": "pulse"
    },
    "goal": {
      "score": 3800,
      "harmonies": 1
    },
    "audio": "assets/music/shells.mp3",
    "offset": 0.027,
    "preview": {
      "startBar": 10,
      "bars": 16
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
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[], [0], [0], [0], [10], [12], [12], [12]],
        "S": [[], [6], [6], [6], [6], [6], [], [0]]
      }
    },
    {
      "key": "PRECHORUS",
      "label": "漸強 · 悸動",
      "sub": "屏息一瞬 · 浪尖等待",
      "bars": 2,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[], [0]],
        "S": [[0], [12]],
        "D": [[10], [14]]
      }
    },
    {
      "key": "CHORUS1",
      "label": "副歌 · 奇蹟之夏",
      "sub": "夏色奇蹟 · 悄悄許願",
      "bars": 16,
      "layout": "FOUR",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], []],
        "S": [[12], [], [12], [], [12], [], [12], [], [12], [], [12], [], [12], [], [12], []],
        "D": [[14], [], [14], [], [14], [], [14], [], [14], [], [14], [], [14], [], [14], []]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌 · 拾貝",
      "sub": "海浪輕拍 · 藏入掌心",
      "bars": 8,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0], [8], [8], [], [], [4], [12], [14]],
        "S": [[8], [14], [], [4], [8], [8], [8], []],
        "D": [[], [], [4], [8], [12], [], [], [10]]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏 · 浪花",
      "sub": "胸口雀躍 · 熱切心意",
      "bars": 16,
      "layout": "DRIFT",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[], [0], [0], [0], [0], [0], [0], [0], [0], [8], [10], [], [12], [], [0], []],
        "S": [[0], [8], [], [8], [8], [8], [8], [], [14], [], [0], [0], [0], [2], [4], [12]],
        "D": [[12], [], [12], [], [], [], [], [4], [], [4], [], [6], [], [], [8], [10]]
      }
    },
    {
      "key": "FINAL",
      "label": "終章 · 盛夏",
      "sub": "潮風笑語 · 漫步沙灘",
      "bars": 16,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], []],
        "S": [[12], [], [14], [], [14], [], [14], [], [14], [], [12], [], [14], [], [14], []],
        "D": [[14], [], [12], [], [12], [], [12], [], [12], [], [14], [], [12], [], [12], []]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 盛夏終曲",
      "sub": "餘韻 · 漸遠的浪聲",
      "bars": 2,
      "layout": "STAGGER",
      "law": null,
      "tracks": "AS",
      "drums": "outro",
      "deal": {
        "A": [[2], [2]],
        "S": [[0], [0]]
      }
    }
  ]
};
