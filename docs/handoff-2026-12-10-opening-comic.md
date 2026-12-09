# 交接：開場漫畫（2026-12-10）

狀態：製作人已拍板「開場漫畫要做」。範圍、風格、互動、時機已定；劇情（6 格內容）與重看入口待確認。本文件是下一位接手者（或下一輪討論）的起點。**不要直接開工生圖**，先和製作人定下方「待決定」各項。

## 為什麼要做
- 盲測（`docs/playtest/2026-12-09-blind-agent.md`）：開場太陽系接到地下室，玩家不知道自己是誰、為何在此、這群人是誰。戴森環與月球和自己的關係沒交代。「拍牌為何等於任務」也沒解釋。
- #252 人事卡已經補上「我是誰」（北港地下據點夜班新人），但它是一張卡加一封信，沒有「世界怎麼了 → 為什麼我在這裡」的情緒鋪陳。漫畫補的就是這段。

## 已定的事（不用再討論）
- 身分：地球北港地下據點的夜班新人。角色有阿哲（硬體與短波）、老周（失業精算師）、小滿（務農家庭）、林微（地下電台 DJ），見 `docs/design/character-bible.md`。
- 「一曲」在故事裡＝該次行動的完成度與成敗。「打拍子＝駭入」是舊設定，盲測建議的第 3 組「對局＝駭入」隱喻要依新設定改寫，或者不做。
- 敘事紅線，沿用 `docs/design/opening-storyboard.md` §2 與 v2 修訂指引：
  - 不暴雷超過 M1（遠期糧價異常 → 地下室螢幕第一筆詭異買單）。
  - 貴族不下場。
  - 不鎖定主角臉孔：「你」只用背影、雙手、第一人稱視角。
  - 不確認或否認訊號、神諭的真假。
  - 戴森環是太陽周圍未完工的格柵寬帶，不是黑洞或土星環。地球天空是暗橙色，有巨大幾何微光弧帶。
- 新畫面一律實物風（`assets/art/earth-desk/` 那套辦案桌實物質感）。
- 文字不燒進圖。對白和旁白放 DOM，走 `BA.t()` 四語（沿用現有 i18n key 風格與英法譯名 Azhe／Old Zhou／Xiaoman／Lin Wei）。

## 已決定（2026-12-10 製作人）
- 範圍：只做第 1 組「開場銜接 6 格」。
- **2026-12-10 改形式**：不做點擊翻頁漫畫，改成「地下報＋鏡頭語言，拉近才動；放下報紙回到現場接人事卡」，見 `docs/design/opening-comic-script.md`。
- 風格：**C 實物分鏡**。漫畫本身是桌上的實物（阿哲手繪的分鏡紙／地下刊物／拍立得），用 pageCurl 翻頁。
- 互動：點擊翻頁（鍵盤 → / Space / Enter 下一頁、← 上一頁）；要配樂；要「跳過」。
- 時機：每個存檔位一次（`profile.seenComic`），在開場之後、誰在值班／人事卡之前。

## 重看入口（提案，待製作人確認）
- **主入口（劇中）**：看過一次後，漫畫留在地球辦案桌上成為桌面物件（例如阿哲那本分鏡本／一份地下刊物），點它就重看。符合 C 的實物風，也不破壞沉浸。
- **備用入口**：設定 → 存檔管理加一顆「重看開場漫畫」，給找不到桌面物件的玩家，也兼顧無障礙。
- 重看不改 `profile.seenComic`，也不觸發人事卡。重看時「跳過」換成「關閉」，配樂同首。關閉後回到來的地方。

## 盲測提的三組（供討論，不是定案）
1. **開場銜接 6 格**：
   - 環遮光、地面分區限電
   - 麥價飆漲、小滿家麥田
   - 老周被裁
   - 地下室阿哲遞耳機給「你」
   - 海報被駭客塗改
   - 「今晚你的第一張單」接辦案桌
