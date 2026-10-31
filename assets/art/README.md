# Art assets

- `joker-hat.png` — producer-supplied hand-painted jester hat, transparent RGBA, resized to 309×360 for the in-game joker card. Used by `index.html` on the main joker card, FORESIGHT `NEXT` ghost, and NOVA chip. Vector fallback: `BA.art.jokerSvg` / `BA.artNeon.jokerSvg`.
- `skim-hand-neon.png`、`skim-hand-dystopia.png`、`skim-hand-white.png` — **AI 生成概念素材**（AI-generated concept assets，非最終美術）：竊分（SKIM）鬼手：五指人手（無臉）從傳送門伸出捏住硬幣，三主題各一張。來源 1024² JPG（`/workspace/skim-art/`），以亮度鍵（霓虹／躁動，黑底；內部暗部補洞）與背景色差鍵（靜謐，淺灰底，四角雙線性估背景）去背，縮為 512² RGBA。由 `src/skimHand.js` 以相對路徑 `<img>` 載入（同 joker-hat.png，file:// 可用、無 bundler）。
- `dystopia-src/hacker-mask.webp` — **AI 生成**（製作人提供，2026-10-31）：賽博風蓋伊·福克斯面具（像素眼、電路紋、裂痕），1376×768 RGBA，駭客小丑牌的圖案來源（W18b，設計 `docs/design/w18b-dystopia-hacker-police-design.md`）。刻意與電影《V 怪客》版區隔。上線前確認生成工具商用條款。
- `dystopia-src/forbidden-stamp-sample.png` — 程式產生的 FORBIDDEN 印章樣本 A「墨重」（製作人選定）；遊戲內每次蓋印由程式重新產生，此檔僅作外觀對照。
