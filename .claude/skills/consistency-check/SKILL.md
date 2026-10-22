---
name: consistency-check
description: 檢查 Beat Attack 的程式、設定、測試與文件之間的數字與狀態是否互相矛盾（例如判定窗口、卡牌費用、NOVA 目標勝率、工作包進度）。改動 src/config.js 或規則後、寫完或合併一個工作包後、或發現文件和遊戲行為對不上時使用。
argument-hint: "[full | since <commit> | <主題：judge|abil|nova|layers|status>]"
---

# 一致性檢查

這個專案沒有獨立的實體登錄表，**`src/config.js`（`BA.CONFIG`）就是數字的單一來源**。檢查文件、UI 文字、測試與它是否一致。

## 誰說了算（衝突時的權威順序）

1. **數值** → `src/config.js`，其次 `tests/config.test.mjs` 等鎖住它的測試。
2. **規則行為** → `src/engine/match.js` 加對應的 Node 測試。
3. **設計意圖** → `docs/construction/<工作包>-guidance.md` 裡製作人已裁決的項目（Q-X 編號）。
4. **進度狀態** → 已合併的 PR 與 `git log`。

文件和權威來源衝突時，**預設是文件過時**，不是程式錯。例外：程式明顯違反已裁決的設計意圖時，回報為 🔴 並讓人決定。

## 要檢查的對照表

| 主題 | 權威 | 對照處（用 grep 找） |
| --- | --- | --- |
| 判定窗口 | `CONFIG.judge`（perfectMs／goodMs） | `docs/design/feedback-matrix.md`、`README.md`、`index.html` 教學文字 |
| 卡牌費用、類型、數值 | `CONFIG.abil`、`CONFIG.abilPassive` | `index.html` 的 `ABIL`（說明文字裡的數字）、`src/art.js`、`docs/design/card-diversity-and-progression.md`、`docs/acceptance-tests.md` |
| 控制效果與免疫 | `CONFIG.controlFx`、`controlImmuneSteps` | 各卡說明文字（「控制類…」）、guidance 互動表 |
| NOVA 難度與目標勝率 | `CONFIG.nova.*`、`balance-v0.4.md` §14 | README、handoff、sim 註解 |
| 疊層門檻與退層 | `CONFIG.layers`、`BA.layerDrop` | feedback-matrix、README |
| 工作包進度 | `git log`／已合併 PR | `docs/handoff-construction.md` §3 表與 §5、README 的功能清單 |
| 譜面清單與星級 | `charts/manifest.js` | README「目前內建…」、handoff |

## 做法（先 grep，再讀上下文）

```bash
grep -rn "960\|1920\|300 *ms\|600 *ms" docs README.md index.html src --include=*.md --include=*.html --include=*.js
grep -n "cost" src/config.js | head -40
grep -n "ABIL = {" -A60 index.html | grep -n "cost\|desc"
```

1. 每個主題先從權威來源取值，記下檔案與行號。
2. grep 對照處，**只讀命中行與前後 3 行**，不要整檔讀進來。
3. 逐一比對；說明文字裡的數字（例如「30%」「16 步」「1 小節」）也要對。
4. 分類：
   - 🔴 **衝突**：同一事實兩處說法不同，且至少一處是玩家看得到或會誤導施工的。
   - ⚠️ **過時**：文件落後於程式，但不影響行為。
   - ℹ️ **無法驗證**：找不到權威來源，或引用的檔案已不存在。**這不算通過。**

## 已知會復發的漂移（優先看）

- `feedback-matrix.md` 的判定窗口曾寫 300／600 ms，現行是 960／1920 ms。
- README 的譜面數量描述、handoff 待辦池裡已完成卻未劃掉的項目。
- 卡牌說明文字裡的數字與 `CONFIG.abil` 不同步（新卡最常發生）。
- 同一件事在 `index.html` 與 `tools/sim-nova.mjs` 各寫一份（W6d 前的舊習慣）。

## 回報格式

```
# 一致性檢查：<範圍>（<日期>，<commit>）
結論：PASS｜CONFLICTS FOUND｜NOT ASSESSED
🔴 衝突：<主題> — 權威 <檔:行>＝<值>；另一處 <檔:行>＝<值>
⚠️ 過時：…
ℹ️ 無法驗證：…
建議修正（尚未動手）：…
```

- 找不到範圍內任何可比對的來源 → **NOT ASSESSED**，不要寫 PASS。
- **只回報與提議，不自行修改。** 使用者同意後再改；數值要改請走 `balance-check`，規則要改請走對應工作包。
- 修文件時保留歷史（用「W6e2 起改為…」這種註記），不要直接覆蓋掉過去的裁決紀錄。
