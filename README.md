# Beat Attack! 節拍心臟病

音樂節奏 × 心臟病搶拍原型（目前 v0.4）。不需要建置：用瀏覽器開啟即可遊玩。

## 執行

直接雙擊 `index.html`（用 Chrome 或 Safari 開啟）。需要允許瀏覽器播放聲音；進度存在該瀏覽器的 localStorage。

流程：教學 1 → 教學 2 → 構築 → 對戰 AI（NOVA）→ 結算取卡 → 商城。

### 設定

- **NOVA 難度**：主選單的 NOVA 難度選擇器（easy／normal／hard），預設 normal，選擇會存檔。三級的命中率、施法頻率、出手延遲見 [docs/design/balance-v0.4.md](docs/design/balance-v0.4.md)。NOVA 會跟著玩家的時停、超頻、倍速、休止走。
- **色弱友善**：主選單的「色弱友善」切換；開啟後三種牌色各加一種牌框紋路，同色共鳴不必只靠顏色辨識。

## 測試

需要 Node.js 與 `npm install`（只有 Playwright 一個開發依賴）。

```
npm test                 # 單元測試（node --test，tests/*.test.mjs）
npm run test:browser     # 瀏覽器測試（Playwright，執行 tests/browser/*.mjs，除 helpers.mjs）
node tests/browser/full-flow.mjs   # 只跑完整流程；桌機與手機各約 3 分鐘（真實時間打完一場）
```

瀏覽器測試用無頭 Chromium 與頁內 bot；整組約 10 分鐘，其中 `full-flow.mjs` 佔大半。

## 編譜工具與譜面

譜面是純資料檔 `charts/<id>.js`（`BA.charts["<id>"] = {...}`），由 `index.html` 載入並逐份驗證，壞譜只會在 console 報錯，不會被使用。

1. 用瀏覽器開啟 `tools/chart-editor.html`（直接開檔案即可）。
2. 選音檔、填 id、BPM 與第一拍偏移（秒）；時間軸會顯示波形與拍線，可按「預覽」搭配節拍點試聽。
3. 新增段落，設定小節數、版型、法則、鼓型與旗標，在各軌格子點出落牌步數（16 分音符）。
4. 畫面上方的錯誤清單要清空才能匯出；按「匯出」會下載 `<id>.js`。
5. 遊戲目前只使用 id `full`（對戰，`FULL_CHART`）與 `practice`（練習，`PRACTICE_CHART`）：匯出時 id 填 `full`（或 `practice`），再用下載的檔案取代 `charts/full.js`（或 `charts/practice.js`）即可遊玩。其他 id 的譜面能載入並通過驗證，但 v0.4 沒有選曲畫面，無法被選到；多首曲目需要先做選曲功能（不在 v0.4）。既有譜面可從工具的「匯入既有譜面」載入修改。

目前內建兩份：`charts/full.js`（約 92 秒完整曲）與 `charts/practice.js`（約 25 秒練習曲）。

## 專案結構

| 路徑 | 內容 |
| --- | --- |
| `index.html` | 遊戲本體（畫面、流程、渲染、教學） |
| `src/` | 從單檔拆出的純邏輯模組：`config.js`（數值）、`judge.js`（判定）、`layers.js`（分層音樂）、`feedback.js`（回饋矩陣）、`chart.js`（譜面格式與驗證） |
| `charts/` | 譜面資料 |
| `tools/` | 編譜工具 `chart-editor.html`、NOVA 模擬 `sim-nova.mjs`、節拍音檔產生器 |
| `tests/` | 單元測試與 `tests/browser/` 瀏覽器測試 |
| `docs/` | `progress-report.md` 進度報告；`design/` 設計文件（回饋矩陣、數值與效能、構築演化、音樂需求、v0.4 待辦） |

## 文件

- 進度與後續加強項目：[docs/progress-report.md](docs/progress-report.md)
- v0.4 待辦與待決問題：[docs/design/v0.4-backlog.md](docs/design/v0.4-backlog.md)
- 構築演化設計（僅設計、未實作）：[docs/design/evolution.md](docs/design/evolution.md)
