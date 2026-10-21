// Beat Attack 譜面（純資料）：abyssal
BA.charts["abyssal"] = {
  "id": "abyssal",
  "bpm": 120,
  "audio": "assets/music/abyssal.mp3",
  "offset": 0.005,
  "meta": {
    "title": "深淵虛空",
    "difficulty": 3,
    "theme": {
      "primary": "#6366f1",
      "secondary": "#06b6d4",
      "motif": "night"
    },
    "goal": {
      "score": 2760,
      "harmonies": 1
    },
    "audio": "assets/music/abyssal.mp3",
    "offset": 0.005,
    "preview": {
      "startBar": 28,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [48, 51, 55],
      [46, 50, 53],
      [44, 48, 51],
      [43, 46, 50]
    ],
    "roots": [36, 34, 32, 31],
    "scale": [60, 62, 63, 65, 67, 68, 70, 72],
    "kit": "fourfloor",
    "motif": [0, 3, 5, 4, 2, 1, 0, 2]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 深淵脈動",
      "sub": "虛空凝視 · 每兩小節一次低頻心跳",
      "bars": 12,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[4], [4], [2], [6], [0], [2], [2], [0], [0], [6], [0], [2]],
        "S": [[12], [10], [12], [8], [12], [10], [10], [12], [14], [8], [12], [14]]
      }
    },
    {
      "key": "BUILD",
      "label": "蓄勢 · 暗潮湧動",
      "sub": "中頻浮現 · 水壓逐步升高",
      "bars": 8,
      "layout": "STAGGER",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "hex": true,
      "deal": {
        "A": [[0, 14], [8], [2, 15], [15], [12], [15], [11], [14]],
        "S": [[13], [7], [4, 14], [14], [13], [8], [13], [13]],
        "D": [[7], [], [0, 12], [6], [8], [4], [0, 15], [11]]
      }
    },
    {
      "key": "VERSE",
      "label": "下潛 · 幽冥之核",
      "sub": "高頻閃光 · 每四小節一次重擊",
      "bars": 8,
      "layout": "SPREAD",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "hex": true,
      "deal": {
        "A": [[14], [9], [4, 15], [9], [3, 13], [8], [9], [6]],
        "S": [[7], [10], [4, 14], [10], [4, 14], [14], [8], [4, 15]],
        "D": [[5], [1], [0, 13], [], [8], [7], [6], [2, 13]]
      }
    },
    {
      "key": "DROP1",
      "label": "副歌 · 虛空風暴",
      "sub": "全頻湧現 · 雙生共感",
      "bars": 8,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0, 14], [11], [6], [11], [10], [13], [14], [10]],
        "S": [[12], [], [12], [], [8], [4], [8], []],
        "D": [[13], [12], [14], [12], [12], [12], [12], [12]],
        "F": [[8], [], [9], [4], [7], [], [10], []]
      }
    },
    {
      "key": "DROP2",
      "label": "終焉 · 深淵回響",
      "sub": "極限重擊 · 全域激發",
      "bars": 8,
      "layout": "DRIFT",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[4, 14], [14], [14], [10], [10], [11], [14], [14]],
        "S": [[10], [4], [12], [], [8], [4], [8], [6]],
        "D": [[12], [], [0, 13], [12], [12], [12], [12], [12]],
        "F": [[8], [], [8], [], [5], [], [10], []]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 歸於沉寂",
      "sub": "虛空消散 · 深淵迴響",
      "bars": 1,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "outro",
      "pad": true,
      "deal": {
        "A": [[]],
        "S": [[8]]
      }
    }
  ]
};
