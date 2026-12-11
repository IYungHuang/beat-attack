# 施工排程與交接（Construction Handoff）

> 這份文件是 2026-10 起這一輪施工的**唯一進度來源**。新接手者請先讀 [handoff-successor.md](handoff-successor.md)。每個工作包完成並通過覆核後，由該工作包的分支在合併前更新本文件的「進度」與「施工紀錄」。
> 建立：2026-10-21 · 主線：`main`（`feature/3d-scene-overhaul` 已於 PR #16 合併回 `main`，之後一律以 `main` 為基準）
> 背景文件：[docs/reviews/2026-10-20/00-pm-report.md](reviews/2026-10-20/00-pm-report.md)（以下簡稱「報告」）、[docs/HANDOFF.md](HANDOFF.md)（專案總交接，部分內容已過時，於 W4 更新）

---

## 1. 角色與流程

| 角色 | 由誰擔任 | 職責 |
| --- | --- | --- |
| 製作人 | Yung | 裁決、試玩、提供分軌與音樂素材 |
| PM | Claude（主工作階段） | 排程、派工、整合、更新本文件、開 PR |
| Advisor／Reviewer | 資深工程師 agent（Opus） | 施工前審閱方案；施工中回答問題；施工後覆核（程式、測試、風險） |
| 施工工程師 | 工程 agent（Sonnet） | 在工作包分支上實作、測試、提交；遇到問題先問 Advisor |

**每個工作包的流程**

1. PM 從最新 `main` 開分支（名稱見 §3），派工給施工工程師，附上本文件對應段落。
2. 施工工程師實作；不確定的設計問題先詢問 Advisor，Advisor 的回覆寫進該工作包的「施工紀錄」。
3. 施工工程師自測：`npm test`，加上該工作包列出的瀏覽器測試，結果貼在報告中。
4. Advisor 覆核 diff：以讀程式與檢查邏輯為主，只重跑新增的測試與 1–2 支關鍵測試（不整套重跑）。結論為「通過」或「需修改（附清單）」。需修改就回到第 2 步；修正很小時由 PM 直接核對差異與重跑相關測試，不再整輪覆核。
5. 通過後，在同一分支更新本文件 §3 的狀態與 §5 的施工紀錄，推送並開 PR 到 `main`。
6. **PM 直接合併 PR，並通知製作人進行測試**；驗收步驟寫在 [acceptance-tests.md](acceptance-tests.md)（每個工作包合併時，PM 在其 §C 追加該工作包的驗收項目）。

**規則**
- 一個工作包一條分支、一個 PR；不在別的工作包分支上疊加。
- 不改動與工作包無關的檔案；發現其他問題記到 §6「待辦池」。
- **數值校正規則（W10e，製作人 2026-10-24 同意，一律照做）**：① 模擬玩家參數一律來自真人回放（`.bareplay`），更新時附回放與擬合紀錄；不得拿未驗證的機器人模型當平衡依據。② 校正看 `tools/sim-suite.mjs` 的全部曲目中位數，不只看 full。③ 只在工作包結束時校正一次，中途只回報 sim 變化。④ 中位數在目標 ±5 內就不動。⑤ 用真人回放驗證模型前，不新增調整參數（例如逐曲係數）。詳見 `docs/construction/w10e-guidance.md` §3。
- 不跳過、不停用測試；改到音樂引擎時 `tests/browser/music-golden.mjs` 必須通過（或在紀錄中說明為何更新黃金檔）。
- 規則類改動（會改變玩法判定的）只在 W6 引擎抽出時做；W1–W4 只動資料、設定與播放層。

---

## 2. 已定案事項（2026-10-20，製作人同意報告 §6 的 PM 建議）

| # | 事項 | 定案 | 落在哪個工作包 |
| --- | --- | --- | --- |
| D1 | 疊層 | 門檻改 [2,4,6,9,13]；失誤**退 1 層**（STEAL 退 2 層），疊層計量與計分連擊分開。**推翻 HANDOFF §7 的「失誤全部淡出」** | 門檻：W4；退層規則：W6 |
| D2 | NOVA 難度目標 | easy、normal 放寬（easy cast 0.08；normal skill 0.47）；hard、hell 維持勝率約 40／20%。**W4 修訂**：easy skill 由 0.38 改為 0.44（三項同降後校正玩家 97%；依 Easy 保底規則以弱新手 60–70% 為優先），hard skill 0.56→0.59 以維持約 40% | W4 |
| D3 | 本地雙人第一版 | A 型分割畫面對決；B 型同桌搶拍排第二版 | W8 |
| D4 | 分割方向 | 左右、上下都做原型；桌機預設左右，平板預設上下 | W8 |
| D5 | 線上權威 | 輸入權威＋伺服器即時跑引擎＋結束時重播驗證；排位房延後 | W9 |
| D6 | 玩家干擾卡 | PvE 不限段落；NOVA 在非攻防段以一半機率施法，由 sim 校正 | W6 |
| D7 | 先後順序 | 純資料／設定先做；規則類改動等引擎抽出時一起做 | 全部 |
| D8 | 成長循環長度 | 目標 25–35 場收齊 | W10 |
| D9 | 後端 | 原型自架 Node＋ws；上架前再決定 | W9 |
| D10 | FORCELINK | 接受確定性改造後變弱，以補連線段與 400 ms 寬限補償，W6 後重驗 | W6 |
| D11 | 試玩 | 製作人安排 5–8 人 | W5 |
| D12 | 音樂 | mp3 曲改走**分軌疊層**，分軌由製作人提供；mp3 曲不再疊合成層 | W7 |
| D14 | 星級與密度（W2 驗收） | tempest 由 ★5 下修為 ★4，作為 ★4 密度基準；W3 依 §4 W3 的密度帶編排，★5（redline）須高於 ★4；`--link-quiet`（連線段隔小節留白）為 W3 預設 | W2、W3 |
| D13 | 共識項（報告 §2） | 共鳴 400 ms 寬限、OVERDRIVE ×1.5／30／16 步且不加牌、DOUBLE 改計分型、TIMESTOP 改凍結自己、Perfect 不收緊、NOVA 保留規則修正、牌堆確定性、線上 A 型、多人干擾規則、金幣公式 | OVERDRIVE 數值與金幣：W4；其餘規則：W6 |

---

## 3. 施工排程與進度

狀態：⬜ 未開始 · 🔧 施工中 · 🔍 覆核中 · ✅ 完成（已合併） · ⏸ 等待外部條件

| # | 工作包 | 分支 | 依賴 | 估計 | 狀態 |
| --- | --- | --- | --- | --- | --- |
| W0 | 評審文件合併 | `claude/code-architecture-flutter-review-4dmpij` | — | — | ✅ |
| W1 | mp3 改用 AudioBuffer 播放 | `fix/audio-buffer-playback` | — | 1–2 天 | ✅ |
| W2 | tempest 重新對拍（樣板）＋起音分析工具 | `chart/tempest-resync` | W1 | 2–3 天 | ✅（試聽通過，難度下修 ★4） |
| W3 | 其餘 7 首 mp3 曲重新對拍 | `chart/resync-<id>`（每首一條） | W2 | 每首 0.5–1 天 | ✅ 7/7（全部驗收通過，見 [驗收報告](acceptance-reports/w3-all-charts-resync.md)） |
| W4 | 數值急救（純資料／設定）＋過時文件 | `balance/m1-data` | — | 約 1 週 | ✅ |
| W5 | 試玩 #1 | — | W1–W4 | 1 週 | ⏸ 製作人安排 |
| W6 | 引擎抽出＋規則類改動 | 子包各一條分支（見 §4 W6） | W1、W4 | 3–4 週 | ✅ W6a～W6f 全部合併：W6a ✅；W6b ✅；W6c ✅；W6d ✅；W6e1 ✅（#47）；W6e2 ✅（#48）；W6f ✅（#49） |
| W7 | 分軌疊層 | `feat/w7-stem-layers`（指引 `docs/construction/w7-guidance.md`，驗收 W7） | W6、分軌素材 | 待估 | 🔧 骨架與漸進曲線完成；紅線脈衝改用 167 秒完整版與分軌、echo、shells、goal、tempest 接上分軌、新增 kiminokoe、haneul、yaiba、revenger、energetic，封面改用原曲圖，待製作人試聽（2026-11-04）：`stem-layers`、`match-golden`、`music-golden`、`track-buffer`、`redline` 等通過，全套瀏覽器測試未跑；不動引擎規則；redline 舊回放可能對不上新譜面（未驗證）。abyssal、equator、neural 製作人決定不做分軌；落牌打擊音效未做 |
| W8 | 本地雙人（A 型） | `ccr-fa3a2a90-roglj0`（原定 `feat/local-2p`） | W6 | 2–3 週 | ✅ #56／#58／#60 已合併；實體鍵盤、手把、平板、Android 待人工驗證 |
| W9 | 線上 2–4 人（A 型） | `feat/online-mp`（W9a `feat/w9a-n-player-engine`；W9b `feat/w9b-lan-prototype`） | W6、W8 | 5–7 週 | 🔧 W9a ✅ #62／#65（引擎支援 3–4 個人類 side＋目標規則）；W9b 區網原型指引 ✅ #63，Q-L1–Q-L5 已定，**步驟 0 ✅ #65，步驟 1 ✅ #67（伺服器骨架），步驟 2 ✅ #68（模擬迴圈），步驟 3 ✅ #69（機器人客戶端），步驟 4 ✅ #70（延遲注入），步驟 5 ✅ #71（對時），步驟 6 ✅ #72（net.js＋客戶端副本＋一致性量測），步驟 7 ✅ #73（瀏覽器整合），步驟 8 ✅（區網試玩包），**程式面完成**；伺服器加固 ✅ #96（2026-10-28 合併，`dcdd535`：靜態檔白名單、正式環境不寫可下載紀錄、report／input 資源上限）；**下一步＝真機試玩** |
| W10a | 新卡第一批：淨化、反轉、誘餌、竊分＋物理演出 | `feat/w10a-cards` | W6d、W6e1、W6e2 | 待估 | ✅ #50；W10a2 ✅ #51 |
| W10b | 卡牌升級／進化、重複卡用途、金幣經濟、出戰格數、PvE 小幅數值成長、星級與解鎖 | `feat/w10b-progression` | W10a、W5 | 待估 | ✅ #53（星級解鎖與卡片合成延後，需多難度編曲；W5 試玩數據仍待收集） |
| W10c | 天賦樹、天梯與段位、賽季規則、每日挑戰、回放分享 | 拆成 W10c1～c6（`docs/construction/w10c-guidance.md`） | W8（回放／每日挑戰可隨 W9） | c1～c3 約 7～10 人日【推測】 | 🔧 指引 #81（Q-M1～Q-M6 照建議）；**c1 ✅ #82（單人局固定格點＋回放紀錄＋無頭重播）、c2 ✅ #83（回放網址分享＋觀看）、c3 ✅ #84（每日挑戰，本機紀錄）**；c5 骨架 ✅ #87（三條路線 15 個節點＋引擎掛鉤，只在對 NOVA 時生效，全 0 時逐位元不變；數值待 W5 試玩），sim `--talent` 試算 ✅ #89；c4 排行榜等線上伺服器，c6 天梯等 W9 線上 |
| W10e | 參考玩家（真人回放擬合）與 NOVA 一次性校正 | `feat/w10e-reference-player` | W10d | S～M【推測】 | ✅ **#102 已合併**（2026-10-24，`7028b4d`；指引 `docs/construction/w10e-guidance.md`）；曲目差距等 redline／overclock 回放 |
| W10d | 卡牌平衡第一批：TIMESTOP、LOCK、FOG | `feat/w10d-card-balance` | W10a、W10b、#90／#91 模擬器修正 | S～M 共 6 步【推測】 | ✅ **#95 已合併**（2026-10-24；6 步 commit `f3bab12`、`41b0d0b`／`a918c3f`、`01d7e56`、`a16319e`／`aa1a934`＋修正 `17ee4d4`、`498de6d`、`21ce709`）；`npm test` 364/364、golden 全過。Q-N7～Q-N10 待裁決（Q-N8 先照建議接受） |
| W11 | 寵物助手第一批：流明（解除型） | `feat/w11-pet-assistant` | W10a、W10b、W10e | S～M 共 5 步【推測】 | ✅ **#105 已合併**（2026-10-28，`57462f0`，與 W12 同一個 PR）；`npm test` 383/383、golden 10/10、sim 校正 normal +2.4 pp；真機手感仍待製作人試玩 |
| W12 | 寵物系統第二批：發現、收藏、第二隻、養成、美術 | `feat/w11-pet-assistant`（延續） | W11 | 待估 | ✅ **#105 已合併**（2026-10-28，`57462f0`）：W12a 解鎖／揭示 ✅、W12b 收藏＋宵 ✅（`npm test` 391/391、golden 11/11）、W12c 羈絆 ✅（`npm test` 398/398、`pet-bond` PASS、golden 11/11、宵基礎 18→16）；W12d Blender 美術 ✅（`pet-art` 桌機＋手機 PASS、`npm test` 398/398、golden 11/11）；指引 `docs/construction/w12-guidance.md` |
| W13 | 寵物生效演出（流明光束打碎控制、宵抽 NOVA 能量）與升級演出 | `docs/w13-pet-vfx`（PR #106，指引＋施工同一分支） | W12（W12d 3D 圖騰）、W10a hexPhysics | W13a 3～4、W13b 1～1.5 人日【推測】 | ✅ **#106 已合併**（2026-10-28，`50159bb`）：Q-P22～Q-P47 全部裁決（照建議）；W13a ✅、W13b ✅；W14 只含設計；指引 `docs/construction/w13-guidance.md` |
| W14 | 寵物形態（每階段）、Lv3 目標任務＋材料、特殊奧義 | `feat/w14a-pet-forms`（#109）、`feat/w14d-pet-showcase`（#110）；W14b／c 待開 | W13、B6（已合併） | 6.5～9 人日【推測】 | 🔧 **W14a ✅ #109（`cae92c0`）、W14d ✅ #110（`77eb391`）**；**W14c 奧義重新設計已定案（2026-11-01，`docs/design/w14c-pet-ult-design.md`）**：四隻寵物各一招、集滿計量才能放、一場一次、R／T 鍵、演出那一小節雙方停發、Lv3 直接解鎖；W14b 材料／試煉暫不施工；W14c 影響平衡，必跑 sim |
| B6 | 存檔篡改判定與懲罰（🤡）修正：演出外洩、checksum v2（`_ckv: 2`）、懲罰語意 | `docs/b6-save-tamper` | — | 2～3.25 人日【推測】 | ✅ **#107 已合併**（2026-10-28，`b817a33`）：Q-S1～Q-S11 方案 B；`src/saveguard.js`、🎭 說明＋重置存檔、移除小丑與偷錢；R1～R8 回歸；施工紀錄 [b6-guidance.md](construction/b6-guidance.md) §10 |
| B7 | 重開／退出後開場追趕多步；寵物裝備快速雙擊 SFX 疊音 | `fix/audio-restart-catchup-sfx-overlap` | — | — | ✅ **#111 已合併**（2026-10-28，`7037aff`）：① 已修（`guardLead()`＋第 0 步才起播音軌）；② 無法重現，只留限音護欄；見 [backlog.md](backlog.md) B7 |
| W15 | 新手難度曲線：曲目星級自動計算（D14 密度帶）、新手推薦、新存檔預設 easy、流明提早 | `feat/w15-difficulty-curve`（指引 `docs/construction/w15-guidance.md`） | W10e、W12 | W15a／b 2～3 人日、W15c 2～3 人日【推測】 | ✅ **#112 已合併**（2026-10-28，`d178d79`）：W15a ✅、W15b ✅；W15c（譜面／平衡）⏸ 等 PM 確認與 3～5 份真人新手回放 |
| W16 | 卡池擴充（6 張新卡）、卡牌融合、寵物疊加、連打 | `docs/w16-cards-fusion-pets-streams`（PR #115）／W16c `docs/w16c-pets-2slot`（PR #120） | W15、W10b | W16a M、W16c M、W16b L【推測】 | ✅ **W16a #115 已合併**（2026-10-29，`1eecc98`）：6 張卡、`npm test` 455/455、golden 只差 `runDrops`；後續 #116 補 `NOISE.novaHarm`、#117 雜訊降為 20 費。🔧 **W16c 施工完成，PR #120 待驗收**（2 格＋`REND`／`SCORCH`、`npm test` 473/473、golden 11/11、`pet-*` 全過）；W16b 待施工；W16d 暫緩（backlog N11） |
| W17 | 霧化（FOG）加強：數字與圖騰不可辨識、靜態霧層、`novaHit` 0.70 | `docs/fog-visibility`（PR #118，指引＋施工同一分支） | W16a | 0.5～1 人日【推測】 | ✅ **#118 已合併**（2026-10-29，`b7845bc`）：`npm test` 455/455、`fog-visibility` PASS、golden 逐位元不變；指引 `docs/construction/fog-guidance.md`；文件一致性由 #119 補齊 |

