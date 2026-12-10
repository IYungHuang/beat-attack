# 角色立繪與表情差分生成提示詞指南（Portrait Prompts）

本文件整理自《Beat Attack!》雙版本 6 位主要角色（共 36 張立繪）實戰生成與踩坑經驗，供未來新增角色（例如月球篇角色、DLC 或手繪故事小本）時直接復用。

---

## 一、雙版本資產目錄與規格

| 版本 | 目錄 | 畫風定位 | 圖片規格 |
| :--- | :--- | :--- | :--- |
| **遊戲正式版** | `assets/art/portraits/` | **35mm 寫實電影劇照風**（Live-action film still） | `480×640` `.webp`（`quality=86`） |
| **手繪故事小本版** | `assets/art/portraits-illustrated/` | **2D 細墨線＋圖像小說手繪風**（CRPG / Graphic-novel ink & gouache） | `480×640` `.webp`（`quality=86`） |

- 檔名規範：`<id>.webp`（基礎）、`<id>-warm.webp`（微笑／回暖）、`<id>-close.webp`（感情線動容／臉紅）、`<id>-tense.webp`（線人冷卻／警戒）。
- 所有生成一律使用 CLI：`gemini-api image --aspect-ratio 3:4 --out <path> "<prompt>"`。

---

## 二、核心避坑守則（實戰血淚總結）

1. **畫「手繪版」時，嚴禁傳入真人照片當 `-i` 參考圖**：
   - 把寫實照傳進 `-i`，模型會直接描圖並只套上一層油畫濾鏡，保留照片骨架與相機散景。
   - **正確做法**：只傳入既有純墨線手繪錨點（女性角色傳 `suhe.webp` + `shenlan.webp`；男性角色傳 `laozhou.webp` + `suhe.webp`），再用純文字描述造型與場景，從零畫出同畫師手繪立繪。
2. **拍「寫實電影劇照版」時，若舊手繪筆觸過重就改用純文生圖**：
   - 像沈嵐等構圖筆觸極強的舊手繪若直接拿去圖生圖，容易殘留厚塗筆痕；此時直接拿掉舊畫參考圖，改用 `Kodak Vision3 500T 35mm film, 50mm f/1.8 lens` 等電影攝影詞彙純文生圖，寫實統一性最好。
3. **表情差分一定要用「同風格基礎立繪」單圖鎖臉**：
   - 先把基礎立繪轉好並視覺驗過，再單獨以 `-i <id>.webp` 下 `Keep the exact same ... Change ONLY her/his facial expression`。
   - **動容／臉紅（`close`）**：模型預設容易畫得太含蓄，必須明確加上 `clearly moved and softly blushing`, `warm rosy flush on her cheeks`, `(noticeably warmer and more emotional than neutral, not subtle)`。
4. **必須用 6×3 總覽拼接圖做跨陣營驗圖**：
   - 單看單張常會覺得五官鎖得不錯而忽略風格分裂（例如地球真人 vs 戴森環厚塗、或陳烈偏 3D CG 油亮皮膚）；生成完務必拼成 `6 列 × 3 欄` 總覽圖一次對比 6 人。

---

## 三、寫實電影劇照版（`assets/art/portraits/`）實測範本

### 1. 圖生圖寫實化（適合造型配件複雜、需保留構圖者，例如蘇禾、陳烈）
以 `assets/art/portraits/linwei.webp` 作為真人攝影風格錨點（第二張 `-i`）：

```bash
gemini-api image \
  -i assets/art/portraits-illustrated/suhe.webp \
  -i assets/art/portraits/linwei.webp \
  --aspect-ratio 3:4 --out suhe-real.jpg \
  "Live-action 35mm film still photograph recreating the exact character, pose, outfit, and scene from the first reference image, shot in the exact photorealistic live-action photographic style of the second reference image. <角色與場景英文描述>. Real human skin texture, pores, natural hair strands, real fabric stitching, shallow depth of field. Strictly photorealistic live-action photography, NO illustration, NO digital painting, NO brush strokes, NO CG, NO text, NO watermark."
```

### 2. 純文生圖寫實電影劇照（避免殘留筆觸，例如沈嵐）

```bash
gemini-api image --aspect-ratio 3:4 --out shenlan-real.jpg \
  "Authentic 35mm candid live-action film still photograph of <角色年齡性別與氣質>, medium close-up portrait. <髮型、神情、服裝、手中道具、背景光影與窗景描述>. Shot on Kodak Vision3 500T 35mm film with 50mm f/1.8 lens, natural human skin pores, real fabric weave and stitches, natural film grain, shallow depth of field. Strictly real live-action photograph, NO painting, NO illustration, NO CG, NO text."
```

### 3. 寫實版鎖臉表情差分（以同風格 `<id>.webp` 單圖鎖臉）

- **`warm`（溫柔／開懷微笑）**：
  ```text
  Keep the exact same <character, outfit, props, and background> from the reference photograph. Change ONLY his/her facial expression to <a warm, relieved, gentle smile with softened eyes / a hearty, joyful warm laugh with crinkled eyes and broad friendly grin>. Maintain 100% live-action 35mm film still realism, real skin texture, no illustration, no text.
  ```
- **`close`（動容／明顯臉紅）**：
  ```text
  Keep the exact same <character, outfit, props, and background> from the reference photograph. Change ONLY her facial expression to a clearly moved and softly blushing expression: warm rosy flush across her cheeks, eyes gently shining with emotion and slightly softened gaze, tender affectionate smile (noticeably warmer and more emotional than neutral, not subtle). Maintain 100% live-action 35mm film still realism, real skin texture, no illustration, no text.
  ```
