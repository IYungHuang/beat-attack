# 架構評估與 Flutter 移植建議（Steam ＋ Google Play）

> 評估基準：`main` @ `6d065bd`（2026-10-20）。前提：未來移植到 Flutter，上架 Steam（PC／Steam Deck）與 Google Play（Android）。
> 本文件只做評估與建議，沒有改動程式碼。

## 1. 現況盤點

| 區塊 | 位置 | 行數 | 可攜性（移到 Dart 的難度） |
| --- | --- | --- | --- |
| 遊戲本體：HTML＋CSS（約 2,300 行）＋單一 IIFE 腳本（約 3,600 行） | `index.html` | 6,500 | **低**：規則、狀態、DOM、音訊、教學全混在同一個閉包 |
| 純邏輯模組（UMD，`window.BA`） | `src/config.js` `deal.js` `judge.js` `layers.js` `feedback.js` `chart.js` `music.js` | 約 650 | **高**：無 DOM，可近乎逐行翻成 Dart |
| 圖像生成（SVG 字串） | `src/art.js` `art-neon.js` `cover.js` | 約 860 | 中：可用 `flutter_svg` 或改寫成 `CustomPainter` |
| 3D 背景（Three.js） | `src/bg3d.js` `bgWhite.js` `holoAd.js` `themeFx.js` | 約 4,300 | **極低**：Flutter 沒有對等的 Three.js |
| 譜面 | `charts/*.js`（`BA.charts[id] = {...}` ＋ `document.write` 載入） | — | 高：內容本身已是 JSON |
| 音訊 | Web Audio 即時合成（鼓、pad、riser、四軌樂器、五個疊層）＋ 部分曲目 mp3 | — | **低**：Flutter 沒有 Web Audio 圖 |
| 測試 | `tests/*.test.mjs`（單元）、`tests/browser/*.mjs`（Playwright，靠剝掉 IIFE 取全域） | — | 單元測試的「資料」可重用，瀏覽器測試不能 |
| 模擬器 | `tools/sim-nova.mjs`（**複製**了 index.html 的規則） | 520 | 搬遷時應改為直接使用核心引擎 |

### 做得好的地方（移植時要保留）

1. **以音訊時鐘為主時鐘**：`scheduler()` 以 `audio.ctx.currentTime` 做 120 ms lookahead 排程、事件佇列由 `frame()` 消化——這正是節奏遊戲該有的模型，Flutter 版要照搬這個思路。
2. **可重現的發牌**：`BA.createDealer` 用種子（mulberry32）分出 `behave`／`cosmetic` 兩條亂數流，玩家與 NOVA 共用鏡像牌堆，`?seed=` 可重現。這對除錯、平衡模擬、未來的排行榜／重播都很關鍵。
3. **數值集中**：`BA.CONFIG` 一處管所有數值，且有 `sim-nova.mjs` 做平衡模擬與文件依據。
4. **資料驅動**：譜面、回饋矩陣（`BA.FEEDBACK`）、能力卡都是資料表。
5. **測試文化**：有單元測試、黃金音訊測試（`music-golden.mjs`）、完整流程測試。

## 2. 主要問題（依對移植的影響排序）

### P1　遊戲規則與 DOM 綁死在 `index.html`
`slap()`、`hit()`、`mistake()`、`harmony()`、`useAbility()`、`castOnPlayer()`、`applyFx()`、`scheduleStep()`、`rivalTick()` 等**核心規則**直接讀寫 `t.topEl.classList`、`popAt()`、`sfx()`、`$('#…')`。全域可變物件 `state`、`rival`、`tracks`、`profile`、`audio` 被數百處共用。
- 後果：規則無法脫離瀏覽器測試（測試要剝 IIFE），`sim-nova.mjs` 只能**複製**一份規則，兩邊已有漂移風險；移植到 Flutter 時等於要「邊讀 DOM 程式邊猜規則」。
- 這是移植前**最該先解決**的一件事。

### P2　音訊策略與 Flutter 不相容
即時合成依賴 Web Audio 節點圖（OscillatorNode、BiquadFilter、GainNode 包絡）。Flutter 沒有等價 API；要在 Dart 重寫合成器，成本高且 Android 上效能、延遲難保證。另外：
- 文件（`HANDOFF.md`「音樂全是即時合成，沒有音檔」）與現況（`assets/music/*.mp3`、譜面有 `audio`／`offset`）已不一致，需要先定案「最終版用真音檔還是合成」。
- Android 的輸出延遲依機型落在數十到上百毫秒，目前判定窗口雖寬（960／1920 ms），但音畫同步與「拍下的音效回饋」仍需要**延遲校正**機制，目前沒有。

### P3　視覺高度依賴 Web 專屬技術
牌桌用 CSS 3D transform（`#camera` 的 `rotateX/rotateY`）、牌面是 DOM＋CSS class 動畫、背景是約 4,300 行 Three.js（含自訂 shader、GLB 模型）。這些在 Flutter 都要重做，其中 3D 背景是最大的單項成本。

