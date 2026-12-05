# 開場動畫分鏡與配樂對拍規格（2 分鐘・16 鏡）

> 狀態：**v1 分鏡與試作已產出並保留素材；待依下方 v2 修訂指引調整**。
> 依循：[world-factions.md](world-factions.md)、[story-timeline.md](story-timeline.md)、[arcana-deck.md](arcana-deck.md)。
> 產線模型：`gemini-nano-banana-2.1`（2K 16:9 首幀圖）→ `gemini-omni-1.2-flash`（1080p 24fps 圖生影片）→ `lyria-3.5`（配樂）→ `ffmpeg`（E 小調對拍剪輯＋字幕）。

> [!WARNING]
> **v2 修訂指引（2026-12-06 小說編輯審稿後定調；以下保留 v1 16 鏡原文以對應已存檔之 Stage 3 素材）：**
> 1. **防劇透（最重要）**：v1 的 Shot 10–15 提早劇透了 M5–M6（空殼公司、運土反推、月球預測模型碎片），與「地球桌面查案」玩法衝突；v2 改版時收束點應退回 **M1（遠期糧價異常暴衝 → 地下室螢幕亮起第一筆詭異買單）**，把 M5–M6 與第四層碎片完整留給玩家親手解出。
> 2. **物理／光學修正**：Shot 03 運土改為電磁質量投射器／軌道天梯（棄用噴煙化學火箭）；Shot 04/08 改為「光譜選擇性集光薄膜／連續格柵」造成的暗橙日光與天際巨大微光幾何弧帶（棄用雲層筆直銳利黑影）。
> 3. **音質與奇點對齊**：v2 禁止對完整混音套用 `ffmpeg asetrate+atempo` 升調（避免相位與瞬態失真）；Shot 16 奇點收尾**已定案（2026-12-06）**：對齊 `w30-faction-base-design.md`，動畫在 M1 異常買單後收束成**全黑畫面＋無聲跳動光點**，等玩家親手點擊才爆開放射光絲、淡入 `cosmos-heartbeat.mp3` 並拉出太陽系全景。

---

## 1. 成品規格與配樂對拍（無縫接進遊戲遠景）

- **成品規格**：1920×1080、24fps、16:9、總長 **01:59（119 秒）**。
- **交付雙版本**：
  1. **無字幕母帶版**（`opening-clean.mp4`）：純畫面＋配樂，方便未來遊戲內接 `BA.t(...)` 做四語字幕（W33）。
  2. **繁中字幕版**（`opening-zhTW.mp4`）：壓上極簡電影字幕，不加語音旁白。
- **配樂與調性銜接**：
  - **開場配樂**：取 Stage 1 生成的 `04-opening-bgm-sample.mp3`（120 BPM、D 小調）的 **`00:56 – 02:55`（119 秒，零內部接剪）**，以 `ffmpeg` 不變速升 2 個半音轉為 **E 小調**（`asetrate=44100*1.122462,aresample=48000,atempo=0.890899`），於 `0:00` 做 1.5 秒淡入。
  - **每 8 小節精準 16 秒**：`0:00` / `0:16` / `0:32` / `0:48` / `1:04` / `1:20` / `1:36` / `1:52` 完全對應原曲段落轉折。
  - **無縫交接 `assets/bgm/cosmos-heartbeat.mp3`**：
    - `1:52`（原曲 `02:48`）落下全曲最終巨型重擊，接 7 秒純低頻殘響自然衰減。
    - `1:54` 開始淡入 `cosmos-heartbeat.mp3`（60 BPM、**E 小調**，`0:00–0:07` 為純低音弦樂持續長音），影片於 `1:59` 收束進奇點白光並切進遊戲遠景，剛好對齊 `cosmos-heartbeat.mp3` 的 **`0:07.5` 第一聲深沉大鼓重擊**。

---

## 2. 視覺鐵律與寫作規則

1. **敘事紅線（[story-timeline.md](story-timeline.md) §1）**：
   - **絕不確認或否認**：訊號是什麼、神諭真假、外星接觸。
   - **貴族不下場**：月球鏡頭只拍冷白穹頂、空曠迴廊、算力光柱或背影侍從。
   - **不鎖定主角臉孔**：全片採宏觀鏡頭、器物特寫、背影剪影與匿名雙手，不出現固定露臉主角。
   - **開放結局**：球面合攏與否不說死；底色深暗，保留第三幕「裂縫中的光」。