| W20 | 甩牌（FLICK）：目標牌帶方向、拍中後甩、甩對用牌背蓋住對手那一軌 | `feat/w20-flick`（設計 `docs/design/flick-card-design.md`、指引 `docs/construction/w20-guidance.md`） | W14c | 約 1 週【推測】 | ✅ **#146 已合併**（2026-11-02）：拍中才彈扇形、0.875 秒選方向；玩家 50%／NOVA 25～45%；牌背等該拍的牌才蓋；NOVA 甩的機率減半；`npm test` 739/739；sim 會甩 82.2／53.7／25.4／9.3、不甩 79.8／48.5／22.4／6.7。待製作人試玩手感；曲尾偶發 classList pageerror 未重現 |
| W20b | 拍過的牌留記號：拍中沉下變淡＋綠勾、太慢灰勾、拍錯灰階＋紅叉 | `feat/slapped-mark`（驗收 `docs/acceptance-tests.md` W20b） | W20 | 半天 | ✅ 製作人 2026-11-02 選 A；`tests/browser/slapped-mark.mjs`；三主題截圖確認數字可讀；縮小後露出牌堆邊（像按進牌堆），待試玩決定是否保留 |
| W21a | 畫面對拍：牌在聽到拍子時落定＋落地光圈、地板每拍亮光（小節第一拍更亮），都扣輸出延遲 | `feat/beat-visual`（驗收 `docs/acceptance-tests.md` W21a） | — | 半天 | 🔍 待製作人試玩；之後再談 B 踩拍加分（改計分，需 sim）。perf-retina whiteStart 在 main 本來就偶發超標（main 實測 183 ms），非本分支造成；後續：半速曲 redline／goal／tempest／neural 標 `feel: 2`（每兩拍脈動）；製作人 A/B 試聽選定 offset abyssal -0.032、equator 0.166、neural -0.046；echo 實為 180 BPM，重寫譜面 132 小節 279 張（★3 1.59 牌/秒），sim echo 97.8／79.7／47.9／17.8（舊譜 93.3／66.3／32.8／8.2，變簡單；全曲中位數 82.0／52.2／27.5／10.8 在目標內未調） |
| W22 | 換位牌分級：NOVA 難度與曲子星級取較簡單的；0＝不出、1＝只換相鄰、2＝任何一軌；換位 3 小節後自動換回（不預告）；NOVA 反轉不受影響 | `feat/swap-tier`（驗收 `docs/acceptance-tests.md` W22） | — | 1 天 | 🔍 施工完成待試玩（2026-11-03）；sim 中位數 81.0／52.2／27.5／8.8（main 82.0／52.2／27.5／8.8；模擬玩家不受換位影響，只差在等級 0 換位牌改連線）；線上對戰未套用（伺服器牌堆另做）。設定頁難度說明與新手教學另開分支（製作人） |
| W23 | 節奏模式正式化：所有模式預設（教學除外）規律發牌、踩拍 ON BEAT、律動倍率、長按、FEVER；律動分進總分；NOVA 依難度踩拍 | `feat/w23-rhythm`（設計 `docs/design/w23-rhythm-mode.md`、指引 `docs/construction/w23-guidance.md`、驗收 W23） | W21a、#149 原型 | 1 天 | 🔍 施工完成待試玩（2026-11-03）；`npm test` 758/758、golden 既有逐位元不變＋`deck-rhythm`、`rhythm-mode.mjs`、lan-mp 通過。**平衡未校正**：sim 中位數依模擬玩家踩拍率（【推測】）—0%：70.8／43.8／14.5／3.4；25%：84.3／59.1／26.9／8.0；50%：93.7／74.9／43.7／17.4（舊玩法 81.0／52.2／27.5／10.8 不變）。需製作人真人 `.bareplay` 量出 ON BEAT 率與長按成功率後校正 NOVA 表與 sim。**校正（同日，製作人指定踩拍 40%）**：長按牌 20%→30%；NOVA 踩拍 .6／.85／.85／.85、長按 .55／.75／.8／.9；sim-suite（2000 場，模擬玩家 0.4／0.4）82.7／52.0／25.9／8.2，四難度在目標內；`deck-rhythm` golden 重擷（只此一檔）。**三種玩家 agent 試玩後（同日）**：被霧化／煙霧／甩牌牌背遮住的牌漏拍不打斷玩家連續次數；NOVA 漏拍不打斷 NOVA 連續次數（之前 NOVA 進不了 FEVER）；NOVA 表重校 .5／.7／.7／.75、長按 .5／.7／.75／.85，sim 83.9／50.5／26.2／7.4。干擾卡實測（sim，smart 玩家 FOG＋LOCK vs 不用卡，500 場）：節奏模式 normal +6.2、hard +5.2；舊玩法 +0.8、0——干擾卡在節奏模式沒變弱，不調整 |
| W23b | 長按溫度計即時 3D（three.js）＋試玩回饋修正 | `feat/w23b-thermo-3d`（設計 `docs/design/w23b-thermo-3d.md`） | W23（#151） | 1 天 | 🔍 施工完成待試玩（2026-11-03）：溫度計與碎片改即時 3D（跟著牌角度、BA_GPU=1 每幀中位 0.4 ms）、跟著牌淡出；輪流 v2（4 軌第三軌不再沒牌、保底目標不再擠同一軌）；甩牌蓋牌 600／900→1000／1500 ms【推測】；NOVA 普通踩拍／長按 .7→.6；sim 77.2／49.8／21.9／7.1；`npm test` 763/763、golden 只有 `deck-rhythm` 重擷 |
| W23c | 節奏模式 v3：每輪洗牌、段落節奏（副歌切分）、4 星以上前奏隨機法則 | `feat/w23c-deal-variety`（從 W23b 分出；設計 `docs/design/w23-rhythm-mode.md` §2.1） | W23b | 0.5 天 | 🔍 施工完成待試玩（2026-11-03）：`npm test` 767/767、golden 只有 `deck-rhythm` 重擷、舊回放 v1／v2 逐位元不變；NOVA 普通 .6→.72；sim 84.3／51.8／27.6／10.0 |
| W24 | 新手教學與設定頁：教學改節奏模式重寫（教學 1、2 各 6 步）、教學後選難度＋延遲校正、少見機制三段式（對戰中一行提示 → 結算示範＋練習 → 機制圖鑑）、一直出錯重提、結算依輸贏建議升降難度或延遲校正、設定頁難度卡片 | `feat/w24-onboarding`（設計 `docs/design/w24-onboarding-settings.md`、指引 `docs/construction/w24-guidance.md`、驗收 W24） | W23c | 1 天 | 🔍 施工完成待試玩（2026-11-03）：`npm test` 774 項（`server-replica` 在全套負載下偶發失敗、單獨重跑通過，main 上既有）、match／music golden 逐位元不變；不動引擎規則與平衡。待製作人試玩手感：驗收 W24 #16 的【推測】數字；場景、寵物、奧義只有說明（沒有示範與練習）；能力卡、甩牌、陷阱沒有「看示範」 |
| W25 | 霓虹主選單改 1982 預算街景：Blender 街景（`neon-street.webp`）、3D 全息錦鯉／膠囊／半人半機械半身像（`assets/models/holo-props.js`）、女體 ↔ 看板＋半身像輪播、九宮格開關機、掃描成形、顆粒 | `feat/w25-neon-1982`（驗收 W25） | W23c | 2 天 | 🔍 已合併待試玩（2026-11-04）：`npm test` 774/774；`center-cycle`、`holo-ad`、主題切換、效能預熱通過；不動引擎規則。**擱置（製作人）**：想找回舊版運鏡感，建議烘焙光影的真 3D 街區，先試作一段；別主動開工。Blender 原始檔未入庫 |
| W25b | 霓虹街景車流與行人（`src/streetLife.js`）；街景模式鏡頭固定在算圖位置（修人腳浮到招牌上）；看板底板邊緣改數位破損 | `feat/w25b-street-life`（驗收 W25b） | W25 | 0.5 天 | 🔍 已合併待試玩（2026-11-04）：`npm test` 780/780；`street-life`、`center-cycle` 等通過；不動引擎規則。`perf-retina` 的 `throughput` 在這台機器未達 300 fps（W25 之前 240、main 280），只量對局，車流不在對局畫，未再查原因 |
| W25c | 霓虹中央全息由遠而近：女體與半身像輪流六次一次比一次近，最近時半身像盯著玩家、撕裂後回到最遠（`src/holoApproach.js`） | `feat/w25c-holo-approach`（驗收 W25c） | W25b | 0.5 天 | 🔍 待製作人試玩（2026-11-04）：`npm test` 789/789；`holo-approach`、`center-cycle`、`street-life`、`holo-ad`、`perf-retina bgWarm` 通過，全套瀏覽器測試未跑；不動引擎規則。Retina 解除幀率上限量到：女體最遠 140 fps、半身像 510 公尺 116、最近 106，最近距離會低於 120Hz |
| W26a | 大牌演出接進真實對局：23 張霓虹教廷大牌從牌後翻出、縮小飛到左上角；攻擊牌飛向對手、紅框小牌停到效果結束；常駐牌固定左上角（`src/arcana.js`、`assets/art/arcana/`；施工指引 `docs/construction/w26a-guidance.md`）。純畫面，規則不動 | `feat/w26a-arcana-match`（驗收 W26a） | W25c | 0.5 天 | 🔍 待製作人試玩（2026-11-05） |
| W26b | 卡片頁換大牌（卡庫牌牆＋右側說明、看大圖、三選一、商城牌包）；牌名統一為大牌名（效果狀態維持描述詞）；對局功能牌區 89→48px；修 `body` 8px 邊距切到底部（施工指引 `docs/construction/w26b-guidance.md`；依賴 W26a） | `feat/w26b-card-page`（驗收 W26b） | W26a | 0.5 天 | 🔍 待製作人試玩（2026-11-05） |
| W26c | 牌桌化：拿掉 footer、手牌、機械聖心（三維模型＋原圖投影）、按下放電到牌面、心電圖窄條、法則印在桌上；手機先維持窄條（施工指引 `docs/construction/w26c-guidance.md`） | `feat/w26c-no-footer`（驗收 W26c） | W26b | 1 天 | 🔍 待製作人試玩（2026-11-05） |
| W27 | 發行前修補：專案授權改保留所有權利（`LICENSE`、`UNLICENSED`）、聖心列入素材授權、戰術圖解判定秒數改取 `CONFIG.judge`、修 `card-art` 測試 | `fix/w27-release-prep` | — | 1 天 | ✅ 已合併 |
| W28a | 地球（躁動）牌面：構成主義反叛海報被駭客劫持；23 張換地球版，翻牌壓暗，常駐牌開局與按下都翻牌（三主題）；躁動換地球心臟；心臟縮小並隨拍跳動、共鳴時加速，心電圖依最近得分速度變高變密（三主題）（`assets/art/arcana-earth/`；施工指引 `docs/construction/w28a-guidance.md`）。純畫面，規則不動 | `feat/w28a-earth-arcana`（驗收 W28a） | W27 | 視生圖進度 | ✅ 已合併 #168；待製作人試玩、牌圖授權待確認 |
| W29 | 第四欄只放常駐牌，修卡片 undefined 與補地球任務單第四格；對戰 NOVA 時它帶同一張弱化版（`docs/construction/w29-guidance.md`）。數值【推測】，待真人回放校正 | `feat/w29-passive-slot-v2`（驗收 W29） | W27 | 0.5 天 | ✅ 已合併 `main`；待製作人試玩手感 |
| W30 | 開場遠鏡頭：奇點、光絲爆發、即時 3D 太陽系（真實軌道、月相、抬高鏡頭）、選天體飛入並以馬賽克切到陣營場景，開場循環音樂（`src/cosmos.js`；設計稿 `docs/design/w30-faction-base-design.md`）。陣營據點、故事模式、地球用語未做。純畫面，規則不動 | `feat/w30-faction-base` | W28 | — | ✅ 開場已合併；待製作人試玩，下一步地球海報牆 |
| W31 | 地球首頁海報牆：撕邊海報、地球用語、拿掉說明文字與假狀態列；海報是 3D 紙，隨風隨機掀起、偶爾被駭（`src/posterWall.js`；提示詞在 `docs/design/arcana-deck.md`）。其他畫面的舊用語、手機版、故事模式未做。純畫面，規則不動 | `feat/w31-earth-wall` | W30 | — | ✅ 已合併；待製作人試玩 |
| W32 | 故事海報「線索」上牆並重排；海報字改成破損的舊印刷。故事模式還沒做，點線索沒有反應，給人試玩前要藏回去或處理（`docs/design/w30-faction-base-design.md`）。純畫面，規則不動 | `feat/w32-story-poster` | W31 | — | ✅ 已合併；待製作人試玩 |
| W33 | 多國語言基礎架構：`src/i18n.js`、四語翻譯表、設定頁語言頁（`?i18n=1` 才看得到）、語言存檔、字型切換。文字定稿後才整批翻譯（`docs/construction/w33-guidance.md`） | 已合併；翻譯待文字定稿 |
| W34 | 開場全景細修：銀河與星雲烘天空盒、月面烘地形、月球穹頂基地與戴森環模組用 Blender 程序建模（`tools/build-cosmos-models.py`）、影子與月食用真實張角。飛入 2.8 秒、馬賽克延後、環改從內側飛近。遠景打開時連靜謐主題背景（`bgWhite`）一起暫停，修掉從月球回來後的飛入卡頓。已合併 #174；授權（作者、CC BY 4.0？）待確認。 |
| W34b | 遠景↔近景切場景不卡：奇點等待時先備好三個主題（編譯著色器、霓虹全息、靜謐場景、海報牆、牌桌特效），沒備好就心跳加快蓄力、在下一拍爆開；主題圖每個主題只畫一次、顯示卡各留一份；轉場畫面改非同步讀回（顯示卡先縮一半），等待時停在最粗馬賽克。修掉轉場先露出上一個陣營（暫停中截圖沒先更新）與切主題時背景提早恢復。最長一幀 0.2～0.3 s → 0.03～0.09 s。全景約 4 秒後偶有兩幀 40 ms 未查。已合併 #175。 |
| W35 | 地球選歌「翻舊單」：一條下垂的繩子，每首歌是舊檔案頁＋照片，用曬衣夾夾在繩上（上角下垂、單擺慣性、繩子彈、微風，減少動態時不擺）；下方舊木桌，按鈕換成桌上物件（橡皮章＝接單、收音機＝聽整首、旋鈕＝試聽開關、檔案盒＝收工），各貼紙膠帶手寫標籤。只在躁動主題；霓虹／靜謐維持 3D 輪播。素材 `assets/art/earth-desk/`（製作人生成），提示詞 `docs/design/earth-desk-prompts.md`；測試 `tests/browser/songselect-earth.mjs`。已合併 #176。 |
| W36 | 地球出發前準備「任務單」：俯視桌面上攤著蓋過章的舊表單（上框案號＋曲名、表格是三項目標、下方三格是 Q／W／E），點桌上的牌夾到格子、點夾著的牌放回；牌的說明是打字便條，搭檔照片在拍立得裡；開工＝卡帶機（Enter）、收工＝檔案盒（Esc，所有主題都有）。修掉舊存檔殘留已移除牌 id 時任務單打不開。只在躁動主題；card-page／card-art／full-flow／redline 改在霓虹跑一般牌牆。測試 `tests/browser/build-earth.mjs`。已合併 #177。 |
| W36b | 任務單桌面整理：開工／收工移到右側自己一欄，檔案盒照實物放大（約卡帶機兩倍）擺右下角、部分出畫面；散牌區固定高度內捲動，1280 寬也放得下一排 4 張；搭檔卡改拍立得在左。天賦樹入口改成桌上的舊筆記本「心得」（有天賦點數才出現；其他主題照舊「天賦樹」）。天賦效果仍為 0，天賦頁改筆記本內頁待天賦定案後做。測試 `tests/browser/build-earth.mjs`。已合併 #178。 |
| W37 | 地球結算「結案」：接單那張任務單回到桌上（案號＋曲名、目標紅筆打勾、得分／準確／連擊打字、帶上場的牌夾在 Q／W／E、等級章＋勝負章：勝＝結案、負＝退件、平＝懸案【用字待製作人確認】）；成績便條列全部數據；按鈕＝桌上物件（卡帶機＝再來一單、薪水袋＝領報酬、心得筆記本、VHS 監視帶＝分享＋「下載」標籤、「換牌」標籤、檔案盒＝收工）；Enter＝主要按鈕、Esc＝收工（所有主題）。只改 `#results`（雙人、線上、每日、回放各有結算頁，未動）。測試 `tests/browser/results-earth.mjs`。分支 `feat/w37-earth-results`。 |
| W37b | 任務單的能力牌改成「協助人員名冊＋人事卡」：夾板名冊一人一行（大頭照、代號、專長、消耗），電腦版一頁 7 人、翻頁不捲動；點一行放出人事卡，再點或「派他出勤」才夾上，已派的人蓋「已派」；↑↓ 看人、←→ 翻頁、空白鍵派／撤回。心得筆記本放大到約卡帶機大小。手機版仍是散牌（先點開再派）。已知：1280 寬人事卡偏小。同分支。 |
| W37c | 名冊夾板拆成夾板／紙／夾子三層，翻頁改 three.js 3D 紙張捲曲（src/pageCurl.js，可拖紙角；WebGL 不能用時退回 CSS 切條；燈光校準成平放＝原圖顏色）；人事卡大頭照改成貼上去的寫真；搭檔縮成左下小拍立得，點了在人事卡位置攤開搭檔資料；心得筆記本移到拍立得旁；開工改為心電圖監視器＋貼片導線（平線，滑鼠移上去出現心跳，無聲；結果頁的再來一單／下一單同圖、螢幕不亮）；收工箱完整入鏡 |
| W37d | 桌面修飾：沒派人時開工監視器不再半透明（只是螢幕沒訊號）；名冊的字平常也畫在紙面圖上（.ro-print，和 3D 翻頁同一張），翻頁前後字體、字距、墨色一致；翻過去的紙背用預先算好的 roster-sheet-back.webp，3D 落下與留在夾子上的那張看不出交接；紙張捲曲提早掀起、燈光更斜 |
| W38 | 地球「新人報到」：曲終三選一／卡包／首張牌在地球電腦版改成三份應徵者人事卡攤在俯視桌上（照片、代號、專長、消耗、手法；推薦＝黃色便利貼、已有＝藍色「舊識」章）；點了立刻收進卡庫，畫面另複製一份蓋「錄用」往上收走（減少動態不播）；連續錄用時左下紙條記進度。人事卡「升級」改深色布膠帶＋米白大字（原本米色對比差）。驗收：tests/browser/pick-earth.mjs |
| W39 | 信念網的「信物插座」（docs/design/belief-network.md 第 10～11 節）：src/beliefs.js（信念句、陣營清單、三條軸【推測】、信物檔名、信念色、已登記信物 TOKENS）；src/beliefToken.js＋vendor/three-gltf.min.js（tools/build-gltf-loader.mjs 打包）讀 GLB 信物，詳情頁有登記就換成信物（介面同 petArt），沒有照舊圖騰；詳情頁顯示信念句；地球奧義墨色＝信念色；搭檔出手噴剪影（暫用圖騰形狀）。不動規則與數值。驗收：tests/beliefs.test.mjs、tests/browser/belief-token.mjs |
| W40 | 地球「監視帶」（回放頁）：俯視桌面上的監視螢幕（暫用 CSS 外框，錄影機＋映像管素材見 earth-desk-prompts 第 12 項）顯示錄影帶螢幕字（CAM 01、案號曲名、原場分數、NOVA、種子）；錄影帶＝播放（Enter）、旁邊一疊＝換一卷（開檔）、檔案盒＝收工（Esc）；播放結果貼成打字紙條。看回放時對局畫面蓋錄影帶質感（掃描線、▶ PLAY、時間碼）。只改地球外觀。驗收：tests/browser/tape-earth.mjs |
| W40b | 監視帶換上製作人生成的錄影機＋映像管（vcr-top.webp，線材兩端接好）；螢幕字改由 src/crtScreen.js 用 WebGL 畫在弧形映像管上（桶形變形、邊緣變暗、掃描線、玻璃反光），照梯形透視貼上、再用沿玻璃的輪廓（製作人標的藍框為準）裁切；WebGL 不能用就退回 HTML 字。 |
| W41 | 地球「黑市」＝掮客的桌子：兩份封好的牛皮紙人選名單（list-thin／list-thick，製作人生成；薄＝基本包 3 人、厚＝進階包 5 人），價錢鉛筆寫在夾著的紙牌上，錢不夠蓋章；現金沿用薪水袋（不另生錢盒，製作人決定）；買完的結果是打字紙條；檔案盒收工（Esc）。只改地球外觀。驗收：tests/browser/market-earth.mjs |
| W42 | 地球「練手」＝教學錄音帶：兩卷錄音帶（tape-1／tape-2-band，製作人生成）放在舊卡帶錄音機旁，第一卷＝教學 1、第二卷＝教學 2，課名寫在卡帶標籤上、聽完打勾，第二卷沒解鎖時綁橡皮筋；索引卡盒（cardbox-top）＝機制圖鑑；進度改成桌上鉛筆字；檔案盒收工（Esc）。只改地球外觀。驗收：tests/browser/practice-earth.mjs |
| W43 | 手機只做橫放（製作人決定）：觸控手機（短邊 ≤ 500）橫放時把 viewport 寬設成約 1340（高約 620），整頁沿用電腦版排法、由瀏覽器縮小；直拿時蓋「請把手機橫過來」。矮視窗（max-height 700）下任務單、練手、結案的桌上物件重新分配不互相壓。直版不再維護。注意：head 那段小程式結尾刻意不寫成「})();」換行（tests/browser/helpers.mjs 用那串找主程式結尾）。驗收：tests/browser/phone-landscape.mjs；尚未在真機上試 |
| W43b | 手機判斷改用載入時視窗大小、DPR 上限 1 與預設低畫質、桌面蓋住時暫停 3D 背景、PWA manifest 全螢幕、`?perf=1` 效能面板（`src/perfPanel.js`）（`fix/w43b-phone-light`，已合併 #193）。OPPO A6x 瓶頸在多張滿版畫布合成，待接機實測 |
| W44 | Electron 桌面殼打包：`electron/main.js` 本機 127.0.0.1 隨機埠 HTTP 伺服器支援音訊 Range、`package.json` 加入 `electron`／`dist:electron` 支援 macOS dmg 與 Windows nsis，遊戲引擎與規則不動（`feat/w44-electron`，驗收 W44） | ✅ 已合併 `main`；待製作人實機試玩桌機版 |
| W45 | 對局卡頓／圖塊記憶體修復＋開局簡報過場＋右下角半收起手牌：`forbiddenStamp` `willReadFrequently`、3D 心臟預熱、ECG 顏色快取、`thermoFrame` 讀先於寫、7 張閒置滿版畫布＋`#hushVeil` `visibility: hidden`、`drawArc` 去 `shadowBlur`、`.floor` 縮為 `1900×1900`（DPR 2 圖塊記憶體 539.2→289.5 MB，Electron 11 分鐘試玩零 `tile memory limits exceeded`）；`#matchBriefing` 過場預熱＋三方世界觀簡報；手牌移右下角半收起、能量足夠浮起發光，`#mechTip` 移聖心上方（`perf/w45-match-stutter`） | ✅ 已合併 `main`（製作人 Electron 實機試玩 OK） |
| W46 | 故事模式底層與地球篇第一幕（Day 1–4）：`src/missions/earth.js`、`src/story.js`（開局參數轉譯＋記憶／信念動搖與斷線／環月解鎖）、`prototypes/earth-desktop-prototype.html` v4 接上 `BA.story`、`index.html` 無感轉譯橋接（`startStoryMatch`／`finishStory`／`profile.story`）＋自動測試（接手細節見 [handoff-w46-story.md](handoff-w46-story.md)） | 🔧 PR #198／#199 已合併 `main`；Day 3–4、v4 原型、`index.html` 轉譯橋接與接手文件已推送至 `feat/w46-index-story-bridge` 並開 PR #200（待本地試玩指定曲目、覆核合併與開 `#mStory` 正式 UI） |
W2／W3 與 W4 互不衝突，可並行；W6 開工前 W1 與 W4 必須已合併。

---

## 4. 工作包說明

### W1　mp3 改用 AudioBuffer 播放
- **目標**：有 `audio` 欄位的曲目，音樂改由 Web Audio 的 `AudioBufferSourceNode.start(t, offset)` 在 `songStart` 精準起播，與落牌排程、判定共用 `audio.ctx` 時鐘。
- **現況**：`index.html` 的 `playTrackAudio()` 用 `new Audio(url)`＋`setTimeout` 起播、`stopTrackAudio()` 停止；暫停時只有 `ctx.suspend()`，HTML audio 不受控。
- **範圍**：
  - 譜面音檔預先 fetch＋`decodeAudioData` 並快取（進入構築畫面或選曲確認時預載；`file://` 無法 fetch 時要有退路，至少維持現行 HTMLAudio 行為並在 console 警告）。
  - 起播、暫停（隨 ctx suspend 自然停住）、繼續、結束、離開對局時停止；音量與現行一致（0.85）。
  - 選曲試聽與選單 BGM 不在本工作包範圍。
- **驗收**：`npm test`；`tests/browser/redline.mjs`、`real-file.mjs`、`music-golden.mjs`、`smoke.mjs` 通過；新增瀏覽器測試，驗證音源的起播時間等於 `songStart`（誤差 < 5 ms）、暫停繼續後仍對齊。
- **參考**：報告 §4.2、§7；`docs/reviews/2026-10-20/04-engineer.md` E0c；`index.html` `playTrackAudio`／`stopTrackAudio`／`startSong`／`pauseGame`／`resumeGame`；`tools/dev-server.mjs`（本機以 http 提供檔案）。

### W2　tempest 重新對拍（樣板）
- **目標**：牌落在真實的重音上；目標分數可達。完成後成為其餘 7 首的作法樣板。
- **範圍**：
  1. 起音分析工具 `tools/audio-onsets.mjs`：用 ffmpeg 解碼，輸出拍點網格對齊度、最佳 offset 建議、各頻段（低頻／中頻／高頻）在每個 16 分音符位置的起音強度。2026-10-21 的初步分析腳本在 `docs/reviews/2026-10-20/sims/onset/`（`sh docs/reviews/2026-10-20/sims/onset/run.sh tempest`；Python＋numpy 版，可改寫為 Node）。
  2. 校正 `offset`（初步分析：現行 0.067 讓正拍強度比只有 0.22，偵測最佳約 0.000，需以耳朵＋節拍器確認）。
  3. 段落邊界對齊歌曲真實結構；依段落放法則、攻防段（`hex`）、連線段（`link`）、特效。
  4. 各軌落牌照歌曲寫：A＝大鼓／貝斯、S＝主旋律或人聲、D＝琶音或高頻、F＝副旋律；**寫的時候就滿足同軌最短間隔（normal 1250 ms）**，讓 `BA.planDeals` 幾乎不必刪牌。
  5. 目標：先以「保留牌數 × 約 20」估，再用 `node tools/sim-nova.mjs tempest --mirror --human --goal <分數>,<共鳴>` 校正到 normal 單獨達成約 70–85%；第二目標可改用 Perfect 數或最大連擊（若需要擴充 `meta.goal` 格式，須同步 `src/chart.js` 驗證與測試）。
  6. 有 mp3 的曲目不再需要 `music` 合成參數的「猜測和弦」：在紀錄中註明，實際移除合成疊層在 W7。
- **驗收**：`npm test`（含 `tests/songs.test.mjs`，鎖定新目標）；`tests/browser/manifest.mjs`、`songselect.mjs`；起音工具重跑：正拍強度比 > 2、落牌落在強起音的比例 ≥ 70%；製作人試聽確認。
- **參考**：本對話 2026-10-21 的分析（摘要在 §5 W2 紀錄）；報告 §3 P0-1、P0-2；`docs/reviews/2026-10-20/02-balance.md`；`README.md`「編譜工具與譜面」「新增一首曲子」；`tools/chart-editor.html`；`src/chart.js`（`validateChart`、`planDeals`）。

