# W18a 跑車：3D 車設計（接入 AI 生成的車）

> 狀態：**待製作人確認**（2026-10-30）。確認後依此寫施工計畫，分支沿用 `feat/w18a-neon-sweep`。
> 前情：`docs/handoff-w18a-scene-fx.md`。規則層（`sceneSweep`、`scenePreview`／`sceneGo` 事件）不動，本文件只處理**畫面層**。

## 1. 為什麼要做

製作人看過第二版（`src/sceneFx.js` 的 canvas 2D 俯視輪廓車）後，評價是「車子的樣式遠遠低於我的想法」。動作編排（預告出場、甩尾、衝撞、撞飛文字）製作人沒有再抱怨，問題集中在**車的造型和美術品質**。

製作人要的感覺：
- **動作像 Need for Speed**：車有重量，甩尾時車身往外傾、輪胎冒煙，衝撞是真的撞上去。
- **外型和氣氛像銀翼殺手**：深色金屬車殼反射霓虹，車燈在霧裡拉出光束，畫面偏暗偏冷。

## 2. 已經決定的事（製作人裁決）

| 編號 | 決定 | 來源 |
|---|---|---|
| C1 | 做法用 **three.js 的 3D 車**（handoff §5 的做法 A） | 製作人選 A |
| C2 | **鏡頭不動**。車在牌桌現有的透視裡跑，不切換視角、不壓低鏡頭（避免影響打牌手感）。撞擊時只加**很短的震動與縮放**（< 0.1 秒為主，現有 `sceneShake` 可加強） | 製作人同意 |
| C3 | 車的模型用**製作人以 Meshy 生成的「Midnight Predator」**（黑色超跑、紅色尾燈）。另一台自建楔形車落選 | 製作人在試看頁面比較後選定 |
| C5 | **車要大到真的撞到牌堆**：撞擊瞬間，車頂（或車頭上緣）在畫面上要碰到目標牌堆的底部，看起來是撞上去，不是從底下鑽過。車可能占兩三軌寬，這是接受的代價。不改牌堆位置或版面 | 製作人選「車放大撞到」 |
| C4 | 動作編排沿用現有 `sceneFx.js` 的時間軸：預告整個小節（車出場、繞場甩尾）→ 小節開頭衝過目標軌 → 撞飛／躲過 → 離場。只換「車與周邊特效的畫法」 | handoff §5 |

試看頁面（丟棄式，不進 repo）：`scratchpad/carspike/index.html`。它是平放牌桌的簡化場景，**不是**遊戲的真實版面；光束、尾燈光帶、煙、火花、衝擊波的手法可以參考。

## 3. 目標

1. 遊戲中（`?scene=neon`）預告期間，看到的是**有材質的 3D 黑色超跑**，不是平面輪廓。
2. 車**貼在遊戲地板上跑**（見 §5.1），視角與牌桌一致。不能看起來像浮在畫面上的貼紙。
3. 甩尾有：車身偏角（沿用 `carAt` 的 slip）、車身往外側傾、後輪冒煙、地面胎痕。
4. 車燈：前方兩道光束（加算混色的錐形）、地面上的光暈、紅色尾燈拖出光帶。
5. 撞擊：每一軌在車經過時才讓牌飛走（沿用現有逐軌判定時機）、火花、衝擊波、白光閃、「撞飛！／躲過」文字、震動、`carCrash` 音效。
6. 撞擊後，場景列照舊顯示「撞飛 N 張／撞空」。

## 4. 不做（非目標）

- 不改任何規則、引擎、回放、線上同步（`src/engine/*`、`src/scene.js`、`src/replay.js` 不動）。golden 必須逐位元不變。
- 不改鏡頭。
- 不做新的路徑或時間軸設計，也不改預告長度（仍是整個小節）。
- 不處理 handoff §5 列的其他待辦（平衡重跑、Q13 文件、手機版面正式驗收），除非是本工作直接造成的問題。
- 不導入 GLTFLoader 或任何新的執行期函式庫。

## 5. 限制與做法

### 5.1 車要貼在哪個平面

遊戲畫面是 CSS 3D：`.floor`（`translateY(210px) rotateX(90deg)`，3400×3400 的格線地板）放在 `#camera` 裡，`#camera` 的 transform 是 `translateZ(zoom) rotateX(-tilt) rotateY(yaw)`，每幀由 `cam` 物件更新。`#viewport` 的 `perspective: 1100px`，`perspective-origin` 會依模式改變（單人 `50% 36%`、`pve-split` 是 `35% 36%`）。

