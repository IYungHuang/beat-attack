# Beat Attack! 節拍心臟病

音樂節奏 × 心臟病搶拍原型（目前 v0.4）。不需要建置：用瀏覽器開啟即可遊玩。

## 執行

直接雙擊 `index.html`（用 Chrome 或 Safari 開啟）。需要允許瀏覽器播放聲音；進度存在該瀏覽器的 localStorage。

流程：教學 1 → 教學 2 → 主選單「對戰 NOVA」→ 選曲 → 構築 → 開始對戰 → 結算取卡 → 商城。主選單「卡庫與構築」直接開構築畫面，曲目用上次選的（沒選過則用第一首）。

### 選曲畫面

主選單的「對戰 NOVA」先進選曲畫面，每首曲一張卡片、左右切換（卡片上有封面、標題、星數難度、長度、最高分；背景跟著選中的曲子換色）。

| 操作 | 作用 |
| --- | --- |
| ← → 鍵 | 切換上一首／下一首 |
| 點卡片、或左右箭頭按鈕 | 選取該首（點非選中的卡片會切過去） |
| 手機上左右滑動舞台 | 切換上一首／下一首 |
| Enter | 選這首，進入構築畫面 |
| Esc | 回主選單 |

選定後進構築畫面，標題會顯示「曲目：…」，目標也是該曲的目標；按「開始對戰 NOVA」才會開打。上次選的曲目會被記住。

**最高分**：每首曲目的最高分存在該瀏覽器的 localStorage（鍵名 `beat-attack-proto-v03`，存在 profile 的 `bestScores` 裡，以曲目 id 為鍵）。它只對當下瀏覽器有效，換裝置或清除網站資料就會消失。

### 設定

- **NOVA 難度**：主選單的 NOVA 難度選擇器（easy／normal／hard／hell：簡單／普通／困難／地獄），預設 normal，選擇會存檔。四級的命中率、施法頻率、出手延遲見 [docs/design/balance-v0.4.md](docs/design/balance-v0.4.md)。NOVA 會跟著玩家的時停、超頻、倍速、休止走。
- **色弱友善**：主選單的「色弱友善」切換；開啟後三種牌色各加一種牌框紋路，同色共鳴不必只靠顏色辨識。

### 卡牌與能力圖像設計

遊戲全數採用現代向量插圖與科技卡牌框架（`src/art.js` · `BA.art`），零外部依賴、純向量 SVG 與漸層渲染，`file://` 直開極速載入且無破圖風險：
- **牌面視覺**：科技金屬倒角外框（`.card-frame`）、5 款高精度幾何符號圖騰（`★ ◆ ● ▲ ✚`）、8 款特殊牌專屬發光徽章（能量、連線、換位、×2 加倍等）與陷阱牌動態掃描故障線條。
- **23 張能力卡專屬插畫**（含 3 張常駐卡）：構築卡庫、商城抽卡包與結算三選一均具備專屬向量卡面，並依普通（青藍）、稀有（紫光）、傳說（流金）呈現專屬階梯光暈；底部快捷欄（Q/W/E）同步顯示微縮識別圖標。

### 核心戰術圖解示範

