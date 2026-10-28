# W13：寵物生效演出與升級演出

> 狀態：**已合併**（2026-10-28，`docs/w13-pet-vfx`／PR #106，merge `50159bb`）。Q-P22～Q-P47 全部裁決（§9）；W13a／W13b 在同一分支施工，W14 另見 [w14-guidance.md](w14-guidance.md)。
> 基準：W12 完成（流明／宵、羈絆 Lv1～3、W12d 3D 圖騰）。前兩批見 [w11-guidance.md](w11-guidance.md)、[w12-guidance.md](w12-guidance.md)。
> 本批分三段，W13a／W13b 可獨立提交、獨立試玩；W13c 只做設計，不施工（Q-P22 已裁決，建議另開 W14，見 §5）：
>
> | 段 | 內容 | 狀態 |
> | --- | --- | --- |
> | W13a | 戰鬥中的生效演出：看得出「搭檔出手 → 做了什麼 → 結果」 | ✅ 已合併（§3） |
> | W13b | 升級演出：結算頁慶祝＋收藏頁補播 | ✅ 已合併（§4） |
> | W13c | 每階段形態、Lv3 目標任務＋材料、特殊奧義（只出設計；已裁決獨立成 W14a→b→c） | ✅ 設計已裁決（§5、[w14-guidance.md](w14-guidance.md)） |
>
> 原則不變：寵物是戰術支援，不是節奏輔助。W13a／W13b **只改畫面**：不改引擎、不改規則、不改存檔語意（除 §4.3 一個「已看過」標記，Q-P27 已裁決），對局黃金向量必須逐位元不變；不改軌道數；戰鬥中的文字最多只出現能力（搭檔）名稱。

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

- 不改引擎、事件格式、解除優先序、吸取量、次數、冷卻；不加數值成長（Lv3 為最後一階；奧義屬 W14c，必走 sim）。
- 不改軌道數、不擋牌面、不在牌面上方出現任何文字或光束停留。
- 不做雙人／線上的寵物演出（寵物本來就只在對 NOVA 的單人 PvE 生效）。
- 不做形態、任務、材料、奧義的施工（W13c 只出設計與問題；W13b 升級卡預留 `form` 參數）。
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

## 5. W13c → 建議獨立成 W14：形態、Lv3 目標任務、材料、特殊奧義（只設計）

> **Q-P22 已裁決（2026-10-28，製作人）：** 「每個階段都要有外觀形態改變，Lv3 作為最後一階段養成。Lv3 開啟特殊奧義招式的目標任務（需額外材料搜集）。」
>
> - Lv1／Lv2／Lv3 **每個羈絆階段各有一個形態**（取代舊草案「累計羈絆 15／30 解鎖形態」）。
> - **Lv3 是最後一階**，之後不再有數值成長。
> - 到 Lv3 開啟該寵物的**目標任務**，需要額外**材料**；完成後解鎖該寵物的**特殊奧義招式**。
> - 奧義會影響平衡：必須用 `tools/sim-nova.mjs` 驗證，四難度勝率以 **W10e 目標 80／50／25／10 ±5**（`tools/sim-suite.mjs` 參考玩家、11 曲中位數）驗收；未實測的數字一律標【估計】。（W15 Q-T1，2026-10-28 改：舊的 full／校正玩家 94.5／77.7／40.6／20.5 ±3 只當歷史參考。）
>
> 本節只出設計，不施工。範圍已超過「演出」，已裁決獨立成 **W14**（Q-P32），施工另見 [w14-guidance.md](w14-guidance.md)；本文件 W13 只預留介面。

現況：`src/pets.js` 的 `BOND_STEPS = [3, 8]`，Lv3 在 8 點封頂；之後每勝仍會寫入 `petBond`，但沒有任何回饋。

### 5.1 建議拆段（W14）

| 段 | 內容 | 影響平衡 | 依賴 |
| --- | --- | --- | --- |
| W14a | 每階段形態（Lv1／Lv2／Lv3 外觀）＋W13b 升級卡的「變身」 | 否（純外觀，不需 sim） | W13a（戰鬥圖騰）、W13b（升級卡） |
| W14b | Lv3 目標任務＋材料（資料、存檔、結算頁進度、收藏頁任務面板） | 否（只是解鎖條件） | W14a、B6 第 1～2 項（§5.6） |
| W14c | 特殊奧義（引擎規則、輸入、回放、sim 校正、奧義演出） | **是，必跑 sim** | W14b |

