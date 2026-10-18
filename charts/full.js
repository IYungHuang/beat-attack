// Beat Attack 譜面（純資料）：full
BA.charts["full"] = {
  "id": "full",
  "bpm": 120,
  "meta": {
    "title": "霓虹心跳",
    "difficulty": 2,
    "theme": {
      "primary": "#ff3d6e",
      "secondary": "#37e8ff",
      "motif": "pulse"
    }
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏",
      "sub": "三條樂器軌依序入場",
      "bars": 2,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [
          [
            0
          ],
          []
        ],
        "S": [
          [
            8
          ],
          []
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
      "sub": "落牌稀疏 · 一次看一軌",
      "bars": 8,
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
          [],
          [
            10
          ],
          [],
          [
            6,
            14
          ]
        ],
        "D": [
          [],
          [],
          [
            12
          ],
          []
        ]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強",
      "sub": "密度上升 · 切分落點",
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
            3,
            11
          ],
          [
            3,
            11
          ],
          [
            3,
            6,
            11,
            14
          ],
          [
            3,
            6,
            11,
            14
          ]
        ],
        "D": [
          [],
          [
            14
          ],
          [
            7,
            14
          ],
          [
            2,
            7,
            10,
            14
          ]
        ]
      }
    },
    {
      "key": "DROP1",
      "label": "副歌 1",
      "sub": "三軌同時落牌 · 樂句後半電弧連線",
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
          ]
        ],
        "S": [
          [
            0,
            8
          ],
          [
            4,
            12
          ]
        ],
        "D": [
          [
            0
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
      "label": "留白",
      "sub": "停牌觀察 · 下一段換法則",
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
      "layout": "SPREAD",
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
      "sub": "深處有東西在靠近",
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
            3,
            11
          ],
          [
            3,
            11
          ],
          [
            3,
            6,
            11,
            14
          ],
          [
            3,
            6,
            11,
            14
          ]
        ],
        "D": [
          [],
          [
            14
          ],
          [
            7,
            14
          ],
          [
            2,
            7,
            10,
            14
          ]
        ]
      }
    },
    {
      "key": "DROP2",
      "label": "副歌 2 · 分岔",
      "sub": "第四軌 VOX 浮現 · 四軌共鳴",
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
            0,
            8
          ],
          [
            4,
            12
          ]
        ],
        "D": [
          [
            0
          ],
          [
            0,
            8
          ]
        ],
        "F": [
          [
            6
          ],
          [
            6,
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
