# 音樂生成主題與氛圍指南（Music Themes & Prompts）

本文件整理《Beat Attack!》全遊戲的配樂方向，同時涵蓋 **情節觸發／休班小劇場 BGM** 與 **節奏對戰譜面用曲**，方便在外部音樂生成工具直接對照產出與追蹤進度。

---

## 一、兩大用途與生成規格差異

| 用途 | 對應主題 | 核心規格要求 |
| :--- | :--- | :--- |
| **情節／休班小劇場 BGM**（不打譜、背景襯樂） | 主題 1–4、8、9 | 純樂器（Instrumental）為主、情緒柔和不搶對話字；60–90 秒可循環即可，**不需分軌**。 |
| **節奏對戰譜面曲**（落牌打擊用） | 主題 5–7（主線）＋ 1–4（約會支線） | **必須固定 4/4 BPM（不可變速）**、90–120 秒、段落清楚（前奏／主歌／漸強／副歌／留白），建議匯出 **分軌（stems）**（詳見 `music-requirements.md`）。 |

> **一魚兩吃技巧**：針對 **1–4 輕快感情線**，先生成一首固定 BPM 的完整輕快曲；支援拆軌時，關掉人聲／主奏留柔和伴奏當「休班小劇場 BGM」，全軌打開就當「女主約會支線的節奏對戰關卡曲」。

---

## 二、4 大類 × 9 組核心音樂主題

### 第一類：一般人日常與攻略感情線（輕快／溫暖／心動）

#### 1. 北港夏夜與冬麥微風（地球・小滿線／一般人煙火氣）
- **氛圍**：傍晚夜市收攤後的微風、樸實溫暖、青春悸動與腳步輕快感，呈現地面日常「活著真好」的溫度。
- **建議 BPM**：`112–118 BPM`（4/4 拍）
- **生成提示詞**：
  ```text
  warm indie city pop, acoustic guitar strumming, mellow Rhodes electric piano, light crisp drums, breezy summer night market vibe, heartfelt, bright and cozy, steady constant 4/4 beat, no tempo change
  ```

#### 2. 頂樓鐵皮屋的午夜黑膠（地球・林微線／酷甜電台日常）
- **氛圍**：調皮俐落、80s 復古合成器情歌與地下電台的微醺浪漫，像兩人在天台共用一副耳機看海港燈火。
- **建議 BPM**：`120–124 BPM`（4/4 拍）
- **生成提示詞**：
  ```text
  retro 80s synth-pop, groovy funk bassline, warm analog synth pads, playful lo-fi vinyl crackle, upbeat rooftop night drive, stylish romantic, steady constant 4/4 beat, no tempo change
  ```

#### 3. 永夜裡的熱可可與微光（戴森環・蘇禾 & 沈嵐線／高空喘息日常）
- **氛圍**：在永夜太空站裡難得卸下防備的療癒感——晶瑩剔透的電鋼琴與輕跳節拍，帶著微甜安心感。
- **建議 BPM**：`108–116 BPM`（4/4 拍）
- **生成提示詞**：
  ```text
  dreamy future bass lite, sparkling bell synth, gentle upbeat electronic pop, warm lo-fi chillhop beat, comforting glow in neon rain, bittersweet tender romance, steady constant 4/4 rhythm
  ```

#### 4. 北極溫室的水晶露水（月球・清澄 & 白硯線／極簡清甜日常）
- **氛圍**：清澈乾淨、微甜克制——像光穿透結霜玻璃照在冰藍百合上，輕柔鋼琴與木琴打破月球平時的冰冷窒息感。
- **建議 BPM**：`104–112 BPM`（4/4 拍）
- **生成提示詞**：
  ```text
  crystalline neo-classical pop, delicate felt piano, light pizzicato strings, soft marimba arpeggio, airy bright glasshouse mood, gentle shy romance, clean steady 4/4 rhythm
  ```

---

### 第二類：三陣營主線查案＆高壓對決（與日常形成強烈反差）