W14a 可以先上：不動平衡，又能直接回應「每個階段都要有外觀」。

### 5.2 每階段形態（W14a）

- **形態跟著羈絆等級走**（Lv1＝第一形態……），由 `BA.petBondLevel` 推導，不另存「目前形態」（Q-P26）。收藏頁可以預覽已達成和下一階的剪影。
- 暫名（Q-P34）：

| 寵物 | Lv1 | Lv2 | Lv3 |
| --- | --- | --- | --- |
| 流明 | 微光（現行 W12d 金色渾天儀） | 流明環（多一圈軌道環＋碎光衛星、核心更亮） | 曙光（新輪廓：展開的光翼／放射冠，奧義時完全展開） |
| 宵 | 新月（現行紫羅蘭月牙球） | 弦月（月牙加厚、外圍星屑環） | 蝕月（新輪廓：黑核＋日冕光環） |

- **做法（Q-P33）**：Lv2 用**程式化配件＋調色**（多一組 `shard` 的 `InstancedMesh`、多一圈 EdgesGeometry 環、core emissive 加強），不必再進 Blender。Lv3 每隻做**一個 Blender 輪廓變體**（沿用 `tools/pet-art.py` → `tools/build-pet-models.mjs` → `assets/models/pet-lume-f3.js`），上限約 3k 三角面、每檔 ≤ 50 KB（base64）【估計】，換軸與 fit 規則照 W12d。
- 三主題沿用 §3.6：形態只改造型，顏色仍由主題調色決定；`white` 不加發光。
- 戰鬥：W13a 的 `buildTotem(id, theme)` 擴成 `buildTotem(id, theme, form)`，開局時依目前等級建一次、預編譯一次（§3.9 規則不變）。
- **W13b 升級卡變身（Q-P35）**：0～400ms 顯示舊形態 → 400～700ms 白光包覆＋縮放脈衝（舊模型淡出、新模型淡入，兩個 Group 都預先建好）→ 700～1000ms 新形態轉一圈定格＋「Lv2 · 流明環」→ 新效果文字。全長仍 ≤ 1.6 秒、`#rCta` 300ms 內可點。減少動態：直接顯示新形態＋一次色閃。W13 施工時升級卡先只換等級（新舊同一個模型），W14a 只要接上 `form` 參數，不必重做版面。
- 測試：`pet-art.mjs` 擴充三形態都可載入、直立、fit 1.2；`pet-levelup.mjs` 擴充升級後 canvas 內是新形態（比對 `userData.form`）。

### 5.3 Lv3 目標任務與材料（W14b）

**材料（Q-P36、Q-P37）**

- 每隻一種：流明「曙光碎片」、宵「月砂」（暫名）。只用來完成該寵物的任務，**不能**換金幣、卡、天賦。
- 來源：**對 NOVA 的單人 PvE 勝利**，且**裝備中**的寵物已 Lv3、任務未完成。依難度 easy 1／normal 2／hard 3／hell 4；輸局 0。
- 不計：雙人、線上、回放、教學（與 W12c 羈絆規則一致）。每日挑戰：建議**每天第一次勝利額外 +2**（給回訪理由，但因每日挑戰用標準化配裝，只看是否裝備寵物）。
- 任務完成後不再掉落（不囤積）。
- 結算頁在 `#rLoot` 同一行加「曙光碎片 +2（12/24）」，不另開視窗。

**任務形狀（Q-P38）**：兩步，每隻同一個骨架，內容依寵物個性：

| 步 | 流明 | 宵 |
| --- | --- | --- |
| 1 收集 | 曙光碎片 24 | 月砂 24 |
| 2 試煉 | 在 hard 以上，以流明解除 NOVA 控制的那一場獲勝 1 次 | 在 hard 以上，6 次吸取全部用完的那一場獲勝 1 次 |

- 長度：只打 normal 約 12 勝；混合 hard 約 8～10 勝【估計】。試煉條件由結算時的本場統計判斷（畫面層在對局中累計本場 `petAct` 事件次數，結算時交給任務判斷），不需要新增引擎狀態。
- 試煉放在收集之後，避免「條件滿足了卻還沒材料」的挫折；試煉可以和收集最後一場同場達成。
- UI：收藏頁 Lv3 寵物卡下方一個任務面板（兩步勾選＋進度條）；構築頁「新」徽章也用在「任務可領取」。