主選單戰術訓練所設有「📐 核心戰術示範」按鈕（教學 1 的步驟 1 亦附有直達連結），點擊後跳出高解析互動戰術圖解彈窗，以遊戲原生向量圖騰與時間階梯圖解，直觀拆解 6 大關鍵機制：
1. **雙生牌**（落牌與底端殘影同數字或同圖騰即拍）
2. **法則牌**（頂部全場法則成立時立即拍，無視殘影）
3. **搶拍判定**（反應 ≤960 ms 觸發 PERFECT ×1.5、≤1920 ms 為 Good，更慢算漏拍；數值以 `src/config.js` 的 `judge` 為準；抓準判定線極速搶拍）
4. **連擊推進**（連續命中維持連擊倍率，蓄滿 GROOVE 能量槽）
5. **跨軌共鳴**（金色電弧連線，三軌數字和 = 10 或同色按 Space 爆發全螢幕共鳴；組合剛換掉或連線剛結束 400ms 內按下仍算）
   - **疊層**（W6e2）：命中累積層計量開啟樂器層；失誤只降一層（STEAL 降兩層），計分連擊仍歸零。
   - **干擾卡**（W6e2）：雙方施法都在下一小節開頭生效，NOVA 會提前 1 拍預告（LOCK 標出目標軌）；FOG／LOCK／FAKE 同時最多 1 個，結束後 16 步免疫。**霧化（W17）**：數字與圖騰模糊到不可辨識，牌面顏色與輪廓保留；低畫質只保留模糊。
   - **新卡**（W10a）：淨化（清除自己的控制＋16 步免疫）、誘餌（吃掉下一張干擾）、反轉（對手軌道左右顛倒 1 小節，按鍵仍跟字母）、竊分（之後 1 小節抽對手得分 30%）；吸收／反射／誘餌一次只能待命一張。
   - **新卡第二批**（W16a）：餘燼（16 步內下一張能力卡半價，最低 8）、充能（16 步內 PERFECT 額外 +3 能量）、預警（32 步內擋下控制效果，不退款）、雜訊（對手一軌 50% 的牌面圖騰顯示錯誤 1 小節，判定仍看真牌）、賭注（16 步內 PERFECT ×1.3／GOOD ×0.5）、終曲（32 步內共鳴 ×1.5、寬限 900 ms、每 2 次共鳴返還 20 能量）。
   - **卡牌成長**（W10b）：能力卡 Lv1–3 與 Lv3 進化分支；出戰格數 3→4（累積 8 勝或收齊 8 種卡）；PvE 依累積勝場分階小幅成長（2／5／8 勝，能量上限、回復、起手能量，最多約 15%），只對 NOVA 生效。
   - **搭檔流明**（W11）：構築頁可裝備 PvE 專用寵物；NOVA 的霧化／鎖軌／偽訊號／反轉／雜訊命中時自動解除 1 個，每場 1 次，不碰節拍、不加分、不給能量。雙人、線上、每日挑戰不套用。
   - **本地雙人**（W8）：主選單「本地雙人對戰」（鍵盤 `2`）。同一副牌比反應與分數、可互放干擾卡；P1 `ASDF／Space／QWE`、P2 `JKL;／Enter／UIO`，也支援手把；左右或上下分割，兩人的數值列與操作列左右對稱；雙人局關閉顆粒、掃描線、雨絲與故障效果；不發獎勵、不寫存檔。
   - **延遲校正**（W6f）：設定 > 音訊主控 >「延遲校正」跟拍按 16 下；值存在本機（localStorage `ba.latencyMs`），只用來扣回按鍵時刻。
6. **陷阱避坑**（辨識帶刺紅斑與 CRT 故障雜訊，冷靜收手不按安全滑過）

彈窗採用固定視窗高度防抖設計，支援箭頭鍵與 Space 逐步導覽、點擊外部或按 `Esc` 隨時關閉。`file://` 本地直接開啟亦可流暢瀏覽。

## 測試與腳本

需要 Node.js 與 `npm install`（只有 Playwright 一個開發依賴）。

