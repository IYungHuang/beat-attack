// Beat Attack 譜面（純資料）：night
BA.charts["night"] = {
  "id": "night",
  "bpm": 100,
  "meta": {
    "title": "夜行",
    "difficulty": 1,
    "theme": {
      "primary": "#6b5bff",
      "secondary": "#ffd36b",
      "motif": "night"
    },
    "goal": {
      "score": 2200,
      "harmonies": 1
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
        67
      ],
      [
        55,
        60,
        64
      ],
      [
        57,
        60,
        65
      ]
    ],
    "roots": [
      38,
      31,
      36,
      29
    ],
    "scale": [
      62,
      65,
      67,
      69,
      72,
      74,
      77
    ],
    "kit": "syncopated",
    "motif": [
      0,
      2,
      3,
      2,
      4,
      3,
      2,
      1
    ]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏",
      "sub": "兩條樂器軌慢慢浮現",
      "bars": 2,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "intro",
      "pad": true,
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
        ]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 1",
      "sub": "夜路很長 · 落牌稀疏",
      "bars": 8,
      "layout": "DRIFT",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "hex": true,
      "deal": {
        "A": [
          [
            0,
            10
          ]
        ],
        "S": [
          [
            6
          ],
          [],
          [
            12
          ],
          []
        ],
        "D": [
          [],
          [],
          [],
          [
            8
          ]
        ]
      }
    },
    {
      "key": "DROP1",
      "label": "副歌 1",
      "sub": "街燈連成一線 · 樂句後半電弧連線",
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
            8
          ],
          [
            0,
            10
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
          [
            0
          ],
          [
            8
          ]
        ]
      }
    },
    {
      "key": "BREAK",
      "label": "留白",
      "sub": "停牌 · 換法則",
      "bars": 2,
      "layout": "DRIFT",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "none",
      "pad": true,
      "deal": {}
    },
    {
      "key": "VERSE2",
      "label": "主歌 2",
      "sub": "新法則：與殘影相加 = 10",
      "bars": 8,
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
            10
          ]
        ],
        "S": [
          [
            6
          ],
          [
            12
          ],
          [
            4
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
          []
        ]
      }
    },
    {
      "key": "BUILD",
      "label": "漸強",
      "sub": "切分落點 · 越來越近",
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
            6,
            8,
            14
          ],
          [
            0,
            6,
            8,
            14
          ]
        ],
        "S": [
          [
            4
          ],
          [
            4
          ],
          [
            4,
            12
          ],
          [
            4,
            12
          ]
        ],
        "D": [
          [],
          [],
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
      "key": "DROP2",
      "label": "副歌 2 · 分岔",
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
            8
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
            0
          ],
          [
            8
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
      "bars": 2,
      "layout": "DRIFT",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "outro",
      "pad": true,
      "deal": {}
    }
  ]
};
