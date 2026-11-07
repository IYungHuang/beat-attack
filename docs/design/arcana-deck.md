# 大牌牌組（草稿）

狀態：探索中，製作人認可方向（2026-11-05），尚未進遊戲。名字、編號、畫面全是草稿，規則不動：大牌只是能力卡的外觀，能力名稱與效果照舊。

對應程式：`index.html` 的 `ABIL`，共 23 張。鬼牌（0 號）已有圖，之後再決定要不要重畫。

## 畫風

先做霓虹教廷（霓虹主題）。每個主題可以有自己的一副牌，名字和效果相同，只換畫：躁動＝反叛海報（見「地球牌組」）、靜謐＝素描與石膏像（提議）。

## 生圖規則

- 用橫圖（1376×768）：能出 2:3 的工具風格較差，製作人決定用橫式工具。程式從正中間裁成 2:3，所以重要內容要留在中間三分之一，左右只放暗色背景。
- 臉在上方三分之一，主體不要太寬：演出時牌會擋住畫面中段。
- 圖上不放文字，名字和編號由程式疊。
- 檔名 `arcana-<檔名>`，放 `~/Downloads`。

## 演出

一般牌從四張牌後面翻出，停約 0.7 秒，再縮小淡出飛到左上角第二排（常駐牌下方），小牌停 2 秒後消失；窄畫面第二排會壓到牌，改排在常駐牌右邊。全程不擋牌。

攻擊牌（迷霧、獄卒、倒懸者、雜音、假面、稅吏、奪心者，規則都是下一小節開頭生效）：大牌只停約 0.35 秒（快歌一小節可能只有 1.4 秒，要讓對手來得及看到），不回自己左上角，而是縮小飛向對手，經過雙方的牌後面；對手半邊邊緣閃紅。小牌紅框落在對手第二排，生效前半透明，生效時亮起，停到效果結束（目前 1 小節）。對手是精簡面板（對戰 NOVA）時飛進面板消失；單人試作畫面沒有 NOVA 半邊，改飛向右上角的名字。傳說牌（奪心者、終曲）同樣在牌後面，多一道 0.3 秒的閃光與金框（試過翻到牌前面，製作人改回不擋牌）。常駐牌（見偽者、舞者、調律師）整局固定在左上角；開局依序從牌後面翻一次，按下時再翻一次，翻完飛回左上角亮一下（製作人 2026-11-06 選定）。以上演出由製作人 2026-11-05 選定。全部不擋牌，按鍵照常有效，不動規則。

## 全部 23 張

| 編號 | 大牌名 | 能力卡 | 效果 | 檔名 | 狀態 |
|---|---|---|---|---|---|
| I | 過載者 | 超頻 | 1 小節得分 ×1.5 | `overclock` | 已完成 |
| II | 迷霧 | 霧化 | 對手牌面模糊 | `fog` | 已完成 |
| III | 獄卒 | 鎖軌 | 鎖住對手一條軌 | `lock` | 已完成 |
| IV | 先知 | 預知視界 | 看見下一張牌 | `foresight` | 已完成 |
| V | 引雷者 | 強制電弧 | 強制軌道連線 | `forcelink` | 已完成 |
| VI | 停鐘人 | 時停 | 凍結 1 小節 | `timestop` | 已完成 |
| VII | 聖杯 | 干擾吸收 | 吸收干擾換能量 | `absorb` | 已完成 |
| VIII | 鏡身 | 反射鏡 | 干擾反彈 | `mirror` | 已完成 |
| IX | 見偽者 | 故障視覺 | 常駐：看穿陷阱 | `glitchsight` | 已完成 |
| X | 舞者 | 心流 | 常駐：連擊加成 | `flow` | 已完成 |
| XI | 調律師 | 和聲計算機 | 常駐：算出共鳴 | `harmony` | 已完成 |
| XII | 假面 | 偽訊號 | 混入偽裝陷阱 | `fake` | 已完成 |
| XIII | 奪心者 | 竊取律動 | 偷能量、連擊歸零（傳說） | `steal` | 已完成 |
| XIV | 洗禮者 | 淨化 | 清除身上控制 | `cleanse` | 已完成 |
| XV | 替身 | 誘餌 | 替你擋下一次干擾 | `decoy` | 已完成 |
| XVI | 倒懸者 | 反轉 | 軌道左右顛倒 | `reverse` | 已完成 |
| XVII | 稅吏 | 竊分 | 抽走對手得分 | `skim` | 已完成 |
| XVIII | 守燼人 | 餘燼 | 下一張費用減半 | `ember` | 已完成 |
| XIX | 蓄電聖徒 | 充能 | PERFECT 額外能量 | `charge` | 已完成 |
| XX | 守夜人 | 預警 | 一段時間免疫控制 | `ward` | 已完成 |
| XXI | 雜音 | 雜訊 | 對手圖騰顯示錯誤 | `noise` | 已完成 |
| XXII | 賭徒 | 賭注 | PERFECT 大賺、GOOD 虧 | `gamble` | 已完成 |
| XXIII | 終曲 | 終曲 | 共鳴大幅加成（傳說） | `finale` | 已完成 |

