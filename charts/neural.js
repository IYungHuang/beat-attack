// Beat Attack 譜面（純資料）：neural
BA.charts["neural"] = {
  "id": "neural",
  "bpm": 144,
  "audio": "assets/music/neural.mp3",
  "offset": -0.046,
  "feel": 2,
  "meta": {
    "title": "神經虛空",
    "cover": "assets/art/covers/neural.webp",
    "difficulty": 4,
    "theme": {
      "primary": "#10b981",
      "secondary": "#a855f7",
      "motif": "bolt"
    },
    "goal": {
      "score": 3240,
      "harmonies": 1
    },
    "audio": "assets/music/neural.mp3",
    "offset": -0.046,
    "preview": {
      "startBar": 24,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [
        50,
        53,
        57
      ],
      [
        46,
        50,
        53
      ],
      [
        48,
        52,
        55
      ],
      [
        45,
        48,
        52
      ]
    ],
    "roots": [
      38,
      34,
      36,
      33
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
    "kit": "syncopated",
    "motif": [
      0,
      4,
      2,
      5,
      3,
      6,
      4,
      7
    ]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 訊號連線",
      "sub": "神經突觸 · 數據注入",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [
          [
            2
          ],
          [
            2
          ],
          [
            2,
            14
          ],
          [
            10
          ],
          [
            6
          ],
          [
            6
          ],
          [
            4
          ],
          [
            0,
            12
          ]
        ],
        "S": [
          [
            2,
            14
          ],
          [
            10
          ],
          [
            10
          ],
          [
            8
          ],
          [
            8
          ],
          [
            4
          ],
          [
            2
          ],
          [
            0,
            14
          ]
        ]
      }
    },
    {
      "key": "BUILDUP",
      "label": "預載 · 頻寬超載",
      "sub": "神經脈衝 · 算力全開",
      "bars": 8,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "AS",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [
          [
            8
          ],
          [
            6
          ],
          [
            6
          ],
          [
            4
          ],
          [
            2,
            14
          ],
          [
            14
          ],
          [
            10
          ],
          [
            10
          ]
        ],
        "S": [
          [
            14
          ],
          [],
          [
            2
          ],
          [
            2
          ],
          [
            10
          ],
          [
            10
          ],
          [
            8
          ],
          [
            10
          ]
        ]
      }
    },
    {
      "key": "VERSE",
      "label": "主旋 · 封包湧入",
      "sub": "跨軌同步 · 防火牆震顫",
      "bars": 8,
      "layout": "STREAM",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "riser": true,
      "deal": {
        "A": [
          [
            6
          ],
          [
            4
          ],
          [
            0,
            12
          ],
          [
            10
          ],
          [
            6
          ],
          [
            2,
            14
          ],
          [
            10
          ],
          [
            8
          ]
        ],
        "S": [
          [
            8
          ],
          [
            4
          ],
          [
            6
          ],
          [
            2
          ],
          [
            0,
            14
          ],
          [
            10
          ],
          [
            8
          ],
          [
            4
          ]
        ],
        "D": [
          [
            0,
            12
          ],
          [
            10
          ],
          [
            10
          ],
          [
            8
          ],
          [
            4
          ],
          [
            2
          ],
          [
            0
          ],
          [
            2
          ]
        ]
      }
    },
    {
      "key": "DROP1",
      "label": "衝擊 · 矩陣崩解",
      "sub": "突破防火牆 · 跨軌同步",
      "bars": 8,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "chorus",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [
          [
            13
          ],
          [],
          [
            0
          ],
          [],
          [],
          [
            4
          ],
          [
            3
          ],
          []
        ],
        "S": [
          [
            0
          ],
          [
            4
          ],
          [
            12
          ],
          [],
          [
            4
          ],
          [],
          [
            6
          ],
          [
            4
          ]
        ],
        "D": [
          [
            4
          ],
          [],
          [
            8
          ],
          [
            4
          ],
          [
            0
          ],
          [],
          [
            10
          ],
          []
        ],
        "F": [
          [
            6
          ],
          [],
          [
            4
          ],
          [],
          [
            6
          ],
          [],
          [
            0
          ],
          []
        ]
      }
    },
    {
      "key": "BRIDGE",
      "label": "過渡 · 記憶碎塊",
      "sub": "封包重組 · 逆向解析",
      "bars": 8,
      "layout": "DRIFT",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "break",
      "pad": true,
      "deal": {
        "A": [
          [
            2
          ],
          [
            0,
            14
          ],
          [
            12
          ],
          [
            8
          ],
          [
            6
          ],
          [
            4
          ],
          [
            0,
            12
          ],
          [
            10
          ]
        ],
        "S": [
          [
            0,
            12
          ],
          [
            8
          ],
          [
            6
          ],
          [
            4
          ],
          [
            2
          ],
          [
            0,
            12
          ],
          [
            8
          ],
          [
            4
          ]
        ],
        "D": [
          [
            0
          ],
          [
            0
          ],
          [
            0
          ],
          [
            0,
            14
          ],
          [],
          [
            0
          ],
          [
            0
          ],
          [
            0
          ]
        ]
      }
    },
    {
      "key": "BUILD2",
      "label": "增壓 · 神經過載",
      "sub": "算力超頻 · 意識臨界",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASDF",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [
          [
            6
          ],
          [
            6
          ],
          [
            4
          ],
          [
            2,
            14
          ],
          [
            12
          ],
          [
            8
          ],
          [
            4
          ],
          [
            4
          ]
        ],
        "S": [
          [
            0,
            14
          ],
          [
            14
          ],
          [
            12
          ],
          [
            12
          ],
          [
            8
          ],
          [
            8
          ],
          [
            8
          ],
          [
            8
          ]
        ],
        "D": [
          [
            0
          ],
          [
            0
          ],
          [
            0
          ],
          [
            0
          ],
          [
            0
          ],
          [
            0
          ],
          [
            0
          ],
          [
            0,
            14
          ]
        ],
        "F": [
          [
            4
          ],
          [
            4
          ],
          [
            0
          ],
          [
            2
          ],
          [
            0,
            12
          ],
          [
            10
          ],
          [
            10
          ],
          [
            10
          ]
        ]
      }
    },
    {
      "key": "OVERDRIVE",
      "label": "高潮 · 神經極限",
      "sub": "超越意識 · 零度狂嘯",
      "bars": 6,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "climax",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [
          [
            6
          ],
          [],
          [
            4
          ],
          [
            4
          ],
          [
            12
          ],
          []
        ],
        "S": [
          [
            4
          ],
          [
            4
          ],
          [
            6
          ],
          [],
          [
            0
          ],
          []
        ],
        "D": [
          [
            12
          ],
          [],
          [
            8
          ],
          [],
          [
            8
          ],
          [
            4
          ]
        ],
        "F": [
          [
            14
          ],
          [],
          [
            13
          ],
          [],
          [
            4
          ],
          []
        ]
      }
    }
  ]
};
