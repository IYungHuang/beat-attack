# W18b 躁動場景事件（駭客／警察）施工指引

> 設計：`docs/design/w18b-dystopia-hacker-police-design.md`　計畫：`docs/construction/w18b-dystopia-plan.md`
> 互動表依 `card-design-review` 的「二、互動表」逐格填寫。**場景事件不是卡**：不進 `CONFIG.abil`、不進控制上限、不走 `cast`／`applyControl`／`resist`。
> 標記：**【預設】** = 計畫的預設裁決，已照做並有測試；**【待製作人看】** = 我先定了，不阻擋施工，製作人可推翻；**【推測】** = 未經 sim 量測。

## 一、規則摘要（引擎已實作）

| 項目 | 規則 | 位置 |
| --- | --- | --- |
| 排程 | 事件小節第 0 步 `sceneSweep`（只讓畫面開演，引擎發 `sceneGo`）；第 `SCENE_CFG.actStep[kind]`（hack 6／police 8）步 `sceneAct`（規則生效）【推測】。`sceneAct` 排在**同一步的 `deal`／`rdeal` 之後**（製作人裁決 RW1，2026-10-31：作用在發完牌之後桌上的牌，警察蓋的章不會被同一步的新牌蓋掉） | `schedule.js`、`match.js` `sceneAct` |
| 駭客 | 作用中軌道、至少一側頂牌「存在、未拍、非 trap、非 joker、非 banned」→ `scene-hack` 抽一軌；各側該軌符合者改成 `joker + hacked`（`num 0／color JOKER／sym ★／fx null`），**`t0` 重設為駭客當下**（反應時間從駭客起算，雙方相同；修正 1 C1） | `match.js` |
| 警察 | 各側各自看：有「存在、未拍、未 banned 的 joker」頂牌 → 全部 `banned`，不誤傷；沒有 → 共用 `scene-police(bar,0) < 0.5`【推測】才誤傷，`scene-police(bar,1)` 挑軌。蓋章時在牌上記 `banSeed`（bar×8＋軌序，畫面重繪印章用） | `match.js` |
| banned 牌 | 拍了不 `slapped`、不計分、不斷連擊（發 `bannedSlap`）；不算目標；不能當雙生／PAIR10 的前一張；該側頂牌有 banned → 共鳴 `bad` | `slap`、`harmEvalEx`、`isTwin`、`lawMatch`、`cardIsTarget` |
| 跳過 | 時停中的一方、沒開的 NOVA 跳過，不另外重抽 | `sceneAct` |
| 持續 | 旗標跟著那張牌物件；該軌發下一張牌就消失（`deck.cardAt` 共用牌堆不動）；被蓋過不算漏拍 | 測試：`banned／hacked 被新牌蓋過：真的發下一張（deal）…` |
| 畫面 | 製作人裁決（2026-10-31）：躁動事件**不顯示場景列**（前後都沒有文字）；只有牌面（駭客小丑牌、FORBIDDEN 印章）、音效、NOVA 小面板（`#rival` chip）／`split=pve` NOVA 軌同步。印章是鮮紅重墨 `rgb(200,34,30)`、不打折的 α（樣本 A） | `index.html`、`src/forbiddenStamp.js`；瀏覽器 `tests/browser/scene-dystopia.mjs` |

## 二、互動表

每一格後面的「測試：」是 `tests/scene-dystopia.test.mjs` 的測試名稱（開頭幾個字）；瀏覽器測試另註。

