# 驗收測試手冊（給製作人與本地 Agent）

> 每個工作包合併進 `main` 後，製作人在本機驗收。本文件分兩部分：**A. 自動測試**（本地 Agent 可以直接照做）、**B. 手動試玩**（需要人耳與手感，Agent 只能輔助）。
> 新的工作包合併時，PM 會在 §C 追加該工作包的驗收項目。施工排程與進度見 [handoff-construction.md](handoff-construction.md)。

---

## 給本地 Agent 的指示

1. 在專案根目錄、`main` 分支執行。先 `git pull`。
2. 依序執行 §A 的指令，**每一步都要把指令輸出的最後幾行（PASS／FAIL、pass／fail 數）原樣貼回報告**。
3. 不要修改任何檔案、不要提交。測試失敗時：記錄失敗的測試名稱與錯誤訊息，然後繼續跑下一個測試，不要嘗試修。
4. 已知不穩的測試（§A.4）失敗時，重跑最多 2 次，並在報告中註明每次結果。
5. 依 §C 對應工作包的「Agent 可協助的檢查」做完後，產出報告（格式見 §D）。§B 的手動項目交給製作人。

---

## A. 自動測試

### A.1 首次準備（只需做一次）

```
npm install
npx playwright install chromium
```

需要 Node.js 18 以上。Windows／macOS／Linux 皆可。

### A.2 單元測試（約 1 秒）

```
npm test
```

預期：`# pass N`、`# fail 0`（2026-10-21 時 N＝121）。

### A.3 瀏覽器測試（Playwright，無頭 Chromium）

逐支執行，每支預期最後一行是 `PASS …` 或 `ok …`／`golden OK …`：

```
node tests/browser/track-buffer.mjs     # W1：AudioBuffer 播放（約 1 分鐘）
node tests/browser/smoke.mjs
node tests/browser/redline.mjs
node tests/browser/real-file.mjs
node tests/browser/music-golden.mjs
node tests/browser/layers.mjs
node tests/browser/feedback.mjs
node tests/browser/full-flow.mjs        # 最久，約 6–10 分鐘
```

要一次跑全部可用 `npm run test:browser`（約 10–15 分鐘；遇到第一個失敗就會停止，所以建議逐支跑）。

### A.4 已知不穩的測試

| 測試 | 現象 | 處理 |
| --- | --- | --- |
| `songselect.mjs` | `card transform did not settle`（選曲卡片動畫時序；在 `main` 上也會發生，與施工無關） | 重跑最多 2 次；仍失敗就記錄，不算驗收失敗 |
| `layers.mjs` | 偶爾第一輪失敗、重跑通過 | 重跑最多 2 次 |

---

## B. 手動試玩（製作人）

### B.1 啟動本機伺服器

```
npm run dev
```

用 Chrome 開 **http://localhost:8000**。測試期間終端機保持開著，結束按 `Ctrl+C`。

- 8000 埠被占用時：macOS／Linux 用 `PORT=8080 npm run dev`；Windows PowerShell 用 `$env:PORT=8080; npm run dev`，網址跟著改。
- **不要直接雙擊 `index.html`**：`file://` 下瀏覽器不允許讀取音檔，遊戲會退回舊的 HTMLAudio 播放（沒有精準對拍），Console 會出現 `[track] file:// 無法 fetch…` 警告。

### B.2 共通確認

- 開 Chrome 開發者工具（F12）→ Console：不應有紅字錯誤；不應出現 `[track] file:// 無法 fetch…`。
- 要先完成教學 1、教學 2 才能進入對戰。

---

## C. 各工作包的驗收項目

### W1　mp3 改用 AudioBuffer 播放（PR #18，2026-10-21 合併）

**Agent 可協助的檢查**
- §A.2、§A.3 全部（重點：`track-buffer.mjs` 的 7 個案例都要 PASS）。
- 確認 `git log --oneline -1` 包含 PR #18 之後的提交。

**製作人手動試玩**（用 §B.1 啟動；選一首有音檔的曲子，例如 redline 紅線脈衝）

