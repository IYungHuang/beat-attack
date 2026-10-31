# W18c 靜謐場景（賜福）施工指引：互動表與施工裁決

> 設計：`docs/design/w18c-serene-blessing-design.md`；計畫：`docs/construction/w18c-serene-blessing-plan.md`。
> 標記：**【定案】** = 已在程式與測試中成立；**【待製作人】** = 需要製作人看；**【推測】** = 數值未經 sim 量測。

## 一、卡牌互動表

賜福（賜牌／水晶百合）**不是卡**：不經 `applyControl`／`castQ`／`resist`，不進控制上限，不給免疫，不被反制。

| 機制 | 賜牌（`card`，牌物件旗標 `blessed`） | 水晶百合（`lily`，`energyCapBonus`） |
| --- | --- | --- |
| FAKE（偽訊號） | **【定案】** 被偽裝的牌 `trap = true`，被「非 trap」條件排除，不會被賜福（預告軌若是假牌就往相鄰軌找）。 | 無互動。 |
| 陷阱／鬼牌／已 banned／已拍／本來就是目標牌 | **【定案】** 都不可被賜福（測試 `card-fallback-adjacent`）。 | 無互動。 |
| 跑車撞掉／拍走 | **【定案】** 標記在牌物件上，牌消失標記消失；沒有殘留狀態。 | 無互動。 |
| 共鳴 | **【定案】** 被賜福的牌是普通的法則目標牌，共鳴資格不變（沒有 `joker`、沒有 `banned`）。 | 無互動。 |
| 雙生（殘影相同點數／圖騰） | **【定案】** 賜福前已是雙生的牌本來就是目標，不會被賜福。賜福後的牌與殘影的雙生關係照一般規則。 | 無互動。 |
| 法則切換 | **【定案】** 降臨時以 `world.law` 當下為準；之後法則換了，這張牌只算普通牌（`cardIsTarget` 重新判斷），`blessed` 的額外能量仍在拍中時發放。 | 無互動。 |
| 躁動的駭客／警察 | 不會同場（場景只有一種）。若手動擺出：`blessed` 牌若被蓋 FORBIDDEN，`banned` 優先（拍了沒作用）。 | 無互動。 |
| CLEANSE／LUME（寵物） | 不是控制，沒有東西可清。 | 不是控制；不清延長。 |
| TIMESTOP | **【定案】** 降臨／生效那一步時停中的一側跳過。 | **【定案】** 同左（測試 `lily-timestop-skip`）。 |
| FOG／LOCK／REVERSE／NOISE | 照一般規則影響 NOVA 拍中機率（`onBless` 套用 `fog`／`rev`／`noi` 係數）；LOCK 的軌 NOVA 不排出手。 | 無互動。 |
| STEAL（偷能量） | 偷走的是目前能量，與賜福無關。 | **【定案】** 延長期間 STEAL 偷來的能量上限為 `100 + capBonus`。 |
| 退還能量（取消排隊施法、被抵抗退一半、時停結束獎勵、寵物退還） | 無互動。 | **【定案】** 上限一律 `100 + capBonus`（`match.js` 各處硬寫的 100 已改；測試 `clamp-paths-honor-bonus`）。 |
| 成長天賦 `energyMax`／FLOW／`energyRegenPct` | 拍中的額外能量走 `addEnergy`，吃 FLOW 與成長；NOVA 路徑不吃。 | 百合的補給**不吃** FLOW／成長（直接 `+lilyEnergy`）；延長量與天賦上限相加。**【待製作人】** 若要吃 FLOW，改一行。 |
| NOVA 能力卡施放 | 無互動。 | 能量變多後門檻不改，只是更容易放。 |
| 連擊、疊層 | 拍中算一次普通目標牌命中；沒拍被蓋過**不算漏拍、不斷連擊**（`deal()` 與 `novaAi.onDeal` 的漏拍判斷排除 `blessed`）。 | 無互動。 |

## 二、施工裁決

- **額外能量的位置**：玩家路徑加在 `slap` 的 `hit()` 呼叫點（牌物件 `c` 在手），不加在 `hit()` 內（`hit` 只收軌道 id）。
- **賜福牌不算漏拍**：`blessed` 同時是 `lawMatch` 目標，若不排除，沒拍就被蓋過會被算成漏拍，違反設計「沒點沒有損失」。
- **百合生效步位**：`meta.lilySteps = ceil((grow + show + pour) / 步秒數)`，由 BPM 算；引擎不讀 BPM。
- **亂數鍵**：`'scene-bless'`（預告軌）；NOVA `onBless` 沿用 `'nova-deal'` 流、步位 `c.step + 2000003`，只在靜謐場景才會走到。
- **原型期**：`SCENE_CFG` 不進 `CONFIG`，不改 `cfgHash`；只在 `?scene=serene` 單人對 NOVA 開。

## 三、sim 結果

`node tools/sim-suite.mjs --runs 500`（參考玩家、全部曲目中位數，勝率 %）。**全部【推測】**：模擬玩家沿用既有目標牌參數，不會特地搶被賜福的牌、也不會「預告時先排好牌路」，所以只估下限；沒有靜謐場景的真人 `.bareplay`，不能校正（`w10e-guidance.md` §3）。

| 場景 | easy | normal | hard | hell | 相對不開場景的最大差 |
| --- | --- | --- | --- | --- | --- |
| 不開場景（基準） | 81.0 | 53.0 | 27.6 | 9.2 | — |
| `--scene serene --scene-kind card` | 82.0 | 50.6 | 25.4 | 9.2 | −2.4（normal） |
| `--scene serene --scene-kind lily` | 81.6 | 48.8 | 27.6 | 9.0 | −4.2（normal） |
| `--scene serene --scene-kind mix` | 83.4 | 49.6 | 26.4 | 9.2 | −3.4（normal）、+2.4（easy） |

- 四個難度的中位數都在目標 ±5 內，**沒有調任何數值**。
- 百合讓 normal 中位數比基準低 4.2（接近 −5 的邊界）：雙方各得 +20 能量，NOVA 拿去多放能力卡，而模擬玩家沒有利用延長的能量條與「搶被賜福牌」；真人玩家的結果可能不同。**【待製作人】試玩後若覺得百合偏向 NOVA，優先調低 `lilyEnergy`（20）或只讓玩家側受益；不要先動 NOVA 參數。**
