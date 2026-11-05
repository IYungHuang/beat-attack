# W26a 大牌演出接進真實對局

分支 `feat/w26a-arcana-match`。試作在 `spike/ui-ecg-cards`（`prototype/ui-match.html`），牌組文件 `docs/design/arcana-deck.md`。

## 範圍

純畫面，不碰規則：`src/engine/` 不改，`match-golden` 必須逐位元相同。

- 新增 `src/arcana.js`：只聽引擎事件、只讀狀態。`index.html` 的 `arcanaEvent()` 提供版面資訊。
- 新增 `assets/art/arcana/`：23 張大牌（霓虹教廷）。
- 不在範圍：卡片頁（W26b）、窄條版面（W26c）。既有的文字提示（`popAbility`、`castHit` 等）先保留。

## 行為

| 牌 | 事件 | 畫面 |
|---|---|---|
| 一般主動牌 | `ability`（ok、非 hex） | 從牌後翻出，停 0.7 秒，縮小飛到自己第二排，停 2 秒消失 |
| 攻擊牌（hex 7 張） | `castQueued` | 翻出停 0.35 秒，飛向對手；對手邊緣閃紅、紅框小牌半透明落下 |
| 攻擊牌生效 | `cast`（`hit`） | 小牌亮起，停到引擎狀態結束（淨化會一起收掉）；奪心者一次性，停 16 步 |
| 攻擊牌被擋 | `cast`（`resisted`／`absorbed`／`reflected`／`sanct`／`decoyed`／`ironWall`／`warded`） | 小牌直接淡掉 |
| 常駐牌 | 開局 | 第一排固定整局；按下時亮一下 |
| 傳說牌（奪心者、終曲） | 同上 | 多 0.3 秒閃光與金框 |

- 大牌與閃光都在牌後面（`#arcanaBack` z-index 1，`#scaler` 是 2），不擋牌、不擋輸入。
- NOVA 非牌桌檢視只有小面板，放不下大牌：不翻，直接從面板飛出；牌桌檢視（30% 半邊）大牌以寬度為準，不被切掉。
- 第二排會壓到牌（窄畫面）就改排在常駐牌右邊。`#pills`／`#pills2` 讓到小牌右邊。
- 三個主題先共用霓虹教廷這副牌：預設主題是躁動，只給霓虹多數玩家看不到。各主題有自己的圖再換。

## 注意

- 一小節可能只有 1.4 秒（快歌），大牌落地常晚於生效；攻擊牌因此只停 0.35 秒。要完全提前預告得動規則，不在此包。
- 線上：其他座位視為 v=1，以 `#lanPanels` 當飛行起點與終點。本包未以實際連線驗證。
- 瀏覽器測試：`node tests/browser/arcana-match.mjs`。