2. **天文與物理幾何鐵律（修正 Stage 2 測試發現的穿幫）**：
   - **太空鏡頭**：中央必須是**熾亮的太陽**，周圍環繞一條**未完工的巨型金屬格柵寬帶（戴森環）**，正朝地球方向投出長條陰影帶——**嚴禁畫成黑洞或土星環狀的黑球日蝕**。
   - **地球室外天空**：日光整體變暗、色溫偏異常暗橙，黃昏天幕／雲層上橫過一道**筆直切過太陽與天空的巨大幾何陰影帶**。
   - **地球地下室室內**：高窗只透進一道昏暗偏橙斜光，**窗格內不硬塞天體或日蝕奇觀**。
3. **三方美術參考錨點（`-i`）**：
   - **月球（靜謐）**：`opening-stage1/01-moon-dome.png`（白石膏與磨砂銀玻璃幾何、冰藍水晶微光）。
   - **戴森環（霓虹教廷）**：`assets/art/neon-city/neon-street.webp`、`assets/art/arcana/flow.webp`、`assets/art/heart.webp`（1982 永夜濃霧街谷、粉紫＋電光青霓虹、細金光環、黃銅機械聖心）。
   - **地球（躁動）**：`assets/art/earth-desk/desk-top.webp`、`assets/art/earth-wall/wall-story.webp`、`assets/art/arcana-earth/fog.webp`、`assets/art/heart-earth.webp`（斑駁暗木、朱紅／黑／米黃構成主義撕邊海報、螢光青綠條碼與 CRT 雜訊）。
4. **運鏡與鏡頭語言原則（杜絕單調推鏡）**：
   - **相鄰鏡頭不重複同一種運鏡／景別**：低空貼地掠飛 → 90° 俯視變焦 → 極低仰角 → 宇宙後拉揭示 → 弧形環繞 → 中央直推 → 搖臂升起 → 高空橫移 → 絕對定鏡 → 前景遮擋側移 → 前後景移焦 → 荷蘭斜角手持衝擊 → 低機位越肩橫移 → 微距貼面滑移 → 高速急推 → 死寂定鏡。
   - **動靜對比**：第三幕「裂縫中的光」（Shot 09）與收尾奇點（Shot 16）刻意使用**零運鏡的絕對定鏡**，與前後段的搖臂、側移、斜角衝擊拉出呼吸感與情緒反差。

---

## 3. 總覽分鏡表（00:00 – 01:59，16 鏡）