| 機制 | 駭客小丑牌（`hacked`） | FORBIDDEN（`banned`） |
| --- | --- | --- |
| ABSORB／MIRROR／DECOY | **【預設】** 不經 `cast`，不能被攔、反射或誘餌；反制待命不被消耗、不退能量。測試：`互動 反制／控制上限` | 同左。測試：`互動 反制／控制上限` |
| CLEANSE | **【預設】** 不清、不還原（`hacked`／`joker`／`num 0`／`fx null` 都留著）。CLEANSE 只看 `controlledAt`／煙，場景事件不算控制；CLEANSE 本身照常清自己的控制。測試：`互動 CLEANSE` | **【預設】** 不清。`banned` 不是控制效果。測試：`互動 CLEANSE` |
| 控制上限與免疫 | 不算控制、不佔上限、不給免疫（`immuneUntil`、`fogUntil`、`lock`、`fakeLeft` 都不動）。測試：`互動 反制／控制上限` | 同左。測試：`互動 反制／控制上限` |
| TIMESTOP | 時停中的一方不被改（`sceneAct` 跳過）；時停結束後新發的牌不受影響。測試：`時停／NOVA off 跳過` | 同左：時停中的一方不被蓋章，另一方照常。測試：`互動 TIMESTOP（警察）` |
| OVERDRIVE／DOUBLE／FLOW | 當鬼牌計分：拍中缺口＝一般命中（含倍率；與同條件的一般鬼牌同分）；反應時間從駭客起算；不需要時拍＝`jokerWrongPenalty`。測試：`互動 DOUBLE／OVERDRIVE`、`C1 駭客牌的反應時間…` | 拍了沒有分數，倍率（OVERDRIVE＋DOUBLE 小節）下也是 0 分，連擊不動。測試：`互動 DOUBLE／OVERDRIVE` |
| FOG | NOVA 對這張鬼牌的出手機率照鬼牌規則乘 `FOG.novaHit`（`onHack` 沿用 `onDeal` 的鬼牌規則）。測試：`互動 FOG（駭客牌）` | 霧化不影響 banned 的語意：NOVA 霧化中排好的出手打到 banned 也在結算時作廢（`aiAct res:'banned'`，不計分）；玩家霧化中拍到也只發 `bannedSlap`。測試：`互動 FOG`、`banned：拍了沒作用` |
| LOCK | LOCK 中的軌**可以被改**，但鎖住時拍不了（`locked`）。測試：`互動 LOCK` | LOCK 中的軌可被蓋；拍鎖住的 banned 牌先發 `locked`（鎖的檢查在前，不發 `bannedSlap`）。測試：`互動 LOCK` |
| FAKE | **【設計已定】** FAKE 偽裝出來的牌 `trap = true`，被「非 trap」條件排除，所以**不會被駭、也不會被誤傷**。計畫原寫「FAKE 疊層的牌被駭後以小丑牌為準」，實作上是直接跳過；依設計 §5 這是陷阱牌，本來就不該被改（不是缺漏）。測試：`hack：一張頂牌變 joker+hacked；陷阱…不選` | 同左（被偽裝的牌不會被誤傷；原本就是 joker 的不受 FAKE 影響，會被蓋）。測試：`slapped-joker-not-counted`（陷阱軌不被誤傷） |
| REVERSE | NOVA 對鬼牌的出手機率乘 `REVERSE.novaHit`（沿用 `onDeal` 的鬼牌規則）；反轉中出手次數少於平常。測試：`互動 REVERSE` | 無作用：反轉中拍 banned 一樣只發 `bannedSlap`，連擊不動。測試：`互動 REVERSE` |
| SKIM | 鬼牌命中得分照常被抽成。測試：`互動 SKIM` | 沒有得分可抽（不發 `skim`）。測試：`互動 SKIM` |
| STEAL | **沒有互動**：STEAL 偷能量、把連擊歸零（`match.js` cast 的 STEAL 分支），不碰牌；被偷的一方頂牌的 `hacked` 旗標不變。測試：`互動 STEAL` | **沒有互動**：同左，`banned` 旗標不變。測試：`互動 STEAL` |
| 共鳴、連線 | 鬼牌參與共鳴（萬用 1～9）。駭客可能讓缺口出現，NOVA／模擬玩家會在 `sceneHack` 後重判；`harmKey` 重置，下一拍可重新評估。測試：`NOVA 對駭客牌重新判定…`、`I2 playerAi：需要的駭客牌…` | 該側頂牌只要有 banned，共鳴 `bad`（方案 B）；NOVA 已排的共鳴若快照含 banned，結算時作廢並發 `aiHarmVoid`。測試：`banned：該側頂牌有 banned → 共鳴 bad`、`NOVA 共鳴快照有 banned` |
| 疊層 | 無額外影響：命中與一般命中相同（`layerMeter +1`）。測試：`C1 駭客牌的反應時間…` | 無（拍了 `layerMeter` 不動）。測試：`banned：拍了沒作用` |
| 悍馬煙霧／跑車 | 躁動場景與霓虹場景互斥（`world.sceneFx.scene` 只有一種，躁動的 kinds 只有 hack／police），沒有同局互動。測試：`sceneFxMeta 躁動：…kinds 只有 hack／police` | 同左。測試：同左 |
| 雙生／法則 | 被駭的牌失去 RES／ABL／雙生／法則目標資格；`PAIR10` 的前一張是 joker 時不成立（既有規則）。測試：`互動 駭客牌不再是目標` | 當前一張時，下一張不成雙生、不成 `PAIR10`。測試：`banned-prev` |
| 感染（§9）：預知 FORESIGHT | 預知顯示的是未感染的牌，之後落下時變成駭客小丑牌（預知不改，這是已知的差異） | 無 |
| 感染（§9）：ABL／RES／LINK／DOUBLE | 被感染的牌 `fx` 清空，牌效作廢，LINK／DOUBLE 也不觸發（感染在 `applyFx` 之前；NOVA 側在 `onDeal` 內、LINK／DOUBLE 之前，雙方一致）。**製作人注意**：譜面保證的 `dropAt` 能力牌也會被感染吃掉（`liveCard` 不排除 `fx==='ABL'`），約 2 小節的感染窗口內比以前單張駭客更常發生，不改程式 | 無 |
| 感染（§9）：時停、NOVA 關閉、FAKE | 時停中的一側、沒開的 NOVA 跳過；FAKE 偽裝的牌（`trap`）、原本就是鬼牌的牌不感染 | 同左 |
| 漏拍 | 被駭前是目標的牌不再是目標，沒拍、被新牌蓋過都不算漏拍。測試：`banned／hacked 被新牌蓋過…` | 被蓋前是目標的牌不再是目標，被新牌蓋過不算漏拍、不斷連擊。測試：`banned／hacked 被新牌蓋過…` |

