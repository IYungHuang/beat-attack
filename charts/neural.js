// Beat Attack 譜面（純資料）：neural
BA.charts["neural"] = {
  "id": "neural",
  "bpm": 144,
  "audio": "assets/music/neural.mp3",
  "offset": 0.023,
  "meta": {
    "title": "神經虛空",
    "difficulty": 4,
    "theme": {
      "primary": "#10b981",
      "secondary": "#a855f7",
      "motif": "bolt"
    },
    "goal": {
      "score": 10500,
      "harmonies": 4
    },
    "audio": "assets/music/neural.mp3",
    "offset": 0.023,
    "preview": {
      "startBar": 24,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [50, 53, 57],
      [46, 50, 53],
      [48, 52, 55],
      [45, 48, 52]
    ],
    "roots": [38, 34, 36, 33],
    "scale": [62, 64, 65, 67, 69, 70, 72, 74],
    "kit": "syncopated",
    "motif": [0, 4, 2, 5, 3, 6, 4, 7]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 訊號連線",
      "sub": "神經突觸 · 數據注入",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[2, 10]]
      }
    },
    {
      "key": "BUILDUP",
      "label": "預載 · 頻寬超載",
      "sub": "神經脈衝 · 算力全開",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0, 4, 8, 12]],
        "S": [[2, 6, 10, 14]],
        "D": [[0, 8]]
      }
    },
    {
      "key": "DROP1",
      "label": "衝擊 · 矩陣崩解",
      "sub": "突破防火牆 · 跨軌同步",
      "bars": 14,
      "layout": "STREAM",
      "law": "TWIN",
      "tracks": "ASD",
      "drums": "chorus",
      "pad": true,
      "deal": {
        "A": [[0, 3, 6, 9, 12]],
        "S": [[2, 5, 8, 11, 14]],
        "D": [[1, 4, 7, 10, 13]]
      }
    },
    {
      "key": "BRIDGE",
      "label": "過渡 · 記憶碎塊",
      "sub": "封包重組 · 逆向解析",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "break",
      "pad": true,
      "deal": {
        "A": [[0, 6, 12]],
        "S": [[2, 8, 14]],
        "D": [[4, 10]]
      }
    },
    {
      "key": "OVERDRIVE",
      "label": "高潮 · 神經極限",
      "sub": "超越意識 · 零度狂嘯",
      "bars": 12,
      "layout": "STREAM",
      "law": "TWIN",
      "tracks": "ASD",
      "drums": "climax",
      "pad": true,
      "deal": {
        "A": [[0, 2, 4, 6, 8, 10, 12, 14]],
        "S": [[1, 3, 5, 7, 9, 11, 13, 15]],
        "D": [[0, 4, 8, 12]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 斷開連結",
      "sub": "虛空靜默 · 離線回歸",
      "bars": 4,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "pad": true,
      "deal": {
        "A": [[0]],
        "S": [[4]],
        "D": [[]]
      }
    }
  ]
};
