# W13：寵物生效演出與升級演出（待裁決）

> 狀態：**指引草案，待製作人裁決**（2026-10-28，`docs/w13-pet-vfx`）。本文件只寫施工指引，不含程式。
> 基準：W12 完成（流明／宵、羈絆 Lv1～3、W12d 3D 圖騰）。前兩批見 [w11-guidance.md](w11-guidance.md)、[w12-guidance.md](w12-guidance.md)。
> 本批分三段，W13a／W13b 可獨立提交、獨立試玩；W13c 只做設計，不施工：
>
> | 段 | 內容 | 狀態 |
> | --- | --- | --- |
> | W13a | 戰鬥中的生效演出：看得出「搭檔出手 → 做了什麼 → 結果」 | ⬜ 待裁決（§3） |
> | W13b | 升級演出：結算頁慶祝＋收藏頁補播 | ⬜ 待裁決（§4） |
> | W13c | Lv3 之後的養成（只出設計，數值另行模擬） | ⬜ 設計（§5） |
>
> 原則不變：寵物是戰術支援，不是節奏輔助。W13a／W13b **只改畫面**：不改引擎、不改規則、不改存檔語意（除 §4.3 一個「已看過」標記，待 Q-P27），對局黃金向量必須逐位元不變；不改軌道數；戰鬥中的文字最多只出現能力（搭檔）名稱。

---

## 0. 一句話

把「晶片閃一下＋牌面下方一行字」換成**看得懂的因果動畫**：流明從晶片飛出、一道光束打碎你桌上的控制效果；宵從 NOVA 的能量條抽出一道能量流拉回晶片、NOVA 能量條明顯下降。升級則在結算頁做一段慶祝，而不是一行字。

---

## 1. 製作人回饋與現況

| 回饋 | 現況（程式指標） | 問題 |
| --- | --- | --- |
| 寵物生效看不出做了什麼 | `index.html` petAct handler（約 4308～4325 行）：`fireFeedback` 在牌面下方浮字「流明 解除 霧化」／「宵 吸取 N 能量」、`#petChip` 加 `.act`（金環 600ms）、`petBurst(sd)`（約 5447 行，220px 金色徑向光暈） | 三件事都只發生在晶片或牌面下方，沒有「從哪裡打到哪裡」的連線；玩家正在看牌面時錯過晶片 |
| 解除後控制效果的殘影還在【推測，需重現】 | 引擎在同一次 `advance` 內先 `applyControl` 再 `petReact` 清掉（`src/engine/match.js` 約 640～678 行），但 `hexPhysics` 收到 `cast` 時才生成霧碎片／鎖鏈／偽訊號／翻煎餅。LOCK 的 `host.lockedLanes()` 此時已是空陣列 → 退回「整排」鎖鏈，並維持到 `later(ms)` 才斷（`src/hexPhysics.js` 約 249～300、580～586 行） | 畫面說「被鎖了」，規則說「沒鎖」；流明的功勞反而看起來像失敗 |
| 宵吸能量看不到 NOVA 損失 | `#rvEn` 寬度由 `renderRival` 更新（約 4775 行），被 0.25 秒節流；`.ebar i` 只有 0.2s 寬度過場，16 點約 1/6 條，手機上 `#rival` 只有 118～132px 寬 | 看不出是「宵」吸的，也看不出吸了多少 |
| 升級只有一行字 | `finish()` 約 7694～7723 行：`#rPet` 一行「流明 的羈絆提升到 Lv2！（解除時回復 4 能量）」 | 沒有儀式感；收藏頁沒有任何「新升級」提示 |
| Lv3 之後沒規劃 | `src/pets.js`：`BOND_STEPS = [3, 8]`，上限 Lv3；`petBondAdd` 仍會繼續累加 `profile.petBond[id]` | 滿級後每勝 +1 沒有任何意義 |

---

## 2. 範圍

### 2.1 本批要做（W13a＋W13b）

