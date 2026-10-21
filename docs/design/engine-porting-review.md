# 架構評估與引擎選型（Steam ＋ Google Play）

> 評估基準：`main` @ `6d065bd`（2026-10-20）。目標：從瀏覽器原型移植成可上架 Steam（PC／Steam Deck）與 Google Play（Android）的版本。
> 結論：**以 Godot 4 為主要移植目標**；若要最快上架，Steam 可先以網頁版包殼出貨。本文件只做評估與建議，沒有改動程式碼。

## 1. 現況盤點

| 區塊 | 位置 | 行數 | 移植難度 |
| --- | --- | --- | --- |
| 遊戲本體：HTML＋CSS（約 2,300 行）＋單一 IIFE 腳本（約 3,600 行） | `index.html` | 6,500 | **高**：規則、狀態、DOM、音訊、教學全混在同一個閉包 |
| 純邏輯模組（UMD，`window.BA`） | `src/config.js` `deal.js` `judge.js` `layers.js` `feedback.js` `chart.js` `music.js` | 約 650 | **低**：無 DOM，可近乎逐行翻成 GDScript／C# |
| 圖像生成（SVG 字串） | `src/art.js` `art-neon.js` `cover.js` | 約 860 | 中：可預先輸出成 SVG／PNG 匯入，或改用 `_draw()` 重畫 |
| 3D 背景（Three.js） | `src/bg3d.js` `bgWhite.js` `holoAd.js` `themeFx.js` | 約 4,300 | 中：Godot 有內建 3D，GLB 模型可直接匯入，但場景與 shader 要重建 |
| 譜面 | `charts/*.js`（`BA.charts[id] = {...}` ＋ `document.write` 載入） | — | 低：內容本身已是 JSON |
| 音訊 | Web Audio 即時合成（鼓、pad、riser、四軌樂器、五個疊層）＋部分曲目 mp3 | — | **高**：其他引擎沒有 Web Audio 節點圖 |
| 測試 | `tests/*.test.mjs`（單元）、`tests/browser/*.mjs`（Playwright，靠剝掉 IIFE 取全域） | — | 單元測試的「資料」可重用，瀏覽器測試不能 |
| 模擬器 | `tools/sim-nova.mjs`（**複製**了 `index.html` 的規則） | 520 | 應改為直接使用核心引擎 |

### 做得好的地方（移植時要保留）

1. **以音訊時鐘為主時鐘**：`scheduler()` 以 `audio.ctx.currentTime` 做 120 ms lookahead 排程、事件佇列由 `frame()` 消化——這是節奏遊戲該有的模型，任何引擎都要照搬這個思路。
2. **可重現的發牌**：`BA.createDealer` 用種子（mulberry32）分出 `behave`／`cosmetic` 兩條亂數流，玩家與 NOVA 共用鏡像牌堆，`?seed=` 可重現。這對除錯、平衡模擬、未來的排行榜／重播都很關鍵。
3. **數值集中**：`BA.CONFIG` 一處管所有數值，且有 `sim-nova.mjs` 做平衡模擬與文件依據。
4. **資料驅動**：譜面、回饋矩陣（`BA.FEEDBACK`）、能力卡都是資料表。
5. **測試文化**：有單元測試、黃金音訊測試（`music-golden.mjs`）、完整流程測試。

## 2. 主要問題（依對移植的影響排序）

### P1　遊戲規則與 DOM 綁死在 `index.html`
`slap()`、`hit()`、`mistake()`、`harmony()`、`useAbility()`、`castOnPlayer()`、`applyFx()`、`scheduleStep()`、`rivalTick()` 等**核心規則**直接讀寫 `t.topEl.classList`、`popAt()`、`sfx()`、`$('#…')`。全域可變物件 `state`、`rival`、`tracks`、`profile`、`audio` 被數百處共用。
- 後果：規則無法脫離瀏覽器測試（測試要剝 IIFE），`sim-nova.mjs` 只能**複製**一份規則，兩邊已有漂移風險；移植時等於要「邊讀 DOM 程式邊猜規則」。
- 這是移植前**最該先解決**的一件事，與選哪個引擎無關。