**牌堆是直立的，站在地板上**。車要跑在這片地板上，從牌堆前方掠過，撞的是目標軌牌堆的底部。

**做法（建造者決定細節）**：three.js 的相機和場景要重現同一套 CSS 透視。也就是 fov 由 1100px 與 viewport 高度推得，`perspective-origin` 用 `setViewOffset` 或投影偏移處理，再套上 `#camera` 的 zoom／tilt／yaw 和 `.floor` 的位移。這樣車在地板上的任一點，投影後都會和 CSS 地板的同一點重合。

CSS 透視的組成要完整：還要算進 `#scaler` 的位移與縮放（含節拍脈動）、每幀的 `cam.yaw` 搖擺。

**注意：牌堆其實浮在地板上方約 100～150px**，地板上只有 `.tshadow`（`--fy: 210 - y`）。所以對齊的基準是**每軌的影子中心**，也就是牌堆正下方的地板點，不是牌堆的外框。

**驗收標準**：在 CSS 地板座標上取一組已知點（每軌 `.tshadow` 的中心，加上地板上至少兩個離軌道較遠的點），分別用「CSS 實際排版位置」（`getBoundingClientRect` 或 DOMMatrix）和「three 相機投影」算出畫面座標，兩者誤差 ≤ 4 CSS px。測試不能用同一台 three 相機先反推再投影，那樣永遠會過。單人與 `split=pve` 都要過。

**`split=pve`（我的決定）**：車只跑在**玩家自己的地板**上。NOVA 那半邊（`#half2`，有自己的透視）不另做 3D 相機。NOVA 的目標牌在車的畫面 x 經過時照樣飛走，和現在的 2D 版相同。

**路徑（我的決定）**：把 `waypoints()` 改成**地板座標**上的路徑，時間點、拍點和音效 cue 不變，畫面上的軌跡可以和現在不同。這是為了讓車在地板上有一致的速度與大小。車的大小隨遠近變化（這是透視本來就有的效果）。

### 5.2 用哪個 canvas／renderer

**我的決定**：在 `#sceneFxCv` 旁邊新增一個 WebGL canvas（例如 `#sceneCar3d`），只在 `?scene=neon` 且有預告時才建立 renderer，閒置時停止 render。不共用 `hexPhys` 的 renderer，原因是 `hexPhys` 的相機是「Z=0 對齊螢幕像素」的微透視，和 CSS 地板的透視不同；它還能被 `?nophys` 關掉。

`#sceneFxCv`（2D）保留，用來畫「撞飛！／躲過」文字和閃光，也作為 WebGL 失敗時的後備（見 §5.5）。

### 5.3 模型資產

- 來源：`~/Downloads/Meshy_AI_Midnight_Predator_20261029_texture_obj/`（OBJ 25 萬面、2048 貼圖）。
- 依專案慣例（`assets/models/README.md`、`tools/build-pet-models.mjs`）：資產用**內嵌 base64 的 `.js` 檔**，以 `<script>` 載入，`file://` 也能用，**不用 GLTFLoader**。
- 建置流程放 `tools/`（例如 `tools/build-car-model.mjs` 加上 Blender 減面腳本），輸出 `assets/models/car-predator.js`，掛在 `BA.carModels.PREDATOR`。內容包含：量化位置、UV、法線、索引，以及 JPEG 貼圖（base64）。
- 預算：約 2～2.5 萬三角面、貼圖 1024²、輸出檔 ≤ 1 MB。試看版是 4 萬面，在桌面瀏覽器看起來夠用。
- 車頭方向、尺寸：原檔車頭朝 −X、長邊在 X。建置時置中、底部貼齊 y=0，並記錄車長。
- 在 `assets/models/README.md` 記錄來源（Meshy，由製作人生成，授權依 Meshy 方案條款）、原始與減面後的面數、重建指令。
- **授權：CC BY 4.0**（製作人提供的 Meshy 頁面標示）。CC BY 要求：
  - 標註作者；
  - 附授權名稱與連結 https://creativecommons.org/licenses/by/4.0/；
  - 說明做過的修改（減面、貼圖縮小並轉 JPEG、置中縮放）。
  
  專案目前沒有任何製作人員名單或授權頁，所以要新增一處玩家看得到的標註。**我的決定**：放在設定頁底部的一行小字「素材授權」，點開後列出這台車。同一份文字也寫進 `assets/models/README.md` 和 `README.md`。
  
  標註的作者名稱（製作人的 Meshy 帳號名，或製作人指定的署名）由製作人提供，合併前補上。