## 提示詞（每段可整段複製）

### IV 先知（預知視界）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A blind prophet with a cloth bound over both eyes and a single glowing third eye on the forehead, ghostly translucent blank cards falling slowly in front of the figure, one hand raised toward them.
```

### V 引雷者（強制電弧）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A robed figure with both hands raised close above the head, a thick arc of lightning jumping between the hands and striking down into four thin stone pillars standing close around the figure, hair and robes lifted by static.
```

### VI 停鐘人（時停）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A tall robed figure holding a huge ornate cathedral clock with no numerals against the chest, the hands stopped, every raindrop frozen in mid-air around the figure as hanging points of light.
```

### VII 聖杯（干擾吸收）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A veiled priest lifting a large glowing chalice overhead, jagged bolts of hostile light bending from all sides and pouring into the cup, calm posture.
```

### VIII 鏡身（反射鏡）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A nun holding a tall ornate oval mirror in front of her face so that only the mirror is seen, a beam of light striking the mirror and bouncing straight back out.
```

### IX 見偽者（故障視覺）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A monk whose face is split by digital glitch fracture, one human eye and one eye made of broken pixels, looking through a floating lens that reveals a hidden skull behind a blank card.
```

### X 舞者（心流）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A dancer suspended weightless in mid-air with eyes closed, one leg lifted, long ribbons of flowing light streaming from the chest and circling the whole body in a spiral.
```

### XI 調律師（和聲計算機）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A scholar priest holding a brass tuning fork in one hand, a mechanical astrolabe of interlocking brass rings orbiting the head, the rings marked only with dots and abstract glyphs.
```

### XII 假面（偽訊號）

製作人 2026-11-05 要求：非人形、也不是怪獸。主體改成沒有身體的物件。

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass altarpiece. One single floating object as the only subject, with everything important inside the middle third of the image width and the object in the upper third of the image, gothic arched neon window directly behind it with a different cathedral window design, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No people, no human figure, no body, no hands, no robe, no creature, no monster, no eyes behind the mask. No text, no letters, no numbers, no border, no watermark.
Subject: An empty ornate white porcelain mask with a faint serene smile, hanging alone in mid-air, held only by thin black cables and radio antennas from above. The eye holes are completely empty and show the neon window straight through them. The mask is splitting into several slightly offset glitching copies of itself, like a false broadcast signal, with horizontal scan-line tears and small shards of porcelain drifting below it. Far below, only bare wet stone floor reflecting the neon.
```

### XIII 奪心者（竊取律動）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A hooded thief with a long thin hand drawing a glowing ribbon shaped like a heartbeat line out of a distant fading silhouette, the ribbon winding into the thief's closed fist. Extra gold in the halo.
```

### XIV 洗禮者（淨化）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A figure kneeling with head bowed as luminous water pours over from a font above, black static and data noise washing away off the shoulders into the floor.
```

### XV 替身（誘餌）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A faceless life-size puppet in priestly robes hanging from thin strings, several burning arrows stuck in its chest, a real figure's shadow hiding safely behind it.
```