### W3　其餘 7 首重新對拍
- 依 W2 樣板逐首施作：abyssal、echo、equator、goal、neural、redline、shells。
- 初步分析的 offset 偏差：abyssal 約 150 ms、echo／equator／goal／neural 75–125 ms、redline／shells 30–45 ms。
- abyssal、neural 需補法則／連線／攻防段；echo、shells 需補攻防段。
- 驗收同 W2。
- **密度帶（D14）**：以 normal 同軌間隔下 `planDeals` 保留的牌數 ÷ 曲長（牌／秒）衡量，參考現有曲：night ★1 1.13、full ★2 1.34、overclock ★3 1.65、tempest ★4 1.75。

  | 星級 | 牌／秒（normal 保留後） | 其他 |
  | --- | --- | --- |
  | ★2 | 1.25–1.45 | 3 軌為主，1–2 種法則 |
  | ★3 | 1.45–1.70 | 可出現 4 軌與 PAIR10 |
  | ★4 | 1.70–1.90（tempest 1.75 為基準） | 4 軌、全部法則 |
  | ★5 | ≥ 1.95 | 4 軌、全部法則、切分（可用 `--grid 1`） |

  目標分數仍以「normal 下分數單獨達成 70–85%」校正；對 NOVA 的勝率列入紀錄但不作為門檻。若某首照歌曲寫出的密度落不進原星級的密度帶，改調星級並在紀錄說明，不硬塞牌。
- `--link-quiet` 為預設（D14）；`--grid 2` 為預設，切分多的曲子改 `--grid 1`。
- **W3 共通規則（2026-10-21，redline／goal／neural 覆核後定案）**：
  - 留白小節一律是連線段的段內第 2、4、6…小節（遊戲 `isLinkedAt` 規定的共鳴小節），不可為了避開高能量小節挪段落。
  - maxEmpty 較短的曲目：若「整小節留白＋偶數小節末張移到第 15 步」守得住空窗上限就這樣做（goal）；守不住時在共鳴小節第 4–6 步放 1 張銜接牌（neural）。兩者都要求三個 seed 的 normal 共鳴達標 ≥ 12%。
  - 新增驗收門檻：非連線段正拍（step%4==0）≥ 50%、小節頭（第 0、8 步）≥ 20%，報告附 16 步分布。
  - 漂移看任一窗口的最大偏差（排除 score < 2 的低信心窗口），不只看首尾。
  - 小節相位的判斷依據要寫明，並請製作人以 `--metro` 試聽確認。
  - `--suggest` 的貪婪法會讓落點往小節尾漂（redline 正拍只有 37%）；已由 `tools/onsets-dp` 改為動態規劃（見 §5）。W3 一律 `--grid 2`（只有切分明顯的曲子用 1），`--downbeat-bonus` 預設 0.8。

### W4　數值急救（純資料／設定）
- **範圍**（報告 §3 P0，排除需改規則的項目）：
  - `layers.thresholds` → [2,4,6,9,13]（D1）。
  - `nova[*].harmChance` 新增：0.15／0.30／0.40／0.50；NOVA 共鳴公式與玩家統一（500＋連擊×10、連擊 +1）。
  - NOVA easy／normal 下修（D2），重跑 `tools/sim-nova.mjs` 並更新 `docs/design/balance-v0.4.md` 的勝率表。
  - OVERDRIVE 數值 ×1.5／30 能量／16 步（「不加牌」屬規則，留到 W6）。
  - 金幣公式＝`(40 + round(120 × min(1.5, 分數/目標))) × 難度倍率 + 60×勝`，難度倍率 0.8／1.0／1.3／1.6；最高分改為分難度記錄（存檔要相容舊格式）。
  - 把寫死在 `index.html` 的卡牌與 NOVA 數值搬到 `BA.CONFIG`（`abil`、`nova[*]`），`tools/sim-nova.mjs` 改讀同一份。
  - 修 `quickUnlockAll` 不存在的卡 id（改用 `STARTERS`）。
  - 更新過時文件：`README.md`（Perfect 300 ms、目標）、`docs/HANDOFF.md`（主線、曲目數、行數、「沒有音檔」、§7 疊層定案改為 D1）、`docs/design/evolution.md`（351 金幣）。
- **驗收**：`npm test`（`tests/config.test.mjs` 等依新值更新）；`music-golden.mjs`（疊層門檻改變若影響黃金檔，需說明並更新）；`full-flow.mjs`；sim 新勝率表。
- **參考**：報告 §3 P0、§6；`docs/reviews/2026-10-20/02-balance.md` §2.2；`01-game-design.md` §2.1；`docs/reviews/2026-10-20/sims/`。

### W5　試玩 #1
- 製作人安排 5–8 人；量測反應時間、誤拍率、用卡習慣、各曲手感；結果回填模擬模型（`tools/sim-nova.mjs` 的玩家參數）。

### W6　引擎抽出＋規則類改動
- **目標**：`src/engine/`（`Match{world, sides[]}`，只吃輸入與音訊時間、只吐事件），`index.html` 只負責渲染與輸入；`tools/sim-nova.mjs` 直接使用引擎；產出黃金向量。
- **規則類改動一起落地**：失誤退 1 層（D1）、共鳴 400 ms 寬限、OVERDRIVE 不加牌、DOUBLE 計分型、TIMESTOP 凍結自己、FORCELINK 只給施放者、FAKE 只影響 `view()`、施法預告 1 拍並量化到下一小節、牌堆開局預先產生、亂數按事件衍生、`t0` 用排程時刻、規則推進移出 rAF、輸出延遲校正畫面。
- **子包（Advisor 拆分，依序合併，合計約 24–31 人日）**：

  | 子包 | 內容 | 數值 |
  | --- | --- | --- |
  | W6a | 開局一次產生整副牌（`track:step` 為鍵、判斷只看譜面靜態資料）、亂數依事件衍生、`t0` 用排程時刻、規則部分搬到 `advanceRules`、對局黃金向量 `match-golden.mjs` | 小幅漂移，±2 個百分點內接受 |
  | W6b | 抽出 `src/engine/`（`Match{world, sides[]}`），index.html 依事件渲染 | 逐位元一致 |
  | W6c | NOVA 成為 AI side、規則差異集中到 `rules`、施法合併成 `cast(from,to,id)`；**加入：NOVA 在連線期間定期評估共鳴（每拍或頂牌變動時），不再只在自己發牌時檢查**（W3 勝率偏高分析） | 前半逐位元一致；NOVA 共鳴修正會改數值，需重擷黃金向量並重跑 sim |
  | W6d | sim-nova 改用引擎，加會用卡的玩家 AI | sim 小變，Advisor 覆核 |
  | W6e2 | 失誤降一層、共鳴寬限 400ms、施法預告 1 拍＋量化到小節頭、控制上限＋16 步免疫 | 會變：已重擷黃金向量（見 acceptance-reports/w6e2-golden-diff.md）、normal.skill 0.46、製作人試玩 |
  | W6e1 | OVERDRIVE 不加牌、DOUBLE 計分型、TIMESTOP 凍結自己、FORCELINK／LINK 牌只給個人 | 會變：重擷黃金向量、重跑 sim、製作人試玩 |
  | W6e2 | 失誤退 1 層、共鳴 400 ms 寬限、施法預告量化到下一小節＋16 步免疫＋控制上限 1 | 會變：同上 |
  | W6f | 規則推進移出 rAF、扣輸出延遲、延遲校正畫面 | 判定體感會變 |

- **PM 裁決（plan §3 Q1–Q9，全部採用 Advisor 建議）**：TIMESTOP 期間牌照常前進算略過；FORCELINK／LINK 只給個人、不觸發全局停牌；DOUBLE 只對該軌下一小節 ×2；計分連擊歸零、疊層退到上一層門檻；400 ms 寬限與譜面連線段開頭停牌 1 拍並存；雙方干擾都量化到下一小節；教學維持舊路徑；W6a 漂移 ±2 個百分點內接受；規則包由工程師用 sim 校正（超出 ±3 交 PM），W6e 後重跑 W3 各曲 goal。
- **參考**：報告 §4.2、§4.3；`docs/reviews/2026-10-20/03-architect.md` 定稿 §2–§3；`04-engineer.md` 定稿 §2.2–§2.5；`docs/design/engine-porting-review.md` §3–§4。

### W7　分軌疊層
- **目標**：mp3 曲的疊層改為分軌：底層固定（鼓＋部分伴奏），連擊升層時加開分軌，失誤退層時抽回；mp3 曲不再疊合成層；落牌回饋改用與調性無關的打擊音效。
- 譜面格式擴充（草案）：`stems: { base: [...], layers: [...] }`；合成曲維持現行。
- 建在 W6 的「疊層變化」事件上；分軌由製作人提供（或以 Demucs 分離）。
- **參考**：本對話 2026-10-21 的「機制哪裡依賴合成音樂」分析（§5 W2 紀錄有摘要）。

### W8　本地雙人（A 型）
- 輸入動作層（`e.code`、手把、裝置對應玩家）、分割畫面兩種原型（D4）、以 side 為單位的 HUD 與結算、P2 訪客、單一 WebGL 背景、雙人預設低畫質、疊層取兩人較高者、音效左右聲像。
- **參考**：報告 §4；`03-architect.md` 定稿 §4；`04-engineer.md` 定稿 L 項。

### W9　線上 2–4 人（A 型）
- Node＋ws 房間與大廳、對時、伺服器即時跑無頭引擎、ActionLog 重播驗證、四人 UI、重連與 AI 代打、獎勵由伺服器發放、bot＋延遲 CI、部署。
- **參考**：報告 §4.2–§4.3；`03-architect.md` 定稿 §5；`04-engineer.md` 定稿 N 項。
- **開工與上線前必讀**：[`docs/design/backend-security-checklist.md`](design/backend-security-checklist.md)（哪些結果必須由伺服器決定、金鑰與素材怎麼處理、授權與浮水印；製作人 2026-10-24 要求不可漏掉）。

### W10　成長系統
- 曲目星級與解鎖、每日種子挑戰、演化簡化版（Lv1–3、2 個組合技）、新卡 4–8 張、NOVA 原型。開工前另拆工作包。
- **拆分（2026-10-21 製作人同意）**，依據 [card-diversity-and-progression.md](design/card-diversity-and-progression.md) §6、§8：
  - **W10a　新卡第一批**：淨化、反轉、誘餌、竊分（反制與干擾多樣性），效果全部寫進引擎並附 `hexPhysics.js` 物理演出（施法目標用數字 side）。前置：W6d（sim 用引擎）、W6e1／W6e2（規則改動）已合併，每張卡只校正一次。排在 W5 試玩前，讓試玩一併收集新卡回饋。驗收：sim 勝率符合 D2／§14、match-golden 多卡組情境加入新卡、目標規則與 MIRROR／ABSORB 交互表、控制效果上限（W6e2）歸屬。「倒數同步」NOVA 不可持有；「預警」與 W6e2 施法預告重疊，未改設計前不做。
  - **W10b　成長與經濟**：卡牌升級 Lv1–3 與進化分支、重複卡用途、金幣經濟（待辦池的金幣收支）、出戰格數 3→4、星級與解鎖、PvE 限定小幅數值成長（NOVA 以無成長玩家校正）。前置：W5 試玩數據；配合 D8（25–35 場收齊）。
  - **W10c　競爭與社群**：天賦樹、天梯與段位、賽季規則、每日挑戰、回放分享。前置：W8；回放與每日挑戰可隨 W9 一起做。天梯、W8、W9 一律標準化配裝，不套用數值成長（D5）。
  - Rapier 物理演出不影響規則，可隨任何一批附帶。
- **參考**：報告 §3 P1；`01-game-design.md` §2.2；`docs/design/evolution.md`。

---

## 5. 施工紀錄

每個工作包完成後追加一節：分支、PR、覆核結論、與原計畫的差異、Advisor 的重要建議、遺留事項。

### W0　評審文件合併
- 分支：`claude/code-architecture-flutter-review-4dmpij`；內容：架構與引擎選型評估、2026-10-20 評審報告與模擬腳本、本文件。

### W1　mp3 改用 AudioBuffer 播放
- 分支：`fix/audio-buffer-playback`（c39060a 實作、0065459 測試修正）；施工：工程 agent（Sonnet）；覆核：Advisor（Opus）。
- 覆核結論：`index.html` 一次通過；新測試案例 3 的斷言未過濾短音效 source，偶發失敗（11 次 1 次），已修正並連跑 5 次全綠。
- 作法：對戰中的 mp3 改由 `AudioBufferSourceNode.start(when, pos)` 對齊 `songStart`，與落牌、判定共用 ctx 時鐘；`trackPlaying` 在 `playTrackAudio` 內同步設為 true（等待解碼時不會冒出合成鼓）；音量 0.85 直接接 destination（不經 master／壓縮器）。
- 預載：`openBuild()` 在 `stopAll()` 之後、首次選入門卡的 early return 之前預載 `goalChart()` 的音檔（對指引「尾端」的修正）；快取只留 1 首（解碼後每首約 30–85 MB）。沒預載到時晚進場：開頭約 1 秒無聲，拍點正確。
- 退路：`file://` 不發 fetch，改用 HTMLAudio 並 `console.warn('[track] …')` 一次（要精準對拍請用 `npm run dev`）；http 下 fetch／解碼失敗時以 HTMLAudio 晚進場。
- 行為改變：`finish()` 改為 0.8 秒淡出停止（以前在結算畫面放到曲尾），待製作人試聽確認；負 offset 現在會正確延後起播（目前沒有曲目用到）。
- 時基影響：Web Audio 與 HTMLAudio 輸出延遲不同（實測 outputLatency 約 32 ms），體感可能偏移數十毫秒；W2／W3 在新路徑上重新校正 offset；延遲校正畫面留在 W6。
- 測試：新增 `tests/browser/track-buffer.mjs`（內建 http 靜態伺服器，7 個案例：準時起播、晚進場、暫停繼續、暫停中離開、重開再播且只請求一次、finish 淡出、file:// 退路）；`helpers.launchGame` 新增可選參數 `url`。既有瀏覽器測試都用 `file://`，只走退路；新路徑只靠 track-buffer 覆蓋。
- 測試結果：`npm test` 121/121；smoke、redline、real-file、music-golden、layers、feedback、full-flow、track-buffer 通過。
- 驗收結果：製作人實測 6 項全數通過，正式結項；見完整驗收報告 [docs/acceptance-reports/w1-audio-buffer.md](acceptance-reports/w1-audio-buffer.md)。
- 驗收後修正：`track-buffer.mjs` 案例 2 在 Apple Silicon 上抓檔＋解碼不到 50 ms，沒走到晚進場分支而失敗；改為測試伺服器延遲 800 ms 回應 mp3，確保必定晚進場（`fix/track-buffer-late-entry`）。

### W2　tempest 重新對拍（樣板）＋起音分析工具
- 分支：`chart/tempest-resync`；施工：工程 agent（Sonnet）；覆核：Advisor（Opus），通過；非阻擋建議（和弦格式還原、測試路徑改 `fileURLToPath`、`--gap` 毫秒模式註解）由 PM 順手修正。
- 新增 `tools/audio-onsets.mjs`（純 Node、自寫 FFT，需要 ffmpeg）與 `tests/onsets.test.mjs`；README 加「起音分析工具」一節；`tests/songs.test.mjs` 鎖定 tempest，並檢查所有 mp3 譜「頂層與 meta 的 offset／audio 一致」、normal 刪牌 ≤ 10%。
- 時間基準修正：起音時間以窗口中心計，再補償 `FLUX_LAG` −12 ms。2026-10-21 的 Python 版系統性偏早約 33 ms，其結論（tempest「0.22／最佳 0.000」等）作廢，W3 不要再引用。工具精度約 ±15 ms（Advisor 以合成信號驗證），最終以耳朵確認。
- tempest：offset 0.067 → 0.045；bpm 維持 180（首尾漂移 −18 ms，中段最大 −26 ms）；小節相位 j=0；段落重切為 8 段、67 小節（新增 FINAL）；預覽起點第 24 小節（DROP1）；目標 20000/6 → 3100/1。
- 驗收數字：拍點強度比 3.93（最佳值 97%）；落在強起音 62% → 89%（A/S/D/F 89/92/83/100%）；normal 刪牌 51% → 0%（easy 18.6%）；最長空窗 18 步；sim normal 分數單獨達成 76.6–77.0%（3 seeds × 2000 場）。
- 寫譜樣板：`--suggest --grid 2 --min-pct 50 --link-quiet`。link 段奇數小節整小節留白作為共鳴窗口（4 軌 link 段若每小節落牌，共鳴只剩約 1%）；這是資料層設計，手感待製作人確認。16 分音符切分多的曲子可改 `--grid 1`。
- 已知問題：tempest（★5）對 NOVA 勝率約 97/78/57/27%，比 full 的 80/60/40/20 還容易（落牌稀，平均每小節約 2.3 張，F 軌全曲 15 張）。**W3 開工前需裁決各星級的落牌密度與勝率目標**，並決定 `--link-quiet` 是否成為預設。
- 試聽：`node tools/audio-onsets.mjs tempest --clicks out.wav --metro`（原曲＋落牌 click＋每拍節拍器），以及 `npm run dev` 後實際試玩。
- `music` 合成參數未動（和弦仍是猜的），W7 處理。
- 驗收結果：製作人實測確認「有對到節奏，鼓點重音有對準」、連線段呼吸感順暢；裁決難度由 ★5 下降一星為 ★4，正式結項；見完整驗收報告 [docs/acceptance-reports/w2-tempest-resync.md](acceptance-reports/w2-tempest-resync.md)。

### W4　數值急救（純資料／設定）＋過時文件
- 分支：`balance/m1-data`（111b256 實作；合併 main 後由 PM 套用覆核修正與 easy 裁決）；施工：工程 agent（Sonnet）；覆核：Advisor（Opus），需小修 3 項（feedback-matrix 漏改一列、config 校正註解過時、§14 的 tempest 條件），由 PM 修正並核對。
- 疊層門檻 [4,8,14,22,32] → [2,4,6,9,13]（D1）；退層規則留 W6，目前失誤仍全部淡出。
- NOVA：`harmChance` 0.15／0.30／0.40／0.50（霧化 ×0.4）；共鳴計分與玩家一致（連擊 +1、500＋連擊×10）；easy skill 0.44、cast 0.08；normal skill 0.47；hard skill 0.59；hell 不變。
- OVERDRIVE 30 能量／×1.5／16 步（「不加牌」留 W6）；能力卡費用集中到 `CONFIG.abil`，sim 共用。
- 金幣：`BA.matchCoins`＝`(40 + round(120 × min(1.5, 分數/目標))) × 難度倍率 + 60×勝`，外層 Math.round，參數在 `CONFIG.coins`。full 校正玩家每場約 162–342（舊公式實際約 117–201；「舊 351」是目標 6000 時代的數字），卡包價格不變。
- 最高分：新增 `bestByLevel[曲][難度]`；`bestScores` 語意不變；某曲第一次寫入分難度紀錄時，舊值視為 normal。選曲卡片顯示目前難度的最高分。
- `quickUnlockAll` 改用 `STARTERS`；README、HANDOFF、evolution.md、feedback-matrix、balance §14 更新。
- 模擬勝率（full，校正玩家）：94.5／77.7／40.6／20.5%；弱新手 68.0／35.9／9.3／3.8%。tempest（新參數）：96–98／84–86／46–47／27–28%，分數單獨達成 77–78%。
- 測試：`npm test` 137/137；layers、feedback、music-golden、smoke、manifest、nova、preview、full-flow 通過；songselect 為既有環境 flake。
- 待製作人試聽：門檻降到 2 後疊層幾乎一開局就響；mp3 曲上疊的是猜測的和弦（D12，W7 處理）。
- 驗收結果：製作人實測 6 項手感確認通過（手感 OK），正式結項；見完整驗收報告 [docs/acceptance-reports/w4-balance-m1.md](acceptance-reports/w4-balance-m1.md)。

### W3　goal
- 分支：`chart/resync-goal`（df544fb、8d95dea）；覆核：Advisor，通過（第一版因連線段奇數小節補牌使共鳴只有 0.5%，退回修正）。
- offset 0.040 → 0.414（工具 0.014，依小節相位 j=1 加一拍；過門峰值落在小節頭前一拍佐證）；bpm 150；56 小節、9 段；hex／link 2／2；★4。
- normal 保留 155 張、1.72 牌／秒、刪牌 48% → 0%；強起音 75% → 91%；最長空窗 17（上限 17）；最大漂移 +20 ms；非連線段正拍 55%、小節頭 27%。
- goal 14000/5 → 3100/1；sim normal 分數達標 75.2–75.8%、共鳴達標 15.8–16.9%；勝率約 97／90／56–60／38%。
- 連線段：奇數小節整小節留白，偶數小節末張移到第 15 步。F 軌全曲 9 張（只在副歌）。
- 製作人試聽（2026-10-21）：通過，維持 offset 0.414（不需後備方案）。

### W3　neural
- 分支：`chart/resync-neural`（5e5dd34、063b0db）；覆核：Advisor，需小修 1 項（共鳴一個 seed 低於 12%），修正後由 PM 核對。
- offset 0.023 → −0.006；bpm 144（工具首尾漂移 −38 ms 是前 16 小節氛圍段低信心窗口的假象，有拍點的窗口 −4～+2 ms）；小節相位 j=0（工具分不出，以中高頻與第 17、25、49 小節撞擊音判斷）；54 小節、7 段（原本全為 null 法則、無 link／hex）；hex／link 2／2；★4。
- normal 保留 162 張、1.80 牌／秒、刪牌 71% → 0%；強起音 48% → 88%；最長空窗 16（上限 16）；非連線段正拍 55%、小節頭 34%。
- 連線段：maxEmpty 只有 16 步，奇數小節在第 4 步放 1 張銜接牌（共通規則 b）。
- goal 10500/4 → 3240/1；sim normal 分數達標 73.9–76.4%、共鳴達標 16.6–18.5%；勝率約 97／84–85／46／27%。
- 製作人試聽（2026-10-21）：通過。