```
npm test                 # 單元測試（node --test，tests/*.test.mjs）
npm run test:browser     # 瀏覽器測試（Playwright，執行 tests/browser/*.mjs，除 helpers.mjs）
npm run record:demo      # 以 Playwright 自動化實戰腳本重新錄製 assets/demo.webm
PW_CHROMIUM=/path/to/chrome npm run test:browser   # 指定 Chromium 執行檔（Playwright 瀏覽器版本不符時，W6f）
node tests/browser/full-flow.mjs   # 只跑完整流程；桌機與手機各約 3 分鐘（真實時間打完一場，另外兩首各試跑 20 秒）
BA_GPU=1 node tests/browser/pet-vfx-perf.mjs   # macOS 用 Metal 實機 GPU；預設無頭軟體繪圖下 pet-vfx／pet-vfx-perf 會因幀太慢失敗
BA_SLOW=5 npm run test:browser     # 低幀率環境（無頭＋軟體繪圖，首頁約 7 fps）：「等動畫／載入」類的等待放寬 5 倍；預設 1，一般機器不需要
BA_OUT_DIR=/tmp/shots npm run test:browser   # 截圖與錄影的輸出資料夾；預設 /workspace，沒有就用系統暫存資料夾
```

低幀率環境另外要注意兩件事（雲端 session 實測）：
- 錄影（`card-vfx`、`new-cards`、`skim-hand`）需要 Playwright 找得到支援 VP9 的 ffmpeg；Playwright 1.64 找 `/opt/pw-browsers/ffmpeg-1013/ffmpeg-linux`，環境只裝了舊版 1011（只有 VP8，ffmpeg 一啟動就以 exit 8 結束）。可把該路徑指向系統的 `/usr/bin/ffmpeg`（需有 libvpx-vp9）。這是環境設定，不在 repo 內。
- `full-flow` 在這種環境要跑約 9 分鐘（真實時間打完一場）；跑批次時請把單支測試的上限設在 10 分鐘以上。

NOVA 模擬（W6d 起跑在對局引擎上，規則與遊戲同一份）：

```
node tools/sim-nova.mjs [曲 id] --human [--runs 2000] [--seed N]
  --player-cards none|greedy|smart   # 玩家用卡策略（預設 none）
  --loadout FOG,ABSORB,OVERDRIVE     # 玩家卡組（用卡時預設此組）
  --no-fast                          # 引擎發出全部畫面事件（結果相同，較慢）
  --set hard.skill=0.6  --judge 960,1920  --lat 0.1  --no-lane-gap  --nova-harm-beat 0
```

已移除：`--fair`、不加 `--mirror` 的 v0.5 模式、`--legacy-player`、`--nova-judge`、`--no-nova-late`（最後可用提交 2246fd3）。`--mirror` 仍接受但無作用。

瀏覽器測試用無頭 Chromium 與頁內 bot；整組約 10 分鐘，其中 `full-flow.mjs` 佔大半。

## 編譜工具與譜面

譜面是純資料檔 `charts/<id>.js`（`BA.charts["<id>"] = {...}`），由 `index.html` 載入並逐份驗證，壞譜只會在 console 報錯，不會被使用。

1. 用瀏覽器開啟 `tools/chart-editor.html`（直接開檔案即可）。
2. 選音檔、填 id、BPM 與第一拍偏移（秒）；時間軸會顯示波形與拍線，可按「預覽」搭配節拍點試聽。
3. 新增段落，設定小節數、版型、法則、鼓型與旗標，在各軌格子點出落牌步數（16 分音符）。
4. 畫面上方的錯誤清單要清空才能匯出；按「匯出」會下載 `<id>.js`。
5. 匯出的檔名是 `<id>.js`。要換掉既有曲目時，把檔案覆蓋到 `charts/` 下同名檔案即可；要新增曲目請見下一節。既有譜面可從工具的「匯入既有譜面」載入修改。

工具的「標題」與「難度」欄位在譜面原本沒有 `meta` 時，第一次填入會自動補上預設主題（主色 `#ff3d6e`、副色 `#37e8ff`、紋樣 `pulse`），之後可手改 `charts/<id>.js` 的 `meta.theme`。

目前內建 17 份（清單見 `charts/manifest.js`）：full（霓虹心跳）、night、overclock、redline、echo、goal、tempest、shells、equator、abyssal、neural 共 11 首可在選曲畫面選到；`charts/practice.js`（練習曲）沒有 `meta`，不進選曲畫面，只在教學與練習中使用。

