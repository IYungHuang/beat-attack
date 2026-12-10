# 交接：開場音效（2026-12-10）

接手者先讀：`docs/handoff-successor.md`、本文件、`docs/design/opening-comic-script.md` 最後一節「2026-12-10 鏡頭節奏定案」。
對製作人一律用**繁體中文白話**回覆（含提問與摘要）。

## 現況

- 開場鏡頭節奏已定案，腳本已合併主線（#256）；阿哲頭像已合併（#257）。
- 試作在分支 **`spike/opening-camera`**（已推送 origin；本機工作樹 `.claude/worktrees/umbra-pulse-font-specimen`）。檔案在 `prototypes/opening-camera/`：
  - `index.html`：整段時間表與鏡頭（`run()` 裡用 `later(秒, fn)` 排事件；`?from=秒數` 可跳到該處，已過去的事件會依時間順序補放）
  - `rec.mjs`：錄影腳本（只錄畫面、不錄聲音），用法寫在檔頭
  - 圖與短片：`room.jpg`／`room-empty.jpg`／`paper-cut.webp`／`clip-*.mp4`（短片都已去掉音軌）
- 試作分支**只作參考，不併入主線**。正式開場 `#introComic` 另開分支實作（還沒做）。
- **音效完全還沒動。** 本文件是調查結果與接下來的做法。

## 調查結果

1. **生成短片自帶的音軌不能用**（`gemini-api analyze` 分析過）：轉螺絲起子那段聽起來像敲鍵盤＋一聲嘆氣；拿耳機那段開頭混進一小段音樂。和畫面動作對不上。
2. **遊戲現有音效全是程式即時合成**：`index.html` 的 `function sfx(type, arg)`（約第 7519 行），用 `tone()`、`noiseHit()`、`audio.noise` 緩衝、`env()` 包絡，接到 `audio.master`。沒有音效檔、沒有授權問題。開場音效建議沿用同一套寫法。
3. **可用的生成工具**（`/Users/appgongyong/.local/bin/gemini-api`）：
   - `tts`：文字轉語音，`--style` 給語氣、`--voice-prompt` 描述聲線、`--language zh-TW`；輸出 24 kHz 單聲道 WAV
   - `voices create`：自訂聲線（可固定角色聲音重複使用）
   - `music`：配樂（lyria）
   - **沒有**專門生成音效的工具
4. `assets/bgm/` 已有氛圍音（`abyssal-ambient-*`、`neural-void-*` 等），可評估能否當底噪床，但風格偏太空，未必合工作室。

## 建議的聲音清單（已給製作人看過，未定案）

| 段落（試作秒數） | 聲音 | 做法 |
|---|---|---|
| 全程 | 工作室底噪：低頻嗡聲、細微電器聲 | 程式合成 |
| 拿起報紙 1.6～3.2／放下 46.9～48.4 | 紙張沙沙聲 | 程式合成（濾波雜訊） |
| 停電 19.0～26.3 | 林微電台播報＋收音機雜訊 | 語音＋收音機濾波（帶通約 300–3000 Hz、輕微失真） |
| 約 44.9 | 阿哲畫面外：「ㄟ，新來的。」 | 語音（離得稍遠、帶點房間殘響） |
| 動作一 46.9～約 53.4 | 螺絲起子細碎喀喀聲 | 程式合成 |
| 動作二 約 53.4～61.4 | 起子丟在桌上、耳機線摩擦 | 程式合成 |
| 對話 61.4～ | 林微從耳機傳出的聲音 | 語音＋耳機濾波 |
| 背景 | 很低的氛圍音床（可不做） | `music` 生成或沿用 `assets/bgm` |

小滿、老周的話是印在報上的，**只留字幕、不配音**。

## 待製作人決定（接手第一件事就問）

- **語音定案（2026-12-10 製作人）**：開場 8 句全配（林微 3 句、阿哲 3 句、小滿 1 句、老周 1 句），由製作人以 Google AI Studio Generate Speech 生成乾淨人聲，濾波與空間效果由 Web Audio 處理（收音機／記憶回音／對面桌／耳機貼耳）。

## 角色聲線設定（Google AI Studio Generate Speech）