### W3 工具　tools/onsets-dp（起音工具改版）
- 分支：`tools/onsets-dp`（180d2f6、c8b7e7d）；施工：工程 agent；覆核：Advisor（需修改 1 項：漂移判定，已修正）。
- `--suggest` 改為每軌全曲動態規劃：最大化「強度＋小節頭加分（`--downbeat-bonus`，預設 0.8）−每張成本（`--card-cost`，預設 0.5）」，同軌間隔跨段、停牌步與同步佔用排除、link-quiet 以受限候選處理，之後補空窗。
- 新統計：非連線段正拍比例、小節頭比例、16 步分布。
- BPM 掃描（60–200，包絡自相關）：最高峰不在譜面 bpm ±3%（2 倍與 1/2 只標示不警告）或拍點強度比 < 2 時警告；abyssal 舊譜 136 會觸發。
- 時域起音：以拍長疊合差分能量取「底部＋50%×(峰−底)」上升時刻，和通量最佳 offset 差 > 15 ms 時警告，以時域為準並請耳朵確認。
- 漂移：高信心窗口（score ≥ 2）做 score 加權線性回歸，「趨勢漂移」> 25 ms 才建議改 bpm；最大偏差與散布只作參考（散布 > 40 ms 提示耳朵確認）；窗口不足時不下判斷。tempest −22 ms（維持）、abyssal（120）−5 ms；redline +28 ms 建議 169.93（與 170 只差 0.04%，主要由最後一個窗口拉出），由 redline 重產時用耳朵決定。
- 試產（`--grid 2`）：redline 非連線段正拍 64–67%、小節頭 30–33%、強起音 96%；tempest 82–83%。

### W3 工具　tools/onsets-multi（同軌一小節多張）
- 分支：`tools/onsets-multi`（f368409）；施工：工程 agent；PM 核對（等價性驗證＋測試）。
- `suggestDeals` 改為每軌所有候選位置的 DP（前驅距離 ≥ gap，O(n)）：gap < 16 時一小節可多張，gap ≥ 16 時每小節最多 1 張；link-quiet 小節固定只留 1 張。
- 新增 `--beat-bonus`（正拍加分，預設 0.4，與 `--downbeat-bonus` 0.8 疊加）。`--beat-bonus 0` 時 redline、tempest 的草稿與舊版完全一致。
- 以 abyssal 參數（card-cost 0.2、min-pct 30）重現：保留 136 張、強起音 76%、正拍 68.4%、小節頭 41.1%，與覆核版（自寫 DP）幾乎相同。
- 密度口徑提醒：W3 密度帶是「normal 保留後 牌／秒」，不是 `BA.chartDensity`（每小節張數）；abyssal 136 張 ÷ 90 s ＝ 1.51。

### W6a　確定性牌堆＋事件衍生亂數＋排程時刻
- 分支：`refactor/w6a-deterministic-deck`（3137848、4d0e01e、c10a428）；施工：工程 agent；覆核：Advisor，通過。
- `src/deal.js`：新增 `BA.buildDeck`（開局依 `planDeals(...).list` 一次產生整副牌，以「軌＋步」為鍵，判斷只看譜面靜態資料）、`cardAt`／`extraAt`／`nextSlotAfter`／`view`、`BA.eventRng(seed, kind, a, b)`。偽訊號只影響 `view()`，不再改牌堆；FORCELINK／LINK 特效牌不再提高共鳴發牌機率。
- `index.html`：移除 `dealer`／`dealIdx`／`brng`／`crng`／`dealCtx`；新增 `rebuildDeck`、`erng`、`clockNow`、`advanceRules(now)`（規則部分從 `frame()` 搬出，仍由 frame 呼叫，順序不變）；`t0` 改用排程時刻 `e.t`；停牌補發以原計畫步為鍵。
- `tools/sim-nova.mjs` mirror／fair 模式改用 `buildDeck`。
- 新增 `tests/browser/match-golden.mjs`＋fixtures（full、night、overclock；種子 4242、確定性 bot）。之後 W6b／W6c 前半必須逐位元一致；只有 W6e 有意改規則時才重擷。
- 與指引差異（Advisor 接受）：`extraAt(track, step)` 取該軌前一個計畫落點與段落法則（追加牌與玩家行為無關）；`newDealer(seed)` 在牌堆存在時以新種子重建（測試用）。
- sim（校正玩家）：full 94.2／76.4／39.6／22.2%（§14 為 94.5／77.7／40.6／20.5），三種子平均偏向玩家 +1～2.8 個百分點，在 ±3 內依 Q8 接受；主因是偽訊號不再壓陷阱、追加牌不出陷阱。
- 測試：`npm test` 176/176（併入 main 後）；match-golden、music-golden（逐位元一致）、deal、linkhold（連跑皆過）、gaps、nova、redline、manifest、full-flow 通過。

### W6b　引擎核心（搬家，不改規則）
- 分支：`refactor/w6b-engine-core`（指引 `docs/construction/w6b-guidance.md`＋PM 裁決 Q-B1–Q-B9 全照建議）；施工：工程 agent；覆核：Advisor，通過（PR #36）。
- 新增 `src/engine/match.js`（UMD，約 500 行，Node 可 `require`）：`BA.createMatch({env, hooks, loadout, init})` → `Match{world, sides[0]}`、`input()`、`advance()`、`castOn()`、`cardFor()`、`curStep()`／`isLinkedAt()`、`place()`、`snapshot()`、`on()`、`debug`（W6d 前測試專用）。搬入 17 個函式：`slap`、`harmony`、`hit`、`miss`、`mistake`、`mult`、`addEnergy`、`useAbility`、`castOnRival`、`castOnPlayer`、`applyFx`、`nextCard`、`deal`、`enterSection`、`onBar`、`releaseHeldDeal`、`handleEvent`＋`advanceRules`（含 `isLinkedAt`、`curStep`）。
- 事件 27 種（同步發出、順序＝原 DOM／sfx 呼叫順序）；`index.html` 的 `onMatchEvent` 1:1 渲染。待辦池「`advanceRules` 內 DOM／sfx」以 `link` 事件解決。
- `index.html`：每次 `resetRun()` 建新 match；`state`／`tracks[i]` 的規則欄位以 getter／setter 轉接到 match（Q-B4，保留到 W6d）；舊函式名保留為薄包裝。NOVA（`rival`、`rivalDeal`／`rivalTick`／`rivalMaybeCast`）維持舊路徑，經 hooks 同步回呼並由 `match.cardFor('nova')` 取牌。教學（Q-B1）也走引擎（`mode:'tut'`），`place()`／`tutEvent()`／`coachSay()` 留在 index。
- `src/config.js`：干擾卡加 `hex: true`、新增 `abilPassive`（Q-B5；被動卡另列一鍵，因 `config.test.mjs` 規定 `abil` 只放有費用的卡）。數值未動。
- 與指引差異：引擎讀 `songStart`／`STEP`／`secOfBar`／`mode`／`kind`／`running`／種子／牌堆／事件佇列一律經 `env` getter（測試會直接改這些全域）；佇列就是 index 的 `events` 陣列（`scheduleStep` 不必改）；引擎碼在步驟 1 一次加入、步驟 3–6 逐步接線；測試裡直接改玩家欄位（`state.combo` 等）的地方仍走轉接層，世界欄位改讀寫 `match.world`；`gaps.mjs` 的停牌補發改由 `heldRelease` 事件記錄、`layers.mjs` 的「停發牌」改為不讓 deal 事件入佇列（引擎內部 deal 不經 `window.deal`）。
- **對局黃金向量（full／night／overclock）與 music-golden 在每一步都逐位元一致，fixture 未重擷**；match-golden 最後改為經 `match.input`／`match.advance` 驅動並讀 `match.sides[0]`，仍一致。
- 測試：`node --test tests/*.test.mjs` 180/180（新增 `tests/engine.test.mjs` 4 項）；瀏覽器 match-golden、music-golden、deal、nova、gaps、judge、layers、linkhold、feedback、smoke、real-file、redline、manifest、full-flow 全部一次通過（無重跑）。

- 覆核補充驗證：Advisor 以 3 組卡組（FORESIGHT／TIMESTOP／FORCELINK、MIRROR／LOCK／STEAL、FAKE／FLOW／OVERDRIVE）× full、overclock，在 main 與 W6b 跑同一腳本，分數軌跡與最終統計全部相同。PM 併入最新 main 後重跑：`npm test` 180/180；match-golden、music-golden、deal、nova、gaps、judge、layers、linkhold、feedback、smoke、real-file、redline、track-buffer、manifest、full-flow 全過。
- 製作人試聽：shells 通過；echo 待試玩後再定（副歌起點／offset）。
### W6c　NOVA 成為 AI side＋連線中定期評估共鳴
- 分支：`refactor/w6c-nova-side`（指引 `docs/construction/w6c-guidance.md`＋PM 裁決：Q-C9 目標採 D2／§14，其餘照建議）；施工：工程 agent；覆核：待。
- 前半（逐位元一致）：`src/engine/match.js` 建 `sides[1]`（`kind:'ai'`，一律建立、`on` 旗標）；規則差異集中在 `side.rules`（`BA.SIDE_RULES`：judgeMult／abilityMods／shieldable／slapBase 100／harmBase 500／harmComboK 10／trapPenalty 200／wrongPenalty 100／energyGain 8·20·18）；NOVA 結算 `aiScore`／`aiInput`（`input(1, {type:'slap'|'harmony'|'queueCast'|'cast'})`）；`castOnRival`／`castOnPlayer` 合併成 `cast(from,to,id)`（cast 事件 from／to 改數字，Q-C7）。新檔 `src/engine/novaAi.js`（控制器：`onDeal`／`tick`／`onBar`，舊 `rivalDeal`／`rivalTick`／`rivalMaybeCast` 逐行搬入，亂數鍵不變）。`index.html`：移除 `MATCH_HOOKS`；`rival` 改為 `match.sides[1]` 的轉接檢視、難度參數放 `NOVA_AI`（跨局保留）；舊函式名保留為包裝（Q-C11）；新事件 `aiDeal`／`aiAct`／`aiHarmony`／`castQueued`（NOVA 面板渲染）。
- **7 個 match-golden fixture 與 music-golden 前半逐位元一致、未重擷**（測試端只改：score 事件只記 side 0、cast 1→'nova'；gaps 改用 `aiDeal` 事件記錄 NOVA 落牌）。
- 與指引差異：前半原規劃 5 個提交，因 hooks 移除與 rival 檢視必須同時切換才能保持可玩，合併為 1 個程式提交＋1 個 Node 測試提交；NOVA 結算用獨立的 `aiScore`（讀 `rules`），沒有把分支塞進玩家的 `hit`／`mistake`／`miss`（避免動到玩家路徑）。
- 後半：`CONFIG.novaHarmBeat`（預設開）：連線中每個 beat 事件（排在同一步落牌之前）重評 NOVA 頂牌，**同一組頂牌只擲一次**（`harmKey`，Q-C8），亂數鍵 `nova-harm-beat(0, step)`；新增量測事件 `aiHarmRoll`。sim 移植 `--nova-harm-beat 0|1`（預設 1）。重擷 fixture：7 個情境的軌跡、逐事件、玩家與 NOVA 數值全部不變，唯一差異是 `final.rival.harmonies` 新欄位（這 7 局沒有新的成功共鳴）。
- 瀏覽器探針 `tools/nova-harm-probe.mjs`（bot 抽成 `tests/browser/match-bot.mjs`）：每拍評估新增的擲骰約 0–2.5 次／場（主要在 link-quiet 的 shells、tempest 與連線開始時頂牌已湊成的情況）；NOVA 共鳴成功只在 night、tempest 部分格子增加。
- sim（`--mirror --human`，2000 場，種子 20261018，校正玩家 0.7/0.60s；off → on；不校正 NOVA，Q-C6）：
  | 曲 | easy | normal | hard | hell |
  | --- | --- | --- | --- | --- |
  | full | 94.2 → 94.5 | 76.4 → 76.7 | 39.6 → 40.2 | 22.2 → 21.9 |
  | night | 90.5 → 88.8 | 65.6 → 63.4 | 30.0 → 28.6 | 17.7 → 12.9 |
  | overclock | 91.4 → 88.7 | 60.8 → 56.2 | 21.7 → 17.5 | 8.8 → 6.8 |
  | shells | 100.0 → 99.3 | 97.7 → 93.0 | 81.0 → 66.5 | 65.6 → 45.0 |
  | tempest | 97.0 → 96.9 | 83.5 → 82.7 | 46.7 → 43.3 | 28.1 → 24.8 |
  | echo | 99.9 → 99.8 | 97.5 → 97.7 | 74.2 → 73.9 | 47.1 → 47.5 |
  - full 對 §14（94.5／77.7／40.6／20.5）：0.0／−1.0／−0.4／+1.4，在 ±3 內。NOVA 共鳴／場：shells 0.01 → 0.31–1.06、tempest 0.01 → 0.09–0.32。
  - 超出 ±3（只量測、交 PM）：shells normal／hard／hell 仍偏高（93.0／66.5／45.0）；echo 不受影響（偏高主因是曲長）；night hell 與 overclock 各級偏低（W6c 前已偏低）。
- 測試：`node --test tests/*.test.mjs` 186/186（新增 `tests/nova-ai.test.mjs` 5 項）；瀏覽器 match-golden、music-golden、deal、nova、gaps、judge、layers、linkhold、feedback、full-flow 全部一次通過。
### W3　shells
- 分支：`chart/resync-shells`（12bda4b 結構 → d0876dd 依製作人裁決改 180 BPM 並落牌）；覆核：Advisor，通過。
- **bpm 90 → 180**（製作人試聽 90／180 節拍器後裁決；180 下強度比 3.32、BPM 掃描最高峰 178.5）；offset 0.367 → 0.027（舊值多算一個脈衝；時域 0.027 與通量 0.039 一致）；j=0（第 9 小節停頓、第 10 小節全曲最強低頻重擊佐證）；34 → 68 小節、7 段；hex／link 2／2；只用 SEVEN／STAR；★2。
- normal 保留 118 張、1.30 牌／秒、刪牌 0%；強起音 91%；最長空窗 18（上限 21）；非連線段正拍 74.3%、小節頭 51.4%。
- 草稿 `--card-cost 0.7`，手調 BRIDGE／VERSE2 每小節只留最強 2 張（草稿比副歌還密）；連線段共鳴小節整小節留白，副歌只有 1.13 牌／秒（全曲最疏，共鳴窗口的設計代價）。
- goal 6000/3 → 3800/1（每張牌得分約 32，高於 ×20 估計）；sim normal 分數達標 74.7–77.5%、共鳴 59–60%；勝率約 99.7／97／81／65%（偏高，見「勝率偏高」）。
- 驗收結果：製作人實測（2026-10-21）手感通過。見完整驗收報告 [docs/acceptance-reports/w3-all-charts-resync.md](acceptance-reports/w3-all-charts-resync.md)。

### W3　echo
- 分支：`chart/resync-echo`（95a69c4）；覆核：Advisor，通過。
- offset 0.188 → 0.19（通量與時域差 3 ms）；bpm 120（BPM 掃描最高峰 90.5＝3/4 觸發警告，因大量附點八分回音節奏；120 下強度比 2.45 為全域最佳）；j=0（工具分不出，以第 25／41／57／73 小節重音判斷）；88 小節、8 段；hex／link 2／2；★3。
- normal 保留 282 張、1.60 牌／秒、刪牌 0%；強起音 73%（D 61% 邊緣）；最長空窗 12（上限 14）；非連線段正拍 84.4%、小節頭 40.6%。主歌 ASD、副歌 ASDF；連線段共鳴小節只有 A 第 4 步 1 張。`--grid 2` 不放第 3／7／11／15 步的搶拍（★3 可接受，留給 ★4 以上或變化譜）。
- goal 10000/4 → 6600/1；sim normal 分數達標 75.5–77.5%、共鳴 44–46%；**勝率約 99.9／98／72／48%（偏高，原因見下方「勝率偏高」）**。
- 驗收結果：製作人實測（2026-10-21）手感通過（副歌起點維持第 33 小節）。見完整驗收報告 [docs/acceptance-reports/w3-all-charts-resync.md](acceptance-reports/w3-all-charts-resync.md)。

### W3　勝率偏高（echo、shells、tempest）的原因與處理（Advisor 分析，2026-10-21）
- NOVA 每張目標牌的命中機率固定，與譜面無關；玩家模型在 3 軌、稀疏、法則簡單的譜面上反應較快，所以譜面越簡單玩家贏越多（模型結構造成，不是譜面寫錯）。
- **link-quiet 造成的不對稱**：NOVA 只在「自己發牌當下」檢查能否湊共鳴，共鳴小節沒有發牌，NOVA 幾乎失去共鳴（shells 0.04、tempest 0.03 次／場；未用 link-quiet 的 night 0.83），玩家卻有穩定窗口。
- echo 是唯一長曲（176 s，每場約 102 張目標牌），優勢累加讓勝率更極端。
- **處理（PM 裁決）**：W3 不為壓勝率改譜面。W6c 加入「NOVA 在連線期間定期評估共鳴（每拍或頂牌變動時）」；W6e 校正後再看各曲勝率，若簡單譜面仍大幅領先，再於 W10 裁決 NOVA 強度是否依星級調整；曲長正規化（金幣或星級）屬 W10。

### W3　equator
- 分支：`chart/resync-equator`（c884770）；覆核：Advisor，通過。
- offset 0.205 → 0.197（時域起音；通量 0.166，差 31 ms），拍點強度比為最佳值 80%，豁免；bpm 125（趨勢 −18 ms）；j=0（第 24 小節 break、第 9／43 小節進場佐證）。
- 49 小節、8 段；hex／link 3／3；★3。normal 保留 142 張、1.51 牌／秒、刪牌 2.1%；強起音 56% → 94%；最長空窗 12（上限 14）；非連線段正拍 86.9%、小節頭 57.1%。
- 非連線段用工具草稿；連線段手排（共鳴小節第 4–6 步各 1 張銜接牌）——工具的補空窗在低 BPM 會補到共鳴小節第 12 步，違反規則 b，修正見 `tools/onsets-linkfill`。
- `tools/onsets-linkfill`（a06037c，PM 核對：新測試在舊工具上失敗、新工具通過）：補空窗遇到共鳴小節時只在第 4–6 步補、最多 1 張；規則 a 守得住時不補。以 equator 結構重產，9 個共鳴小節都只有第 4–6 步 1 張，與手排一致。
- 收尾最後一張在第 3 步（OUTRO 收尾重擊，照歌放）。
- 製作人試聽（2026-10-21）：通過。
- goal 9000/4 → 2700/1；sim normal 分數達標 75.9–77.6%、共鳴 24.5–26.5%；勝率約 96／79–82／42–44／25–27%。

### W3　redline
- 分支：`chart/resync-redline`（ade4a25 第一版：落點往小節尾漂，正拍 37%，退回 → 6524a27 以 onsets-dp 重產）；覆核：Advisor 第一版需修改；重產版依覆核清單逐項完成，由 PM 以工具重跑核對。
- offset 0.268 → 0.102（時域起音 +0.100 一致）；bpm 維持 170（工具趨勢漂移 28 ms 建議 169.93，但 169.93 下最佳 offset 偏到 0.084、首尾偏差 −28 ms、強起音降到 92%，趨勢主要由最後一個窗口拉出 → 維持 170，待製作人比較兩份試聽檔）；小節相位 j=0（證據弱，以段落落在 8 小節格佐證）。
- 82 小節、9 段（原 7 段；為 2 段 link、5 段 hex 與 ★5 密度切分，接受）；★5。
- normal 保留 246 張、2.13 牌／秒、刪牌 0%；強起音 64% → 96%；最長空窗 18（上限 19）；非連線段正拍 66.8%、小節頭 33.2%（分布 40 0 16 0 38 0 21 0 31 0 22 0 34 0 12 0）。
- goal 18000/5 → 3500/1；sim normal 分數達標 78.8–80.8%、共鳴 14.2–15.8%；勝率約 95／60–63／15／5%（★5，對 hard 以上明顯較難）。
- 既有測試修改：`tests/songs.test.mjs` redline 密度比較對象改為 tempest；`tests/browser/redline.mjs` 段落數 7 → 9。
- OUTRO（第 81–82 小節）無牌：音檔已近靜音。
- 製作人試聽（2026-10-21）：通過，維持 170 BPM（不採用 169.93）。

### W3　abyssal
- 分支：`chart/resync-abyssal`（3b8cb3e 第一版未達新門檻 → 03c7630 重產）；覆核：Advisor，通過。
- **舊譜的 136 BPM 是錯的，音檔是 120 BPM**（自相關峰 120.0；強度比 120 下 4.43、136 下 1.25），小節數 51 → 45；★3。
- offset 0.406 → +0.005：以時域起音為準（工具通量最佳 −0.032 被 pad 拍前回彈拉早約 34 ms），拍點強度比只有最佳值 69%，此門檻豁免。漂移趨勢 0 ms。
- normal 保留 135 張、1.50 牌／秒、刪牌 0.7%；強起音 76%（A／S／D／F 85／62／70／100，S 偏低部分是通量取樣點造成）；最長空窗 14（上限 14）；非連線段正拍 68.8%、小節頭 40.6%（分布 21 0 9 0 14 0 8 0 18 0 6 0 13 0 7 0）。
- 落牌：120 BPM 同軌間隔只有 10 步，工具（當時每軌每小節最多 1 張）只能產約 107 張，改用自寫的「每軌候選位置 DP、可一小節多張」：card-cost 0.2、min-pct 30、正拍加分 0.4、小節頭加分 0.8、grid 2、link-quiet、共鳴小節第 4 步銜接牌。工具支援多張後（`tools/onsets-multi`）可用對應參數重現。
- goal 8800/3 → 2700/1；sim normal 分數達標 75.1–76.2%、共鳴達標 26.7–28.4%；勝率約 97／84–86／50–53／31–33%。
- 製作人試聽（2026-10-21）：通過，維持 offset +0.005。

### W2 前置資料：2026-10-21 mp3 曲分析摘要（Python 版，時間基準有誤，數字僅供參考）
- 機制依賴合成音樂之處：落牌＝該軌樂器發聲（mp3 曲靜音，`index.html` scheduleStep 的 `playInst`）；疊層＝依 `music.chords` 合成（mp3 曲的和弦是猜的，會疊在完整混音上）；鼓／pad／riser 在 mp3 曲全關；mp3 以 HTMLAudio＋setTimeout 起播。
- 正拍強度比（現行 offset → 偵測最佳）：tempest 0.22 → 4.12；abyssal 1.13 → 1.67；其餘 1.1–3.2。
- 落牌落在強起音的比例：多數 44–74%（隨機約 40%），tempest 4–27%。
- 同軌間隔刪掉譜面落點 44–71%（normal）。
- 目標分數÷保留牌數：合成曲約 20；mp3 曲 35–97。

