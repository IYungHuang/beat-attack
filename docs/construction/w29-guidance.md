# W29 第四欄常駐牌（施工指引）

分支 `feat/w29-passive-slot`。狀態：製作人 2026-11-06 決定「先這樣設定試試」，數值全是【推測】，待真人回放校正。

## 規則

- 主動欄固定 Q、W、E 三格。解鎖（`BA.loadoutSlots`：8 勝或 8 張不同的牌，門檻沿用）後多一格第四欄，只放常駐牌（`profile.passive4`）。
- 常駐牌優先進 Q、W、E；三格滿了才進第四欄。放在 Q、W、E 的常駐牌不影響 NOVA。
- 第四欄有牌時，對戰 NOVA（`kind: 'match'`）它帶同一張的弱化版，顯示在 NOVA 面板。雙人、線上、每日挑戰都不帶第四欄。
- 舊存檔有四張：常駐牌搬到第四欄，其他丟掉（本來就不會進對局）。

## NOVA 的弱化版（`src/progression.js` 的 `BA.novaPassive`）

| 牌 | 玩家 | NOVA【推測】 |
|---|---|---|
| 舞者 | 連擊 8 以上，得分與能量 ×1.5 | 連擊 8 以上，得分與能量 ×1.25 |
| 調律師 | 共鳴基礎分 +10% | 共鳴分 ×1.05 |
| 見偽者 | 標示陷阱牌 | 踩陷阱機率 0.18 → 0.09（霧化中維持 0.5） |

數值不放 CONFIG，`cfgHash` 不變。開局整包寫進 `ai.passive`，回放 meta 的 `ai` 照存，舊回放沒有欄位＝舊規則。引擎改動在 `aiScore`（`match.js`）與 NOVA 踩陷阱判定（`novaAi.js`），不取新亂數。

## 測試

- `tests/nova-passive.test.mjs`：數值只在條件成立時生效，沒帶時計分不變。
- `node tests/browser/passive-slot.mjs`：解鎖前後的選牌、不再出現 undefined、舊存檔搬移、對局雙方都帶、面板顯示、回放記錄。
- 模擬：`node tools/sim-nova.mjs full --human --player-cards smart --loadout FOG,ABSORB,OVERDRIVE,FLOW --nova-passive FLOW`。依平衡規則，模擬玩家未經真人回放驗證，數字不能當校正依據。

## 未驗證

- 真人手感與平衡、完整重播一份帶第四欄的回放。
- 第四欄的常駐牌沒有按鍵，開局翻牌後不能再按。