### 5.4 特殊奧義（W14c，影響平衡）

**觸發（Q-P41、Q-P42）**：

- **手動，一場一次**。桌機一個專用鍵（不與 0～2 施法鍵、Space 衝突；建議 `E`，待確認現有鍵位），手機點 HUD 的寵物晶片。
- **第 8 小節之後**才可以用（開場不能直接爆發），晶片在可用時亮起充能環；只在對 NOVA 的單人 PvE 有效。
- 用手動，是因為「招式」要讓玩家自己決定時機，也比較好調 sim（策略可以參數化）；不做自動。
- 奧義是**新的引擎規則**：輸入寫進回放（新 input type，例如 `'U'`），舊回放與現有 golden fixture 逐位元不變，另加一組含奧義的新 fixture。

**內容（Q-P39、Q-P40）**，優先沿用既有機制，降低平衡風險：

| 寵物 | 奧義（暫名） | 效果草案 | 沿用 | 預期影響 |
| --- | --- | --- | --- | --- |
| 流明 | 曙光結界 | 立即解除目前的控制，接下來 **8 小節**內 NOVA 的**下一個**控制被反射回 NOVA（之後結界消失） | `S.mirror` 反射鏡機制 | normal +2～4 pp【估計】 |
| 宵 | 蝕月 | 立即吸走 NOVA **最多 40** 能量，其中 1/4 轉給玩家；之後 4 小節內 NOVA 能量回復 −50% | `petTick` 的 drain 路徑＋新的回復倍率欄位 | normal +2～4 pp【估計】 |

- 不給加分、不碰牌堆、不自動拍牌（寵物原則不變）。
- **sim 驗證（Q-P44）**：`tools/sim-nova.mjs` 新增 `--pet-ult`（開啟奧義）與 `--ult-policy first|smart`（第 8 小節立刻用／NOVA 能量 ≥ 60 或被控制時才用）。驗收標準：**Lv3 寵物＋奧義（smart 策略）**下，`tools/sim-suite.mjs` 參考玩家 11 曲中位數仍在 **W10e 目標 80／50／25／10 ±5**（基準 82.0／52.2／27.5／8.8；W15 Q-T1 改，舊的 full／校正玩家 94.5／77.7／40.6／20.5 ±3 只當歷史參考、可附表）；先跑 `sim-suite` 粗估，超出範圍就調小持續時間或吸取上限，**不能**靠調 NOVA 本體。所有上表數字在實測前都是【估計】。

**奧義演出（Q-P43）**：

- 全長 ≤ 1.5 秒；Lv3 形態圖騰放大到約 2.5 world unit，從晶片下方升到畫面上緣中央 → 招式動畫 → 收回。流明：光翼展開，一圈光環落在玩家牌桌外緣（結界持續期間保留一條細的邊框光，不蓋牌面）。宵：日冕光環張開，NOVA 能量條整段被抽成一道粗能量流。
- 文字只有奧義名（「曙光結界」／「蝕月」），符合戰鬥文字最多只到能力名的規則。
- 牌面被光效覆蓋不得超過 200ms；三主題各一套色；減少動態：晶片色閃＋奧義名＋結界邊框靜態顯示。
- 效能沿用 §3.9：奧義用到的模型、材質、粒子在開局預建並預編譯（只有任務完成的寵物才建）；`pet-vfx-perf` 擴充奧義觸發的 long task 檢查。

### 5.5 存檔（Q-P45）

| 欄位 | 內容 | 缺欄位時 |
| --- | --- | --- |
| `petSeen`（W13b） | `{ LUME: 2 }` 已看過的升級等級 | 視為已看過 |
| `petQuest`（W14b／c） | `{ LUME: { mats: 12, step: 1, ult: false } }` | 視為任務未開始、`mats: 0` |

- 形態由等級推導，**不需要** `petForm`。
- `normalizePets` 只補欄位；匯出／匯入沿用。

### 5.6 與存檔篡改懲罰的關係（Q-P46）

