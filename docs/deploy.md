# 部署：Cloudflare Pages（遊戲網頁）＋ Fly.io（線上伺服器）

> **正式上線前，先過一遍 [`design/backend-security-checklist.md`](design/backend-security-checklist.md)**（防逆向、反作弊、授權、素材保護）。網頁部署出去就等於公開，哪些東西不該放上去、哪些結果必須由伺服器決定，都寫在那裡。

> 2026-10-24 起。架構：玩家開 Cloudflare Pages 上的網頁（免費、HTTPS、全球快取，含 40 MB 音檔與模型）；
> 「區網多人」畫面預設連 Fly.io 東京的 Node 伺服器（`server/server.mjs`：房間、對時、權威引擎，`wss://`）。
> 之後的每日挑戰排行榜（W10c4）也放在同一台 Fly 伺服器。
> **網頁與伺服器必須從同一個 commit 部署**：兩邊的規則版本戳（cfgHash）不同時，伺服器會拒絕加入（畫面會說「遊戲規則版本與伺服器不同」）。

## 1. 一次性準備（要製作人本人）

1. **Fly.io**：到 fly.io 註冊並綁信用卡。安裝命令列工具並登入：
   ```
   brew install flyctl
   fly auth login
   ```
2. **Cloudflare**：到 cloudflare.com 註冊（免費方案即可）。登入命令列工具（會開瀏覽器授權）：
   ```
   npx wrangler login
   ```
3. **決定 Fly 的 app 名稱**（全球唯一，會變成網址 `<名稱>.fly.dev`）。`fly.toml` 預設 `beat-attack`；被別人用掉就改一個，例如 `beat-attack-gavin`。

## 2. 部署線上伺服器（Fly.io）

第一次：
```
fly launch --no-deploy --copy-config --name <app 名稱>   # 依 fly.toml 建立 app（地區 nrt＝東京）
fly deploy                                               # 在 Fly 的遠端主機建置 Dockerfile 並上線
curl https://<app 名稱>.fly.dev/healthz                   # 應回 "ok <cfgHash>"
```
之後更新只要 `fly deploy`。

- 映像只含 `server/`、`src/`、`charts/`、`index.html`（見 `.dockerignore`）；音檔不放這裡。
- 沒人連線時自動停機（`auto_stop_machines`），下一個人連上時自動開機，第一次連線會慢幾秒。比賽中的房間只存在記憶體，停機或重新部署都會中斷進行中的對局。
- 伺服器日誌：`fly logs`。試玩紀錄（`server/logs/*.json`）寫在機器的暫存空間，重新部署或停機就會消失；要長期保存需要掛 Fly Volume（之後再加）。
- 模擬落後緩衝 D 在 `fly.toml` 的 `BA_SIM_DELAY_MS`（預設 250 ms，會依曲速自動限制上限）。

### 伺服器的安全相關環境變數

正式環境（Dockerfile 已設 `NODE_ENV=production`）預設已收緊，通常不用設；要調整才設（`fly secrets set` 或 `fly.toml` 的 `[env]`；都不是機密）。細節與理由見 [`design/backend-security-checklist.md`](design/backend-security-checklist.md)。

| 變數 | 預設（正式／區網） | 說明 |
| --- | --- | --- |
| `BA_ALLOWED_ORIGINS` | 不檢查 | 逗號分隔的網頁來源，例如 `https://beat-attack.pages.dev`。**網域決定後務必設**；沒有 Origin 的機器人與測試客戶端放行 |
| `BA_MAX_CONN` | 500／1000 | 同時連線總數；超過回 close 1013 |
| `BA_MAX_PER_IP` | 20／100 | 每個真實 IP 的連線數；活動場地、學校共用 IP 時要放寬 |
| `BA_MSG_BURST`、`BA_MSG_PER_SEC` | 200、100 | 每連線訊息速率（令牌桶）；超過 close 1008 |
| `BA_HEARTBEAT_MS` | 30000 | 心跳間隔；連續兩輪沒回 pong 就清掉 |
| `BA_MAX_BUFFERED` | 1048576 | 對方讀得太慢、送出緩衝積壓超過這個位元組數就斷線 |
| `BA_ROOM_CODE_LEN` | 6／4 | 房號位數（4～8）；客戶端欄位最多收 8 位 |
| `BA_HIDE_ROOM_STATE` | 1／0 | 1＝找不到、已開打、已滿都回「沒有這個房號」，不洩漏房間狀態 |
| `BA_MAX_ROOMS` | 200 | 同時存在的房間數 |
| `BA_LOG_DIR` | 正式環境不寫 | 試玩紀錄資料夾（空字串＝不寫）；路徑必須在靜態檔案白名單之外 |