### 加歌詞（聆聽模式）

歌詞只出現在聆聽模式，不進對局。有歌詞的曲目才會分兩欄顯示捲動歌詞，沒有的維持原樣。

最快的做法是用對時工具：`npm run lyrics`，開 http://localhost:8010，選歌、貼上歌詞，邊聽邊按空白鍵標每句開始的時間，按「儲存」就會寫好下面的檔案與清單。工具只在本機執行，不進正式站。

也可以手動新增：

1. 新增 `charts/lyrics/<曲目 id>.js`：

   ```js
   BA.lyrics['kiminokoe'] = String.raw`
   [00:12.50]第一句歌詞
   [00:12.50]同一秒的第二行是翻譯（可省略）
   [00:17.20]第二句歌詞
   [00:40.00]
   [00:52.10][01:40.30]重複的副歌可以寫多個時間
   `;
   ```

2. 在 `charts/lyrics/manifest.js` 的 `BA.lyricsManifest` 列出曲目 id。

時間是這一句開始的秒數，以音檔本身為準，不用加譜面的 offset。只有時間沒有文字表示該句唱完（間奏），畫面顯示 ♪。

### 起音分析工具（mp3 曲照歌對拍）

`tools/audio-onsets.mjs` 用 ffmpeg 解碼譜面指定的 mp3（需先安裝 ffmpeg），量測拍點網格並算出各頻段在每個 16 分音符位置的起音強度，用來定 `offset`／`bpm`、切段落、檢查落牌是否落在真實的重音上：

```
node tools/audio-onsets.mjs <id|音檔路徑> [--bpm 180] [--offset 0.045] [--gap normal|easy|<ms>]
                            [--json out.json] [--clicks out.wav [--metro]] [--suggest [--min-pct 50] [--grid 2] [--link-quiet] [--downbeat-bonus 0.8] [--beat-bonus 0.4] [--card-cost 0.5]]
```

- 輸出：現行與最佳的 offset／bpm 與拍點強度比（正拍平均 ÷ 其他步平均；offset 在 [-拍長/2, +拍長/2) 內搜尋，負值合法）、小節相位候選（四四拍大鼓時差距很小，最後以耳朵確認）、每 8 小節的 BPM 漂移（印首尾偏差與「趨勢漂移」＝高信心窗口（score ≥ 2）偏差對時間做 score 加權線性回歸，斜率×涵蓋時間 > 25 ms 才建議改 bpm；最大偏差與散布只供參考，散布 > 40 ms 提示局部對不齊；高信心窗口不足 2 個時印「無法判斷」）、每小節強度總和（切段落用）、以及 `BA.planDeals` 保留後各軌「落在強起音」的比例（A 用低頻、S／F 用中頻、D 用高頻；強起音＝該頻段全曲每步強度的第 60 百分位以上）、被刪牌比例與最長空窗，以及非連線段的正拍比例（step%4==0）、小節頭比例（第 0、8 步）與 16 步分布。
- **BPM 掃描**：用包絡自相關掃 60–200 BPM，印前 3 名候選並標示與譜面 bpm 的倍數關係（≈ 譜面、2 倍、1/2、3/2、2/3、4/3、3/4）。最高峰不在譜面 bpm ±3% 內（剛好 2 倍或 1/2 只標示不警告），或譜面 bpm 下最佳拍點強度比 < 2，就印出警告（例：abyssal 舊譜寫 136，實際 120——120 下強度比 4.4、136 下 1.3）。
- **時域起音**：以拍長為週期疊合取樣一階差分能量（排除 score < 2 的氛圍窗口），取上升到（底部到峰值）50% 的時刻當時域起音 offset，與「通量最佳 offset」並列；兩者差 > 15 ms 就警告並建議以時域為準、請耳朵確認（sidechain pad 的拍前回彈會讓 log 通量提早，例：abyssal 通量 −0.032、時域 +0.002）。
- `--offset` 可覆寫譜面的 offset 試算；`--gap` 預設 normal（1250 ms＝15 步），統計時與遊戲相同。
- `--suggest` 依各軌頻段，對每軌做一次動態規劃，目標是 Σ(強度 + 小節頭加分 − 每張成本)，印出可貼進譜面的 `deal` 草稿（同軌間隔、共鳴停牌、同小節不同軌不同步已避開；`--link-quiet` 讓 link 段奇數小節整小節留白，給共鳴窗口用；DP 後若空窗超過上限會補牌；空窗跨到 link-quiet 共鳴小節時，只在該小節第 4–6 步補 1 張，不在中段換牌）；草稿要再依樂句手修。`--downbeat-bonus`（預設 0.8）是小節頭（第 0、8 步）的加分，`--beat-bonus`（預設 0.4）是正拍（step%4==0）的加分（兩者疊加，小節頭共 +1.2）；同軌間隔小於 16 步（低 BPM 曲，例如 echo 120、equator 125、shells 90、abyssal 120）時一小節可放多張，間隔 ≥ 16 步則每小節最多一張（link-quiet 小節固定一張）；`--card-cost`（預設 0.5）是每放一張牌的成本，用來避免湊數。舊的逐小節貪婪法在曲速快（同軌間隔接近 16 步）時，落點會單調往小節尾漂，所以改用 DP。
- `--clicks out.wav` 把 mp3 與保留下來的牌各軌不同音高的 click（A 低、S 中、D 高、F 次高）混成 wav，`--metro` 另加每拍節拍器，免開遊戲就能試聽 click 是否落在重音上。
- 只用 Node 內建模組；`tests/onsets.test.mjs` 以 `tests/fixtures/click-120bpm.wav` 驗證（沒有 ffmpeg 時該項自動略過）。