2. **規則教學 4～5 格**，放在第一次任務前：
   - 雙生按鍵
   - 光環收到牌框＝ON BEAT
   - 三軌電弧＝共鳴、真／陷阱鬼牌
   - Σ 與 SPACE
   - Q/W/E 與 NOVA 干擾

   漫畫講「是什麼」，練手講「怎麼按」。
3. **「對局＝駭入」隱喻 2～3 格**：需依「一曲＝行動完成度」改寫。

盲測也說「不需要漫畫」的地方：辦案桌推理、下班空檔、結果頁。

## 待決定（請製作人拍板；第 1 項已定）
1. ~~**劇情**~~：已定（2026-12-10）。林微電台聲要出現、最後一格接人事卡、環與月球只用一句詩交代三方關係。腳本見 `docs/design/opening-comic-script.md`。
2. **配樂來源**（製作人：先看過漫畫的畫風與內容再決定）：新做一首（Lyria）還是沿用現有曲子，見 `docs/design/music-themes.md`。
3. **重看入口**：確認上方提案（桌面物件為主、設定按鈕為備用）。

## 技術落點（給實作者）
- 開場流程：`index.html` 約第 14834 行，開場的 `onClosed` 會呼叫 `scheduleMenuBgm(600); syncPosterWall(); whoCardMaybe();`（`src/cosmos.js` 約第 955 行觸發 `opts.onClosed`）。另外兩處也會呼叫 `whoCardMaybe()`：`closePlayerPick()`（約第 8549 行）和換存檔位重新載入的 `if (bootSwitched)`（約第 14874 行）。漫畫要插在 `onClosed` 這條路徑，漫畫關閉後才呼叫 `whoCardMaybe()`；「誰在值班」`#playerPick` 開著時要等它關掉（比照 `whoCardMaybe` 的條件）。
- 疊層：新增 `#introComic`（`role="dialog" aria-modal`），z-index 依時機放在 `#playerPick`（150000）與 `#whoCard`（145000）附近。用 `inertBehind()`（#253 新增）擋 Tab。尊重 `isReducedMotion()`（約第 9341 行）。
- 素材：`assets/art/opening-comic/panel-0N.webp`。只有 `git ls-files` 追蹤的檔才會被打包進 Electron，新素材要先 `git add`。
- 生圖流程：`/Users/appgongyong/.local/bin/gemini-api image ... -i <ref>`。參考錨點見 `opening-storyboard.md` §2-3 與 earth-desk、earth-wall 素材。開場影片 v1 素材（opening-stage1/2/3）可當參考，但它們暴雷到 M5–M6，不能直接用。
- 測試：新增 `tests/browser/intro-comic.mjs`。內容：首次出現、跳過、`profile.seenComic` 記住、不擋住人事卡流程、844×390 不被裁。測試環境沒有開場，不會自動跳出，比照 `who-card.mjs`。
- 不改：`src/engine/`、`src/config.js`、`src/judge.js`、`src/saveguard.js`、`src/replay.js`、`BA.cfgHash()`。

## 參考文件
`docs/playtest/2026-12-09-blind-agent.md`、`docs/design/opening-storyboard.md`、`docs/design/story-timeline.md`（§1 寫作規則、§3 M1、§6 五階段）、`docs/design/character-bible.md`、`docs/design/art-direction.md`、`docs/design/world-factions.md`、`docs/superpowers/specs/2026-12-09-who-card-design.md`、`docs/handoff-2026-12-10-who-card.md`。

## 下一步（收工時，2026-12-10 01:11）
- 先擬一份 6 格分鏡腳本草稿給製作人討論（每格：畫面、實物載體、對白／旁白、配樂段落），回答上方「待決定」三項後才開始生圖與實作。
- main 目前在 #254 之後；視覺節拍器（#253）已合併、已打包安裝到 /Applications/UMBRA PULSE.app。