---

### W6d　sim-nova 改用引擎（2026-10-21，`refactor/w6d-sim-engine`）

- 新增 `src/engine/schedule.js`（`BA.scheduleRules`：排程的規則部分，遊戲與 sim 共用；index 的 `scheduleStep` 只剩音訊）、`src/engine/playerAi.js`（`BA.createPlayerAi`：v0.7 分散注意力玩家模型，經 `input(0, …)` 出手；用卡策略 none／greedy／smart）。
- 移除 index 轉接層（`state`／`tracks` getter、`rival` 檢視、`NOVA_AI`、舊函式包裝）與 `match.debug`／`castOn`；測試改走公開 API `setup`／`feed`／`dealNow`／`releaseHeld`／`aiTick`、`match.sides[1]`。`ABIL[id].hex` 刪除，改讀 `CONFIG.abil[id].hex`。`hexPhysics` 只認數字 side（Q-D9）。教學 2 NOVA 預設 `harmChance:0`（Q-D4，golden 不受影響）。
- `createMatch({fast:true})`：不發純畫面事件；`tools/sim-nova.mjs` 改為 引擎＋scheduleRules＋novaAi＋playerAi，事件驅動推進（只在步進、玩家動作、NOVA 待拍／施法時刻 advance）。fast 與完整事件結果逐字相同（tests/sim-engine）。Node 與瀏覽器同一對局結果相同（`tests/browser/sim-consistency.mjs`，Q-D11）。
- 移除旗標 `--fair`、v0.5 genCard、`--legacy-player`、`--nova-judge`、`--no-nova-late`（最後可用提交 2246fd3）；新增 `--player-cards`、`--loadout`、`--no-fast`；`--mirror` 保留為無作用、`--nova-harm-beat 0` 為別名。
- 執行時間：full 16 組合 × 2000 場 33 s（舊 sim 約 22 s，目標 ≤60 s，未用 workers）。
- 新模型勝率（0.7／0.60s，`--human`，2000 場，種子 20261018）。NOVA 未重新校正（Q-D8）：

| 曲 | easy | normal | hard | hell |
| --- | --- | --- | --- | ### W6e1　個人化效果（2026-10-21，`rules/w6e1-personal-effects`）

- 規則：OVERDRIVE 只剩 ×1.5／16 步、不加牌；DOUBLE 改計分型（拿到的人該軌下一小節拍中 ×2，與 OVERDRIVE／FLOW 相乘，共鳴不加倍）；TIMESTOP 只凍結自己 16 步（落點略過、不算漏拍、不耗偽訊號，`side.skipped`、`skip` 事件），NOVA 照常；FORCELINK／LINK 牌只開自己的連線（`side.linkUntil`，NOVA 拿到 LINK 牌也各自連線），全局停牌只由譜面 link 段上升緣觸發；REST 維持全局、改在排程事件 consume 時觸發。刪 `deck.extraAt`、排程的倍速／超頻追加。計畫外步的 `deal`／`rdeal` 一律略過。
- 狀態：`world.linkUntil／stopUntil／overUntil`、`tracks[id].doubleBar` → `sides[i]`；`isLinkedAt(st, who)`、`isChartLinkAt(st)`；`scheduleRules({ me })`。
- UI：個人時停冰晶殘影（被略過的落點）、標籤「❄ 時停（只有你）」；DOUBLE 軌道 ×2 徽章（預備小節半透明、生效小節閃爍）與浮字「×2」；卡片說明與教學文字改寫。
- golden：7 個 match-golden 重擷兩次（規則、Q9 校正），差異見 `docs/acceptance-reports/w6e1-golden-diff.md`；music-golden 未變。
- 校正（Q9／Q-E12）：規則改動後 full（none）＝92.7／72.9／38.8／20.2，normal 偏離 §14（77.7）−4.8 → `nova.normal.skill` 0.47→0.45，校正後 92.7／78.0／38.8／20.2。
- 校正後 sim（0.7／0.60s，`--human`，2000 場）none：full 92.7／78.0／38.8／20.2、night 87.5／65.5／24.9／12.1、overclock 88.6／61.6／17.0／8.1、shells 99.2／93.2／62.5／40.6、tempest 95.9／83.9／37.5／21.9、echo 99.9／98.2／72.0／46.8。smart：full 94.8／86.8／58.9／42.5、night 92.2／76.3／45.9／31.4、overclock 93.0／74.7／39.1／25.4、shells 98.8／95.5／74.1／54.8、tempest 97.1／86.8／53.6／35.3、echo 100.0／99.1／81.3／62.7。

--- |
| full | 93.8 | 73.9 | 38.8 | 19.4 |
| night | 88.9 | 61.1 | 26.2 | 10.3 |
| overclock | 88.3 | 54.9 | 18.9 | 7.8 |
| shells | 98.6 | 90.4 | 62.9 | 38.8 |
| tempest | 96.0 | 78.6 | 38.8 | 21.4 |
| echo | 99.9 | 97.0 | 70.0 | 43.9 |

  會用卡（`--player-cards smart`，FOG,ABSORB,OVERDRIVE）：full 95.7／83.5／58.2／41.1、night 91.5／73.8／43.9／30.6、overclock 93.3／70.1／37.2／23.2、shells 99.1／94.0／74.5／55.2、tempest 97.5／85.3／54.3／34.8、echo 99.9／98.8／81.6／62.2。
- 與 W6c 表差異（-0.7～-6.2 點，hard／hell 較多）：玩家先處理發牌、t0＝排程時刻、亂數流分開、玩家共鳴計分改用引擎（不含 goodMult）、NOVA 共鳴與 extraAt／FAKE 走引擎同一份規則。仍在 D2／§14 容許範圍附近；正式重新校正留給 W6e 之後（Q-D8）。

## 6. 待辦池（施工中發現、不屬於當前工作包的事）

- **資安與部署待辦（未完成、未審查、未驗證、測試債）**：[`docs/design/security-backlog.md`](design/security-backlog.md)，整理於 2026-12-11。

- W8 遺留：引擎只支援 2 個 side（`init.p2`、干擾目標 `1 - me`）；W9 四人前要一般化目標選擇與 `humanIdx`。上下分割「面對面」旋轉未做（P2 飄字在共用圖層）。手把輸入時刻用輪詢（Q-J7），尚未量測偏差。（W8）HUD 已改為左右對稱（`#hudP2`、`#dock2`、各自疊層燈 `#pips2`）；上下分割時共用區（法則、暫停）仍在頂部，未移到中線。雙人局暫時關閉雜訊類渲染（顆粒、掃描線、雨絲、閃爍、10 秒一次的全螢幕故障；`bg3d.setCalm`），待找到不傷眼的做法再打開（指引 §9）。
- ~~`tests/browser/songselect.mjs` 的 `card transform did not settle` 在本環境（軟體 GL）時序不穩~~ 2026-10-23 在雲端 session 連跑 5 次都通過，記載已不成立。
- 邊界情況：http 下解碼失敗、且玩家正好在等待解碼時暫停，HTMLAudio 退路的 setTimeout 被 `!state.playing` 擋下，繼續後 `resumeGame` 從 0 秒開始播、不會對齊。機率極低。（W1）
- 行動裝置記憶體：解碼後整首 30–85 MB；上 Android 前評估串流或分段。（W1）
- 舊版 Safari 只支援回呼形式的 `decodeAudioData`，目前未處理。（W1）
- `tools/audio-onsets.mjs --suggest --link-quiet`：若前一段最後一張 A 離 link 段第 0 步不到 15 步，A 會被同軌間隔擋掉而造成空窗（工具會在「空窗超限」列出；tempest 未遇到）。（W2）
- ~~README「目前內建五份」等譜面描述已過時（W4 一併更新）。（W2）~~ 2026-10-23 已修（#61）。
- ~~`docs/design/feedback-matrix.md:9` 的判定窗口仍寫 300／600 ms（現行 960／1920）。（W4）~~ 2026-10-23 已修（#61）。
- 弱新手模擬參數（目前用 `--players 0.6:0.7:0.3`）需正式定義在 balance 文件。（W4）
- ~~W6 實作退層規則後，README、HANDOFF 的疊層描述要再改。（W4）~~ README 已是 W6e2 版；feedback-matrix 的失誤／疊層段落 2026-10-23 已加註（#61）。
- W10 重算成長循環的金幣收支（新公式每場約 162–342）。（W4）
- tempest 的非連線段正拍 54%、小節頭 26%，落點略偏後；製作人已驗收，暫不重做，onsets-dp 合併後可選擇性重產。（W3）
- goal 的第 0 步只有 6 張、落點偏後；onsets-dp 合併後可選擇性重產。（W3）
- **shells 改為 180 BPM**（製作人 2026-10-21 試聽 90／180 節拍器後裁決）。
- ~~W6b：`advanceRules` 內仍有 DOM 操作與 `sfx`，改成發出事件。（W6a）~~ W6b 已改為 `link` 事件。
- ~~W6d：移除 `state`／`tracks` 轉接層與 `match.debug`；瀏覽器測試中直接改玩家欄位（`state.combo`、`state.shield` 等，layers／judge／feedback／deal／manifest）改走引擎 API。（W6b）~~（W6d 完成）
- ~~W6b 之後補：黃金向量加「逐事件（score delta／grade）」欄位並另一提交重擷（Q-B6）。（W6b）~~ 已完成（`test/golden-per-event`）：fixture 新增 `events`，彙總軌跡與 final 不變。
- ~~W6f：引擎內 `T()` 在進入點固定時刻；實機上同一幀內多次讀 `ctx.currentTime` 的細微差異已消失（虛擬時鐘下無差）。（W6b）~~（W6b 已完成，W6f 確認結案）
- ~~W6e1：移除 `extraAt` 與 sim 的 DOUBLE 追加。~~（W6e1 完成）（W6a）
- SWAP／SHIFT 仍是全局版面效果、由玩家收牌觸發（玩家 TIMESTOP 期間不發生）；個人化留給 W6e2 或之後（Q-E5）。（W6e1）
- NOVA 面板尚未顯示 NOVA 自己的 ×2／個人連線（只有規則生效）。（W6e1）
- ~~預知牌被丟棄時偽訊號計數 `fakeLeft` 會多扣一次（罕見），W6c 前順手處理。（W6a）~~ 已修（`fix/foresight-fakeleft`）：丟棄時退回該次偽訊號；只有 deck-tempo fixture 改變。
- `docs/design/balance-v0.4.md` 補一節 W6a 前後 sim 對照（§14 未動）。（W6a）
- ~~W10：NOVA 強度是否依曲目星級調整~~ W10e 改為全曲中位數校正；逐曲差距見下方「曲目差距待回放」。曲長正規化（金幣或星級）仍未裁決。（W3）
- ~~干擾卡標記有兩份（`ABIL[id].hex` 與 `CONFIG.abil[id].hex`），目前靠 config.test 鎖住；W6d 時 index 改讀 config。（W6b）~~（W6d 完成）
- ~~W6c 開工前：match-golden 擴充成多卡組情境（MIRROR、LOCK、STEAL、FORESIGHT、TIMESTOP、FORCELINK、FAKE），以 W6b 擷取 fixture，作為 NOVA 搬家的安全網。（W6b）~~ 已完成：`test/match-golden-multideck` 新增 deck-tempo／deck-counter／deck-fake／deck-mix 四個情境（含 NOVA 施法、MIRROR 反射）。
- ~~W6f：事件佇列與 `env` 全域 getter 收進引擎；layers／gaps 攔截 `events.push` 的做法一併改掉。（W6b）~~（W6f 完成：`match.enqueue`／`match.queue()`／`match.filter`）
- ~~W6d：sim 的 NOVA 共鳴已手動移植每拍評估（`--nova-harm-beat`），改用引擎後刪除這份複本；sim 仍是「先 NOVA 再玩家」、單一亂數流。（W6c）~~（W6d 完成）
- W10／PM：W6c 後 shells 對 normal 以上仍偏高（93／67／45%）、overclock 與 night hell 偏低，依 W3 裁決留到 W6e 校正後再看。（W6c）
- ~~W6d：`rival` 轉接檢視、`NOVA_AI`、包裝移除~~（W6d 完成）；LOCK 狀態形狀（玩家 `lock{id,until}` vs NOVA `lockTrack／lockUntil`）W6e2 統一（Q-C4）。（W6c）
- 本雲端環境的 Playwright 1.64 需要 chromium_headless_shell-1248，環境只裝了 1194；目前以容器內符號連結暫時解決（不在 repo 內）。若要穩定，可在環境設定或 `helpers.mjs` 指定 `executablePath`。W6f 起可設環境變數 `PW_CHROMIUM=<執行檔路徑>`（`helpers.mjs` 的 `launchOptions()`）。
- **曲目差距待回放**（W10e）：參考玩家下 normal 約從 overclock 17% 到 shells 76%。成因已查到：W7a 合併（`bd7662d`）時只用 full 校正 NOVA；且差距取決於兩個未驗證的模型假設（多軌密集的注意力成本、共鳴多的曲子 NOVA 佔優勢）。**請製作人錄 redline 與 overclock（或 full）各 1～2 場 normal 回放**，驗證後再決定用一條規則或逐曲處理。星級維持 D14（勝率與密度無關，照勝率改星級會讓 night 變 ★5）。
- golden 沒有情境實際測到「玩家放 FOG 打 NOVA」與「凍結期間 NOVA 拍中」，目前靠 `new-cards`／`w10a2` 單元測試把關；之後新增 deck 情境時補上。（W10d 覆核）
- `npm test` 偶發 1 項失敗（2026-10-24，#90 合併前連跑四次中一次 352/353，失敗項目名稱沒有留下，之後未重現）。下次遇到請保存完整輸出。（模擬器修正）
- 今天量到的預設卡組勝率（FOG、ABSORB、OVERDRIVE，full：85.8／59.4／41.7，normal／hard／hell）比 W10a 紀錄（88.8／61.6／44.3）低 2～3 個百分點，原因未追查；已於 W10d 驗收時更新基準（見 W10d 的模擬估計表）。（模擬器修正）
- W10c5 天賦網格中「干擾」路線的數字是在 `--hex-rotate` 之前量的（只測到 FOG），要用 `--hex-rotate` 重跑；「節奏」路線要等 W10d 完成後重跑。（模擬器修正）
- FORESIGHT 的價值取決於 `--fore-att` 假設（hell +1 對 +11），W5 試玩時觀察被預知時玩家是否明顯輕鬆。（模擬器修正）
- **W11 寵物順延項**：本批只做流明（解除型，每場 1 次）。養成／升級／獲得、干擾型（吸能量）、攔截型、多隻收藏頁、PvP／線上／每日的標準化、NOVA 寵物、專屬美術都未做（`w11-guidance` §11）。若試玩覺得 1 次太無感，回到 2 次要接受 normal 約 +7 pp；若要 2 次又不想變強，得另定較弱的解除規則。
- **瀏覽器測試在低幀率環境的修正（2026-10-23，`fix/browser-test-env`）**：無頭＋軟體繪圖下首頁約 7 fps，許多測試的固定等待／逾時／零餘裕斷言會誤判。修法：`helpers.mjs` 新增 `OUT_DIR`（輸出資料夾不再寫死 `/workspace`）、`SLOW`／`T()`（`BA_SLOW` 逾時倍率，預設 1）；`latency` 改用可控時鐘；`home-panel`、`holo-ad`、`hex-physics`、`new-cards` 改成等條件達成；`cast-warning`、`glitch-ingame` 的門檻在 `BA_SLOW>1` 時放寬。一般機器行為與斷言不變。ffmpeg 要指到系統的 VP9 版（見 README 測試與腳本）。

### W6e2　疊層／共鳴寬限／施法預告（2026-10-21，`rules/w6e2-layers-harmony-cast`，PR #48 已合併）
- 引擎：`layerMeter` 與計分連擊分開，失誤／共鳴失敗降一層、STEAL 降兩層（`BA.layerDrop`）；`harmonyGraceMs: 400`（雙方，以按下時刻計）；NOVA 在第 4 拍決策、下一小節開頭生效，玩家施法排入下一小節（<1 拍再延）、每方最多 1 個排隊、曲尾退能量；`CONFIG.controlFx`＝FOG/LOCK/FAKE，同時最多 1 個＋16 步免疫（排隊時可預知→拒絕不扣能量；生效時才抵抗→退半；STEAL 不受限）。
- UI：預告倒數＋目標軌閃爍、排隊標籤、免疫標籤、層計量條、NOVA 面板 ×2／個人連線；教學 2 經引擎排隊。
- 校正：normal.skill 0.45→0.46（balance §14 W6e1／W6e2 對照）。黃金向量重擷，music-golden 未變。
- 未做（照裁決延後）：SWAP/SHIFT 量化；「預警」卡改設計留 W10a。

### W6f　規則推進移出 rAF＋輸出延遲校正（2026-10-21，`refactor/w6f-tick-latency`，PR #49 已合併）
- 迴圈：`scheduler()`（25 ms）＝`scheduleAhead()`＋`tick()`；`tick()` 推進規則（對局與教學）；rAF 只渲染，渲染前補一次 `tick()`（Q-G1）。
- 事件佇列在引擎內：`match.enqueue(e)` 唯一入口、`match.queue()` 檢視、`match.filter(fn)` 測試鉤子；`env.queue／env.q` 移除，sim 與 Node 測試同步改。
- 延遲：輸入取時＝`ctx.currentTime −（outputLatency／baseLatency［可關］＋手動值）`，只套輸入（Q-G2）；虛擬時鐘不補償。`src/latency.js`；手動值存 localStorage `ba.latencyMs`（−100～400，預設 0，Q-G8）；設定 > 音訊主控「延遲校正」。`AudioContext({ latencyHint: 'interactive' })`。
- golden（match＋music）全程逐位元不變；sim full／none 與 W6e2 完全相同（94.8／77.5／38.6／20.8，模擬估計）。
- 遺留：SWAP／SHIFT 個人化（Q-G9，另開小包）；曲間難度差（Q-G10，W5／W10）；畫面不延後對齊聲音（Q-G3，試玩後再議）；`e.timeStamp`（Q-G13）。


### W8　本地雙人 A 型（2026-10-22，`ccr-fa3a2a90-roglj0`，PR #56 已合併；後續 #58 對稱 HUD、#60 審閱遺留 2026-10-23 合併）
- 裁決：A 型；Q-J1～Q-J12 照 `docs/construction/w8-guidance.md` §6 建議。
- 引擎：`init.p2` 讓 `sides[1]` 成為人類；`withSide(i, fn)` 在 `sides[i]` 視角跑人類規則；鏡像牌堆同一步發給兩方，TIMESTOP 只讓自己略過；P2 的偽訊號亂數鍵 `'p2'`；雙人局沒有 NOVA 控制器。單人局 match-golden、sim-consistency 逐位元不變。
- 畫面：左右／上下分割（`ba.split2p`），P2 牌桌 `#half2`、對稱 HUD（P2 數值列 `#hudP2`、操作列 `#dock2`）、各自的狀態標籤與飄字、疊層取兩人較高者、左右分割時音效聲像。
- 輸入：`src/input.js`；雙人局 P1 `ASDF／Space／QWE`、P2 `JKL;／Enter／UIO`（`e.code`）；手把（面鍵＝軌道、RT＝共鳴、LB／RB／LT＝能力、Start＝暫停）；準備畫面有按鍵測試。
- 結算：平手比最大連擊、再比共鳴；不發獎勵、不加勝場、不觸發懲罰、不寫存檔。
- 測試：`tests/two-player.test.mjs`、`tests/input.test.mjs`、`tests/browser/two-player.mjs`。
- 後續（2026-10-23）：HUD 改為左右對稱（#58）——P2 有自己的數值列、操作列、疊層燈，法則橫條一條置中，P2 的能力卡與共鳴鍵可觸控；雙人局關閉雜訊類渲染（顆粒、掃描線、雨絲、閃爍、10 秒故障）並縮小透視地板（Retina 下兩塊 3400px 地板造成顯示卡記憶體不足、牌面閃成空白）；審閱修正：離開雙人局的縮放、準備畫面按鈕可用鍵盤、未分配手把不能暫停；#60：停牌補發跳過時停中的一方、雙人局時停結束光效。
- 差異與遺留：見指引 §9（只支援 2 人、上下分割未做面對面旋轉）。實體鍵盤、手把、平板、Android 待人工驗證。

### W10a　新卡第一批（2026-10-21，`feat/w10a-cards`，PR #50 已合併）
- 規則（Q-H1～Q-H15）：淨化 C20、誘餌 C15、反轉 R30（控制）、竊分 R35（非控制、30%／1 小節）；反制待命互斥（MIRROR→DECOY→ABSORB）；NOVA 卡池加反轉／竊分；版面個人化（SWAP／SHIFT／反轉只動收到的一方）。
- golden：三次重錄，差異見 `docs/acceptance-reports/w10a-golden-diff.md`；新 fixture deck-cleanse、deck-skim；music-golden 不變。
- sim：hard.skill 0.60、hell.skill 0.65；full／none 95.8／79.9／40.4／20.7（`balance-v0.4.md` W10a 節）。
- 測試：`tests/new-cards.test.mjs`、`tests/layout-personal.test.mjs`、`tests/browser/new-cards.mjs`（截圖 /workspace/h-*.png、h-cards.webm）；hex-physics、cast-warning 加新卡案例。
- 待辦：試玩見 acceptance-tests W10a；deck-skim 沒有覆蓋「NOVA 竊分被 MIRROR 反射」（Node 測試有）。

### W9a　引擎支援 3～4 個人類 side（2026-10-23，`feat/w9a-n-player-engine`，PR #62 已合併）
- `init.humans`（座位 1 起最多 3 個，超過丟錯；`init.p2` 是簡寫）；干擾目標改走 `targetOf(from)`（兩個 side＝對面，三個以上＝分數最高的對手）；排隊施法在排隊當下決定目標；竊分記施放者；`sideKey` 新增 `'p3'`／`'p4'`。單人與兩人局逐位元不變（新增雙人黃金向量，於重構前的引擎擷取）。
- 測試：`tests/two-player-golden.test.mjs`、`tests/n-player.test.mjs`；`tools/sim-2p.mjs --seats 3|4`。詳見 `docs/construction/w9a-guidance.md`；製作人 2026-10-23 同意 Q-K1～Q-K8 照建議，待區網試玩驗證。
- 目標規則 Q-K1（同分由種子決定的隨機）、Q-K4（STEAL 每目標限 1 次，僅三個 side 以上）、Q-K8（跳過打不進去的對手）已於 #65 實作（`targetOf(from, id, now)`、`world.stolen`）；兩個 side 的路徑與快照不變。