### P2　音訊策略未定案，且即時合成無法直接移植
即時合成依賴 Web Audio 節點圖（OscillatorNode、BiquadFilter、GainNode 包絡），其他引擎都沒有等價物。另外：
- 文件（`HANDOFF.md`「音樂全是即時合成，沒有音檔」）與現況（`assets/music/*.mp3`、譜面有 `audio`／`offset`）已不一致，需要先定案「最終版用真音檔還是合成」。
- Android 的輸出延遲依機型落在數十到上百毫秒，目前判定窗口雖寬（960／1920 ms），但音畫同步與拍擊音效回饋仍需要**延遲校正**機制，目前沒有。

### P3　視覺高度依賴 Web 專屬技術
牌桌用 CSS 3D transform（`#camera` 的 `rotateX/rotateY`）、牌面是 DOM＋CSS class 動畫、背景是約 4,300 行 Three.js（含自訂 shader、GLB 模型）。換引擎都要重做表現層。

### P4　平台化缺口
- **存檔**：`localStorage` 單鍵、無版本號與遷移（靠 `Object.assign(freshProfile(), …)`），沒有雲端存檔。
- **字串**：UI 文字全部寫死在 HTML／JS（中文），無 i18n；Steam／Google Play 上架通常至少需要英文。
- **輸入**：鍵盤 A/S/D/F／Q/W/E／Space 與 pointer 直接綁在函式上，沒有「動作（action）層」，難以加手把（Steam Deck）與觸控佈局。
- **亂數**：`index.html` 與 `src/` 仍有 35 處 `Math.random()`；部分影響玩法（如 `drawOptions` 抽卡、教學），應與表演用亂數分開並納入種子。

### P5　維護性小問題
- `vendor/three.min.js` 與 `package.json` 的 `three` 依賴重複。
- 譜面的 `audio`／`offset` 在頂層與 `meta` 各寫一次。
- `HANDOFF.md`、`README.md` 的行數與「無音檔」描述已過時。
- 譜面用 `.js` ＋ `document.write` 只是為了 `file://`；換引擎後改讀 JSON，現在就可以先轉。

## 3. 引擎選型

### 評估重點
這款遊戲最吃重的是：**精準的音訊時鐘與分層混音**、**3D 背景與特效**、**同時支援鍵盤／手把／觸控**、**Steam 整合**。選單、商城等一般介面反而是次要。

| | **Godot 4** | **網頁版包殼**（Steam：Electron／Tauri；Android：Capacitor） | **Unity** | **Flutter** |
| --- | --- | --- | --- | --- |
| 現有程式碼沿用 | 低（重寫），但 `src/` 邏輯好翻譯 | **很高（約九成）** | 低（重寫） | 低（重寫） |
| 3D 背景 | **內建 3D**，現有 `.glb` 可直接匯入，shader 語法接近 GLSL | 照用 Three.js | 很強 | 弱（`flutter_scene` 仍屬實驗性） |
| 節奏遊戲音訊 | 官方文件有音畫同步做法（`AudioServer` 混音時間＋輸出延遲補償）；Audio Bus 可做分層音量 | Web Audio 照用；Android WebView 延遲較難控制 | 最成熟（`AudioSettings.dspTime`），大量節奏遊戲先例 | 依賴第三方套件（如 `flutter_soloud`） |
| Steam 整合 | **GodotSteam**，成熟常用 | steamworks.js 等，成熟 | Steamworks.NET，成熟 | 社群 FFI 套件，成熟度不確定 |
| Steam Deck | Linux 原生匯出，手把支援好 | 可，手把需自行處理 | 好 | 可 |
| Android | 可；音訊延遲需實測 | WebView 效能與延遲是風險 | 最成熟 | 可 |
| 授權／費用 | **MIT 開源，免費、不抽成** | 免費 | 有營收門檻的訂閱制，曾有授權條款爭議 | 免費 |
| 學習成本 | GDScript 類 Python，易上手；可選 C# | **幾乎為零** | C#，引擎龐大 | Dart |
| 網頁版保留 | 可匯出 Web | 本來就是 | 可匯出 WebGL | 可匯出 Web |

