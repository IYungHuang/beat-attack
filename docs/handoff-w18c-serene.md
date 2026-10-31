# Handoff：W18c 靜謐場景事件（賜福：賜牌／水晶百合）

> 給製作人與下一個 session。先讀這份，再讀 `docs/design/w18c-serene-blessing-design.md`（設計）、`docs/construction/w18c-serene-guidance.md`（互動表、裁決、sim）、`docs/construction/w18c-serene-blessing-plan.md`（計畫）與 `CLAUDE.md`。
> **一句話：Task 1–8 全部做完、全部在本機分支 `feat/w18c-serene-scene`（worktree `/Users/appgongyong/beat-attack-wt-serene`），尚未推送、尚未開 PR。動態演出（光束、人形轉頭、粒子匯聚、百合長出／碎裂）有截圖與自動測試，但還沒有人在實機玩過；所有演出時間與數值都是【推測】。**

## 1. 現在的狀態

| 項目 | 狀態 |
| --- | --- |
| 分支／worktree | `feat/w18c-serene-scene`（從 `feat/w18b-dystopia-impl` 的 `6325725` 接出）；未推送 |
| 工作包 | Task 1 meta／排程／sim；Task 2 賜牌引擎；Task 3 能量上限與百合引擎；Task 4 互動表、NOVA／模擬玩家；Task 5 畫面接線；Task 6 光束與人形轉頭；Task 7 水晶百合；Task 8 sim、文件 |
| 測試 | `npm test` 全過；`match-golden`、`music-golden` 逐位元不變；`BA_GPU=1` 的 `scene-serene`、`scene-car`、`scene-hummer`、`scene-dystopia` 通過 |
| sim | 見 guidance §三：四個難度中位數都在目標 ±5 內；百合 normal −4.2（接近邊界），沒有調任何數值【推測】 |

## 2. 怎麼開

> **W18d（2026-10-31）起**：不必帶網址參數——對戰 NOVA 與每日挑戰依主題自動帶入（霓虹＝跑車／悍馬、躁動＝駭客／警察、靜謐＝賜福），設定可關；`?scene=` 留給測試，見 `docs/construction/w18d-guidance.md`。


- `?scene=serene`：對戰 NOVA，由種子決定賜牌或百合（mix）。
- `&sceneKind=card`、`&sceneKind=lily`：只看其中一種；可加 `&split=pve` 看 NOVA 側。
- 沒帶參數時什麼都不載入（百合模型約 740 KB 只在 `?scene=serene` 載入）。
- sim：`node tools/sim-nova.mjs <曲> --human --scene serene --scene-kind mix|card|lily`；全曲目 `node tools/sim-suite.mjs --scene serene --scene-kind lily`。
- 驗收項：`docs/acceptance-tests.md` §C 的 W18c。

## 3. 規則一頁（細節在設計與 guidance）

- **賜牌**：事件前一小節預告一條軌；小節第 6 步，各側該軌頂牌（預告軌不適合就往相鄰最近軌）依「當下」法則轉成目標牌（`blessed`）。點中照一般規則計分，額外 +15 能量；沒拍被蓋過不算漏拍、不斷連擊。
- **水晶百合**：事件小節開頭長出（4 拍）、展示（4 拍）、碎裂注入（2 拍），生效步位 = 小節開頭 + `lilySteps`（W18c-2 起固定 40 步，與 BPM 無關）。雙方各 +20 能量，超出上限的部分變成暫時延長，維持 64 步後縮回，超出的能量捨棄。
- 場景事件不是卡：不進控制上限、不能被反制。時停中的一方、沒開的 NOVA 跳過。

## 3b. W18c-2 演出升級（試玩回饋後，同分支）

製作人試玩回饋「不夠華麗、百合開花不順、沒有神聖感、掉幀」後，依設計稿附錄的裁決（3D 發光、目光光源、白金百合、以拍計）重做演出；計畫 `docs/construction/w18c2-serene-fx-plan.md`，裁決與分鏡見 guidance §四。

- 新檔：`src/sereneGl.js`（WebGL 發光疊層）、`src/sereneCloud.js`（百合點雲預計算）。`src/sceneSerene.js` 的 2D 圖層保留作備援。
- 百合時長改以拍計（4＋4＋2＝10 拍＝40 步，與 BPM 無關）；120 BPM 結果不變。
- 實機 GPU 幀時間：百合平均 16.63 ms、最大 17.8 ms；賜牌平均 16.65 ms、最大 37 ms（178 幀中 1 幀 > 25 ms）。

## 3c. W18c-3 減法（第二次試玩後，同分支）

製作人回饋「看不懂哪張牌被賜福、不知道要做什麼」、仍掉幀、音效不需要，並否決用說明文字。依設計稿附錄二重做：賜牌＝金色的牌＋拍中金光飛進能量條（純 CSS／DOM），百合只留中央點雲、注入改金光，音效全拿掉，百合預先編譯。細節 guidance §五、計畫 `docs/construction/w18c3-serene-clarity-plan.md`、驗收 §C W18c-3。

## 4. 已知限制與待製作人決定

1. **水晶百合模型授權**（2026-10-31 製作人確認）：作者 gavin 以 Meshy AI 生成、CC BY 4.0；已列入 README 與設定面板「素材授權」。
2. **百合的樣子**：Meshy 模型粒子化後，花朵偏扁平斜向，看起來像細長植物；是否像水晶百合要製作人判斷，不滿意可重新生成再跑 `assets/models/README.md` 的重建流程。
3. **人形不再參與賜福**：W18c-3 砍掉人形轉頭與光柱，三個主題的賜福演出相同。
4. **動態沒有人在實機看過**：光束亮度曲線、粒子匯聚、百合堆疊與碎裂的時間與力道全是設定值；驗收項見 acceptance §C。
5. **百合偏向 NOVA 的疑慮**：sim 顯示百合讓 normal 中位數低 4.2（guidance §三）；模擬玩家不會利用延長的能量條。
6. **`SCENE_CFG` 仍在原型期**：沒進 `CONFIG`、不改 `cfgHash`；正式開放（綁主題或選單、線上對戰）另案一起決定，連同霓虹與躁動。
7. **躁動後續修正要 merge 同步**：本分支從 `6325725` 接出，缺躁動 Task 7（成組 6 次、感染、小丑牌 16.25%，`603d594`）；兩邊都動 `scene.js`、`schedule.js`，合併時注意衝突。

## 5. 不在本工作包內

- 靜謐線稿人形圖層（其他主題）、NOVA 面板上的百合演出。
- 推送、合併、開 PR：等製作人說。
- 模擬玩家「看到被賜福的牌」的行為校正（需真人回放）。
