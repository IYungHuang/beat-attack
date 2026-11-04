// Beat Attack 譜面（純資料）：abyssal
BA.charts["abyssal"] = {
  "id": "abyssal",
  "bpm": 120,
  "audio": "assets/music/abyssal.mp3",
  "offset": -0.032,
  "meta": {
    "title": "深淵虛空",
    "cover": "assets/art/covers/abyssal.webp",
    "difficulty": 3,
    "theme": {
      "primary": "#6366f1",
      "secondary": "#06b6d4",
      "motif": "night"
    },
    "goal": {
      "score": 2700,
      "harmonies": 1
    },
    "audio": "assets/music/abyssal.mp3",
    "offset": -0.032,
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
        "A": [[4], [0, 10], [4, 14], [8], [4], [0, 12], [6], [0], [0, 10], [6], [0], [2]],
        "S": [[6], [4], [0], [0, 12], [12], [8], [4], [8], [8], [8], [4], [0]]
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
        "A": [[0, 14], [8], [2], [0], [0, 12], [8], [8], [4]],
        "S": [[2], [0, 12], [8], [6], [4], [0], [0, 12], [8]],
        "D": [[8], [4], [0, 12], [12], [8], [4], [6], [2]]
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
        "A": [[0, 12], [6], [0], [0, 10], [4, 14], [8], [8], [2, 12]],
        "S": [[2, 14], [8], [2, 12], [6], [0, 10], [4], [2, 12], [8]],
        "D": [[4], [12], [8], [4, 14], [8], [6], [0, 14], [10]]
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
        "A": [[0], [4], [0], [4], [0], [4], [0], [4]],
        "S": [[14], [], [14], [], [14], [], [14], []],
        "D": [[12], [], [12], [], [12], [], [12], []],
        "F": [[8], [], [8], [], [8], [], [8], []]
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
        "A": [[0], [4], [0], [4], [0], [4], [0], [4]],
        "S": [[14], [], [14], [], [14], [], [14], []],
        "D": [[12], [], [12], [], [12], [], [12], []],
        "F": [[8], [], [8], [], [8], [], [8], []]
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
        "A": [[0, 10]],
        "S": [[2, 14]]
      }
    }
  ]
};