**已生效的 LINK／DOUBLE 不撤回**（修正 1 補記，審查 minor 4）：駭客把牌的 `fx` 清成 null，只影響之後（這張牌不再是 RES／ABL 目標、不再觸發牌效）；LINK／DOUBLE 這類牌效在**發牌當下**就已套用（`applyFx`），駭客不會撤回已經開始的連線或已排好的 DOUBLE 小節。畫面上被駭的牌也不再帶 NOISE 的雜訊外觀（`noised`，牌面已換成 ★）。
**演出時間與計畫不同處**（審查 minor 7）：印章落下動畫 160 ms（計畫寫 120 ms）；駭客換牌沒有獨立的「120 ms 雜訊」階段，改成 `hackIn` 0.6 s 的故障錯位動畫。減少動態（`sceneReduced()`：系統或遊戲內設定）時這些動畫與拍到失效牌的抖動都不加。

## 三、NOVA 與模擬玩家

- **NOVA**（`novaAi.js` `onHack`）：自己那側的牌被駭時，取消這張牌原本排好的決策（含含這張牌的共鳴快照），照 `onDeal` 的鬼牌規則（`cfg.jokerAi`）重判一次；亂數用 `nova-deal` 流、步位 `c.step + 1000003`，只在躁動場景才會走到，**不影響不開場景時的亂數取用順序**。banned：出手結算（`aiInput`）看到 `banned` 就發 `aiAct res:'banned'`，不計分、不斷連擊、不標 `slapped`。
- **模擬玩家**（`playerAi.js`）：`sceneHack` 命中自己那側時，先作廢這張牌原本排好的出手（牌物件沒換，舊 closure 的頂牌檢查擋不住）以及快照含這張牌的共鳴（同 NOVA `onHack`），再只重走鬼牌判定（不動 `lastDeal`）；永不拍 banned 牌，桌上有 banned 時也不按共鳴（擋下的次數記在 `stats.bannedSkips`，用到才設）。數字【推測】，等有躁動場景的真人回放再校正（`w10e-guidance.md` §3）。

