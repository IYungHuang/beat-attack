# W10a golden 差異紀錄

## 重錄 1（步驟 3：卡表新增 4 張）
原因：`drawOptions` 的卡池多了 CLEANSE/DECOY/REVERSE/SKIM，同一 rng 序列抽出的掉卡名稱改變。
逐 fixture 檢查：除 `final.runDrops` 外**全部逐位元相同**（音訊呼叫、事件、分數、能量）。music-golden 未變，不重錄。

| fixture | runDrops 前 → 後 |
|---|---|
| full | FAKE → DECOY |
| night | （無）→（無），檔案不變 |
| overclock | ABSORB,FAKE,FORCELINK,LOCK,LOCK,TIMESTOP,ABSORB,OVERDRIVE → MIRROR,CLEANSE,ABSORB,REVERSE,REVERSE,ABSORB,MIRROR,FOG |
| deck-tempo | FAKE → DECOY |
| deck-counter | 同 overclock |
| deck-fake | TIMESTOP,FAKE,TIMESTOP,OVERDRIVE → ABSORB,DECOY,ABSORB,FOG |
| deck-mix | FAKE,FOG,ABSORB → DECOY,STEAL,GLITCHSIGHT |
