# W20 甩牌（FLICK）施工指引

> 設計：`docs/design/flick-card-design.md`（§11 為施工中的最終裁決）。分支 `feat/w20-flick`。
> 狀態：施工完成，待製作人試玩。

## 1. 範圍
- 單人對 NOVA（一般對戰、每日挑戰）：目標牌依 NOVA 難度變成甩牌（簡單 10／普通 20／困難 30／地獄 30%，`BA.FLICK_CFG.rate`）。
- 不做：本地雙人、線上（留給寵物開放本地雙人的工作包；雙人限定 P2 用手把也在那裡做）、教學與練習。

## 2. 規則（引擎，`src/engine/match.js`、`src/engine/novaAi.js`）
- `world.flick`＝`BA.flickInit(level)`（`src/flick.js`），開局傳入才有；沒有時所有甩牌程式碼不動，既有 golden 逐位元不變。
- 發牌當下決定箭頭：`flickMark`（只用 `erng('flick', 席位×8＋軌碼, 步)`）；同一軌連續兩張不同方向。陷阱、鬼牌、失效牌、賜福牌、偽訊號、靜默、奧義停發、教學不出。
- 拍中（PERFECT／GOOD）甩牌 → `side.flickWin`（`winMs` 400）＋ `flickOpen` 事件；`input(0, {type:'flick', dir})` 只看窗口內第一個方向，發 `flick {ok}`。
- 甩對 → `flickHit`：對手那一軌（方向 ← ↓ ↑ → ＝ A／S／D／F）被牌背蓋住 `coverMs` 600（`side.flickCover[軌]＝到期秒數`，發 `flickCover`）。
  - 已被蓋住或正被鎖軌／霧化／雜訊壓著 → `flickBlocked`。不走 `cast()`：不算控制、不給奧義計量、不觸發控制免疫。
  - NOVA 被蓋住：那張牌排好的拍牌以 `novaHit`（0.7）留下、否則取消（`erng('flick-cover')`，發 `flickCancel`）；期間新發的牌命中門檻 ×`novaHit`（`novaAi` 的 `x.flickSlow`，不取 nova-deal 亂數）。
- NOVA 拍中甩牌 → 以 `novaOk`（難度 0.40／0.55／0.70／0.80【推測】）甩對（`erng('flick-nova')`），發 `flick { side: 1, delayMs }`。
- 方向只指向對手有開的軌（只開三軌的段落不會指向沒開的那一軌）。
- 箭頭作廢（都發 `flickVoid`，畫面才熄得掉地板箭頭）：法則換掉後不再是目標（`flickVoidAll`，發 `flickVoid`）、駭客改小丑牌、警察蓋章。
- 回放：動作碼 `< v ^ >`；`flick` 參數寫進 meta（舊回放沒有＝不出甩牌）。

## 3. 畫面與操作（`index.html`、`src/input.js`）
- 方向：牌正下方地板的大箭頭（`.flickfloor`，`.track.flick-on`／`.flick-go`）。不放牌面（製作人：太擠）。
- 甩對：牌往該方向飛走（`flickFly`）；預設單人畫面時 NOVA 小面板那一軌蓋上青色牌背（`.chip.fcover`）。被蓋：牌背飛來蓋上、時間到掀走（`flickCoverFx`；我甩的青色、NOVA 的桃紅）。
- 操作：方向鍵；手把十字鍵 12～15、左搖桿（推過 0.6 觸發、回 0.3 內重新上膛）；觸控在軌道上點下後滑 28px。
- 地板箭頭在換牌、拍過、法則換段、駭客、蓋章、跑車清桌、NOVA 拍過（分割畫面）時熄掉。閃亮只動 opacity（120Hz 規則）；120Hz 實機未量。
- 測試網址：`?flick=1`／`?flick=0`／`?flick=0.5`。

## 4. 測試
- `tests/flick.test.mjs`（15 項，含亂數隔離：甩牌開著但不甩時 NOVA 決策序列不變）、`tests/input.test.mjs`（手把甩牌）。
- `tests/browser/flick.mjs`（箭頭、方向鍵甩、蓋牌、回放 meta、?flick=0）。建議 `BA_GPU=1`。
- `tests/browser/match-golden.mjs`：新增 `deck-flick`（困難 30%，三張甩對兩張）；既有情境在 bot 裡明確關掉甩牌。

## 5. 平衡（sim，2026-11-02，`--ref`，每曲 300 場；模擬玩家甩對率 0.6【推測】）
| | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 不開甩牌 | 81.0 | 52.0 | 27.7 | 9.3 |
| 開甩牌 | 79.7 | 48.7 | 26.0 | 10.7 |
- 都在目標 ±5 內，不校正。甩對率 0→1 對 NOVA 分數只差約 2%：干擾很輕（被蓋住那一軌常常 NOVA 已拍完或不是目標牌）。試玩若覺得甩中沒感覺，先調 `coverMs`／`novaHit`，不動機率。
- 這張表不含寵物與奧義；hard 在 Lv3 寵物＋奧義下超標的問題仍待試玩回饋（與甩牌合併一次校正）。
- `node tools/sim-nova.mjs <曲> --ref --flick [--flick-ok 0.6] [--flick-rt 0.15]`；`sim-suite` 會轉傳。