### P4　平台化缺口
- **存檔**：`localStorage` 單鍵、無版本號與遷移（靠 `Object.assign(freshProfile(), …)`），沒有雲端存檔。
- **字串**：UI 文字全部寫死在 HTML／JS（中文），無 i18n；Steam／Google Play 上架通常至少需要英文。
- **輸入**：鍵盤 A/S/D/F／Q/W/E／Space 與 pointer 直接綁在函式上，沒有「動作（action）層」，難以加手把（Steam Deck／Steam Input）與觸控佈局。
- **亂數**：`index.html` 與 `src/` 仍有 35 處 `Math.random()`；部分影響玩法（如 `drawOptions` 抽卡、教學），應與表演用亂數分開並納入種子。

### P5　維護性小問題
- `vendor/three.min.js` 與 `package.json` 的 `three` 依賴重複。
- 譜面的 `audio`／`offset` 在頂層與 `meta` 各寫一次。
- `HANDOFF.md`、`README.md` 的行數與「無音檔」描述已過時。
- 譜面用 `.js` ＋ `document.write` 只是為了 `file://`；Flutter 會改用 asset 讀 JSON，現在就可以先轉。

## 3. 建議的目標架構（JS 版先做，Flutter 版直接對照）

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
                               │ 訂閱事件