| # | 操作 | 預期結果 |
| --- | --- | --- |
| 1 | 選曲 → 構築畫面停留 2–3 秒 → 開始對戰 | 音樂和開局同時開始，沒有延遲 |
| 2 | 選曲後在構築畫面**立刻**按開始 | 開頭可能約 1 秒無聲，接著從正確位置切入，拍點仍對 |
| 3 | 對戰中暫停數秒再繼續 | 音樂接著原位置播放，和落牌保持對齊 |
| 4 | 打完一局 | 音樂 0.8 秒內淡出停止，結算畫面不再播放（**行為改變，請確認是否接受**） |
| 5 | 結算後按「再戰一次」 | 音樂重新從頭準時開始 |
| 6 | 對戰中暫停 → 離開回主選單 | 音樂立即停止 |

**已知、不用回報的問題**：尚未校正各曲 offset（W2／W3 處理），tempest 的牌會落在拍與拍之間，其他 mp3 曲也可能有數十毫秒偏差。不過仍歡迎記下「哪首明顯錯開」，作為 W2／W3 參考。

---

### W2　tempest 重新對拍＋起音分析工具

**Agent 可協助的檢查**
- `npm test`（含 `tests/onsets.test.mjs`；本機沒有 ffmpeg 時 fixture 那項會略過，請在報告註明）。
- `node tools/audio-onsets.mjs tempest`（需要 ffmpeg）：預期拍點強度比約 3.9、落在強起音約 89%、normal 刪牌 0%、最長空窗 ≤ 21 步。
- `node tools/audio-onsets.mjs tempest --clicks tempest-clicks.wav --metro`：產生試聽檔交給製作人（不要提交）。
- `node tests/browser/manifest.mjs`、`node tests/browser/track-buffer.mjs`。

**製作人試聽**（上面的 wav：原曲＋落牌 click＋很輕的每拍節拍器；A 軌最低沉、S／F／D 依序偏高）

| # | 確認 | 回報 |
| --- | --- | --- |
| 1 | 節拍器 click 是否貼在歌的鼓點上 | 若整體偏早或偏晚，大約幾毫秒 |
| 2 | 牌的 click（尤其最低沉的 A 軌）是否落在大鼓／貝斯重音上 | 明顯不對的時間點 |
| 3 | 第一個重拍（小節頭）位置是否正確 | 是／否 |
| 4 | 段落轉折是否約在 0:11、0:21、0:32（副歌）、0:43、0:53、0:56、1:15、1:27 | 不對的時間點 |

**製作人試玩**（`npm run dev`，對戰 tempest 暴風堡壘）
- 牌與音樂的對應感是否明顯變好。
- 連線段（可發動共鳴的段落）每隔一小節整小節不落牌，是否能接受「拍一小節、停一小節」的手感。
- 難度感受：★5 但目前模擬顯示比 full 還容易，請記下主觀難度（W3 開工前要裁決各星級密度）。

### W3　其餘 mp3 曲重新對拍（逐首追加）

**Agent 可協助的檢查**（每首）
- `npm test`（含 `tests/songs-<id>.test.mjs`）、`node tests/browser/manifest.mjs`。
- `node tools/audio-onsets.mjs <id>`：記錄拍點強度比、落在強起音、normal 刪牌、最長空窗、漂移。
- `node tools/audio-onsets.mjs <id> --clicks <id>-clicks.wav --metro`：產生試聽檔交給製作人（不要提交）。

**製作人試聽與試玩**（每首共通）：節拍器是否貼鼓點、A 軌（最低沉）是否落在大鼓／貝斯、小節頭位置、段落轉折、`npm run dev` 試玩手感與主觀星級。