- **`tense`（線人冷卻／警戒）**：
  ```text
  Keep the exact same <character, outfit, props, and background> from the reference photograph. Change ONLY his facial expression to a tense, worried, guarded scowl with furrowed brows and tight lips. Maintain 100% live-action 35mm film still realism, real skin pores and stubble, no illustration, no text.
  ```

---

## 四、2D 細墨線手繪版（`assets/art/portraits-illustrated/`）實測範本

### 1. 純手繪基礎立繪（女性用 `suhe.webp` + `shenlan.webp`；男性用 `laozhou.webp` + `suhe.webp`）

> **注意**：絕對不可把寫實照片放進 `-i`。

```bash
gemini-api image \
  -i assets/art/portraits-illustrated/suhe.webp \
  -i assets/art/portraits-illustrated/shenlan.webp \
  --aspect-ratio 3:4 --out <id>-ink.jpg \
  "Draw a brand new character portrait in the EXACT 2D hand-drawn graphic-novel / CRPG ink-and-gouache illustration style of the two reference images: crisp dark ink linework outlining hair strands, facial contours, wrinkles, and cloth folds, semi-stylized hand-drawn East Asian facial proportions (NOT photographic or 3D CG), smooth gouache-like shading with dramatic rim lighting, hand-drawn detailed background with clear ink lines. Subject: <角色名字、年齡、髮型、服裝、道具與手繪背景描述>. Strictly 2D hand-drawn graphic novel illustration, NO photorealism, NO 3D CG glossy skin, NO real camera bokeh, NO photo filter, NO text."
```

### 2. 手繪版鎖臉表情差分（以新版純手繪 `<id>.webp` 單圖鎖臉）

- **`warm`**：
  ```text
  Keep the exact same 2D hand-drawn graphic novel illustration, crisp dark ink linework, <hair, outfit, props, and hand-drawn background> from the reference image. Change ONLY his/her facial expression: <a warm, gentle, reassuring smile / a playful, confident slight grin with raised eyebrow / a hearty joyful warm laugh with crinkled eyes>. Maintain the exact 2D ink-and-gouache illustration style, NO photorealism, NO 3D CG glossy skin, NO text.
  ```
- **`close`**：
  ```text
  Keep the exact same 2D hand-drawn graphic novel illustration, crisp dark ink linework, <hair, outfit, props, and hand-drawn background> from the reference image. Change ONLY her facial expression and gaze: she looks up toward the viewer clearly moved and softly blushing, with warm rosy blush on her cheeks, soft shining eyes, and a tender affectionate smile. Maintain the exact 2D ink-and-gouache illustration style, NO photorealism, NO 3D CG glossy skin, NO text.
  ```
- **`tense`**：
  ```text
  Keep the exact same 2D hand-drawn graphic novel illustration, crisp dark ink linework, <hair, outfit, props, and hand-drawn background> from the reference image. Change ONLY his facial expression: a tense, worried, guarded scowl with deeply furrowed brows and tight lips. Maintain the exact 2D ink-and-gouache illustration style, NO photorealism, NO 3D CG glossy skin, NO text.
  ```

---

## 五、轉檔與 6×3 驗圖腳本範本（Python Pillow）

```python
from PIL import Image

# 1) 單張轉存遊戲規格 480x640 webp
im = Image.open("raw.jpg").convert("RGB").resize((480, 640), Image.Resampling.LANCZOS)
im.save("assets/art/portraits/<id>.webp", "WEBP", quality=86)

# 2) 拼接 6 人 x 3 表情 18 格驗圖總覽
rows = [
    ["xiaoman", "xiaoman-warm", "xiaoman-close"],
    ["linwei", "linwei-warm", "linwei-close"],
    ["laozhou", "laozhou-warm", "laozhou-tense"],
    ["suhe", "suhe-warm", "suhe-close"],
    ["shenlan", "shenlan-warm", "shenlan-close"],
    ["barfriend", "barfriend-warm", "barfriend-tense"],
]
cw, ch, pad = 240, 320, 8
sheet = Image.new("RGB", (3 * cw + 4 * pad, 6 * ch + 7 * pad), (18, 20, 26))
for r, cols in enumerate(rows):
    for c, name in enumerate(cols):
        tile = Image.open(f"assets/art/portraits-illustrated/{name}.webp").convert("RGB").resize((cw, ch), Image.Resampling.LANCZOS)
        sheet.paste(tile, (pad + c * (cw + pad), pad + r * (ch + pad)))
sheet.save("all-6-illustrated-sheet.png")
```

---

## 六、阿哲（azhe）補檔紀錄（2026-12-10）

- 兩套各三張：`azhe.webp`、`azhe-warm.webp`（迎新、放鬆的笑）、`azhe-tense.webp`（警戒，留給執法搜查劇情）。
- 手繪版：`-i portraits-illustrated/laozhou.webp -i portraits-illustrated/suhe.webp` 純文描述生成；第一張顯老（約 40 歲），以 suhe 當年輕臉型參考、鎖構圖只改年齡修正。
- 寫實版：圖生圖，`-i` 手繪版 `azhe` ＋ `portraits/linwei.webp`（攝影風格錨點）。
- 表情差分：各以同風格 `azhe` 單圖鎖臉。
- 轉檔：本機 ffmpeg 沒有 libwebp，改用 `cwebp -q 86 -resize 480 640`。
- 已知：背景與老周同一間地下室（同據點，製作人接受）。
