// Beat Attack 譜面（純資料）：goal
BA.charts["goal"] = {
  "id": "goal",
  "bpm": 150,
  "audio": "assets/music/goal.mp3",
  "offset": 0.414,
  "stems": {
    "base": [
      "assets/music/stems/goal/drums.mp3",
      "assets/music/stems/goal/bass.mp3"
    ],
    "layers": [
      "assets/music/stems/goal/other.mp3",
      "assets/music/stems/goal/vocals.mp3"
    ],
    "curves": [
      "backing",
      "vocal"
    ]
  },
  "feel": 2,
  "meta": {
    "title": "キミとゴールイン！",
    "cover": "assets/art/covers/goal.webp",
    "difficulty": 4,
    "theme": {
      "primary": "#f43f5e",
      "secondary": "#fbbf24",
      "motif": "bolt"
    },
    "goal": {
      "score": 5800,
      "harmonies": 1
    },
    "audio": "assets/music/goal.mp3",
    "offset": 0.414,
    "preview": {
      "startBar": 24,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [53,57,60],
      [52,55,60],
      [50,53,57],
      [50,53,58]
    ],
    "roots": [41,36,38,34],
    "scale": [65,67,69,70,72,74,76,77],
    "kit": "fourfloor",
    "motif": [0,2,4,5,4,2,3,1]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 起跑",
      "sub": "青空之下 · 牽起雙手",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [
          [0],
          [0],
          [0],
          [0,14],
          [],
          [4],
          [10],
          [8]
        ],
        "S": [
          [12],
          [12],
          [],
          [4],
          [2],
          [0],
          [2],
          [0]
        ],
        "D": [
          [8],
          [10],
          [10],
          [8],
          [8],
          [8],
          [8],
          [14]
        ]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 疾跑",
      "sub": "穿梭微風 · 心跳加速",
      "bars": 10,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [
          [8],
          [10],
          [8],
          [8],
          [8],
          [6],
          [],
          [0],
          [0],
          [2]
        ],
        "S": [
          [4],
          [4],
          [2],
          [2],
          [0],
          [8],
          [6],
          [8],
          [8],
          [12]
        ],
        "D": [
          [],
          [8],
          [6],
          [6],
          [4],
          [4],
          [8],
          [6],
          [4],
          [8]
        ]
      }
    },
    {
      "key": "PRECHORUS",
      "label": "漸強 · 騰空",
      "sub": "踏響腳步 · 齊心一躍",
      "bars": 6,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [
          [0],
          [0],
          [0],
          [2],
          [2],
          [2]
        ],
        "S": [
          [10],
          [8],
          [8],
          [8],
          [10],
          [8]
        ],
        "D": [
          [6],
          [4],
          [2],
          [0],
          [0,14],
          [12]
        ]
      }
    },
    {
      "key": "CHORUS1",
      "label": "副歌 · 衝刺",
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
        "A": [
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          []
        ],
        "S": [
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          []
        ],
        "D": [
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          []
        ],
        "F": [
          [8],
          [],
          [8],
          [],
          [6],
          [],
          [8],
          [],
          [10],
          [],
          [4],
          [],
          [6],
          [],
          [8],
          []
        ]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌 · 並肩",
      "sub": "步伐相合 · 穿透天空",
      "bars": 8,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [
          [0],
          [6],
          [8],
          [6],
          [],
          [0],
          [0],
          [0]
        ],
        "S": [
          [4],
          [8],
          [12],
          [],
          [2],
          [8],
          [8],
          [8]
        ],
        "D": [
          [12],
          [],
          [0],
          [0],
          [4],
          [12],
          [],
          [2]
        ]
      }
    },
    {
      "key": "PRECHORUS2",
      "label": "漸強 · 不停",
      "sub": "衝向白線 · 手牽著手",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [
          [0],
          [2],
          [0],
          [0],
          [0],
          [2],
          [2],
          [2]
        ],
        "S": [
          [8],
          [8],
          [8],
          [8],
          [6],
          [8],
          [10],
          [12]
        ],
        "D": [
          [4],
          [6],
          [6],
          [6],
          [8],
          [10],
          [8],
          [8]
        ]
      }
    },
    {
      "key": "CHORUS2",
      "label": "副歌 · 跳向明天",
      "sub": "滿溢心情 · 全新明日",
      "bars": 16,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          []
        ],
        "S": [
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [14],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          []
        ],
        "D": [
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          []
        ],
        "F": [
          [8],
          [],
          [8],
          [],
          [4],
          [],
          [8],
          [],
          [10],
          [],
          [6],
          [],
          [6],
          [],
          [8],
          []
        ]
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
        "A": [
          [8],
          [8],
          [8],
          [8],
          [],
          [0],
          [0],
          [0]
        ],
        "S": [
          [4],
          [6],
          [4],
          [2],
          [2],
          [8],
          [8],
          [8]
        ],
        "D": [
          [2],
          [0],
          [0],
          [0,14],
          [12],
          [14],
          [12],
          [12]
        ]
      }
    },
    {
      "key": "CHORUS3",
      "label": "終章 · 衝線勝利",
      "sub": "世界轉動 · 絕不放手",
      "bars": 14,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          []
        ],
        "S": [
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          [],
          [12],
          []
        ],
        "D": [
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          [],
          [0,15],
          []
        ],
        "F": [
          [8],
          [],
          [8],
          [],
          [8],
          [],
          [6],
          [],
          [4],
          [],
          [8],
          [],
          [4],
          []
        ]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 餘韻",
      "sub": "奔馳過的操場 · 兩人的季節",
      "bars": 8,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [
          [2],
          [0],
          [4],
          [2],
          [2],
          [4],
          [10],
          [8]
        ],
        "S": [
          [6],
          [8],
          [10],
          [8],
          [],
          [0],
          [8],
          []
        ],
        "D": [
          [0],
          [2],
          [2],
          [0],
          [12],
          [12],
          [],
          [0]
        ]
      }
    }
  ]
};