### 結論
- **Flutter 不建議**：它是 App 介面框架，這個專案的難點（音訊同步、3D、遊戲迴圈）都不在它的強項。
- **Godot 4 為主要移植目標**：真正的遊戲引擎，3D／粒子／shader／輸入映射內建；現有 GLB 模型可沿用，3D 背景能「重建」而非降級；GodotSteam 讓成就、雲端存檔整合省力；完全免費、無授權風險；仍可匯出網頁版保留瀏覽器試玩。
- **Unity 為備案**：若 Godot 在 Android 的音訊延遲實測不達標，Unity 是 Android 節奏遊戲最成熟的選擇。
- **網頁版包殼為「搶時間」選項**：Steam（PC）上網頁技術的效能與延遲都沒問題，可在 Godot 版完成前先上架驗證市場；Android 版則等 Godot 版。

## 4. 目標架構（JS 版先做，Godot 版直接對照）

```
┌───────────────────────────── 平台層 ─────────────────────────────┐
│ Storage（存檔＋版本遷移＋雲端）  Input（動作映射）  Audio（時鐘＋播放）│
│ Platform（Steam 成就／雲端、Play Games）  Locale（i18n）            │
└──────────────────────────────▲───────────────────────────────────┘
                               │ 介面（不依賴實作）
┌──────────────── 核心引擎（純邏輯、無 UI、無音訊、可決定性） ────────────────┐
│ ChartLoader/Validator   Dealer(seed)   Scheduler(step → events)            │
│ MatchState（玩家／NOVA 各一份 SideState）  Rules（slap/harmony/abilities）    │
│ NovaAI(behave rng)   Scoring/Judge   Progression（金幣、卡庫、構築、商城）     │
│ 輸入：engine.input(action, audioTime)   推進：engine.advance(audioTime)       │
│ 輸出：GameEvent 串流（Dealt, Slapped{grade}, Missed, LayerChanged, …）       │
└──────────────────────────────▲─────────────────────────────────────────────┘
                               │ 訂閱事件（Godot：signal）
┌─────────────────────────────── 表現層 ──────────────────────────────────┐
│ 牌桌渲染   回饋（FEEDBACK 表 → 粒子／閃光／音效）   HUD   背景主題   教學腳本 │
└──────────────────────────────────────────────────────────────────────────┘
```

原則：
- **核心引擎不知道時間從哪來**：一律由呼叫端傳入音訊時間，便於測試、模擬、重播。
- **引擎只產生事件，不呼叫 UI**：`popAt`／`sfx`／`fireFeedback` 都改成表現層訂閱 `GameEvent`。在 Godot 中，核心引擎是不繼承 `Node` 的純類別（`RefCounted`），事件以 signal 轉發給場景。
- **玩家與 NOVA 用同一個 `SideState` 結構**：目前 `state` 與 `rival` 欄位不對稱，規則也寫了兩遍。
- **教學改為資料腳本**＋引擎的「受控模式」，不要再直接改牌桌 DOM。

### Godot 專案結構建議

