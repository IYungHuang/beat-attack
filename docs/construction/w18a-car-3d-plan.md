# W18a 3D 跑車 施工計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 把 `?scene=neon` 的跑車從 canvas 2D 輪廓換成製作人選定的 Meshy 3D 車，車貼著 CSS 地板跑、放大到真的撞上浮空牌堆。

**Architecture:**
- `src/sceneFloor.js`（新）：純數學。用 CSS 版面狀態重現 `#viewport` 的 perspective → `#scaler` → `#camera` 鏈，提供「地板座標 → 畫面像素」投影，以及給 three 用的矩陣。
- `src/sceneFx.js`：繼續負責時間軸、cue、撞擊判定，但路徑改成以地板座標計算。繪製分兩條：
  - 有 `src/sceneCar3d.js`（新，three 繪製車與特效）時用 3D；
  - 沒有時退回原本的 2D `drawCar()`。
- 車模型由 Blender 腳本加 node 腳本建置成 base64 內嵌 JS（`assets/models/car-predator.js`），用 `<script>` 載入。

**Tech Stack:** vendor 版 three r186（`vendor/three.min.js`，沒有 `RoomEnvironment`、沒有 GLTFLoader）、Blender 5.2 背景執行、node:test、Playwright（`tests/browser/helpers.mjs`）。

**Spec:** `docs/design/w18a-car-3d-design.md`（裁決 C1～C5）。

## Global Constraints

- 不動 `src/engine/*`、`src/scene.js`、`src/replay.js`、`src/config.js`。`node tests/browser/match-golden.mjs` 必須逐位元不變。
- 只在 `?scene=neon` 時建立 3D renderer。沒開場景時頁面行為與現在相同，不多建 WebGL context。
- 不加任何執行期函式庫，不用 GLTFLoader。模型一律用 `<script>` 內嵌，`file://` 也要能載入，因為測試走 `file://`。
- 模型預算：三角面 15,000～25,000，貼圖 1024²（JPEG），`assets/models/car-predator.js` ≤ 1,000,000 bytes。
- renderer pixelRatio 上限：桌面 1.5、行動裝置 1.0。
- 3D 特效的亂數用自帶 PRNG（xorshift，同 `src/hexPhysics.js` 的 `rnd`），不用 `Math.random`。
- 時間一律用 `tau`（相對撞擊的秒數，音訊暫停時凍結），沿用 `sceneFx.draw()` 的算法。
- 對齊誤差 ≤ 4 CSS px（地板上的已知點：CSS 實際位置 vs `sceneFloor` 投影）。
- C5：在 tau = 0 時，車身投影的上緣要高過（y 值小於）每個玩家側目標牌堆的底緣，至少 4px。
- 撞擊震動 ≤ 320ms；撞擊縮放 ≤ 150ms，套在 CSS `#camera` 上。
- 3D canvas 疊放在牌桌之上，`#pills`、`#rival`、`#sceneBar`、HUD 之下。
- 授權標註文字（CC BY 4.0），完整照抄：
  `跑車模型「Midnight Predator」— 作者：<署名待製作人提供>，以 Meshy AI 生成；授權 CC BY 4.0（https://creativecommons.org/licenses/by/4.0/）；本遊戲已減面、縮小貼圖並重新置中。`
- 註解與文件用繁體中文，風格比照 `src/sceneFx.js`。

## Review Focus

1. **預告中途改變版面**（軌數 3↔4、SWAP／REVERSE、視窗縮放）：車路徑要跟著新的軌位重算，不能撞向舊位置；撞擊仍以引擎的 `swept` 結果為準。→ Task 4 加測試 `scene-car: 預告中 resize 後仍對齊`。
2. **暫停或分頁切到背景再回來**：tau 不前進，車停住；回來時 dt 已夾到 ≤ 0.1，車不能瞬移或爆出大量粒子。→ Task 3 單元測試 `粒子數有上限`，Task 4 測試 `暫停時車不動`。
3. **演出中重開一局或回主選單**：`sceneFx.reset()` 要清空 3D 場景、停止 render，下一局沒有殘留的車或煙。→ Task 4 測試 `reset 後 3D 場景為空且停止 render`。
4. **WebGL 不可用或模型沒載入**：要退回 2D 版，不能拋錯；被撞的牌照樣飛走。→ Task 4 測試 `無 WebGL 時退回 2D`（用 `?scene=neon` 加上在 `launchGame` 的 `beforeGoto` 裡讓 `HTMLCanvasElement.prototype.getContext('webgl2')` 回傳 null）。
5. **減少動態**：不建立 3D renderer、不演車，牌直接消失（現行行為）。→ Task 4 測試 `reduced-motion 不建 3D`。

