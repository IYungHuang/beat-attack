// Beat Attack 譜面（純資料）：overclock
BA.charts["overclock"] = {
  "id": "overclock",
  "bpm": 140,
  "meta": {
    "title": "超頻",
    "difficulty": 3,
    "theme": {
      "primary": "#ffb020",
      "secondary": "#2ee6a6",
      "motif": "bolt"
    },
    "goal": {
      "score": 10500,
      "harmonies": 2
    }
  },
  "music": {
    "chords": [
      [
        56,
        59,
        64
      ],
      [
        54,
        59,
        63
      ],
      [
        56,
        61,
        64
      ],
      [
        57,
        61,
        64
      ]
    ],
    "roots": [
      40,
      35,
      37,
      33
    ],
    "scale": [
      64,
      66,
      68,
      71,
      73,
      76,
      78
    ],
    "kit": "fourfloor",
    "motif": [
      0,
      2,
      3,
      2,
      4,
      3,
      5,
      4
    ]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏",
      "sub": "四拍底鼓先行",
      "bars": 2,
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
          ]
        ],
        "S": [
          [
            4
          ],
          [
            12
          ]
        ],
        "D": [
          [],
          [
            0
          ]
        ]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 1",
      "sub": "節奏壓上來",
      "bars": 4,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "hex": true,
      "deal": {
        "A": [
          [
            0,
            8
          ]
        ],
        "S": [
          [
            6,
            14
          ],
          [
            10
          ],
          [
            6
          ],
          [
            10,
            14
          ]
        ],
        "D": [
          [
            12
          ],
          [
            4,
            12
          ],
          [
            12
          ],
          [
            4
          ]
        ]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強",
      "sub": "密度飆升 · 切分落點",
      "bars": 4,
      "layout": "STAGGER",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "specials": true,
      "type": "build",
      "hex": true,
      "deal": {
        "A": [
          [
            0,
            8
          ],
          [
            0,
            8
          ],
          [
            0,
            4,
            8,
            12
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
            10
          ],
          [
            2,
            10
          ],
          [
            2,
            6,
            10,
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
          [],
          [
            7
          ],
          [
            7,
            15
          ],
          [
            3,
            7,
            11,
            15
          ]
        ]
      }
    },
    {
      "key": "DROP1",
      "label": "副歌 1",
      "sub": "三軌密集落牌 · 樂句後半電弧連線",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "type": "drop",
      "dropAt": 3,
      "hex": true,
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
            8
          ]
        ],
        "S": [
          [
            2,
            10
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
            0
          ],
          [
            6,
            14
          ]
        ]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌 2",
      "sub": "新法則：與殘影相加 = 10",
      "bars": 4,
      "layout": "STAGGER",
      "law": "PAIR10",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [
          [
            0,
            8
          ],
          [
            0,
            6,
            8
          ]
        ],
        "S": [
          [
            6,
            14
          ],
          [
            10
          ]
        ],
        "D": [
          [
            12
          ],
          [
            4,
            12
          ]
        ]
      }
    },
    {
      "key": "BUILD2",
      "label": "漸強",
      "sub": "超頻 · 深處有東西在靠近",
      "bars": 4,
      "layout": "STAGGER",
      "law": "PAIR10",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "specials": true,
      "type": "build",
      "hex": true,
      "deal": {
        "A": [
          [
            0,
            8
          ],
          [
            0,
            8
          ],
          [
            0,
            4,
            8,
            12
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
            10
          ],
          [
            2,
            10
          ],
          [
            2,
            6,
            10,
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
          [],
          [
            7
          ],
          [
            7,
            15
          ],
          [
            3,
            7,
            11,
            15
          ]
        ]
      }
    },
    {
      "key": "DROP2",
      "label": "副歌 2",
      "sub": "密度更高 · 連線更頻繁",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "PAIR10",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "type": "drop",
      "dropAt": 3,
      "hex": true,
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
            8
          ]
        ],
        "S": [
          [
            2,
            10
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
            0
          ],
          [
            6,
            14
          ]
        ]
      }
    },
    {
      "key": "BREAK",
      "label": "留白",
      "sub": "一口氣 · 下一段換法則",
      "bars": 2,
      "layout": "DRIFT",
      "law": "THREE",
      "tracks": "ASD",
      "drums": "none",
      "pad": true,
      "deal": {}
    },
    {
      "key": "DROP3",
      "label": "副歌 3 · 分岔",
      "sub": "第四軌浮現 · 四軌共鳴",
      "bars": 8,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "type": "drop",
      "hex": true,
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
            8
          ]
        ],
        "S": [
          [
            2,
            10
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
            0
          ],
          [
            6,
            14
          ]
        ],
        "F": [
          [
            6
          ],
          [
            14
          ]
        ]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏",
      "sub": "",
      "bars": 3,
      "layout": "DRIFT",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "outro",
      "pad": true,
      "deal": {}
    }
  ]
};