1. 流明解除演出：圖騰出擊 → 光束 → 控制效果碎裂 → 圖騰歸位。四種控制（FOG／LOCK／REVERSE／FAKE）各有對應的「碎裂」收尾。
2. 宵吸取演出：能量流從 `#rvEn` 拉出、弧線回到晶片；NOVA 能量條同步出現「被吸走那一段」的殘影並下降。
3. 浮字改成**只有名字**（「流明」／「宵」），位置避開 `#pops` 判定字與牌面；不再寫「解除 霧化」「吸取 16 能量」。
4. 三種主題（`dystopia` 預設、`neon`、`white` 靜謐）各一套顏色與質感。
5. 減少動態（`REDUCED` 或 `profile.reducedMotion`）：只有晶片色閃＋NOVA 能量條直接變化，沒有位移、粒子、光束。
6. 結算頁升級慶祝；收藏頁對「升級後還沒看過」的寵物補播一次短版。
7. 效能：所有材質、幾何、shader 在**開局前**建好並預編譯，觸發當下零配置、零 shader 編譯。
8. 測試：Node 單元＋新的 `tests/browser/` 腳本（桌機＋手機、減少動態、不重疊、長任務檢查）。

### 2.2 本批不做

- 不改引擎、事件格式、解除優先序、吸取量、次數、冷卻；不加數值成長（W13c 若要加，另走 sim）。
- 不改軌道數、不擋牌面、不在牌面上方出現任何文字或光束停留。
- 不做雙人／線上的寵物演出（寵物本來就只在對 NOVA 的單人 PvE 生效）。
- 不做 Lv3 之後的施工（W13c 只出設計與問題）。
- 不引入外部 loader、不新增外部請求；`file://` 直開必須可用。

---

## 3. W13a 戰鬥生效演出

### 3.1 時間軸（以觸發當下 t=0；全部是純畫面，規則早已結算）

**流明（解除）**

| 時間 | 畫面 | 說明 |
| --- | --- | --- |
| 0～250ms | NOVA 控制效果照常落下（霧碎片／鎖鏈／偽訊號卡／翻煎餅） | 刻意讓玩家先看到「被打中」，否則看不出流明擋了什麼 |
| 120ms | `#petChip` 晶片亮起（沿用 `.act`），3D 圖騰從晶片正下方、viewport 頂端浮出 | 晶片在 `#hud`（viewport 外），圖騰出生點＝晶片中心 x、viewport 頂端往下 28px |
| 250～450ms | 圖騰飛到被控制物上方 1.2 world unit，射出光束（主題色），光束打在控制效果上 | 光束停留 ≤ 200ms，不經過牌面中心 |
| 450～750ms | 控制效果**提早碎裂**：LOCK 斷鏈、FOG 碎片被光吹散、FAKE 卡裂開、REVERSE 翻回 | 新增 `hexPhys.dispel(kind)`，見 §3.3 |
| 450ms | 浮字「流明」出現在晶片下方、viewport 左上區（不在牌面下方） | 停留 900ms，見 §3.5 |
| 750～1100ms | 圖騰縮回晶片；Lv2／Lv3 有能量回復時，一顆能量光點飛進玩家能量條 | `refund` 欄位（`petAct.refund`）存在才播 |

總長 ≤ 1.1 秒，必須在下一次控制預告（至少 2 小節後；`cooldown: 32`）前結束。

**宵（吸取）**

| 時間 | 畫面 | 說明 |
| --- | --- | --- |
| 0ms | `#rvEn` 立刻寬度下降（真實值），同時在原寬度位置留下「被吸走那段」殘影（`amount%` 寬，主題色） | 數值不騙人：主條立刻是新值；殘影只是演出 |
| 0～150ms | 宵圖騰在晶片下方浮出 | 同流明出生點 |
| 100～650ms | 殘影從能量條剝離，化成 12～16 顆粒子沿貝茲弧線（往上拱，不穿越牌面）飛向圖騰 | 弧線控制點在 viewport 上緣 15% 區域內 |
| 650～850ms | 圖騰吸收閃一下，縮回晶片；浮字「宵」 | |

總長 ≤ 0.9 秒。宵每 2 小節觸發一次、每場最多 6 次，因此**每次都是同一套短版**，不做逐次加長（Q-P25）。

### 3.2 渲染架構（建議）