---

### Task 1: 車模型資產管線

**Files:**
- Create: `tools/car-model.py`（Blender 背景執行：匯入 OBJ、減面、正規化，輸出 JSON 與 JPEG）
- Create: `tools/build-car-model.mjs`（JSON + JPEG → `assets/models/car-predator.js`）
- Create: `assets/models/car-predator.js`（產物，提交）
- Modify: `assets/models/README.md`（新增一節：來源、授權標註全文、原始／減面後面數、重建指令）
- Test: `tests/car-model.test.mjs`

**Interfaces:**
- Produces（執行期全域）：`BA.carModels.PREDATOR = { verts, tris, size: [L, H, W], pos, nrm, uv, idx, tex }`
  - 座標系：**Y 向上、車頭朝 +X、車寬沿 Z**，車長正規化為 `L = 1`，底部 `y = 0`，XZ 置中。
  - `pos`：int16 LE 的 base64，實際值 = `q / 32767 * 0.5 * (L, H, W 中的最大值)`（等比量化，偏移固定為 0）。
  - `nrm`：int8×3 的 base64，值 = `q / 127`。
  - `uv`：uint16×2 的 base64，值 = `q / 65535`，v 已翻成 three 慣例。
  - `idx`：uint16 的 base64（頂點數必須 < 65536，否則建置失敗）。
  - `tex`：`'data:image/jpeg;base64,…'`。
- Produces（node 也可用）：`assets/models/car-predator.js` 開頭用 `(globalThis.BA = globalThis.BA || {})`，Node 可以直接 `require`。

- [ ] **Step 1：寫失敗的測試** `tests/car-model.test.mjs`

```js
test('car-predator：預算與座標系', () => {
  require('../assets/models/car-predator.js');
  const M = globalThis.BA.carModels.PREDATOR;
  const bytes = fs.statSync(path.join(root, 'assets/models/car-predator.js')).size;
  assert.ok(bytes <= 1_000_000, `檔案 ${bytes} bytes`);
  assert.ok(M.tris >= 15000 && M.tris <= 25000, `三角面 ${M.tris}`);
  assert.ok(M.verts < 65536);
  assert.ok(Math.abs(M.size[0] - 1) < 0.01, '車長正規化為 1');
  assert.ok(M.size[1] > 0.15 && M.size[1] < 0.35, `車高比 ${M.size[1]}`);
  assert.ok(M.size[2] > M.size[1] && M.size[2] < 0.6, `車寬比 ${M.size[2]}`);
  const pos = decodeInt16(M.pos);           // 測試內自寫的解碼小函式
  const ys = pos.filter((_, i) => i % 3 === 1);
  assert.ok(Math.abs(Math.min(...ys)) < 0.01, '底部貼 y=0');
  assert.match(M.tex, /^data:image\/jpeg;base64,/);
  assert.equal(Buffer.from(M.idx, 'base64').length / 2, M.tris * 3);
});
```

- [ ] **Step 2：執行測試，確認失敗**

Run: `node --experimental-websocket --test tests/car-model.test.mjs`
Expected: FAIL（找不到 `assets/models/car-predator.js`）

- [ ] **Step 3：實作 `tools/car-model.py`**

用法：`blender -b --factory-startup -P tools/car-model.py -- <src.obj> <outdir>`

步驟：
1. 匯入 OBJ，套用變換。
2. Decimate（比例 = 22000 / 原面數）。
3. 原檔車頭朝 −X、高為 Blender Z：繞 Z 轉 180° 讓車頭朝 +X，輸出時把 Blender Z 當 Y、Blender −Y 當 Z。
4. 置中、底部貼 0、等比縮放到長 1。
5. 三角化，依 loop 拆頂點（UV 不連續處要分開），合併重複頂點。
6. 輸出：
   - `car.json`：`{ pos: [...], nrm: [...], uv: [...], idx: [...] }`
   - 貼圖縮為 1024 後存 `car.jpg`（品質 85）
   - 預覽 `preview.png`：四個角度，Eevee。

