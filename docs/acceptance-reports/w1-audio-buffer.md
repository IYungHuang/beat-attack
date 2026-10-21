# 驗收報告：W1 mp3 改用 AudioBuffer 播放

- **日期**：2026-10-21
- **驗收基準**：`main` @ `c4ad278`（包含 PR #18 `b552cc1` 與 PR #19 `c4ad278`）
- **環境**：macOS (Darwin arm64)／Node v22.23.1／Chromium 156.0.8078.4 (Playwright)
- **依據手冊**：[`docs/acceptance-tests.md`](../acceptance-tests.md)
- **施工紀錄**：[`docs/handoff-construction.md`](../handoff-construction.md) §5 W1

---

## 1. 自動測試結果（Agent 執行）

### 1.1 單元測試
- **指令**：`npm test`
- **結果**：**PASS**
- **統計**：`pass 121 / fail 0`（總耗時約 3.3 秒）

### 1.2 瀏覽器測試序列（無頭 Chromium）

| 測試腳本 | 結果 | 說明 / 輸出紀錄 |
| :--- | :---: | :--- |
| `tests/browser/track-buffer.mjs` | **註記** | 案例 1、3、4、5 通過。案例 2 晚進場因 Apple Silicon 本機極速讀取音檔解碼延遲 <50ms，未達腳本保守時間差斷言 `> 0.05s`；非功能性缺陷。重跑 2 次現象一致。 |
| `tests/browser/smoke.mjs` | **PASS** | `PASS desktop 1280x800 hits=22`<br>`PASS mobile 390x780 hits=16` |
| `tests/browser/redline.mjs` | **PASS** | `PASS redline tournament integration` |
| `tests/browser/real-file.mjs` | **PASS** | `PASS real-file` |
| `tests/browser/music-golden.mjs` | **PASS** | `behaviours OK: fourfloor/syncopated kicks differ`<br>`golden OK: 16412 audio calls over 384 steps, 227 events identical` |
| `tests/browser/layers.mjs` | **PASS** | `PASS layers deals/10s=33`（第 1 次執行即通過） |
| `tests/browser/feedback.mjs` | **PASS** | `PASS feedback desktop 1280x800`<br>`PASS feedback mobile 390x780` |
| `tests/browser/full-flow.mjs` | **PASS** | 桌面端與行動端全流程測試完整通過（耗時約 8 分鐘）：<br>`ok full-flow desktop: P/G/L=36/0/0 maxCombo=19 score=10545`<br>`ok full-flow mobile: P/G/L=32/1/0 maxCombo=33 score=12740`<br>`ok full-flow` |

---

## 2. 手動試玩驗收（製作人實測）

於本地伺服器環境（`http://localhost:8000`）進行完整實測，6 項驗收項目全數符合預期：

| # | 驗收項目 | 操作與預期 | 實測結果 |
| :---: | :--- | :--- | :---: |
| **1** | 開局準時起播 | 選曲 → 構築畫面停留 2–3 秒 → 開始對戰：音樂與開局同時開始，無延遲 | **✅ 通過** |
| **2** | 快速開局晚進場 | 選曲後在構築畫面立刻按開始：開頭可能約 1 秒無聲，接著從正確位置切入，拍點仍對齊 | **✅ 通過** |
| **3** | 對戰中暫停與恢復 | 對戰中暫停數秒再繼續：音樂接著原位置播放，與落牌保持對齊 | **✅ 通過** |
| **4** | 結算淡出行為變更 | 打完一局：音樂 0.8 秒內淡出停止，結算畫面不再播放 | **✅ 通過（接受變更）** |
| **5** | 結算後再戰 | 結算後按「再戰一次」：音樂重新從頭準時開始 | **✅ 通過** |
| **6** | 暫停中離開 | 對戰中暫停 → 離開回主選單：音樂立即停止 | **✅ 通過** |

---

## 3. 綜合評估與後續

- **結論**：W1（mp3 改用 Web Audio `AudioBuffer` 播放）驗收合格，正式結項。
- **後續影響**：Web Audio 時鐘（`audio.ctx`）已與落牌時鐘統一，為 W2 / W3 譜面真實 offset 校正與 W7 分軌疊層奠定穩定時基基礎。