### W9b　區網多人原型（2026-10-23，`docs/construction/w9b-guidance.md`，PR #63 已合併；步驟 0 已完成〔#65〕，步驟 1 已完成〔#67〕，步驟 2 已完成〔#68〕，步驟 3 已完成〔#69〕，步驟 4 已完成〔#70〕，步驟 5 已完成〔#71〕，步驟 6 已完成〔#72〕，步驟 0～8 全部完成，待真機試玩）
- Node＋ws 伺服器（引擎落後緩衝 D）、客戶端 N 席預測引擎、對時、機器人座位、延遲注入與客戶端副本一致性測試、區網試玩包。Q-L1～Q-L5 已於 2026-10-23 全照建議定案（新增 `ws` 依賴；D 預設 250 ms、以環境變數調整、依曲速限制上限；客戶端只做迷你面板；斷線座位暫不處理；紀錄放 `server/logs/`）。
- **步驟 1 已完成**：`server/static.mjs`（靜態處理器，dev-server 與 server 共用；順手修了壞百分號編碼會讓行程崩潰、以及根目錄前綴比對過鬆）、`server/rooms.mjs`（與傳輸層無關的大廳：hello／ping／join／setup／start／ready，`cfgHash` 檢查，房主＝座位 0，開打前離開座位前移，比賽中離開只標記斷線）、`server/server.mjs`（同埠 http＋ws；`node server/server.mjs`）、`tests/server-lobby.test.mjs`（11 項，含真 ws）。與指引的差異：協定多一個 `prepare{seed, chartId, cfgHash, seat, seats, loadouts}`（`start` 之後才有 `startAt`，但客戶端要先知道譜面才能解碼音檔，所以分兩步：房主 start → 全員 `prepare` → 全員 `ready` → `start{startAt}`）；`room` 訊息帶 `seat`（收件者自己的座位）。`createLobby({ onStart })` 是步驟 2 的掛鉤，`input` 訊息目前只做狀態檢查。
- **步驟 2 已完成**：`server/sim.mjs`（純邏輯、無計時器：引擎只在固定 10 ms 格點與輸入時間戳上推進，輸入依 (時間戳, 座位, 到達序) 排序；已處理過的時間〔t ≤ 已處理格點〕＝遲到，丟棄並記入 `stats.late`；`effectiveD` 依曲速限制 D；`ranking` 為 Q-K5 順序）、`server/runner.mjs`（時鐘＋網路：模擬時間＝伺服器時鐘 − D，每 25 ms 推進，轉發跨玩家事件、座位狀態補丁 `seat`、`late`、`ranking`，結束寫 `server/logs/*.json`）、`server/bot.mjs`（沿用 sim-2p 拍牌策略＋定期施法＋共鳴；亂數由〔種子, 座位〕衍生）、`src/engine/online.js`（`BA.onlineDeal(chart, seed)`：伺服器與客戶端共用的牌堆／落牌計畫，dropChance 0、無同軌間隔——**步驟 6 的客戶端必須用它建牌堆**，index.html 的 `rebuildDeck` 用的是別的設定）。測試：`tests/server-sim.test.mjs`（10 項：節奏無關〔7／25／100 ms 與一次跑完逐位元相同〕、到達順序無關、同刻輸入、遲到不影響結果、邊界、名次）、`server-lobby.test.mjs` 增一項真 ws 整局（加速時鐘）。
- **步驟 3 已完成**：`server/botClient.mjs`（經 ws 的機器人客戶端：hello／join／ping 8 次取 RTT 最短者估偏移／prepare 建本機引擎／ready／依本機時鐘算歌曲時間送 `input`）、`tests/server-bots.test.mjs`（4 個機器人打完 practice：全員收到同一份名次，且伺服器結果＝把 `runner.inputs` 中被採用的輸入直接餵新的 `createSim`，逐位元一致；另一項客戶端時鐘偏差 2 s 的對時＋輸入採用率測試）。**限制**：機器人客戶端的本機引擎目前只吃自己的輸入、不套用伺服器事件，干擾後本機看到的牌可能與伺服器不同——這正是步驟 6／§4「客戶端副本一致性」要量的；伺服器分數仍是權威。測試用加速時鐘（5×）與 D=400 ms；加速時鐘會放大事件迴圈抖動，所以比對只用被採用（`ok`）的輸入，遲到者兩邊都不算。
- **步驟 4 已完成**：`server/netsim.mjs`（單向延遲模擬：固定延遲＋抖動＋偶發尖峰，先進先出像 TCP，尖峰會拖住後面的訊息）、`botClient` 新增 `link{up,down}` 與 `script`（到歌曲時間 t 才送出指定輸入，用來在不同延遲下重播同一份按鍵紀錄）、`tests/server-latency.test.mjs`（真時鐘；零延遲／50±30 ms／50±30 ms＋150 ms 尖峰三場同時開：無遲到、輸入全數採用、結果與直接餵引擎逐位元一致；另一場玩家 2 上行有 1.2 s 尖峰〔> D〕：遲到只發生在玩家 2、玩家 2 收到對應 `late`、其餘不受影響）。**這個檔跑約 65 秒**（真時鐘，practice 約 24 s ×3 輪），是 `npm test` 最慢的一項。連跑 4 次通過；曾有 1 次在第一項出現 `botClient timeout`；事後發現當時有另一輪延遲測試在背景同時跑（互搶 CPU），之後單獨跑 4 次＋整個 `npm test` 都穩定——**這類測試不要同時跑兩份**（`npm test` 單獨跑約 68 秒）。
- **步驟 5 已完成**：`server/timesync.mjs`（`sample`／`estimate`／`driftOf`，純函式；`botClient` 改用它；瀏覽器客戶端 `src/net.js`〔步驟 6〕要用同一套邏輯，屆時把它搬成 UMD 或複製）、`tests/server-time.test.mjs`（7 項）。量測【模擬估計】：偏移 ±2 s、RTT 20～300 ms、每向抖動 ±30 ms、10 次 ping，400 組最大誤差 26.1 ms（≤ 30 ms 目標）；3 次 ping 為 28.9 ms——**增加 ping 次數幾乎不改善最壞情況**，因為誤差由「最短往返那一次的上下行不對稱」決定，上界是抖動量本身。長期不對稱（例如 Wi-Fi 上行慢）估計不出來，誤差＝不對稱量的一半（有測試記錄）。比賽中每 10 秒 ping 一次只記錄漂移（`st.drift`），不調整。**目標 ±30 ms 的前提是 Wi-Fi 抖動 ≤ ±30 ms；真機的值要在步驟 8 的試玩紀錄裡看 `drift` 與 RTT。**
- **步驟 6 已完成（網路層＋客戶端副本＋一致性量測；瀏覽器介面是步驟 7）**：`src/timesync.js`（對時純函式，伺服器與瀏覽器共用）、`src/net.js`（`BA.createNetClient`：hello／ping 對時／ready／start 的歌曲時鐘／比賽中漂移紀錄，無遊戲邏輯，瀏覽器與 Node 共用）、`src/engine/online.js` 新增 `BA.createOnlineSim`（原 `server/sim.mjs` 的實作搬來，`sim.mjs` 變成薄殼）與 **`BA.createReplica`**（客戶端副本）、引擎公開 `cast(from, to, id, now, lane)` 多一個 `lane` 參數（LOCK 鎖的軌；不傳＝行為不變）、`server/botClient.mjs` 改為 net.js＋replica、runner 的 `seat` 補丁多帶 `T`（模擬時間）。**副本規則**：N 席引擎、自己的座位、只餵自己的輸入；自己排隊中的施法掛著（`castQ.at` 設為無限大）直到生效步才清掉，不在本機結算；別人對我的施法由伺服器的 `castQueued` 排程、在生效格點依 (生效步, 施法者座位) 呼叫引擎 `cast`；`seat` 補丁帶 `T`，與副本在 T 當時的歷史值比對，不一致就計數並把差額加回本機（保留預測、向伺服器收斂，能量上限 100）。**量測【模擬估計】**（`tests/server-replica.test.mjs`，4 機器人打完 practice，真時鐘，連跑 4 次）：零延遲與區網〔50±30 ms＋150 ms 尖峰〕兩種條件下，別人對我的施法結果比對 8～14 次**全部一致**、施法全部在生效前到達、**無法解釋的狀態不一致為 0**；補丁有 2～4 次「不一致但可解釋」——都是能量：我施放的牌被抵抗退一半能量（或 STEAL 命中 +25），副本沒有對方狀態無法預測，補丁差額剛好等於這些已知結果才算可解釋。過程中抓到並修掉兩個錯：到期施法的結算順序（原本倒序，與伺服器不同，造成「同一目標被兩人同時干擾」時結果相反）、差額修正時能量超過 100。**已知限制**：(1) 反射（對方 MIRROR）回到我身上的施法副本不會套用——伺服器的 `cast{reflected}` 事件到時副本沒動作，會變成不可解釋的不一致，尚未測到；(2) 副本的 `late` 輸入（被伺服器丟棄）已在本機生效，靠補丁差額收斂；(3) 練習曲只有 24 秒、施法 8～14 次，長曲與 STEAL／SKIM 等卡的覆蓋要在試玩與更長的測試補；(4) 對手的迷你面板只用 `seat` 補丁（`replica.others[i]`），沒有內插。
- **步驟 7 已完成（瀏覽器整合；選了「一套畫面改吃副本」）**：`index.html` 新增 `online` 狀態（`on`／`seat`／`net`／`replica`），單人與本地雙人完全不碰（`match-golden`、`two-player`、`smoke`、`npm test` 全過）。**接線**：(1) `clockNow()` 線上＝`ctx.currentTime − songStart`（歌曲時間，與伺服器、副本同一時間軸）；(2) `ME()`＝`match.sides[online.seat]`，`NV()` 線上回傳永遠 `on=false` 的替身（sides[1] 是真人，不能被當成 NOVA），`sideOf(sd)` 把畫面的 0 換成我的座位，`twoP()` 線上為 false；(3) `tick()` 線上改呼叫 `replica.runTo(clockNow())` 後 `flushDeals()`（**漏掉 flushDeals 時牌不會出現**，這是第一次實測抓到的）；(4) `scheduleStep` 線上只出聲：用「影子世界」（另建的 `createMatch` 世界）跑 `BA.scheduleRules`，`push` 空操作，避免與副本重複排程；(5) 輸入（拍牌／共鳴／能力）走 `replica.press` ＋ `net.send`；(6) 事件：`onOnlineEvent` 把座位換成「我＝0、其他人＝1」再交給既有的處理器，與我無關的事件略過；(7) 暫停鈕、Esc、手把 Start、分頁隱藏都不暫停；(8) 大廳（`#lan`：位址／名字／房號、座位名單、房主選曲與人數）、迷你面板（`#lanPanels`，來自 `replica.others`）、結算（`#resultLan`：名次表＋副本與伺服器不一致次數）。`BA.cfgHash()` 改為同步 FNV（瀏覽器在 `http://區網位址` 沒有 `crypto.subtle`），伺服器共用。**測試**：`tests/browser/lan-mp.mjs`（真瀏覽器＝座位 0 房主＋3 個機器人，打完 practice：房間流程、規則版本戳一致、副本引擎 4 席、迷你面板、不能暫停、結算名次＝伺服器、副本不一致 0）；headless Chromium 會擋掉連 `127.0.0.1` 的 ws（`ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS`），測試以 `chromiumArgs: ['--disable-features=LocalNetworkAccessChecks']` 關掉該檢查（`helpers.launchGame` 新增 `chromiumArgs` 選項）；一般 Chrome 同源 ws 不受影響，但**真機（手機瀏覽器連區網位址）要在步驟 8 的試玩確認**。**已知限制／未做**：目標選擇高亮（Q-K3 只有自動選目標，迷你面板只標「領先」）、被干擾時的對手施法預告畫面沿用單人的 NOVA 文字（「NOVA 準備施放…」已在線上關掉，castQueued 對我的預告畫面只剩既有的 `cast-warning` 路徑，**沒有逐項驗證**）、斷線／離開對局的按鈕（現在只能重新整理頁面）、手機版面（迷你面板在窄螢幕可能遮牌，未調）、機器人以外的真人輸入延遲未量測（步驟 8）。
- **步驟 8 已完成（區網試玩包）**：`npm run lan`（＝`node server/server.mjs`；8000 被 `npm run dev` 占用時印出友善訊息，改用 `PORT=8001 npm run lan`）啟動時印出本機與**區網位址**（給手機／平板開）；新增訊息 `report`：客戶端結算後回報對時（偏移／往返／誤差上界／樣本數／最近 30 次漂移）、遲到數、副本統計、user agent，伺服器白名單過濾後寫進同一份 `server/logs/<時間>-<房號>.json` 的 `reports[座位]`（機器人與瀏覽器都會回報，`tests/server-lobby.test.mjs`＋`tests/browser/lan-mp.mjs` 驗證）；`docs/acceptance-tests.md` 新增「W9b 區網多人原型」試玩表（10 項，含回答 Q-K1～K8 的觀察項）。**程式面 W9b 全部完成（步驟 0～8），剩下只有真機試玩。**
- **第一次真機試玩（2026-10-23，筆電＋OPPO 中低階 Android Chrome，`server/logs/2026-10-23T07-19-29-272Z-2780.json` 留作證據）**：手機端**畫面卡頓、按下去反應慢、最後中途離線**，玩不下去。日誌：手機座位只送出 2 個輸入、沒有任何輸入被判遲到（`late` 0）、伺服器落後量最大 0.045 s、手機沒走到結算也沒回報——網路層不是瓶頸，**手機的畫面／主執行緒被拖垮**（掉幀→輸入稀少→可能被瀏覽器砍頁或休眠→斷線）。對策（`fix/w9b-phone-lite`，待再試玩驗證）：線上局套用本地雙人的效能設定（`body.online`：縮小透視地板、關顆粒／掃描線、3D 背景低畫質＋靜音雨絲故障），**觸控裝置再把 3D 背景整個停掉**（`bg3d.setPaused`）；新增診斷：比賽中每 10 秒回報 `perf`（每幀間隔分桶 over50／100／250、最大幀間隔、分頁隱藏次數）、`dpr`／`mem`／`cores`／`screen`／`ua`，伺服器紀錄 `disconnects[{seat, simTime, code}]`（ws 關閉碼），客戶端在對局中斷線時回大廳並顯示原因（尚無重連）。**下一場試玩請先看 JSON 的 `reports[手機座位].perf`**：若 `over100` 仍很多，下一步是更積極的減載（關粒子／CSS 濾鏡、降低牌面特效），不是調網路；若 `disconnects` 的關閉碼是 1006 且 `hidden` > 0，是螢幕休眠／切 App（可加 Wake Lock）。另：`createServer()` 預設不再寫紀錄檔（PR #75），之前測試會把檔案寫進 `server/logs/`，已清掉。
- **第二次真機試玩（2026-10-23，同一支 OPPO，`server/logs/2026-10-23T07-31-49-021Z-4511.json`）**：仍「卡頓、延遲嚴重」。日誌：手機最後 10 秒平均 16.7 ms／幀、沒有超過 50 ms 的幀（**畫面並不卡**，但中途窗口被蓋掉，看不到全場）；往返約 6 ms、偶發 70～100 ms；只有 1 個遲到輸入；手機 18 次拍牌＝拍中 5、拍錯 10、陷阱 3，漏拍 66。**原因未確定**。查到並修掉一個真的錯（`fix/w9b-seat-view`）：座位不是 0 時，畫面的 `SD()`、共鳴 Σ、個人連線讀的是座位 0 的狀態——但這場沒人施法，兩席牌面相同，**實測把錯放回去測試仍通過，所以它不是這次的主因**。同 PR：定期回報不再蓋掉結算統計、`perf` 保留每 10 秒一窗的歷史（`perfHist`）、回報加上音訊延遲（`audio.base／out／lagMs／userMs`）；`lan-mp.mjs` 跑兩輪（瀏覽器當房主＝座位 0、以房號加入＝座位 1）。**下一步先問製作人**：同一支手機打**單人**是否一樣卡／延遲（一樣＝裝置或音訊延遲問題，先用遊戲內延遲校準；只有線上才卡＝線上問題）；「延遲」是音樂和牌對不上，還是點了慢一拍。
- **手機卡頓的真正原因（2026-10-23，USB 接 OPPO CPH2783／Android 16／Mali-G57 MC2，用 Chrome 遠端除錯在手機上量）**：**單人對局就只有 5～6 fps**（每幀約 200 ms，沒有 JS 長任務＝瓶頸在繪製），選單 51 fps。逐項關閉量測：關濾鏡／陰影／混合模式／3D 背景／粒子畫布都沒差；**關掉地格 `.floor`、或停掉它的動畫、或攤平 3D → 60 fps**。地格捲動原本是 `background-position` 動畫，每幀重畫整片 3400px 遮罩圖層。修正（`perf/floor-transform`）：格線改畫在 `.floor::before`、用 `transform: translateY(90px)` 捲動（只走合成器、不重畫），外觀相同；觸控裝置另把地格縮成 2000px。手機實測：5～6 → **57 fps**。之前兩次區網試玩的「卡頓、延遲、拍錯、斷線」都是這個造成的，不是網路（網路日誌一直正常）。**量手機的方法**：`adb reverse tcp:8002 tcp:8002`＋`adb forward tcp:9222 localabstract:chrome_devtools_remote`，用 CDP 經 browser 端點 attach 到遊戲分頁（不碰其他分頁），在主世界（`isDefault` 的 context）執行；index.html 的主程式包在 IIFE 裡，量測時要用拆掉 IIFE 的頁面（同 `tests/browser/helpers.mjs` 的作法）。注意：每次 Bash 指令結束 adb daemon 會被收掉，reverse／forward 要和量測放在同一個指令。另外看到：手機直向時 NOVA 面板蓋住牌桌（版面問題，未處理）。
- **手機對局版面（2026-10-23，`feat/mobile-game-layout`，製作人在 OPPO 上直向／橫向試過「大致 OK」）**：新檔 `src/mobile.css`（載入在主題檔之後；只作用在 `body.in-game:not(.two-p)`）。橫向（`orientation: landscape` 且高度 ≤ 500px）原本 HUD＋法則框＋段落條＋操作列疊起來就吃掉整個高度、看不到牌；改成三欄：左欄分數／Groove／暫停／法則（只留一行）、中間牌桌、右欄共鳴鍵（最上、最大）＋三張能力卡。直向（寬 ≤ 520px）：法則框一行、段落條 6px 無字、NOVA 面板縮成小卡（不再蓋牌）、狀態標籤縮小且最多 3 個、共鳴鍵去掉說明、按鈕最少 48px。`#viewport` 的 ResizeObserver 改成對局中都會重算牌桌縮放。**還沒做**：選單／選曲／構築／結算／區網大廳的橫向版面（橫向時只看得到上半部、要捲動）；直向牌還偏小（`resize()` 依寬度算縮放，360px 寬約 0.53），可再調鏡頭與軌距。
- **手機選單類畫面橫向（2026-10-23，`feat/mobile-screens`）**：`src/mobile.css` 加一段「手機橫向：選單類畫面」：所有 `.screen` 縮留白與標題；主選單三個主按鈕並排；選曲改成「卡片輪播｜按鈕直欄」、卡片縮成 150×210（選中的卡有 translateZ 前推，要比可用高度矮）、整頁不用捲動；結算數值格 6 欄。構築、區網大廳、本地雙人準備頁仍要捲動（較短）。**沒做**：直向牌偏小——`resize()` 的縮放被寬度卡住（360px 約 0.53），放大會讓 4 軌時外側的牌超出畫面或重疊，要改軌距（`LAYOUTS`、`xf`）與鏡頭，另開工作。`home-panel.mjs` 在 `main` 上本來就失敗（`#mTrain clear of bottom bar`），與這次無關，尚未處理。
- **下一步（續作從這裡開始）**：製作人用 3～4 台真實裝置（含一台手機）照 `docs/acceptance-tests.md` 的 W9b 表試玩，把 `server/logs/` 的 JSON 與觀察貼回。依結果決定：(1) 手機版面（迷你面板會不會擋牌）；(2) D 的預設值與上限（看 `late`）；(3) 目標規則（Q-K1～K8，寫回 W9a 指引）；(4) 是否補「離開對局」按鈕、斷線機器人代打、手動選目標、目標高亮。W9 後續（帳號／大廳列表／重連／防作弊／部署／獎勵發放，見 w9b-guidance §0 非目標）都還沒開始。
- 引擎已經是無頭的：`input(side, act, now)`、`advance(now)`、`enqueue(e)`；`tests/n-player.test.mjs` 與 `tools/sim-2p.mjs --seats N` 就是伺服器主迴圈的雛形。注意：引擎在 `input`／`advance` 之外讀時間會得到 `env.now()`（固定值），公開的 `targetOf(from, id, now)` 因此要傳 `now`。
- 守門測試（任何引擎改動都要跑）：`npm test`（含 `two-player-golden`、`n-player`）、瀏覽器 `match-golden`、`two-player`、`smoke`。

### W10a2　法則脈動、鬼牌、時停結束獎勵（2026-10-22，`feat/w10a2`，PR #51 已合併）
- 法則提示細緻呼吸、連續領取優化、NOVA 與玩家都會拍鬼牌、jokerTrap 清理、時停結束獎勵（回升 1 層；已在最高層改 +10 能量，`CONFIG.abil.TIMESTOP.endLayers／endEnergy`）。
- 校正：hard.skill 0.52→0.54、hell.skill 0.57→0.585（full／none 估計 95.7／77.0／43.5／23.5，見 `CONFIG.nova` 註解與 `docs/acceptance-reports/w10a2-golden-diff.md`）。詳見 `docs/construction/w10a2-guidance.md`。

