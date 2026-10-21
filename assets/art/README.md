# Art assets

- `joker-hat.png` — producer-supplied hand-painted jester hat, transparent RGBA, resized to 309×360 for the in-game joker card. Used by `index.html` on the main joker card, FORESIGHT `NEXT` ghost, and NOVA chip. Vector fallback: `BA.art.jokerSvg` / `BA.artNeon.jokerSvg`.
- `skim-hand-neon.png`、`skim-hand-dystopia.png`、`skim-hand-white.png` — **AI 生成概念素材**（AI-generated concept assets，非最終美術）：竊分（SKIM）鬼手：五指人手（無臉）從傳送門伸出捏住硬幣，三主題各一張。來源 1024² JPG（`/workspace/skim-art/`），以亮度鍵（霓虹／躁動，黑底；內部暗部補洞）與背景色差鍵（靜謐，淺灰底，四角雙線性估背景）去背，縮為 512² RGBA。由 `src/skimHand.js` 以相對路徑 `<img>` 載入（同 joker-hat.png，file:// 可用、無 bundler）。
