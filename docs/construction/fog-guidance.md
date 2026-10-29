# FOG 霧化加強：設計指引

> 狀態：**W17 已合併（PR #118，`b7845bc`）**。2026-10-29 建立、2026-10-29 更新。
> 基準：`main` @ `c56cc48`（W16a 已合併）。
> 來源：Yung 2026-10-29 指示——「霧化狀態下仍看得到、能判別數字」，W16a 階段結束後要加強。
> 這包**只改顯示與 `novaHit`**，不改判定、不改分數、不改 FOG 的費用與時長（Q-F6：`novaHit` 0.75→0.70）。

## 0. 一句話

> 現在的霧化只是「模糊」，玩家還是讀得出數字；要讓它變成真正的資訊封鎖，同時保留「顏色／輪廓可辨」與 `?nophys`、雙人、手機的可用性。

## 1. 現況（實測）

### 1.1 程式位置

| 位置 | 內容 |
| --- | --- |
| `index.html:1044` | `.fogged .card .big, .fogged .card .sym, .fogged .card .corner { filter: blur(7px); }` |
| `index.html:1272` | `#NV().fog .chip b, #NV().fog .chip i { filter: blur(4px); }`（NOVA 面板的霧化提示，不是玩家牌面） |
| `index.html:5932` | `stageFrame()`：`cam.classList.toggle('fogged', st < S.fogUntil)`，雙人局各自套用 |
| `src/config.js` | `FOG: { cost: 25, hex: true, novaHit: 0.70, novaHarm: 0.7 }`，預設 16 步（1 小節） |

### 1.2 實測可辨識度

本機以 `echo`、桌機 1280×800 截圖（`test-screenshots/fog-current.png`，不進 repo）：

- 7 px 模糊下，牌面中央的 **1**、**2** 仍可清楚辨識。
- 角落數字（`.corner`）也被模糊，但同樣讀得出來。
- 圖騰（`.sym`）模糊後形狀還在，顏色與牌面底色完全不受影響。

也就是說，目前霧化**沒有真正遮住任何資訊**，只讓眼睛不舒服；玩家仍然可以正常判雙生、看法則、算共鳴。

### 1.3 規則邊界（不可動）

- 霧化只改顯示；`v.num`、`v.sym`、`isTwin`、`lawMatch`、共鳴判定全部看真牌。
- FOG 是控制效果：同時最多 1 個、結束後 16 步免疫；淨化／流明可解，吸收／反射／誘餌可擋。
- 模擬目前假設玩家在霧化下命中 ×0.75（`src/engine/playerAi.js` 的 `FOG_MULT`）。**這包不改這個假設**；視覺變強後真人命中可能低於 0.75，等 W15c／真人回放再校正，數字一律標【推測】。

## 2. 目標與非目標

**目標**

1. 正常視距下，霧化期間**無法辨識數字**（含中央大數字與角落數字）。
2. 仍看得出「這是一張牌」、牌面顏色與大概輪廓——玩家還能判斷顏色共鳴，不會完全瞎掉。
3. `?nophys`、`prefers-reduced-motion`、雙人局、手機、線上局行為一致。
4. 純 CSS／前端，不動引擎、不動 golden。

**非目標**

- 不改 FOG 的費用、時長；`novaHarm` 不動。`novaHit` 依 Q-F6 由 0.75 降為 0.70，作為視覺變強的補償。
- 不改 NOISE（NOISE 只換圖騰、數字保留，兩者要維持區分）。
- 不加會影響判定的隨機或延遲。

## 3. 方案比較

| 方案 | 做法 | 數字 | 顏色／輪廓 | 成本 | 風險 |
| --- | --- | --- | --- | --- | --- |
| **A（建議）** | `blur(14px) brightness(.55) contrast(.85)` ＋ 靜態霧層 | 不可辨識 | 可辨 | 低（純 CSS） | 少數玩家會覺得「完全看不到」太強 |
| B | `blur(11px) brightness(.7)`，不加霧層 | 邊緣可猜 | 可辨 | 最低 | 仍可能讀出 1／7 等簡單字形 |
| C | `blur(18px) brightness(.45)` ＋ 霧層 alpha 0.45 | 完全消失 | 顏色也被壓暗 | 低 | 顏色共鳴變難，可能過強 |
| D | 維持 7px，只加半透明霧層 | 仍可辨識 | 可辨 | 最低 | 沒解決問題 |

方案 A 的實際效果已用本機截圖驗證（`test-screenshots/fog-strong.png`）：數字與圖騰完全不可辨識，牌面顏色（黃／青）與輪廓仍在。

### 3.1 方案 A 的具體 CSS（草案）

```css
.fogged .card .big,
.fogged .card .sym,
.fogged .card .corner { filter: blur(14px) brightness(.55) contrast(.85); }

/* 靜態霧層：不規則亮度＋細橫紋，讓殘影邊緣更難拼字；不動畫 */
.fogged .track .pile::before {
  content: "";
  position: absolute; inset: 0; z-index: 3; pointer-events: none;
  background:
    radial-gradient(120% 80% at 50% 40%, rgba(120,140,200,.10), rgba(40,48,80,.32) 70%),
    repeating-linear-gradient(115deg, rgba(255,255,255,.03) 0 2px, transparent 2px 7px);
}
```

- 霧層用 `::before` 疊在牌上、`pointer-events: none`，不影響點擊與判定。`.pile` 是 `preserve-3d` 容器，實作時要確認圖層在牌面之上；必要時加 `transform: translateZ(6px)`。
- 不用 `backdrop-filter`（手機成本高）、不用 `mix-blend-mode`（部分 GPU 會掉幀）。
- NOVA 面板的 `.chip` 提示同步由 4px 提到 8px，僅為一致性。

