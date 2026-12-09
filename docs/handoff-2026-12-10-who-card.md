# 交接：2026-12-10（存檔位之後、報到人事卡進行中）

worktree：`.claude/worktrees/umbra-pulse-font-specimen`。溝通用語：打歌那段叫「一曲」；一曲在故事裡＝該次行動的完成度與成敗（「打拍子＝駭入」是舊設定）。新畫面一律實物風（assets/art/earth-desk/）。推送／合併要等製作人說。

## 已合併
- #250 本機玩家＋3 存檔位、「誰在值班」實物風選擇畫面、💾 已存檔膠帶、第一次結算存檔說明便條、教學標籤（牌組展開狀態）修正。

## 分支 1：`fix/lock-tag-unroll`（未推送，已打包安裝到 /Applications）
- `bbdcece` 3D 海報牆：按「掀開案牆」後海報從卷軸飛出約 1 秒，「完成教學 1·2 解鎖」膠帶要等那張海報落定才出現（`src/posterWall.js` 加 `.wall-settled`；`src/theme.css`；`tests/browser/lock-tag.mjs` 用 http 伺服器測 3D 牆）。這才是製作人截圖的真正原因。
- `206fd15` 桌面版固定埠 47613（`electron/main.js`）：原本隨機埠 → localStorage 每次是新網址 → 每次開都是新存檔（製作人機器上有 4 份散落存檔，未搬移）。已實測 `curl 127.0.0.1:47613` 200。
- 回歸已過：unit、lock-tag、earth-wall、cosmos、story-nudge、save-slots。待：製作人說推送合併。

## 分支 2：`feat/who-card`（從 main 切，不含分支 1；未推送）
- 製作人選「先做人事卡（C），開場漫畫等試玩後再議」並核可設計：`docs/superpowers/specs/2026-12-09-who-card-design.md`；計畫：`docs/superpowers/plans/2026-12-09-who-card.md`。
- 已實作（WIP commit）：`#whoCard` 疊層＝人事卡（名冊名字、P-0n、夜班新人、北港地下據點、報到日、照片待補章）＋阿哲的信；「報到」或 Enter → 蓋紅章 0.65 秒收走，`profile.toldWho` 存檔。呼叫點：開場 `onClosed`、`closePlayerPick()`、換存檔位重新載入（`bootSwitched`）。測試環境（無開場）不會自己跳出。四語文字 `who.*`（英法譯名沿用 Azhe／Old Zhou／Xiaoman／Lin Wei）。
- `tests/browser/who-card.mjs` 已過；桌機與 844×390 截圖看過。
- **待做**：
  1. 回歸跑到一半（who-card save-slots cosmos story-nudge story-bridge lock-tag two-player match-golden，`npm test` 也要）。預期風險：`save-slots` 第二段換存檔位重新載入後，新存檔位會跳出人事卡擋住 `#btnPlayers` → 測試裡先按 `#whoCardOk`（或種子設 `toldWho`）。
  2. 修好後把 WIP commit 訊息補正（或另加 commit），請製作人看截圖、說推送合併。
  3. 兩個分支都合併後，從 main 重新 `npm run dist:electron` 並安裝（先確認 App 沒在跑：`pgrep -x "UMBRA PULSE"`）。

## 盲測剩下的大項（做之前先問方向）
無聲也能抓拍（視覺節拍器）、開場太陽系星球名稱、開場漫畫（B，試玩後再議）。

## 已知小問題（沒修）
選擇畫面 Tab 可跑到後方選單；名冊壞掉時開機會用修好的名冊蓋掉；`home-theme.mjs` 在 main 上本來就壞（`#btnHomeTheme` 已不存在）。
