# 回饋矩陣（工作流 A）

日期：2026-10-18 · 對應設計文件 `docs/superpowers/specs/2026-10-18-v0.4-feedback-and-content-design.md` §1、§2、§4
用途：Task 8（回饋實作）直接照此表寫程式；B（判定）、C（分層音樂）、D（視覺）共用本表的事件 ID。

## 0. 共用前提

- **事件 ID（後續任務共用，拼字不得更動）：** `perfect, good, late, miss, wrong, trap, comboUp, comboDown, layerUp, layerDown, harmony, castHit, castReceived, castBlocked, timestopLimit, petAct`
- **判定：** perfect = 反應 ≤960ms；good = ≤1920ms（2026-10-23 與 `CONFIG.judge` 對齊；原稿寫 300／600，W4 起放寬）；late = 拍對目標牌但 >1920ms，算漏拍（等同 miss：0 分、連擊歸零、漏拍數 +1；spec §4、plan Task 4）。ms 值以 B 的設定物件為準，本表只引用名稱。
- **五個疊層（由下往上）與開層門檻：** shimmer@連擊 2、counter@4、strings@6、choir@9、sparkle@13（v0.8 起，D1；原 4/8/14/22/32）。軌道分軌（驅動落牌的底層）永遠播放，不在本表增減範圍。
- **失誤 = 連擊歸零；疊層只降一層（W6e2 起改為，2026-10-23 註記）：** 下面這段是 v0.4 原裁定（失誤＝全部疊層依序淡出、疊層由連擊算出、之後從連擊 2 重新開 shimmer）。W6e2 起疊層由獨立的「疊層計量」`layerMeter` 決定（與計分連擊分開），失誤只降一層（STEAL 降兩層，`BA.layerDrop`），門檻見 `CONFIG.layers.thresholds`；下方事件表 `late／miss／wrong／trap` 列已是新規則。原文保留供對照：失分事件（late / miss / wrong / trap）一律把連擊歸零（沿用 v0.3 `miss()`/`mistake()`；疊層數純由 `layerLevel(state.combo)` 算出，plan Task 4/5）。連鎖觸發 comboDown → layerDown，整條連鎖只執行一次「全部抽層」：目前開著的層由上往下（sparkle→choir→strings→counter→shimmer）錯開淡出，每層間隔約 1/5 拍、每層淡出 200ms，總長約一拍，讓玩家聽得出「樂器一層層離開」。只抽層，絕不改落牌密度；之後從連擊 2 重新開 shimmer。【Controller 裁定】
- **反目標（每格都已遵守）：** 任何事件都不改落牌密度、不改 BPM；特效不蓋住牌面；失分只用「抽層」表達，不加刺耳懲罰音。
- **牌面保護區：** 四條牌軌 A/S/D/F 最上面那張牌的牌面矩形是禁區。分數飄字、光暈、粒子只能出現在牌框外緣（描邊/外光）、軌道標頭（按鍵字母列）上方、或軌道間的溝槽；全螢幕效果只能是邊緣暈影（vignette），中心 70% 透明。
- **減弱動態：** `prefers-reduced-motion: reduce` 時一律關閉震動（shake）、縮放（zoom/scale 脈衝）、粒子飛散、位移飄字；改用表中寫明的替代（色閃、描邊變色、靜態文字淡入淡出 ≤150ms）。音效與樂器層變化不受影響。

## 1. 回饋矩陣