### 3.2 效能預算

- 受影響元素：每局最多 3 軌 ×（頂牌＋殘影）≈ 6～8 張卡，每張 3 個被濾鏡元素（`.big`／`.sym`／`.corner`）＝約 18～24 個；霧層 3 個。
- 模糊半徑不改變濾鏡的漸進成本量級；主要成本仍是元素數量。
- 驗收時用 DevTools CPU throttle ×6 與手機實機各跑一次，幀率不得比改前低超過 10%（【推測】需實機確認）。

## 4. 邊界條件

| 情境 | 預期 |
| --- | --- |
| `?nophys` | 霧化照常（純 CSS，不依賴物理碎片） |
| `prefers-reduced-motion` | 照常；本方案沒有動畫，不需要另寫 media query |
| 本地雙人（左右／上下分割） | 兩邊各自依 `S.fogUntil` 套用；不改雙人「關閉粒子／掃描線」的規則 |
| 線上多人 | 只影響本機顯示；伺服器與判定不變 |
| 手機 390×844 | 數字不可辨識；霧層不擋操作 |
| 色弱模式 `body.cb` | 待裁決（Q-F4）：目前顏色是色弱玩家的主要線索，數字被遮後只剩顏色＋紋路 |
| 低階顯卡／省電模式 | 霧層是靜態漸層；必要時可在 `graphicsQuality === 'low'` 只保留 blur、不加霧層 |

## 5. 測試與驗收

### 5.1 自動

- `npm test`：預期不變（純 CSS 不進 Node 測試）。
- `node tests/browser/match-golden.mjs`：預期逐位元不變。
- 新增 `tests/browser/fog-visibility.mjs`（Playwright）：
  1. 進對局、設 `ME().fogUntil`，確認 `#camera.fogged`。
  2. 以 `getComputedStyle` 檢查 `.big` 的 `filter` 包含 `blur(14px)`。
  3. 截圖（僅本機產物，不進 repo）。
  4. `?nophys`、雙人分割、手機 viewport 各跑一次，無 console error。
- 既有 `tests/browser/` 的對局流程測試不得因霧層而點不到牌（`pointer-events: none`）。

### 5.2 手動（製作人）

| # | 操作 | 預期 |
| --- | --- | --- |
| 1 | 被 NOVA 霧化，正常視距看牌 | 看不到數字與圖騰；看得出顏色與牌形 |
| 2 | 霧化中做顏色共鳴 | 仍可依顏色完成（若 Q-F2 選保留顏色） |
| 3 | 霧化中看角落數字 | 一樣不可辨識 |
| 4 | 淨化／流明解除 | 立刻恢復清晰，無殘留霧層 |
| 5 | `?nophys` | 與正常模式一致 |
| 6 | 雙人局互相放霧化 | 只有被放的那一邊變霧，另一邊正常 |
| 7 | 手機 | 可辨識度與桌機一致；操作不卡 |
| 8 | 色弱模式 | 依 Q-F4 的裁決 |

## 6. 施工切法

1. 只改 `index.html` 的 CSS（方案 A）＋新增 `tests/browser/fog-visibility.mjs`。
2. `src/config.js` 只改 `FOG.novaHit`（0.75→0.70，Q-F6）；不動 `src/engine/*`、`src/deal.js` 的規則。
3. golden 不需重擷；若意外有差異，代表動到了規則，必須退回。
4. 文件：README 的霧化描述、`docs/acceptance-tests.md` 追加 W17 驗收、`docs/handoff-construction.md` §3／§5、`docs/backlog.md` N12 標記完成。

## 7. 裁決（2026-10-29，Yung）

| 編號 | 問題 | 裁決 |
| --- | --- | --- |
| Q-F1 | 霧化強度 | **方案 A**：`blur(14px) brightness(.55) contrast(.85)`＋靜態霧層 |
| Q-F2 | 遮蔽範圍 | **數字＋圖騰不可辨識**，顏色與輪廓保留 |
| Q-F3 | 霧層與低畫質 | **要霧層**；低畫質只保留 blur、不加霧層 |
| Q-F4 | 色弱模式 | **同等對待**，驗收時確認顏色紋路仍可辨 |
| Q-F5 | 雙人局 | **照常套用** |
| Q-F6 | FOG 數值 | **同步放寬**：`novaHit` 0.75→**0.70**；費用與時長不動 |

## 8. 施工紀錄（2026-10-29，`docs/fog-visibility`）

- `index.html`：`.fogged` 的 `.big`／`.sym`／`.corner` 改為 `blur(14px) brightness(.55) contrast(.85)`；新增 `.fogged .track .pile::before` 靜態霧層（`pointer-events: none`、`translateZ(6px)`）；`body.low-q` 時移除霧層；NOVA 面板的 `.chip` 模糊由 4px 提到 8px。
- `setGraphicsQuality()`：同步 `body.low-q`。
- `src/config.js`：`FOG.novaHit` 0.75→0.70（Q-F6）。
- `tests/browser/fog-visibility.mjs`：桌機、手機、`?nophys`、雙人各自套用；檢查濾鏡、霧層、低畫質與解除後恢復。
- `tests/new-cards.test.mjs`：W10d 的 FOG 斷言同步為 0.70（命中 0.6×0.70＝0.42）。
- 測試：`npm test` 455／455；`fog-visibility` PASS；`match-golden` PASS 且**逐位元不變**（golden 的 FOG 沒有實際打到 NOVA）。
- 截圖（本機，不進 repo）：`test-screenshots/fog-current.png`（改前）、`fog-strong.png`（改後）。

> 未做：真人可辨識度盲測、低階手機實機幀率；等 W5／實機試玩補。