| 鏡號 | 影片時間 | 長度 | 原曲段落＆音樂動態 | 劇情對應 | 運鏡＆鏡頭語言＋畫面摘要 | 繁中字幕（精簡電影感） |
| --- | --- | --- | --- | --- | --- | --- |
| **01** | `0:00–0:08` | 8s | `00:56–01:04` 鼓抽離，抒情弦樂進場 | **P1｜異常訊號** | **低空貼地掠飛（Low-altitude Skim）**：極貼近月面環形山脊高速微晃掠過，展現冰冷視差 | 兩個世紀前，月球背面傳來一道無法歸類的訊號。 |
| **02** | `0:08–0:16` | 8s | `01:04–01:12` 弦樂主題展開 | **P1–P2｜保密** | **90° 垂直俯拍＋移焦（Overhead Rack Focus）**：定鏡俯拍控制台，焦點從脈動示波器移向重重蓋章的機密檔後熄燈 | 聽見它的人沒有決策權。知道它存在的人，選擇了保密。 |
| **03** | `0:16–0:24` | 8s | `01:12–01:20` 弦樂攀升＋鐘琴回歸 | **P3｜環計劃** | **極低仰角仰搖＋引擎微震（Extreme Low-Angle Tilt-up）**：貼近發射場地面仰拍成排運土火箭點火衝向暗橙天際 | 能源與算力的飢渴找不到盡頭。於是他們啟動了「環」——用地球最便宜的土。 |
| **04** | `0:24–0:32` | 8s | `01:20–01:28` 張力堆疊＋Riser 蓄勢 | **P4–P5｜遮日之牆** | **後拉揭示＋軌道滾轉（Pull-back Reveal + Roll）**：從巨型戴森環鋼骨特寫往後拉遠並微傾，揭示熾亮太陽與長條幾何陰影帶 | 一座遮住自己太陽的牆。而最便宜的，不只是土——還有活著的人。 |
| **05** | `0:32–0:38` | 6s | `01:28–01:34` **重擊切入**＋斷奏弦樂 | **P5–P7｜改造與赦免** | **45° 弧形環繞（Arc Orbit）**：繞著幽暗手術室剪影橫移，黃銅機械臂與青紫光纖接上人體脊柱背影 | 送上環的死囚換得免死，這就是「赦免」最初的意思。 |
| **06** | `0:38–0:44` | 6s | `01:34–01:40` 緊湊推進 | **P7–P8｜教廷與街景** | **中央莊嚴直推（Solemn Dolly-in，沿用 Stage 2 `sample-01` 裁 6s）**：1982 雨霧街谷推向兜帽背影與高空玫瑰花窗神諭 | 時間久了，犧牲被寫成信仰。神諭真假無人過問，只有戒律越寫越長。 |
| **07** | `0:44–0:48` | 4s | `01:40–01:44` 鼓點滾奏急速拉升 | **P9｜月球神聖化** | **低至高搖臂升起（Crane-up / Pedestal Rise，沿用 `01-moon-dome.png`）**：從月岩低處快速升起仰望冷白大穹頂，內部冰藍光柱驟亮 | 月球從不解釋，只給出精準到像預言的答案。 |
| **08** | `0:48–0:56` | 8s | `01:44–01:52` **第一高潮爆發** | **開場｜暗橙黃昏** | **高空爬升橫移（Aerial Rise + Pan）**：越過枯黃麥田爬升橫掃，呈現昏暗暗橙日光與切過天幕的筆直環影 | 地球漸漸暗下來。日光變成異常的橙色，黃昏的陰影成了日常。 |
| **09** | `0:56–1:04` | 8s | `01:52–02:00` 高潮主旋律高亢 | **裂縫中的光｜家人通話** | **絕對定鏡淺景深（Locked-off Static Close-up）**：在全曲激昂處刻意靜止！暖黃鎢絲燈照著老螢幕上模糊的環上家人剪影與匯款收據 | 仍有人在環上打電話回家。那是暗下來之前，最後幾道裂縫裡的光。 |
| **10** | `1:04–1:12` | 8s | `02:00–02:08` 銅管與琶音推進 | **M1–M2｜價格先動** | **前景遮擋斜向跟拍（Parallax Tracking）**：鏡頭穿過雨滴玻璃柱橫向滑移，遠期農產期貨曲線突然垂直拉升 | 打破日常的不是災難，是遠期穀物價格先一步動了。 |
| **11** | `1:12–1:20` | 8s | `02:08–02:16` 推進至 1:19 收束蓄力 | **M3–M4｜緊縮與異變** | **緩降＋前景移焦（Boom-down + Rack Focus）**：焦點從前景生鏽上鎖的穀倉鐵門，移向後方橙光下異常抽高倒伏的麥田 | 貸不到款、保險撤手、田裡的麥穗在橙光下越長越細，直到再也撐不住。 |
| **12** | `1:20–1:28` | 8s | `02:16–02:24` **終極高潮爆發** | **執法降臨** | **荷蘭斜角手持衝擊（Dutch-Angle Whip-Push）**：歪斜構圖猛然前衝，鮮紅噴漆與 `FORBIDDEN` 紅章重重砸在反叛海報牆上 | 抗議還沒成形，禁止令已經先一步落定。 |
| **13** | `1:28–1:36` | 8s | `02:24–02:32` 史詩鼓組全開 | **M5｜地下室集結** | **低機位越肩橫移（Low OTS Lateral Dolly）**：貼著桌面從線材與檯燈旁滑過，帶出雙手敲鍵盤、海報牆與高窗昏橙斜光 | 走投無路的人，最後能碰到的只剩資料。 |
| **14** | `1:36–1:44` | 8s | `02:32–02:40` 最後衝刺段 | **M6 前三層｜順藤摸瓜** | **極微距斜角貼面滑行（Extreme Macro Oblique Glide）**：離弧形 CRT 玻璃僅數公釐斜掠掃描線，青綠與朱紅網路節點高速爆開 | 一筆過於精準的買單、層層空殼、再連回地球運出去的土……我們開始賺錢了。 |
| **15** | `1:44–1:52` | 8s | `02:40–02:48` 衝向最高點 | **M6 第四層｜月球碎片** | **高速急推（Crash-Zoom）**：從撕裂的青綠雜訊直衝進深處冰白色月球預測模型幾何碎片，在 `1:52` 撞向刺眼白點 | 直到最後一層——那不是用來算糧價的東西。 |
| **16** | `1:52–1:59` | 7s | `02:48–02:55` **最終巨響 → 低頻殘響 → 淡入遠景心跳** | **收尾｜直入遠景奇點** | **死寂定鏡（Dead-Still Cosmic Hold）**：絕對靜止的黑幕中央懸浮一顆冷白奇點微光，呼吸脈動一次，無縫接進遊戲遠景 | （無字幕，只留奇點微光與標題／節拍心跳） |

