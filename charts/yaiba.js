// Beat Attack 譜面（純資料）：yaiba
BA.charts["yaiba"] = {
  "id": "yaiba",
  "bpm": 172,
  "audio": "assets/music/yaiba.mp3",
  "offset": 0.028,
  "stems": {
    "base": ["assets/music/stems/yaiba/drums.mp3", "assets/music/stems/yaiba/bass.mp3"],
    "layers": ["assets/music/stems/yaiba/other.mp3", "assets/music/stems/yaiba/vocals.mp3"],
    "curves": ["backing", "vocal"]
  },
  "feel": 2,
  "meta": {
    "title": "刃の誓い",
    "cover": "assets/art/covers/yaiba.webp",
    "difficulty": 4,
    "theme": { "primary": "#e11d48", "secondary": "#94a3b8", "motif": "bolt" },
    "goal": { "score": 5700, "harmonies": 1 },
    "audio": "assets/music/yaiba.mp3",
    "offset": 0.028,
    "preview": { "startBar": 24, "bars": 8 }
  },
  "music": {
    "chords": [[51, 54, 58], [47, 51, 54], [54, 58, 61], [49, 53, 56]],
    "roots": [39, 35, 42, 37],
    "scale": [51, 53, 54, 56, 58, 59, 61, 63],
    "kit": "fourfloor",
    "motif": [0, 2, 4, 3, 2, 1, 0, 1]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 拔刀",
      "sub": "寒光初現 · 屏息以待",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[], [0], [12], [], [4], [8], [8], [8]],
        "S": [[8], [], [0], [0], [0], [0], [0], [0]],
        "D": [[], [], [6], [6], [6], [12], [12], [12]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 誓言",
      "sub": "一字一句 · 刻進刀鋒",
      "bars": 8,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[10], [], [8], [], [0], [0], [8], [8]],
        "S": [[0], [0], [12], [12], [12], [12], [12], [12]],
        "D": [[12], [12], [], [4], [8], [], [4], [4]]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強 · 逼近",
      "sub": "殺氣漸濃 · 步步進逼",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "hex": true,
      "deal": {
        "A": [[12], [], [0], [0], [0], [0], [0], [0]],
        "S": [[], [8], [8], [8], [8], [8], [8], [10]],
        "D": [[4], [10], [10], [12], [12], [12], [12], [12]]
      }
    },
    {
      "key": "CHORUS1",
      "label": "副歌 · 交鋒",
      "sub": "刀光四起 · 全軌齊鳴",
      "bars": 16,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], []],
        "S": [[12], [], [12], [], [12], [], [12], [], [12], [], [12], [], [14], [], [14], []],
        "D": [[14], [], [14], [], [14], [], [14], [], [14], [], [14], [], [12], [], [12], []],
        "F": [[8], [], [4], [], [8], [], [10], [], [8], [], [4], [], [8], [], [8], []]
      }
    },
    {
      "key": "VERSE2",
      "label": "主歌二 · 回身",
      "sub": "再度站穩 · 不退半步",
      "bars": 8,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0], [0], [0], [0], [0], [0], [6], [6]],
        "S": [[4], [4], [4], [4], [4], [4], [4], [4]],
        "D": [[12], [12], [12], [12], [12], [12], [12], []]
      }
    },
    {
      "key": "BUILD2",
      "label": "漸強二 · 蓄勢",
      "sub": "握緊刀柄 · 再次逼近",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "hex": true,
      "deal": {
        "A": [[8], [8], [8], [], [0], [0], [4], []],
        "S": [[12], [], [0], [4], [8], [8], [12], [12]],
        "D": [[0], [12], [12], [12], [12], [12], [], [6]]
      }
    },
    {
      "key": "CHORUS2",
      "label": "副歌二 · 破陣",
      "sub": "連斬不休 · 跨軌消除",
      "bars": 16,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], []],
        "S": [[12], [], [14], [], [12], [], [12], [], [12], [], [12], [], [12], [], [12], []],
        "D": [[14], [], [12], [], [14], [], [14], [], [14], [], [14], [], [14], [], [14], []],
        "F": [[4], [], [4], [], [10], [], [6], [], [6], [], [10], [], [10], [], [4], []]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏 · 對峙",
      "sub": "刀未出鞘 · 凝神屏氣",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[0], [8], [14], [], [0], [4], [12], []],
        "S": [[14], [], [4], [8], [8], [8], [10], []],
        "D": [[8], [], [0], [4], [12], [], [8], [12]]
      }
    },
    {
      "key": "SOLO",
      "label": "獨奏 · 亂舞",
      "sub": "人聲退去 · 刀鋒獨舞",
      "bars": 8,
      "layout": "FOUR",
      "law": "STAR",
      "tracks": "ASDF",
      "drums": "drop",
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [2], [12], [], [0], [2], [12], [12]],
        "S": [[8], [8], [8], [8], [8], [8], [8], [8]],
        "D": [[12], [], [0], [4], [4], [4], [], [0]],
        "F": [[10], [], [2], [2], [14], [], [6], []]
      }
    },
    {
      "key": "FINAL",
      "label": "終章 · 一閃",
      "sub": "最後一刀 · 全力一擊",
      "bars": 20,
      "layout": "CONVERGE",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[], [0], [0], [0], [0], [0], [8], [8], [8], [], [0], [0], [0], [0], [0], [0], [0], [0], [6], [8]],
        "S": [[14], [14], [], [12], [12], [12], [12], [12], [12], [12], [14], [], [4], [4], [12], [12], [12], [12], [12], []],
        "D": [[0], [4], [4], [8], [8], [], [0], [2], [4], [8], [12], [], [12], [12], [], [4], [4], [4], [4], [14]],
        "F": [[4], [10], [12], [], [4], [8], [], [0], [6], [6], [10], [12], [14], [], [8], [8], [8], [14], [], [0]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 收刀",
      "sub": "餘音未絕 · 收刀入鞘",
      "bars": 4,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [[8], [], [12], []],
        "S": [[], [10], [], []],
        "D": [[], [], [], []]
      }
    }
  ]
};
