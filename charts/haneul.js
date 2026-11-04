// Beat Attack 譜面（純資料）：haneul
BA.charts["haneul"] = {
  "id": "haneul",
  "bpm": 180,
  "audio": "assets/music/haneul.mp3",
  "offset": 0.141,
  "stems": {
    "base": ["assets/music/stems/haneul/drums.mp3", "assets/music/stems/haneul/bass.mp3"],
    "layers": ["assets/music/stems/haneul/other.mp3", "assets/music/stems/haneul/vocals.mp3"],
    "curves": ["backing", "vocal"]
  },
  "meta": {
    "title": "하늘 너머 너에게",
    "cover": "assets/art/covers/haneul.webp",
    "difficulty": 2,
    "theme": { "primary": "#38bdf8", "secondary": "#818cf8", "motif": "night" },
    "goal": { "score": 4500, "harmonies": 1 },
    "audio": "assets/music/haneul.mp3",
    "offset": 0.141,
    "preview": { "startBar": 32, "bars": 8 }
  },
  "music": {
    "chords": [[55, 58, 62], [51, 55, 58], [58, 62, 65], [53, 57, 60]],
    "roots": [43, 39, 46, 41],
    "scale": [55, 57, 58, 60, 62, 63, 65, 67],
    "kit": "straight",
    "motif": [0, 2, 4, 3, 2, 1, 0, 1]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 仰望",
      "sub": "天空很遠 · 聲音很輕",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[12], [], [0], [8], [12], [], [0], []],
        "S": [[0], [], [6], [], [0], [], [6], [8]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 想念",
      "sub": "一步一步 · 朝你走去",
      "bars": 16,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[12], [], [0], [2], [12], [], [0], [10], [], [4], [14], [], [0], [4], [14], []],
        "S": [[14], [], [14], [], [0], [4], [], [4], [14], [], [0], [0], [12], [], [0], [8]],
        "D": [[], [0], [4], [8], [], [0], [], [0], [8], [12], [], [8], [], [0], [], [0]]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強 · 升空",
      "sub": "鼓聲退去 · 深吸一口氣",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[], [0], [0], [], [], [0], [0], []],
        "S": [[], [], [], [0], [0], [], [14], []],
        "D": [[12], [12], [], [14], [14], [], [10], []]
      }
    },
    {
      "key": "CHORUS1",
      "label": "副歌 · 越過天空",
      "sub": "把心意 · 送到你身邊",
      "bars": 16,
      "layout": "FOUR",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], []],
        "S": [[12], [], [12], [], [14], [], [12], [], [12], [], [14], [], [12], [], [12], []],
        "D": [[14], [], [14], [], [12], [], [14], [], [14], [], [12], [], [14], [], [14], []]
      }
    },
    {
      "key": "AFTER1",
      "label": "副歌尾 · 餘波",
      "sub": "繼續飛 · 別回頭",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "drop",
      "hex": true,
      "deal": {
        "A": [[0], [4], [], [2], [10], [], [0], [2]],
        "S": [[], [0], [0], [0], [0], [0], [], [0]],
        "D": [[], [8], [8], [8], [8], [12], [12], [12]]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌二 · 回音",
      "sub": "腳步更穩 · 不再害怕",
      "bars": 16,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[], [], [0], [10], [12], [], [0], [], [0], [4], [14], [], [0], [10], [], []],
        "S": [[], [8], [12], [], [0], [4], [4], [4], [12], [], [0], [8], [14], [], [0], [0]],
        "D": [[12], [], [4], [8], [], [0], [], [0], [], [0], [], [0], [], [0], [8], []]
      }
    },
    {
      "key": "BUILD2",
      "label": "漸強二 · 再一次",
      "sub": "就快到了 · 別放手",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[0], [0], [0], [0], [], [0], [0], []],
        "S": [[], [], [10], [], [], [12], [], [4]],
        "D": [[], [], [8], [14], [], [8], [], []]
      }
    },
    {
      "key": "CHORUS2",
      "label": "副歌二 · 雲之上",
      "sub": "聲音交會 · 一起飛翔",
      "bars": 16,
      "layout": "FOUR",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], []],
        "S": [[12], [], [12], [], [14], [], [12], [], [12], [], [14], [], [14], [], [14], []],
        "D": [[14], [], [14], [], [12], [], [14], [], [14], [], [12], [], [12], [], [12], []]
      }
    },
    {
      "key": "AFTER2",
      "label": "副歌尾二 · 雲海",
      "sub": "穿過雲層 · 看見光",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "drop",
      "hex": true,
      "deal": {
        "A": [[0], [4], [], [10], [10], [], [], [2]],
        "S": [[], [0], [0], [0], [0], [0], [0], [0]],
        "D": [[], [], [6], [8], [8], [8], [8], [8]]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏 · 靜默",
      "sub": "萬籟俱寂 · 只剩呼吸",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[], [8], [12], [], [0], [8], [], [12]],
        "S": [[8], [], [0], [], [], [0], [0], []],
        "D": [[], [6], [6], [8], [], [2], [], [0]]
      }
    },
    {
      "key": "FINAL",
      "label": "終章 · 抵達",
      "sub": "最高的地方 · 就是你",
      "bars": 16,
      "layout": "CONVERGE",
      "law": "STAR",
      "link": true,
      "tracks": "ASD",
      "drums": "drop",
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], []],
        "S": [[14], [], [14], [], [12], [], [12], [], [14], [], [14], [], [12], [], [14], []],
        "D": [[12], [], [12], [], [14], [], [14], [], [12], [], [12], [], [14], [], [12], []]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 餘光",
      "sub": "聲音遠去 · 天空還在",
      "bars": 7,
      "layout": "STAGGER",
      "law": null,
      "tracks": "AS",
      "drums": "outro",
      "deal": {
        "A": [[], [8], [12], [], [0], [], [8]],
        "S": [[8], [], [], [8], [8], [8], []]
      }
    }
  ]
};
