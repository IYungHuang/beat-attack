# 信物 3D 生成提示詞（地球版，W 未排；2026-11-09）

依 `belief-network.md` 第 11 節：每個信念在地球是一件信物，**同一件東西隨層級改變**（Lv1 → Lv2 → Lv3）。
這份只做地球；另外兩個陣營的信物等世界觀與美術定了再寫。

## 共同規格（每一件都一樣）

- **單一物件**，置中、完整入鏡、無底座、無手、無背景場景（中性灰或透明背景）。
- **風格**：寫實、PBR 材質；地球＝被遺棄的人類、廢墟與地下組織——舊、髒、磨損、手工修補（膠帶、鐵絲、焊點），不要科幻光澤、不要奇幻發光（除了手電筒本身的燈光）。
- **不要可讀的文字**（刻字、名牌字由程式或之後再加）；標籤、名牌留空白或模糊刮痕。
- **三層用同一件東西**：Lv2、Lv3 在 Lv1 的樣子上加改造／損傷，比例、角度、大小一致，方便並排。
- **檔案**：GLB（含貼圖），約 1～3 萬面以內，貼圖 2K；真實尺寸（公分），正面朝 +Z。
- **詳情頁會拖曳旋轉**：背面、底部也要有完整細節。

## 1. 流明：手搖手電筒（共通信念：還會有明天 → 有人在等我回去 → 我不屬於任何人）

**Lv1 微光**
```
A single old hand-crank dynamo flashlight, realistic PBR, worn olive-drab plastic body with scratches and grime, a folding crank handle, the front lens cracked across, the bulb glowing very faintly warm, dented reflector, a frayed fabric wrist strap. Isolated object, neutral grey background, no text.
```

**Lv2 流明環**
```
The same old hand-crank dynamo flashlight, realistic PBR, the cracked front lens now carefully mended with clear tape and a ring of black electrical tape, a small blank metal name tag tied to the handle with a piece of red string, brighter warm light from the bulb, grime and scratches. Isolated object, neutral grey background, no readable text.
```

**Lv3 曙光**
```
The same hand-crank dynamo flashlight, rebuilt by hand: realistic PBR, mismatched replacement parts, a new clear lens held by a soldered wire ring, a scavenged larger reflector, hand-scratched engraving along the body (illegible), the faded name tag still tied on, a strong bright warm beam glowing from the front. Isolated object, neutral grey background, no readable text.
```

## 2. 宵：月相懷錶（地球獨有：等，總會等到 → 它也會累 → 拿回本來屬於我們的）

**Lv1 新月**
```
A single old brass pocket watch with a moon-phase dial, realistic PBR, tarnished brass case, scratched glass, the hands stopped, the moon-phase window showing a dark new moon, a short broken chain. Isolated object, neutral grey background, no text.
```

**Lv2 弦月**
```
The same old brass moon-phase pocket watch, realistic PBR, the back case pried open and rewired: thin copper wires soldered inside, a small red alligator clip on a short wire hanging out, the moon-phase window now showing a half moon, the hands moving again, tarnish and scratches. Isolated object, neutral grey background, no text.
```

**Lv3 蝕月**
```
The same brass moon-phase pocket watch, realistic PBR, the case bulging open and crammed with small stolen batteries and cells wrapped together with tape and wire, two alligator clips, the moon-phase window fully dark like a total eclipse with a thin glowing red rim, heavy wear. Isolated object, neutral grey background, no text.
```

## 3. 裂爪：節拍器（共通信念：憤怒 → 先下手 → 不照你的節拍走）

**Lv1 幼爪**
```
A single old mechanical pyramid metronome, realistic PBR, dark wooden case cracked on one side as if it had been smashed, chipped varnish, a metal pendulum arm with a sliding weight, a dented brass key. Isolated object, neutral grey background, no text.
```

**Lv2 裂爪**
```
The same old cracked wooden pyramid metronome, realistic PBR, the metal pendulum arm bent by hand into a sharp hook like a claw, the crack bound with wire, scratches and dents. Isolated object, neutral grey background, no text.
```

**Lv3 斷界**
```
The same wooden pyramid metronome, realistic PBR, the pendulum arm snapped off at the base, the broken claw-shaped arm lying against the case, the case wrapped in tape and wire, the internal clockwork partly exposed and still running. Isolated object, neutral grey background, no text.
```

## 4. 灼痕：打火機（共通信念：每一筆我都記得 → 讓他們付出代價 → 燒掉退路）

**Lv1 餘燼**
```
A single old steel flip-top petrol lighter, realistic PBR, worn brushed metal, the surface scratched all over with rows of small hand-carved tally marks, a faint ember glow at the wick, soot stains. Isolated object, neutral grey background, no text.
```

**Lv2 灼痕**
```
The same old steel flip-top lighter covered in carved tally marks, realistic PBR, a small blank photograph with burnt curled edges wrapped around the lighter and tied with wire, a small flame at the wick, heavier soot. Isolated object, neutral grey background, no readable text or faces.
```

**Lv3 焚天**
```
The same steel flip-top lighter with tally marks and the burnt photograph, realistic PBR, a ring of several house keys blackened by fire hanging from a wire loop on the lighter, a tall steady flame, scorched and blistered metal. Isolated object, neutral grey background, no text.
```

## 檔名與放置

`assets/art/tokens/earth/<信物>-lv<1~3>.glb`；信物代號：流明＝`lume`、宵＝`noct`、裂爪＝`rend`、灼痕＝`scorch`（例：`assets/art/tokens/earth/lume-lv1.glb`）。
放進來後要在 `src/beliefs.js` 的 `TOKENS` 登記（例：`TOKENS.earth = { lume: [1, 2, 3] }`），沒登記的不會去載，詳情頁照舊顯示圖騰。

## 生成後

- 給我檔案路徑即可；我量尺寸、對齊三層、接到詳情頁 3D 舞台、拍立得與畫面小標示，並做噴漆剪影。
- 若某件生成不出想要的樣子，先生 Lv1 看質感，再決定 Lv2、Lv3 要不要改提示詞。
