# 地球選曲「舊桌面」素材提示詞（W35）

選歌畫面（翻舊單）：上方是掛繩上的舊案，下方是一張舊桌子的桌緣，按鈕換成桌上的東西。
所有物件同一個視角、同一個光源，才拼得起來。

## 共同風格（每張都附在提示詞最後）

```
Style: gritty dystopian graphic realism, 1980s worn analog objects, muted desaturated palette (tobacco brown, oxidized steel, faded olive, dried-blood red accents), heavy film grain, subtle halftone, no neon, no glow, no bloom. Camera: three-quarter top-down view (about 55 degrees from horizontal), slight perspective, as if seen by someone standing at the desk. Lighting: single warm desk lamp from the upper left, soft shadow falling to the lower right. Photographic detail, scratches, dust, fingerprints, wear on edges.
```

## A. 桌面（背景，不用去背）

1. **桌緣** — 2400×700，橫幅
```
A wide horizontal strip of an old wooden office desk surface seen from the front edge, dark stained wood worn pale at the edge where hands rest, coffee cup rings, cigarette burn marks, knife scratches, a faded coffee spill, scattered dust. The top 30% of the image fades smoothly into pure black (#0b0a08) so it can blend into a dark wall. Empty desk — no objects on it. Wide 24:7 format.
```

## B. 桌上物件（一律去背：透明 PNG，不要背景、不要地面、不要投影）

每張提示詞開頭加：`Isolated single object on a fully transparent background, PNG with alpha. No background, no floor, no table, no cast shadow, no text, no watermark.`

2. **橡皮章**（接這單）— 1024×1024
```
An old wooden-handled rubber office stamp standing upright, the handle dark and polished by years of use, the rubber base caked with dried red ink, a small paper label on the handle with an unreadable smudged mark.
```

3. **舊收音機／卡帶機**（聆聽）— 1024×1024
```
A battered 1980s portable cassette radio, scuffed grey-olive plastic body, dented chrome speaker grille, a cassette door with a scratched window, a few chunky push buttons, a broken telescopic antenna bent sideways, tape residue and a peeling sticker on the side. Leave the round volume knob area as an empty recess (the knob is a separate image).
```

4. **音量旋鈕**（試聽開關，單獨一張，會用程式轉動）— 512×512，正上方俯視
```
A single round ridged volume knob for an old radio, seen straight from above (top view, not three-quarter), dull black plastic with a worn white pointer line, light dust in the ridges. Perfectly centered, circular.
```

5. **檔案收納盒**（收起來）— 1024×1024
```
An empty cardboard archive box with the lid leaning against it, corners crushed and soft, a faded handwritten label strip on the front that is illegible, water stains, a torn handle hole.
```

## C. 選用：讓掛繩上的東西更舊（程式畫的版本已可用）

6. **舊檔案頁** — 900×1300，去背（紙以外透明）
```
A single aged typewriter-era case file sheet, yellowed and foxed, soft creases from being folded in quarters, coffee ring, slightly torn top edge, blank form with faint printed lines and an empty header box. No readable text.
```

7. **木頭曬衣夾** — 512×1024，去背，正面直立
```
A single old wooden spring clothespin seen from the front, standing vertically, grey weathered wood, rusty coiled spring, dark water stains.
```

## 套用方式

- 檔名：`assets/art/earth-desk/desk.webp`、`stamp.webp`、`radio.webp`、`knob.webp`、`box.webp`（選用 `sheet.webp`、`pin.webp`）。
- 去背圖若帶白邊或灰底，用 `tools/poster-cut.py` 處理。
- 先試 1、2 兩張，對了再生其他。
