# W18b 躁動場景事件（駭客／警察）施工指引

> 設計：`docs/design/w18b-dystopia-hacker-police-design.md`　計畫：`docs/construction/w18b-dystopia-plan.md`
> 互動表依 `card-design-review` 的「二、互動表」逐格填寫。**場景事件不是卡**：不進 `CONFIG.abil`、不進控制上限、不走 `cast`／`applyControl`／`resist`。
> 標記：**【預設】** = 計畫的預設裁決，已照做並有測試；**【待製作人看】** = 我先定了，不阻擋施工，製作人可推翻；**【推測】** = 未經 sim 量測。

## 一、規則摘要（引擎已實作）

| 項目 | 規則 | 位置 |
| --- | --- | --- |
| 排程 | 事件小節第 0 步 `sceneSweep`（只讓畫面開演，引擎發 `sceneGo`）；第 `SCENE_CFG.actStep[kind]`（hack 6／police 8）步 `sceneAct`（規則生效）【推測】 | `schedule.js`、`match.js` `sceneAct` |
| 駭客 | 作用中軌道、至少一側頂牌「存在、未拍、非 trap、非 joker、非 banned」→ `scene-hack` 抽一軌；各側該軌符合者改成 `joker + hacked`（`num 0／color JOKER／sym ★／fx null`） | `match.js` |
| 警察 | 各側各自看：有「存在、未拍、未 banned 的 joker」頂牌 → 全部 `banned`，不誤傷；沒有 → 共用 `scene-police(bar,0) < 0.5`【推測】才誤傷，`scene-police(bar,1)` 挑軌 | `match.js` |
| banned 牌 | 拍了不 `slapped`、不計分、不斷連擊（發 `bannedSlap`）；不算目標；不能當雙生／PAIR10 的前一張；該側頂牌有 banned → 共鳴 `bad` | `slap`、`harmEvalEx`、`isTwin`、`lawMatch`、`cardIsTarget` |
| 跳過 | 時停中的一方、沒開的 NOVA 跳過，不另外重抽 | `sceneAct` |
| 持續 | 旗標跟著那張牌物件；該軌發下一張牌就消失（`deck.cardAt` 共用牌堆不動） | — |

## 二、互動表

| 機制 | 駭客小丑牌（`hacked`） | FORBIDDEN（`banned`） |
| --- | --- | --- |
| ABSORB／MIRROR／DECOY | **【預設】** 不經 `cast`，不能被攔、反射或誘餌；不退能量 | 同左 |
| CLEANSE | **【預設】** 不清、不還原。CLEANSE 只看 `controlledAt`／煙，場景事件不算控制 | **【預設】** 不清。`banned` 不是控制效果 |
| 控制上限與免疫 | 不算控制、不佔上限、不給免疫 | 同左 |
| TIMESTOP | 時停中的一方不被改（`sceneAct` 跳過）；時停結束後新發的牌不受影響 | 同左 |
| OVERDRIVE／DOUBLE／FLOW | 當鬼牌計分：拍中缺口＝一般命中（含倍率、DOUBLE 小節加倍照舊）；不需要時拍＝`jokerWrongPenalty` | 沒有分數，倍率與連擊都不動 |
| FOG／LOCK | FOG：NOVA 對這張鬼牌的出手機率照鬼牌規則乘 `novaHit`。LOCK 中的軌**可以被改**，但鎖住時拍不了 | LOCK 中的軌可被蓋；拍鎖住的 banned 牌先發 `locked`（鎖的檢查在前） |
| FAKE | **【待製作人看】** FAKE 偽裝出來的牌 `trap = true`，被「非 trap」條件排除，所以**不會被駭、也不會被誤傷**。計畫原寫「FAKE 疊層的牌被駭後以小丑牌為準」，實作上是直接跳過 | 同左（被偽裝的牌不會被誤傷；原本就是 joker 的不受 FAKE 影響，會被蓋） |
| REVERSE | NOVA 對鬼牌的出手機率乘 `novaHit`（沿用 `onDeal` 的鬼牌規則） | 無 |
| SKIM／STEAL | SKIM：鬼牌命中得分照常被抽成。STEAL：**【待製作人看】** 尚未逐格驗證搶到的牌若是 hacked／banned 的處理，施工時不動 STEAL | SKIM：沒有得分可抽 |
| 共鳴、連線 | 鬼牌參與共鳴（萬用 1～9）。駭客可能讓缺口出現，NOVA／模擬玩家會在 `sceneHack` 後重判；`harmKey` 重置，下一拍可重新評估 | 該側頂牌只要有 banned，共鳴 `bad`（方案 B）；NOVA 已排的共鳴若快照含 banned，結算時作廢 |
| 疊層 | 無直接影響（沒有額外計分） | 無 |
| 悍馬煙霧／跑車 | 躁動場景與霓虹場景互斥（`world.sceneFx.scene` 只有一種），沒有同局互動 | 同左 |
| 雙生／法則 | 被駭的牌失去 RES／ABL／雙生／法則目標資格；`PAIR10` 的前一張是 joker 時不成立（既有規則） | 當前一張時，下一張不成雙生、不成 `PAIR10` |
| 漏拍 | 被駭前是目標的牌不再是目標，沒拍不算漏拍 | 被蓋前是目標的牌不再是目標，沒拍不算漏拍、不斷連擊 |

## 三、NOVA 與模擬玩家

- **NOVA**（`novaAi.js` `onHack`）：自己那側的牌被駭時，取消這張牌原本排好的決策（含含這張牌的共鳴快照），照 `onDeal` 的鬼牌規則（`cfg.jokerAi`）重判一次；亂數用 `nova-deal` 流、步位 `c.step + 1000003`，只在躁動場景才會走到，**不影響不開場景時的亂數取用順序**。banned：出手結算（`aiInput`）看到 `banned` 就發 `aiAct res:'banned'`，不計分、不斷連擊、不標 `slapped`。
- **模擬玩家**（`playerAi.js`）：`sceneHack` 命中自己那側時，只重走鬼牌判定（不動 `lastDeal`）；永不拍 banned 牌，桌上有 banned 時也不按共鳴（擋下的次數記在 `stats.bannedSkips`，用到才設）。數字【推測】，等有躁動場景的真人回放再校正（`w10e-guidance.md` §3）。

## 四、golden／sim 影響

- `match-golden`、`music-golden`：不開場景時牌物件與 `snapshot()` 沒有 `hacked`／`banned` 鍵，逐位元不變（`tests/scene-dystopia.test.mjs` 有專門測試；`match-golden` PASS）。
- 新亂數鍵：`scene-hack`、`scene-police`；`scene-kind` 沿用（躁動用自己的種類表）。
- sim：`node tools/sim-nova.mjs <曲> --human --scene dystopia [--scene-kind mix|hack|police]`。全曲目對照在 Task 6 量測，結果附在本文件末。