| 事件 | 音效 | 視覺 | 樂器層變化 | 減弱動態條件 |
| --- | --- | --- | --- | --- |
| `perfect` | 「亮拍」：高音三角波 + 短噪音擊響，音高對齊當下和弦根音高八度，約 80ms，音量 100% | 被拍牌框外緣金色描邊爆光 + 牌框 1.08 倍縮放脈衝 120ms；軌道標頭上方飄出金色「PERFECT +分數」向上 24px 淡出；兩側溝槽撒 6 顆金色粒子 | 不直接增減層；連擊 +1，若跨過門檻則觸發 `layerUp` | prefers-reduced-motion：取消縮放脈衝、粒子與飄移；改為牌框金色描邊色閃 150ms + 標頭上方靜態「PERFECT +分數」淡入淡出 |
| `good` | 「穩拍」：中音方波短擊，約 70ms，音量 75%，與 perfect 同音色家族但低一個八度、無噪音層 | 被拍牌框外緣藍綠色描邊亮起 100ms（不縮放）；標頭上方飄出藍綠色「GOOD +分數」向上 16px 淡出 | 不直接增減層；連擊 +1，若跨過門檻則觸發 `layerUp` | prefers-reduced-motion：取消飄移；改為牌框藍綠色描邊色閃 150ms + 靜態「GOOD +分數」淡入淡出 |
| `late` | 「悶拍」：低通濾過的短木魚聲，約 60ms，音量 50%（讓玩家知道「拍對了但太慢」）+ 最上面一層淡出；不加刺耳錯誤音 | 被拍牌框外緣灰色描邊亮 100ms；標頭上方灰色「LATE」小字原地淡出（與 MISS 區分：灰而非暗紅）；不加分 | 抽層：等同漏拍，計分連擊歸零；疊層計量降一層（W6e2：退到「目前層數−1」的門檻），只抽最上面一層（約 1/5 拍淡出），連鎖觸發 `comboDown`、`layerDown`；不改密度 | prefers-reduced-motion：無位移；維持灰色描邊色閃 + 靜態「LATE」淡入淡出 |
| `miss` | 無「錯誤音」；最上面一層淡出本身就是失分聲；另在軌道分軌上加一個 200ms 低通下掃（filter sweep） | 被換掉的目標牌在離開前牌框外緣閃一次暗紅描邊；該軌標頭字母變暗紅 300ms；標頭上方「MISS」暗紅小字 | 抽層：計分連擊歸零；疊層計量降一層（W6e2），只抽最上面一層（例：開到 strings 則只淡出 strings，留 counter、shimmer），連鎖觸發 `comboDown`、`layerDown`；不改密度 | prefers-reduced-motion：無震動；維持暗紅描邊色閃 + 標頭字母變色 + 靜態「MISS」 |
| `wrong` | 「空拍」：短促低音悶擊（低通方波 120Hz，60ms，音量 60%）+ 最上面一層淡出 | 被拍的非目標牌牌框外緣暗紅描邊閃兩下（各 80ms）；該軌輕微左右震動 4px × 2 次（只震牌框，不移動牌面文字）；標頭上方「WRONG」暗紅小字 | 抽層：計分連擊歸零；疊層計量降一層（W6e2），只抽最上面一層（例：開到 counter 則只淡出 counter），連鎖觸發 `comboDown`、`layerDown`；不改密度 | prefers-reduced-motion：取消震動；改為暗紅描邊色閃兩下 + 靜態「WRONG」 |
| `trap` | 「上當」：下滑音（方波 400→150Hz，150ms）+ 最上面一層淡出 | 陷阱牌（含 NOVA 施放的 FAKE 假牌）牌框翻成紫色並露出陷阱紋樣（只在牌框外緣，不蓋牌面）；畫面邊緣紫色暈影 200ms；標頭上方「TRAP」紫字 | 抽層：計分連擊歸零；疊層計量降一層（W6e2），只抽最上面一層（例：開到 choir 則只淡出 choir），連鎖觸發 `comboDown`、`layerDown`；不改密度 | prefers-reduced-motion：暈影改為不透明度直接切換無漸變擴散；保留紫色牌框色閃 + 靜態「TRAP」 |
| `comboUp` | 連擊每 +1 在 perfect/good 音上疊一個極短 hi-hat tick（音量 30%）；每逢 10 的倍數多一聲上行雙音 | HUD 連擊數字跳一格並放大 1.15 倍 100ms；數字顏色依目前層數由白→藍→綠→金→彩虹漸進 | 不直接增減層；疊層計量跨過門檻 2/4/6/9/13 時觸發 `layerUp`（W6e2 起計量與連擊分開，這裡的門檻數字取自 `CONFIG.layers.thresholds`） | prefers-reduced-motion：取消數字放大；只換數字與顏色 |
| `comboDown` | 不另發聲（避免懲罰感疊加）；由觸發它的 late/miss/wrong/trap 與 `layerDown` 負責聲音 | HUD 連擊數字以 200ms 倒數到 0，數字顏色退回白色；數字外框閃暗紅一次 | 抽層：計分連擊歸零，與觸發它的失分事件共用同一次「降一層」（只抽最上面一層），不額外再抽；不改密度 | prefers-reduced-motion：取消倒數動畫，直接切換到 0 + 外框暗紅色閃 |
| `layerUp` | 新層在下一拍淡入 250ms（量化到拍點）：2→shimmer 高音泛音墊、4→counter 對位旋律、6→strings 弦樂墊、9→choir 人聲和聲、13→sparkle 高頻琶音；淡入同時一聲上行琶音 stinger | HUD 右側五格「樂器層燈」點亮對應格並發光 300ms；畫面四邊外框亮度隨層數提升一階（只動外框，中心不變） | 加入一層：依門檻依序加入 shimmer→counter→strings→choir→sparkle；已滿五層不再觸發 | prefers-reduced-motion：層燈直接亮起無發光擴散；外框亮度直接切換無漸變 |
| `layerDown` | 被抽的層淡出 200ms（非瞬斷）；STEAL 一次抽兩層時錯開約 1/5 拍；最後一層淡出時加一聲下行雙音（音量 40%）；只在失誤、共鳴失敗或 STEAL 時觸發 | HUD 層燈最右（最上層）那格熄滅，留 300ms 灰色殘影；層計量條退回該層門檻；畫面外框亮度降一階 | 降一層（W6e2 Q-F1）：只抽最上面一層，順序 sparkle→choir→strings→counter→shimmer 由上往下（一次失誤抽一層；STEAL 抽兩層）；計量退到「層數−1」門檻，再打 1 張就能補回；不改密度 | prefers-reduced-motion：層燈依序直接熄滅無殘影漸變；外框亮度直接切換 |
| `harmony` | 共鳴連線開始：一聲和弦 swell（目前所有開著的層 +3dB，持續一小節）+ 鐘聲 stinger；停牌那一拍不落新牌，但音樂不停 | 參與共鳴的軌道之間在溝槽畫一條發光連線（穿過溝槽，不穿過牌面）；連線兩端的牌框外緣同色描邊；HUD 共鳴計數 +1 並放大 1.2 倍 | 不永久增減層；連線那一小節所有已開層 +3dB 齊奏，結束後回原音量；若 0 層，臨時借 shimmer 一小節後淡出 | prefers-reduced-motion：連線改為靜態顯示（無流光動畫）；共鳴計數不放大，只換色 |
| `castHit` | 我方干擾命中 NOVA：重擊聲（低頻 kick + 金屬碰撞噪音，150ms）+ 依卡別的尾音（FOG 霧化嘶聲、FAKE 洗牌聲、LOCK 鎖扣聲、STEAL 吸取上滑音） | NOVA 頭像受擊後仰並左右震動 6px × 3 次、頭像框閃紅 200ms；NOVA 面板上蓋卡別印章（FOG/FAKE/LOCK/STEAL 圖示）0.8 秒；NOVA 分數旁飄紅色「-分數」或狀態字（如「LOCKED」）；我方出卡位往 NOVA 面板射出一道光軌（走畫面上方，不穿過牌軌） | 我方疊層不變（施法不影響連擊）；只在混音上加一次 stinger，不算一層 | prefers-reduced-motion：取消後仰與震動、光軌改為不移動的瞬間連線；改為 NOVA 頭像框紅色色閃 300ms + 卡別印章淡入淡出 + 靜態「-分數」 |
| `castReceived` | NOVA 干擾打到我方：警示雙音（下行小三度，100ms）+ 依卡別尾音（同 castHit 四種）；音樂整體 400ms 低通悶住後恢復 | 受影響軌道標頭閃 NOVA 代表色（橘）+ 標示卡別圖示；FOG 只覆蓋牌軌背景與溝槽並以半透明霧呈現（牌面維持可讀對比）；LOCK 在被鎖軌道標頭顯示鎖頭圖示與倒數；STEAL 在我方分數旁飄橘色「-分數」 | FOG/FAKE/LOCK 不抽層（被干擾不是失誤，不懲罰），疊層與連擊維持；例外：STEAL 命中把計分連擊歸零並抽兩層（W6e2）；之後若因干擾拍錯，才由 miss/wrong/trap 抽層 | prefers-reduced-motion：取消霧的流動動畫（靜態半透明）、取消飄字位移；改為軌道標頭橘色色閃 + 靜態卡別圖示 |
| `castBlocked` | ABSORB 擋下：玻璃盾「叮」聲 + 低頻吸收聲；MIRROR 反射：「叮」聲後接一聲反向上滑音，並接著播 castHit 的命中聲 | ABSORB：我方面板前展開半透明六角盾 400ms，干擾圖示撞上後碎裂消失；MIRROR：干擾圖示在盾面反彈飛回 NOVA，抵達時觸發 NOVA 的 castHit 受擊反應；兩者都在我方面板上顯示「BLOCKED」/「REFLECT」 | 不增減層；疊層與連擊維持（擋下是正向，但不額外加層，避免繞過連擊門檻） | prefers-reduced-motion：盾改為直接出現/消失的描邊框（無展開與碎裂）、反彈改為瞬間切換；保留「BLOCKED」/「REFLECT」靜態文字與盾色閃 |
| `timestopLimit`（W10d） | 沿用 `castBlocked` 的玻璃盾「叮」聲（拒絕音效，不另做） | 能力卡飄字「時停 ✕ 0/3」；卡格變灰並在費用位置顯示 `0/3` | 無 | prefers-reduced-motion：只有靜態文字與灰卡，不新增動畫 |
| `decoyed`（W10a） | 與 castBlocked 同一「叮」聲 | 浮字「誘餌吃掉了 NOVA 的【卡名】」；Rapier：灰綠空心假卡被彈打中碎成 9 塊；預告前待命標籤「誘餌待命」 | 無 | prefers-reduced-motion／?nophys：只有浮字與標籤，不生剛體 |
| `skim`（W10a） | 無另加音效（沿用得分音） | 受害方浮字「被抽成 −n」、施法方「竊分 +n」；狀態標籤／NOVA 面板「被抽成 30%」；Rapier：金色籌碼從受害方飛向施法方（同時 ≤ 12） | 無（不給連擊／能量，不動層） | prefers-reduced-motion：只有浮字與標籤 |
| `cleansed`（W10a） | 沿用 skill 音 | 浮字「淨化：清除 …」；Rapier：狀態碎片被放射衝量吹散＋擴散光環（≤ 20 剛體） | 無 | prefers-reduced-motion：只有浮字 |
| `petAct` | 沿用 `cleansed` 的 skill 音（不另做） | W13a：3D 圖騰從晶片出擊（`src/petFx.js`，畫在 `#hexPhys` overlay）——流明光束打碎被擋的控制、宵從 NOVA 能量條吸走一段（`#rvEn` 殘影）；牌面下方 `#petTag` 只寫名字「流明」／「宵」；晶片 `.act` 金環保留；WebGL 不可用時只有晶片閃＋名牌 | 無 | prefers-reduced-motion：只有晶片色閃＋靜態名牌，能量直接跳，不建 3D 物件 |
| 反轉（W10a，`cast` id REVERSE） | 沿用 castReceived | 預告時全部軌道閃紫框；生效時版面左右顛倒（按鍵跟字母）、標籤「反轉中 n 拍」；Rapier：鏡面掃過、標頭碎片翻面落下（≤ 24 剛體） | 無 | prefers-reduced-motion：閃框改靜態外框，不生剛體 |
| 吹散（W18a，`smokeBlow`） | 「呼」音效（`whoosh`） | 該軌的煙往外炸散 0.45 秒，該軌模糊與靜態層同時移除；NOVA 側只在 `split=pve` 看得到 | 無（不給分、不動連擊與層） | prefers-reduced-motion：只有音效（`whoosh`），不畫煙散動畫 |
| 駭客改牌（W18b，`sceneHack`） | 點擊聲（`hackClick`）＋故障聲（`hackGlitch`）；沒有可改的牌時只有點擊聲 | 游標甩到被駭的牌並點下，該牌換成駭客小丑牌（`hackIn` 0.6 秒故障錯位）；NOVA 小面板同步；不顯示場景列 | 無（不動連擊與層；該牌之後當鬼牌計分） | prefers-reduced-motion：只換牌面與音效，不播 `hackIn`、不出游標與螢幕 |
| 警察蓋章（W18b，`sceneBan`） | 警帽落地悶響（`copThud`，有 3D 警帽時在帽子碰地那一刻）＋蓋章聲（`stampHit`，只在玩家側有牌被蓋時） | 被蓋的牌落下鮮紅 FORBIDDEN 印章（160 ms 落下動畫）；NOVA 小面板同步 | 無（蓋章本身不算失誤） | prefers-reduced-motion：印章直接出現，不播落下動畫、不出警帽 |
| 拍到失效牌（W18b，`bannedSlap`） | 短促悶聲（`bannedTap`） | 該張 FORBIDDEN 牌輕微抖動（`banned-tap`）；不計分、不飄字 | 無（不斷連擊、不動層，也不算 miss／wrong） | prefers-reduced-motion：只有音效，牌不抖 |