## 新增一首曲子

1. **寫譜面。** 用 `tools/chart-editor.html` 編，或照既有譜面手寫。
2. **存檔。** 存成 `charts/<id>.js`（`id` 與檔名一致，英文小寫，例如 `charts/sunrise.js`）。內容格式是 `BA.charts["<id>"] = { ... };`。
3. **登錄。** 在 `charts/manifest.js` 的 `BA.manifest` 陣列加上檔名，例如 `'sunrise.js'`。清單的順序就是選曲畫面的順序。清單裡的 `practice.js` 沒有 `meta`，不會出現在選曲畫面，只供教學與練習使用。
4. **補 `meta`**（沒有 `meta` 的譜面不會進選曲畫面）：

   | 欄位 | 必填 | 說明 |
   | --- | --- | --- |
   | `title` | 是 | 曲名，顯示在卡片與構築畫面 |
   | `difficulty` | 是 | 整數 1–5，卡片上以星數顯示 |
   | `theme.primary`、`theme.secondary` | 是 | 十六進位色碼，例如 `#6b5bff`，用於背景與卡片 |
   | `theme.motif` | 是 | 紋樣，只能是 `pulse`、`night`、`bolt` 之一 |
   | `goal.score` | 否 | 對戰目標分數（正整數）；沒有則用全域預設（`src/config.js` 的 `goal`，目前分數 2600／共鳴 1；各曲以自己的 `meta.goal` 為準） |
   | `goal.harmonies` | 否 | 跨軌共鳴次數目標（0 以上整數）；同上，沒有則用全域預設 |

   ```js
   BA.charts["sunrise"] = {
     id: "sunrise", bpm: 110,
     meta: { title: "日出", difficulty: 2,
             theme: { primary: "#ffb347", secondary: "#ff3d6e", motif: "bolt" },
             goal: { score: 5000, harmonies: 2 } },
     music: { chords: [[53, 57, 60], [55, 59, 62], [57, 60, 64], [52, 55, 59]],
              roots: [41, 43, 45, 40], scale: [65, 67, 68, 70, 72, 74, 75], kit: "straight" },
     sections: [ /* 同既有譜面 */ ],
   };
   ```