- **不新增 WebGL context。** 戰鬥中已有 `#bg3d`（背景）、`#hexPhys`（控制效果）、白主題的 `bgWhite` 等。寵物演出畫在 `src/hexPhysics.js` 已建立的全螢幕 overlay renderer（`#hexPhys`，`z-index: 6`，在 `#viewport` 內，蓋在 `#rival` 之上），座標沿用 `toWorld(rect)`（1 world unit＝62 CSS px，Z=0 平面）。
- 新檔 `src/petFx.js`：`BA.createPetFx(layer, host)`，只負責寵物演出；`layer` 由 hexPhysics 提供：
  - `hexPhys.layer()` → `{ THREE, scene, camera, renderer, toWorld, addFx(fn), wake() }`（新 API；`addFx` 掛到既有 `fxs` 更新清單，`wake()` 讓只在 busy 時渲染的迴圈醒來）。
  - **前提修正**：目前 renderer 在 Rapier 開機成功後才建立。施工時把 renderer／scene／camera 的建立移到 `boot()` 最前面，Rapier 失敗時只停用物理部件，`layer()` 仍可用。寵物演出**完全不依賴 Rapier**（純補間），Rapier 只維持「視覺用」原則。
  - `?nophys` 或 hexPhys 建立失敗 → `petFx` 退回 2D（§3.6）。
- 圖騰在戰鬥中用 **W12d 的 3D 模型**（`BA.petModels`，`assets/models/pet-lume.js`、`pet-noct.js`），不是新 renderer：`src/petArt.js` 抽出 `buildTotem(id, theme)`（只建 `Group`：core／frame／shard 材質＋EdgesGeometry LineSegments＋柔光 sprite），`petArt.mount` 與 `petFx` 共用。每場只建**目前裝備的那 1 隻**。
- 顯示大小約 1.0～1.3 world unit（62～80 CSS px），手機 0.8。
- 光束：一根預先建立的 `CylinderGeometry`（開口、16 段）＋加法混合材質，只改 scale／position／opacity。粒子：一個 `InstancedMesh`（上限 32）或 `Points`，宵與流明的回饋光點共用池子。

### 3.3 控制效果提早碎裂（`hexPhysics.js`）

新增 `api.dispel(kind, opt)`：找出本群（`group` 計數）中帶 `fx` 標籤為 `kind` 的部件，提早執行收尾：

| kind | 現有收尾 | dispel 做法 |
| --- | --- | --- |
| LOCK | `fxLock` 在 `later(ms)` 斷鏈、炸開 | 把同一段斷鏈邏輯抽成 `breakLock(chain)`，dispel 時立即呼叫並取消原本的 `later` |
| FOG | `fxFog` 在 `later(1300)` 往右上吹走 | 立即吹走，方向改成「從光束落點往外」 |
| FAKE | `fxFake` 約 0.9s 裂開 | 立即裂開 |
| REVERSE | `fxReverse` 翻煎餅序列 | 立即反向翻回一次（不重播整段） |

- 同時修正 §1 的殘影問題：流明解除 LOCK 時，`play('LOCK')` 看到 `lockedLanes()` 為空會畫整排鎖鏈；改成由 petAct 告知「這發被解除了」→ 鎖鏈只在 NOVA 預告的目標軌出現 250ms 後被打碎（目標軌資訊在 `cast` 事件的 `lane`）。
- 不改引擎：dispel 只看畫面部件，不讀也不改 `S.lock` 等狀態。

### 3.4 事件接線（`index.html`）

- petAct handler（約 4308 行）改成：`petFx.play(e)`；`fireFeedback` 的文字改名字；`petBurst(sd)` 移除或只在 2D 退路使用；晶片 `.act` 保留。
- 宵：handler 內直接呼叫 `renderRival()`（跳過 0.25 秒節流）並在 `#rvEn` 外層加 `.drain` 殘影元素（DOM，非 WebGL；寬度＝`e.amount`%，位置＝舊值－新值區段）。殘影座標用 `getBoundingClientRect()` 交給 `petFx` 當粒子起點。
- 錨點：`HEX_ANCHOR` 新增 `pet`（晶片中心 x，viewport 頂端 +28px）與 `novaEnergy`（`#rvEn` 外框）。
- `match.on` 只訂閱，不在 handler 內呼叫任何規則函式、不用 `Math.random`（演出隨機用 `petFx` 自己的小 LCG，種子固定）。

### 3.5 浮字與不重疊

