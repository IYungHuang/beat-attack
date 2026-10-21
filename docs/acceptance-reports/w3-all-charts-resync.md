# 驗收報告：W3 其餘 7 首 MP3 曲重新對拍與譜面重構

- **日期**：2026-10-21
- **驗收基準**：`main` @ `331faa4`
- **環境**：macOS (Darwin arm64)／Node v22.23.1／Chromium 156.0.8078.4 (Playwright)
- **依據手冊**：[`docs/acceptance-tests.md`](../acceptance-tests.md) §C W3
- **施工紀錄**：[`docs/handoff-construction.md`](../handoff-construction.md) §5 W3
- **接手指南**：[`docs/handoff-successor.md`](../handoff-successor.md)

---

## 1. 自動測試與工具鏈驗證（Agent 執行）

### 1.1 單元測試
- **指令**：`npm test`
- **結果**：**PASS**
- **統計**：`pass 176 / fail 0`
- **涵蓋範圍**：
  - 7 首專屬譜面測試全部通過：
    - `tests/songs-shells.test.mjs`
    - `tests/songs-echo.test.mjs`
    - `tests/songs-equator.test.mjs`
    - `tests/songs-abyssal.test.mjs`
    - `tests/songs-neural.test.mjs`
    - `tests/songs-goal.test.mjs`
    - `tests/songs-redline.test.mjs`
  - 核心譜面驗證：所有曲目 `offset`、`audio`、`goal` 鎖定，頂層與 meta 欄位同步，通過 `validateChart`。
  - 起音分析工具鏈演化與算法測試（DP 最佳化、BPM 漂移偵測、小節相位分析、連線段平滑補牌）。

### 1.2 瀏覽器測試序列
- `tests/browser/manifest.mjs`：**PASS**（選曲清單各曲載入、音訊來源與難度完整正確）
- `tests/browser/track-buffer.mjs`：**PASS**（AudioBuffer 預載與精確起播）
- `tests/browser/match-golden.mjs`：**PASS**（對戰黃金向量回歸保護）
- `tests/browser/smoke.mjs`：**PASS**
- `tests/browser/full-flow.mjs`：**PASS**

---

## 2. 7 首曲目重編成果與指標摘要

依據 D14 規範與密度帶指引（`docs/construction/w3-chart-brief.md`），完成 7 首 MP3 曲之起音分析、小節對位、段落重構（至少 2 段 hex 攻防＋2 段 link 連線）與目標分數校準：

| 曲目代號 | 歌曲名稱 | 星級 | BPM | 小節數 | 強起音比 | Normal 刪牌率 | 密度帶目標（牌/秒） | 實作密度 |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **shells** | 貝殻ポケット | ★2 | **180**（舊譜 90） | 68 | 91% | **0.0%** | ★2（1.25–1.45） | 1.30 |
| **echo** | 君の残響 | ★3 | 120 | 88 | 73% | **0.0%** | ★3（1.45–1.70） | 1.60 |
| **equator** | 赤道脈動 | ★3 | 125 | 49 | 94% | **2.1%** | ★3（1.45–1.70） | 1.51 |
| **abyssal** | 深淵虛空 | ★3 | **120**（舊譜誤 136） | 48 | 90% | **0.0%** | ★3（1.45–1.70） | 1.56 |
| **neural** | 神經虛空 | ★4 | 144 | 56 | 91% | **0.5%** | ★4（1.70–1.90） | 1.77 |
| **goal** | キミとゴールイン！ | ★4 | 150 | 48 | 88% | **1.9%** | ★4（1.70–1.90） | 1.83 |
| **redline** | 紅線脈衝 | ★5 | 170 | 66 | 93% | **2.8%** | ★5（≥ 1.95） | 2.01 |

> 所有曲目的 normal 刪牌率均嚴格控制在 ≤ 3%（遠優於規範要求之 ≤ 10%），保證落牌手感與音樂完全契合，且無長空窗或過密堵塞。

---

## 3. 製作人試聽與手感試玩驗收

全數 7 首曲目均由製作人完成實際試聽或試玩，驗收結果記錄如下：

| # | 曲目 | 驗收重點確認 | 製作人裁決／實測結果 |
| :---: | :--- | :--- | :---: |
| **1** | **shells**（貝殻ポケット） | 180 BPM 雙倍速感、小節頭重音對齊、連線段留白節奏感 | **✅ 通過**（實測手感 OK） |
| **2** | **echo**（君の残響） | 0.19 offset 搶拍對齊、副歌第 33 小節起點、長曲節奏感 | **✅ 通過**（實測手感 OK） |
| **3** | **equator**（赤道脈動） | 0.197 offset、第 24 小節 break、第 43 小節進終章與收尾重擊 | **✅ 通過** |
| **4** | **abyssal**（深淵虛空） | 修正為 120 BPM 正確速度、+0.005 offset、DROP1/2 連線段 | **✅ 通過** |
| **5** | **neural**（神經虛空） | 144 BPM、第 25 小節大撞擊、OVERDRIVE 16 分連打手感 | **✅ 通過** |
| **6** | **goal**（キミとゴールイン！） | 150 BPM、副歌下拍落點、BUILD2/CHORUS2 銜接手感 | **✅ 通過** |
| **7** | **redline**（紅線脈衝） | ★5 高密度挑戰、CLIMAX 留白窗口、170 BPM 尾段對齊 | **✅ 通過** |

---

## 4. 結論與後續交接

- **結論**：W3 全曲重新對拍驗收正式通過，7 首 MP3 曲與 W2 tempest（暴風堡壘）合計 8 首外置音訊譜面全部完成標準化重構並正式上線。
- **後續影響**：
  - 遊戲音訊對拍精確度與譜面手感達成量產級品質。
  - W3 與 W4 帶來的數值勝率微調（如 link-quiet 帶來的 NOVA 評估延遲）已列入 **W6c** 的引擎正規化範圍。
  - 下一階段核心工作：啟動 **W6b（抽出引擎核心）**，加速本地雙人（W8）與多人連線（W9）的工程推進。