參考已驗證過的試看腳本：`scratchpad/carspike/scripts/meshy.py`（減面 0.16、Eevee 預覽）。

- [ ] **Step 4：實作 `tools/build-car-model.mjs`**

用法：`node tools/build-car-model.mjs <outdir>/car.json <outdir>/car.jpg`

照 `tools/build-pet-models.mjs` 的量化風格，輸出上面 Interfaces 定義的格式。超過 1,000,000 bytes 或頂點數 ≥ 65536 時報錯並以 exit 1 結束。檔頭註解寫明「由 tools/build-car-model.mjs 產生，勿手改」。

- [ ] **Step 5：建置資產**

```bash
blender -b --factory-startup -P tools/car-model.py -- "$HOME/Downloads/Meshy_AI_Midnight_Predator_20261029_texture_obj/Meshy_AI_Midnight_Predator_20261029_texture.obj" /tmp/ba-car
node tools/build-car-model.mjs /tmp/ba-car/car.json /tmp/ba-car/car.jpg
```

打開 `/tmp/ba-car/preview.png` 確認車頭朝 +X、沒有破面或貼圖錯位。

- [ ] **Step 6：執行測試，確認通過**

Run: `node --experimental-websocket --test tests/car-model.test.mjs`
Expected: PASS

- [ ] **Step 7：更新 `assets/models/README.md`**

新增「跑車（W18a）」一節：來源路徑、授權標註全文（Global Constraints）、原始 253,598 面 → 減面後面數、重建指令（Step 5）。

- [ ] **Step 8：Commit**

```bash
git add tools/car-model.py tools/build-car-model.mjs assets/models/car-predator.js assets/models/README.md tests/car-model.test.mjs
git commit -m "feat(w18a): Meshy 跑車模型管線與內嵌資產"
```

---

### Task 2: 地板投影（CSS 透視重現）

**Files:**
- Create: `src/sceneFloor.js`
- Modify: `index.html`：新增 `<script src="src/sceneFloor.js">`（放在 `src/sceneFx.js` 之前）；新增函式 `sceneFloorState(side = 0)`，放在 `sceneStepNow` 附近
- Test: `tests/scene-floor.test.mjs`、`tests/browser/scene-floor.mjs`

**Interfaces:**
- Produces：
  - `sceneFloorState(side) → FloorState`（index.html 全域；side 1 讀 `#half2`／`scaler2`／`camera2`）
  - `FloorState = { vw, vh, persp, ox, oy, sx, sy, scale, zoom, tilt, yaw }`。全部是數字，單位 CSS px 或度：
    - `vw, vh`：viewport 大小；`persp`：1100
    - `ox, oy`：perspective-origin，相對 viewport 的 px
    - `sx, sy`：`#scaler` 原點在 viewport 的 px，由 `left/top` 的計算值得到
    - `scale`：`#scaler` 目前的 scale（含節拍脈動），從 `scaler.style.transform` 解析
    - `zoom, tilt, yaw`：取自 `cam`；side 1 的 yaw 比照 `camera2` 的算式，或解析 `camera2.style.transform`
  - `BA.sceneFloor.project(st, x, y, z) → { x, y, w }`：`#camera` 空間的點（px；地板是 `y = 210`）→ viewport 像素。`w` 是透視除數，> 0 表示在鏡頭前。
  - `BA.sceneFloor.matrices(st) → { view: number[16], proj: number[16] }`：column-major，給 three 用：
    - three 世界 = `#camera` 空間（px，y 向下），`camera.matrixWorldInverse = view`、`camera.projectionMatrix = proj`；
    - 投影結果的 NDC 換回 viewport px，必須和 `project()` 相同。
  - `BA.sceneFloor.FLOOR_Y = 210`

- [ ] **Step 1：寫失敗的單元測試** `tests/scene-floor.test.mjs`

