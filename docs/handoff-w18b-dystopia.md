# Handoff：W18b 躁動場景事件（駭客／警察）

> 給製作人與下一個 session。先讀這份，再讀 `docs/design/w18b-dystopia-hacker-police-design.md`（設計）、`docs/construction/w18b-dystopia-guidance.md`（施工指引、互動表、sim）與 `CLAUDE.md`。
> **一句話：Task 1–9（含製作人試玩後的調整，見 §9）全部做完、全部在本機分支 `feat/w18b-dystopia-impl`（worktree `/Users/appgongyong/beat-attack-wt-ccr`），尚未推送、尚未開 PR。動態演出（螢幕、游標、警帽彈跳、印章落下）還沒有人在實機上看過，所有演出時間與數值都是【推測】。**

## 1. 現在的狀態

| 項目 | 狀態 |
| --- | --- |
| 分支／worktree | `feat/w18b-dystopia-impl` → `/Users/appgongyong/beat-attack-wt-ccr`（未推送） |
| 工作包 | Task 1 場景 meta／排程；Task 2 引擎 `sceneAct`；Task 3 互動表、NOVA／模擬玩家；Task 4 牌面與音效；Task 5 3D 螢幕與警帽；Task 6 sim、文件（本檔）；Task 7 成組、感染、小丑牌率；Task 8 感染演出（螢幕常駐、游標點擊、故障閃入）；Task 9 試玩調整 sim 與文件 |
| 測試 | `npm test` 全過；`match-golden`、`music-golden` 逐位元不變（不開場景時沒有 `hacked`／`banned` 鍵）；`BA_GPU=1` 的 `scene-dystopia`、`scene-car`、`scene-hummer` 通過（Task 5 結束時；Task 7–9 的 `scene-dystopia` 瀏覽器測試含 `infect` 段，solo 與 `split=pve` 各一） |
| sim | 舊（Task 6，未調整）見 guidance §五，差最大 -2.8；**新（Task 9，成組＋感染＋小丑 16.25%）見 guidance §六：normal 中位數 42.2，低於目標 50 超過 5，沒有調任何數值，交製作人**【推測】 |

## 2. 怎麼開

- `?scene=dystopia`：對戰 NOVA，由種子決定駭客或警察（mix）。
- `?scene=dystopia&sceneKind=hack`、`&sceneKind=police`：只看其中一種。
- 可加 `&split=pve` 看 NOVA 側。沒帶參數時什麼都不載入（兩個模型約 840 KB 只在躁動場景載入），預設行為完全不變。
- sim：`node tools/sim-nova.mjs <曲id> --human --scene dystopia --scene-kind mix|hack|police`；全曲目 `node tools/sim-suite.mjs --scene dystopia --scene-kind mix`（成組之後單獨跑 hack／police 已無意義：強制 hack 會讓每個事件都是駭客，感染只靠 `bar+pairGap` 後備才結束）。

## 3. 規則一頁（細節在 guidance）

駭客（第 6 步）把一張未拍的一般牌改成駭客小丑牌（`hacked`）；警察（第 8 步）給鬼牌蓋 FORBIDDEN（`banned`），沒有鬼牌時 50% 機率誤傷一張一般牌；FORBIDDEN 的牌拍了沒作用（不計分、不斷連擊，發 `bannedSlap`）。場景事件不是卡：不進控制上限、不能被反制。躁動事件不顯示場景列。

## 4. 製作人裁決（本工作包內）

- **RW1**：`sceneAct` 排在同一步的落牌之後；出手步位維持 hack 6、police 8。
- **RW2**：Task 5 預先解碼面具、預先產生一張拋棄用印章、預先編譯道具材質；整個事件期間超過 25 ms 的幀最多 1 幀。
- **RW3**：道具動畫由音訊時間與步位驅動；警帽在警察出手（第 8 步）前落地，游標在駭客出手（第 6 步）點擊。
- **RW4**：游標跳到目標的時間 ≤ 1 幀（約 17 ms），游標在牌列上方懸停接近，讓跳躍距離短；是否看起來自然由製作人試玩決定（只是視覺調整）。

## 5. 已知限制與待製作人決定（面向製作人）

1. **素材授權**：警帽、電腦螢幕都是 Meshy AI 生成的模型，AI 面具另算。合併前要確認各工具商用條款（上限與授權狀態都沒確認）。這是製作人決定的事。
2. **螢幕蓋住最左軌標籤**：螢幕出現的約 1.5 秒內會擋住最左軌的標籤（F VOX）。要不要移位、縮小或接受，等試玩。
3. **動態沒有人在實機看過**：游標、螢幕淡入、警帽彈跳、印章落下的時間與力道全部是設定值，全部【推測】；驗收項見 `docs/acceptance-tests.md` §C 的 W18b。
4. **效能閘門對負載敏感**：「事件期間超過 25 ms 的幀 ≤ 1」的測試在 Unity 開著時會變慢；請關掉 Unity 再重驗一次。
5. **印章顏色瀏覽器檢查需要 `BA_GPU=1`**：預設無頭軟體繪圖下 canvas 顏色與幀時間都不可靠。另外，這個檢查看不到「駭客後 0.3 秒內又被蓋章」（`hackIn` 的 hue-rotate 會染色），那條路徑只靠人看。
6. **sim 數字都是【推測】**：模擬玩家沿用鬼牌參數、不拍 FORBIDDEN、桌上有 banned 時不按共鳴；要有躁動場景的真人 `.bareplay` 才能校正（`w10e-guidance.md` §3）。
7. **FAKE 疊層的牌**：直接跳過（不會被駭也不會被誤傷）。依設計 §5 這是陷阱牌的正確行為，已定案，不再是待決事項。