---

## 4. 逐鏡詳細生成提示詞（階段三執行清單）

> **可直接沿用（免重抽）**：Shot 06 影片（`sample-01-ring-cathedral.mp4`）、Shot 07 首幀（`01-moon-dome.png`）、配樂（`04-opening-bgm-sample.mp3`）。
> **待生成**：14 張首幀圖 ＋ 15 支 1080p 影片（其中 Shot 13 的地下室室內圖重抽一版，移除窗格日蝕改為純昏橙斜光）。

### Shot 01｜靜默月面（0:00–0:08）
- **Keyframe**（`gemini-nano-banana-2.1`，`-i 01-moon-dome.png`）：
  `Low-altitude cinematic sci-fi shot just meters above jagged grey lunar crater ridges on the far side under pitch-black starless void. Stark high-contrast silver moonlight raking across sharp regolith shadows, cold desolate stillness, subtle 35mm film grain. No buildings, no characters, no faces, no text, no watermark.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Low-altitude skimming tracking shot gliding steadily forward and sideways just above the jagged lunar crater ridges, creating dramatic foreground-to-horizon parallax under stark silver moonlight. Absolute cosmic stillness, 35mm film grain, 24fps, no text.`

### Shot 02｜異常波形與保密（0:08–0:16）
- **Keyframe**（`gemini-nano-banana-2.1`）：
  `90-degree top-down bird's-eye overhead close-up on a dark retro-futuristic space telemetry desk. On the left, a small glowing silver-blue oscilloscope screen shows an anomalous dual-spike rhythmic waveform. On the right sits a sealed manila dossier and a heavy steel stamp. Stark overhead chiaroscuro pool of light, 35mm film grain, no readable text, no faces, no watermark.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Locked-off 90-degree top-down overhead shot with crisp rack focus: starts focused on the glowing oscilloscope waveform pulsing twice like a faint heartbeat, then shifts focus to a gloved anonymous hand entering from the side to slam the metal stamp onto the sealed folder before the overhead light snaps off into pitch darkness. 35mm film grain, 24fps.`

### Shot 03｜運土火箭升空（0:16–0:24）
- **Keyframe**（`gemini-nano-banana-2.1`）：
  `Extreme low-angle cinematic shot from ground level at an industrial Earth launch complex at dim amber dusk. Multiple massive heavy-lift cargo rockets igniting simultaneously in towering pillars of golden-amber exhaust smoke and dust against a darkened hazy sky. Industrial grit, monumental scale, 35mm film grain, no faces, no text, no watermark.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Extreme low-angle tilt-up with subtle realistic thruster vibration as the colossal heavy-lift cargo rockets roar upward through billowing illuminated amber dust and smoke plumes into the darkened twilight sky. 35mm film grain, 24fps.`

### Shot 04｜太陽與未完工戴森環（0:24–0:32）
- **Keyframe**（`gemini-nano-banana-2.1`）：
  `Dramatic deep-space shot starting close alongside a colossal unfinished metallic Dyson Ring truss structure in the foreground, framing a blazing golden-white Sun just beyond it. The oblique latticework band encircles the Sun and casts a long straight geometric shadow wedge outward into space. No black hole, no Saturn-like dark sphere; the Sun itself is bright and radiant. 35mm film grain, no text, no watermark.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Sweeping pull-back reveal with a subtle slow orbital roll: pulls backward past the massive foreground Dyson Ring steel truss to reveal the blazing Sun encircled by the vast unfinished metallic band and its long straight geometric shadow wedge cutting across space. 24fps, 35mm film grain, no text.`