### 模擬器修正：FORESIGHT 假設、干擾卡輪流施放、OVERDRIVE 出卡條件（2026-10-24，PR #90、#91 已合併）
- 起因：天賦網格裡節奏與干擾兩條路線偏弱，先查是不是模擬器沒算到卡的好處。三個新旗標都預設關，不新增亂數抽取；關閉時 none／預設／節奏／FOG,LOCK,STEAL／OVERDRIVE 的 sim 輸出與改動前逐字相同；不改 `src/config.js`、golden 不變。
  - `--fore-rt`／`--fore-att`／`--fore-harm`（#90）：預知期間的玩家模擬假設。效果幾乎全來自 `--fore-att 1`（免掃描、換軌注意力成本）：FORESIGHT 單帶 hell +1 → +11。這是對真人的猜測，**要靠試玩確認**，所以預設 0。
  - `--hex-rotate`（#90）：smart 玩家輪流放干擾卡。原本帶 FOG 時 LOCK、STEAL 從不施放，「干擾卡組」與掠奪天賦實際只測到 FOG。附帶修正：干擾卡被引擎拒絕時，非干擾卡（例如 ABSORB）也有機會施放。
  - `--cast-log`（#90）：輸出最後附上玩家每場平均成功施放各卡的次數。
  - `--od-any`（#91，Q-N1）：smart 玩家不等連擊 8 就放 OVERDRIVE（卡面沒有這個條件）。OVERDRIVE 單帶 hell +0 → +11。預設卡組開這個旗標反而變差（hell +23 → +20，搶 FOG／ABSORB 的能量），所以維持預設關。
- 各卡單帶（full、2000 場、校正玩家，hell 比不帶卡多出的勝率百分點）：FOG +18、STEAL +12、OVERDRIVE +11（`--od-any`）、LOCK +3、FORESIGHT +1、TIMESTOP −5。後續 card-design-review 與試算見 W10d 指引。
- 發現：疊層只影響音樂與畫面、不影響得分（天賦 `flowMult` 例外），所以 W10a2 的 TIMESTOP 結束獎勵對勝負沒有作用。
- 測試：`npm test` 353/353；`sim-consistency` ok。#90 合併前連跑四次，其中一次 352/353（失敗項目名稱沒留下，之後未重現，見 §6）。

### W10d　卡牌平衡第一批（2026-10-24，`feat/w10d-card-balance`）
- 製作人裁決 Q-N1～Q-N6 照建議：TIMESTOP 凍結期間 NOVA 不得分（只在對 NOVA 時）、費用 25、每場最多 3 次；LOCK 費用 30、補實作 Lv3「鎖 2 軌」；FOG 打 NOVA 改成命中 ×0.75、共鳴 ×0.7（NOVA 放 FOG 打玩家不變）。OVERDRIVE、FORESIGHT 不改。
- 施工順序：FOG → LOCK 費用 → LOCK Lv3 → TIMESTOP → UI → 重校驗收（指引 §5）。golden 重錄獨立提交，附 `docs/acceptance-reports/w10d-golden-diff.md`。
- 規則落地：
  - FOG：`novaAi` 的命中 `skill × 0.75`、共鳴 `× 0.7`；陷阱維持 0.5；NOVA 放 FOG 打玩家不變。
  - LOCK：費用 35 → 30。Lv3「lanes」分支改鎖 2 軌（`lock = { id, id2, until }`，`id2` 取 `id` 之後下一條啟用軌、循環；只剩 1 條時 `id2 = null`）；Lv1／Lv2／Lv3-duration 維持 `{ id, until }`，不新增亂數。
  - TIMESTOP：費用 20 → 25、每場最多 3 次（`side.stopUses`，第 4 次回 `{ ok:false, reason:'limit' }`、不扣能量）；單人對 NOVA 凍結期間 NOVA 的得分與扣分都為 0，連擊／能量／命中／共鳴照算。多人類局不套用（Q-N7 暫照建議）。
- UI（步驟 5）：卡面文字（單人「NOVA 這段時間的命中不加分」／雙人「對手照常」、標明每場 3 次）；NOVA 分數旁靜態 `FROZEN`（無動畫、不重疊）；用完 3 次卡格變灰並顯示 `0/3`；`timestopLimit` 事件沿用 `castBlocked` 的 shield。
- 施工中發現並修正：凍結判定原本只比 `curStep() < stopUntil`，開局前 `curStep()` 是 −1，會在 `stopUntil = 0` 時誤判成凍結（`nova.mjs` 的 NOVA 計分測試拿到 0 分）。已加 `stopUntil > 0`（`17ee4d4`），golden 不變。
- 測試：`npm test` 364/364；`match-golden` 9/9、`music-golden`、`sim-consistency` pass；瀏覽器 `timestop-ui`（新）、`under-card`、`timestop-end`、`personal-fx`、`feedback`、`nova`、`two-player`、`smoke`、`full-flow`、`new-cards`、`hex-physics`、`manifest`、`real-file` pass。`two-player` 曾偶發一次「P1 操作列貼中線」差 2.9px（容忍 2px），重跑即過。

**模擬估計（施工後，full、2000 場、種子 20261018、校正玩家 0.7／0.60s）**

| 卡組／旗標 | easy | normal | hard | hell | 備註 |
| --- | --- | --- | --- | --- | --- |
| 不帶卡（`--player-cards none`） | 95.3 | 77.1 | 39.8 | 18.3 | 目標 94.5／77.7／40.6／20.5，差 +0.8／−0.6／−0.8／−2.2（皆在 ±3 內） |
| 預設卡組 FOG,ABSORB,OVERDRIVE（`--hex-rotate`） | 96.9 | 86.8 | 57.0 | 34.1 | hell 比不帶卡 +15.8（W10a 約 +21.5；指引試算 +16） |
| 只帶 FOG（`--cast-log`） | 97.0 | 84.3 | 51.5 | 30.3 | hell +12.0（施工前 +18；指引試算 +9）；每場放 11.35 次 |
| 只帶 LOCK（`--cast-log`） | 95.0 | 79.0 | 45.9 | 25.3 | hell +7.0（施工前 +3；指引試算 +5）；每場放 9.47 次 |
| 只帶 TIMESTOP（`--cast-log`） | 95.8 | 79.0 | 44.0 | 23.1 | hell +4.8（施工前 −5；指引試算 +6）；每場放 2.22 次，上限 3 次幾乎不觸發 |
| 節奏卡組 OVERDRIVE,FORESIGHT,TIMESTOP（`--od-any`） | 96.0 | 79.5 | 48.8 | 28.2 | hell +9.9；Q-N10 留待下一批重審 |
| night／shells 不帶卡 | 90.0／99.5 | 56.7／96.4 | 22.1／78.9 | 7.9／59.4 | 逐曲基準，不套用 full 的 ±3。W10d 前（`b82da9d`）night 90.1／57.9／19.9／9.0、shells 99.6／96.3／77.8／59.1，W10d 本身的影響在 ±2.2 內（覆核更正） |

- 判讀：full／none 四級都在 ±3 內，NOVA `skill` 不用動。FOG 仍是單卡增益最大的一張（hell +12），但已從 +18 收斂；LOCK 降價後比試算強一點（+7 vs +5），TIMESTOP 從負值轉正（+4.8）。三張都不到需要立刻再改費用的程度，等試玩後再定。
- 待裁決：Q-N7（多個人類對 NOVA 時 TIMESTOP 擋不擋 NOVA 得分）、Q-N8（LOCK Lv3 只剩 2 條啟用軌時鎖滿盤面，先照建議接受）、Q-N9（FOG 與 REVERSE 打 NOVA 的數字相同）、Q-N10（節奏卡組三張搶能量，`--od-any` 時 TIMESTOP 每場 0 次）。
- 已合併：PR #95（2026-10-24），merge commit `7153dab`。
- 覆核（2026-10-24，`fix/w10d-review`）：
  - 規則：TIMESTOP 凍結中再放改為拒絕（`reason: 'active'`），不扣能量、不計次、不改凍結時間（製作人同意）。原本會浪費 1 次次數與 25 能量，並把凍結時間重新起算。`playerAi` smart 本來就會避開；greedy 的 sim 數字會略變。
  - 單人對 NOVA 的狀態列改為「❄ 時停（NOVA 不得分）」，雙人局維持「只有你」。
  - 雙人局能量不足的提示改回引擎回傳的 `e.cost`（與單人局一致）。
  - 文件更正：shells／night 相對 W10a 的變化不是 W10d 造成的（見上表與 `balance-v0.4.md`）。
  - 次數上限改成共用寫法（`fix/maxuses-generic`）：`BA.abilUses`／`BA.abilSpent`（`match.js`，對照表 `USE_KEYS`，欄位名沿用 `stopUses`，快照與 golden 不變）；引擎、`playerAi`、畫面都改讀它；卡面文字的次數與結束獎勵改讀 `CONFIG.abil.TIMESTOP`，不再寫死 3。
  - 已驗證：凍結期間 NOVA 照常收牌、照常拍中但不加分（sim 計數 800 場：凍結中 NOVA 拍中 710 次、得分加總 72，全場 285 萬）；deck-tempo 的 NOVA 分數不變是因為那三個凍結小節 NOVA 剛好沒拍中。

### W10e　參考玩家與 NOVA 一次性校正（2026-10-24，`feat/w10e-reference-player`）
- 起因：NOVA skill 5 天改了 16 次，每次只對 full、只對未驗證的「校正玩家」；製作人要求不能再用機器人模擬當數字依據。另一個放棄的方案（每曲每難度 44 個係數）沒有提交。
- 參考玩家：製作人 4 場 shells normal 回放（2 勝 2 敗、命中 53%、Perfect 64%）擬合為 p 0.6、反應 0.50 s／0.45、誤拍 ×2、共鳴延遲 0.8 s（`sim-nova --ref`）；新增 `tools/sim-suite.mjs` 全曲校正表。不加 `--ref` 時 sim 輸出與改前逐字相同。
- 校正：目標 easy 80／normal 50／hard 25／hell 10（11 首中位數，±5），只動 skill 0.40／0.41／0.54／0.585 → 0.34／0.36／0.43／0.50；2000 場中位數 82.0／52.2／27.5／8.8。
- golden：9 個 match-golden 重擷（`docs/acceptance-reports/w10e-golden-diff.md`）；雙人與音樂 golden 不變。`npm test` 366/366；55 支瀏覽器測試通過（two-player 一次 3px 版面偶發，重跑皆過）。
- W10d 卡牌用參考玩家重量（只記錄）：OVERDRIVE +9、STEAL +6、FOG +5、TIMESTOP +4、LOCK 與 FORESIGHT 約 0（hell 中位數差）；見 `balance-v0.4.md` §15。
- 未處理：曲目差距（normal 約 17%～76%），等 redline 與 overclock／full 的真人回放（見 §6）。
- 已合併：PR #102（2026-10-24），merge commit `7028b4d`。
- 同日另修（PR #101，`eb2bc4e`）：玩家被 LOCK 時，換軌（SWAP／SHIFT／REVERSE）移動軌道，鎖鏈不再留在原地——兩端錨點改為每幀跟隨該軌（`hexPhysics.js`），`hex-physics.mjs` 加跟隨測試。

### W11　寵物助手第一批：流明（解除型，2026-10-27，`feat/w11-pet-assistant`）
- 方向：Q-P1 採 A——寵物只解除 NOVA 放在玩家身上的負面控制（FOG／LOCK／FAKE／REVERSE），不碰節拍、不加分、不給能量、不改牌堆。只在對 NOVA 的單人 PvE 生效；雙人、線上、每日、教學、練習一律停用。指引見 `docs/construction/w11-guidance.md`。
- 規則：NOVA 的控制命中並套用後，流明自動解除 1 個，優先序 FOG → LOCK → REVERSE → FAKE；不改 `immuneUntil`、不給額外免疫、不清 SKIM／STEAL／shield／mirror／decoy；剩餘 ≤4 步（1 拍）不浪費次數（FAKE 只看 `fakeLeft`）。`side.pet` 只在裝備時建立，未裝備時狀態快照與既有 golden 逐位元不變。
- 數值：原規劃每場 2 次／冷卻 32 步。`sim-suite`（11 首、2000 場、參考玩家）2 次讓 normal 中位數 +7.3 pp（52.2→59.5），超出 +2～4 pp 目標；冷卻 48／64 仍有 +5～6 pp（NOVA 施法間隔長，冷卻幾乎不綁）。依指引先降次數：**每場 1 次**，normal +2.4、hard +2.5、hell +2.4、easy +1.0。冷卻 32 步保留在資料中（單次用不到），供未來多次寵物。NOVA `skill` 未動。
- 存檔與 UI：`profile.pet = null`、`profile.pets = { LUME: true }`；讀檔與匯入存檔都跑 `BA.normalizePets`（未知／未擁有就卸下）。構築頁新增「搭檔」區塊（圖示、說明、裝備／卸下），戰鬥 HUD 新增晶片（剩餘次數；可用外框、冷卻、用完變灰；手機只留圖示＋次數），觸發時晶片閃一次＋外擴金環＋牌面短光暈＋牌面下方飄字「流明 解除 <效果>」。
- 無素材動畫：裝備後構築頁圖示待機呼吸光（3.4s）；觸發時晶片 `::after` 金環（600ms）與 `#pops` 內的牌面光暈（600ms，夾在能力列上方、同時只留一個）。全部 CSS／DOM，不碰引擎、golden、sim；減少動態（OS 設定或 `profile.reducedMotion`）只留靜態文字與晶片色閃。
- 回饋：新增事件 `petAct`（`docs/design/feedback-matrix.md` 第 16 列；音效沿用 `cleansed` 的 skill 音）。
- 回放／模擬：回放 meta 記錄 `pet`，`BA.buildSoloMatch` 依此重建；沒有 `pet` 的舊回放照舊。`tools/sim-nova.mjs --pet LUME`（`sim-suite` 也通）。
- 施工中修正：① HUD 晶片在歌曲前導（步數為負）誤判冷卻——步數夾到 0。② 引擎的流明備援資料原本是 `var`，在 `createMatch` 開頭正規化寵物時尚未賦值，導致只載引擎的 Node 測試拿不到備援——改成函式。③ 本地雙人的 P2 人類 side 也有 `on = true`（畫面用），`petReact` 需明確檢查多人類局旗標，不能只靠 `rivalOn()`。
- Golden：既有 9 個 fixture 不重錄、逐位元不變；新增 `deck-pet`（full、種子 4244、hell、每 4 小節用卡、`pet: 'LUME'`），實際記錄到第 240 步解除 FAKE。原本想帶 CLEANSE 當對照，但流明會先清掉控制，CLEANSE 永遠沒機會施放，改為 DECOY／REVERSE／OVERDRIVE。
- 測試：`npm test` 383/383；`match-golden` 10/10、`music-golden`、`sim-consistency` pass；瀏覽器 `pet-ui`（新；含待機呼吸、金環／光暈、減少動態、手機光暈不出界）、`replay`、`pve-growth`、`timestop-ui` pass。
- 待製作人：試玩「每場 1 次」是否太無感；若要 2 次，需接受 normal +7 pp（或另定較弱的解除規則）。養成／升級／獲得、干擾型、PvP 標準化、NOVA 寵物、正式美術都順延（指引 §11）。
- 未開 PR、未合併（等製作人試玩與指示）。

### W12　寵物系統第二批（2026-10-27，`feat/w11-pet-assistant` 延續）
- 指引：`docs/construction/w12-guidance.md`。分四段：W12a 發現／解鎖、W12b 收藏頁＋第二隻「宵」（吸能量）、W12c 羈絆等級、W12d Blender 正式美術。
- **W12a（✅）**：新存檔 `pets: { LUME: false }`；第二場 PvE 勝利後由 `BA.petUnlockCheck` 寫入擁有表，`finish()` 延遲 700ms 顯示揭示視窗 `#petGet`。未擁有時構築頁只顯示灰階剪影、「？？？」與「再贏 N 場」，不提前破梗。舊存檔沒有 `pets` 欄位者透過 `adoptSavedProfile()` 在合併 `freshProfile()` 前判定，視為已擁有；匯入存檔同一條路徑。揭示可「裝備並繼續」或「之後再說」，Esc／點背景只關閉，擁有狀態已存檔。
- 修正：原本讀檔 `Object.assign(freshProfile(), raw)` 會先補上 `pets.LUME = false`，讓 `normalizePets` 的舊存檔寬容永遠不成立；改在合併前檢查原始資料。
- 測試：`tests/pets.test.mjs` 新增解鎖邊界；`tests/browser/pet-unlock.mjs`（新）涵蓋新存檔鎖定、第一勝進度、第二勝揭示、裝備／之後再說、重整、舊存檔寬容、桌機與手機不出界。`npm test` 385/385、`pet-ui` 與 `match-golden` 10/10 全過。
- **W12b（✅）**：收藏頁 `#petDex`（桌機 2 欄、手機 1 欄；未擁有灰階＋「？？？」＋解鎖進度；一次只能裝備 1 隻，切換同步構築頁）與第二隻寵物「宵」（`NOCT`，干擾型／吸能量）。
- 宵的規則：`petTick()` 在 `humanTick()` 每步檢查，`uses < 6`、`curStep() >= nextAt` 時吸 `min(NOVA 能量, 18)`；`uses++`、`nextAt = st + 32`、發 `petAct`（`cleared: 'ENERGY'`, `amount`）。NOVA 能量為 0 時只推遲 `nextAt`，不扣次數。只在單人 PvE；雙人、線上、每日、教學、練習停用。不造成控制、不觸發免疫、不改分數／牌堆。
- 數值校正：初稿 6 能量／4 次（normal 50.4，比基準 52.2 還低，幾乎無感）→ 18 能量／6 次（easy 82.9／normal 54.4／hard 29.5／hell 11.7；normal +2.2 pp，四難度絕對值都在 25±5／10±5 內）。20／6 會讓 hard 30.9 超出上緣，不採用。
- 存檔：`freshProfile().pets = { LUME: false, NOCT: false }`；`unlockWins: 6`。`BA.petUnlockCheck` 依 `BA.PETS` 順序一次只發一隻，兩隻都達成時先發流明、下一次檢查再發宵。
- 引擎：`normalizePet` 只對 `role === 'drain'` 加 `nextAt`；流明的狀態快照與既有 golden 逐位元不變。`petReact` 加 `role === 'cleanse'` 守門，宵不會解除控制。
- HUD：晶片依寵物顯示名稱與次數；宵顯示「下一次 N 步後」，觸發飄字「宵 吸取 18 能量」。
- 測試：`tests/pets.test.mjs`（NOCT 資料、6 勝解鎖、依序解鎖）、`tests/pet.test.mjs`（18／6、沒能量不扣次數、不解除控制、雙人停用）、`tests/browser/pet-dex.mjs`（新，收藏頁＋裝備切換＋鎖定＋HUD）、`match-golden` 新增 `deck-noct`（117 trace rows）。`npm test` 391/391、`pet-dex`／`pet-ui`／`pet-unlock` 桌機＋手機 PASS、`match-golden` 11/11 PASS。
- **W12c（✅）**：羈絆等級。每隻寵物獨立 `profile.petBond[id]`；**裝備該寵物並在 PvE 勝利**時 +1（輸局、雙人、線上、每日、回放不計）。Lv1（0）→ Lv2（3 點）→ Lv3（8 點），上限 Lv3。
- 效果（只加小地方，不增加次數、不改間隔）：流明 Lv2／Lv3 解除時回復 4／8 能量（受能量上限限制）；宵基礎吸能量由 W12b 的 18 降為 **16**，Lv2／Lv3 各 +1／+2（最高回到 18）。降基礎是因為 18／6 已吃掉 hard 的容許上限（29.5，目標 25±5），16／6 量測 82.8／54.4／29.6／11.5，與 18／6 在誤差內，升級後不會超過原本校正過的強度。20／6 的 hard 30.9 超出上緣，不採用。
- 引擎：`normalizePet` 加 `level`，但 **Lv1 不寫欄位**，既有 golden 的狀態快照與事件逐位元不變；`petReact` 依等級回能量、`petTick` 依等級加吸能量，`petAct` 只在有回能量時才帶 `refund`。回放 `pet` 可以是字串（舊／Lv1）或 `{ id, level }`，錄製與重播都保留等級。
- 存檔：`freshProfile().petBond = {}`；舊存檔缺欄位視為 0、不追溯，第一次增加時才建立。`BA.petBond`／`petBondLevel`／`petBondNeed`／`petBondAdd` 是唯一入口。
- 顯示：構築頁搭檔標題「流明 Lv2 · 3/8」；收藏頁卡片顯示等級、羈絆進度與 Lv2／Lv3 效果（未擁有不顯示）；結算勝利時多一行「宵 羈絆 +1（Lv1 · 1/3）」，升級時「宵 的羈絆提升到 Lv2！（吸取量 +1）」。
- 測試：`tests/pets.test.mjs`（門檻、每隻分開、升級只回報一次、舊存檔補 0）、`tests/pet.test.mjs`（流明回 4／8 含上限、Lv1 不多帶欄位、宵 17／18）、`tests/replay.test.mjs`（等級與回復量重播一致）、`tests/browser/pet-bond.mjs`（新，構築／收藏顯示、勝利 +1 與升級、輸局不加、Lv3 真的進對局、舊存檔從 0 開始、桌機＋手機）。
- sim：`tools/sim-nova.mjs --pet-level 1..3`。宵 Lv3 回到 18／6（82.9／54.4／29.5／11.7）。流明在參考玩家（不用卡）下沒有可測差異（83.0／54.6／30.0／11.2）；改用 5 首、每首 1000 場、`--player-cards smart` 比較 Lv1 與 Lv3：76.1／47.3／22.7／8.7 對 77.5／47.8／19.7／9.3，在模擬誤差內。
- **W12d（✅）**：正式美術。Blender 建模腳本 `tools/pet-art.py`（collection `PetArt`，不動 `HeavyOni_Armature`）產出兩個低多邊形圖騰：流明＝金色渾天儀（1974 頂點／3912 三角面），宵＝紫羅蘭月牙球（1164／2308）。轉檔 `tools/build-pet-models.mjs`：bbox 置中量化成 int16 位置＋uint16 索引、base64 內嵌為 `assets/models/pet-<id>.js`（掛 `BA.petModels`，46.7 KB／27.8 KB），`file://` 直開可載入、不新增外部請求。
- 檢視器 `src/petArt.js`（`BA.petArt`）：three.js 小型 renderer（`antialias`、DPR 上限 2），`core` 發光／`frame` 金屬／`shard` 碎光三種 `MeshStandardMaterial`＋霓虹 `LineSegments`＋背後柔光 sprite；待機只左右擺動 ±0.3 弧度（整圈旋轉會讓環與月牙在側面變成一條線），揭示視窗用 `intro` 由小放大 0.7 秒。只在可見時 `requestAnimationFrame`、`document.hidden` 跳過、卸載即 `dispose()`。
- **座標與尺寸（本段真正的坑）**：Blender 是 Z 軸向上、three 是 Y 軸向上，匯出的 `size` 是 `[寬, 深, 高]`，直接畫會「躺平」。解法是在**解碼時換軸**（`x, z, -y`；純旋轉、det = +1，三角形繞向不變），不靠 group 旋轉，group 的 rotation 才留給動畫。相機（`z=3.3`、`fov 28`）可視高約 1.65，而模型高 1.42～1.55，因此統一縮到 `1.2 / max(size)`（流明 0.774、宵 0.845），柔光同步乘 fit。
- 退回：沒有 three、沒有模型、WebGL 不可用，`BA.petArt.mount()` 回傳 null，畫面保留原本的 SVG（`BA.petIconSvg`）；未擁有的寵物不掛 3D，維持灰階剪影。戰鬥 HUD 仍用 SVG。
- 偏離指引：構築頁搭檔框（38px）維持 SVG，不掛 3D——每個 renderer 都是一個 WebGL context，為 38px 多開一個不划算，小尺寸下線框 SVG 也更清楚。收藏頁（104px）與揭示視窗（150px）才用 3D。
- 測試：新增 `tests/browser/pet-art.mjs`（桌機＋手機）驗證模型可載入且頂點 > 0、換軸後直立且高度落在 1.2、收藏頁掛 canvas／鎖定留 SVG、揭示視窗 intro 收斂到 fit、關閉即卸載、減少動態固定 0.42 弧度不轉、版面不溢出。`pet-dex.mjs`／`pet-unlock.mjs` 的圖示斷言改為接受 `svg|canvas`（3D 掛上後 `.pet-dex-icon` 會被 canvas 取代）。`npm test` 398/398、`pet-art`／`pet-dex`／`pet-ui`／`pet-unlock`／`pet-bond` 桌機＋手機 PASS、`match-golden` 11/11 PASS。
- 待辦：`B6`（存檔篡改懲罰的 🤡 誤判與演出外洩）已記錄在 `docs/backlog.md`，不影響 W12d。2026-10-28 已寫施工指引 `docs/construction/b6-guidance.md`，同日裁決方案 B、施工完成並合併（PR #107，`b817a33`）。

