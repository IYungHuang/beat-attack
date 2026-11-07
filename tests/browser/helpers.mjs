import { chromium } from 'playwright';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const GAME_URL = pathToFileURL(path.join(root, 'index.html')).href;
export const DESKTOP = { width: 1280, height: 800 };
// 逾時倍率：BA_SLOW=3 讓「等動畫／載入」類的等待放寬 3 倍（預設 1，一般機器行為不變）。
// 無頭＋軟體繪圖的環境首頁只有約 7 fps，粒子轉場（依幀數推進，每幀最多 0.05 s）要 20 秒以上，會超過固定逾時。
export const SLOW = Math.max(1, Number(process.env.BA_SLOW) || 1);
export const T = (ms) => Math.round(ms * SLOW);
// 截圖／錄影的輸出資料夾：BA_OUT_DIR 優先；否則用 /workspace（有就用，沿用舊習慣）；都沒有就用系統暫存資料夾。會自動建立。
// 之前各測試把 '/workspace' 寫死，沒有那個資料夾的環境（例如雲端 session）截圖、錄影一律失敗。
export const OUT_DIR = (() => {
  const dir = process.env.BA_OUT_DIR || (fs.existsSync('/workspace') ? '/workspace' : path.join(os.tmpdir(), 'ba-shots'));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
})();
// W6f Q-G11：PW_CHROMIUM＝自訂 Chromium／headless shell 執行檔路徑（環境裝的 Playwright 瀏覽器版本不符時用）；未設定時行為不變。
export const launchOptions = (extra = {}) => ({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output', ...(process.env.BA_GPU ? ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] : [])], // BA_GPU=1：macOS 用 Metal 實機 GPU；預設無頭軟體繪圖（SwiftShader）一幀常 0.5～1.5 秒，寵物演出的效能／取樣測試會失敗
  ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}), ...(process.env.BA_HEADED ? { headless: false } : {}), ...extra }); // BA_HEADED=1：開視窗（實機螢幕更新率，例如 120Hz；W19b 量百合用）
const JUDGE_SRC = `window.__J = (() => {
  const now = () => MATCH_ENV.now();
  const C = (o) => Object.assign({ num: 3, color: 'RED', sym: '●', trap: false, fx: null, slapped: false }, o);
  const prev = () => C({ color: 'GOLD', sym: '▲' }); // 與 C() 同數字＝雙生（目標牌）
  function slapWith(id, card, rtMs) {
    match.world.tracks[id].active = true;
    const t = now(); card.t0 = t - rtMs / 1000;
    const law = match.world.law; if (!card.trap && card.num !== 3) match.world.law = null; // 拍錯：確保不被法則判成目標
    match.place(0, id, prev(), card);
    if (typeof renderDeal === 'function') renderDeal(trackById(id)); // 畫面上也有這張牌（slapped 事件要 topEl）
    const ev = match.input(0, { type: 'slap', track: id }, t);
    match.world.law = law;
    return ev;
  }
  const J = () => BA.CONFIG.judge;
  return {
    hit: (id, grade) => slapWith(id, C({}), grade === 'good' ? (J().perfectMs + J().goodMs) / 2 : J().perfectMs / 2),
    late: (id) => slapWith(id, C({}), J().goodMs + 500),
    wrong: (id) => slapWith(id, C({ num: 7, color: 'CYAN', sym: '★' }), 100),
    trap: (id) => slapWith(id, C({ trap: true }), 100),
    miss: (id) => { match.world.tracks[id].active = true; match.place(0, id, prev(), C({})); if (typeof renderDeal === 'function') renderDeal(trackById(id)); return match.dealNow(0, id, undefined, undefined, now()); },
  };
})();`;
export const MOBILE = { width: 390, height: 780 };