### Shot 05｜改造手術室剪影（0:32–0:38）
- **Keyframe**（`gemini-nano-banana-2.1`，`-i assets/art/heart.webp assets/art/arcana/flow.webp`）：
  `Moody cinematic medium shot inside a dim cybernetic cathedral-like surgical bay. Seen strictly from behind as a dark silhouette, a human torso sits beneath suspended brass mechanical arms and glowing cyan and magenta fiber-optic cables connecting to a metallic spine. Faint thin gold halo-like surgical ring light overhead, deep indigo shadows, rain mist on dark glass. No face visible, 35mm film grain, no text.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Smooth 45-degree curved arc orbit sweeping laterally behind the silhouetted torso as brass robotic arms articulate and cyan-magenta energy pulses surge down the cables into the metallic spine, creating rich depth parallax against the indigo cathedral shadows. 24fps, 35mm film grain, never reveal a face.`

### Shot 06｜戴森環霓虹街景與花窗神諭（0:38–0:44）
- **直接沿用 Stage 2 成品**：`opening-stage2/sample-01-ring-cathedral.mp4` 裁取前 `6.0` 秒（本段唯一莊嚴中央直推）。

### Shot 07｜月球大穹頂算力光柱（0:44–0:48）
- **首幀直接沿用 Stage 1**：`opening-stage1/01-moon-dome.png`。
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Dramatic low-to-high crane-up pedestal rise starting near the lunar regolith and rising rapidly to look up at the towering white alabaster Great Dome as the pale ice-blue crystalline light beams inside flare brightly upward. Stark silver moonlight, absolute majesty, 35mm film grain, 24fps.`

### Shot 08｜地球暗橙黃昏與天際環影（0:48–0:56）
- **Keyframe**（`gemini-nano-banana-2.1`）：
  `High-altitude wide landscape shot looking across flat dry Earth farmland at eerie dim orange-amber dusk. The sky is unnaturally darkened and tinted burnt amber, with a vast straight geometric shadow band diagonally bisecting the clouds and dimming the sun above the distant horizon. Desolate silence, realistic 35mm film grain, no black hole, no faces, no text.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. High-altitude aerial rise combined with a wide horizontal pan sweeping across the dry farmland, gradually tilting up toward the burnt-amber sky and the vast straight geometric shadow band bisecting the drifting clouds. 35mm film grain, 24fps.`

### Shot 09｜裂縫中的光：家人通話與暖燈（0:56–1:04）
- **Keyframe**（`gemini-nano-banana-2.1`，`-i assets/art/earth-desk/desk-top.webp assets/art/neon-city/neon-street.webp`）：
  `Intimate shallow-depth-of-field close-up on a weathered dark wooden kitchen table in a dim Earth room. One small warm tungsten desk lamp illuminates a worn analog communicator screen showing a grainy distant rainy neon-blue window silhouette (a family member calling from the Ring), beside an old ceramic mug and a crumpled paper receipt. Bittersweet warm glow amidst dark shadows, 35mm film grain, no readable text, no clear faces.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Completely locked-off, motionless tripod shot—deliberate quiet stillness contrasting with surrounding kinetic cuts. Only soft static ripples gently across the blurry rainy neon silhouette on the small monitor while dust motes drift slowly through the warm tungsten lamp beam. 35mm film grain, 24fps.`

### Shot 10｜遠期期貨曲線暴衝（1:04–1:12）
- **Keyframe**（`gemini-nano-banana-2.1`）：
  `Dark architectural financial exchange corridor framed through rain-streaked glass pillars in the foreground. Beyond the glass, glowing monochrome amber and cyan commodity futures charts spike abruptly upward in sharp jagged steps. Empty shadowy trading floor, cold fluorescent reflections, 35mm film grain, no readable text or numbers, no faces.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Diagonal lateral tracking shot gliding smoothly past the dark rain-streaked glass pillars in the foreground (strong parallax occlusion) as the glowing futures line chart surges vertically in sudden sharp pulses behind the glass. 35mm film grain, 24fps.`

### Shot 11｜異常作物與拒貸緊縮（1:12–1:20）
- **Keyframe**（`gemini-nano-banana-2.1`，`-i assets/art/earth-desk/desk-top.webp`）：
  `Cinematic low-angle shot framing a rusted padlocked steel grain-silo gate sharply in the close foreground, with thin, pale, over-elongated wheat stalks bending weakly under an oppressive dim orange-amber twilight sky in the background. Somber atmosphere, 35mm film grain, no faces, no text.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Slow camera boom-down accompanied by a smooth rack focus: begins sharp on the rusted padlocked gate in the foreground, then shifts focus deep into the background as abnormally tall, bent crops sway heavily in dark wind under the fading orange sky. 35mm film grain, 24fps.`

### Shot 12｜FORBIDDEN 執法紅章（1:20–1:28）
- **Keyframe**（`gemini-nano-banana-2.1`，`-i assets/art/earth-wall/wall-story.webp assets/art/heart-earth.webp`）：
  `Tilted Dutch-angle close-up on a cracked damp concrete alley wall covered in torn cream-vermilion-black constructivist rebel posters. A bold wet streak of bright vermilion spray paint slashes across the poster, and a dark heavy shadow of a peaked police cap falls across the corner. Harsh streetlight glare, 35mm film grain, no readable words, no faces.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Dutch-angle kinetic handheld whip-push slamming toward the wall as a stark red distressed stamp silhouette strikes visually over the poster with wet paint droplets and glitching cyan scanline interference tearing across the concrete. Gritty 35mm film grain, 24fps.`

### Shot 13｜地下室集結與敲鍵盤（1:28–1:36）
- **Keyframe**（`gemini-nano-banana-2.1`，`-i assets/art/earth-desk/desk-top.webp assets/art/earth-wall/wall-story.webp assets/art/arcana-earth/fog.webp`）：
  `Low over-the-shoulder wide shot across a dim underground Earth hacker room matching the weathered dark wood desk and torn vermilion-black-cyan constructivist rebel posters on the concrete wall. Warm desk lamp and tangled cables sit in the near foreground; anonymous hands type on a worn mechanical keyboard before dual CRT monitors flaring fluorescent cyan. High above, a narrow basement window lets in only a soft diffuse amber shaft of light—no sun or celestial object visible inside the window. Gritty 35mm film grain, no faces, no readable text.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Low lateral dolly shot gliding horizontally past the foreground warm desk lamp and tangled cables across the scarred wooden desk, revealing the anonymous hands typing urgently while both CRT monitors flare bright fluorescent cyan onto the posters. Never show any face, 35mm film grain, 24fps.`

### Shot 14｜CRT 連挖三層帳本（1:36–1:44）
- **Keyframe**（`gemini-nano-banana-2.1`，`-i assets/art/earth-wall/wall-story.webp`）：
  `Extreme macro oblique-angle close-up skimming inches from the curved, dust-speckled glass of a CRT monitor glowing intense fluorescent cyan in a pitch-dark room. Sharp phosphor scanlines display abstract cascading network graphs, branching shell-company nodes, and jagged rising supply curves in cyan and vermilion accents. 35mm film grain, no readable English words, no faces.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Extreme macro oblique glide skimming millimeters parallel across the curved CRT phosphor glass as cascading cyan network trees, pulsing order nodes, and vermilion warning lines flash and scroll rapidly at rising intensity. 35mm film grain, 24fps.`

### Shot 15｜月球模型碎片閃現（1:44–1:52）
- **Keyframe**（`gemini-nano-banana-2.1`，`-i 01-moon-dome.png`）：
  `Extreme macro shot of the curved CRT glass at the moment of data rupture: fluorescent cyan phosphor scanlines tear violently, revealing behind the glitch a stark, pristine ice-white wireframe geometric fragment of a massive lunar predictive orbital sphere—cold, alien-precise, and overwhelmingly vast compared to the crude terminal around it. Dramatic contrast between gritty cyan CRT static and sterile silver-white geometry, 35mm film grain, no text.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. High-energy crash-zoom accelerating straight into the shattering cyan static and glowing ice-white geometric sphere fragment, rushing toward a blinding pinpoint white peak at the end of the clip. 24fps cinematic motion, 35mm film grain.`

### Shot 16｜收束進奇點白光（1:52–1:59）
- **Keyframe**（`gemini-nano-banana-2.1`）：
  `Minimalist deep-space frame in absolute pitch-black cosmic darkness. At the exact center hangs a single tiny, razor-sharp cold silver-white point of light—a silent singularity—surrounded by faint concentric ghostly light filaments receding into total darkness. Pure cosmic stillness, 35mm film grain, no text, no planets.`
- **I2V**（`gemini-omni-1.2-flash`）：
  `Start directly from this exact frame. Completely locked-off, dead-still cosmic frame holding the tiny central silver-white singularity point in total darkness; at the midpoint it pulses gently once like a calm heartbeat and rests serene, ready to dissolve into a 3D solar system. 24fps, 35mm film grain.`