### XVI 倒懸者（反轉）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A robed figure hanging upside down by one ankle from a neon cross-beam, the other leg bent, arms crossed, serene face, the cathedral window behind also inverted.
```

### XVII 稅吏（竊分）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A thin tax collector in tall hat and vestments holding a large balance scale, streams of glowing coins flowing from far away into one pan, a long ledger scroll unrolling to the floor with no writing.
```

### XVIII 守燼人（餘燼）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A hunched old woman in tattered vestments cupping the last small glowing ember in both hands close to her face, grey ash drifting down all around instead of rain.
```

### XIX 蓄電聖徒（充能）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A saint with both arms chained to huge copper coils, a halo made of glass battery cells filling up with liquid light, sparks climbing along the chains.
```

### XX 守夜人（預警）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A watchman in a long cloak standing on a bell tower holding up a bright lantern, a great bronze bell behind, a dome of faint light surrounding the figure and deflecting the rain.
```

### XXI 雜音（雜訊）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A bishop in full vestments whose head is replaced by an ornate antique television showing only static, small random geometric symbols swarming outward from the screen like insects.
```

### XXII 賭徒（賭注）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A masked gambler flipping a glowing coin high above an open hand, one half of the robe rich and gilded, the other half rotted to rags, dice and blank cards scattered at the feet.
```

### XXIII 終曲（終曲）

```text
Tarot major arcana card illustration, cyberpunk cathedral style. Solemn symmetrical icon composition like a stained glass saint. One tall narrow central figure, with everything important inside the middle third of the image width and the face in the upper third, gothic arched neon window directly behind the figure, only dark empty architecture on the far left and right. Light comes from neon tubes instead of candles: magenta and cyan neon outlining the shapes, deep indigo and near-black background, rain haze, thin gold neon halo rings. Painterly, high detail, dramatic rim lighting, sacred and ominous mood. No text, no letters, no numbers, no border, no watermark.
Subject: A conductor with arms raised high and head thrown back, a choir of faceless robed figures with tube-light halos rising in tiers behind, the great rose window bursting open with light. Extra gold in the halo.
```

## 地球牌組（躁動）

狀態：23 張已進遊戲（2026-11-06），待製作人試玩。名字、效果與霓虹版相同，只換畫，規則不動。

**方向：** 1920 年代構成主義的地下反叛海報，貼上街頭後又被駭客劫持。紅、黑、舊紙負責反叛，撕破與手作破壞負責街頭感，CRT 青只用在駭客入侵。提示詞禁用鐮刀、錘子、紅星，避免變成真實政治符號。

**生圖規則：**
- 規格同上：橫圖 1376×768，重要內容放中間三分之一，圖上不放文字。
- 不要共用同一張參考圖，也不要鎖定同一個種子：假面、稅吏的撕紙和青色條幾乎相同，全套這樣會像同一張底圖換主角。每張提示詞的 Layout 已寫明不同版面。
- 每張用不同的破壞方式，只有假面、稅吏用紅色 X。
- 檔名 `earth-<檔名>`，放 `~/Downloads`。

**進遊戲：** 從正中間裁成 512×768 的 webp，放進 `assets/art/arcana-earth/<檔名>.webp`，再把檔名與翻牌上移量加進 `src/arcana.js` 的 `EARTH`（上移太多會切到臉）。沒有地球版的牌會用上面的共用大牌。對局翻牌時由程式壓暗（`.arc-reveal.earth`），小牌與卡片頁維持原色。

| 編號 | 大牌名 | 檔名 | 狀態 |
|---|---|---|---|
| I | 過載者 | `overclock` | 已完成 |
| II | 迷霧 | `fog` | 已完成 |
| III | 獄卒 | `lock` | 已完成 |
| IV | 先知 | `foresight` | 已完成 |
| V | 引雷者 | `forcelink` | 已完成 |
| VI | 停鐘人 | `timestop` | 已完成 |
| VII | 聖杯 | `absorb` | 已完成 |
| VIII | 鏡身 | `mirror` | 已完成 |
| IX | 見偽者 | `glitchsight` | 已完成 |
| X | 舞者 | `flow` | 已完成 |
| XI | 調律師 | `harmony` | 已完成 |
| XII | 假面 | `fake` | 已完成 |
| XIII | 奪心者 | `steal` | 已完成 |
| XIV | 洗禮者 | `cleanse` | 已完成 |
| XV | 替身 | `decoy` | 已完成 |
| XVI | 倒懸者 | `reverse` | 已完成 |
| XVII | 稅吏 | `skim` | 已完成 |
| XVIII | 守燼人 | `ember` | 已完成 |
| XIX | 蓄電聖徒 | `charge` | 已完成 |
| XX | 守夜人 | `ward` | 已完成 |
| XXI | 雜音 | `noise` | 已完成 |
| XXII | 賭徒 | `gamble` | 已完成 |
| XXIII | 終曲 | `finale` | 已完成 |

### 地球版提示詞（每段可整段複製）

#### I 過載者（超頻）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A wiry street mechanic stripped to the waist, jump-starting their own chest with thick battery cables, jaw clenched, a smoking fuse box on their back.
Damage: Scorch marks and a burnt hole eaten through the paper around the fuse box.
Layout: One red bar rising steeply from lower left to upper right behind the figure. Thin teal scan lines only at the top edge.
```