- 文字只寫名字：「流明」／「宵」。（`feedback-matrix.md` 的 `petAct` 列同步改寫。）
- 位置：獨立的 `#petTag`（`position:absolute`，在 `#viewport` 左上、晶片下方），不再走 `fireFeedback` 的牌面下方浮字列，避免與判定字 `#pops`、能力名浮字、`#pills` 疊在一起。
- 不重疊規則（測試會量）：`#petTag` 的 rect 不得與 `#pops .pop`、`#pills`、`#rival`、任一 `.track` 的牌面區相交；手機（390×780）同樣成立。
- 光束與粒子允許**短暫**穿過牌面上方空白，但不得停在任何 `.card` rect 上超過 1 幀群（測試以截圖抽樣驗證牌面中心像素不被主題光束色覆蓋超過 150ms）。

### 3.6 三種主題

| 主題 | 流明光束／碎裂 | 宵能量流 | 質感 |
| --- | --- | --- | --- |
| `dystopia`（預設） | 暖白芯＋紅橘邊（`0xf0e6c8`／`0xe8432f`），碎片帶掃描線閃爍 | 紅轉金的斷續資料塊（像被竊取的訊號） | 硬邊、低飽和、輕微 glitch（沿用後處理，不另開 pass） |
| `neon` | 青色芯＋洋紅邊（`0x37e8ff`／`0xff3fd8`），加法發光 | 洋紅→青的光帶，尾巴拖曳 | 高亮、柔光大 |
| `white`（靜謐） | 淺藍芯（`0x8fb4ff`），無加法發光，改細線＋柔陰影 | 細墨線般的淡藍粒子，速度略慢 | 低對比、無閃爍；避免在白底上「髒」 |

色值直接取 `hexPhysics.js` 的 `PALETTE`，新增 `beam`／`drain` 兩鍵，不另立一套。圖騰本身沿用 W12d 調色（流明金、宵紫），只換光暈色。主題切換只發生在對局外，因此開局時依 `profile.theme` 建一次材質即可。

### 3.7 減少動態

- `REDUCED || profile.reducedMotion` 時：不建立圖騰、光束、粒子；`petFx.play` 只做：晶片 `.act` **色閃**（不放大、不旋轉）、`#petTag` 靜態顯示名字 900ms、宵時 `#rvEn` 直接跳到新值（關掉 `transition`），殘影不畫。
- `hexPhysics` 在減少動態時本來就是 no-op，所以不會出現控制效果殘影。

### 3.8 2D 退路

WebGL 不可用、hexPhys 建立失敗或 `?nophys`：用既有 SVG 圖示（`BA.petIconSvg`）做 DOM 版——SVG 從晶片滑到目標、CSS 線條代替光束、殘影照做。功能一致、只是平面。**不做第二套 sprite 美術**（Q-P23）。

### 3.9 效能（重點）

背景：排程器是 `setInterval(scheduler, 25)`（W6f）；主執行緒一卡，下一次會一次補跑多步（先前卡頓 glitch 的成因，`tests/browser/deal-catchup.mjs` 有重現）。所以觸發當下不能有任何重活。

1. **開局前預建**：`petFx.prepare(petId, theme)` 在 `startMatch`（約 7065 行）進場倒數期間呼叫：建圖騰 `Group`、光束、粒子池、所有材質；呼叫 `renderer.compileAsync(scene, camera)`（three r186 有）或退回 `renderer.compile`，讓 shader 在倒數時編好。物件預設 `visible=false`。
2. **觸發時零配置**：不 `new` 任何 Geometry／Material／Vector3（用模組內暫存向量），不改 `material.defines`、不切換 `transparent`／`blending`（會觸發重編）。
3. **既有風險一併處理**：`hexPhysics.js` 的 `mat()` 每次效果都 `new MeshStandardMaterial`，沒有預熱。W13a 順手為 hexPhys 加 `prewarm()`（每主題每種 fx 一個樣本材質先 compile），否則流明把控制效果打碎時仍可能是第一次編譯。
4. 時間軸用 `performance.now()` 補間，不綁排程器步數；分頁隱藏時直接跳到結尾狀態。
5. 對局結束 `petFx.dispose()`：釋放幾何／材質，不留在 overlay scene。
6. 預算：觸發期間單幀 < 8ms（桌機）／< 16ms（手機模擬 4× CPU throttle）；**不得出現 > 50ms 的 long task**；`hexPhys` 同時存活部件仍 ≤ `MAX_BODIES` 100（寵物部件不算 Rapier 剛體）。

