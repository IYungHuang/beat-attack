// Beat Attack 譜面（純資料）：practice
BA.charts["practice"] = {
  "id": "practice",
  "bpm": 120,
  "sections": [
    {
      "key": "P-INTRO",
      "label": "前奏",
      "sub": "樂器依序入場",
      "bars": 1,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [
          [
            0
          ]
        ],
        "S": [
          [
            6
          ]
        ],
        "D": [
          [
            12
          ]
        ]
      }
    },
    {
      "key": "P-VERSE",
      "label": "主歌",
      "sub": "法則：見【7】即拍",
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
            10
          ],
          [
            6,
            14
          ]
        ],
        "D": [
          [],
          [
            12
          ]
        ]
      }
    },
    {
      "key": "P-BUILD",
      "label": "漸強",
      "sub": "密度上升",
      "bars": 2,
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
            6,
            11,
            14
          ]
        ],
        "D": [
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
      "key": "P-DROP",
      "label": "副歌",
      "sub": "三軌同時落牌 · 電弧連線",
      "bars": 4,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "type": "drop",
      "dropAt": 1,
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
      "key": "P-OUTRO",
      "label": "尾奏",
      "sub": "",
      "bars": 1,
      "layout": "DRIFT",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "outro",
      "pad": true,
      "deal": {}
    }
  ]
};