| 曲 | 合併 | 特別要聽／試的 |
| --- | --- | --- |
| shells（★2，**180 BPM**，舊譜 90） | 2026-10-21 | 小節頭（工具分不出，以 0:13 的停頓與 0:14 的重擊定位）；副歌（0:13–0:35）與終章（1:07–1:28）因連線段留白而比橋段（0:45–1:07）疏，是否可接受；段落：INTRO 0:00、PRECHORUS 0:11、CHORUS1 0:13、VERSE2 0:35、BRIDGE 0:45、FINAL 1:07、OUTRO 1:28 |
| echo（★3，120 BPM，176 秒） | 2026-10-21 | offset 0.19（大量拍前搶拍；備案 0.065＝提早一個 16 分音符）；副歌起點：照 8 小節切在第 33 小節（約 1:04），若聽感抬升在第 35 小節（約 1:08）請回報；段落：INTRO 0:00、VERSE1 0:16、BUILD1 0:48、CHORUS1 1:04、VERSE2 1:36、BRIDGE 2:08、CHORUS2 2:24、OUTRO 2:48 |
| equator（★3，125 BPM） | 2026-10-21 | offset 0.197（以波形起音為準；若覺得偏晚可退回 0.166）；第 24 小節（約 0:46）的 break；第 43 小節（約 1:23）進終章；最後一小節第 3 步的收尾重擊 |
| redline（★5，170 BPM） | 2026-10-21 | 比較兩份試聽檔的尾段（約 1:42 之後）：`redline-clicks.wav`（170，採用）與 `redline-clicks-alt.wav`（169.93）；小節頭位置；連線段 DROP1（0:11–0:23）、CLIMAX（1:31–1:42）隔小節留白的手感；段落：INTRO 0:00、DROP1 0:11、VERSE1 0:23、VERSE2 0:34、DROP2 0:57、BREAK 1:08、CLIMAX 1:31、FINAL 1:42、OUTRO 1:53 |
| abyssal（★3，**120 BPM**，舊譜誤為 136） | 2026-10-21 | offset +0.005（以波形起音為準；若覺得整體偏晚，對照值為 −0.032）；小節頭位置（工具分不出）；段落：INTRO 0:00（安靜）、BUILD 0:24、VERSE 0:40、DROP1 0:56（連線段）、DROP2 1:12（連線段）、OUTRO 1:28 |
| neural（★4，144 BPM） | 2026-10-21 | 小節頭（工具分不出，判 j=0）；段落：INTRO 0:00（氛圍）、BUILDUP 0:13、VERSE 0:27（第 17 小節高頻進場）、DROP1 0:40（第 25 小節大撞擊，連線段）、BRIDGE 0:53、BUILD2 1:07、OVERDRIVE 1:20（第 49 小節起 16 分連打，連線段）；連線段每兩小節的第二小節只在第 4 步出一張牌 |
| goal（★4，150 BPM） | 2026-10-21 | 小節頭（工具判 j=1，offset 0.414；若不對，後備 −0.386）；第 13 小節副歌開頭 A 軌是否落在下拍；第 43 小節 BUILD2→CHORUS2 銜接。段落：INTRO 0:00、VERSE1 0:07、PRECHORUS 0:13、CHORUS1 0:20、VERSE2 0:32、BRIDGE 0:45、BUILD2 0:58、CHORUS2 1:08、OUTRO 1:24 |

### W4　數值急救

**Agent 可協助的檢查**
- `npm test`（預期 pass 137、fail 0）。
- `node tests/browser/layers.mjs`、`feedback.mjs`、`manifest.mjs`、`smoke.mjs`、`full-flow.mjs`。
- `node tools/sim-nova.mjs full --mirror --human --players 0.7:0.6:0.3,0.6:0.7:0.3`：預期校正玩家勝率約 94／78／41／20%、弱新手 vs easy 約 68%。

**製作人試玩**（`npm run dev`）

| # | 操作 | 預期結果 |
| --- | --- | --- |
| 1 | 任選曲對戰，連續拍中 2、4、6、9、13 張 | 樂器層依序加入（約連擊 2 就開始響）；請評估聽感是否太早、太吵（mp3 曲上疊的是猜測的和弦，W7 會換成分軌） |
| 2 | 失誤一次 | 目前仍是所有疊層一起淡出（退 1 層的規則在 W6 才做） |
| 3 | 依序用 easy／normal／hard／hell 各打一局 full（霓虹心跳） | 主觀難度：easy 明顯輕鬆、normal 有挑戰但多數能贏、hard 約四成、hell 很難；NOVA 喊「跨軌共鳴」的次數 easy 明顯變少 |
| 4 | 使用 OVERDRIVE（超頻） | 費用 30、持續 1 小節、得分 ×1.5，狀態標籤顯示「超頻 ×1.5」 |
| 5 | 結算畫面 | 金幣依目標達成度與難度計算（hard／hell 收入較高） |
| 6 | 選曲畫面切換 NOVA 難度 | 卡片上的最高分隨難度切換；舊存檔的最高分算在 normal |