```js
const st0 = { vw: 1280, vh: 800, persp: 1100, ox: 640, oy: 288, sx: 640, sy: 432, scale: 1, zoom: 0, tilt: 0, yaw: 0 };
test('原點投影到 #scaler 原點', () => { const p = F.project(st0, 0, 0, 0); assert.ok(near(p.x, 640) && near(p.y, 432)); });
test('z 往鏡頭靠近會放大（相對透視原點）', () => {
  const a = F.project(st0, 100, 0, 0), b = F.project(st0, 100, 0, 550);
  assert.ok(near(b.x - 640, (a.x - 640) * 2, 0.5));          // d/(d-z) = 1100/550 = 2
});
test('scale 以 #scaler 原點為中心', () => { const p = F.project({ ...st0, scale: 0.5 }, 200, 0, 0); assert.ok(near(p.x, 740)); });
test('tilt 讓地板遠處往上縮', () => {
  const st = { ...st0, tilt: 9 }, near1 = F.project(st, 0, 210, 200), far = F.project(st, 0, 210, -800);
  assert.ok(far.y < near1.y);
});
test('matrices 與 project 一致', () => {
  const st = { ...st0, tilt: 9, yaw: 3, zoom: -40, scale: 0.9 };
  for (const [x, y, z] of [[0, 210, 0], [-400, 210, -60], [400, 210, 300], [135, -26, 70]]) {
    const p = F.project(st, x, y, z), q = viaMatrices(F.matrices(st), st, x, y, z); // 測試內：proj*view*[x,y,z,1] → NDC → px
    assert.ok(near(p.x, q.x, 0.01) && near(p.y, q.y, 0.01));
  }
});
```

- [ ] **Step 2：執行測試，確認失敗**

Run: `node --experimental-websocket --test tests/scene-floor.test.mjs`
Expected: FAIL（`BA.sceneFloor` undefined）

- [ ] **Step 3：實作 `src/sceneFloor.js`**

UMD 寫法同 `src/sceneFx.js`（掛 `root.BA`），Node 用 `module.exports` 匯出。

變換順序比照 CSS（右邊先套用）：
- 點 → `rotateY(yaw)` → `rotateX(-tilt)` → `translateZ(zoom)` → `scale(scale)`（3D 等比）→ 平移到 `(sx, sy, 0)`
- 再做透視：`screen = o + (P.xy − o) * persp / (persp − P.z)`

CSS 的 y 向下、rotateX／rotateY 的正方向照 CSS 規格。`matrices`：view 包含上述剛體變換與縮放；proj 把「相對透視原點、z 朝觀者」的空間映到 NDC，near／far 取 z ∈ [−4000, persp − 1]。

- [ ] **Step 4：執行測試，確認通過**

Run: `node --experimental-websocket --test tests/scene-floor.test.mjs`
Expected: PASS

- [ ] **Step 5：實作 `sceneFloorState(side)`**（index.html）

`ox, oy` 用 `getComputedStyle(viewport).perspectiveOrigin` 解析成 px（side 1 用 `#half2`，並加上 `#half2` 相對 viewport 的偏移）。`sx, sy` 用 `scaler.getBoundingClientRect()` 的左上角減去 viewport 左上角（`#scaler` 寬高為 0，所以左上角就是原點）。

- [ ] **Step 6：寫瀏覽器對齊測試** `tests/browser/scene-floor.mjs`

```js
// 在 #camera 內插入 0×0 探針 div（transform: translate3d(x,210px,z)），讀 getBoundingClientRect 的左上角當 CSS 真值
// 點：每個作用中軌道的 (x*xf, 210, z)，另加 (-900,210,-300)、(900,210,250)
// 版面：DESKTOP 單人（startSong practice、rival）、DESKTOP ?split=pve（side 0）、tilt=9 與 tilt=0 各一次
assert.ok(maxErr <= 4, `對齊誤差 ${maxErr}px`);
```

- [ ] **Step 7：執行瀏覽器測試，確認通過**

Run: `node tests/browser/scene-floor.mjs`
Expected: 印出每個版面的最大誤差，全部 ≤ 4，exit 0

- [ ] **Step 8：Commit**

```bash
git add src/sceneFloor.js index.html tests/scene-floor.test.mjs tests/browser/scene-floor.mjs
git commit -m "feat(w18a): 地板投影，重現 CSS 透視給 3D 車對齊"
```

---

### Task 3: 3D 車與特效繪製器

**Files:**
- Create: `src/sceneCar3d.js`
- Test: `tests/scene-car3d.test.mjs`（只測 Node 可測的純函式）