### 3.10 美術素材（生成圖片的使用範圍）

- 光束與能量流**用程式產生**（漸層 CanvasTexture、加法混合），不需要點陣素材。
- 可選：用圖片生成做 2～3 張 **256×256 灰階遮罩**（光束碎裂的裂紋、能量顆粒的柔光圓點、靜謐主題的墨點），轉成 base64 內嵌（沿用 `assets/models/*.js` 的 file:// 作法），每張 ≤ 20 KB。顏色一律在 shader／material 端上色，三主題共用同一張遮罩。
- 不用生成圖片做寵物本體的 sprite（圖騰已有 3D 模型；做 2D 版會出現兩種長相，Q-P23）。

### 3.11 測試（W13a）

| 測試 | 內容 |
| --- | --- |
| `tests/pet-fx.test.mjs`（新，Node） | `petFx` 時間軸純函式：給 t 回傳各部件狀態；總長流明 ≤ 1100ms、宵 ≤ 900ms；減少動態只回傳色閃；LCG 固定種子可重現 |
| `tests/browser/pet-vfx.mjs`（新，桌機＋手機） | 用 `launchGame(DESKTOP)`／`launchGame(MOBILE)`，帶流明／宵開對 NOVA 局，觸發 `petAct`：① overlay 上圖騰可見、光束出現後消失；② LOCK 被解除後鎖鏈在 750ms 內消失（修正 §1 殘影）；③ 宵觸發後 `#rvEn` 寬度立刻下降 `amount`%，殘影存在且 900ms 內移除；④ `#petTag` 文字只等於寵物名；⑤ `#petTag` 與 `#pops`／`#pills`／`#rival`／`.track` 不相交；⑥ 三主題各跑一次並截圖；⑦ 無 console error |
| `tests/browser/pet-vfx-reduced.mjs`（新，或併入上一支以 `reducedMotion: 'reduce'` 參數） | `contextOptions: { reducedMotion: 'reduce' }`：沒有圖騰／光束物件被設為 visible、晶片只有色閃 class、`#rvEn` 無 transition |
| `tests/browser/pet-vfx-perf.mjs`（新） | 參考 `tools/glitch-perf.mjs`／`glitch-ingame.mjs` 的 `PerformanceObserver({ type: 'longtask' })`：連續觸發 6 次宵＋1 次流明，**long task 0 筆 > 50ms**；同時記錄排程器每次補跑步數，觸發前後不得出現 > 2 步的補跑（對照 `deal-catchup.mjs` 的偵測方式）；記錄 `renderer.info.programs.length` 在觸發前後**不增加**（證明沒有新 shader 編譯） |
| 既有 | `pet-ui`、`pet-art`、`pet-dex`、`pet-bond`、`match-golden`（逐位元不變）、`npm test` 全過 |

---

## 4. W13b 升級演出

### 4.1 結算頁（`#results`）

- 觸發條件不變：`finish()` 內 `gained.leveled === true`（約 7702 行）。
- 版面：在 `#rPet` 位置展開一張「升級卡」：左側 `petArt.mount(el, id, { size: 150, intro: true })`（沿用 W12d 揭示視窗的 intro），右側「Lv1 → **Lv2**」數字翻牌、下一行新效果（`perk[levelAfter]`）。
- 時間軸：0～400ms 圖騰由小放大；400～900ms 等級數字翻牌＋主題色光環一次；900ms 起新效果文字淡入；全長 ≤ 1.6 秒，**不擋按鈕**（`#rCta` 在 300ms 內可點）。
- 一般 +1（沒升級）：維持現在一行字，加一條小進度條（`after/next`）。
- 三主題：沿用 §3.6 色值；`white` 無加法發光。
- 減少動態：不 intro、不翻牌，直接顯示最終狀態與一次色閃。
- 結算頁本身不在對局中，可使用 `petArt` 自己的 renderer（W12d 已允許 150px reveal 一個 context），離開結算頁即 `unmount`。

### 4.2 收藏頁（`#petDex`）與構築頁

- 升級後**第一次**打開收藏頁：該寵物卡片播 600ms 短版（光環＋等級徽章跳一下）並標「新」；看過後不再播。
- 構築頁 `renderPetBox`（約 6740 行）只加一個「新」小徽章，不播動畫（38px 仍是 SVG）。