### W13　寵物生效演出與升級演出（2026-10-28，`docs/w13-pet-vfx`，PR #106 已合併）
- 分支 `docs/w13-pet-vfx`，merge `50159bb`；指引與施工同一分支（`docs/construction/w13-guidance.md`），Q-P22～Q-P47 全部照建議裁決。
- **W13a**：新增 `src/petFx.js`（時間軸、3D 圖騰、光束／碎裂／能量流）、`src/petFxTex.js`（灰階遮罩）；`#petTag` 只寫寵物名，不走 `#pops` 浮字列。流明四拍：晶片閃 → 圖騰飛出 → 光束命中控制 → 碎裂 → 回位；宵：`#rvEn` 立即下降＋殘影 → 粒子沿弧線回圖騰。三主題、減少動態（只色閃＋靜態名牌）、`?nophys` 2D 退路。
- **W13b**：結算頁升級卡（≤1.6s、不擋 `#rCta`）、收藏頁補播一次短版；`profile.petSeen` 只記已看過的等級，不進 checksum。
- 測試：`pet-vfx`、`pet-vfx-reduced`、`pet-vfx-perf`、`pet-levelup`（桌機＋手機）；`match-golden` 11/11、`music-golden` 逐位元不變。
- 已知：`pet-vfx-perf` 的 long task 門檻在無頭 SwiftShader 上連 `main` 也會偶發失敗，屬環境問題；實機量測留給 gavin（M1）。

### W14a　寵物每階段形態（2026-10-28，`feat/w14a-pet-forms`，PR #109 已合併）
- merge `cae92c0`；形態跟著羈絆等級自動切換，不新增存檔欄位。Lv1＝W12d 模型、Lv2＝程式化配件＋調色、Lv3＝Blender 新輪廓（`pet-lume-f3.js`／`pet-noct-f3.js`，≤50 KB）。
- `src/pets.js` 加 `forms`／`BA.petFormName`／`BA.petForm`；`src/petArt.js` `buildTotem(id,{form})`、`makeView` morph；收藏頁三顆形態鈕、升級卡變身（舊→白光→新，≤1.6s）。
- 測試：`pet-forms`、`pet-art`、`pet-levelup`、`pet-models`；`match-golden` 逐位元不變。

### W14d　寵物圖鑑展示頁（2026-10-28，`feat/w14d-pet-showcase`，PR #110 已合併）
- merge `77eb391`；新增 `#petDetail`：大 3D 舞台、進化鏈、風味文、完整規則、三階數值、羈絆；進頁自動播一次進化（可跳過、可重播），減少動態直接顯示最終形態。
- `src/petArt.js` 加 `chain`／`play`／`skip`／`setForm`／`snapshot`／`drag`；`src/pets.js` 加 `lore`／`BA.petStageInfo`。整頁只用 1 個 WebGL renderer，離開即釋放。
- 測試：`pet-detail`（桌機＋手機＋減少動態）；`pet-forms`、`pet-levelup` 回歸。

### B6　存檔篡改判定與懲罰修正（2026-10-28，`docs/b6-save-tamper`，PR #107 已合併）
- merge `b817a33`；`src/saveguard.js`（v1 逐位元相容、v2 `_ckv: 2`、`verifySave`、`_tf` 黏著）、移除小丑與偷錢、首頁 🎭 可點說明＋重置存檔；`BA.punish.canEarnProgress`／`canUpload` 給 W14b／排行榜用。
- 不誤判：無 `_ck`／v1／`_ckv` 較新／`petSeen` 都不判篡改；正常存檔靜默改簽 v2。R5（同時刪 `_ck` 與 `_tf`）仍是已知漏洞，Q-S2 接受。
- 測試：`tests/saveguard.test.mjs` 10 項、`tests/browser/save-guard.mjs`（桌機＋手機 R1～R8）；施工時 425 項，現行 `npm test` 446/446。

### B7　重開追趕與寵物裝備 SFX（2026-10-28，`fix/audio-restart-catchup-sfx-overlap`，PR #111 已合併）
- merge `7037aff`；① 開局前導被吃掉時，`guardLead()` 把時間軸整體平移到 `now + 150ms`，音軌改在第 0 步排程那一輪才起播，避免一次補 3～4 步；② 裝備雙擊 SFX 無法重現，只留 `pet-equip-sfx` 限音護欄。
- 測試：`restart-catchup`、`track-buffer`（一局只起播一次）、`pet-equip-sfx`；golden 不變。

### W15　新手難度曲線（2026-10-28，`feat/w15-difficulty-curve`，PR #112 已合併）
- merge `d178d79`；指引 `docs/construction/w15-guidance.md`，Q-T1～Q-T12 已裁決。
- **W15a**：`src/stars.js`（D14 密度帶）、`tools/chart-stars.mjs`、`src/songHints.js`＋`tools/song-hints.mjs`；`sim-nova`／`sim-suite` 加 `--profile casual|regular|pro|all`；`CONFIG.novaCastMultByStar` 預設全 1（不啟用）。
- **W15b**：新存檔預設 `easy`、3 勝後提示一次改 `normal`（不自動切）；`wins < 3` 顯示新手推薦與預設推薦曲；tut1／tut2 勝利不再計入 `profile.wins`（舊勝場保留）。
- 測試：`stars`、`sim-profile`、`song-hints`、`newbie-curve`（桌機＋手機）、`full-flow` 更新；`npm test` 446/446，golden 逐位元不變。
- **W15c 未施工**：修 night／overclock／full 譜面＋3～5 份真人新手回放校正 `--casual`；屬平衡工作，等 PM 確認與回放。

### W16a　新卡第二批：餘燼／充能／預警／雜訊／賭注／終曲（2026-10-29，`docs/w16-cards-fusion-pets-streams`，PR #115 已合併）
- 指引 `docs/construction/w16-cards-fusion-pets-streams-guidance.md`；Q-C1～Q-C8 已裁決，W16d 暫緩（backlog N11）。
- 6 張卡：`EMBER`（半價）、`CHARGE`（PERFECT +3 能量）、`WARD`（32 步控制免疫）、`NOISE`（一軌 50% 圖騰顯示錯誤）、`GAMBLE`（PERFECT ×1.3／GOOD ×0.5）、`FINALE`（共鳴 ×1.5、寬限 900 ms、每 2 次返還 20）。
- 與指引的差異：**NOVA 不持有 NOISE**（不動 `nova-cast`）；NOISE 只改 `view().maskSym`，`sym`／`num`／判定不動；PvE 的 NOISE 走 `novaAi` 的 `novaHit`／`novaHarm`。
- 落地：`src/config.js`、`src/deal.js`、`src/engine/match.js`、`src/engine/novaAi.js`、`src/engine/playerAi.js`、`src/art.js`、`index.html`、`src/replay.js`、`tests/config.test.mjs`、`tests/new-cards.test.mjs`。
- 測試：`npm test` 454/454；`new-cards` 32/32；golden 11 個 fixture 差異**只在 `final.runDrops`**（掉落池 17→23 張），`2p`／`night` 無差異。
- 模擬【推測】：基線 FOG,ABSORB,OVERDRIVE 98.8／89.8／72.1／51.1%；EMBER,CHARGE,FINALE 97.9／84.7／64.1／40.1%；WARD,NOISE,GAMBLE 98.4／89.5／69.9／46.5%（full、2000 場、種子 20261018、參考玩家 0.7／0.60s）。
- 定位（2026-10-29 裁決）：NOISE 是「看錯」、FOG 是「看不清楚」；NOISE 單軌、只換圖騰、數字不動，費用由 30 降為 **20**（FOG 25）。PvE 維持 `novaHit 0.9`／`novaHarm 0.7`，是否再調等 W15c。
- 修正（2026-10-29，`fix/w16a-noise-novaharm`）：`NOISE.novaHarm` 漏設，`NaN` 讓 NOVA 在雜訊期間永不共鳴；已補 0.7 並加回歸測試（`npm test` 455/455、golden 不變）。

### W14c　寵物奧義（2026-11-01，`feat/w14c-pet-ult`）
- 設計 `docs/design/w14c-pet-ult-design.md`（製作人定案）；計畫 `docs/construction/w14c-pet-ult-plan.md`；施工紀錄 `docs/construction/w14c-guidance.md`。
- 規則：Lv3 寵物直接解鎖；計量只靠拍中（PERFECT 10／GOOD 6）與被 NOVA 干擾或竊取（25），滿 100 才能放；第 8 小節後、曲尾 2 小節前；一場一次（兩格擇一，R／T）；下一小節雙方停發；效果：曙光聖域 4 小節反彈、全蝕能量歸零 2 小節不回、斷界 NOVA 1 小節不能拍、焚天 NOVA 2 小節不得分。
- 回放碼 U／V；新 golden `deck-ult`，既有 fixture 不變；`cfgHash` 改變（網頁與伺服器同 commit 部署）。
- 待製作人：試玩手感（集滿時機、四個效果強度與持續時間）；裂爪／灼痕 3D 模型（製作人生成）；勝率超標等試玩回饋多了再討論。毛筆字為製作人自製，不需授權標示。後續：#143 光翼與筆順、#144 對戰檢視設定化、斷界／焚天即時特效（見 w14c-guidance §五～§七）。

### W18e　靜謐・靜默（負面事件）（2026-11-01，`feat/w18e-serene-silence`）
- 設計與裁決：`docs/design/w18e-serene-silence-design.md` §9；計畫 `docs/construction/w18e-serene-silence-plan.md`；施工紀錄 `docs/construction/w18e-guidance.md`。
- 規則：預告一小節後靜默 2 小節（bpm ≥ 160 為 3 小節）；靜默中拍牌不得分、每拍 −10 能量（每次上限 −30）；沒拍被蓋掉的目標牌不算漏拍；整段忍住的人結束時 +20，滿則延長上限、維持同樣長度。NOVA 依難度失手（`CONFIG.nova.*.hushSlip`）。
- 排程：靜謐每首 4～5 次事件，靜默固定 1 次（曲長 ≥ 150 秒 2 次）；第一次不放、不緊接在百合之後。
- 畫面：冷灰暗場、能量條銀霜、軌道底部銀色光條倒數、拍了＝波紋＋灰色碎片＋能量條殘影、忍住＝閃金；音樂經低通濾波器悶住（只在有靜默的對局建立）。
- sim（全曲目中位數，靜謐，改前→改後）：easy 80.4→81.4、normal 49.8→50.8、hard 28.4→25.6、hell 9.4→7.8（±5 內，不調）。
- 待製作人：試玩手感（暗場濃度、音樂悶住的程度、扣分與獎勵數值）。
- 結束收尾（2026-11-01，`feat/w18e-hush-thaw`）：拍過＝冷霜碎成冰片從裂痕處往外飛散；忍住＝冷霜往四邊融退、光環外推、水珠流下；減少動態照舊淡出。見 w18e-guidance「結束收尾」。
- 靜謐主題對局可讀性（2026-11-01，`fix/white-contrast`）：製作人回報對手分數看不見。實測（文字色 vs 截圖背景）靜謐有 11 個文字元素對比 < 3（躁動 2 個）：NOVA 分數 1.05、連擊 1.16、牌面數字 1.2～2.9、法則條 1.9、軌道名稱 2.5。原因是 `theme-white.css` 把 --red／--gold／--cyan 調成白底用的低彩度色、文字改深墨，但牌面、NOVA 面板、法則條仍是深色底。修正只動 `theme-white.css`：牌面改回亮色、NOVA 面板與法則條改淡底、軌道名稱加深、連擊數壓暗。

### W19　Retina／120Hz 掉幀修正（2026-11-01，`perf/w19-retina-120hz`）
- 成因與裁決：`docs/construction/w19-guidance.md`；計畫 `docs/construction/w19-retina-120hz-plan.md`。製作人機器 120Hz＋DPR 2，60Hz／DPR 1 的測試量不到。
- 修正：對局中背景 1 倍解析度、霓虹發光一半解析度、`#viewport` 不再每小節改尺寸、背景與物理特效預先編譯、特效畫布不每幀讀版面與重畫。
- 新增 `tests/browser/perf-retina.mjs`（DPR 2；吞吐量、卡頓、預熱、版面穩定）、`tools/perf-trace.mjs`、`?perf=1` 面板。
- 吞吐量（DPR 2）躁動 524／霓虹 423／靜謐 539 fps（修正前 174～281／127／249～412）。
- W19b 百合卡頓：不是粒子數也不是掉幀，是百合吃整數十六分音符（120 BPM 每秒只動 8 格）；改用小數拍數 `sceneStepNow()`（`sereneFrame()`），粒子數不動。見 guidance §六。
- 製作人實機：整體掉幀已改善，百合已變順（2026-11-01 試玩 OK）；待確認「下一段法則」取代說明那一行是否可接受。

### W18d　場景事件綁主題（2026-10-31，`feat/w18d-scene-by-theme`）
- 裁決：場景事件只在 PVE（一般對戰 NOVA、每日挑戰）；綁主題、一主題一場景（`BA.THEME_SCENES`，可擴充）；設定「場景事件」預設開、可關；`?scene=` 留給測試（含 `off`）；次數以最新決定為準（霓虹 3～4、躁動 6～10）。指引 `docs/construction/w18d-guidance.md`，計畫 `docs/construction/w18d-scene-by-theme-plan.md`。
- 前置：W18a 跑車（#128）、悍馬（#129）、W18b 躁動（#130）、W18c 靜謐（#131）已合併。
- sim：霓虹、靜謐四難度在範圍內；躁動 normal 44.4（超出，製作人決定先維持）。
- 已知：每日挑戰分數因主題不同不可比（沒有排行榜，不擋）；`smoke.mjs` 在 main 上原本就因 `isTarget` 失敗。

### W17　霧化（FOG）加強（2026-10-29，`docs/fog-visibility`，PR #118 draft）
- 指引 `docs/construction/fog-guidance.md`；Q-F1～Q-F6 已裁決（方案 A、數字＋圖騰不可辨識、霧層、色弱同等、雙人照常、`novaHit` 0.70）。
- `index.html`：`.fogged` 的 `.big`／`.sym`／`.corner` 改為 `blur(14px) brightness(.55) contrast(.85)`；新增靜態霧層 `.fogged .track .pile::before`（`pointer-events: none`、`translateZ(6px)`）；`body.low-q` 移除霧層；NOVA 面板 chip 模糊 4→8px。
- `src/config.js`：`FOG.novaHit` 0.75→0.70。
- 測試：`npm test` 455／455；`tests/browser/fog-visibility.mjs` PASS（桌機／手機／`?nophys`／雙人）；golden 逐位元不變。
- 未做：真人可辨識度盲測、低階手機實機幀率（等 W5／實機試玩）。

### W16c　寵物 2 格與攻擊型寵物（2026-10-29，`docs/w16c-pets-2slot`，PR #120 draft）
- 指引 `docs/construction/w16c-pets-guidance.md`；Q-C9～Q-C16 已裁決（兩隻都做、12／16 勝、只算 PvE 勝利、×0.75＋共鳴、+0.25s／48 步／4 次、+12 能量／64 步／3 次、normal ≤ +5pp／easy ≤ +6pp、攻擊型也有 Lv2／Lv3）。
- `src/pets.js`：`REND`／`SCORCH`、`petsEquipped`（權威）＋`pet` 鏡像、`petEquipToggle`、`petSlots`（PvE 10 勝解鎖第 2 格）、`normalizePets` 遷移、攻擊型 `petStatRows`。
- `src/engine/match.js`：`side.pets`（1 隻仍用 `side.pet`，golden 不變）、`petMult`／`petResonates`（守＝cleanse、攻＝drain＋attack；同型 ×0.75＋共鳴 −4／返還 6）、`petTick` 攻擊型、`queueCast` 的 `castCostBonus`；`BA.PET_STACK`／`BA.PET_RESONANCE` 供 UI 讀同一組數字。
- `src/engine/novaAi.js`：`delayBonus` 消費點（只改既有參數、不新增亂數）。
- `index.html`：HUD 兩晶片、構築頁兩格＋同型提示、收藏頁 4 張卡、圖鑑「同型共鳴」段落、`startSong` 傳 `pets`、羈絆兩隻各 +1；`src/replay.js` 支援 `rep.pets`（舊 `rep.pet` 仍可讀）。
- 測試：`npm test` 473/473；`tests/attack-pets.test.mjs` 13 項；新增 `tests/browser/pet-slots.mjs`（遷移／兩格鎖與解鎖／存檔重整／HUD 兩晶片／REND＋SCORCH／圖鑑共鳴／雙人）；`pet-ui`、`pet-dex`、`pet-detail`、`pet-unlock`、`pet-art`、`pet-levelup`、`pet-bond`、`pet-forms`、`pet-vfx*` 更新並 PASS；`match-golden` 11/11 逐位元不變。
- 模擬【推測】（full、2000 場、種子 20261018、參考玩家 0.7／0.60s）：基線 98.6／90.3／73.3／50.7%；REND 98.6／90.1／72.9／50.2%；SCORCH 99.0／90.7／74.0／49.7%；REND＋SCORCH 99.0／91.6／75.8／52.6%；normal +1.3pp、easy +0.4pp，符合 ≤ +5／+6。
- 已知：`REND`／`SCORCH` 沒有專屬 3D 模型，收藏／詳情／戰鬥沿用 SVG＋2D 退路（與既有 fallback 相同）；之後要 3D 再排美術。

### W10b　卡牌成長與經濟（2026-10-22，`feat/w10b-progression`，PR #53 已合併）
- 卡牌 Lv1–3、Lv3 進化分支；多餘卡自動分解成金幣；出戰格數 3→4（累積 8 勝或收齊 8 種卡）；PvE 成長隨累積勝場分階解鎖（2／5／8 勝；`BA.PROGRESSION.growthTiers`），只在對 NOVA 時生效，NOVA 校正仍以無成長玩家為準；存檔 checksum 偵測；懲罰動畫骨架已預留。
- 延後：星級解鎖與卡片合成（需多難度編曲）。W5 試玩數據仍待收集，金幣收支與成長幅度要等試玩後校正。詳見 `docs/construction/w10b-guidance.md`。

### W46　地球篇第一幕（Day 1–4）底層、桌面原型與引擎橋接（2026-12-06，見 [handoff-w46-story.md](handoff-w46-story.md)）
- **已合併進 `main`**：PR #198（`d6b6c22`，Day 1–2 任務資料與 `BA.story` 底層、`home-panel.mjs`／`real-file.mjs` 修復）、PR #199（`9ec8978`，`earth-day3-prototype.md` 與 `earth-day4-prototype.md` 樣張）。
- **PR #200（`feat/w46-index-story-bridge`，已推送至 `origin`，基於 `9ec8978`，OPEN 待覆核合併）**：
  - `feat/w46-earth-day3-4`（`ac5a67d`）：擴充 `src/missions/earth.js` 與 `src/story.js` 至 Day 1–4，支援記憶節點、故事模式信念狀態（`linked`／`shaken`／`broken`＋重連）、路線協同與環／月陣營解鎖；`tests/story.test.mjs` 8/8 PASS（含 Day 1→4 真實引擎＋`BA.replaySolo`），全套 `npm test` 877/879 PASS（僅 2 預期 `ffmpeg` 略過）、`match-golden.mjs` 15/15 PASS。
  - `feat/w46-earth-prototype-d1-4`（`a67f8b6`）：`prototypes/earth-desktop-prototype.html` v4 全面接上 `BA.story` 並完成 Day 1–4 互動；`tests/browser/earth-story-prototype.mjs` PASS。
  - `feat/w46-index-story-bridge`（`dae8e5d`、`911e1a5`）：`index.html` 接入 `startStoryMatch`／`finishStory`／`profile.story` 與雙模式完全隔離，並補齊接手文件；`tests/browser/story-bridge.mjs`、`smoke.mjs`、`real-file.mjs`、`replay.mjs`、`earth-wall.mjs` 與 `match-golden.mjs`（15/15）全數通過，不動 `src/engine/`、`src/config.js`、`src/judge.js` 與 `BA.cfgHash()`。
- **待製作人／後續**：桌面原型與 Day 3–4 設計檢核表試讀、聽歌指定 `chartId` 與試玩校正 `【推測】` 數值、將桌面 UI 掛回 `#mStory` 及接入 `src/cosmos.js` 解鎖演出（完整接手指南見 [handoff-w46-story.md](handoff-w46-story.md)）。