**Interfaces:**
- Consumes：`BA.carModels.PREDATOR`（Task 1）、`BA.sceneFloor.matrices`（Task 2）
- Produces：
  - `BA.carLength(gaps, heightRatio) → number`：純函式。`gaps` 是各目標牌堆底緣到地板的距離（px，`210 − (trackY + 92)`），回傳車長 px，等於 `max(gaps) + 12` 除以 `heightRatio`，再夾在 [360, 900]。
    - 餘量 12 是初始值。車停在牌堆前方 90px，離鏡頭較近，投影高度會不同；如果 Task 4 的 C5 測試沒過，可以調高餘量（上限 60），同時修改本測試的期望值。
  - `BA.createSceneCar3d({ canvas, THREE, model, reduced }) → api | null`：建立失敗（沒有 WebGL、沒有 THREE、沒有模型、reduced）時回 `null`，不拋錯。
  - `api.resize(w, h, dpr)`
  - `api.render(st, car, fx)`：
    - `st` 是 FloorState；`car = { x, z, ang, slip, len, lights }`，`x/z` 是地板座標 px，`ang` 是地板上的航向（弧度，0 = +X），`len` 是車長 px，`lights` 0～1。
    - `fx = { tau, dt }`。
    - 每次呼叫畫一幀。`car` 為 `null` 時只畫殘留特效；全部消失後回傳 `false`（閒置），否則回 `true`。
  - `api.impact(x, z, dir, hit)`：撞擊點（地板座標）。`hit` 為 true 時：火花 26 顆、衝擊波、地面閃光；false 時只有小的衝擊波。
  - `api.carBox(st) → { top, bottom, left, right }`：目前車身投影的畫面外框，給 C5 測試用。
  - `api.clear()`：清空所有粒子與胎痕，隱藏車。
  - `api.stats = { particles, drawn }`
  - `api.dispose()`

- [ ] **Step 1：寫失敗的測試**

```js
test('carLength：讓車高蓋過最大的牌堆離地距離', () => {
  const r = 0.24;
  assert.equal(BA.carLength([118 - (-26)], r), (144 + 12) / r);   // FOUR 版面中間兩軌
  assert.equal(BA.carLength([10], r), 360);                         // 下限
  assert.equal(BA.carLength([400], r), 900);                        // 上限
});
test('沒有 WebGL 時 createSceneCar3d 回 null 不拋錯', () => {
  assert.equal(BA.createSceneCar3d({ canvas: { getContext: () => null }, THREE: {}, model: null, reduced: () => false }), null);
});
```

- [ ] **Step 2：執行測試，確認失敗**

Run: `node --experimental-websocket --test tests/scene-car3d.test.mjs`
Expected: FAIL

- [ ] **Step 3：實作 `src/sceneCar3d.js`**

- **renderer**：`alpha: true`，pixelRatio 依 Global Constraints，ACES tone mapping。每幀把 `BA.sceneFloor.matrices(st)` 寫進 `camera.matrixWorldInverse`／`projectionMatrix`（`matrixAutoUpdate = false`）。
- **車**：由 base64 解碼成 BufferGeometry，`MeshStandardMaterial`（map = tex，metalness 0.75，roughness 0.3）。
  - 擺放：`len` 換算等比縮放；位置 `(x, 210, z)`；車頭方向 = `ang`（three 世界 y 向下，注意旋轉方向）。
  - 車身往甩尾外側傾 `clamp(slip * 0.18, −0.1, 0.1)` 弧度。
- **環境反射**：用 PMREMGenerator 從一張程式產生的漸層 equirect 生成（上方暗藍、地平線一圈青與洋紅色帶）；vendor 沒有 RoomEnvironment。
- **特效**：
  - 車燈光束：兩個加算混色的錐形，ShaderMaterial 沿長度衰減，`lights` 控制透明度；地面光暈。
  - 尾燈光帶：兩條細帶，每條 40 點。
  - 煙：Sprite 池上限 90。
  - 胎痕：每輪一條地面細帶，1.6 秒淡出。
  - 火花：池上限 160。
  - 衝擊波：地面圓環。
  
  以上手法都照 `scratchpad/carspike/index.html`，參數依車長 px 等比例調整。
- **亂數**：自帶 xorshift。
- `dt` 一律先 `clamp(dt, 0, 0.1)`。

- [ ] **Step 4：執行測試，確認通過**

Run: `node --experimental-websocket --test tests/scene-car3d.test.mjs`
Expected: PASS

- [ ] **Step 5：Commit**

```bash
git add src/sceneCar3d.js tests/scene-car3d.test.mjs
git commit -m "feat(w18a): three 繪製 3D 跑車與甩尾、車燈、撞擊特效"
```