#### II 迷霧（霧化）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A figure in a cracked gas mask standing waist-deep in thick factory smog, the lower body already dissolving into it, one hand reaching forward.
Damage: Wet ink smeared by hand across the lower half, as if someone rubbed the poster out.
Layout: A wide black wedge from the upper right, with a pale paper clearing around the mask. Teal glitch slices drift sideways through the smog at mid height.
```

#### III 獄卒（鎖軌）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A heavy riot guard seen from a low angle, holding up an oversized padlock on a thick chain, a ring of keys hanging from the belt.
Damage: A rough black paint bar slashed across the eyes, the rest of the face still visible.
Layout: Two parallel red bars falling from upper left to lower right like prison bars on a slant. Teal barcode fragments stacked in a single block at the lower right.
```

#### IV 先知（預知視界）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A blind old woman with a torn paper blindfold, a salvaged security camera lens strapped to her forehead as a third eye, blank cards falling slowly in front of her, one hand raised toward them.
Damage: A clean circular hole cut out of the poster around the camera lens.
Layout: A large red circle segment behind the head, cut by one black diagonal. A thin teal ring and a few broken pixel blocks around the lens only.
```

#### V 引雷者（強制電弧）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: An electrician on top of a leaning utility pole, both hands raised close above the head pulling a thick stolen power line, a jagged arc striking down into four thin poles close around the figure.
Damage: A red zigzag stenciled by hand over the arc, with paint drips running down.
Layout: A steep black triangle from the lower left and bare paper at the upper right. Teal glitch tears follow the path of the arc.
```

#### VI 停鐘人（時停）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A factory timekeeper in a worn uniform holding a huge punch clock with no numerals against the chest, the hands stopped, soot particles frozen in mid-air around the figure.
Damage: A long iron nail driven through the clock face into the wall, with cracks spreading through the paper.
Layout: A broad red band crossing horizontally at a slight tilt behind the clock. Teal slices frozen in place with hard offset edges at the lower third.
```

#### VII 聖杯（干擾吸收）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A scavenger in patched clothes lifting a large dented tin cooking pot overhead like a holy chalice, jagged bolts bending in from all sides and pouring into it, calm posture.
Damage: Strips of old grey tape patching the torn paper around the figure.
Layout: Red and black wedges pointing inward from both upper corners toward the pot. Teal fragments are being pulled into the pot in a narrow column.
```