```
project.godot
core/            純邏輯（無 Node 依賴）：config.gd deal.gd judge.gd chart.gd rules.gd nova.gd match_state.gd
platform/        autoload：Save.gd（版本遷移）Audio.gd（主時鐘）Steam.gd（GodotSteam，非 Steam 版為空實作）Locale
scenes/          menu/ song_select/ build/ shop/ match/ results/ tutorial/
fx/              主題背景（dystopia／neon／white）、粒子、shader
data/            charts/*.json  locales/*.csv  abilities.json
assets/          music/ stems/ models/*.glb fonts/（中文字型需自行打包）
tests/           GUT 或 gdUnit4：跑跨語言黃金向量
```

## 5. 分階段路線圖

### 階段 0　在 JS 版內重構（不改玩法，與引擎選擇無關）
1. **抽出核心引擎** `src/engine/`：把 §2 P1 列出的函式搬出 `index.html`，改成「狀態＋事件」；`index.html` 只做渲染與輸入。
2. **讓 `sim-nova.mjs` 直接使用引擎**，刪除複製的規則。
3. **建立跨語言一致性測試資料**：用 JS 引擎輸出「黃金向量」JSON（給定 seed＋譜面＋輸入序列 → 每步發牌、判定、分數、NOVA 行為）。之後 Godot 版跑同一組資料必須逐筆一致——這是移植正確性的唯一可靠保證。
4. **譜面改成 `.json`**，合併重複的 `audio`／`offset`。
5. **存檔加 `version` 欄位與遷移函式**；**字串抽成語系表**（建議直接用 Godot 可讀的 CSV 格式：`key,zh_TW,en`）。
6. **輸入動作層**：`lane_0..3`、`ability_0..2`、`harmony`、`pause`，對應 Godot 的 InputMap；鍵盤／觸控／手把各自映射。
7. **把玩法用 `Math.random()` 全部換成種子亂數**。

### 階段 1　先驗證最大風險：Godot 音訊 Spike（1–2 週）
在動手寫畫面前，先用一個最小 Godot 專案驗證：
- **分層播放**：5 條疊層 stem 用多個 `AudioStreamPlayer` 同時開始（或 `AudioStreamSynchronized`），各自掛 Audio Bus 調音量淡入淡出，確認長時間不漂移。
- **主時鐘**：以 `get_playback_position() + AudioServer.get_time_since_last_mix() - AudioServer.get_output_latency()` 取代 `AudioContext.currentTime`，量測在 Windows、Steam Deck、中階 Android 的穩定度與延遲。
- **合成音的去路**：建議用現有合成器搭配 `OfflineAudioContext` **離線渲染成 stem 音檔**（每首曲 × 5 疊層＋鼓／pad），Godot 端只做播放與混音。這樣保留現在的聲音，又不必重寫合成器。拍擊音效用短樣本（`AudioStreamPolyphonic` 可同時多發）。
- 結果決定：Godot 是否達標（否則評估 Unity），以及延遲校正畫面的設計（建議無論如何都做，Android 必備）。

### 階段 2　核心引擎移植（GDScript 或 C#）
- 依階段 0 的引擎逐檔翻譯：`config` → `deal` → `chart` → `judge`／`layers`／`feedback` → 規則 → NOVA。
- **注意 mulberry32**：GDScript 的 `int` 是 64 位有號整數，32 位乘法與無號右移要以 `& 0xFFFFFFFF` 模擬，否則同一個 seed 會發出不同的牌。
- 用階段 0 的黃金向量跑 GUT／gdUnit4（可在 CI 以 headless Godot 執行），全部一致才進入下一階段。
- 平衡模擬可改在 Godot headless 模式跑，或保留 JS 版 `sim-nova.mjs`（兩者有黃金向量保證一致）。