export async function launchGame(viewport = DESKTOP, { beforeGoto, contextOptions, url, chromiumArgs, scenes, rhythm, cosmos } = {}) {
  // --disable-audio-output: Chromium uses a fake output stream, so the AudioContext clock advances
  // even when the host audio device is busy/stuck (observed: ctx.currentTime frozen while 'running').
  const lo = launchOptions();
  const browser = await chromium.launch(chromiumArgs ? { ...lo, args: [...lo.args, ...chromiumArgs] } : lo); // chromiumArgs：例如 lan-mp 需要關掉本機網路存取檢查才能連 ws
  const context = await browser.newContext({ viewport, ...contextOptions });
  // W6d：match.debug 移除後，測試用「擺牌＋input」重現判定結果（不碰內部函式）。__J.hit(id, grade)／late／wrong／trap 走拍牌，
  // __J.miss(id) 走落牌（上一張目標牌沒拍）。時間一律 MATCH_ENV.now()（沒有 ctx 時＝songStart）。
  await context.addInitScript(JUDGE_SRC);
  // W18d：一般對戰／每日挑戰會依主題帶入場景事件。既有測試以「沒有場景」為基準，預設關掉；
  // 要測場景的傳 { scenes: true }，或網址帶 ?scene=（網址本來就優先）。
  if (!scenes) await context.addInitScript(() => { window.__BA_TEST_NO_SCENE = true; });
  // W30：開場遠鏡頭蓋在首頁上。既有測試直接從首頁開始，要測的傳 { cosmos: true }。
  if (!cosmos) await context.addInitScript(() => { window.__BA_TEST_NO_COSMOS = true; });
  // W23：節奏模式是遊戲預設；既有測試以舊玩法為基準，預設關掉。要測節奏模式的傳 { rhythm: true }，或網址帶 ?rhythm=（網址優先）。
  if (!rhythm) await context.addInitScript(() => { window.__BA_TEST_NO_RHYTHM = true; });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text()); });
  // index.html wraps its script in an IIFE, so state/tracks/slap/... are not reachable from
  // page.evaluate. Serve a copy with the wrapper removed (top-level const/let become reachable
  // by bare name). index.html on disk is untouched; no-ops if the wrapper is ever removed.
  const gameUrl = url || GAME_URL; // 可選：改走 http（例如 track-buffer.mjs 的本機靜態伺服器）
  await page.route(gameUrl, (route) => {
    let html = fs.readFileSync(fileURLToPath(GAME_URL), 'utf8');
    html = html.replace("<script>\n(() => {\n'use strict';", "<script>\n'use strict';");
    html = html.replace('\n})();\n</script>', '\n</script>');
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html });
  });
  if (beforeGoto) await beforeGoto(page);
  await page.goto(gameUrl);
  return { page, context, browser, errors, close: async () => { await context.close(); await browser.close(); } };
}

// 首頁機能牌組（#homeDeck）收合時三張卡疊放，下層卡被上層遮住：照真人流程先 hover 牌組展開成扇形，等定位後再點。
export async function clickHomeCard(page, sel) {
  if (await page.evaluate(() => matchMedia('(max-width: 680px)').matches)) return page.click(sel); // 窄螢幕三張並排，直接點
  await page.hover('#homeDeck', { position: { x: 30, y: 60 } });
  await page.waitForFunction(() => document.getElementById('homeDeck').classList.contains('is-open')
    && [...document.querySelectorAll('#homeDeck > .sub-btn')].every((c) => !c.getAnimations().some((a) => a.transitionProperty === 'transform')), null, { timeout: 10000 });
  await page.click(sel);
}

// B6 Q-S10：把存檔「合法地」寫進 localStorage（在頁面裡用 BA.saveguard 簽章），取代直接 setItem 改過的物件。
// profileObj：完整存檔物件（不含 `tampered`）。opts.version：2（預設，現行簽章）｜1（舊版 v1 簽章，模擬升級前的存檔）｜'unsigned'（沒有 _ck）。
// 寫入後要 page.reload() 才會被遊戲讀進來。回傳實際寫入的物件。
export async function seedProfile(page, profileObj, { version = 2 } = {}) {
  return page.evaluate(({ obj, version }) => {
    const G = BA.saveguard;
    const out = JSON.parse(JSON.stringify(obj));
    delete out.tampered; delete out._ck; delete out._ckv; delete out._tf;
    if (version === 1) out._ck = G.v1Checksum(out);
    else if (version === 2) Object.assign(out, G.sign(out));
    else if (version !== 'unsigned') throw new Error('seedProfile: bad version ' + version);
    localStorage.setItem(SAVE_KEY, JSON.stringify(out));
    return out;
  }, { obj: profileObj, version });
}
