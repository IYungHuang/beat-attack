# 《Beat Attack》全平台（Steam & Google Play）發行技術評估報告

> **版本**：v1.0  
> **制定日期**：2026-10-21  
> **適用目標**：PC (Steam / Windows / macOS / Linux / Steam Deck) 與 Mobile (Google Play Android / iOS App Store) 發行規劃

---

## 1. 執行總結（Executive Summary）

針對「是否需要用 Godot 移植目前的 Web 遊戲架構以登陸 Steam 與 Google Play」，評估結論為：

> [!IMPORTANT]
> **結論：現階段「不需要」也不建議使用 Godot 重寫。**  
> 最佳策略為維持「**一套 Web 核心程式碼，透過現代混合封裝架構（Tauri + Capacitor）分發全平台**」。

### 核心決策依據
1. **開發工期差距極大**：
   - **Web 原生封裝方案**：僅需 **1～2 週** 即可產出 Steam 與 Google Play 的安裝包與測試原型。
   - **Godot 移植重寫**：需耗費 **3～6 個月**，將 Three.js 著色器（Shader）、W6 戰鬥狀態機、181 個單元測試、曲目解析器與 CSS 動畫全面重造。
2. **商業先例充分驗證**：
   - Steam 上多款百萬銷量級名作如《CrossCode》（NW.js / WebGL）、早期《Vampire Survivors》（Phaser / Electron）、《Cookie Clicker》（NW.js）皆採用 Web 技術原生封裝，評價達到「壓倒性好評」。
3. **音訊與渲染架構已就緒**：
   - 《Beat Attack》已內建音訊偏移校正（Offset Calibration）與行動裝置降載分級機制（Low/High Tier），足以滿足節奏遊戲在手機與 PC 上的嚴苛時鐘同步要求。

---

## 2. 全平台技術選型與架構藍圖

```mermaid
flowchart TD
    Core["Beat Attack 核心代碼庫<br/>(ESM / Three.js / Web Audio / match.js)"]
    
    Core -->|"100% 復用"| WebDist["Web 原生端<br/>(itch.io / 官網試玩)"]
    Core -->|"100% 復用"| SteamDist["PC / 掌機端 (Steam)<br/>Tauri 2.0 / Electron"]
    Core -->|"100% 復用"| MobileDist["行動端 (Google Play / App Store)<br/>Capacitor 6.x"]
    
    SteamDist --> SteamAPI["Steamworks SDK<br/>(成就、雲端存檔、Steam Overlay)"]
    MobileDist --> GoogleAPI["Google Play Services<br/>(Play Games 成就、In-App Billing 內購、線性馬達 Haptics)"]
```

### 平台封裝組合矩陣

| 平台 | 推薦封裝技術 | 替代方案 | 體積預估 | 系統最低要求 |
|---|---|---|---|---|
| **Steam (PC / Mac / Deck)** | **Tauri 2.0** | Electron / NW.js | ~15 MB (Tauri) / ~90 MB (Electron) | Windows 10+ / macOS 11+ / SteamOS (Linux) |
| **Google Play (Android)** | **Capacitor 6.x** | TWA (Trusted Web Activity) | ~15–20 MB (AAB) | Android 8.0+ (WebView 80+) |
| **App Store (iOS)** | **Capacitor 6.x** | WKWebView Wrapper | ~20 MB (IPA) | iOS 14+ |

---

## 3. 節奏作戰遊戲的關鍵技術評估

節奏卡牌遊戲對**音訊時鐘精度**、**輸入反應**與**圖形渲染流暢度**有高度要求，以下為具體應對策略：

### 3.1 音訊延遲與同步（Audio Sync & Latency）
- **PC / Steam（Tauri / Electron）**：
  - Chromium / Webview2 底層直接對接 Windows WASAPI 與 Linux PulseAudio/PipeWire，音訊緩衝區延遲一般 $\le 15\text{ms}$，近乎無感。
- **Android（Capacitor / Android System WebView）**：
  - Android 10+ 的 WebView 內部走 AAudio 高優先權音訊管道，現代手機硬體輸出延遲約在 $20 \sim 35\text{ms}$。
  - **因應方案**：本專案已實作曲目 Offset 與判定窗口機制（`judge.js`），玩家可在設定面板中微調個人硬體偏移量（$\pm\text{ms}$），完全抵消音訊驅動延遲。

### 3.2 畫面渲染與省電（Three.js WebGL 2.0）
- **PC / Steam Deck**：
  - 開啟高畫質（High Tier）：UnrealBloom 光暈、全量雨絲、160 條髮絲動態、濕柏油動態水窪波紋，穩跑 60～120 FPS。
