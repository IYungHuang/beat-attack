// Beat Attack 譜面（純資料）：revenger
BA.charts["revenger"] = {
  "id": "revenger",
  "bpm": 120,
  "audio": "assets/music/revenger.mp3",
  "offset": 0.982,
  "stems": {
    "base": ["assets/music/stems/revenger/drums.mp3", "assets/music/stems/revenger/bass.mp3"],
    "layers": ["assets/music/stems/revenger/other.mp3", "assets/music/stems/revenger/vocals.mp3"],
    "curves": ["backing", "vocal"]
  },
  "meta": {
    "title": "致可愛的復仇者",
    "cover": "assets/art/covers/revenger.webp",
    "difficulty": 1,
    "theme": { "primary": "#ec4899", "secondary": "#22d3ee", "motif": "pulse" },
    "goal": { "score": 3900, "harmonies": 1 },
    "audio": "assets/music/revenger.mp3",
    "offset": 0.982,
    "preview": { "startBar": 22, "bars": 8 }
  },
  "music": {
    "chords": [[48, 51, 55], [44, 48, 51], [51, 55, 58], [46, 50, 53]],
    "roots": [36, 32, 39, 34],
    "scale": [48, 50, 51, 53, 55, 56, 58, 60],
    "kit": "straight",
    "motif": [0, 2, 4, 3, 2, 1, 0, 1]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 微笑",
      "sub": "甜美登場 · 別掉以輕心",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "AS",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[], [0], [], [], [4], [4], [4], []],
        "S": [[8], [8], [4], [0,12], [8], [8], [12], [8]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 可愛",
      "sub": "眨眨眼 · 記下你的名字",
      "bars": 14,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "hex": true,
      "deal": {
        "A": [[4], [8], [4,14], [], [0], [2,14], [], [8], [4], [2], [], [0], [4], [2]],
        "S": [[8], [14], [8], [8], [8], [8], [4], [4], [0,12], [14], [], [4], [0,10], [14]],
        "D": [[0], [0], [0], [4], [], [0], [2,12], [10], [], [0], [4], [], [6], [0]]
      }
    },
    {
      "key": "CHORUS1",
      "label": "副歌 · 致命",
      "sub": "笑著出手 · 一擊必中",
      "bars": 8,
      "layout": "FOUR",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [4], [0], [4], [0], [4], [0], [6]],
        "S": [[12], [], [12], [], [12], [], [12], []],
        "D": [[14], [], [14], [], [14], [], [14], []]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌二 · 清單",
      "sub": "下一個 · 輪到你了",
      "bars": 8,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "hex": true,
      "deal": {
        "A": [[4], [14], [14], [], [], [14], [8], []],
        "S": [[8], [4], [], [12], [8], [], [0,14], [8]],
        "D": [[0], [0], [0], [0], [0], [0,12], [], [0]]
      }
    },
    {
      "key": "BREAK1",
      "label": "間奏 · 倒數",
      "sub": "人聲退去 · 貝斯低語",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[4], [8], [4,14], [], [], [8], [8], [8]],
        "S": [[8], [2,14], [8], [8], [4], [2,14], [], [0]],
        "D": [[0], [0], [0], [], [0,12], [], [0], []]
      }
    },
    {
      "key": "VERSE3",
      "label": "主歌三 · 靠近",
      "sub": "腳步輕輕 · 越靠越近",
      "bars": 6,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "hex": true,
      "deal": {
        "A": [[], [2], [], [0], [], [2]],
        "S": [[0,12], [6], [4], [], [0,12], [6]],
        "D": [[], [0,12], [], [4], [], [0]]
      }
    },
    {
      "key": "CHORUS2",
      "label": "副歌二 · 復仇",
      "sub": "條碼一掃 · 帳全算清",
      "bars": 8,
      "layout": "FOUR",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [4], [0], [6], [0], [6], [0], []],
        "S": [[12], [], [12], [], [12], [], [12], [6]],
        "D": [[14], [], [14], [], [14], [], [14], []]
      }
    },
    {
      "key": "VERSE4",
      "label": "主歌四 · 餘裕",
      "sub": "還沒完呢 · 慢慢來",
      "bars": 8,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "hex": true,
      "deal": {
        "A": [[8], [], [8], [], [8], [14], [8], [8]],
        "S": [[], [4], [14], [14], [12], [], [], []],
        "D": [[0], [0], [0], [0], [0], [0,12], [], [0]]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏二 · 無鼓",
      "sub": "鼓聲抽走 · 只剩歌聲",
      "bars": 14,
      "layout": "DRIFT",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "hex": true,
      "deal": {
        "A": [[6], [8], [8], [12], [], [4], [0,14], [], [0], [0], [0], [4], [], []],
        "S": [[0], [0], [0], [8], [], [], [], [], [], [8], [], [], [8], [14]],
        "D": [[], [6], [12], [], [10], [6], [], [8], [8], [], [8], [14], [], [2]]
      }
    },
    {
      "key": "FINAL",
      "label": "終章 · 謝幕",
      "sub": "最後一笑 · 再見囉",
      "bars": 6,
      "layout": "CONVERGE",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "drop",
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[], [8], [8], [], [], [0]],
        "S": [[12], [], [4,14], [], [12], [14]],
        "D": [[], [0], [], [6], [0], []]
      }
    }
  ]
};
