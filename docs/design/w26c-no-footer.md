# W26c 提案：拿掉 footer、卡牌化、機械聖心、心電圖窄條

狀態：製作人同意方向（2026-11-05，看過試作截圖），尚未施工。

## 製作人的決定

- 不要 footer 整列功能牌：功能牌真的做成牌。
- 共鳴用一個 3D 物件代表：機械聖心。
- 對戰時 header 的規則提示框不好，要拿掉佔版面的框。
- 心電圖要進遊戲；雙人一人一條。

## 版面

- 上緣窄條（約 44px，固定高度）：分數、連擊、心電圖、Groove、暫停。雙人：左右各一組，各一條心電圖。
- 法則直接印在桌上（上方正中），沒有底板，不佔版面，不影響牌桌高度。下一段法則在同一處小字預告。
- 手牌：左下角三張扇形，牌上有按鍵、費用、牌名；能量不足變灰、用完次數變灰。常駐牌也在手上（是否與左上角常駐重複，施工時決定）。
- 機械聖心：下方正中。平常隨音樂跳動，電弧連上時亮起並顯示 Σ，按下爆發。

## 心電圖

試作 `spike/ui-ecg-cards` 的規則：筆頭在右端，只畫走過的心跳；振幅＝音樂層數，失誤斷成平線，FEVER 變粗。雙人各畫各的。

## 機械聖心生圖提示詞（先定造型，再決定 3D 做法）

固定橫式，主體放正中，四周留空，純黑背景，方便去背：

A mechanical sacred heart floating alone in the exact center of the frame, anatomical human heart built from dark brass and blackened steel, exposed pistons, valves and copper coils, glowing cyan and magenta neon veins running across its surface, a thin golden halo ring and a second neon halo orbiting it at an angle, small electric arcs jumping between the valves, gothic cathedral reliquary ornament details, front three-quarter view, dramatic rim light, highly detailed, dark cyberpunk religious art, same style as a neon stained-glass tarot deck, solid pure black background, no text, no hands, no people, no frame, wide empty margins on all sides

## 待定

- 3D 做法：`three.js` 即時模型（可跳動、發光最自然，已有長按溫度計的先例）或預渲染圖。看造型定案後決定；製作人造型圖可拿去生 3D 模型。
- 效能：製作人機器 120Hz＋DPR2，模型面數與發光要實機量。
- 手機版手牌與聖心的位置、按鍵大小。
- 上下分割高度只有一半，手牌與聖心要縮多小。

## 影響

純畫面，不碰規則。`#dock`、`#hud`、`#lawBox` 牽動分數列、寵物與十幾支瀏覽器測試（`timestop-ui`、`timestop-end`、`under-card`、`pet-ui`、`two-player` 等），改動比卡片頁大。W26b 縮窄的功能牌區是過渡，會被取代。
