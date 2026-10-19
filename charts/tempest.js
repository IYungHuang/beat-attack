// Beat Attack 譜面（純資料）：tempest
BA.charts["tempest"] = {
  "id": "tempest",
  "bpm": 180,
  "audio": "assets/music/tempest.mp3",
  "offset": 0.067,
  "meta": {
    "title": "暴風堡壘",
    "difficulty": 5,
    "theme": {
      "primary": "#06b6d4",
      "secondary": "#ec4899",
      "motif": "bolt"
    },
    "goal": {
      "score": 20000,
      "harmonies": 6
    },
    "audio": "assets/music/tempest.mp3",
    "offset": 0.067,
    "preview": {
      "startBar": 32,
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
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[]]
      }
    },
    {
      "key": "VERSE1",
      "label": "主歌 · 疾風",
      "sub": "黑翼撕裂長空 · 怒火飆升",
      "bars": 16,
      "layout": "SPREAD",
      "law": "SEVEN",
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
        "A": [[0, 4, 8, 12]],
        "S": [[2, 6, 10, 14]],
        "D": [[0, 8]]
      }
    },
    {
      "key": "DROP1",
      "label": "副歌 · 暴風核心",
      "sub": "直衝怒潮 · 閃電撕裂蒼穹",
      "bars": 12,
      "layout": "FOUR",
      "law": "PAIR10",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0, 8]],
        "S": [[4, 12]],
        "D": [[2, 10]],
        "F": [[6, 14]]
      }
    },
    {
      "key": "BRIDGE",
      "label": "間奏 · 虛空神殿",
      "sub": "高空喘息 · 焚毀一切聖地",
      "bars": 8,
      "layout": "DRIFT",
      "law": null,
      "tracks": "ASD",
      "drums": "none",
      "pad": true,
      "deal": {
        "A": [[0]],
        "S": [[8]],
        "D": [[]]
      }
    },
    {
      "key": "CLIMAX",
      "label": "終局 · 極限轟炸",
      "sub": "狂暴音速之刃 · 撕裂大氣層",
      "bars": 12,
      "layout": "FOUR",
      "law": "THREE",
      "tracks": "ASDF",
      "drums": "drop",
      "link": true,
      "specials": true,
      "hex": true,
      "deal": {
        "A": [[0, 6, 12]],
        "S": [[2, 8, 14]],
        "D": [[4, 10]],
        "F": [[0, 8]]
      }
    },
    {
      "key": "OUTRO",
      "label": "尾奏 · 衝破風暴",
      "sub": "雷暴終點 · 永遠飛升",
      "bars": 4,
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