- **Mobile（Google Play）**：
  - 本專案已實作 `mobile` 自動辨識與降載階梯：
    - 關閉全螢幕 Bloom 後處理，直接輸出加法發光。
    - 髮絲線條由 160 條降至 60 條。
    - 背景粒子數減半，關閉非必要之深度緩衝。
  - 確保在主流 Android 手機上維持 60 FPS 且降低發熱與耗電。

### 3.3 觸控與手把反饋
- **Steam**：原生支援標準 Gamepad API（自動支援 Xbox、PS4/PS5、Switch Pro 與 Steam Deck 搖桿與扳機操作）。
- **Google Play**：
  - 透過 `@capacitor/haptics` 串接 Android 線性振動馬達（Haptics）。
  - 當玩家打出 `Perfect`、共鳴成功（`Harmony`）或遭受干擾時觸發不同層次的微震動反饋，體感甚至優於傳統 PC。

---

## 4. Google Play 與 Steam 平台合規與審查要點

> [!WARNING]
> **Google Play 審查特別注意事項**：
> Google Play 政策明確禁止「單純加載遠端網址的捷徑式 WebView（Lazy Wrapper）」。
> 本專案為**全離線架構**，所有 HTML/CSS/JS/音訊/模型檔案皆內建於 APK/AAB 本地資源目錄（`android/app/src/main/assets/public/`），並以 `localhost` 本地伺服運作，**完全符合 Google Play 與 App Store 的離線運行審核標準**。

### 原生服務整合對照表

| 功能需求 | Steam（桌面端）實現方式 | Google Play（行動端）實現方式 |
|---|---|---|
| **成就系統 (Achievements)** | `steamworks.js`：`steam.achievement.activate(id)` | `@capacitor-community/google-games-services` |
| **雲端存檔 (Cloud Save)** | 存至 Steam Cloud 目錄（Steam 自動同步 JSON） | Google Play Games Saved Games API |
| **內購／付費 (Monetization)** | Steam 買斷制（Steam Store 直接結帳） | `@capacitor/billing` 或 RevenueCat 串接 Google Play Billing |
| **懸浮介面 (Overlay)** | 支援 Steam Shift+Tab 原生覆蓋層 | Google Play 登入與成就浮動通知條 |

---

## 5. 三階段發行實施路線圖（Roadmap）

```mermaid
flowchart LR
    P1["階段一：Steam PC 原型封裝<br/>(1～2 週)"] --> P2["階段二：Google Play 實機測試<br/>(1～2 週)"] --> P3["階段三：雙平台正式送審與發布<br/>(依商務進度)"]
```

### 階段一：Steam PC 原型驗證（預估工期：3～5 天）
1. 在專案中初始化 **Tauri 2.0**：`npm create tauri-app@latest`。
2. 引入 `tauri-plugin-steamworks` 或測試 `steamworks.js`。
3. 產生 Windows `.exe` 與 Linux（Steam Deck 測試版）。
4. 驗證全螢幕、解析度切換與 Steam Shift+Tab 介面。

### 階段二：Android 實機手感與音訊延遲測試（預估工期：5～7 天）
1. 安裝 Capacitor：`npm i @capacitor/core @capacitor/cli @capacitor/android`。
2. 執行 `npx cap add android`，將專案打包進 Android Studio。
3. 在真實 Android 手機（旗艦機與中階機各一）上實測：
   - 觸控反應、曲目判定同步率。
   - 60 FPS 幀率穩定度與電池溫度。
4. 加入 `@capacitor/haptics` 實作震動手感。

### 階段三：正式商業化串接（依時程排定）
1. 註冊 Steamworks 帳號（$100 USD 商店入駐費）與 Google Play 開發者帳號（$25 USD）。
2. 配置 Steam 成就列表與商店圖卡素材。
3. 產出 Google Play `.aab` 格式簽署檔與 Steam depot。

---

## 6. 何時才需要重啟「Godot 原生重構」評估？

只有在下列特定條件成立時，才建議投入資源進行 Godot 移植：

1. **商業主機移植合約成立**：
   - 遊戲在 Steam 或 Google Play 取得優異成績，已確認要登陸 **Nintendo Switch、PS5、Xbox**（主機平台封閉且不允許通用 WebView 容器，原生引擎為必經之路）。
2. **極限低階機型出現不可逆的效能瓶頸**：
   - 實機測試發現低於 $100 美元的極舊款 Android 手機無法順暢執行 WebGL，且該市場為遊戲主力營收來源。
3. **欲擴充至重度 3D 原生管線**：
   - 未來遊戲改版決定引進複雜骨骼動畫、動態布料解算、原生 PBR 光影光追等超越 WebGL 邊界之特性。

**在上述條件出現前，維持 Web 架構 + Tauri / Capacitor 是最快、成本最低且最易維護的最佳解。**
