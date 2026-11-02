# W20 甩牌（FLICK）施工指引

> 設計：`docs/design/flick-card-design.md`（§11 為施工中的最終裁決）。分支 `feat/w20-flick`。
> 狀態：施工完成，待製作人試玩。

## 1. 範圍
- 單人對 NOVA（一般對戰、每日挑戰）：目標牌依 NOVA 難度變成甩牌（玩家不分難度 50%，`BA.FLICK_CFG.rate`；NOVA 的牌 25／35／45／45%，`novaRate`，引擎在 `flickMark` 依 `si===1 && kind==='ai'` 選用，舊參數沒有 `novaRate` 就兩邊都用 `rate`。歷程：10／20／30／30 → 25／35／45／45 → 玩家 50%，製作人 2026-11-02）。
- 不做：本地雙人、線上（留給寵物開放本地雙人的工作包；雙人限定 P2 用手把也在那裡做）、教學與練習。

## 2. 規則（引擎，`src/engine/match.js`、`src/engine/novaAi.js`）
- `world.flick`＝`BA.flickInit(level)`（`src/flick.js`），開局傳入才有；沒有時所有甩牌程式碼不動，既有 golden 逐位元不變。
- 發牌當下決定箭頭：`flickMark`（只用 `erng('flick', 席位×8＋軌碼, 步)`）；同一軌連續兩張不同方向。陷阱、鬼牌、失效牌、賜福牌、偽訊號、靜默、奧義停發、教學不出。
- 拍中（PERFECT／GOOD）甩牌 → `side.flickWins` 加一個窗口（`winMs` 875，每張各自一個；製作人 2026-11-02：扇形拍中才出現，0.5→0.7，試玩後再加 25%）＋ `flickOpen`；`input(0, {type:'flick', dir})` 的 `dir`＝選的扇形＝對手的軌序（0～3），給最早、還沒過期的那個窗口，發 `flick {best}`。
- 甩 → `flickHit`：牌背飛到對手選中的那一軌上方**飄著**（`side.flickCover[軌]＝{ ms, until: null }`，發 `flickCover`），不影響現在那張牌；那一軌**下一張**發下的那一刻蓋下去並計時 `ms`（推薦份 `coverBestMs` 900、其他 `coverMs` 600；發 `flickCoverNext { until }`），時間到掀開。飄著時那一軌被關掉＝`flickCoverEnd`。同一軌飄著或蓋著時不接第二張（`flickBlocked`）。（製作人 2026-11-02：「打下一張」；牌在空中旋轉飄蕩，要作用時再蓋上去。）
  - 已被蓋住或正被鎖軌／霧化／雜訊壓著 → `flickBlocked`。不走 `cast()`：不算控制、不給奧義計量、不觸發控制免疫。
  - NOVA 被蓋住的牌（蓋下去那張與蓋住期間的新牌）命中門檻 ×`novaHit`（0.7）（`novaAi` 的 `x.flickSlow`，不取 nova-deal 亂數）；該拍卻沒拍到時發 `flickFoil`（畫面：NOVA 那一格紅閃＋抖＋✕）。
- NOVA 拍中甩牌 → 以 `novaOk`（難度 0.40／0.55／0.70／0.80【推測】）出手，一律照推薦那一份（所以蓋玩家都是 0.9 秒）（`erng('flick-nova')`），發 `flick { side: 1, delayMs }`。
- 方向只指向對手有開的軌（只開三軌的段落不會指向沒開的那一軌）。
- 箭頭作廢（都發 `flickVoid`，畫面才熄得掉地板箭頭）：法則換掉後不再是目標（`flickVoidAll`，發 `flickVoid`）、駭客改小丑牌、警察蓋章。
- 回放：動作碼 `< v ^ >`；`flick` 參數寫進 meta（舊回放沒有＝不出甩牌）。

## 3. 畫面與操作（`index.html`、`src/input.js`）
- 扇形：牌正下方的全息投影（`.flickfloor`：地板光盤、光錐、往後仰 68° 的扇形＋殘影、掃描線），份數＝對手開著的軌數、推薦那一份金色；**只在拍中甩牌後的窗口內彈出**（製作人 2026-11-02：先亮等於提示「按這張」），拍中飄字隨之搬到牌上方。不放牌面（製作人：太擠）。軌道標頭只留按鍵字母。
- 甩：牌往扇形選中那一份的方向飛走（`flickFly`）。牌背飄著（`flickHoverStart`，旋轉＋上下飄）→ 那一軌發下**該拍的牌**時才俯衝蓋下（不該拍的牌發下時繼續飄；製作人 2026-11-02 選 A）、斜 45～70° 順時針露出左上與右下角標（`flickSlam`）→ 掀開（`flickCoverLift`）。NOVA 小面板：飄著＝格子上方一張小牌背（`.chip.fhover`）、蓋著＝`.chip.fcover`、沒拍到＝`.chip.ffoil`。甩牌相關的說明文字全部拿掉，只用動作（製作人：少一點解說）。
- 操作：方向鍵 ← ↓ ↑ → 依序對扇形由左到右（三份時 ← ↑ →，↓ 也算中間）；手把十字鍵同鍵盤、左搖桿依推的角度選（推過 0.6 觸發、回 0.3 內重新上膛）；觸控在軌道上點下後依滑的角度選。
- 地板箭頭在換牌、拍過、法則換段、駭客、蓋章、跑車清桌、NOVA 拍過（分割畫面）時熄掉。閃亮只動 opacity（120Hz 規則）；120Hz 實機未量。
- 測試網址：`?flick=1`／`?flick=0`／`?flick=0.5`。

## 4. 測試
- `tests/flick.test.mjs`（15 項，含亂數隔離：甩牌開著但不甩時 NOVA 決策序列不變）、`tests/input.test.mjs`（手把甩牌）。
- `tests/browser/flick.mjs`（箭頭、方向鍵甩、蓋牌、回放 meta、?flick=0）。建議 `BA_GPU=1`。
- `tests/browser/match-golden.mjs`：新增 `deck-flick`（困難：玩家 50%／NOVA 45%，三張甩對兩張；2026-11-02 機率改動後重擷）；既有情境在 bot 裡明確關掉甩牌。

## 5. 平衡（sim，2026-11-02，`--ref`，每曲 300 場；模擬玩家甩對率 0.6【推測】）
| | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 不開甩牌 | 81.0 | 52.0 | 27.7 | 9.3 |
| 開甩牌 | 79.7 | 48.7 | 26.0 | 10.7 |
- 都在目標 ±5 內，不校正。甩對率 0→1 對 NOVA 分數只差約 2%：干擾很輕（被蓋住那一軌常常 NOVA 已拍完或不是目標牌）。試玩若覺得甩中沒感覺，先調 `coverMs`／`novaHit`，不動機率。
- 這張表不含寵物與奧義；hard 在 Lv3 寵物＋奧義下超標的問題仍待試玩回饋（與甩牌合併一次校正）。
- `node tools/sim-nova.mjs <曲> --ref --flick [--flick-ok 0.6] [--flick-rt 0.15]`；`sim-suite` 會轉傳。