#### VIII 鏡身（反射鏡）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A woman in a welder's jacket holding a large broken car mirror in front of her face so that only the mirror is seen, a hard beam striking it and bouncing straight back out.
Damage: Radial cracks spreading through the whole poster from the point where the beam hits.
Layout: A mirrored composition, one red diagonal and one black diagonal meeting at the mirror. Two thin teal lines trace the incoming and outgoing beam.
```

#### IX 見偽者（故障視覺）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A young hacker in cracked goggles, the face split by a glitch fracture with one human eye and one eye made of broken pixels, looking through a floating lens that reveals a hidden skull behind a blank card.
Damage: The poster has been cut open along the fracture, showing raw circuit-like traces underneath.
Layout: Teal is stronger here than on any other card: large displaced slices across one half of the head. A small red wedge low on the left.
```

#### X 舞者（心流）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A street dancer suspended weightless in mid-air with eyes closed, one leg lifted, long strips torn from old posters spiraling around the whole body.
Damage: The torn strips are real pieces ripped out of this poster, leaving matching gaps in the background.
Layout: A curving red ribbon breaks the usual straight diagonals and spirals around the body. Teal only along the edges of a few paper strips.
```

#### XI 調律師（和聲計算機）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: An old radio repairman holding a brass tuning fork in one hand, a ring of salvaged radio dials and gears orbiting the head, marked only with dots and abstract glyphs.
Damage: Red grease pencil circles and arrows scrawled over the machine, with no writing.
Layout: A black bar across the top and a red bar across the bottom, tilted in opposite directions. Tiny teal waveform lines thread between the dials.
```

#### XIII 奪心者（竊取律動）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3, with a small accent of sodium gold #f2b824. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A hooded thief with a long thin hand drawing a ribbon shaped like a heartbeat line out of a distant fading silhouette, the ribbon winding into the thief's closed fist.
Damage: A heart-sized hole ripped out of the distant silhouette, showing bare wall behind it.
Layout: One huge red diagonal from the fist down to the silhouette. The ribbon is gold, and teal glitch tears the silhouette apart.
```

#### XIV 洗禮者（淨化）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A figure kneeling with head bowed under a burst water main, the water pouring over them, black static and data noise washing off the shoulders into the street.
Damage: Water damage: the ink runs in long vertical streaks and the paper is soaked and peeling.
Layout: A tall pale paper column at the center with black falling away on both sides. Teal noise is washed down and collects as a puddle of pixel blocks at the bottom.
```

#### XV 替身（誘餌）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A faceless tailor's dummy in a worker's coat hanging from thin wires, several bullet holes in its chest, the shadow of a real person hiding safely behind it.
Damage: A red target sprayed over the dummy's chest, with real bullet holes punched through the paper.
Layout: A black shadow shape thrown long toward the lower right. Thin red bars at the upper left. A few teal slices displace only the dummy, never the shadow.
```

#### XVI 倒懸者（反轉）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A person hanging upside down by one ankle from a rusty crane hook, the other leg bent, arms crossed, serene face.
Damage: Red paint drips run upward against gravity, as if the whole poster was pasted upside down.
Layout: The background bars and tears all read as inverted, with a heavy black mass at the top and bare paper at the bottom. Teal scan lines run vertically instead of horizontally.
```

#### XVIII 守燼人（餘燼）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A hunched old woman in a tattered coat cupping the last small ember in both hands close to her face, grey ash drifting down around her, a cold oil drum behind her.
Damage: The poster edges are burnt and curling inward, and the ember is the only spot of red near the face.
Layout: Mostly black and ash grey, with very little red. Only two or three small teal broken pixels, like sparks going out.
```

#### XIX 蓄電聖徒（充能）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A coal miner with both arms chained to stacks of old car batteries, a halo made of scavenged battery cells behind the head, sparks climbing along the chains.
Damage: Rust stains and sprayed handprints all over the wall around the figure.
Layout: A red half-disc rising behind the figure from the shoulders, with heavy black at the bottom. Teal fills the battery cells like level meters.
```

