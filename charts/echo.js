// Beat Attack 譜面（純資料）：echo
BA.charts["echo"] = {
  "id": "echo",
  "bpm": 120,
  "audio": "assets/music/echo.mp3",
  "offset": 0.188,
  "meta": {
    "title": "君の残響",
    "difficulty": 3,
    "theme": {
      "primary": "#a78bfa",
      "secondary": "#38bdf8",
      "motif": "night"
    },
    "goal": {
      "score": 10000,
      "harmonies": 4
    },
    "audio": "assets/music/echo.mp3",
    "offset": 0.188,
    "preview": {
      "startBar": 32,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [52, 55, 59],
      [48, 52, 55],
      [55, 59, 62],
      [50, 54, 57]
    ],
    "roots": [40, 36, 43, 38],
    "scale": [64, 66, 67, 69, 71, 72, 74, 76],
    "kit": "syncopated",
    "motif": [0, 2, 4, 3, 2, 1, 0, 2]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 回聲",
      "sub": "寂靜長街 · 記憶殘響",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[], [4]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 尋音",
      "sub": "夕暮微風 · 尋覓聲線",
      "bars": 16,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[8]]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強 · 追尋",
      "sub": "深呼吸 · 穿透隔閡",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "PAIR10",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[0, 4, 8, 12]],
        "S": [[2, 6, 10, 14]],
        "D": [[0, 8]]
      }
    },
    {
      "key": "CHORUS1",
      "label": "副歌 · 呼喊",
      "sub": "跨越次元 · 緊握旋律",
      "bars": 16,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[2, 10]],
        "F": [[6, 14]]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌 2 · 誓言",
      "sub": "溫度重疊 · 堅定步伐",
      "bars": 12,
      "layout": "SPREAD",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4]],
        "D": [[12]]
      }
    },
    {
      "key": "CHORUS2",
      "label": "副歌 2 · 共鳴",
      "sub": "不再放手 · 終點光芒",
      "bars": 12,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "deal": {
        "A": [[0, 6, 12]],
        "S": [[2, 8, 14]],
        "D": [[4, 10]],
        "F": [[0, 8]]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏 · 靜默",
      "sub": "音律停滯 · 心跳相通",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "none",
      "pad": true,
      "deal": {
        "A": [[0]],
        "S": [[]],
        "D": [[8]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 永恆",
      "sub": "秒針前行 · 殘響長存",
      "bars": 8,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [[0]],
        "S": [[8]],
        "D": [[]]
      }
    }
  ]
};