### 4.3 存檔

- 需要一個「已看過的等級」標記，才能判斷收藏頁要不要補播。建議 `profile.petSeen = { LUME: 2 }`（只存數字；缺欄位＝視為已看過，舊存檔不會一次跳出一堆「新」）。這是本批唯一的存檔新增（Q-P27）。
- `normalizePets` 補欄位、不改既有欄位；匯出／匯入沿用現有流程；存檔篡改檢查（B6）不把這個欄位列入懲罰判斷。

### 4.4 測試（W13b）

| 測試 | 內容 |
| --- | --- |
| `tests/pets.test.mjs`（擴充） | `normalizePets` 對 `petSeen` 的補值；舊存檔無欄位＝不顯示「新」 |
| `tests/browser/pet-levelup.mjs`（新，桌機＋手機） | 用預設存檔（bond 2 → 勝利後 3）進結算：升級卡出現、canvas 已掛、Lv 數字最終為 2、perk 文字正確、`#rCta` 300ms 內可點、版面不溢出；進收藏頁看到「新」與短版動畫，再進一次不播；減少動態下無 intro；離開結算頁 WebGL context 已釋放（`petArt._views` 為空） |
| 既有 | `pet-bond`、`pet-dex`、`pet-ui` |

---

## 5. W13c Lv3 之後的養成（只設計）

現況：Lv3 在 8 點封頂，之後每勝 +1 仍寫入 `petBond` 但沒有任何回饋。

### 5.1 選項比較

| 選項 | 內容 | 優點 | 風險 |
| --- | --- | --- | --- |
| A 不再成長 | Lv3 即滿級；顯示「滿級」與累計羈絆數 | 零風險 | 滿級後無目標 |
| **B 形態（外觀）** | 累計羈絆達門檻解鎖**形態**：同一隻寵物的外觀變化（調色、額外光環／碎片、戰鬥演出的光束樣式），不影響數值 | 有長期目標、不動平衡、不需 sim | 需要美術（可程式化：換材質色＋多一圈 `shard` 實例） |
| C 數值 Lv4／Lv5 | 繼續小幅能量（流明 refund 12／16、宵 +3／+4） | 直觀 | 平衡上限已接近（W12c 的 Lv3 已在 sim 範圍內）；每加一級都要跑 `sim-suite`，且回報結果需標【推測】 |
| D 次數／新能力 | 流明 2 次解除、宵多吸次數 | 強烈有感 | W11 已證明 2 次解除＝normal +7 pp，**超出 ±3**，不建議 |

### 5.2 建議（待 Q-P22／Q-P26）

- **數值停在 Lv3**；Lv3 之後改做**形態**（選項 B）。草案：累計羈絆 **15** 點「共鳴形態」、**30** 點「極光形態」（宵為「朔月／蝕月」）；收藏頁可在已解鎖形態間切換，戰鬥只換外觀與光束樣式。
- 形態的存檔：`profile.petForm = { LUME: 'base' | 'f1' | 'f2' }`（新欄位，缺＝`base`）。
- 若製作人仍要數值成長：先在 `tools/sim-nova.mjs` 增加 `--pet-level 4/5`，對 `--player-cards none` 校正玩家跑四難度，勝率需維持 **94.5／77.7／40.6／20.5 ±3**，參考玩家（基準 82.0／52.2／27.5／8.8）一併列出；任何未實測的數字標【估計】。
- W13c 不施工；裁決後另開 W14 指引。

---

## 6. 引擎、黃金向量與模擬

- W13a／W13b 不碰 `src/engine/*`、`src/pets.js` 的規則欄位；`petAct` 事件格式不變（`{type, side, id, cleared, uses, left, refund?, amount?}`）。
- `match-golden` 全部 fixture 必須逐位元不變；演出只訂閱事件、不寫狀態、不用 `Math.random`。
- 不需要跑 sim（沒有數值變更）。W13c 若選 C，才需要 §5.2 的 sim 流程。

---

## 7. 施工順序

