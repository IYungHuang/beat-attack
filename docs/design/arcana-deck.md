# 大牌牌組（草稿）

狀態：探索中，製作人認可方向（2026-11-05），尚未進遊戲。名字、編號、畫面全是草稿，規則不動：大牌只是能力卡的外觀，能力名稱與效果照舊。

對應程式：`index.html` 的 `ABIL`，共 23 張。鬼牌（0 號）已有圖，之後再決定要不要重畫。

## 畫風

先做霓虹教廷（霓虹主題）。每個主題可以有自己的一副牌，名字和效果相同，只換畫：躁動＝監控檔案、靜謐＝素描與石膏像（後兩者是提議）。

## 生圖規則

- 用橫圖（1376×768）：能出 2:3 的工具風格較差，製作人決定用橫式工具。程式從正中間裁成 2:3，所以重要內容要留在中間三分之一，左右只放暗色背景。
- 臉在上方三分之一，主體不要太寬：演出時牌會擋住畫面中段。
- 圖上不放文字，名字和編號由程式疊。
- 檔名 `arcana-<檔名>`，放 `~/Downloads`。

## 演出

一般牌從四張牌後面翻出，停約 0.7 秒，再縮小淡出飛到左上角第二排（常駐牌下方），小牌停 2 秒後消失；窄畫面第二排會壓到牌，改排在常駐牌右邊。全程不擋牌。

攻擊牌（迷霧、獄卒、倒懸者、雜音、假面、稅吏、奪心者，規則都是下一小節開頭生效）：大牌只停約 0.35 秒（快歌一小節可能只有 1.4 秒，要讓對手來得及看到），不回自己左上角，而是縮小飛向對手，經過雙方的牌後面；對手半邊邊緣閃紅。小牌紅框落在對手第二排，生效前半透明，生效時亮起，停到效果結束（目前 1 小節）。對手是精簡面板（對戰 NOVA）時飛進面板消失；單人試作畫面沒有 NOVA 半邊，改飛向右上角的名字。傳說牌（奪心者、終曲）同樣在牌後面，多一道 0.3 秒的閃光與金框（試過翻到牌前面，製作人改回不擋牌）。常駐牌（見偽者、舞者、調律師）整局固定在左上角，效果生效時亮一下；不用翻牌演出。製作人 2026-11-05 選定。全部不擋牌，按鍵照常有效，不動規則。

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
