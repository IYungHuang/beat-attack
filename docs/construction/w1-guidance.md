> 歸檔：本文件是施工當時給 agent 的原始指引（2026-10-21），文中 `/tmp/...scratchpad/...` 路徑已失效；現況以 docs/handoff-construction.md 為準。

# Advisor 指引：W1 mp3 改用 AudioBuffer 播放

（Advisor 實驗腳本：/tmp/claude-0/-home-user-beat-attack/2090612b-88e9-5021-a74e-eb4137df8654/scratchpad/exp/exp1.mjs、exp2.mjs）

## 三個必須避開的陷阱
- `file://` 下呼叫 fetch（或 XHR）一定失敗，且 Chromium 會印出頁面攔不掉的 console.error，會打壞 real-file.mjs（要求零 error）與 redline.mjs。→ `location.protocol === 'file:'` 時根本不要發 fetch，直接走 HTMLAudio 並 console.warn 一次。
- 抓檔＋解碼約 1.3 秒（tempest：fetch 約 780 ms、decode 約 480 ms），開局前導只有 0.35 秒（`songStart = ctx.currentTime + 0.35`，index.html:5522）→ 必須預載，資料沒好時要「晚進場」。
- 不要把音樂接進 master／壓縮器（index.html:3855-3857：master 0.8 → compressor -16/4 → destination）。用 GainNode(0.85) 直接接 ctx.destination，維持與現行 HTMLAudio 相同響度。

## 現況重點
- `audio` 物件 index.html:3821；`playTrackAudio` 3822-3835（new Audio、volume 0.85、setTimeout 起播、只在 offset>0 時設 currentTime、回呼內守衛）；`stopTrackAudio` 3836-3846。
- offset 語意：mp3 第幾秒＝譜面第 0 步。ctx 時間 T 時音檔位置＝`offset + (T - songStart)`。8 首都是正值。
- `trackPlaying` 決定 scheduleStep 是否關掉合成 pad／riser／鼓／樂器（4183、4189、4205）→ 必須在 startSong 裡**同步**設為 true（即使還在解碼），否則前幾拍會冒出合成鼓。
- 暫停：pauseGame 會 ctx.suspend()（6078-6086），resumeGame 會 ctx.resume()（6088-6093），切背景分頁也走 pauseGame（6579）。實測 suspend 期間 currentTime 凍結，AudioBufferSourceNode 自然跟著停／走 → AudioBuffer 路徑不需暫停程式碼；保留那兩行給 HTMLAudio 退路。
- `finish()`（5983）目前不停音樂。`stopAll()`（5387-5399）先 stopTrackAudio 再 resume ctx，順序正確，保持。
- 重開：startSong 開頭有 stopTrackAudio（5500）；「再戰一次」走 startMatch → startSong（6060）。source 只能 start 一次（第二次 InvalidStateError）→ 每局新建 source，buffer 可重用。
- 只有 startMatch → startSong（5534-5546）的 8 首 mp3 對戰曲會走這條路。教學（6184-6198、6265-6266）用 PRACTICE_CHART 無 mp3；選曲試聽 playPreviewTrack（5590）、選單 BGM（4641）、chart-editor 不在範圍。
- 預載點：ssConfirm（5953-5959）會呼叫 openBuild；openBuild（5428-5438）也能從選單 B 鍵進入（6564）；startMatch 用 profile.lastSong＝goalChart() → 在 openBuild() 尾端預載 goalChart() 的音檔。
- music-golden 錄的是 full（無 audio），不要在 initAudio 加節點；音樂用的 gain 在起播時才建立。
- 測試環境：helpers.mjs 以 file:// 載入（route 回剝 IIFE 副本，可直接用 state、songStart、audio、trackCache 等名字），real-file.mjs 載入原檔。既有測試都走 HTMLAudio 退路；新路徑只能在 http 下測。--disable-audio-output 下 AudioBuffer 解碼、時鐘、onended 都正常（實測）。
- 記憶體：tempest 解碼後約 32 MB，最長的 echo 推估 50–85 MB → 快取只留 1 首。