---

### Task 4: 接進遊戲（路徑改地板座標、3D／2D 切換、降級）

**Files:**
- Modify: `src/sceneFx.js`
  - `waypoints()`／`carAt()` 改成地板座標；
  - `o.lanes()` 新回傳格式；
  - 撞擊判定改用地板 x（玩家側）與投影後的畫面 x（NOVA 側）；
  - 有 `o.car3d` 時用 3D 繪製，否則用原 2D（2D 路徑改由 `o.project` 投影到畫面）。
- Modify: `index.html`：
  - 新增 `<canvas id="sceneCar3d">`（z-index 在牌桌之上、`#pills` 之下）與 `<script src="assets/models/car-predator.js">`、`<script src="src/sceneCar3d.js">`；
  - 只在 `sceneWanted()` 時呼叫 `BA.createSceneCar3d`；
  - `lanes` hook 回傳新格式；
  - `sceneShake` 加大幅度（≤ 320ms），並在 `#camera` 加 ≤ 150ms 的縮放脈衝；
  - `resize()` 通知 car3d。
- Test: `tests/browser/scene-car.mjs`

**Interfaces:**
- Consumes：Task 2 的 `sceneFloorState`、`BA.sceneFloor.project`；Task 3 的 `BA.createSceneCar3d`、`BA.carLength`、`api.*`
- Produces：
  - `o.lanes(side, ids) → [{ id, x, z, gap, sx, sy }]`
    - `x, z`：該軌在 `#camera` 空間的地板點（`x * xf`、軌道的 z）；
    - `gap = 210 − (trackY + 92)`；
    - `sx, sy`：牌堆底緣中心的畫面座標（給 2D 文字用）。
  - `sceneFx` 的 `o` 新增：`floor(side) → FloorState`、`car3d`（可為 null）。
  - 地板路徑：
    - 預告段在目標軌後方（z 比軌道小 250～700px）左右來回，並有兩次大幅轉向；
    - tau = −0.45 時位在第一條目標軌左側 `len * 0.8`；
    - tau = 0 時車中心正好在第一條目標軌的 `(x, z + 90)`，也就是牌堆正前方；
    - tau = 0.30 時到第二條目標軌；之後衝出畫面右側。
    
    時間點和 cue 照舊（`plan()`、`start()` 不改）。
  - 車長：`start()` 時用 `BA.carLength(玩家側目標軌 gap, model.size[1])` 算一次，存在 `S.len`。

- [ ] **Step 1：寫失敗的瀏覽器測試** `tests/browser/scene-car.mjs`

用 `launchGame(DESKTOP, { url: GAME_URL + '?scene=neon' })` 開局，用 `startSong(..., { kind: 'match', rival: true })` 觸發場景；取第一個 `sceneBars`，透過改寫 `sceneStepNow` 把時間設到指定 tau。需要的測試：

```js
// 1. 預告期間有車：tau=-1.0 時 __sceneCar3d.stats.drawn > 0，且 carBox 在畫面內
// 2. C5：tau=0 時，對每個玩家側目標軌：carBox.top <= pileBottomY - 4（pileBottomY 取 pileEl.getBoundingClientRect().bottom）
// 3. 撞擊後：引擎 swept 內的軌，頂牌元素被移除；非目標軌的頂牌不變
// 4. Review Focus 1：tau=-1.5 時把視窗改成 1100×760，tau=0 時 C5 仍成立
// 5. Review Focus 2：凍結時鐘（sceneStepNow 回傳固定值）跑 30 幀，carBox 不變，stats.particles ≤ 250
// 6. Review Focus 3：演出中呼叫 sceneReset()，下一幀 stats.drawn 不再增加、stats.particles === 0
// 7. Review Focus 4：beforeGoto 把 getContext('webgl'/'webgl2') 改成回傳 null；__sceneCar3d === null，2D 版照常演出，被撞的牌仍飛走，無 page error
// 8. Review Focus 5：contextOptions.reducedMotion='reduce'；__sceneCar3d === null，撞擊後牌直接消失
// 每個關鍵時刻截圖到 BA_OUT_DIR（scene-car-pre.png、scene-car-impact.png、scene-car-split.png）
```

另外跑一次 `?scene=neon&split=pve`：測試 2 只檢查玩家側；NOVA 側被撞的牌也要飛走。

