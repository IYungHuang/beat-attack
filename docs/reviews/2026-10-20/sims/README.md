# 2026-10-20 檢視用模擬腳本

評審過程中的一次性腳本，保存下來以便重現報告數字。**不是正式工具**：`sim2.mjs`／`sim3.mjs` 是 `tools/sim-nova.mjs` 的修改副本（`sim3` 加入玩家使用 OVERDRIVE 的情境），規則同樣是複製品，引擎抽出後應以引擎版取代。

在本資料夾執行：

```
node sim2.mjs full --mirror --human --runs 300     # 疊層／最大連擊分佈、NOVA 共鳴分佔比
node sim3.mjs full --mirror --human --runs 300     # OVERDRIVE 支配性試算
node layer.mjs                                      # 疊層門檻 × 失誤退層規則（簡化蒙地卡羅）
node econ.mjs ; node evo.mjs ; node collect.mjs     # 金幣經濟、演化、收齊卡庫場數估算
```