## 建議實作
```js
const trackCache = { url: null, p: null, buf: null };
let trackFileWarned = false;
function chartAudioOf(def) { /* 回傳 { url, offset }，沿用 startSong 現有的取法 */ }
function preloadTrack(url) {          // Promise<AudioBuffer|null>，或 null（不可用 → 走退路）
  if (!url) return null;
  if (location.protocol === 'file:') { if (!trackFileWarned) { trackFileWarned = true; console.warn('[track] file:// 無法 fetch，改用 HTMLAudio（無法精準對拍；請用 npm run dev）'); } return null; }
  if (trackCache.url === url && trackCache.p) return trackCache.p;
  initAudio();
  trackCache.url = url; trackCache.buf = null;
  const p = trackCache.p = fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    .then((ab) => audio.ctx.decodeAudioData(ab))
    .then((buf) => { if (trackCache.p === p) trackCache.buf = buf; return buf; })
    .catch((e) => { console.warn('[track] 預載失敗，改用 HTMLAudio：', url, e); if (trackCache.p === p) { trackCache.url = null; trackCache.p = null; } return null; });
  return p;
}
```
- `playTrackAudio(url, startTime, offset)`（簽名不變）：先 stopTrackAudio()，同步設 `trackPlaying = true`、`const token = ++audio.trackToken`。preloadTrack 回 null → `playTrackEl(...)`（把現行 HTMLAudio 實作原樣搬過去改名）；快取已有 buffer → `startTrackSource(buf, startTime, offset)`；否則 `p.then(buf => { if (token !== audio.trackToken || !state.running) return; buf ? startTrackSource(...) : playTrackEl(..., { late: true }); })`。
- `startTrackSource(buf, t0, offset)`：gain(0.85) → destination；source → gain。`when = t0 + max(0, -offset)`，`pos = max(0, offset)`。晚進場：`const earliest = ctx.currentTime + 0.02; if (when < earliest) { pos += earliest - when; when = earliest; }`；`if (pos >= buf.duration) return;`；`src.start(when, pos)`。存 `audio.trackSrc`／`audio.trackGain`；onended 只在 `audio.trackSrc === src` 時清參考。注意：start(when) 遇到過去的 when 會立刻播但不補 offset，所以晚進場一定要自己加 pos。
- HTMLAudio 晚進場（http 下 fetch/解碼失敗且已過 songStart）：`currentTime = offset + (ctx.currentTime - songStart)`。
- `stopTrackAudio(fadeSec = 0)`：`audio.trackToken++`；有 trackSrc：onended = null；fade 0 → stop() 並 disconnect；否則 `gain.setTargetAtTime(0, now, fade/3)` ＋ `src.stop(now + fade)`，setTimeout 後 disconnect；全部包 try/catch。保留 HTMLAudio 清理，`trackPlaying = false`。ctx 可能為 null（feedback.mjs 會把 audio.ctx 設成 null），不可丟錯。
- `openBuild` 尾端：`const a = chartAudioOf(goalChart()); if (a.url) preloadTrack(a.url);`
- `finish()`：加 `stopTrackAudio(0.8)`（PM 決定採用：對局結束時淡出停止；屬可見行為改變，記入施工紀錄）。
- pauseGame／resumeGame、startSong、stopAll 不必改。
- `audio` 物件新增 `trackSrc: null, trackGain: null, trackToken: 0`。

## 測試計畫：新增 tests/browser/track-buffer.mjs（走 http）
- 測試檔內用 node:http 開極簡靜態伺服器（listen(0) 取 port，root＝repo 根目錄）；不要 spawn dev-server.mjs。
- `helpers.launchGame` 多接可選參數 `{ url }`（預設仍是 GAME_URL），route 與剝 IIFE 套用到該 url。對 helpers 的最小改動，既有測試行為不變。
- 用 addInitScript 包裝 `AudioBufferSourceNode.prototype.start`，記錄 `{ when, pos, dur: this.buffer && this.buffer.duration, now: this.context.currentTime }` 到 `window.__starts`；以 `dur > 10` 排除 noiseHit 的 2 秒噪音 buffer。
- 案例：
  1. 預載後準時起播：選 tempest → #ssConfirm → await trackCache.p → #btnStart。斷言恰 1 筆長 source、`|when - songStart| < 0.005`、`pos === chart.offset`、`audio.currentAudioEl === null`、`audio.trackPlaying === true`。
  2. 晚進場：清快取後直接 startMatch('tempest')；等到長 source 出現，斷言 `|(when - songStart) - (pos - offset)| < 0.005` 且 `when >= 開局時 currentTime`。
  3. 暫停繼續：播 1 秒 → pauseGame()（ctx suspended）→ 等 800 ms（ctx 前進 < 0.01）→ resumeGame()。斷言 __starts 筆數不變、trackSrc 同一物件、songStart 不變；不變量 `pos + (ctx.currentTime - when) == offset + (ctx.currentTime - songStart)` 誤差 < 5 ms。
  4. 離開對局停止：toMenu()；包裝 stop 斷言被呼叫、trackSrc === null、trackPlaying === false；再用「暫停中直接離開」路徑測一次。
  5. 重開可再播：第二次 startMatch('tempest')，新的長 source、無 InvalidStateError、tempest.mp3 只被請求一次（page.on('request') 計數）。
  6. finish 淡出：呼叫 finish()，約 1 秒後 trackSrc 為 null。
  7. file:// 退路：用預設 launchGame 跑一局 mp3 曲；無 console.error、1 次 [track] warn、currentAudioEl 不為 null（可併入 redline/real-file 的既有流程或另寫）。
- 斷言盡量在同一個頁面 evaluate 內讀 ctx.currentTime（參考 layers.mjs）。

## 必跑既有測試
npm test；tests/browser/ smoke、redline、real-file（零 console.error）、music-golden、full-flow（經過 finish 與再戰一次）、songselect、layers（有 suspend/resume）、feedback（ctx 為 null）。

## 不要做
不碰選曲試聽、選單 BGM、chart-editor；不做輸出延遲校正（W6）；不調 offset（W2）；不改 scheduleStep、initAudio、mp3 曲的合成疊層（W7）；不改 dev-server.mjs；不做多首快取或全部預載。

## 風險（記入施工紀錄）
1. HTMLAudio 與 Web Audio 輸出延遲不同（實測 outputLatency 約 32 ms、baseLatency 約 10 ms），切換後體感可能偏移數十毫秒；W2 會在新路徑上重新校正 offset。
2. 解碼後每首 30–85 MB，只留 1 首快取；行動裝置的串流方案列入待辦池。
3. 沒預載到時開頭約 1 秒無聲（晚進場、拍點正確）。
4. file:// 仍是舊行為，warn 提示改用 npm run dev。
5. 新路徑覆蓋完全靠 http 測試，該檔必須在 tests/browser/ 下以納入 npm run test:browser。
6. finish 淡出是可見行為改變。
7. 舊版 Safari 只支援回呼式 decodeAudioData，原型以 Chromium 為準不處理。