- 現在的 `computeChecksum`（`index.html` 約 3907 行）只涵蓋金幣、勝場、出戰格數、擁有卡、卡等級、分支，**沒有** `petBond`。奧義影響平衡，所以 `petBond` 與 `petQuest.ult` 應納入檢查。
- 直接把欄位加進雜湊會讓**所有既有存檔**的 `_ck` 對不上，全部被判篡改（B6 誤判會更嚴重）。建議改成**有版本的 checksum**：加 `_ckv: 2`；讀檔時舊版 `_ck` 對得上就靜默改簽 v2，對不上才算篡改。
- W14b 開工前先修 B6 第 1 項（小丑演出外洩）與第 2 項（沒有 `_ck` 就靜默重簽）。
- 被判篡改的存檔**不加新懲罰**（沿用現有偷金幣），但結算時不發材料、不推進任務，避免懲罰和進度互相干擾。

### 5.7 其他模式（Q-P47）

奧義只在對 NOVA 的單人 PvE 生效。雙人、線上不出現；每日挑戰同樣不生效（標準化配裝）；回放照紀錄重現（含 `'U'` 輸入）。

---

## 6. 引擎、黃金向量與模擬

- W13a／W13b 不碰 `src/engine/*`、`src/pets.js` 的規則欄位；`petAct` 事件格式不變（`{type, side, id, cleared, uses, left, refund?, amount?}`）。
- `match-golden` 全部 fixture 必須逐位元不變；演出只訂閱事件、不寫狀態、不用 `Math.random`。
- 不需要跑 sim（沒有數值變更）。W14c 奧義才需要 §5.4 的 sim 流程。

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

估計：W13a 3～4 人日、W13b 1～1.5 人日【推測】。W14（另開指引）：W14a 2～3（含 2 個 Blender Lv3 模型）、W14b 1.5～2、W14c 3～4（含 sim 校正）人日【推測】。

---

## 8. 驗收

1. 流明解除時，不看說明也能指出「流明打掉了哪個控制」；宵吸取時，看得到 NOVA 能量條被吸走一段。
2. 戰鬥中的寵物文字只有名字，且不與判定字、能力名、提示 pill、NOVA 面板、牌面重疊（桌機＋手機）。
3. 三主題風格一致；減少動態只剩色閃。
4. 觸發期間無 > 50ms long task、無排程器補跑、無新 shader 編譯。
5. 升級時結算頁有慶祝，且不擋「再來一局」。
6. `npm test` 全過、`match-golden` 逐位元不變。

---

## 9. 裁決（全部 ✅ 2026-10-28，製作人：照建議）

