// Beat Attack 譜面（純資料）：redline
BA.charts["redline"] = {
  "id": "redline",
  "bpm": 170,
  "audio": "assets/music/redline.mp3",
  "offset": 0.268,
  "meta": {
    "title": "紅線脈衝",
    "difficulty": 5,
    "theme": {
      "primary": "#ff1744",
      "secondary": "#ffe600",
      "motif": "bolt"
    },
    "goal": {
      "score": 18000,
      "harmonies": 5
    },
    "audio": "assets/music/redline.mp3",
    "offset": 0.268,
    "preview": {
      "startBar": 32,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [
        57,
        62,
        65
      ],
      [
        58,
        62,
        65
      ],
      [
        53,
        57,
        60
      ],
      [
        55,
        60,
        64
      ]
    ],
    "roots": [
      38,
      34,
      41,
      36
    ],
    "scale": [
      62,
      64,
      65,
      67,
      69,
      70,
      72,
      74
    ],
    "kit": "fourfloor",
    "motif": [
      0,
      2,
      4,
      3,
      5,
      4,
      3,
      1
    ]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 警示",
      "sub": "單軌起跑 · 鎖定速度",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [
          [
            0,
            8
          ],
          [
            4,
            12
          ]
        ],
        "S": [
          [],
          [
            8
          ]
        ],
        "D": [
          []
        ]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 疾馳",
      "sub": "四分正拍 · 反射心跳",
      "bars": 16,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [
          [
            0,
            8
          ],
          [
            0,
            8,
            12
          ]
        ],
        "S": [
          [
            4,
            12
          ],
          [
            4
          ]
        ],
        "D": [
          [
            8
          ],
          [
            0,
            8
          ]
        ]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強 · 突破音障",
      "sub": "八分切分 · 蓄力升溫",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [
          [
            0,
            4,
            8,
            12
          ],
          [
            0,
            6,
            12
          ]
        ],
        "S": [
          [
            2,
            6,
            10,
            14
          ],
          [
            4,
            8,
            14
          ]
        ],
        "D": [
          [
            0,
            8
          ],
          [
            2,
            10
          ]
        ]
      }
    },
    {
      "key": "DROP1",
      "label": "副歌 · 紅線脈衝",
      "sub": "雙生連鎖 · 跨軌消除",
      "bars": 16,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "deal": {
        "A": [
          [
            0,
            8
          ],
          [
            0,
            6,
            12
          ]
        ],
        "S": [
          [
            4,
            12
          ],
          [
            2,
            8,
            14
          ]
        ],
        "D": [
          [
            0,
            8
          ],
          [
            4,
            10
          ]
        ],
        "F": [
          [
            4,
            12
          ],
          [
            0,
            8
          ]
        ]
      }
    },
    {
      "key": "BREAK",
      "label": "間奏 · 戰術重整",
      "sub": "冷卻調節 · 凝神屏氣",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "none",
      "pad": true,
      "deal": {
        "A": [
          [
            0
          ],
          []
        ],
        "S": [
          [],
          [
            8
          ]
        ],
        "D": [
          []
        ]
      }
    },
    {
      "key": "CLIMAX",
      "label": "終局 · 極限超載",
      "sub": "全開狂飆 · 冠軍時刻",
      "bars": 16,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "hex": true,
      "specials": true,
      "deal": {
        "A": [
          [
            0,
            6,
            10
          ],
          [
            0,
            4,
            8,
            12
          ]
        ],
        "S": [
          [
            2,
            8,
            14
          ],
          [
            2,
            6,
            10,
            14
          ]
        ],
        "D": [
          [
            4,
            12
          ],
          [
            0,
            8
          ]
        ],
        "F": [
          [
            0,
            8
          ],
          [
            4,
            12
          ]
        ]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 抵達終點",
      "sub": "衝線減速 · 燈火漸逝",
      "bars": 10,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [
          [
            0
          ],
          [
            8
          ]
        ],
        "S": [
          [],
          [
            4
          ]
        ],
        "D": [
          []
        ]
      }
    }
  ]
};