### W6e1　個人化效果（OVERDRIVE／DOUBLE／TIMESTOP／FORCELINK／LINK）

**自動測試**
- `npm test`（含 `tests/personal-effects.test.mjs`）。
- `node tests/browser/personal-fx.mjs`、`match-golden.mjs`、`music-golden.mjs`、`deal.mjs`、`nova.mjs`、`linkhold.mjs`、`sim-consistency.mjs`。

**製作人試玩**（`npm run dev`）

| # | 操作 | 預期結果 |
| --- | --- | --- |
| 1 | 對戰中用 TIMESTOP | 自己牌面凍結 1 小節、出現冰晶殘影，標籤「❄ 時停（只有你）」；NOVA 面板照常換牌、得分；結束後不扣連擊 |
| 2 | 用 OVERDRIVE | 落牌密度不變，標籤「超頻 ×1.5」，分數變高 |
| 3 | 拿到 ×2 特效牌 | 該軌出現 ×2 徽章（下一小節閃爍），那一小節在該軌拍中的浮字帶「×2」、分數翻倍；評估是否有感 |
| 4 | 用 FORCELINK | 可以發動共鳴；**不會**停牌一拍 |
| 5 | 譜面副歌連線段 | 仍停牌 1 拍、和弦 swell |
| 6 | 整體 | FORCELINK 變弱（D10）是否可接受；TIMESTOP 是否還值 20 能量（W6e1 試玩裁決：只值 20，已由 35 下調）；normal 難度（NOVA skill 0.46）是否仍有挑戰 |

### W6e2　疊層／共鳴寬限／施法預告（2026-10-21，`rules/w6e2-layers-harmony-cast`）

| # | 操作 | 預期 |
| --- | --- | --- |
| 1 | 疊到 3 層以上後故意漏拍一次 | 只淡出最上面一層（不是全部）；HUD 層燈熄一格、層計量條退到門檻；計分連擊仍歸零；再打 1 張即可補回 |
| 2 | 被 NOVA 竊取律動（STEAL） | 疊層降兩層 |
| 3 | 共鳴組合剛被換掉後約 0.3 秒內按共鳴；或連線剛結束 0.3 秒內按 | 仍算成功（寬限 400ms）；0.5 秒以上則失敗 |
| 4 | 觀察 NOVA 施法 | 第 4 拍出現「NOVA【卡名】1 拍後」預告（LOCK 顯示「→ X 軌」並閃該軌虛線框；FOG／FAKE 閃所有軌），下一小節開頭才生效 |
| 5 | 自己施放霧化 | 浮字「已排入下一小節」、標籤「你的【霧化】n 拍後生效」；小節頭才命中；在小節最後一拍內施放會再延一小節 |
| 6 | NOVA 被霧化時再施放鎖軌／偽訊號 | 被拒絕「NOVA 受控或免疫中…（未扣能量）」；霧化結束後 NOVA 面板顯示「控制免疫 n 拍」（16 步）；竊取律動不受限 |
| 7 | 自己被控制結束後 | 標籤「控制免疫 n 拍」；這段期間 NOVA 的控制施法會顯示「免疫【卡名】」 |
| 8 | NOVA 拿到 ×2／LINK 牌 | NOVA 面板標籤「×2 X」「⚡ 個人連線」 |
| 9 | 教學 2 | 霧化／偽訊號示範正常結束；ABSORB 步驟文字含「NOVA 施法前會預告」 |
| 10 | 整體 | 失誤只降一層會不會太寬鬆；預告 1 拍是否看得到、反應得及；控制免疫是否讓干擾卡顯得太弱；normal（skill 0.46）手感 |

