# 驗收報告：W4 數值急救（純資料／設定）

- **日期**：2026-10-21
- **驗收基準**：`main` @ `da8cb37`（包含 PR #22 `balance/m1-data`）
- **環境**：macOS (Darwin arm64)／Node v22.23.1／Chromium 156.0.8078.4 (Playwright)
- **依據手冊**：[`docs/acceptance-tests.md`](../acceptance-tests.md) §C W4
- **施工紀錄**：[`docs/handoff-construction.md`](../handoff-construction.md) §5 W4

---

## 1. 自動測試與數值模擬結果（Agent 執行）

### 1.1 單元測試
- **指令**：`npm test`
- **結果**：**PASS**
- **統計**：`pass 137 / fail 0`（含疊層門檻、NOVA 技能、OVERDRIVE 費用、金幣公式測試）

### 1.2 數值模擬驗證（`tools/sim-nova.mjs full`，2000 場）
- **校正玩家勝率**：
  - vs easy：**94.5%**（預期約 94%）
  - vs normal：**77.7%**（預期約 78%）
  - vs hard：**40.6%**（預期約 41%）
  - vs hell：**20.5%**（預期約 20%）
- **弱新手勝率**：
  - vs easy：**68.0%**（預期約 68%）
- **結論**：難度梯度完全符合設計預期，有效緩解先前「新手在 normal 屢屢挫折」的問題。

### 1.3 瀏覽器測試序列
- `tests/browser/layers.mjs`：**PASS**（門檻改為 2/4/6/9/13 後發牌與疊層運作正常）
- `tests/browser/feedback.mjs`：**PASS**（桌面與手機版回饋特效正常）
- `tests/browser/manifest.mjs`：**PASS**（`bestByLevel` 各難度獨立最高分與舊紀錄相容驗證通過）
- `tests/browser/smoke.mjs`：**PASS**（desktop hits=22, mobile hits=26）
- `tests/browser/full-flow.mjs`：**PASS**（完整走完教學、構築、選曲、對戰與商城）：
  `ok full-flow desktop: maxCombo=44 score=18250`
  `ok full-flow mobile: maxCombo=45 score=18975`

---

## 2. 製作人手動試玩驗收

於本地伺服器環境（`http://localhost:8000`）進行完整實測，6 項驗收項目手感確認良好：

| # | 驗收項目 | 操作與預期 | 實測結果 |
| :---: | :--- | :--- | :---: |
| **1** | 疊層門檻提前 | 連續拍中 2、4、6、9、13 張，樂器層依序加入（連擊 2 即開始響起） | **✅ 通過**（手感 OK） |
| **2** | 失誤淡出行為 | 失誤一次所有疊層一起淡出（退 1 層保留至 W6 實作） | **✅ 通過** |
| **3** | NOVA 四級難度梯度 | easy 輕鬆、normal 適度挑戰、hard 偏難、hell 極限；easy 下 NOVA 共鳴頻率明顯降低 | **✅ 通過** |
| **4** | OVERDRIVE 調整 | 消耗能量 30、持續 1 小節、得分 ×1.5，狀態顯示正確 | **✅ 通過** |
| **5** | 金幣結算公式 | 依目標達成度與難度計算，高難度收入明顯增加 | **✅ 通過** |
| **6** | 分難度獨立紀錄 | 選曲畫面最高分隨難度獨立切換，舊紀錄自動相容於 normal | **✅ 通過** |

---

## 3. 結論與後續交接

- **結論**：W4 數值急救合格結項，正式生效。
- **排程影響**：W1、W2、W4 三個關鍵前期工作包均已完成並結項，為 W3（其餘 7 首對拍）與後續 W6（引擎抽出）建立了穩定的數值基底。