## 四、golden／sim 影響

- `match-golden`、`music-golden`：不開場景時牌物件與 `snapshot()` 沒有 `hacked`／`banned` 鍵，逐位元不變（`tests/scene-dystopia.test.mjs` 有專門測試；`match-golden` PASS）。
- 新亂數鍵：`scene-hack`、`scene-police`；`scene-kind` 沿用（躁動用自己的種類表）。
- sim：`node tools/sim-nova.mjs <曲> --human --scene dystopia [--scene-kind mix|hack|police]`。全曲目對照在 Task 6 量測，結果附在本文件末。

## 五、sim 量測（Task 6，2026-10-31）【推測】

指令（四次，各 11 首、每曲 2000 場，參考玩家 `--ref`）：`node tools/sim-suite.mjs [--scene dystopia --scene-kind mix|hack|police]`。**全部數字【推測】**：模擬玩家沿用鬼牌參數、不拍 FORBIDDEN（桌上有 banned 時也不按共鳴），尚未用躁動場景的真人回放校正（`w10e-guidance.md` §3）。數值沒有任何調整。

中位數（勝率 %，括號為與不開場景的差）：

| 情境 | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 不開場景（對照） | 82.0 | 52.2 | 27.5 | 8.8 |
| 躁動 mix | 80.8（-1.2） | 49.5（-2.7） | 25.6（-1.9） | 9.3（+0.5） |
| 躁動 hack | 80.8（-1.2） | 49.4（-2.8） | 26.0（-1.5） | 8.9（+0.1） |
| 躁動 police | 82.3（+0.3） | 49.5（-2.7） | 26.0（-1.5） | 10.2（+1.4） |
| 目標（±5） | 80 | 50 | 25 | 10 |

結論：三種都在 ±5 內（最大差 -2.8，normal 的 hack），四個難度的中位數也都在目標 ±5 內；**不需要調數值**。逐曲最大單格差：`night` normal（24.3 → 19.4／20.9／21.9，mix 為 -4.9，貼近 ±5 但這是逐曲不是中位數）。

逐曲勝率（normal 欄；其餘難度見各次輸出）：

| 曲目 | 對照 | mix | hack | police |
| --- | --- | --- | --- | --- |
| full | 31.6 | 32.3 | 30.6 | 33.0 |
| night | 24.3 | 19.4 | 20.9 | 21.9 |
| overclock | 16.9 | 18.3 | 19.9 | 19.1 |
| redline | 30.7 | 32.1 | 31.6 | 32.3 |
| echo | 66.3 | 64.4 | 65.8 | 66.5 |
| goal | 62.1 | 59.8 | 60.4 | 62.5 |
| tempest | 53.7 | 49.5 | 50.6 | 49.5 |
| shells | 76.3 | 74.6 | 76.4 | 75.7 |
| equator | 48.2 | 46.8 | 47.1 | 47.5 |
| abyssal | 55.1 | 55.0 | 52.3 | 55.1 |
| neural | 52.2 | 51.1 | 49.4 | 51.0 |

上表只列 normal；其他難度只記錄四個難度的中位數（見上），沒有逐曲表。因為模擬玩家不拍 FORBIDDEN，真人在警察場景的實際影響可能比 sim 大（被蓋的鬼牌少一次得分機會）。這要等有真人回放才能校正。

## 六、sim 重量（Task 9，試玩調整後，2026-10-31）【推測】

調整內容：事件改成 3 組「駭客→警察」共 6 次、被駭的軌道持續感染到警察出手、躁動場景小丑牌率 16.25%（每張可變小丑的牌；整副牌約 4.1% → 約 11.0%）。指令：`node tools/sim-suite.mjs`（對照）與 `node tools/sim-suite.mjs --scene dystopia`（mix；成組之後 hack／police 單獨量測不再有意義，所以只量 mix）。每曲 2000 場、參考玩家 `--ref`。**全部數字【推測】**：模擬玩家沿用鬼牌參數、不拍 FORBIDDEN，也不會「看見」感染的軌道；尚未用躁動場景真人回放校正。數值沒有任何調整。

