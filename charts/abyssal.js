// Beat Attack 譜面（純資料）：abyssal
BA.charts["abyssal"] = {
  "id": "abyssal",
  "bpm": 136,
  "audio": "assets/music/abyssal.mp3",
  "offset": 0.406,
  "meta": {
    "title": "深淵虛空",
    "difficulty": 3,
    "theme": {
      "primary": "#6366f1",
      "secondary": "#06b6d4",
      "motif": "night"
    },
    "goal": {
      "score": 8800,
      "harmonies": 3
    },
    "audio": "assets/music/abyssal.mp3",
    "offset": 0.406,
    "preview": {
      "startBar": 23,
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
      "sub": "虛空凝視 · 頻率沉降",
      "bars": 7,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[]]
      }
    },
    {
      "key": "BUILDUP",
      "label": "蓄勢 · 暗潮湧動",
      "sub": "低頻共鳴 · 虛空開展",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0, 6, 12]],
        "S": [[2, 8, 14]],
        "D": [[4, 10]]
      }
    },
    {
      "key": "DROP1",
      "label": "下潛 · 幽冥之核",
      "sub": "深層重力 · 雙生共感",
      "bars": 12,
      "layout": "STREAM",
      "law": "TWIN",
      "tracks": "ASD",
      "drums": "chorus",
      "pad": true,
      "deal": {
        "A": [[0, 4, 8, 12]],
        "S": [[2, 6, 10, 14]],
        "D": [[0, 8]]
      }
    },
    {
      "key": "BREAK",
      "label": "間奏 · 靜止維度",
      "sub": "真空迴音 · 能量蓄積",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "break",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[2, 10]]
      }
    },
    {
      "key": "CLIMAX",
      "label": "終焉 · 虛空風暴",
      "sub": "全域激發 · 極限重擊",
      "bars": 12,
      "layout": "STREAM",
      "law": "TWIN",
      "tracks": "ASD",
      "drums": "climax",
      "pad": true,
      "deal": {
        "A": [[0, 3, 6, 9, 12]],
        "S": [[1, 4, 7, 10, 13]],
        "D": [[2, 5, 8, 11, 14]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 歸於沉寂",
      "sub": "虛空消散 · 深淵迴響",
      "bars": 4,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "pad": true,
      "deal": {
        "A": [[0]],
        "S": [[4]],
        "D": [[8]]
      }
    }
  ]
};
