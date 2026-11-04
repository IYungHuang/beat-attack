// Beat Attack 譜面（純資料）：tempest
BA.charts["tempest"] = {
  "id": "tempest",
  "bpm": 180,
  "audio": "assets/music/tempest.mp3",
  "offset": 0.045,
  "stems": {
    "base": ["assets/music/stems/tempest/drums.mp3", "assets/music/stems/tempest/bass.mp3"],
    "layers": ["assets/music/stems/tempest/other.mp3", "assets/music/stems/tempest/vocals.mp3"],
    "curves": ["backing", "vocal"]
  },
  "feel": 2,
  "meta": {
    "title": "暴風堡壘",
    "cover": "assets/art/covers/tempest.webp",
    "difficulty": 4,
    "theme": {
      "primary": "#06b6d4",
      "secondary": "#ec4899",
      "motif": "bolt"
    },
    "goal": {
      "score": 3100,
      "harmonies": 1
    },
    "audio": "assets/music/tempest.mp3",
    "offset": 0.045,
    "preview": {
      "startBar": 24,
      "bars": 8
    }
  },
  "music": {
    "chords": [
      [57, 60, 64],
      [53, 57, 60],
      [55, 59, 62],
      [52, 55, 59]
    ],
    "roots": [45, 41, 43, 40],
    "scale": [69, 71, 72, 74, 76, 77, 79, 81],
    "kit": "fourfloor",
    "motif": [0, 3, 2, 4, 3, 5, 4, 2]
  },
  "sections": [
    {
      "key": "INTRO",
      "label": "前奏 · 雷鳴",
      "sub": "鐵羽逆風 · 飛升雷暴",
      "bars": 8,
      "layout": "SPREAD",
      "law": null,
      "tracks": "ASD",
      "drums": "intro",
      "pad": true,
      "deal": {
        "A": [[0], [0], [14], [], [2], [2], [14], []],
        "S": [[8], [8], [8], [14], [14], [], [6], [8]],
        "D": [[14], [], [0], [0], [0], [0], [0], [0]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 疾風",
      "sub": "黑翼撕裂長空 · 怒火飆升",
      "bars": 8,
      "layout": "SPREAD",
      "law": "SEVEN",
      "tracks": "ASD",
      "drums": "verse",
      "pad": true,
      "deal": {
        "A": [[8], [12], [12], [12], [12], [12], [14], [14]],
        "S": [[12], [14], [14], [14], [14], [14], [], [8]],
        "D": [[0], [6], [6], [8], [8], [8], [8], [12]]
      }
    },
    {
      "key": "BUILD1",
      "label": "漸強 · 突破天際",
      "sub": "血色火花 · 風暴吞噬大地",
      "bars": 8,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASD",
      "drums": "build",
      "riser": true,
      "deal": {
        "A": [[14], [], [14], [14], [], [2], [8], [10]],
        "S": [[12], [12], [12], [12], [12], [12], [12], [12]],
        "D": [[], [4], [8], [8], [10], [14], [14], [14]]
      }
    },
    {
      "key": "DROP1",
      "label": "副歌 · 暴風核心",
      "sub": "直衝怒潮 · 閃電撕裂蒼穹",
      "bars": 8,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[], [], [0], [], [0], [], [0], []],
        "S": [[12], [], [12], [], [12], [], [12], []],
        "D": [[14], [], [14], [], [14], [], [14], []],
        "F": [[4], [], [4], [], [8], [], [4], []]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏 · 虛空神殿",
      "sub": "高空喘息 · 焚毀一切聖地",
      "bars": 10,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "none",
      "pad": true,
      "deal": {
        "A": [[6], [6], [12], [12], [14], [14], [14], [], [6], [6]],
        "S": [[0], [], [6], [14], [], [12], [12], [12], [12], [14]],
        "D": [[8], [14], [], [6], [10], [10], [10], [], [0], [4]]
      }
    },
    {
      "key": "CLIMAX",
      "label": "終局 · 極限轟炸",
      "sub": "狂暴音速之刃 · 撕裂大氣層",
      "bars": 14,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[], [], [0], [], [0], [], [0], [], [0], [], [0], [], [0], []],
        "S": [[14], [], [12], [], [12], [], [12], [], [14], [], [12], [], [12], []],
        "D": [[12], [], [14], [], [14], [], [14], [], [12], [], [14], [], [14], []],
        "F": [[8], [], [8], [], [6], [], [8], [], [], [], [10], [], [6], []]
      }
    },
    {
      "key": "FINAL",
      "label": "終章 · 雷霆萬鈞",
      "sub": "風暴最後的怒吼 · 一切歸於寂靜",
      "bars": 9,
      "layout": "CONVERGE",
      "law": "STAR",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0], [], [0], [], [0], [], [0], [], [0]],
        "S": [[12], [], [12], [], [12], [], [12], [], [12]],
        "D": [[14], [], [14], [], [14], [], [14], [], [14]],
        "F": [[10], [], [10], [], [8], [], [8], [], [6]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 衝破風暴",
      "sub": "雷暴終點 · 永遠飛升",
      "bars": 2,
      "layout": "STAGGER",
      "law": null,
      "tracks": "ASD",
      "drums": "outro",
      "deal": {
        "A": [[2], [4]],
        "S": [[12], [12]],
        "D": [[14], [14]]
      }
    }
  ]
};
