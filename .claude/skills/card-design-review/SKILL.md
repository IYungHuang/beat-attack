---
name: card-design-review
description: 在實作前審查一張新卡、或一個規則改動（寫在 docs/construction/*-guidance.md 或設計稿裡）是否完整且可施工：和現有卡的互動、控制上限、NOVA 怎麼用、golden 與 sim 影響、UI 與演出。要新增卡牌、改規則、或審一份 guidance 文件時使用。
argument-hint: "<卡名｜guidance 檔路徑>"
---

# 新卡／規則設計審查

審的是**設計稿**，不是程式。目的是在動手前找出缺口，避免像 W10a 那樣到實作才發現互動表漏格。只讀，不改檔。

## 一、基本資料（缺任何一項 → 退回補齊）

- 類型：**反制**（只作用自己）或**干擾**（`hex: true`，作用對手）。
- 費用（`CONFIG.abil`）、稀有度（C／R／L）、是否**控制效果**（要不要進 `CONFIG.controlFx`）。
- 持續時間（以「步」為單位，16 步＝1 小節）與生效時機（干擾卡一律排到下一小節開頭、距離不足 1 拍再延一小節，W6e2）。
- 能不能被拒絕、拒絕時扣不扣能量（既有慣例：預知得到就拒絕且不扣）。

## 二、互動表（逐格，不能留空白）

對每個既有機制回答：這張卡打到它、或它打到這張卡，會怎樣？

| 機制 | 要回答的問題 |
| --- | --- |
| ABSORB／MIRROR／DECOY | 反制優先序（MIRROR → DECOY → ABSORB）下是否會被吃掉、反射、無效？施法者退不退能量？ |
| CLEANSE | 能不能被清掉？清掉後有沒有 16 步免疫？ |
| 控制上限與免疫 | 同一目標同時最多 1 個控制；結束後 16 步免疫；本卡算不算進去？ |
| TIMESTOP／OVERDRIVE／DOUBLE／FLOW | 計分類效果是否影響這張卡的數字（例：竊分以最終得分計）？ |
| FOG／LOCK／FAKE／REVERSE／SKIM／STEAL | 逐一寫出疊加或抵抗結果 |
| 共鳴、連線、疊層 | 會不會改連擊、疊層、共鳴資格？ |

每一格都要有對應的 Node 測試（`tests/new-cards.test.mjs` 是範本）。

## 三、這個專案的硬性限制

- **不看比分**：任何效果不得依分數領先或落後而變（NOVA 不加追趕機制）。
- **鏡像牌堆不變**：新卡只改「看到的樣子／計分」，不改雙方共用的牌堆（`deck.cardAt`）。
- **確定性**：新增的亂數一律用 `erng(kind, a, b)` 衍生，不用 `Math.random`（表演用途除外）。
- **file:// 必須可玩**：不引入打包工具或需要伺服器的依賴。
- **規則寫在引擎，不寫在 `index.html`**：`src/engine/match.js`，畫面只吃事件。
- **多人預備**：不要寫死「對手＝NOVA＝`to === 1`」；目標用 `1 - me`／`sides[to]`，並確認人類對人類時也成立（W8 已有雙人局）。
- **不做數值成長的影響**：雙人與標準配裝不套用卡牌等級；新卡的等級效果（W10b `BA.cardEffect`）要有預設值。

## 四、NOVA

- NOVA 持有嗎？（預設：只持有干擾卡，不持有反制卡。）
- 抽法放在 `novaAi.js` 的 `nova-cast` 流：**改抽法會讓 golden 的 NOVA 落牌改變**，要預告需重錄。
- 對 NOVA 的效果要寫出數值（例：命中 ×0.75、誤拍 +0.1、共鳴 ×0.7），並同步 `playerAi.js` 的模擬假設。

## 五、驗證與影響範圍

- **golden**：哪些 `tests/fixtures/match-golden-*.json` 會變？（一定要列。）重錄要獨立提交、附逐檔差異（`docs/acceptance-reports/`）。`music-golden` 應不變。
- **sim**：怎麼驗收？`balance-check` 的目標（full／none ±3），新卡用 `--player-cards smart`。
- **UI／演出**：卡面（`src/art.js`）、說明文字、狀態標籤、飄字、預告；`hexPhysics.js` 演出；**減少動態模式**的替代；`docs/design/feedback-matrix.md` 要加的事件。
- **文件**：`acceptance-tests.md` 試玩項目、`handoff` 施工紀錄、README。

## 回報格式

```
# 設計審查：<卡名／文件>（<日期>）
結論：APPROVED｜NEEDS REVISION｜MAJOR REVISION NEEDED｜NOT ASSESSED
阻擋項（必須改）：…
建議（可延後）：…
互動表缺格：…
golden／sim 影響：…
工作量估計：S｜M｜L｜XL（含測試與演出）
待製作人裁決（Q-X 編號建議）：…
```

- 資料不足以審（例如沒有費用、沒有互動表）→ **NOT ASSESSED**，列出缺什麼，不要給 APPROVED。
- 新增的待裁決問題請沿用 guidance 的 Q 編號格式，並附「建議」欄，方便製作人逐項同意。