## 2. 給後續任務的備註

- **Task 8 / C：** 層淡入淡出要量化到拍點（淡入）或立即開始（淡出 0.2 s），五層與軌道分軌共用同一個 `AudioContext` 時鐘。
- **Task 8 / D：** 所有震動/縮放都包在同一個 `reducedMotion` 判斷後面；替代效果只用顏色與不透明度。
- **Task B / 4 / 5：** 已依 Controller 裁定：late 歸入失分（等同 miss）；任何失誤連擊歸零，疊層數 = `layerLevel(state.combo)`，故失誤時全部疊層依序淡出（約一拍、由上往下）。castBlocked（ABSORB/MIRROR）維持疊層；castReceived 除 STEAL（歸零連擊，層隨之抽掉）外維持疊層。

## 3. Task 8 實作裁定（資料見 `src/feedback.js`）

- **harmony「停牌那一拍不落新牌」** 是規格的共鳴停牌（linkHold，`BA.CONFIG.linkHoldSteps`）；W6e1 起**只由譜面 link 段**觸發，FORCELINK／LINK 牌的個人連線不停牌，不是回饋造成的落牌密度變化；回饋層本身不改密度。
- **comboUp 顏色**：矩陣 5 段對 6 種層數狀態，明定 0 層白 `#ffffff`、1 藍 `#5aa9ff`、2 綠 `#4dffb0`、3 金 `#ffd75e`、4 橘 `#ff9a5e`、5 粉紅 `#ff7ad9` 並加彩虹漸層字（`BA.COMBO_COLORS`）。
- **淡入淡出時間** 取自 `BA.CONFIG.layers`（upFade 0.25s、downFade 0.2s、staggerBeats 0.2）；層燈用同一組數值（`BA.pipTiming`）。
- **layerDown** 在 0 層（沒有層被抽掉）時不發聲也不做視覺；每次失誤只觸發一次。
- **perfect 的 1.08 倍縮放不做**：3D 牌堆縮放會擠進溝槽並動到牌面；改用牌框外緣金色描邊 + 外光（描邊是空心框，畫在牌面外 6px）。REDUCED 時描邊只做 150ms 色閃。
- **wrong 的「震動」** 只震 `#viewport` 容器（整個畫面），不單獨移動牌面文字；REDUCED 時不加 `shake` 類別。
- **castBlocked 的盾** 不蓋牌軌：以飄字 BLOCKED/REFLECT + 底部能力列外框閃一次呈現，不畫六角盾。
- **comboDown** 的 200ms 數字倒數不做（直接切 0 + 暗紅外框閃）；矩陣本身已寫「不另發聲」，資料表用 `sfx: 'none'` 明示靜音。
- **未做（延後）**：castReceived 的「音樂整體 400ms 低通悶住」、harmony 的「+3dB 一小節 swell」、castHit 的光軌與 FAKE 軌道圖示；其餘事件皆已實作。