### W6f　規則推進移出 rAF＋延遲校正（2026-10-21，`refactor/w6f-tick-latency`）

| # | 操作 | 預期 |
| --- | --- | --- |
| 1 | 桌機有線耳機／喇叭，未校正打 full | 手感與 W6e2 相同（手動值 0；只差裝置回報的幾十 ms） |
| 2 | 設定 > 音訊主控 > 延遲校正，跟拍按 16 下 | 進度格亮起，結束顯示偏差中位數與手動校正值；重開遊戲仍保留；「重設為 0」有效 |
| 3 | 校正後再打 full | 「按在聽到的拍上」的 Perfect 感更穩 |
| 4 | Android（Chrome）做 2–3 | 補償值合理（通常 50–200 ms），判定不再系統性偏慢 |
| 5 | 藍牙耳機做 2 | 校正值大（150–300 ms）；超過 400 ms 會提示重測 |
| 6 | 關掉「自動使用裝置回報的延遲」 | 合計補償＝手動值 |
| 7 | 對局中切到其他分頁再回來 | 照常暫停／繼續，不偷跑、不爆一堆漏拍 |
| 8 | 低階手機或 DevTools CPU 節流 ×6 | 畫面卡但發牌、漏拍判定、NOVA 出手時刻不亂 |
| 9 | 教學 1／2 | 正常推進（教學也改由 scheduler 推進） |

### W10a　新卡第一批：淨化／誘餌／反轉／竊分（2026-10-21，`feat/w10a-cards`）

| # | 操作 | 預期 |
| --- | --- | --- |
| 1 | 卡組帶淨化，沒被控制時按 | 浮字「淨化：你身上沒有可清除的控制效果（未扣能量）」 |
| 2 | 被 NOVA 霧化／鎖軌／偽訊號／反轉時按淨化 | 狀態立刻消失、浮字「淨化：清除 …」、標籤「控制免疫 n 拍」；碎片被吹散的演出 |
| 3 | 帶誘餌，等 NOVA 預告施法時按 | 標籤「誘餌待命」；NOVA 那張打在誘餌上（浮字＋假卡碎裂），沒有任何效果 |
| 4 | 誘餌待命時再按吸收／反射 | 浮字「已有一張反制待命中…（未扣能量）」 |
| 5 | 被 NOVA 反轉 | 預告時所有軌道閃紫框；生效後軌道左右顛倒 1 小節，但 A／S／D／F 仍對著原本那條軌（按字母不按位置）；第一次會有說明浮字 |
| 6 | 對 NOVA 施放反轉 | NOVA 面板「反轉中」；那一小節 NOVA 拍得比較差 |
| 7 | 對 NOVA 施放竊分 | NOVA 面板「被抽成 30%」；NOVA 每次得分時你出現「竊分 +n」、金色籌碼飛過來 |
| 8 | 被 NOVA 竊分 | 標籤「被抽成 30%」、得分時「被抽成 −n」；淨化解不掉，誘餌／反射／吸收擋得住 |
| 9 | 設定開「減少動態」或網址加 `?nophys` | 規則照常，沒有物理碎片；反轉預告改為靜態外框 |
| 10 | 整體 | 反轉是否太暈或太弱（sim 假設玩家命中 ×0.85）；誘餌 15 能量是否太便宜；竊分 35 是否值得；hell 用 反轉＋竊分＋吸收 是否明顯偏難 |

---

## D. 回報格式

```
## 驗收報告：<工作包>（<日期>，main @ <commit>）
環境：<OS>／Node <版本>／Chrome <版本>

### 自動測試
- npm test：pass N / fail N
- <每支瀏覽器測試>：PASS／FAIL（失敗時附錯誤訊息；不穩測試附各次結果）

### 手動試玩（製作人）
- #1 … ✅／❌（說明）
- …

### 其他觀察
- （例如：哪首曲子對拍明顯錯開、Console 錯誤原文）
```

把報告貼回給 PM（雲端工作階段）即可。