### 階段 3　Godot 表現層
- **選單、構築、商城、結算**：Control 節點＋Theme 資源；三種主題（dystopia／neon／white）各做一份 Theme。
- **牌桌**：建議直接用 3D（`Camera3D` 透視取代 CSS `rotateX/rotateY`，牌面用 `Sprite3D` 或 `SubViewport` 貼圖），鏡頭偏轉、脈衝縮放等效果會比 CSS 版更自然；也可用 2D＋傾斜投影，視效能而定。
- **牌面與封面**：`art.js`／`cover.js` 產生的 SVG 可用 Node 腳本預先輸出成 SVG／PNG 檔，Godot 匯入為貼圖；動態封面（依曲名、主題色）可改用 `_draw()` 或 shader 生成。
- **3D 背景**：在 Godot 3D 場景重建。現有 `figure-*.glb` 直接匯入；Three.js 的自訂 shader（掃描線、RGB 分離、全息菲涅耳）改寫成 Godot shading language（語法近 GLSL）；雨、霧、粒子用 `GPUParticles3D` 與 `FogVolume`。Android 預設低畫質（沿用現有 `graphicsQuality` 設計）。
- **回饋**：`BA.FEEDBACK` 表轉成資源檔，由一個 Feedback 節點訂閱引擎事件播放粒子／閃光／音效。

### 階段 4　平台整合與上架
**Steam（Windows 優先，Linux 對應 Steam Deck）**
- **GodotSteam**（GDExtension 或預編譯編輯器）：成就、Steam Cloud（存檔檔案化即可對接）、排行榜（依賴種子可重現）、Steam Input（依賴階段 0 的動作層）。
- Steam Deck：1280×800、手把全程可操作（Control 節點的焦點導覽要逐畫面設定）、文字大小可讀。
- 鍵盤延遲比觸控低，判定窗口可依平台微調（`CONFIG` 已集中，容易做）。

**Google Play**
- Godot 匯出 AAB、設定符合當年度 target SDK 規定；音樂資產目前約 37 MB，在限制內，stem 化後若增加，考慮 Play Asset Delivery。
- 存檔：Play Games Services 的 Saved Games（需 Android 外掛）或自建帳號同步。
- 若商城未來涉及真錢購買，必須走 Google Play Billing（Godot 有官方外掛）；目前金幣是遊戲內貨幣，維持「無真錢」最省事。
- 觸控：4 軌＋3 能力＋共鳴的按鍵佈局需重新設計（小螢幕、拇指熱區、多指同時按下）。

**兩邊共同**
- **音樂授權**：`assets/music`、`assets/bgm` 的 mp3 若非自製，商業上架前必須確認授權。
- 隱私權政策（Google Play 必備）、分級問卷、商店頁素材與預告片。
- 當機回報與遙測（例如 Sentry 的 Godot SDK；Android 可用 Play Console Vitals）。

### 選用：Steam 先以網頁版包殼上架
若想在 Godot 版完成前先上架 Steam：用 Electron（或 Tauri）包 `index.html`，以 steamworks.js 接成就與雲端存檔。階段 0 完成後，包殼版會更穩，而且與 Godot 版共用同一組譜面、語系、存檔格式與黃金向量。Android 不建議走包殼（WebView 效能與音訊延遲難控），直接等 Godot 版。

## 6. 立即可做的待辦（依優先序）

| # | 項目 | 理由 |
| --- | --- | --- |
| 1 | 定案音訊策略（合成 vs 音檔 vs 離線渲染 stem），並更新 `HANDOFF.md` | 影響所有平台的工作量，文件已與現況不符 |
| 2 | 抽出 `src/engine/`（規則＋狀態＋事件），`sim-nova.mjs` 改用它 | 移植前提；消除規則複製 |
| 3 | 產出跨語言黃金向量測試資料 | 保證 Godot 版玩法與 JS 版一致 |
| 4 | 譜面轉 JSON、存檔加版本、字串抽語系表（CSV）、輸入動作層 | 都是 Godot 版可直接沿用的資料／介面 |
| 5 | Godot 音訊 spike（分層 stem＋主時鐘，Windows／Steam Deck／中階 Android 實測） | 最大技術風險，也是 Godot vs Unity 的決策點 |
| 6 | 確認音樂素材授權 | 上架硬性門檻 |