#### 5. 地下室牛皮紙與破門倒數（地球主線・躁動反叛）
- **氛圍**：潮濕地下室、急促心跳與街頭反叛張力，適合 Day 1–6 主線高壓對決。
- **建議 BPM**：`128–136 BPM`（4/4 拍）
- **生成提示詞**：
  ```text
  gritty cyberpunk breakbeat, distorted analog bass, industrial percussion, urgent tense synth arpeggio, rebellious underground hacker energy, tight constant 4/4 grid
  ```

#### 6. 第 7 區段高壓大教堂（戴森環主線・霓虹莊嚴）
- **氛圍**：宏偉壓抑的賽博教廷感——管風琴與重低音合成器交織，帶著「犧牲與赦免」的狂熱與窒息。
- **建議 BPM**：`126–134 BPM`（4/4 拍）
- **生成提示詞**：
  ```text
  dark cyber-gothic synthwave, cathedral pipe organ with heavy sub-bass, neon rain atmosphere, relentless electronic drums, dramatic futuristic tension, steady 4/4 beat
  ```

#### 7. 零誤差的沉默審查（月球主線・極簡冰冷）
- **氛圍**：沒有怒吼、只有精密倒數與石膏迴響的心理壓迫——每拍像無字砝碼落盤，冷靜發寒。
- **建議 BPM**：`118–126 BPM`（4/4 拍）
- **生成提示詞**：
  ```text
  minimalist IDM techno, icy glassy synth pulses, precise mechanical ticking percussion, cold marble hall reverb, sterile clinical suspense, hypnotic steady 4/4 beat
  ```

---

### 第三類：暗線真相與終章收束

#### 8. 0.00 Hz 死寂頻率（暗線微互動專用・環境循環）
- **氛圍**：極低頻宇宙底噪與稀疏單音鋼琴，當示波器／誤差校準儀歸零成一條水平線時切入，瞬間抽乾輕快氛圍。
- **建議 BPM**：`70–80 BPM`（環境循環，可無強鼓點）
- **生成提示詞**：
  ```text
  haunting dark ambient, deep space radio static drone, sparse lonely echo piano notes, eerie silence tension, minimal cinematic underscore, seamless loop
  ```

#### 9. 三線黎明・裂縫中的光（全陣營終章／手繪故事小本 BGM）
- **氛圍**：從安靜鋼琴與短波雜訊展開，融合暖吉他、合成器與弦樂，帶著遺憾卻堅定明亮的史詩感。
- **建議 BPM**：`110–120 BPM`（4/4 拍）
- **生成提示詞**：
  ```text
  emotional cinematic post-rock electronic, warm piano building into soaring strings and bright synth lead, hopeful sunrise after long night, bittersweet triumphant finale
  ```

---

## 三、生成進度追蹤清單

| 編號 | 主題 | BGM 版（純伴奏） | 對戰譜面版（固定 BPM + stems） | 預計放置檔名 |
| :---: | :--- | :---: | :---: | :--- |
| 1 | 北港夏夜與冬麥微風（小滿） | ☐ | ☐ | `earth-xiaoman.mp3` |
| 2 | 頂樓鐵皮屋的午夜黑膠（林微） | ☐ | ☐ | `earth-linwei.mp3` |
| 3 | 永夜裡的熱可可與微光（蘇禾/沈嵐） | ☐ | ☐ | `ring-romance.mp3` |
| 4 | 北極溫室的水晶露水（清澄/白硯） | ☐ | ☐ | `moon-romance.mp3` |
| 5 | 地下室牛皮紙與破門倒數（地球主線） | — | ☐ | `earth-main.mp3` |
| 6 | 第 7 區段高壓大教堂（戴森環主線） | — | ☐ | `ring-main.mp3` |
| 7 | 零誤差的沉默審查（月球主線） | — | ☐ | `moon-main.mp3` |
| 8 | 0.00 Hz 死寂頻率（暗線靜默） | ☐ | — | `secret-silence-loop.mp3` |
| 9 | 三線黎明・裂縫中的光（終章/小本） | ☐ | ☐ | `finale-dawn.mp3` |