5. **`music`（選填）**：決定這首曲子的合成伴奏，沒有就用預設值。
   - `chords`：4 個和弦，每個是 MIDI 音高陣列。
   - `roots`：4 個根音（MIDI 音高）。
   - `scale`：音階，至少 5 個 0–127 的整數（音高）。
   - `kit`：鼓組，`straight`、`syncopated`、`fourfloor` 之一。
   - 注意：`scale`、`chords`、`roots` 裡的數字都是 MIDI 音高（例如 60 是中央 C），不是音階度數；`motif` 才是「索引」，指向 `scale` 的第幾個音。
   - `motif`（選填）：旋律動機，非空陣列，每個值是 `scale` 的索引（0 到 `scale` 長度減 1 之間的整數）。

封面不需要寫：卡片上的 SVG 封面由 `meta.theme` 與曲名自動產生（`src/cover.js`）。若要用自己的圖，在 `meta.cover` 填圖片網址（或 data URI），載入失敗會退回自動封面。

檢查：`node --test "tests/*.test.mjs"` 會跑譜面驗證（`validateChart`）；`node tests/browser/manifest.mjs` 會確認清單中的每首都能載入並出現在選曲畫面。壞譜不會被選到，console 會報錯。

## 專案結構

| 路徑 | 內容 |
| --- | --- |
| `index.html` | 遊戲本體（畫面、流程、渲染、教學） |
| `src/` | 從單檔拆出的純邏輯模組：`config.js`（數值）、`judge.js`（判定）、`layers.js`（分層音樂）、`feedback.js`（回饋矩陣）、`chart.js`（譜面格式與驗證） |
| `charts/` | 譜面資料 |
| `tools/` | 編譜工具 `chart-editor.html`、NOVA 模擬 `sim-nova.mjs`、節拍音檔產生器 |
| `tests/` | 單元測試與 `tests/browser/` 瀏覽器測試 |
| `docs/` | `progress-report.md` 進度報告；`design/` 設計文件（回饋矩陣、數值與效能、構築演化、音樂需求、v0.4 待辦） |

## 場景事件

對戰 NOVA 與每日挑戰會依主題出現場景事件：霓虹＝跑車撞牌／悍馬燻煙、躁動＝駭客／警察、靜謐＝賜福（賜牌／水晶百合）。設定 → 主題 →「場景事件」可關。測試可用網址 `?scene=neon|dystopia|serene|off` 指定。

## 素材授權

跑車模型「Midnight Predator」— 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面、縮小貼圖並重新置中。

悍馬模型「Shadow Warden」— 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面、縮小貼圖並重新置中。

靜謐背景人形（三款） — 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面並轉為點雲。

警帽模型「Police Cap」 — 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面、修正帽帶文字、縮小貼圖並重新置中。

電腦螢幕模型「Silent Screen」 — 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面、縮小貼圖並重新置中。

駭客面具圖 — 作者：gavin，以 AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）。

水晶百合模型「Crystal Blossom」 — 作者：gavin，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面並轉為點雲。

機械聖心模型「Clockwork Coronary」 — 作者：gavin，以 Meshy AI 生成；本遊戲已減面並將原圖投影為貼圖。

地球心臟模型「Patched Pulse」 — 作者：gavin，以 Meshy AI 生成；本遊戲已減面並將原圖投影為貼圖。

歌曲與歌詞（有完整音檔的曲目） — 作者：gavin，以 Flow Music 生成。

（遊戲內：設定面板底部「素材授權」。）

## 文件

- 進度與後續加強項目：[docs/progress-report.md](docs/progress-report.md)
- v0.4 待辦與待決問題：[docs/design/v0.4-backlog.md](docs/design/v0.4-backlog.md)
- 構築演化設計（僅設計、未實作）：[docs/design/evolution.md](docs/design/evolution.md)
