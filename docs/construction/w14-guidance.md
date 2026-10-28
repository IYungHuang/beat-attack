# W14：寵物形態、Lv3 目標任務與特殊奧義（施工指引骨架）

> 狀態：**設計已裁決，未施工**（2026-10-28）。完整設計與裁決見 [w13-guidance.md](w13-guidance.md) §5、§9（Q-P22、Q-P26、Q-P32～Q-P47，全部照建議）。
> 依賴：W13a（戰鬥圖騰 `buildTotem`、`petFx`）、W13b（升級卡、`petSeen`）。
> 施工前要先把本文件補成完整指引（照 w11／w12／w13 格式：範圍、檔案指標、測試、sim 表）。

## 1. 分段（Q-P32：W14a → W14b → W14c）

| 段 | 內容 | 影響平衡 | 前置 | 估計 |
| --- | --- | --- | --- | --- |
| W14a | 每階段形態：Lv1 微光／新月（現行 W12d 模型）、Lv2 流明環／弦月（程式化配件＋調色）、Lv3 曙光／蝕月（各一個 Blender 新輪廓，約 3k 三角面、≤ 50 KB）；形態跟著羈絆等級自動切換，收藏頁預覽各階；W13b 升級卡接 `form` 參數播變身 | 否 | W13a、W13b | 2～3 人日【推測】 |
| W14b | Lv3 目標任務＋材料：曙光碎片／月砂；對 NOVA 單人 PvE 勝利 easy 1／normal 2／hard 3／hell 4（裝備中、Lv3、任務未完成），每日挑戰每天第一勝 +2；任務＝收集 24 → hard 以上試煉勝利 1 場；存檔 `petQuest` | 否 | W14a、B6 第 1～2 項、checksum v2 | 1.5～2 人日【推測】 |
| W14c | 特殊奧義：流明「曙光結界」、宵「蝕月」；手動、一場一次、第 8 小節後；只在對 NOVA 單人 PvE；寫進回放；sim 校正 | **是** | W14b | 3～4 人日【推測】 |

## 2. 施工前必查

- **鍵位衝突（Q-P42 施工前檢查結果）**：單人局 `q`／`w`／`e` 已是能力卡 1～3（`index.html` keydown 約 8771 行），雙人 P1 也是 `KeyQ/W/E`（`src/input.js`）。**`E` 不能用**。建議改用 **`R`**（單人局與雙人 P1 區都未使用、在 QWE 旁邊）；手機照裁決點寵物晶片。需製作人確認 `R`。
- 存檔 checksum v2（Q-P46）：`_ckv: 2`、納入 `petBond`／`petQuest`，舊 `_ck` 對得上就靜默改簽；先修 B6 第 1～2 項（＝B6a／B6b，施工指引 [b6-guidance.md](b6-guidance.md)）。B6 已施工（PR #107）：v2 已含 `petQuest`；**W14b 發材料與 `petQuest` 進度前必須檢查 `BA.punish.canEarnProgress(profile)`**（Q-S1 方案 B：篡改存檔不發）。
- 奧義 sim（Q-P44）：`tools/sim-nova.mjs` 加 `--pet-ult`、`--ult-policy first|smart`；Lv3＋奧義（smart）下校正玩家四難度維持 94.5／77.7／40.6／20.5 ±3；所有數字實測前標【估計】。
- golden：既有 fixture 逐位元不變；另加奧義 fixture。

## 3. 待補

- 每段的檔案／函式指標、測試清單、sim 結果表、施工順序。