| 編號 | 問題 | 裁決 |
| --- | --- | --- |
| Q-P22 | Lv3 之後要不要繼續養成？ | ✅ **已裁決（2026-10-28）**：Lv1／Lv2／Lv3 每階段各有一個外觀形態；Lv3 是最後一階，不再加數值；Lv3 開啟目標任務（需收集材料），完成後解鎖特殊奧義（須 sim 驗證）。設計見 §5 |
| Q-P23 | 戰鬥中用 W12d 3D 圖騰，還是另做 2D sprite？ | ✅ 裁決 2026-10-28（照建議）：**3D 圖騰**，畫在既有 `#hexPhys` overlay（不新增 WebGL context）；2D 只當 WebGL 失敗時的 SVG 退路，不另做 sprite 美術 |
| Q-P24 | 升級演出放在哪裡、多大？ | ✅ 裁決 2026-10-28（照建議）：**結算頁升級卡**（150px 3D intro＋等級翻牌＋新效果，≤ 1.6 秒、不擋按鈕）；收藏頁第一次打開補播 600ms 短版；構築頁只有「新」徽章 |
| Q-P25 | 宵每 2 小節觸發、每場 6 次，演出會不會太吵？ | ✅ 裁決 2026-10-28（照建議）：每次都播同一套 ≤ 0.9 秒短版，弧線只走畫面上緣；不做逐次加長。若試玩覺得吵，第 3 次起改成只有能量條殘影＋晶片閃 |
| Q-P26 | （改寫）形態跟著等級自動切換，還是讓玩家自己選？ | ✅ 裁決 2026-10-28（照建議）：舊草案「羈絆 15／30 解鎖」作廢。**跟著目前羈絆等級自動切換**，不另存；收藏頁可以預覽各階形態。之後若要「切回舊形態」再加 |
| Q-P27 | （改寫）W13 可以新增存檔欄位 `petSeen` 嗎？ | ✅ 裁決 2026-10-28（照建議）：可以；缺欄位＝已看過，舊存檔不受影響，不列入篡改判斷。形態由等級推導，不需要 `petForm`；W14 的欄位見 Q-P45 |
| Q-P28 | 流明解除前要不要先讓控制效果「落下」一下？ | ✅ 裁決 2026-10-28（照建議）：**要，約 250ms**，否則玩家看不到被擋的是什麼；規則已在 t=0 解除，牌面不受影響 |
| Q-P29 | 浮字只寫名字，還是「名字＋動作」？ | ✅ 裁決 2026-10-28（照建議）：**只寫名字**（「流明」／「宵」），符合「戰鬥文字最多只到能力名」；做了什麼交給動畫表達 |
| Q-P30 | 圖騰出擊的起點？（晶片在 `#hud`，overlay 畫不到 viewport 外） | ✅ 裁決 2026-10-28（照建議）：出生點＝晶片正下方、viewport 頂端 28px，晶片同時閃光當作「出發」；不為此另開覆蓋整個 app 的 canvas |
| Q-P31 | 要不要用圖片生成做素材？ | ✅ 裁決 2026-10-28（照建議）：只做 2～3 張灰階遮罩（裂紋、柔光點、墨點，≤ 20 KB／張，base64 內嵌），顏色程式上色；寵物本體不用生成圖 |
| Q-P32 | W13c 要不要獨立成 W14？ | ✅ 裁決 2026-10-28（照建議）：**要**。W14a 形態（不影響平衡，可先上）→ W14b 任務＋材料 → W14c 奧義（必跑 sim）。W13 只在升級卡和 `buildTotem` 預留 `form` 參數 |
| Q-P33 | 每階段形態要做 Blender 新模型，還是用 shader／配件變化？ | ✅ 裁決 2026-10-28（照建議）：**混合**：Lv2 用程式化配件＋調色（不進 Blender），Lv3 每隻做一個 Blender 輪廓變體（約 3k 三角面、≤ 50 KB【估計】） |
| Q-P34 | 形態的名稱與造型？ | ✅ 裁決 2026-10-28（照建議）：暫名：流明「微光／流明環／曙光」、宵「新月／弦月／蝕月」；Lv1＝現行 W12d 模型。請製作人定名 |
| Q-P35 | 升級卡怎麼表現形態改變？ | ✅ 裁決 2026-10-28（照建議）：舊形態 → 白光包覆＋縮放脈衝 → 新形態轉一圈定格＋「Lv2 · 形態名」；≤ 1.6 秒、不擋按鈕；減少動態直接顯示新形態 |
| Q-P36 | 材料從哪裡來？ | ✅ 裁決 2026-10-28（照建議）：每隻一種專屬材料（曙光碎片／月砂），只來自對 NOVA 單人 PvE **勝利**，並且要裝備中的寵物已 Lv3、任務未完成；easy 1／normal 2／hard 3／hell 4；完成後不再掉落 |
| Q-P37 | 每日挑戰算不算材料來源？ | ✅ 裁決 2026-10-28（照建議）：算，**每天第一次勝利額外 +2**；雙人、線上、回放、教學不算 |
| Q-P38 | 任務的形狀與長度？ | ✅ 裁決 2026-10-28（照建議）：兩步：收集 24 個材料 → hard 以上的試煉勝利 1 場（流明：那場解除過控制；宵：6 次吸取全用完）；約 8～12 勝【估計】 |
| Q-P39 | 流明的奧義？ | ✅ 裁決 2026-10-28（照建議）：「曙光結界」：立即解除目前的控制，8 小節內 NOVA 的下一個控制被反射回 NOVA（沿用反射鏡機制）；normal +2～4 pp【估計】，以 sim 為準 |
| Q-P40 | 宵的奧義？ | ✅ 裁決 2026-10-28（照建議）：「蝕月」：立即吸走 NOVA 最多 40 能量（1/4 轉給玩家），之後 4 小節內 NOVA 能量回復 −50%；normal +2～4 pp【估計】，以 sim 為準 |
| Q-P41 | 奧義怎麼觸發？ | ✅ 裁決 2026-10-28（照建議）：**手動、一場一次、第 8 小節之後才能用**；只在對 NOVA 單人 PvE 有效；輸入寫進回放（新 input type），既有 golden 逐位元不變、另加奧義 fixture |
| Q-P42 | 奧義的按鍵？ | ✅ 裁決 2026-10-28（照建議）：桌機一個專用鍵（建議 `E`，施工前先查現有鍵位避免衝突），手機點寵物晶片；可用時晶片亮充能環。**施工前檢查：`E` 已是第 3 張能力卡（單人 `q/w/e`、雙人 `KeyQ/W/E`），改建議 `R`，待製作人確認**（見 w14-guidance §2） |
| Q-P43 | 奧義演出？ | ✅ 裁決 2026-10-28（照建議）：≤ 1.5 秒；Lv3 形態圖騰放大升到上緣中央；文字只有奧義名；牌面被覆蓋 ≤ 200ms；三主題各一套；減少動態只剩色閃＋奧義名；開局預建並預編譯，納入 long task 檢查 |
| Q-P44 | 奧義的 sim 驗收標準？ | ✅ 裁決 2026-10-28（照建議）：sim 加 `--pet-ult`、`--ult-policy first\|smart`；**Lv3＋奧義（smart）** 下 sim-suite 參考玩家 11 曲中位數維持 W10e 目標 80／50／25／10 ±5（2026-10-28 依 W15 Q-T1 更正；原文 94.5／77.7／40.6／20.5 ±3 為舊 §14 目標）；超出範圍就調小奧義，不調 NOVA；實測前都標【估計】 |
| Q-P45 | 存檔欄位？ | ✅ 裁決 2026-10-28（照建議）：`petSeen`（W13b）＋`petQuest: { id: { mats, step, ult } }`（W14）；缺欄位＝未開始；不要 `petForm` |
| Q-P46 | 和存檔篡改懲罰怎麼配合？ | ✅ 裁決 2026-10-28（照建議）：checksum 改成有版本（`_ckv: 2`），把 `petBond` 與 `petQuest` 納入；舊版對得上就靜默改簽。W14b 前先修 B6 第 1～2 項。被判篡改的存檔不加新懲罰，但不發材料、不推進任務 |
| Q-P47 | 奧義在其他模式？ | ✅ 裁決 2026-10-28（照建議）：只在對 NOVA 單人 PvE；雙人、線上、每日挑戰不生效；回放照紀錄重現 |