| 步驟 | 內容 | 測試 |
| --- | --- | --- |
| 1 | hexPhysics：renderer 與 Rapier 解耦、`layer()`、`prewarm()`、`dispel(kind)`；修正 LOCK 解除後整排鎖鏈殘影 | `tests/browser/hex-physics.mjs`、`pet-vfx` ② |
| 2 | `petArt.buildTotem` 抽出、`src/petFx.js` 時間軸＋預建／預編譯 | `pet-fx.test.mjs`、`pet-art` |
| 3 | index.html 接線：petAct handler、`#petTag`、`#rvEn` 殘影、HEX_ANCHOR `pet`／`novaEnergy` | `pet-vfx`（桌機＋手機） |
| 4 | 三主題調色、減少動態、2D 退路 | `pet-vfx` ⑥、`pet-vfx-reduced`、`?nophys` |
| 5 | 效能驗證 | `pet-vfx-perf`、`tools/glitch-perf.mjs` |
| 6 | W13b 結算升級卡、收藏頁補播、`petSeen` | `pet-levelup`、`pets.test` |
| 7 | 文件：`feedback-matrix.md` petAct 列、`acceptance-tests.md` W13 段、handoff／backlog 狀態 | 全部＋`match-golden` |

估計：W13a 3～4 人日、W13b 1～1.5 人日【推測】；W13c 設計 0.5 人日。

---

## 8. 驗收

1. 流明解除時，不看說明也能指出「流明打掉了哪個控制」；宵吸取時，看得到 NOVA 能量條被吸走一段。
2. 戰鬥中的寵物文字只有名字，且不與判定字、能力名、提示 pill、NOVA 面板、牌面重疊（桌機＋手機）。
3. 三主題風格一致；減少動態只剩色閃。
4. 觸發期間無 > 50ms long task、無排程器補跑、無新 shader 編譯。
5. 升級時結算頁有慶祝，且不擋「再來一局」。
6. `npm test` 全過、`match-golden` 逐位元不變。

---

## 9. 待確認

| 編號 | 問題 | 建議 |
| --- | --- | --- |
| Q-P22 | Lv3 之後要不要繼續養成？ | **要，但只做外觀「形態」**（§5 選項 B），數值停在 Lv3；W13c 只出設計，裁決後開 W14 |
| Q-P23 | 戰鬥中用 W12d 3D 圖騰，還是另做 2D sprite？ | **3D 圖騰**，畫在既有 `#hexPhys` overlay（不新增 WebGL context）；2D 只當 WebGL 失敗時的 SVG 退路，不另做 sprite 美術 |
| Q-P24 | 升級演出放在哪裡、多大？ | **結算頁升級卡**（150px 3D intro＋等級翻牌＋新效果，≤ 1.6 秒、不擋按鈕）；收藏頁第一次打開補播 600ms 短版；構築頁只有「新」徽章 |
| Q-P25 | 宵每 2 小節觸發、每場 6 次，演出會不會太吵？ | 每次都播同一套 ≤ 0.9 秒短版，弧線只走畫面上緣；不做逐次加長。若試玩覺得吵，第 3 次起改成只有能量條殘影＋晶片閃 |
| Q-P26 | 形態的門檻與數量？ | 每隻 2 個形態：累計羈絆 15、30；只改外觀與光束樣式，可在收藏頁切換 |
| Q-P27 | 可以新增存檔欄位 `petSeen`（以及 W13c 的 `petForm`）嗎？ | 可以；缺欄位＝已看過／`base`，舊存檔不受影響，不列入篡改懲罰判斷 |
| Q-P28 | 流明解除前要不要先讓控制效果「落下」一下？ | **要，約 250ms**，否則玩家看不到被擋的是什麼；規則已在 t=0 解除，牌面不受影響 |
| Q-P29 | 浮字只寫名字，還是「名字＋動作」？ | **只寫名字**（「流明」／「宵」），符合「戰鬥文字最多只到能力名」；做了什麼交給動畫表達 |
| Q-P30 | 圖騰出擊的起點？（晶片在 `#hud`，overlay 畫不到 viewport 外） | 出生點＝晶片正下方、viewport 頂端 28px，晶片同時閃光當作「出發」；不為此另開覆蓋整個 app 的 canvas |
| Q-P31 | 要不要用圖片生成做素材？ | 只做 2～3 張灰階遮罩（裂紋、柔光點、墨點，≤ 20 KB／張，base64 內嵌），顏色程式上色；寵物本體不用生成圖 |