- [ ] **Step 2：執行測試，確認失敗**

Run: `BA_GPU=1 node tests/browser/scene-car.mjs`
Expected: FAIL（`__sceneCar3d` undefined）

- [ ] **Step 3：改 `src/sceneFx.js`**

照 Interfaces 修改：
- 路徑改地板座標；`carAt` 回傳 `{ x, z, ang, slip, len, lights }`。
- 撞擊判定：玩家側為「車中心地板 x ≥ 軌 x − 4」；NOVA 側為「車的畫面 x ≥ 該牌 sx」。
- 煙、胎痕在 3D 模式交給 car3d；2D 模式保留原本程式，但座標先經 `o.project`。
- 「撞飛！／躲過」文字和閃光仍畫在 2D `#sceneFxCv`，位置用 `sx, sy`。

- [ ] **Step 4：改 `index.html` 接線**

照 Files 清單修改。`window.__sceneCar3d` 只在測試期間掛出（比照 `window.__hexPhys`）。

- [ ] **Step 5：執行測試，確認通過**

Run: `BA_GPU=1 node tests/browser/scene-car.mjs`
Expected: PASS，截圖寫入 `BA_OUT_DIR`

- [ ] **Step 6：回歸檢查**

```bash
npm test
node tests/browser/match-golden.mjs
node tests/browser/smoke.mjs
node tests/browser/nova.mjs
node tests/browser/theme-white.mjs
BA_GPU=1 node tests/browser/pet-vfx.mjs
```

Expected: 全部通過；match-golden 逐位元不變。

另外在 `scene-car.mjs` 的 `BA_GPU=1` 執行中，量測預告到撞擊後 1 秒這段的平均幀時間並印出（只記錄，不斷言）。數字寫進 handoff 的「已量測」欄位；沒用 `BA_GPU=1` 時標註「無頭軟體繪圖，不代表實機」。

- [ ] **Step 7：Commit**

```bash
git add src/sceneFx.js index.html tests/browser/scene-car.mjs
git commit -m "feat(w18a): 3D 跑車接進對局（地板路徑、放大撞牌堆、2D 降級）"
```

---

### Task 5: 素材授權標註與文件同步

**Files:**
- Modify: `index.html`：設定面板底部加一行「素材授權」按鈕，點開顯示一個小面板，內容是 Global Constraints 的標註全文（`<署名待製作人提供>` 先照抄）
- Modify: `README.md`：新增「素材授權」一節，放同一段文字
- Modify: `docs/handoff-w18a-scene-fx.md`：狀態改為「3D 車已接入」，列出新檔案、測試指令與未驗證事項（手機、實機 fps）
- Modify: `docs/design/scene-fx-proposal.md`：Q13 標註「實作採自己牌桌上緣置中」；§3 的預告長度改成「整個小節」
- Test: 在 `tests/browser/scene-car.mjs` 加一項

**Interfaces:**
- Consumes：無
- Produces：設定面板的 `#creditsBtn`、`#creditsPanel`

- [ ] **Step 1：寫失敗的測試**（加在 `tests/browser/scene-car.mjs`）

```js
// 打開設定 → 點 #creditsBtn → #creditsPanel 可見，且 textContent 含 'Midnight Predator' 與 'CC BY 4.0' 與 'https://creativecommons.org/licenses/by/4.0/'
```

- [ ] **Step 2：執行，確認失敗**

Run: `node tests/browser/scene-car.mjs`
Expected: FAIL（找不到 `#creditsBtn`）

- [ ] **Step 3：實作 UI 與文件**

面板樣式比照設定面板既有的小面板，三個主題都要能讀。

- [ ] **Step 4：執行，確認通過**

Run: `node tests/browser/scene-car.mjs`
Expected: PASS

- [ ] **Step 5：Commit**

```bash
git add index.html README.md docs/handoff-w18a-scene-fx.md
git commit -m "docs(w18a): 跑車模型 CC BY 4.0 標註、handoff 更新"
```

---

## 不在本計畫內（要製作人另外決定或做）

- 署名文字：製作人提供後，替換 `<署名待製作人提供>`（三處：設定面板、README、`assets/models/README.md`）。
- PR #128 描述更新、PR #127 指引 §6：推送與 PR 操作要等製作人說才做。
- 預告拉長後的平衡 sim 重跑（handoff §5，不屬於畫面工作）。