---

## 10. 施工紀錄（2026-10-28，W13a＋W13b 完成；W14 未動）

### 10.1 實作摘要

| 部分 | 檔案 | 說明 |
| --- | --- | --- |
| hexPhysics | `src/hexPhysics.js` | renderer 與 Rapier 脫鉤；`layer()`、`prewarm()`、`dispel(kind)`、`liveAt()`；LOCK 在收到 `cast` 當下快照被鎖的軌（`host.lockedLanes()`），流明解除後只在目標軌閃 250ms 就碎，排隊重播不再退回整排 |
| 圖騰 | `src/petArt.js` | `buildTotem(id,{form})` 抽出，收藏頁與戰鬥共用模型／材質；`mount` 新增 `introMs`、`form`（W14 預留） |
| 演出 | `src/petFx.js`、`src/petFxTex.js` | 流明驅散／宵吸能時間軸、預建物件、LCG 粒子；3 張內嵌灰階 PNG 遮罩（裂紋／柔光點／墨點，各 ≤ 20 KB，color type 0）放在獨立檔 `petFxTex.js` |
| 接線 | `index.html` | petAct → `petFx.play(e)`；`#petTag`（role=status、只寫名字）；`#rvEn` 能量殘影；開局 `prepare`、結束 `dispose`；WebGL 不可用 → 2D 退路（晶片閃＋SVG） |
| 升級卡 | `index.html` | `renderResultPet()`：升級＝`.plv` 卡（150px 3D intro 400ms＋Lv 翻牌＋新效果）；一般 +1＝一行字＋`role=progressbar` 進度條；離開結算頁 `releaseResultPet()` 釋放 WebGL，回到結算頁 `remountResultPet()`（不重播 intro） |
| 收藏頁／構築頁 | `index.html` | 構築頁 `#petNew`「新」徽章（無動畫）；`#petDexBtn` 打開時對新升級卡片補播 600ms 短版（`.replay`），並標記已看過 |
| 存檔 | `src/pets.js` | `petSeen`：`normalizePets` 清洗（非物件→{}、未知 id／非數字／<1 刪除、上限 3）；`petIsNew`／`petMarkLeveled`／`petMarkSeen`。缺欄位＝已看過；不在 checksum 內 |

### 10.2 實測（headless Chrome＋SwiftShader）

