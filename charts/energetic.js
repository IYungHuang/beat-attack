// Beat Attack 譜面（純資料）：energetic
BA.charts["energetic"] = {
  "id": "energetic",
  "bpm": 164,
  "audio": "assets/music/energetic.mp3",
  "offset": 0.033,
  "stems": {
    "base": ["assets/music/stems/energetic/drums.mp3", "assets/music/stems/energetic/bass.mp3"],
    "layers": ["assets/music/stems/energetic/other.mp3", "assets/music/stems/energetic/vocals.mp3"],
    "curves": ["backing", "vocal"]
  },
  "feel": 2,
  "meta": {
    "title": "Energetic Rhythm Version",
    "cover": "assets/art/covers/energetic.webp",
    "difficulty": 3,
    "theme": { "primary": "#b45309", "secondary": "#7f1d1d", "motif": "pulse" },
    "goal": { "score": 5700, "harmonies": 1 },
    "audio": "assets/music/energetic.mp3",
    "offset": 0.033,
    "preview": { "startBar": 40, "bars": 8 }
  },
  "music": {
    "chords": [[53, 56, 60], [49, 53, 56], [56, 60, 63], [51, 55, 58]],
    "roots": [41, 37, 44, 39],
    "scale": [53, 55, 56, 58, 60, 61, 63, 65],
    "kit": "straight",
    "motif": [0, 2, 4, 3, 2, 1, 0, 1]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 點火",
      "sub": "節奏預熱 · 準備起跑",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[0], [0], [0], [0], [], [0,14], [], []],
        "S": [[8], [], [], [], [0], [], [8], []],
        "D": [[], [], [], [], [8], [], [], [8]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 加速",
      "sub": "鼓點進場 · 一路向前",
      "bars": 16,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0], [0], [0], [8], [8], [8], [], [0], [8], [8], [8], [8], [6], [8], [8], [8]],
        "S": [[8], [8], [6], [10], [], [0], [8], [10], [], [0], [0], [0], [8], [12], [], [0]],
        "D": [[], [4], [4], [], [0], [4], [4], [], [0], [14], [12], [], [0], [0], [4], [12]]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強 · 升溫",
      "sub": "低音加入 · 節奏升溫",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[8], [8], [8], [8], [], [0], [8], [8]],
        "S": [[0], [0], [0], [10], [8], [8], [12], [10]],
        "D": [[12], [12], [], [0], [0,14], [], [0], [0]]
      }
    },
    {
      "key": "HOLD1",
      "label": "蓄力 · 收束",
      "sub": "鼓聲退去 · 屏息一瞬",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[6], [12], [12], [], [0], [0], [0], [0]],
        "S": [[8], [], [8], [8], [8], [8], [12], []],
        "D": [[0], [8], [], [0,14], [], [], [8], []]
      }
    },
    {
      "key": "CHORUS1",
      "label": "副歌 · 全開",
      "sub": "能量爆發 · 全軌齊鳴",
      "bars": 8,
      "layout": "FOUR",
      "law": "STAR",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], []],
        "S": [[14], [], [14], [], [14], [], [14], []],
        "D": [[12], [], [12], [], [12], [], [12], []],
        "F": [[8], [], [8], [], [8], [], [8], []]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌二 · 巡航",
      "sub": "維持節奏 · 穩住呼吸",
      "bars": 24,
      "layout": "SPREAD",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0], [0], [0], [0], [0], [0], [0], [0], [0], [0], [0], [0], [0], [0], [0], [0], [0], [8], [8], [8], [], [0], [0], [0]],
        "S": [[8], [8], [8], [8], [8], [8], [8], [8], [8], [8], [8], [8], [8], [8], [8], [8], [8], [], [0], [10], [8], [8], [8], [10]],
        "D": [[12], [12], [12], [12], [], [4], [4], [12], [], [4], [2], [4], [4], [], [12], [12], [12], [12], [], [0,14], [], [12], [], [8]]
      }
    },
    {
      "key": "BUILD2",
      "label": "漸強二 · 再加壓",
      "sub": "再次收緊 · 就要來了",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[0], [], [0], [0], [0], [0], [0], [0]],
        "S": [[8], [8], [], [12], [], [8], [12], []],
        "D": [[], [0], [], [8], [], [6], [6], []]
      }
    },
    {
      "key": "CHORUS2",
      "label": "副歌二 · 再爆發",
      "sub": "跨軌消除 · 全力輸出",
      "bars": 8,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], []],
        "S": [[14], [], [14], [], [14], [], [12], []],
        "D": [[12], [], [12], [], [12], [], [14], []],
        "F": [[8], [], [8], [], [8], [], [8], []]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏 · 換氣",
      "sub": "鼓點鬆開 · 喘一口氣",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0], [8], [], [8], [8], [], [0], [0]],
        "S": [[], [0], [4], [4], [], [], [], [8]],
        "D": [[8], [], [], [12], [], [8], [8], [12]]
      }
    },
    {
      "key": "FINAL",
      "label": "終章 · 衝刺",
      "sub": "最後一段 · 燈火全開",
      "bars": 16,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASDF",
      "drums": "drop",
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [0], [0], [0], [0], [0], [0,14], [12], [], [0], [0], [0], [0], [0], [0], [0,14]],
        "S": [[8], [8], [], [4], [8], [8], [8], [10], [8], [8], [8], [6], [8], [8], [8], []],
        "D": [[], [6], [4], [6], [4], [12], [], [0,14], [], [12], [12], [12], [14], [], [], []],
        "F": [[], [12], [], [8], [], [4], [], [8], [], [4], [], [8], [6], [], [14], [12]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 收束",
      "sub": "節奏退去 · 餘韻未了",
      "bars": 8,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [[], [], [0], [0], [], [0], [8], [8]],
        "S": [[8], [8], [], [], [0], [8], [12], []],
        "D": [[0], [4], [8], [], [], [], [], []]
      }
    }
  ]
};