### 林微（Lin Wei）
- **Speaker**：`Despina`
- **Style instructions**：`Energetic, natural, witty Taiwanese Radio speaker speaking Mandarin at a brisk, clear, engaging pace.`
- **音檔**（`prototypes/opening-camera/audio/`）：
  - `linwei-01-blackout.wav`（6.29s）
  - `linwei-02-flour.wav`（2.16s）
  - `linwei-03-welcome.wav`（2.79s）

### 阿哲（Azhe）
- **Speaker**：`Gero`
- **Style instructions**：`natural Taiwanese worker speaking Mandarin at a engaging pace`
- **音檔**（`prototypes/opening-camera/audio/`）：
  - `azhe-01-hey.wav`（2.63s）
  - `azhe-02-headphones.wav`（5.28s）
  - `azhe-03-card.wav`（3.20s）

### 小滿（Xiaoman）
- **Speaker**：`Sulafat`
- **Style instructions**：`Warm, earnest, down-to-earth young Taiwanese woman speaking Mandarin softly with quiet concern and natural rural sincerity, at a gentle, unhurried pace.`
- **音檔**（`prototypes/opening-camera/audio/`）：
  - `xiaoman-01-wheat.wav`（6.73s）

### 老周（Old Zhou）
- **Speaker**：`Koda`
- **Style instructions**：`Calm, weathered, low-voiced middle-old-aged Taiwanese man speaking Mandarin with dry, understated irony and weary authority, at a measured, deliberate pace.`
- **音檔**（`prototypes/opening-camera/audio/`）：
  - `laozhou-01-curve.wav`（5.31s）

## 建議做法

1. 在 `spike/opening-camera` 上做（試作改得快，不動遊戲本體）。
2. 在試作 `index.html` 加一個小音效模組：`AudioContext`＋仿 `sfx()` 的合成函式；在 `run()` 的時間表上用 `later()` 掛點（紙聲、喀喀聲、丟起子、耳機線）。語音用 `<audio>` 或解碼成 buffer，經濾波器鏈播出。
3. **自動播放限制**：瀏覽器要使用者點一下才能出聲。試作加一個「點擊開始」畫面（正式開場本來就由玩家操作進入，不成問題）。
4. **給製作人試聽**：`rec.mjs` 不錄聲音。建議把聲音時間表寫成資料，用 `OfflineAudioContext` 按同一份時間表離線算成 WAV，再用 ffmpeg 和錄好的畫面合成一支有聲影片（`-i video.mp4 -i sound.wav -c:v copy -c:a aac -shortest`）。或者請製作人直接用 Chrome 開 `http://localhost:8010/prototypes/opening-camera/index.html`（開發伺服器：`.claude/launch.json` 的 `font-specimen`，8010 埠）。
5. 林微、阿哲若要配音，用 `voices create` 先做固定聲線再 `tts`，避免每句聲音不一樣。台詞文字以腳本文件為準（「一曲」相關的設定不能出現在台詞裡）。

## 規則與地雷

- **音效要輕**：製作人不喜歡大聲或干擾的音效（落牌音事件，見記憶 hit-sfx-not-wanted-loud）。所有音效壓低，不要蓋過畫面與語音。
- 開場相關文字（含字幕）正式實作時要走 `BA.t()`，四語（zh-TW、zh-CN、en、fr），英法名 Azhe／Old Zhou／Xiaoman／Lin Wei。語音目前只做中文；其他語言是否配音之後再定。
- 紅線：不超過 M1、不露玩家的臉、不確認或否認神諭、戴森環是繞太陽的格柵帶、地球天空暗橙、貴族不出現。
- 不動 `src/engine/`、`src/config.js`。推送、開 PR、合併都要等製作人說。新功能新分支。
- 本機坑：工作樹隔離會拒絕複合 git 指令（拆成單一指令）；zsh 不切未加引號的變數；heredoc 用 `<<'EOF'`；`/usr/bin/python3` 沒有 Pillow（要的話在暫存區建 venv）；`gemini-api video` 輪詢若遇 GOAWAY 斷線，用 `gemini-api video --resume <id>` 接回。