┌─────────────────────────────── 表現層 ──────────────────────────────────┐
│ 牌桌渲染   回饋（FEEDBACK 表 → 粒子／閃光／音效）   HUD   背景主題   教學腳本 │
└──────────────────────────────────────────────────────────────────────────┘
```

原則：
- **核心引擎不知道時間從哪來**：一律由呼叫端傳入音訊時間，便於測試、模擬、重播。
- **引擎只產生事件，不呼叫 UI**：`popAt`／`sfx`／`fireFeedback` 都改成表現層訂閱 `GameEvent`。
- **玩家與 NOVA 用同一個 `SideState` 結構**：目前 `state` 與 `rival` 欄位不對稱，規則也寫了兩遍。
- **教學改為資料腳本**＋引擎的「受控模式」，不要再直接改牌桌 DOM。

## 4. 分階段路線圖

### 階段 0　在 JS 版內重構（不改玩法，最划算）
1. **抽出核心引擎** `src/engine/`：把 §2 P1 列出的函式搬出 `index.html`，改成「狀態＋事件」；`index.html` 只做渲染與輸入。
2. **讓 `sim-nova.mjs` 直接使用引擎**，刪除複製的規則（同時消除漂移風險）。
3. **建立跨語言一致性測試資料**：用 JS 引擎輸出「黃金向量」JSON（給定 seed＋譜面＋輸入序列 → 每步發牌、判定、分數、NOVA 行為）。之後 Dart 版跑同一組資料必須逐筆一致——這是移植正確性的唯一可靠保證。
4. **譜面改成 `.json`**（保留 `.js` 包裝或用 dev-server 載入），合併重複的 `audio`／`offset`。
5. **存檔加 `version` 欄位與遷移函式**；**字串抽成語系表**（`locales/zh-TW.json`）。
6. **輸入動作層**：`LANE_0..3`、`ABILITY_0..2`、`HARMONY`、`PAUSE`，鍵盤／觸控／手把各自映射。
7. **把玩法用 `Math.random()` 全部換成種子亂數**。

### 階段 1　先驗證最大風險：Flutter 音訊 Spike（1–2 週）
在動手寫畫面前，先用一個最小 Flutter 專案驗證：
- 以 **`flutter_soloud`**（SoLoud，C++ 低延遲引擎，適合遊戲）播放 5 條疊層 stem，同步開始、獨立調 gain 淡入淡出；`just_audio`／`audioplayers` 不適合做樣本級同步。
- 能否取得可靠的**播放位置作為主時鐘**（取代 `AudioContext.currentTime`），以及在中低階 Android 上的漂移與延遲。
- **合成音的去路**：建議把現有合成器用 `OfflineAudioContext` **離線渲染成 stem 音檔**（每首曲 × 5 疊層＋鼓／pad），Flutter 端只做播放與混音。這樣能保留現在的聲音，又避開在 Dart 重寫合成器。牌被拍下的即時音效用短樣本即可。
- 驗證結果決定是否需要加「音訊延遲校正」畫面（建議無論如何都做，Android 必備）。

### 階段 2　Dart 核心引擎（純 Dart package）
- 依階段 0 的引擎逐檔翻譯：`config` → `deal`（mulberry32 要注意 Dart 整數是 64 位，需以 `& 0xFFFFFFFF` 模擬 32 位運算）→ `chart` → `judge`／`layers`／`feedback` → 規則 → NOVA。
- 用階段 0 的黃金向量做 `dart test`，全部一致才進入下一階段。
- 這個 package 不依賴 Flutter，也能在 CLI 跑平衡模擬。

### 階段 3　Flutter 表現層
- **選單、構築、商城、結算**：一般 Flutter widget 即可。
- **對戰畫面**：建議 **Flame**（遊戲迴圈、粒子、輸入）或自訂 `CustomPainter`＋`Ticker`。牌桌的透視感可用 `Transform` 的 `Matrix4..setEntry(3, 2, …)` 重現 CSS 3D。
- **牌面與封面**：`art.js`／`cover.js` 產生的 SVG 字串可先用 `flutter_svg` 直接顯示，效能不足再改 `CustomPainter` 或預先轉 PNG。
- **3D 背景（最大成本，建議降級處理）**：
  1. 首選：用現有 Three.js 場景**預錄成循環影片或序列圖**，再疊少量 Flutter 動態元素（脈衝、視差）；
  2. 次選：用 Flutter `FragmentProgram`（GLSL fragment shader）重做天空、霧、掃描線等 2.5D 效果；
  3. `flutter_scene`（Impeller 3D）仍屬實驗性，不建議作為上架版本的依賴。
  Android 上應預設低畫質（現在 `bg3d.js` 在行動裝置也已在降級，方向正確）。

### 階段 4　平台整合與上架
**Steam（Windows 優先，Linux 對應 Steam Deck）**
- Flutter 桌面版穩定；Steamworks 透過 Dart FFI 綁 `steam_api`（社群套件如 `steamworks`，成熟度需實測，必要時自寫少量 FFI）。
- 功能：成就、Steam Cloud（存檔檔案化即可對接）、Steam Input（依賴階段 0 的動作層）、排行榜（依賴種子可重現）。
- Steam Deck：1280×800、手把全程可操作、文字大小可讀——目前 UI 以滑鼠／鍵盤為主，需規劃手把焦點導覽。
- 鍵盤在 PC 版的延遲比觸控低，判定窗口可依平台微調（`BA.CONFIG` 已集中，容易做）。

**Google Play**
- 以 AAB 上傳、符合當年度 target SDK 規定；音樂資產目前約 37 MB，在限制內，但若 stem 化後增加，考慮 Play Asset Delivery。
- 存檔：Play Games Services 的 Saved Games（或自建帳號同步）。
- 若商城未來涉及真錢購買，必須走 Google Play Billing；目前金幣是遊戲內貨幣，維持「無真錢」最省事。
- 觸控：4 軌＋3 能力＋共鳴 的按鍵佈局需要重新設計（小螢幕、拇指熱區），並處理多指同時按下。

**兩邊共同**
- **音樂授權**：`assets/music`、`assets/bgm` 的 mp3 若非自製，商業上架前必須確認授權。
- 隱私權政策（Google Play 必備）、分級問卷、商店頁素材與預告片（`tools/record-demo.mjs` 可延伸使用）。
- 當機回報與遙測（例如 Sentry；Android 可用 Play Console Vitals）。

## 5. 一個值得先討論的替代方案

現有程式碼極度依賴 Web（CSS 3D、Three.js、Web Audio），而 Flutter 等於重寫表現層與音訊層。若目標只是「上架 Steam 與 Google Play」，**用 Web 包殼**（Steam：Electron／Tauri／NW.js；Android：Capacitor／TWA）可以保留現有約 90% 程式碼，數週內就能上架驗證市場。代價是 Android 的 WebView 效能與音訊延遲較難控制、包體較大。

建議：**無論選哪條路，階段 0 都要做**——它同時讓 Web 包殼版更穩，也讓日後的 Flutter 移植成本大幅下降。可先以 Web 包殼上架 Steam 搶時間，同時進行 Flutter 版的階段 1–2，用音訊 spike 結果決定 Android 版要不要等 Flutter。

## 6. 立即可做的待辦（依優先序）

| # | 項目 | 理由 |
| --- | --- | --- |
| 1 | 定案音訊策略（合成 vs 音檔 vs 離線渲染 stem），並更新 `HANDOFF.md` | 影響所有平台的工作量，文件已與現況不符 |
| 2 | 抽出 `src/engine/`（規則＋狀態＋事件），`sim-nova.mjs` 改用它 | 移植前提；消除規則複製 |
| 3 | 產出跨語言黃金向量測試資料 | 保證 Dart 版玩法與 JS 版一致 |
| 4 | 譜面轉 JSON、存檔加版本、字串抽語系表、輸入動作層 | 都是 Flutter 版可直接沿用的資料／介面 |
| 5 | Flutter 音訊 spike（`flutter_soloud`，Android 中階機實測） | 最大技術風險，越早驗證越好 |
| 6 | 確認音樂素材授權 | 上架硬性門檻 |