#### XX 守夜人（預警）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A night watch in a long patched coat standing on a tower of scrap metal, holding up a bright work lamp, a dented bell hanging behind, a faint hard-edged dome shape surrounding the figure.
Damage: A muddy boot print stamped over the lower part of the poster, with the dome still intact above it.
Layout: A flat black night background with a pale cone of lamp light cut at an angle. Teal traces the edge of the dome in broken dashes.
```

#### XXI 雜音（雜訊）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A figure in a stiff official suit whose head is replaced by an old television showing only static, small random geometric symbols swarming outward from the screen like insects.
Damage: Long shredded vertical strips of paper hanging loose, with the static continuing across them.
Layout: Black slanted bars broken into pieces. Teal blocks and symbols swarm outward from the screen across the upper half, with red only as a thin slash low down.
```

#### XXII 賭徒（賭注）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A masked gambler flipping a coin high above an open hand, one half of the coat fine and new and the other half rotted to rags, dice and blank cards scattered at the feet.
Damage: The poster is ripped away vertically down one side, exposing an older red poster underneath.
Layout: Split down the middle: bare paper on the fine side and black on the ragged side. Teal slices only around the spinning coin.
```

#### XXIII 終曲（終曲）

```text
Tarot major arcana card illustration as an underground revolutionary propaganda poster in 1920s constructivist style, later hijacked by hackers. Hard angular shapes, heavy slanted bars, photomontage collage feeling, grim and defiant mood. One tall narrow central figure shown as a high-contrast black and white photo cutout, with everything important inside the middle third of the image width and the face in the upper third, keep the face readable, only plain worn black on the far left and right. Dominant asphalt black #111210 with blood-red orange #ff4a24 and dirty aged paper #e6dcc3, with a small accent of sodium gold #f2b824. Street-worn wheat-pasted paper with grime, ink bleed and rough stencil marks. Hacker intrusion layer in teal #33d1c0 only. No gradients, no glow, no neon, no sunburst, no cute or cheerful look, no real-world political symbols, no hammer, no sickle, no star. No text, no letters, no numbers, no speech bubbles, no border, no watermark.
Subject: A conductor with arms raised high and head thrown back, a faceless crowd with raised fists rising in tiers behind, every layer of old posters bursting apart around them.
Damage: The whole poster torn open from the center outward, layer after layer peeling back.
Layout: Red and black wedges explode outward from behind the head in every direction, with thin gold accents along the torn edges. Teal surges across the crowd in wide broken bands.
```

## 地球海報牆（W31）

首頁海報不用能力牌圖，另外生成。共同開頭：

> Flat full-bleed artwork of a 1920s Soviet constructivist propaganda poster, later hijacked by hackers. The artwork fills the entire image edge to edge. Aged cream paper grain and creases, halftone black-and-white photo collage, harsh red and black diagonal shapes, spray paint. CRT cyan appears only as hacker damage: scanlines, data glitch bars, barcode fragments. Vertical composition, main subject centered, lower quarter simple and uncluttered. NO background behind the poster: no wall, no room, no surface, no frame, no border, no margin, no drop shadow, no tape, no pins, no mockup, no perspective, shot perfectly flat and straight-on. Clean straight image edges, no torn edges. No text, no letters, no logo, no hammer, no sickle, no red star, no real persons.

| 檔名 | 海報 | 主題 |
|---|---|---|
| `wall-replay` | 翻舊單 | A gaunt hacker pulling one file from a wall of pinned photographs, ledgers and red string |
| `wall-daily` | 今日單 | A hand slamming one crumpled job ticket onto a table, other hands reaching for it |
| `wall-duel` | 單挑 | Two figures face to face across a narrow card table, both palms about to slam down |
| `wall-link` | 串線 | Figures on a night rooftop splicing a thick knot of stolen cables together |
| `wall-deck` | 牌組 | A scarred hand fanning a worn taped-up deck of blank cards |
| `wall-market` | 黑市 | A faceless vendor under a torn tarp in a back alley, opening a crate of contraband |
| `wall-train` | 練手 | A lone teenager at a crate in a dim basement, tapping out a rhythm on a stack of cards |
| `wall-story` | 接單（故事模式，先藏） | A shadowy broker sliding a sealed envelope across a table to a waiting hand |