中位數（勝率 %，括號為與不開場景的差）：

| 情境 | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| 不開場景（對照） | 82.0 | 52.2 | 27.5 | 8.8 |
| 舊 mix（Task 6） | 80.8（-1.2） | 49.5（-2.7） | 25.6（-1.9） | 9.3（+0.5） |
| 新 mix（成組＋感染＋16.25%） | 78.9（-3.1） | 42.2（-10.0） | 21.5（-6.0） | 5.3（-3.5） |
| 目標（±5） | 80 | 50 | 25 | 10 |

**normal 中位數 42.2，低於目標 50 超過 5（-7.8），也比對照低 10.0；hard 與 easy、hell 仍在目標 ±5 內，但 hard 比對照低 6.0。** 規則是超出 ±5 只記錄、不改數值，交製作人裁決（是否降小丑牌率、減事件次數，或以真人回放先校正模擬玩家）。

逐曲對照差（新 mix − 對照，百分點）：

| 曲目 | easy | normal | hard | hell |
| --- | --- | --- | --- | --- |
| full | -11.7 | -10.2 | -6.5 | -2.7 |
| night | -9.3 | -11.0 | -3.6 | -0.4 |
| overclock | -9.9 | -3.5 | -1.5 | -0.5 |
| redline | -3.0 | -0.9 | -1.0 | -0.4 |
| echo | -2.5 | -10.0 | -8.7 | -3.5 |
| goal | -3.1 | -6.9 | -5.9 | -4.0 |
| tempest | -4.6 | -11.5 | -9.2 | -6.7 |
| shells | -1.9 | -6.6 | -10.6 | -11.0 |
| equator | -2.6 | -7.2 | -2.8 | -2.2 |
| abyssal | -3.0 | -7.6 | -8.4 | -3.9 |
| neural | -2.4 | -3.3 | -4.7 | -2.1 |

最差單曲單格：`full` easy -11.7（69.2 → 57.5）；其次 `tempest` normal -11.5、`night` normal -11.0、`shells` hell -11.0。所有單格都是負值（沒有一格變容易），表示小丑牌變多與感染主要是增加難度。全部勝率（新 mix）：full 57.5/21.4/7.5/1.5、night 51.6/13.3/3.6/0.9、overclock 45.6/13.4/2.9/0.3、redline 75.3/29.8/10.3/1.8、echo 90.8/56.3/24.1/4.7、goal 78.9/55.2/33.8/13.6、tempest 79.6/42.2/18.3/5.3、shells 92.1/69.7/44.4/19.6、equator 77.1/41.0/21.5/6.6、abyssal 81.0/47.5/25.3/9.2、neural 81.3/48.9/24.3/8.7（easy/normal/hard/hell）。

變難的主因【推測】：小丑牌率 16.25% 約是原本的 2.7 倍，而模擬玩家對小丑牌的處理沿用鬼牌參數，對感染牌沒有特別反應。真人可能更會或更不會處理，要等回放。

**可能的平衡原因（審查二，不改任何數值）**【推測】：normal 中位數 -10 的結構性原因在共用的鬼牌模型（W10a2／W10e），不在感染程式。(1) 鬼牌命中成本：每個變成鬼牌的目標讓較強的拍手損失更多（參考玩家 p 0.6 對 NOVA normal 技能 0.36，雙方都乘 `jokerAi.hitK` 0.6，鬼牌只在 `jokerNeeded` 時得分，NOVA 相對更依賴共鳴與施放）。(2) 鬼牌誤拍成本：模擬玩家對不需要的鬼牌用 `wrongMult` 2（`playerAi.js:70`），每張不需要的鬼牌期望損失約 0.064×150，NOVA 約 0.051×150；`wrongMult` 是在 shells normal 用 4 份真人回放對「誤拍＋陷阱」合計擬合的（`w10e-guidance.md:23,29`），並非針對鬼牌誤拍，套到鬼牌上是未驗證的延伸。鬼牌密度 2.7 倍後兩個效應都放大。**依 `w10e-guidance.md` §3，調任何小丑牌率或事件數之前，先用一份躁動場景 `.bareplay` 檢查鬼牌參數。**