驗收（C5）：在撞擊時刻 tau = 0 截圖，車身上緣在畫面上要和每個目標牌堆的底緣重疊，至少重疊幾個像素。單人版面必須過；`split=pve` 只看玩家這一側。

### 5.4 特效放在哪一層

| 效果 | 放哪裡 | 備註 |
|---|---|---|
| 車、車燈光束、地面光暈、尾燈光帶、煙、胎痕、火花、衝擊波 | 3D（地板座標） | 煙和胎痕要被車擋住或擋住車，所以放 3D 比較對 |
| 「撞飛！／躲過」文字、閃光 | 2D `#sceneFxCv` | 沿用現有程式 |
| 牌飛走 | 現有 DOM WAAPI（`sceneLaunchCard`） | 製作人沒有抱怨，不改 |
| 震動 | 現有 `sceneShake`（320ms），加強幅度但不拉長 | 「< 0.1 秒」是我先前說的大概值，以 320ms 為上限 |
| 撞擊縮放 | 套在 CSS `#camera`（或 `#scaler`），≤ 150ms | three 相機每幀讀 CSS 狀態，所以車會跟著一起縮放，不會脫離地板 |

**疊放順序（我的決定）**：3D canvas 在牌桌之上、HUD（分數、`#rival`、場景列、能力卡列）之下。車蓋過牌堆和飛走的牌是可以接受的，因為車本來就在牌堆前方，離鏡頭比較近。

環境光：要有霓虹色調（青、洋紅）的環境反射，車殼才看得出是金屬。試看頁面用 `RoomEnvironment` 加色調後產生 PMREM。如果 vendor 版的 three 沒有包含 `RoomEnvironment`，可以改用小張程式產生的 equirect 漸層。

### 5.5 降級

- `prefers-reduced-motion`：維持現狀，不演車，牌直接消失（`go()` 的 fallback）。
- WebGL 建立失敗或模型沒載入：退回現有 2D `drawCar()` 版本，功能不能壞。
- 主題：只在 neon 場景出現；`dystopia`／`white` 主題下照樣演，車色不跟主題變。**這點是我的決定**，原因是場景名稱本身就叫「霓虹」。

### 5.6 效能

- 桌面 1280×800 實機 GPU：演車期間要維持 60fps，不能讓 `hexPhys`、背景 `bg3d` 掉幀。
- renderer 的 pixelRatio 上限 1.5（行動裝置 1.0），和 `hexPhys` 一致。
- 車不演出時不 render，也不保留每幀的工作。
- 手機只做「能跑、不壞版」的冒煙測試，不做正式驗收。

### 5.7 時間與確定性

- 所有動畫仍以 `tau`（相對撞擊的秒數）計時，音訊暫停時凍結，與現有 `sceneFx.js` 相同。
- 視覺亂數不影響規則，但為了截圖測試穩定，3D 特效用自帶的 PRNG（同 `hexPhysics.js`），不用 `Math.random`。

## 6. 測試

- `npm test` 全綠；`node tests/browser/match-golden.mjs` 逐位元不變。
- 新增瀏覽器測試（例如 `tests/browser/scene-car.mjs`）：
  1. §5.1 的對齊誤差 ≤ 4px（單人、`split=pve`）。
  2. 預告期間有車（3D canvas 非空）。撞擊後目標軌的頂牌被移除，非目標軌不受影響。
  3. reduced-motion 時不建立 3D renderer。
  4. 截圖輸出到 `BA_OUT_DIR`，供人工看。動畫時間點用 tau 控制，不靠等待。
- 這類測試在預設無頭軟體繪圖下很慢，需要時加 `BA_GPU=1`（見 `CLAUDE.md`）。
- 影響範圍內的既有測試：`smoke`、`nova`、`theme-white`、`pet-vfx`（`BA_GPU=1`）。

## 7. 留給建造者決定的

- three 相機重現 CSS 透視的具體數學（只要過 §5.1 的驗收）。
- 煙、火花、光束的參數和粒子數。
- 模型減面與量化的工具鏈細節（Blender 背景執行或 meshoptimizer 都可以）。
- 甩尾的車身側傾量、懸吊感。目標是看起來有重量，不是比照試看頁面的參數。

## 8. 完成後要同步的文件

- `docs/construction/w18a-scene-fx-guidance.md` §6 實作紀錄（PR #127）。
- PR #128 描述（目前仍寫著 CSS 車燈版）。
- `docs/handoff-w18a-scene-fx.md` 更新狀態。