## 6. 既有、不屬於本工作包的待辦（留在帳上）

- **線上時基 `songStart` 重複扣除**：`index.html` 約 5155／8130 行，線上時基下 `songStart` 被扣兩次（所有場景特效共有、先於 W18b 就有）；躁動的 `sceneStepTime` 也吃這個時基，若要開放線上場景必須先處理。同一個時基問題在**回放播放**時也看得到（`songStart` 與 `rep.s0` 不同），現已由 `sceneStepNow` 改減 `online.on ? 0 : playback ? playback.rep.s0 : songStart` 修掉（`sceneStepTime` 經 `sceneStepNow` 一併修正，霓虹回放也受益）；線上路徑仍不可達（約 8039 行的閘門排除線上／雙人），所以線上部分仍是待辦。
- **本地雙人 P2 頂牌不刷新**：`sceneHackFx` 只刷新側 0 與 `pveSplit` 的 NOVA 側，本地 `twoP()` 的 P2 頂牌沒刷新（既有行為）。目前原型只在單人對 NOVA 開場景，所以還不會碰到；之後若開放雙人要補。

## 7. 不在本工作包內（要製作人另外決定或做）

- 正式開放場景（搬進 `CONFIG`、`cfgHash`、跟主題或選單綁定、線上對戰）。
- 模擬玩家「看到駭客牌／印章」的行為校正（需真人回放）。
- 靜謐場景事件。
- 推送、合併、開 PR：等製作人說。

## 9. 試玩後調整（Task 7–9）

製作人試玩後的調整，取代 §3 裡「駭客 6、警察 8 單次」的描述：

- **成組**：事件改成 3 組「駭客→警察」共 6 次（原本駭客、警察各自隨機）。
- **感染**：被駭的軌道在警察出手前持續感染，每張新落下的牌（該軌）也會變成駭客小丑牌，直到配對的警察出手才停（不感染：陷阱牌含 FAKE 偽裝、原本就是鬼牌的牌、時停中的一側、沒開的 NOVA）；被感染的牌是「故障閃入」出現，不是掉下來。
- **螢幕**：電腦螢幕在感染期間常駐，到警察蓋章才關；游標對每張新感染的牌各點一下。
- **小丑牌率**：躁動場景 `jokerRate` 16.25%（每張可變小丑的牌）；整副牌的實際占比約 4.1% → 約 11.0%。警察現在通常找得到鬼牌可蓋（sim 約三分之二的出手【推測】）；仍會落空的情況：駭客沒命中、被感染的牌已被拍掉而該軌沒有新牌落下、桌上沒有鬼牌；落空時照原本 50% 誤傷一般牌的規則。
- **怎麼測**：`?scene=dystopia`（可加 `&split=pve`）看整場；自動測試 `npm test`（`tests/scene-dystopia.test.mjs`）、`BA_GPU=1 node tests/browser/scene-dystopia.mjs`；驗收項見 `docs/acceptance-tests.md` §C 的 W18b 第 13–17 項。
- **sim（Task 9，【推測】）**：對照 82.0／52.2／27.5／8.8，新 mix 78.9／42.2／21.5／5.3；normal 低於目標超過 ±5，hard 比對照低 6.0。逐曲表與最差單曲（`full` easy -11.7）見 guidance §六。**沒有改任何數值，要不要降小丑牌率或減少事件由製作人決定。**

### 待製作人決定

1. **normal 勝率低於目標**（上述 sim）：降 `jokerRate`、或讓感染較短、或先用真人回放校正模擬玩家（w10e §3）。
2. **有些種子／曲目只有 2 組**：貪婪挑選下，`overclock` 永遠只有 2 組；`night` 500 個種子中 179 個、`equator` 500 中 70 個也只有 2 組。要不要放寬挑選規則，等製作人決定。
3. **`SCENE_CFG` 不在 `cfgHash` 裡**：舊的躁動回放在規則調整後會悄悄重播得不一樣，不會被拒絕。場景正式開放（搬進 `CONFIG`）時一併處理。
4. **效能在閘門邊緣**：每組事件約有 1 幀超過 25 ms，閘門上限是整個事件期間 ≤ 1 幀；3 組事件時再多一點負載就可能超標，要在實機（關掉 Unity）確認。