取真實 IP：機器在 Fly 上時（Fly 會自動設 `FLY_APP_NAME`）用 `Fly-Client-IP`；不在 Fly 上一律用連線位址，標頭會被忽略（否則任何人都能偽造）。**前面再加 Cloudflare 代理時要改讀 `CF-Connecting-IP`**，尚未實作。

## 3. 部署遊戲網頁（Cloudflare Pages）

```
BA_SERVER=<app 名稱>.fly.dev npm run build:pages        # 產生 dist/pages，並把伺服器位址寫進網頁
npx wrangler pages project create beat-attack --production-branch main   # 只有第一次
npx wrangler pages deploy dist/pages --project-name beat-attack
```
完成後網址是 `https://beat-attack.pages.dev`（名稱被用掉就換一個）。

- `tools/build-pages.mjs` 只複製 git 追蹤的 `index.html`、`src/`、`charts/`、`assets/`、`vendor/`（約 40 MB、79 個檔），並寫 `_headers`：`assets/` 快取一天，其餘每次檢查新版本。
- 單檔上限 25 MB（Cloudflare Pages 的限制），超過時建置會直接失敗。

## 4. 確認版本一致

- `curl https://<app>.fly.dev/healthz` 回傳的版本戳，要等於網頁 console 裡 `BA.cfgHash()` 的值（或直接進「區網多人」連線，不符時畫面會提示）。
- 改了 `src/config.js` 或譜面清單後，**兩邊都要重新部署**。

## 5. 費用（大概，以官網為準）

- Cloudflare Pages：免費方案即可（靜態網站、流量不計費）。
- Fly.io：一台 shared-cpu-1x／512 MB，用多少付多少；沒人連線時停機不收運算費。實際金額看 Fly 的帳單頁。

## 6. 之後

- W10c4 每日挑戰排行榜：加在同一台 Fly 伺服器（送成績附回放、伺服器重播驗證）。
- 自訂網域：Cloudflare Pages 與 Fly 都可以綁；買網域可在 Cloudflare 買。
- 試玩紀錄長期保存：Fly Volume 或寫到資料庫。

## 7. 上架 Steam／Google Play 之後

同一台伺服器可以繼續用：Steam 版（Electron 或 Tauri 包網頁）與 Android 版（TWA 或 Capacitor 包網頁）都是同一份遊戲程式，連線方式一樣是 `wss://<app>.fly.dev`。差別與要先想好的事：

- **網頁檔案**：商店版把網頁與音檔打包在 App 裡，不需要 Cloudflare Pages；`ba-server` 一樣填 Fly 的位址。
- **版本相容**：商店版更新比網頁慢（審核、玩家沒更新），而目前伺服器遇到規則版本不同就直接拒絕。上架前要改成「伺服器同時支援數個版本」或「版本太舊時提示更新」，否則每次調數值都會把沒更新的玩家擋在外面。
- **帳號**：Steam 有 Steamworks 登入憑證、Google 有 Play Games 登入；伺服器驗證憑證後對應到同一個玩家帳號。之後做帳號系統（天梯 W10c6 會需要）時要設計成可接多種登入方式。
- **規模**：目前一台機器、房間存在記憶體。玩家變多時加機器或加地區（Fly 可以），但要讓同一房間的玩家連到同一台（Fly 的 `fly-replay` 可以轉送），這是之後的工作。