- 流明：beam 命中後 dispel 約 456～488ms；鎖鏈消失 762～921ms；宵：NOVA −16 殘影 856～890ms。
- `play()` 1.8～2.4ms、每幀 1.2ms；觸發前後 WebGL programs 20→20（無新 shader 編譯）；排程器補跑 ≤ 2 步（基準 1）。
- 升級卡全部動畫 ≤ 1.2s；`#rCta` 第一顆按鈕在結算後 224～310ms 內可點且未被蓋住（頁內 `elementFromPoint` 量，不用 Playwright trial click——headless 下它光捲動＋等穩定就要 ~1.7s，沒有升級卡時一樣）。
- **long task 注意**：headless SwiftShader 下 compositor Commit 本身就有 55～158ms 的 long task，沒有寵物時也有。`pet-vfx-perf` 因此和「無寵物、同一發 LOCK」對照組比較：桌機 基準 61／對照 113／宵 156／流明 140ms；手機 0／58／105／94ms。宵在桌機比對照多約 40ms（原因未定位，推測是能量殘影的 DOM 合成【推測】），在測試門檻內；真機 GPU 上需再量。`BA_STRICT_LT=1` 可改成嚴格 ≤ 50ms。
- 流明那段 geometries 10→14 來自 NOVA 的 W10 LOCK 鎖鏈本身，不是寵物；所以 geometries 只對宵檢查。

### 10.3 與指引的差異

1. **預編譯不夠**：three r186 `compileAsync` 只編 shader，貼圖、頂點緩衝與 MeshStandardMaterial 內部查表要真的畫一次才上傳 → `prewarm()` 額外對 1×1 離屏 RenderTarget 畫一幀；petFx 另有 `uploadTex`。「零配置」指觸發時零 GPU 配置（JS 物件仍有少量）。
2. 圖騰出生點：晶片正下方，但水平以晶片中心再往內偏移，避免手機貼邊被裁。
3. Lv2／Lv3 回能量的光點用 DOM（`.pet-refund`），不在 overlay 畫——玩家能量條在 overlay 範圍外。
4. 光束終點是目標控制物件的上緣，不是中心（避免蓋住被打碎的部件）。
5. REVERSE 被解除時是 250ms 的「翻回」，不重播整段反轉動畫。
6. `#petTag` 在命中（dispel／吸取）時出現，不在觸發 t=0；`hold()／release()` 會連 CSS 淡出一起停住（測試截圖用）。
7. §3.3 寫「目標軌資訊在 `cast` 事件的 `lane`」不正確：`cast` 事件沒有 lane；改成收到 `cast` 時從玩家狀態 `lock.id／id2` 快照。
8. 升級卡實際總長 1.2s（指引上限 1.6s）。
9. 若同一場同時解鎖新寵物（`#petGet` 視窗）又升級，畫面上會短暫有兩個 petArt WebGL context；離開結算頁都會釋放。
10. 收藏頁補播只在由 `#petDexBtn` 打開時發生；在收藏頁內裝備／重繪會保留「新」徽章但不重播。
11. 截圖時每張都開新的一場（流明解除後 NOVA 有免疫，同一場不能連拍）。
12. 測試調整：`pet-ui`、`pet-dex` 原本檢查「流明 解除…」「宵 吸取 N 能量」飄字，改成檢查 `#petTag` 只寫名字。

### 10.4 W14 相關（未實作）

- Q-P42 奧義鍵由 `E` 改建議 `R`：`E` 已是第 3 張能力卡（單人 `q/w/e`、雙人 `KeyQ/W/E`），用 `E` 會在第 3 張卡與奧義之間衝突；`R` 目前沒有綁定，且在左手 Q/W/E 旁邊。待製作人確認，W13 未綁任何新鍵。

### 10.5 測試

- Node：`tests/pet-fx.test.mjs`（新）、`tests/pets.test.mjs`（+petSeen）。
- Browser：`pet-vfx`、`pet-vfx-reduced`、`pet-vfx-perf`、`pet-levelup`（新；桌機＋手機＋減少動態），並回歸 `pet-ui`、`pet-dex`、`pet-bond`、`pet-art`、`pet-unlock`、`card-vfx`、`match-golden`（逐位元不變）、`deal-catchup`、`feedback`、`hex-physics`。
- 截圖：`/workspace/w13-lume-dispel-*`、`w13-noct-drain-*`、`w13-levelup-*`（三主題 × 桌機／手機）。
